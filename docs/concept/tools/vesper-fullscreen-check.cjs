// Prove that the game fills the screen on one key or one button, and that the screen is laid out as a game and a bar.
// With the tools off, at 1366x768, 1920x1080 and 2560x1080: F enters and F leaves, the button enters and leaves and keeps the keyboard on
// the stage, `data-fullscreen` follows, only the stage and the bar are visible, the stage is 16:7 (within 1 px), centred in the space above
// the bar and touches either both sides or the top and the bottom of it, main has no scrollbars, the tick counter advances across entering
// and leaving and the game is not paused, a movement key held across the change does not stay held, Escape leaves and does not pause in
// fullscreen while P pauses, and after leaving Escape pauses again. With requestFullscreen refused (or missing) the mode is `window`: the
// note, the same layout, Escape leaves. F typed into a text field of the tools does nothing. After leaving, a paused page looks as it did
// before entering.
//   --file <html>   check a packed page instead of the checkout
//   --game          with --file: the file is the game-only pack; it has no `data-fs` element and fullscreen works all the same
// The frame clock is driven by hand (as in the game check), so ticks are counted exactly.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { waitDev } = require('./vesper-dev-helper.cjs');
const { values } = parseArgs({ options: { file: { type: 'string' }, game: { type: 'boolean' } } });
if (values.game && !values.file) throw new Error('--game checks a game-only pack: give it with --file');

const dt = 16.667;   // just over one 60 Hz tick, so every frame steps exactly once
const refusedNote = 'The browser did not allow fullscreen. The game fills the window instead.';
const sizes = [[1366, 768], [1920, 1080], [2560, 1080]];

function install() {
  let now = performance.now(), next = 0; const queue = new Map();
  window.requestAnimationFrame = fn => { queue.set(++next, fn); return next; };
  window.cancelAnimationFrame = id => queue.delete(id);
  window.advance = (n, step) => { for (let i = 0; i < n; ++i) { now += step; for (const [id, fn] of [...queue]) if (queue.delete(id)) fn(now); } };
}
const watchView = () => {
  const draw = VesperPlayArt.draw;
  VesperPlayArt.draw = (d, v) => { window.lastView = v; return draw(d, v); };
};

async function session(browser, { width, height, refuse = false }) {
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width, height } });
  const errors = [], external = [];
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  await context.addInitScript(install);
  if (refuse) await context.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('Fullscreen is blocked')); });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const target = pathToFileURL(path.resolve(values.file || path.join(__dirname, '../demos/vesper-lines/index.html'))).href;
  const api = {
    context, page, errors, external, width, height,
    advance: (n = 1) => page.evaluate(([n, step]) => window.advance(n, step), [n, dt]),
    stage: page.locator('#stage'),
    facts: () => page.locator('#stage').evaluate(s => ({ ...s.dataset })),
    mode: () => page.evaluate(() => document.documentElement.dataset.fullscreen),
    waitMode: want => page.waitForFunction(m => document.documentElement.dataset.fullscreen === m, want, { polling: 50 }),
    ticks: () => page.evaluate(() => window.lastView.playState.ticks),
    verb: () => page.locator('#play-toggle .verb').innerText(),
    open: async hash => { await page.goto(target + '#' + hash); await page.waitForSelector('#stage'); await page.evaluate(watchView); await api.advance(3); },
    close: () => context.close(),
  };
  return api;
}

