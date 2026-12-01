import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import './helpers';

const SINGLE_FILE = resolve('dist-single', 'no-goblins-please-first-level.html');

test('the single-file build runs from file:// without console errors', async ({ page }) => {
  expect(existsSync(SINGLE_FILE), 'run npm run build:single first').toBe(true);

  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(`${pathToFileURL(SINGLE_FILE).href}?lab`);
  await page.waitForFunction(() => window.lab !== undefined);
  const hash = await page.evaluate(() => {
    window.lab!.step(60);
    return window.lab!.hash();
  });

  // The PNGs are inlined: the sheets are loaded and uploaded without any request.
  const sheets = await page.evaluate(() => window.lab!.sheets());
  expect(sheets).toEqual(expect.arrayContaining(['hero-armour', 'hollow', 'items', 'bg/monastery-far']));

  expect(typeof hash).toBe('number');
  expect(Number.isFinite(hash)).toBe(true);
  expect(errors).toEqual([]);
});

test('the single-file build renders the music in its inline worker', async ({ page }) => {
  expect(existsSync(SINGLE_FILE), 'run npm run build:single first').toBe(true);

  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  // The greybox look: the composed stage runs on software GL in headless Chromium and starves the worker.
  await page.goto(`${pathToFileURL(SINGLE_FILE).href}?greybox`);
  test.skip(!(await page.evaluate(() => typeof AudioContext === 'function')), 'this browser has no Web Audio');
  // The title track renders first, after the sound effects.
  await page.waitForFunction(() => performance.getEntriesByName('render track title').length > 0, null, {
    timeout: 30_000,
  });
  const where = await page.evaluate(
    () => (performance.getEntriesByName('render track title')[0] as PerformanceMeasure).detail.where,
  );

  expect(where).toBe('worker');
  expect(errors).toEqual([]);
});
