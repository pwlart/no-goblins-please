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

/**
 * Presses `key` until the page's debug state (`window.__ui`, with `?debug`) satisfies `done`. A press
 * between two slow software-GL frames can go unseen, so it is repeated until the state changes.
 */
async function pressUntil(page: Page, key: string, done: (ui: Ui) => boolean): Promise<void> {
  for (let attempt = 0; attempt < 12; attempt++) {
    await page.keyboard.press(key, { delay: 120 });
    try {
      await page.waitForFunction(`(${done.toString()})(window.__ui)`, null, { timeout: 1500 });
      return;
    } catch {
      // not seen yet: press again
    }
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
  await pressUntil(page, 'ArrowDown', (ui) => ui.cursor === 1); // OPTIONS
  await pressUntil(page, 'Space', (ui) => ui.screen === 'options');
  await pressUntil(page, 'Space', (ui) => ui.grid === 640); // GRID: 640 x 360
  // Back to the title: the page reloads with the grid (the press is repeated until it did).
  for (let attempt = 0; attempt < 12 && !/grid=640/.test(page.url()); attempt++) {
    await page.keyboard.press('Escape', { delay: 120 });
    await page.waitForURL(/grid=640/, { timeout: 1500 }).catch(() => {});
  }
  await page.waitForURL(/grid=640/);
  // The new page is the title at the new grid, once: the address stays put and the layer is 641 x 361.
  const url = page.url();
  await page.waitForFunction(() => window.__ui?.screen === 'title' && window.__ui.layer.w === 641, null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  expect(page.url()).toBe(url);
  expect(await page.evaluate(() => [window.__ui!.layer.w, window.__ui!.layer.h])).toEqual([641, 361]);
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').grid, OPTIONS_KEY)).toBe(640);
  expect(errors).toEqual([]);
});

for (const [name, query] of [
  ['title', ''],
  ['options', '&screen=options'],
  ['controls', '&screen=controls'],
  ['credits', '&screen=ending&age=420'],
  ['ending', '&screen=ending'],
] as const) {
  test(`the ${name} screen draws without errors`, async ({ page }, info) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 960, height: 540 });
    await page.goto(`/?mute${query}`);
    await page.waitForTimeout(BOOT_MS);
    await page.screenshot({ path: `build/look/35-${name}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