// The measures of the fullscreen layout, and what the check demands of them.
async function layoutOf(s, label, { expectMode }) {
  const g = await s.page.evaluate(() => {
    const main = document.querySelector('main'), box = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    const visible = [...main.children].filter(e => getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0)
      .map(e => e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : ''));
    return {
      visible, main: box(main), stage: box(document.querySelector('.stage')), deck: box(document.querySelector('.deck')),
      scroll: { w: main.scrollWidth - main.clientWidth, h: main.scrollHeight - main.clientHeight },
      mode: document.documentElement.dataset.fullscreen, element: document.fullscreenElement?.tagName ?? null,
      note: document.getElementById('fullscreen-note').hidden, pressed: document.getElementById('fullscreen').getAttribute('aria-pressed'),
      backing: [document.getElementById('stage').width, document.getElementById('stage').height],
    };
  });
  const where = label + ' at ' + s.width + 'x' + s.height + ': ';
  assert.equal(g.mode, expectMode, where + 'the mode');
  assert.equal(g.pressed, 'true', where + 'the button is pressed');
  assert.equal(g.element, expectMode === 'screen' ? 'MAIN' : null, where + 'the fullscreen element');
  assert.deepEqual(g.visible, ['div.stage', 'div.deck'], where + 'only the stage and the bar are visible');
  const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1, where + what + ': ' + a + ' against ' + b);
  near(g.main.x, 0, 'main starts at the left'); near(g.main.y, 0, 'main starts at the top');
  near(g.main.w, s.width, 'main is as wide as the viewport'); near(g.main.h, s.height, 'main is as high as the viewport');
  const { stage, deck } = g, space = deck.y - g.main.y;   // the space above the bar (tools off: nothing else is in it)
  near(stage.w * 7 / 16, stage.h, 'the stage is 16:7');
  near(stage.x + stage.w / 2, g.main.x + g.main.w / 2, 'the stage is centred across');
  near(stage.y + stage.h / 2, g.main.y + space / 2, 'the stage is centred above the bar');
  assert.ok(stage.w <= g.main.w + 1 && stage.h <= space + 1, where + 'the stage fits the space');
  assert.ok(Math.abs(stage.w - g.main.w) <= 1 || Math.abs(stage.h - space) <= 1, where + 'the stage touches both sides or the top and the bottom: ' + JSON.stringify({ stage, space }));
  assert.ok(Math.abs(deck.y + deck.h - s.height) <= 1, where + 'the bar is at the bottom');
  assert.ok(g.scroll.w <= 0 && g.scroll.h <= 0, where + 'main has no scrollbars: ' + JSON.stringify(g.scroll));
  assert.ok(Math.abs(g.backing[0] / g.backing[1] - 16 / 7) < .02, where + 'the picture has the box shape: ' + g.backing);
  assert.ok(Math.abs(g.backing[0] - stage.w) <= 2 && Math.abs(g.backing[1] - stage.h) <= 2, where + 'the picture is as large as its box (no stretched bitmap): ' + JSON.stringify({ backing: g.backing, stage }));
  return g;
}

async function press(s, code) { await s.page.keyboard.press(code); }
const settle = s => s.advance(2);

