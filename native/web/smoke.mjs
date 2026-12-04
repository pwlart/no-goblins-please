// Run from any directory after npm ci in prototypes/first-level.
import assert from 'node:assert/strict';
import { checkReplayCapture } from './capture-smoke.mjs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../prototypes/first-level/package.json', import.meta.url));
const { chromium } = require('playwright');
const url = process.argv[2];
if (!url) throw new Error('Usage: node native/web/smoke.mjs http://127.0.0.1:8000/ngp-room.html');

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
});
let page;
try {
  const offline = new URL(url).protocol === 'file:';
  page = await browser.newPage({ viewport: { width: 900, height: 560 }, offline });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()); });
  const response = await page.goto(url);
  if (!offline) assert.equal(response?.status(), 200);
  const canvas = page.locator('#canvas');
  assert.equal(await canvas.isVisible(), true);
  await canvas.focus();
  await page.waitForFunction(() => window.Module?._ngp_room_tick?.() > 2);
  assert.equal(await page.evaluate(() => Module._ngp_scene()), 6);
  const gateStart = await page.evaluate(() => Module._ngp_hero_x());
  // The pickup equips knives and leaves the spear in reserve.
  await page.keyboard.press('t');
  const atKnifePractice = () => Module._ngp_scene() === 6 && Module._ngp_hero_x() === 514 * 256 &&
    Module._ngp_hero_y() === 48 * 256 && !Module._ngp_knives_equipped() && Module._ngp_score() === 0;
  await page.waitForFunction(atKnifePractice);
  await page.keyboard.down('ArrowRight');
  try {
    await page.waitForFunction(() => Module._ngp_knives_equipped());
  } finally { await page.keyboard.up('ArrowRight'); }
  assert.equal(await page.evaluate(() => Module._ngp_score()), 0);
  // Face left so the fan has room before the excerpt's right wall.
  const pickupX = await page.evaluate(() => Module._ngp_hero_x());
  await page.keyboard.down('ArrowLeft');
  try {
    await page.waitForFunction(x => Module._ngp_hero_x() < x, pickupX);
  } finally { await page.keyboard.up('ArrowLeft'); }
  await Promise.all([page.waitForFunction(() => Module._ngp_knife_count() === 3 && Module._ngp_spear_count() === 0), page.keyboard.press('j')]);
  await page.keyboard.press('k');
  await page.waitForFunction(() => !Module._ngp_knives_equipped());
  const swapTick = await page.evaluate(() => Module._ngp_room_tick());
  await page.waitForFunction(t => Module._ngp_room_tick() > t, swapTick);
  await page.keyboard.press('k');
  await page.waitForFunction(() => Module._ngp_knives_equipped());
  await page.keyboard.press('r');
  await page.waitForFunction(atKnifePractice);
  await page.keyboard.press('6');
  await page.waitForFunction(x => Module._ngp_scene() === 6 && Module._ngp_hero_x() === x, gateStart);
  await page.keyboard.press('5');
  // Test the ladder through actual keyboard events, starting on its lower platform.
  await page.keyboard.press('t');
  const atFoot = () => Module._ngp_scene() === 5 && Module._ngp_hero_x() === 514 * 256 &&
    Module._ngp_hero_y() === 128 * 256 && Module._ngp_grounded() && !Module._ngp_climbing();
  await page.waitForFunction(atFoot);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() => Module._ngp_climbing() && Module._ngp_hero_y() <= 105 * 256);
  } finally { await page.keyboard.up('w'); }
  const [restY, restTick] = await page.evaluate(() => [Module._ngp_hero_y(), Module._ngp_room_tick()]);
  await page.waitForFunction(t => Module._ngp_room_tick() >= t + 5, restTick);
  assert.deepEqual(await page.evaluate(() => [Module._ngp_hero_y(), Module._ngp_climbing()]), [restY, 1]);
  await page.keyboard.down('s');
  try {
    await page.waitForFunction(y => Module._ngp_hero_y() > y && Module._ngp_climbing(), restY);
  } finally { await page.keyboard.up('s'); }
  await page.keyboard.down('ArrowUp');
  try {
    await page.waitForFunction(() => Module._ngp_grounded() && !Module._ngp_climbing() &&
      Module._ngp_hero_y() === 48 * 256);
  } finally { await page.keyboard.up('ArrowUp'); }
  await page.keyboard.down('ArrowDown');
  try {
    await page.waitForFunction(() => Module._ngp_climbing() && Module._ngp_hero_y() > 48 * 256);
  } finally { await page.keyboard.up('ArrowDown'); }
  await page.keyboard.press('r');
  await page.waitForFunction(atFoot);
  await page.keyboard.press('5');
  await page.waitForFunction(x => Module._ngp_scene() === 5 && Module._ngp_hero_x() === x, gateStart);
  // L starts a fresh practice run beside the ledge. A spear sticks to the wall,
  // walking alone stops at its face and a jump lands on the upper surface.
  const atPracticeStart = () => Module._ngp_scene() === 4 && Module._ngp_hero_x() === 402 * 256 &&
    Module._ngp_hero_y() === 160 * 256 && Module._ngp_grounded() && Module._ngp_score() === 0 &&
    Module._ngp_lives() === 3 && Module._ngp_last_jump_tick() < 0 && Module._ngp_last_stick_tick() < 0;
  await page.keyboard.press('l');
  await page.waitForFunction(atPracticeStart);
  await page.keyboard.press('j');
  await page.waitForFunction(() => Module._ngp_last_stick_tick() > 0);
  await page.keyboard.press('r');
  await page.waitForFunction(atPracticeStart);
  await page.keyboard.down('ArrowRight');
  try {
    await page.waitForFunction(() => Module._ngp_hero_x() === 420 * 256 && Module._ngp_grounded());
    await page.keyboard.press('Space');
    await page.waitForFunction(() => Module._ngp_last_jump_tick() > 0 && Module._ngp_grounded() &&
      Module._ngp_hero_x() >= 432 * 256 && Module._ngp_hero_y() === 128 * 256);
  } finally { await page.keyboard.up('ArrowRight'); }
  await page.keyboard.press('4');
  await page.waitForFunction(x => Module._ngp_scene() === 4 && Module._ngp_hero_x() === x &&
    Module._ngp_last_jump_tick() < 0, gateStart);
  // Start at the original gate spawn and clear the first Hollow with a standing throw.
  async function clearHollow(scene) {
    await page.keyboard.press(String(scene));
    await page.waitForFunction(n => Module._ngp_scene() === n && Module._ngp_score() === 0 &&
      Module._ngp_hollow_count() === 1 && Module._ngp_room_tick() >= 60, scene);
    await page.keyboard.press('j');
    await page.waitForFunction(() => Module._ngp_score() === 100 && Module._ngp_hollow_count() === 0);
  }
  await clearHollow(3);
  const spawn = await page.evaluate(() => [Module._ngp_hero_x(), Module._ngp_hero_y()]);
  // The gap spans pixels [224, 256). Positions reported by the core are in 1/256 px.
  await page.keyboard.down('ArrowRight');
  try {
    await page.waitForFunction(() => Module._ngp_hero_x() >= 204 * 256);
    await page.keyboard.press('Space');
    await page.waitForFunction(y => Module._ngp_last_jump_tick() > 0 &&
      Module._ngp_hero_x() >= 256 * 256 && Module._ngp_hero_y() === y, spawn[1]);
  } finally { await page.keyboard.up('ArrowRight'); }
  assert.equal(await page.evaluate(() => Module._ngp_lives()), 3);

  await clearHollow(3);
  await page.keyboard.down('ArrowRight');
  try {
    await page.waitForFunction(y => Module._ngp_hero_x() >= 224 * 256 &&
      Module._ngp_hero_y() > y + 16 * 256, spawn[1]);
  } finally { await page.keyboard.up('ArrowRight'); }
  await page.waitForFunction(([x, y]) => Module._ngp_lives() === 2 &&
    Module._ngp_hero_x() === x && Module._ngp_hero_y() === y, spawn);
  assert.equal(await page.evaluate(() => Module._ngp_score()), 100);

  await clearHollow(1);
  await page.keyboard.press('r');
  await page.waitForFunction(() => Module._ngp_scene() === 1 && Module._ngp_score() === 0 &&
    Module._ngp_hollow_count() === 0);
  await page.keyboard.press('2');
  await page.waitForFunction(() => Module._ngp_scene() === 2 && Module._ngp_room_tick() > 2);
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
  // The next press of the same key must move immediately after canvas focus returns.
  await page.keyboard.down('ArrowRight');
  try { await page.waitForFunction(x => Module._ngp_hero_x() > x, atBlur[1]); }
  finally { await page.keyboard.up('ArrowRight'); }
  await page.keyboard.press('1');
  await page.waitForFunction(() => Module._ngp_scene() === 1 && Module._ngp_score() === 0);
  await checkReplayCapture(page, canvas);
  assert.deepEqual(errors, []);
  console.log('The browser collected, threw and swapped the knives, then climbed, stopped, reversed and descended the gate ladder, reached the high ledge, crossed the first gap, fell and respawned, and passed the Hollow and cloister input checks.');
} catch (error) {
  // Keep the failing step and synthetic game state visible on the public workflow check.
  const state = await page?.evaluate(() => {
    const m = window.Module;
    return {
      scene: m?._ngp_scene?.(), tick: m?._ngp_room_tick?.(), x: m?._ngp_hero_x?.(),
      y: m?._ngp_hero_y?.(), knives: m?._ngp_knives_equipped?.(), focussed: document.activeElement?.id,
    };
  }).catch(() => undefined);
  const detail = `${error.stack ?? error}\nGame state ${JSON.stringify(state)}`;
  if (process.env.GITHUB_ACTIONS) {
    const escaped = detail.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Playable browser check::' + escaped);
  } else console.error(detail);
  throw error;
} finally {
  await browser.close();
}
