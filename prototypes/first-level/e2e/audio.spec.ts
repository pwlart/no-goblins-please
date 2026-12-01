import { expect, test, type Page } from '@playwright/test';
import '../src/audio/mixer';
import './helpers';

/** Console and page errors of a page, collected from now on. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

// The greybox look keeps the frames light on software GL; the audio does not depend on it.
test('with ?mute there is no audio graph and no console error, key presses included', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&greybox');
  await page.keyboard.press('Space');
  await page.waitForTimeout(1500);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);

  expect(await page.evaluate(() => window.__audio)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('lab mode has no audio graph either', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?lab');
  await page.waitForFunction(() => window.lab !== undefined);
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);

  expect(await page.evaluate(() => window.__audio)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('the audio graph is created by the first key press, even while the game loads', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?greybox&debug');
  test.skip(!(await page.evaluate(() => typeof AudioContext === 'function')), 'this browser has no Web Audio');

  // Listening but locked until a press.
  expect(await page.evaluate(() => window.__audio)).toEqual({ unlocked: false, buses: [] });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__audio?.unlocked === true);
  expect(await page.evaluate(() => window.__audio!.buses)).toEqual(['master', 'music', 'sfx', 'ambience']);

  // The game goes on to play, with the ambience rendering behind the first frames.
  await page.waitForTimeout(2000);
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});