// ---- the whole story of one page at one size
async function story(browser, size) {
  const s = await session(browser, { width: size[0], height: size[1] });
  const { page, advance, stage } = s;
  await s.open('play');
  assert.deepEqual(s.errors, []);
  assert.equal(await s.mode(), 'off', 'a page starts with fullscreen off');
  assert.equal(await page.locator('#fullscreen').isVisible(), true, 'the button is on the page');
  assert.equal(await page.locator('#fullscreen').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#fullscreen-note').isHidden(), true, 'no note at first');
  if (values.game) assert.equal(await page.evaluate(() => document.querySelectorAll('[data-fs]').length), 0, 'a game-only page has no data-fs element');
  const sheet = await page.evaluate(() => getComputedStyle(document.querySelector('main')).display);
  assert.notEqual(sheet, 'grid', 'with fullscreen off main is not a grid');
  await stage.focus();

  // F enters and F leaves; the tick counter keeps advancing and the game is not paused.
  const t0 = await s.ticks();
  await press(s, 'KeyF'); await s.waitMode('screen'); await settle(s);
  await layoutOf(s, 'F enters', { expectMode: 'screen' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'stage', 'the keyboard is on the stage in fullscreen');
  const t1 = await s.ticks(); await advance(30); const t2 = await s.ticks();
  assert.ok(t1 > t0 && t2 >= t1 + 28, 'the tick counter advances across entering: ' + [t0, t1, t2]);
  assert.equal(await s.verb(), 'Pause', 'entering does not pause');
  await press(s, 'KeyF'); await s.waitMode('off'); await settle(s);
  assert.equal(await page.evaluate(() => document.fullscreenElement), null, 'F leaves the browser fullscreen');
  assert.equal(await page.locator('#fullscreen').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('main')).display), sheet, 'main is as it was');
  assert.equal(await page.evaluate(() => document.querySelector('.stage').getAttribute('style')), null, 'nothing is left on the stage');
  const t3 = await s.ticks(); await advance(30); const t4 = await s.ticks();
  assert.ok(t3 >= t2 && t4 >= t3 + 28, 'and across leaving: ' + [t2, t3, t4]);
  assert.equal(await s.verb(), 'Pause', 'leaving does not pause');

  // The button enters and leaves, and the keyboard stays on the stage.
  await page.locator('#fullscreen').click(); await s.waitMode('screen'); await settle(s);
  await layoutOf(s, 'the button enters', { expectMode: 'screen' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'stage', 'the keyboard stays on the stage after the button');
  await page.locator('#fullscreen').click(); await s.waitMode('off'); await settle(s);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'stage', 'and after leaving by the button');
  const x0 = Number((await s.facts()).playerX);
  await page.keyboard.down('ArrowRight'); await advance(20); await page.keyboard.up('ArrowRight');
  assert.ok(Number((await s.facts()).playerX) > x0 + 10, 'the courier still walks after the button (the keys are on the stage)');
  assert.equal(await s.verb(), 'Pause');

  // A movement key held across the change does not keep the courier moving: held keys are cleared once on each change.
  // Each round starts from the spawn (a restart), walks right, and changes the screen with the key still down.
  const restart = async () => { await page.locator('#restart-crossing').click(); await advance(2); };
  for (const [label, from, to] of [['entering', 'off', 'screen'], ['leaving', 'screen', 'off']]) {
    if (from === 'screen') { await press(s, 'KeyF'); await s.waitMode('screen'); await settle(s); }
    await restart();
    await page.keyboard.down('ArrowRight'); await advance(12);
    const moving = Number((await s.facts()).playerX); await advance(6);
    const still = Number((await s.facts()).playerX);
    assert.ok(still - moving > 3, 'the courier is walking before ' + label + ': ' + [moving, still]);
    await press(s, 'KeyF'); await s.waitMode(to); await advance(12);
    const a = Number((await s.facts()).playerX); await advance(40); const b = Number((await s.facts()).playerX);
    assert.ok(Math.abs(b - a) < 1, 'a key held across ' + label + ' does not stick: ' + [a, b]);
    await page.keyboard.up('ArrowRight'); await advance(10);
    assert.ok(Math.abs(Number((await s.facts()).playerX) - b) < 1, 'and its release changes nothing');
    if (to === 'screen') { await press(s, 'KeyF'); await s.waitMode('off'); await settle(s); }
  }
  assert.equal(await s.verb(), 'Pause');

  // Escape in fullscreen leaves and does not pause; P pauses; after leaving Escape pauses again.
  await press(s, 'KeyF'); await s.waitMode('screen'); await settle(s);
  await press(s, 'Escape'); await advance(3);
  assert.equal(await s.verb(), 'Pause', 'Escape does not pause in fullscreen');
  let left = true;
  try { await page.waitForFunction(() => document.documentElement.dataset.fullscreen === 'off', null, { polling: 50, timeout: 400 }); }
  catch { left = false; }
  // A browser leaves fullscreen on Escape by itself and tells the page by `fullscreenchange`; headless Chromium may not do it for a key sent by the driver.
  if (!left) { await page.evaluate(() => document.exitFullscreen()); await s.waitMode('off'); }
  console.log('  ' + size.join('x') + ': Escape left fullscreen ' + (left ? 'by the browser itself' : 'only through exitFullscreen (the driver\'s key does not reach the browser)'));
  await settle(s);
  assert.equal(await s.verb(), 'Pause');
  await press(s, 'KeyF'); await s.waitMode('screen'); await settle(s);
  await press(s, 'KeyP'); await advance(2);
  assert.equal(await s.verb(), 'Play', 'P pauses in fullscreen');
  const frozen = await s.ticks(); await advance(10);
  assert.equal(await s.ticks(), frozen, 'and the game stands still');
  await press(s, 'KeyP'); await advance(10);
  assert.ok(await s.ticks() > frozen + 8, 'P resumes');
  await press(s, 'KeyF'); await s.waitMode('off'); await settle(s);
  await press(s, 'Escape'); await advance(2);
  assert.equal(await s.verb(), 'Play', 'after leaving, Escape pauses again');
  await press(s, 'Escape'); await advance(2);
  assert.equal(await s.verb(), 'Pause', 'and resumes');

  assert.deepEqual(s.errors, [], 'no console or page error at ' + size.join('x'));
  assert.deepEqual(s.external, [], 'works offline');
  await s.close();
}

