import { expect, test, type Page } from '@playwright/test';
import './helpers';
import { openLab } from './helpers';
import { OPTIONS_KEY } from '../src/app/options';

/** The game needs a moment for the art and the first frames. */
const BOOT_MS = 3000;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

type Ui = NonNullable<Window['__ui']>;

const uiNow = (page: Page): Promise<Ui | undefined> => page.evaluate(() => window.__ui).catch(() => undefined);

/**
 * Presses `key` once the debug state (`window.__ui`, with `?debug`) is `before`, and waits for `after`.
 * A press between two slow software-GL frames can go unseen, so it is tried again, but only after
 * the state is read again: a state that already is `after` ends it, one that is neither fails. No
 * blind repeats of a key that toggles or moves something.
 */
async function pressStep(page: Page, key: string, before: (ui: Ui) => boolean, after: (ui: Ui) => boolean): Promise<void> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const ui = await uiNow(page);
    if (ui !== undefined && after(ui)) return;
    if (ui === undefined) {
      await page.waitForTimeout(200); // the page is loading
      continue;
    }
    if (!before(ui)) throw new Error(`"${key}": unexpected state ${JSON.stringify(ui)}`);
    await page.keyboard.press(key, { delay: 120 });
    await page.waitForFunction(`((ui) => ui !== undefined && (${after.toString()})(ui))(window.__ui)`, null, { timeout: 1500 }).catch(() => {});
  }
  throw new Error(`"${key}" never produced the expected state`);
}

test('the stored grid option sets the size of the pixel layer', async ({ page }) => {
  await openLab(page);
  expect(await page.evaluate(() => [window.lab!.pixels().w, window.lab!.pixels().h])).toEqual([321, 181]);

  await page.addInitScript(([key]) => localStorage.setItem(key, JSON.stringify({ grid: 640 })), [OPTIONS_KEY]);
  await openLab(page);
  expect(await page.evaluate(() => [window.lab!.pixels().w, window.lab!.pixels().h])).toEqual([641, 361]);
});

test('changing the grid in the title options loads the page again once with the new grid', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await page.goto('/?mute&greybox&debug');
  await page.waitForFunction(() => window.__ui?.screen === 'title', null, { timeout: 60_000 });
  expect((await uiNow(page))!.loads).toBe(1);
  await pressStep(page, 'ArrowDown', (ui) => ui.screen === 'title' && ui.cursor === 0, (ui) => ui.cursor === 1); // OPTIONS
  await pressStep(page, 'Space', (ui) => ui.screen === 'title', (ui) => ui.screen === 'options');
  await pressStep(page, 'Space', (ui) => ui.screen === 'options' && ui.grid === 320, (ui) => ui.grid === 640); // GRID: 640 x 360
  // Back to the title: the page loads again with the grid (a second load of this tab).
  await pressStep(page, 'Escape', (ui) => ui.screen === 'options', (ui) => ui.loads === 2 || ui.screen === 'title');
  await page.waitForFunction(() => window.__ui?.loads === 2 && window.__ui.screen === 'title', null, { timeout: 60_000 });
  expect(page.url()).toContain('grid=640');
  // It stays loaded once: 180 ticks later it is the same load, and the layer read back is 641 x 361.
  const start = (await uiNow(page))!.ticks;
  await page.waitForFunction((t) => window.__ui!.ticks >= t + 180, start, { timeout: 60_000 });
  const ui = (await uiNow(page))!;
  expect(ui.loads).toBe(2);
  expect(ui.ticks).toBeGreaterThanOrEqual(start + 180);
  expect(await page.evaluate(() => window.__ui!.layerPixels())).toBe(641 * 361);
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').grid, OPTIONS_KEY)).toBe(640);
  expect(errors).toEqual([]);
});

for (const [name, query] of [
  ['title', ''],
  ['options', '&screen=options'],
  ['controls', '&screen=controls'],
  ['credits', '&screen=ending&age=420'],
  ['ending', '&screen=ending'],
  ['ending with a summary', '&screen=ending&age=40&summary=10800,5000,3,7,1'],
  ['credits with a bad summary', '&screen=ending&age=420&summary=nonsense'],
] as const) {
  test(`the ${name} screen draws without errors`, async ({ page }, info) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 960, height: 540 });
    await page.goto(`/?mute${query}`);
    await page.waitForTimeout(BOOT_MS);
    await page.screenshot({ path: `build/look/35-${name.replaceAll(' ', '-')}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
