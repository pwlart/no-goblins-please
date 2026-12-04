// Run from any directory after npm ci in prototypes/first-level.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../prototypes/first-level/package.json', import.meta.url));
const { chromium } = require('playwright');
const url = process.argv[2];
if (!url) throw new Error('Usage: node native/web/smoke.mjs http://127.0.0.1:8000/ngp-room.html');

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
});
try {
  const offline = new URL(url).protocol === 'file:';
  const page = await browser.newPage({ viewport: { width: 900, height: 560 }, offline });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()); });
  const response = await page.goto(url);
  if (!offline) assert.equal(response?.status(), 200);
  const canvas = page.locator('#canvas');
  assert.equal(await canvas.isVisible(), true);
  await canvas.focus();
  await page.waitForFunction(() => window.Module?._ngp_room_tick?.() > 2);
  // The encounter is live by default. From the spawn point, a standing spear
  // reaches the rising Hollow well before it can touch the hero.
  assert.equal(await page.evaluate(() => Module._ngp_encounter()), 1);
  await page.keyboard.press('1');
  await page.waitForFunction(() => Module._ngp_hollow_count() === 1 && Module._ngp_room_tick() >= 60);
  await page.keyboard.press('j');
  await page.waitForFunction(() => Module._ngp_score() === 100 && Module._ngp_hollow_count() === 0);
  await page.keyboard.press('r');
  await page.waitForFunction(() => Module._ngp_score() === 0 && Module._ngp_hollow_count() === 0);
  await page.keyboard.press('2');
  await page.waitForFunction(() => Module._ngp_encounter() === 0 && Module._ngp_room_tick() > 2);
  const start = await page.evaluate(() => [Module._ngp_hero_x(), Module._ngp_hero_y()]);
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('c');
  try {
    await page.waitForFunction(([x, y]) => Module._ngp_hero_x() > x && Module._ngp_hero_y() < y
      && Module._ngp_spear_count() > 0 && Module._ngp_last_jump_tick() > 0
      && Module._ngp_last_jump_tick() === Module._ngp_last_throw_tick(), start);
  } finally {
    await page.keyboard.up('c');
    await page.keyboard.up('ArrowRight');
  }
  await page.keyboard.press('r');
  await page.waitForFunction(() => Module._ngp_last_jump_tick() < 0 && Module._ngp_room_tick() > 2);
  const x = await page.evaluate(() => Module._ngp_hero_x());
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(x => Module._ngp_hero_x() > x, x);
  await canvas.evaluate(el => el.blur());
  await page.keyboard.up('ArrowRight');
  const atBlur = await page.evaluate(() => [Module._ngp_room_tick(), Module._ngp_hero_x()]);
  await canvas.focus();
  await page.waitForFunction(t => Module._ngp_room_tick() >= t + 5, atBlur[0]);
  assert.equal(await page.evaluate(() => Module._ngp_hero_x()), atBlur[1], 'A key released outside the room must not remain held.');
  await page.keyboard.press('1');
  await page.waitForFunction(() => Module._ngp_encounter() === 1 && Module._ngp_score() === 0);
  assert.deepEqual(errors, []);
  console.log('The browser defeated a Hollow, reset the encounter and passed the cloister controls and focus checks.');
} finally {
  await browser.close();
}