// ---- a refused request, then a missing API: the game fills the window
async function refused(browser) {
  const s = await session(browser, { width: 1366, height: 768, refuse: true });
  const { page, advance, stage } = s;
  await s.open('play'); await stage.focus();
  const t0 = await s.ticks();
  await press(s, 'KeyF'); await s.waitMode('window'); await settle(s);
  await layoutOf(s, 'a refused request', { expectMode: 'window' });
  assert.equal(await page.locator('#fullscreen-note').isVisible(), true, 'the note shows');
  assert.equal((await page.locator('#fullscreen-note').innerText()).trim(), refusedNote);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'stage');
  await advance(30); assert.ok(await s.ticks() >= t0 + 30, 'the game runs in the window');
  assert.equal(await s.verb(), 'Pause');
  await press(s, 'Escape'); await s.waitMode('off'); await settle(s);
  assert.equal(await s.verb(), 'Pause', 'Escape leaves window mode and does not pause');
  assert.equal(await page.locator('#fullscreen-note').isHidden(), true, 'the note goes with it');
  assert.equal(await page.locator('#fullscreen').getAttribute('aria-pressed'), 'false');
  await press(s, 'Escape'); await advance(2);
  assert.equal(await s.verb(), 'Play', 'after leaving, Escape pauses again');
  await press(s, 'Escape'); await advance(2);
  // P pauses in window mode, F and the button leave it.
  await page.locator('#fullscreen').click(); await s.waitMode('window');
  await press(s, 'KeyP'); await advance(2); assert.equal(await s.verb(), 'Play', 'P pauses in window mode');
  await press(s, 'KeyP'); await advance(2);
  await press(s, 'KeyF'); await s.waitMode('off');
  await page.locator('#fullscreen').click(); await s.waitMode('window');
  await page.locator('#fullscreen').click(); await s.waitMode('off');
  assert.equal(await page.evaluate(() => document.querySelector('.stage').getAttribute('style')), null, 'nothing is left on the stage');
  // A browser that returns nothing from the request and then denies it by a `fullscreenerror` event: the same fallback, once.
  await page.evaluate(() => {
    window.errorEvents = 0;
    document.addEventListener('fullscreenerror', () => { window.errorEvents++; });
    Element.prototype.requestFullscreen = function () { setTimeout(() => this.dispatchEvent(new Event('fullscreenerror', { bubbles: true })), 0); };
  });
  await press(s, 'KeyF'); await s.waitMode('window'); await settle(s);
  assert.equal(await page.evaluate(() => window.errorEvents), 1, 'the denial was sent');
  await layoutOf(s, 'a denial by event', { expectMode: 'window' });
  assert.equal((await page.locator('#fullscreen-note').innerText()).trim(), refusedNote);
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  await press(s, 'Escape'); await s.waitMode('off');
  assert.equal(await page.locator('#fullscreen-note').isHidden(), true);
  // No API at all.
  await page.evaluate(() => { Element.prototype.requestFullscreen = undefined; });
  await press(s, 'KeyF'); await s.waitMode('window'); await settle(s);
  await layoutOf(s, 'a missing API', { expectMode: 'window' });
  assert.equal((await page.locator('#fullscreen-note').innerText()).trim(), refusedNote);
  await press(s, 'Escape'); await s.waitMode('off');
  assert.deepEqual(s.errors.filter(e => !/Fullscreen is blocked/.test(e)), [], 'no error but the refusal');
  await s.close();
}

