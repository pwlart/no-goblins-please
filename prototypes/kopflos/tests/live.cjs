// Plays the real page in real time with a keyboard, then with touch: node tests/live.cjs
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const assert = require('node:assert/strict');

const game = pathToFileURL(path.join(__dirname, '../kopflos.html'));
const errors = [];
let step = 'launch Chromium';

// The game caps each rendered frame at 50 ms of simulation time. On a
// software GPU, wait for the actual game state, including the first frame.
async function until(page, description, predicate) {
  step = description;
  await page.waitForFunction(predicate, null, { timeout: 120_000 });
}

async function play(browser, options, lang, exercise) {
  step = 'load ' + lang + ' demo';
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(game.href + '?q=low&lang=' + lang);
    await until(page, 'start ' + lang + ' demo', () => KOPFLOS.state.t > 0);
    assert.equal(await page.evaluate(() => KOPFLOS.mode), 'title');
    await exercise(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function keyboard(page) {
  await page.keyboard.press('Enter');
  await until(page, 'start keyboard play', () => KOPFLOS.mode === 'play' && KOPFLOS.state.p.build <= 0);
  assert.ok(await page.evaluate(() => Math.abs(KOPFLOS.state.p.x) < .1), 'the start key does not move the hero');

  await page.keyboard.down('KeyX');
  await until(page, 'throw the skull', () => KOPFLOS.state.s.st === 'fly');
  await page.keyboard.up('KeyX');
  await until(page, 'return the skull', () => KOPFLOS.state.s.st === 'home');

  await page.keyboard.down('ArrowRight');
  await until(page, 'run into the first gap', () => KOPFLOS.state.deaths > 0);
  await page.keyboard.up('ArrowRight');
  await until(page, 'respawn with armour', () => KOPFLOS.state.p.dead === 0 && KOPFLOS.state.p.armour === 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => KOPFLOS.mode), 'title');
  console.log('keyboard ok');
}

async function touch(page) {
  await page.touchscreen.tap(200, 60);
  await until(page, 'start touch play', () => KOPFLOS.mode === 'play' && KOPFLOS.state.p.build <= 0);
  step = 'hold the right touch button';
  const session = await page.context().newCDPSession(page);
  const right = await page.locator('[data-k=r]').boundingBox();
  assert.ok(right, 'the right touch button is visible');
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: right.x + right.width / 2, y: right.y + right.height / 2 }],
  });
  await until(page, 'move right with touch', () => KOPFLOS.state.p.x > 2);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  console.log('touch ok');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
}

(async () => {
  const browser = await chromium.launch({ args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
  ] });
  try {
    // Close each WebGL context before the next test takes the GPU and focus.
    await play(browser, { viewport: { width: 320, height: 200 } }, 'en', keyboard);
    await play(browser, { viewport: { width: 390, height: 220 }, hasTouch: true, isMobile: true }, 'de', touch);
  } finally {
    await browser.close();
  }
})().catch(error => {
  if (process.env.GITHUB_ACTIONS) console.error('::error::Kopflos failed to ' + step);
  console.error(error, errors);
  process.exitCode = 1;
});
