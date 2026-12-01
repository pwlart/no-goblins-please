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

/** A key press the loop sees: held for a few ticks. */
async function press(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key, { delay: 150 });
  await page.waitForTimeout(400); // slow software GL frames: let the loop see the key and the next screen
}

test('the stored grid option sets the size of the pixel layer', async ({ page }) => {
  await openLab(page);
  expect(await page.evaluate(() => [window.lab!.pixels().w, window.lab!.pixels().h])).toEqual([321, 181]);

  await page.addInitScript(([key]) => localStorage.setItem(key, JSON.stringify({ grid: 640 })), [OPTIONS_KEY]);
  await openLab(page);
  expect(await page.evaluate(() => [window.lab!.pixels().w, window.lab!.pixels().h])).toEqual([641, 361]);
});

test('changing the grid in the title options loads the page again with the new grid', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await page.goto('/?mute&greybox');
  await page.waitForTimeout(BOOT_MS * 2);
  await press(page, 'ArrowDown'); // OPTIONS
  await press(page, 'Space');
  await press(page, 'Space'); // GRID: 640 x 360
  await press(page, 'Escape'); // back to the title
  await page.waitForURL(/grid=640/);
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