// ---- a paused game is repainted when its box changes: entering, leaving and a resized window leave no stretched bitmap
// (a running game repaints every frame and would hide the fault)
// (A real fullscreen window cannot be resized by the driver, so the resizes run in window mode, where the same observer does the work.)
async function paused(browser, { resize }) {
  const s = await session(browser, { width: 1366, height: 768, refuse: resize });
  const { page, advance } = s;
  await s.open('play'); await s.stage.focus();
  await press(s, 'KeyP'); await advance(3);
  assert.equal(await s.verb(), 'Play', 'the game is paused');
  const frozen = await s.ticks();
  const mode = resize ? 'window' : 'screen';
  await press(s, 'KeyF'); await s.waitMode(mode); await settle(s);
  await layoutOf(s, 'paused, entering', { expectMode: mode });
  for (const [width, height] of resize ? [[1600, 900], [1366, 768], [1000, 700]] : []) {
    const was = await page.evaluate(() => document.querySelector('.stage').getBoundingClientRect().width);
    await page.setViewportSize({ width, height });
    await page.waitForFunction(w => document.querySelector('main').getBoundingClientRect().width === w, width, { polling: 50 });
    // The observer runs in the next rendering step, not at once: wait for the stage to follow (it does, or the check fails here).
    await page.waitForFunction(w => document.querySelector('.stage').getBoundingClientRect().width !== w, was, { polling: 50 });
    await page.waitForTimeout(100); await settle(s);
    await layoutOf({ ...s, width, height }, 'paused, resized', { expectMode: mode });
  }
  await page.setViewportSize({ width: 1366, height: 768 }); await settle(s);
  await press(s, 'KeyF'); await s.waitMode('off'); await settle(s);
  const off = await page.evaluate(() => { const c = document.getElementById('stage'), b = c.getBoundingClientRect(); return { w: b.width, h: b.height, bw: c.width, bh: c.height }; });
  assert.ok(Math.abs(off.bw - off.w) <= 2 && Math.abs(off.bh - off.h) <= 2, 'after leaving, the picture is as large as its box: ' + JSON.stringify(off));
  assert.equal(await s.ticks(), frozen, 'the game stood still throughout');
  assert.deepEqual(s.errors, [], 'no error while paused');
  await s.close();
}

// ---- F typed into a text field of the tools does nothing
async function typing(browser) {
  const s = await session(browser, { width: 1366, height: 768 });
  const { page, advance } = s;
  await s.open('builder'); await waitDev(page, 'on'); await advance(3);
  await page.locator('#level-name').click(); await page.keyboard.type('Ffff'); await advance(2);
  assert.equal(await s.mode(), 'off', 'F in a text field does not enter fullscreen');
  assert.equal(await page.locator('#level-name').inputValue(), 'Ffff', 'and is typed');
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  await page.locator('#level-name').fill('');
  await s.stage.focus(); await press(s, 'KeyF'); await s.waitMode('screen');
  await press(s, 'KeyF'); await s.waitMode('off');
  assert.deepEqual(s.errors, [], 'no error with the tools on');
  await s.close();
}

// ---- after leaving, the paused page looks as it did before entering
async function picture(browser) {
  const s = await session(browser, { width: 1366, height: 768 });
  const { page, advance } = s;
  await s.open('play'); await s.stage.focus();
  await press(s, 'KeyF'); await s.waitMode('screen'); await press(s, 'KeyF'); await s.waitMode('off'); await advance(3);   // a first round trip settles the focus ring
  await press(s, 'KeyP'); await advance(4);
  assert.equal(await s.verb(), 'Play');
  await page.mouse.move(0, 0);
  const before = await page.screenshot();
  await press(s, 'KeyF'); await s.waitMode('screen'); await advance(3);
  await press(s, 'KeyF'); await s.waitMode('off'); await advance(3);
  const after = await page.screenshot();
  assert.ok(before.equals(after), 'the page looks the same after entering and leaving');
  await s.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'] });
  try {
    for (const size of sizes) await story(browser, size);
    await refused(browser);
    await picture(browser);
    await paused(browser, { resize: false });
    await paused(browser, { resize: true });
    if (!values.game) await typing(browser);
    console.log('Verified fullscreen' + (values.game ? ' on the game-only page' : '') + ': key and button, three sizes, no pause, no stuck key, Escape and P, the refused request, the picture after leaving' + (values.game ? '.' : ', F in a text field.'));
  }
  finally { await browser.close(); }
})().catch(error => {
  if (process.env.GITHUB_ACTIONS) console.error('::error title=Vesper fullscreen check::' + String(error.stack || error).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A'));
  console.error(error); process.exitCode = 1;
});
