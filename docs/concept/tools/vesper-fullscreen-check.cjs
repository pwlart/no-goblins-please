// Prove that the game fills the screen on one key or one button, and that the screen is laid out as a game and a bar.
// With the tools off, at 1366x768, 1920x1080 and 2560x1080: F enters and F leaves, the button enters and leaves and keeps the keyboard on
// the stage, `data-fullscreen` follows, only the stage and the bar are visible, the stage is 16:7 (within 1 px), centred in the space above
// the bar and touches either both sides or the top and the bottom of it, main has no scrollbars, the tick counter advances across entering
// and leaving and the game is not paused, a movement key held across the change does not stay held, Escape leaves and does not pause in
// fullscreen while P pauses, and after leaving Escape pauses again. With requestFullscreen refused (or missing) the mode is `window`: the
// note, the same layout, Escape leaves. F typed into a text field of the tools does nothing. After leaving, a paused page looks as it did
// before entering.
// With the tools on (the plain page and the whole pack): in the builder scene the bar is on top, the palette a 240 px drawer with a 28 px tab on the left and
// the level check at the bottom; the stage is 16:7 and centred in its cell with the drawer open and shut, at least 1000 / 1150 px wide at 1366x768 with top,
// bottom and bar together at most 200 px; a click at the stage position computed for world (300, 380) places a candle there with the drawer open, shut, a
// panel open, and after leaving; More opens the four lower rows as a panel over the stage (a click inside it places nothing, a click on the stage outside it
// does), the check toggle opens the list above the bottom strip; a paused picture follows every toggle; a failing storage marks More while its panel is
// closed; F2 off in fullscreen leaves the game alone with nothing open or marked, F2 on fills the areas; leaving restores the page picture for picture; a
// film study shows the cues on top and the timeline in the bar.
//   --file <html>   check a packed page instead of the checkout
//   --game          with --file: the file is the game-only pack; it has no `data-fs` element and fullscreen works all the same
//   --screenshots <dir>  save the game (vesper-fullscreen.png) and, on a page with tools, the builder (vesper-fullscreen-builder.png) in fullscreen at 1920x1080
//   With the tools on, the builder story also runs once more at 1366x768 with wide stand-in fonts (DejaVu Sans, Verdana or Arial at 112 %), so a bar that wraps on a
//   machine with wider fonts is found here and not in the pull request.
// The frame clock is driven by hand (as in the game check), so ticks are counted exactly.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { waitDev } = require('./vesper-dev-helper.cjs');
const { values } = parseArgs({ options: { file: { type: 'string' }, game: { type: 'boolean' }, screenshots: { type: 'string' } } });
if (values.game && !values.file) throw new Error('--game checks a game-only pack: give it with --file');

const shoot = async (page, size, name) => {   // the pictures for the README: only at 1920x1080
  if (!values.screenshots || size[0] !== 1920 || size[1] !== 1080) return;
  await require('node:fs/promises').mkdir(path.resolve(values.screenshots), { recursive: true });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(path.resolve(values.screenshots), name) });
};
const dt = 16.667;   // just over one 60 Hz tick, so every frame steps exactly once
const refusedNote = 'The browser did not allow fullscreen. The game fills the window instead.';
const sizes = [[1366, 768], [1920, 1080], [2560, 1080]];
const small = [[1366, 500], [1000, 600]];   // windows with little room around the stage: the stage keeps its shape, the page its calm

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

async function session(browser, { width, height, refuse = false, failStorage = false, wide = false }) {
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width, height } });
  const errors = [], external = [];
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  await context.addInitScript(install);
  // Wide stand-in fonts for every element: a bar that fits with the fonts of this machine can wrap where the fonts are wider (the Linux runner, where a bar
  // wrapped to three lines once). Verdana, DejaVu Sans and Arial are wider than the page's own fonts, and size-adjust makes them wider still.
  if (wide) await context.addInitScript(() => {
    const style = document.createElement('style');
    style.textContent = "@font-face{font-family:'Vesper Wide';src:local('DejaVu Sans'),local('Verdana'),local('Arial');size-adjust:112%}*{font-family:'Vesper Wide',sans-serif !important}";
    document.addEventListener('DOMContentLoaded', () => document.head.appendChild(style));
  });
  if (refuse) await context.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('Fullscreen is blocked')); });
  // Storage that refuses every write but the tools' own switch: the builder cannot keep what it saves and says so.
  if (failStorage) await context.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key === 'vesper-dev-tools') return set.call(this, key, value); throw new DOMException('full', 'QuotaExceededError'); }; });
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
    open: async hash => { await page.goto(target + '#' + hash); await page.waitForSelector('#stage'); await page.evaluate(watchView); if (wide) await page.evaluate(() => document.fonts.ready); await api.advance(3); },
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
  await shoot(page, size, 'vesper-fullscreen.png');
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

// ---- the tools around the stage (tools on)
// The measures of a layout with tool areas: where the stage's cell is (between what the three areas and the bar take), and what the check demands of it.
const labelOf = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : e.classList[0] ? '.' + e.classList[0] : '');
async function areasOf(s) {
  return s.page.evaluate(() => {
    const main = document.querySelector('main'), box = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
    const shown = e => getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
    const label = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : e.classList[0] ? '.' + e.classList[0] : '');
    const area = name => [...main.children].filter(e => e.dataset.fs === name && shown(e)).map(e => ({ label: label(e), ...box(e) }));
    const canvas = document.getElementById('stage');
    return {
      visible: [...main.children].filter(shown).map(label), main: box(main), stage: box(document.querySelector('.stage')), deck: box(document.querySelector('.deck')),
      top: area('top'), left: area('left'), bottom: area('bottom'), canvas: box(canvas), backing: [canvas.width, canvas.height],
      scroll: { w: main.scrollWidth - main.clientWidth, h: main.scrollHeight - main.clientHeight, page: document.scrollingElement.scrollTop, mainTop: main.scrollTop },
      mode: document.documentElement.dataset.fullscreen,
    };
  });
}
// The stage fits its cell at 16:7, centred, touching both sides or the top and the bottom of it, and its picture is as large as its box.
async function cellOf(s, label) {
  const g = await areasOf(s), where = label + ' at ' + s.width + 'x' + s.height + ': ';
  const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1, where + what + ': ' + a + ' against ' + b);
  const cell = {
    x: Math.max(g.main.x, ...g.left.map(e => e.r)), y: Math.max(g.main.y, ...g.top.map(e => e.b)),
    r: g.main.r, b: Math.min(g.deck.y, ...g.bottom.map(e => e.y)),
  };
  cell.w = cell.r - cell.x; cell.h = cell.b - cell.y;
  const { stage } = g;
  near(stage.w * 7 / 16, stage.h, 'the stage is 16:7');
  near(stage.x + stage.w / 2, cell.x + cell.w / 2, 'the stage is centred across its cell');
  near(stage.y + stage.h / 2, cell.y + cell.h / 2, 'the stage is centred down its cell');
  assert.ok(stage.w <= cell.w + 1 && stage.h <= cell.h + 1, where + 'the stage fits its cell: ' + JSON.stringify({ stage, cell }));
  assert.ok(Math.abs(stage.w - cell.w) <= 1 || Math.abs(stage.h - cell.h) <= 1, where + 'the stage touches both sides or the top and the bottom of its cell: ' + JSON.stringify({ stage, cell }));
  assert.ok(g.scroll.w <= 0 && g.scroll.h <= 0 && g.scroll.page === 0 && g.scroll.mainTop === 0, where + 'no scrollbars on main: ' + JSON.stringify(g.scroll));
  assert.ok(Math.abs(g.backing[0] - g.canvas.w) <= 2 && Math.abs(g.backing[1] - g.canvas.h) <= 2, where + 'the picture is as large as its box (no stretched bitmap): ' + JSON.stringify({ backing: g.backing, canvas: g.canvas }));
  assert.ok(Math.abs(g.deck.y + g.deck.h - s.height) <= 1, where + 'the bar is at the bottom');
  return { ...g, cell };
}
// The stage takes a moment to follow a drawer or a panel (the page's observer runs in the next rendering step): wait until it stands still.
async function settled(s) {
  await s.page.waitForFunction(() => {
    const r = document.querySelector('.stage').getBoundingClientRect(), key = [r.x, r.y, r.width, r.height].join();
    const same = window.lastStage === key; window.lastStage = key; return same;
  }, null, { polling: 80 });
  await s.advance(2);
}
const tools = {
  state: s => s.page.evaluate(() => __builder.state()),
  // Where a world point is on screen: the canvas shows 1280 x 560 design pixels from the camera, whatever its CSS size.
  screenAt: async (s, x, y) => {
    const box = await s.stage.boundingBox(), { camera } = await tools.state(s);
    return { x: box.x + (x - camera) / 1280 * box.width, y: box.y + y / 560 * box.height };
  },
  // Pick the candle in the palette (when the drawer is in sight), click the stage where world point (300, 380) is, and see a candle land there; then undo it.
  async place(s, label, { pick = true, y = 380 } = {}) {
    const { page } = s;
    if (pick) await page.locator('#palette-candle').click();
    await s.stage.evaluate(c => c.scrollIntoView({ block: 'center' }));
    const before = (await tools.state(s)).level.entities.map(e => e.id), at = await tools.screenAt(s, 300, y);
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [at.x, at.y]), 'stage', label + ': the computed point is on the stage');
    await page.mouse.click(at.x, at.y);
    const after = (await tools.state(s)).level.entities, added = after.filter(e => !before.includes(e.id));
    assert.equal(added.length, 1, label + ': one part was placed');
    assert.equal(added[0].type, 'candle');
    assert.ok(Math.abs(added[0].x - 300) <= 6 && Math.abs(added[0].y - { 380: 409, 300: 341 }[y]) <= 1, label + ': the candle stands where the click was computed for world (300, ' + y + '): ' + [added[0].x, added[0].y]);
    await page.keyboard.press('Control+z');
    assert.deepEqual((await tools.state(s)).level.entities.map(e => e.id), before, label + ': undo takes it back');
  },
  visible: (s, selector) => s.page.locator(selector).isVisible(),
  folds: s => s.page.evaluate(() => ({
    classes: [...document.querySelectorAll('.fs-more,.fs-shut,.fs-list')].map(e => e.id),
    expanded: ['palette-toggle', 'bar-more', 'check-toggle'].map(id => document.getElementById(id).getAttribute('aria-expanded')),
    alert: document.getElementById('bar-more').hasAttribute('data-alert'),
  })),
  async open(browser, size, hash = 'builder', options = {}) {
    const s = await session(browser, { width: size[0], height: size[1], ...options });
    await s.open(hash); await waitDev(s.page, 'on'); await s.advance(3); await s.stage.focus();
    return s;
  },
  async enter(s) { await press(s, 'KeyF'); await s.waitMode('screen'); await settled(s); },
  async leave(s) { await press(s, 'KeyF'); await s.waitMode('off'); await settled(s); },
};
const closed = ['true', 'false', 'false'];   // aria-expanded of the palette toggle, More and the check toggle: the drawer is open, the two panels are closed

// ---- the builder around the stage, at one size
const normalWidth = new Map();   // a level button's width in each normal run, for the wide run to be wider than
async function builderStory(browser, size, options = {}) {
  const s = await tools.open(browser, size, 'builder', options), { page, advance } = s, at = size.join('x') + (options.wide ? ' with wide fonts' : '');
  assert.deepEqual(s.errors, []);
  // The width of a level button on the page, before fullscreen. The wide run must show buttons wider than the normal run of the same size: if none of the
  // stand-in fonts is installed, the @font-face falls back silently and the run would prove nothing.
  const buttonWidth = await page.evaluate(() => document.querySelector('#level-choice button').getBoundingClientRect().width);
  if (!options.wide) normalWidth.set(at, buttonWidth);
  else {
    const family = await page.evaluate(() => getComputedStyle(document.querySelector('#level-choice button')).fontFamily);
    assert.ok(family.startsWith('"Vesper Wide"'), 'the wide stand-in font is in use: ' + family);
    const normal = normalWidth.get(size.join('x'));
    assert.ok(normal > 0 && buttonWidth > normal * 1.05, 'a level button is wider with the stand-in font (' + buttonWidth.toFixed(1) + ' px against ' + normal + ' px): one of DejaVu Sans, Verdana and Arial must be installed');
  }
  for (const id of ['palette-toggle', 'bar-more', 'check-toggle']) assert.equal(await tools.visible(s, '#' + id), false, id + ' exists only in fullscreen');
  const x0 = (await tools.state(s)).level.entities.length;

  // Entering: the three areas hold the bar, the drawer and the level check.
  await tools.enter(s);
  let g = await cellOf(s, 'the builder in fullscreen');
  assert.deepEqual(g.visible, ['section#builder-bar', 'div.stage', 'button#palette-toggle', 'section#builder-palette', 'section#level-check', 'div.deck'], at + ': what is visible in the grid');
  assert.deepEqual(g.top.map(e => e.label), ['section#builder-bar'], 'the bar is on top');
  assert.deepEqual(g.left.map(e => e.label), ['button#palette-toggle', 'section#builder-palette'], 'the tab and the drawer stack from the left edge, in document order');
  assert.deepEqual(g.bottom.map(e => e.label), ['section#level-check'], 'the level check is at the bottom');
  const [tab, drawer] = g.left;
  assert.ok(Math.abs(tab.w - 28) <= 1 && Math.abs(drawer.w - 240) <= 1 && Math.abs(drawer.x - tab.r) <= 1 && tab.x <= 1, at + ': a 28 px tab and a drawer 240 px wide beside it: ' + JSON.stringify([tab, drawer]));
  assert.ok(Math.abs(drawer.h - g.cell.h) <= 1, 'the drawer is as high as its cell');
  assert.deepEqual(await tools.folds(s), { classes: [], expanded: closed, alert: false }, 'on entering the drawer is open and the panels are closed');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'stage', 'the keyboard is on the stage');
  const bar = g.top.reduce((n, e) => n + e.h, 0) + g.bottom.reduce((n, e) => n + e.h, 0) + g.deck.h;
  const rows = await page.evaluate(() => [...document.querySelectorAll('#builder-bar>.builder-row')].map(e => ({ keep: e.hasAttribute('data-fs-keep'), shown: getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0 || getComputedStyle(e).display === 'contents' })));
  assert.deepEqual(rows.map(r => r.keep), [true, false, false, true, false, false], 'rows 1 and 4 of the bar are kept');
  await shoot(page, size, 'vesper-fullscreen-builder.png');
  console.log('  ' + at + ': top ' + g.top[0].h.toFixed(0) + ' + bottom ' + g.bottom[0].h.toFixed(0) + ' + bar ' + g.deck.h.toFixed(0) + ' = ' + bar.toFixed(0) + ' px; stage ' + g.stage.w.toFixed(0) + ' wide with the drawer open');
  const tall = size[0] === 1366 && size[1] === 768;   // the size the budgets are written for
  if (tall) {
    assert.ok(bar <= 200, 'top, bottom and bar together are at most 200 px high: ' + bar);
    assert.ok(g.stage.w >= 1000, 'the stage is at least 1000 px wide with the drawer open: ' + g.stage.w);
  }
  if (size[0] >= 1366) assert.ok(g.top[0].h <= 4 + 2 * 30 + 4 + 8 + 2, 'the top area is at most two lines: ' + g.top[0].h);
  const strip = await page.evaluate(() => document.getElementById('minimap').getBoundingClientRect().height);
  assert.ok(strip <= 40.5, 'the minimap is at most 40 px high in fullscreen: ' + strip);

  // The drawer scrolls inside itself.
  const scroll = await page.evaluate(() => {
    const p = document.getElementById('builder-palette'), before = p.scrollHeight - p.clientHeight;
    p.scrollTop = 120;
    return { overflowY: getComputedStyle(p).overflowY, overflow: before, top: p.scrollTop, mainTop: document.querySelector('main').scrollTop, page: document.scrollingElement.scrollTop };
  });
  assert.equal(scroll.overflowY, 'auto');
  if (size[0] === 1366) assert.ok(scroll.overflow > 0 && scroll.top > 0, 'the drawer holds more than it shows and scrolls: ' + JSON.stringify(scroll));
  assert.ok(scroll.mainTop === 0 && scroll.page === 0, 'only the drawer scrolled');
  await page.evaluate(() => { document.getElementById('builder-palette').scrollTop = 0; });

  // A click at the computed position places a part there: drawer open, drawer closed, and again after leaving.
  await tools.place(s, at + ' drawer open');
  await page.locator('#palette-candle').click();
  await page.locator('#palette-toggle').click(); await settled(s);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'stage', 'the toggle does not take the keyboard from the stage');
  g = await cellOf(s, 'the drawer closed');
  assert.deepEqual(await tools.folds(s), { classes: ['builder-palette'], expanded: ['false', 'false', 'false'], alert: false });
  assert.equal(await tools.visible(s, '#builder-palette'), false, 'the drawer is shut');
  assert.ok(g.left.length === 1 && Math.abs(g.left[0].w - 28) <= 1, 'only the 28 px tab is left');
  if (tall) assert.ok(g.stage.w >= 1150, 'the stage is at least 1150 px wide with the drawer closed: ' + g.stage.w);
  await tools.place(s, at + ' drawer closed', { pick: false });
  await page.locator('#palette-toggle').click(); await settled(s);
  g = await cellOf(s, 'the drawer open again');

  // More: the four collapsed rows open as a panel over the stage; a click on the stage outside it still places a part, a click inside it does not.
  await page.locator('#palette-candle').click();   // picked while the drawer is in reach: the panel lies over its top
  const panelOnTop = async () => {
    // With the drawer open as well, the panel is on top of it: every control row can be pressed at its left end and the name field at its centre.
    const hits = await page.evaluate(() => {
      const drawer = document.getElementById('builder-palette'), field = document.getElementById('level-name').getBoundingClientRect();
      const rows = [...document.querySelectorAll('#builder-bar>.builder-row:not([data-fs-keep])')].filter(row => row.getClientRects().length > 0);
      const at = (x, y) => document.elementFromPoint(x, y);
      return {
        overflowX: [document.scrollingElement.scrollWidth - innerWidth, ...['main', '#builder-bar'].map(q => { const e = document.querySelector(q); return e.scrollWidth - e.clientWidth; })],
        drawerOpen: drawer.getClientRects().length > 0, drawerRight: drawer.getBoundingClientRect().right,
        field: at(field.x + field.width / 2, field.y + field.height / 2)?.id,
        rows: rows.map(row => { const r = row.getBoundingClientRect(), hit = at(r.x + 14, r.y + r.height / 2), y = r.y + r.height / 2, barRight = document.getElementById('builder-bar').getBoundingClientRect().right, ends = [barRight - 10, r.right - 2].map(x => at(x, y)); return { row: row.id || row.querySelector('input,button')?.id, inside: Boolean(hit && row.contains(hit)), rightEnd: ends.every(e => Boolean(e && row.contains(e))), rowRight: r.right, barRight, in: hit?.tagName + '#' + hit?.id + '.' + hit?.className, atRight: ends.map(e => e?.tagName + '#' + e?.id) }; }),
      };
    });
    assert.equal(hits.drawerOpen, true, 'the drawer is open under the panel');
    assert.ok(hits.overflowX.every(w => w <= 0), 'the full-width rows cause no horizontal overflow (page, main, bar): ' + JSON.stringify(hits.overflowX));
    assert.equal(hits.field, 'level-name', 'the name field is hit at its centre, not the drawer: ' + JSON.stringify(hits));
    for (const row of hits.rows) assert.ok(row.inside, 'the left end of the row ' + row.row + ' belongs to the row, not to the drawer: ' + JSON.stringify(row));
    for (const row of hits.rows) assert.ok(row.rightEnd, 'the right end of the row ' + row.row + ' (to the bar edge) belongs to the row, not to the stage: ' + JSON.stringify(row));
  };
  await page.locator('#bar-more').click(); await settled(s);
  await panelOnTop();   // before anything is pressed in it: Playwright's own click would hide the fault by waiting
  const opened = await areasOf(s);
  assert.ok(Math.abs(opened.top[0].h - g.top[0].h) <= 1 && Math.abs(opened.stage.w - g.stage.w) <= 1 && Math.abs(opened.stage.h - g.stage.h) <= 1, 'the panel takes no room from the stage: ' + JSON.stringify([opened.top[0].h, g.top[0].h, opened.stage.w, g.stage.w]));
  await page.locator('#level-name').fill('Probe'); await page.locator('#save-as').click(); await advance(2);   // gives My levels a row
  assert.equal(await page.evaluate(() => document.activeElement.id === 'level-name' || document.activeElement.id === 'stage'), true);
  await s.stage.focus();
  const panel = await page.evaluate(() => {
    const bar = document.getElementById('builder-bar'), b = bar.getBoundingClientRect(), stage = document.querySelector('.stage').getBoundingClientRect();
    const rows = [...bar.querySelectorAll(':scope>.builder-row:not([data-fs-keep])')].map(row => { const r = row.getBoundingClientRect(); return { id: row.id || row.querySelector('input,button')?.id, shown: row.getClientRects().length > 0, y: r.y, b: r.bottom, x: r.x, r: r.right }; });
    return { rows, bar: { y: b.y, b: b.bottom, h: b.height }, stage: { y: stage.y, b: stage.bottom }, expanded: document.getElementById('bar-more').getAttribute('aria-expanded'), cls: bar.classList.contains('fs-more') };
  });
  assert.equal(panel.expanded, 'true'); assert.equal(panel.cls, true);
  assert.equal(panel.rows.length, 4, 'four rows are collapsed');
  assert.ok(panel.rows.every(r => r.shown), 'all four are in the panel (My levels has one now): ' + JSON.stringify(panel.rows));
  const sorted = [...panel.rows].sort((a, b) => a.y - b.y);
  for (let i = 0; i < sorted.length; i++) {
    assert.ok(sorted[i].y >= panel.bar.b - 1, 'the panel starts under the bar');
    if (i) assert.ok(sorted[i].y >= sorted[i - 1].b - 1, 'the rows of the panel stack without overlap: ' + JSON.stringify(sorted));
  }
  assert.ok(sorted[0].y < panel.stage.b && sorted.at(-1).b > panel.stage.y, 'the panel lies over the stage');
  await panelOnTop();
  await tools.place(s, at + ' More open', { pick: false });
  const inside = await page.evaluate(rows => { const r = rows[0]; return { x: r.r - 24, y: (r.y + r.b) / 2 }; }, sorted);
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.builder-row')?.id || document.elementFromPoint(x, y)?.tagName, [inside.x, inside.y]);
  assert.notEqual(hit, 'CANVAS', 'a point inside the panel is not the stage');
  const n = (await tools.state(s)).level.entities.length;
  await page.mouse.click(inside.x, inside.y);
  assert.equal((await tools.state(s)).level.entities.length, n, 'a click inside the panel places nothing');
  await page.locator('#bar-more').click();
  assert.deepEqual(await tools.folds(s), { classes: [], expanded: closed, alert: false });
  await page.evaluate(() => { for (const e of document.querySelectorAll('#builder-bar>.builder-row:not([data-fs-keep])')) if (e.getClientRects().length) throw new Error('a row is still open'); });

  // A shelf with a badge out of reach gives the level check something to say: a list with an item.
  await page.locator('#tool-shelf').click();
  const a = await tools.screenAt(s, 900, 100), b = await tools.screenAt(s, 1000, 100);
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
  await page.locator('#palette-badge').click();
  const badge = await tools.screenAt(s, 950, 90);
  await page.mouse.click(badge.x, badge.y);
  await page.locator('#check-list li').first().waitFor({ state: 'attached' });
  await page.locator('#tool-select').click();

  // The check toggle opens the list above the bottom strip and closes it.
  await page.locator('#check-toggle').click();
  const check = await page.evaluate(() => {
    const box = document.getElementById('level-check').getBoundingClientRect(), scope = document.getElementById('check-scope').getBoundingClientRect(), list = document.getElementById('check-list');
    return { top: box.y, scope: { shown: document.getElementById('check-scope').getClientRects().length > 0, y: scope.y, b: scope.bottom }, items: list.children.length, listBottom: list.getBoundingClientRect().bottom, listShown: list.getClientRects().length > 0,
      expanded: document.getElementById('check-toggle').getAttribute('aria-expanded'), stage: document.querySelector('.stage').getBoundingClientRect().height };
  });
  assert.equal(check.expanded, 'true'); assert.ok(check.scope.shown && check.scope.b <= check.top + 1, 'the note opens just above the bottom strip: ' + JSON.stringify(check));
  assert.ok(check.items > 0, 'the list has an item to show');
  assert.ok(check.listShown && check.listBottom <= check.scope.y + 1, 'the list opens above the note: ' + JSON.stringify(check));
  assert.ok(Math.abs(check.stage - g.stage.h) <= 1, 'the open list takes no room from the stage');
  await tools.place(s, at + ' check list open', { y: 300 });   // higher up: the open list lies over the lower part of a small stage
  await page.locator('#check-toggle').click();
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');   // the badge and the shelf
  assert.deepEqual(await tools.folds(s), { classes: [], expanded: closed, alert: false });
  assert.equal(await tools.visible(s, '#check-scope'), false, 'and the note goes with it');

  // While paused, a toggle repaints at the new size: no stretched picture after any of them.
  await press(s, 'KeyP'); await advance(3);
  assert.equal(await s.verb(), 'Play', 'the game is paused');
  for (const id of ['palette-toggle', 'palette-toggle', 'bar-more', 'bar-more', 'check-toggle', 'check-toggle']) {   // (an open panel lies over the tab)
    await page.locator('#' + id).click(); await settled(s);
    await cellOf(s, 'paused after ' + id);
  }
  await press(s, 'KeyP'); await advance(2);
  assert.equal(await s.verb(), 'Pause');

  // Whatever is open when the screen is left is closed again, and the page looks as it did.
  assert.deepEqual(await tools.folds(s), { classes: [], expanded: closed, alert: false });
  await page.locator('#palette-toggle').click(); await page.locator('#bar-more').click(); await page.locator('#check-toggle').click(); await settled(s);
  assert.deepEqual((await tools.folds(s)).classes.sort(), ['builder-bar', 'builder-palette', 'level-check']);
  await s.stage.focus(); await press(s, 'KeyF'); await s.waitMode('off'); await settled(s);
  assert.deepEqual(await tools.folds(s), { classes: [], expanded: closed, alert: false }, 'leaving closes the panels and opens the drawer');
  assert.equal(await page.evaluate(() => document.querySelector('.stage').getAttribute('style')), null, 'nothing is left on the stage');
  assert.equal(await page.evaluate(() => document.querySelector('main').getAttribute('style')), null);
  assert.equal((await tools.state(s)).level.entities.length, x0, 'no part is left behind by the probes');
  await tools.place(s, at + ' after leaving');
  assert.equal(await s.verb(), 'Pause');
  assert.deepEqual(s.errors.filter(e => !/Fullscreen is blocked/.test(e)), [], 'no console or page error at ' + at);
  assert.deepEqual(s.external, [], 'works offline');
  await s.close();
}

// ---- the screen is left, and the page is as it was: the same picture, nothing open, nothing stuck
async function builderPicture(browser) {
  const s = await tools.open(browser, [1366, 768]), { page, advance } = s;
  await tools.enter(s); await tools.leave(s); await advance(3);   // a first round trip settles the focus ring
  await press(s, 'KeyP'); await advance(4);
  assert.equal(await s.verb(), 'Play');
  await page.mouse.move(0, 0); await advance(2);
  const before = await page.screenshot();
  await tools.enter(s);
  await page.locator('#palette-toggle').click(); await page.locator('#bar-more').click(); await page.locator('#check-toggle').click(); await settled(s);
  await tools.leave(s); await advance(3);
  assert.deepEqual(await tools.folds(s), { classes: [], expanded: closed, alert: false });
  await page.mouse.move(0, 0); await advance(2);
  assert.ok(before.equals(await page.screenshot()), 'the builder page looks the same after entering, opening everything and leaving');
  assert.deepEqual(s.errors, []);
  await s.close();
}

// ---- the tools are switched off and on again while the screen is full
async function switchedInFullscreen(browser) {
  const s = await tools.open(browser, [1366, 768]), { page, advance } = s;
  await tools.enter(s);
  await page.locator('#palette-toggle').click(); await page.locator('#bar-more').click(); await page.locator('#check-toggle').click(); await settled(s);
  assert.deepEqual((await tools.folds(s)).classes.sort(), ['builder-bar', 'builder-palette', 'level-check']);
  await press(s, 'F2'); await waitDev(page, 'off'); await settled(s);
  // The game alone: the three areas are empty, nothing of the builder shows, and nothing of it is left open or marked.
  await layoutOf(s, 'the tools switched off in fullscreen', { expectMode: 'screen' });
  const g = await areasOf(s);
  assert.deepEqual([g.top, g.left, g.bottom], [[], [], []], 'the three areas are empty');
  for (const id of ['builder-bar', 'builder-palette', 'palette-toggle', 'bar-more', 'level-check', 'check-toggle', 'stage-overlay', 'cues', 'minimap']) {
    assert.equal(await tools.visible(s, '#' + id), false, id + ' is out of sight');
  }
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('[data-fs]')].every(e => e.getClientRects().length === 0)), true, 'no element of an area takes room');
  assert.deepEqual(await tools.folds(s), { classes: [], expanded: closed, alert: false }, 'nothing of the builder is left open');
  assert.equal(await s.mode(), 'screen', 'the screen is still full');
  assert.equal(await s.verb(), 'Pause', 'the game goes on');
  // Switched on again: the builder's own scene is chosen by the link (the scene row is hidden in fullscreen), and the areas fill.
  await press(s, 'F2'); await waitDev(page, 'on');
  if (!await tools.visible(s, '#builder-bar')) await page.evaluate(() => { location.hash = '#builder'; });
  await page.waitForFunction(() => document.getElementById('builder-bar')?.getClientRects().length > 0, null, { polling: 50 });
  await settled(s);
  const filled = await cellOf(s, 'the tools switched on in fullscreen');
  assert.deepEqual(filled.top.map(e => e.label), ['section#builder-bar']);
  assert.deepEqual(filled.left.map(e => e.label), ['button#palette-toggle', 'section#builder-palette']);
  assert.deepEqual(filled.bottom.map(e => e.label), ['section#level-check']);
  assert.deepEqual(await tools.folds(s), { classes: [], expanded: closed, alert: false });
  await tools.place(s, 'after the tools came back');
  await tools.leave(s);
  assert.deepEqual(s.errors, []);
  await s.close();
}

// ---- a storage note that sits in a closed panel is not invisible
async function storageNote(browser, size) {
  const s = await tools.open(browser, size, 'builder', { failStorage: true }), { page } = s;
  await tools.enter(s);
  // The builder finds the storage unusable when it starts and says so in the bar: the note is there from the start.
  await page.waitForFunction(() => document.getElementById('storage-note').textContent !== '', null, { polling: 50 });
  assert.equal((await tools.folds(s)).alert, true, 'the More button is marked while the panel is closed');
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.getElementById('bar-more'), '::after').content), 'none', 'and the mark is drawn');
  await page.locator('#bar-more').click();
  assert.equal((await tools.folds(s)).alert, false, 'open, the note itself is in sight and the mark goes');
  assert.equal(await tools.visible(s, '#storage-note'), true);
  // The note is read in full: no horizontal scrolling in its row, and its box lies inside the row and the window.
  const note = await page.evaluate(() => { const n = document.getElementById('storage-note'), r = n.getBoundingClientRect(), row = n.closest('.builder-row'), q = row.getBoundingClientRect(); return { right: r.right, left: r.left, rowRight: q.right, rowLeft: q.left, scroll: row.scrollWidth - row.clientWidth, width: innerWidth, text: n.scrollWidth - n.clientWidth }; });
  assert.ok(note.scroll <= 0 && note.text <= 0 && note.right <= note.rowRight + 1 && note.left >= note.rowLeft - 1 && note.right <= note.width, size.join('x') + ': the note is fully in sight: ' + JSON.stringify(note));
  await page.locator('#bar-more').click();
  assert.equal((await tools.folds(s)).alert, true, 'closed again: marked again');
  await tools.leave(s);
  assert.deepEqual(s.errors.filter(e => !/QuotaExceeded|storage/i.test(e)), []);
  await s.close();
}

// ---- a film study: the cue buttons on top, the timeline in the bar
async function filmStory(browser, size) {
  const s = await tools.open(browser, size, 'action'), { page } = s, at = size.join('x');
  await tools.enter(s);
  const g = await cellOf(s, 'the film study in fullscreen');
  assert.deepEqual(g.top.map(e => e.label), ['div#cues'], at + ': the cues are on top');
  assert.deepEqual(g.left.concat(g.bottom), [], 'nothing else is around the stage');
  assert.ok(g.top[0].b <= g.stage.y + 1 && g.top[0].y >= g.main.y - 1, 'the cues are above the stage');
  const inBar = await page.evaluate(() => { const clock = document.getElementById('film-clock').getBoundingClientRect(), deck = document.querySelector('.deck').getBoundingClientRect(); return clock.width > 0 && clock.y >= deck.y - 1 && clock.bottom <= deck.bottom + 1; });
  assert.equal(inBar, true, 'the timeline is in the bar');
  assert.equal(await page.locator('#cues .cue').count(), 5, 'the cue buttons are there');
  assert.equal(await tools.visible(s, '#builder-bar'), false);
  await tools.leave(s);
  assert.deepEqual(s.errors, []);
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
    if (!values.game) {
      await typing(browser);
      for (const size of sizes) await builderStory(browser, size);
      await builderStory(browser, [1366, 768], { wide: true });
      await builderPicture(browser);
      await switchedInFullscreen(browser);
      await storageNote(browser, [1366, 768]); await storageNote(browser, [1000, 600]);
      for (const size of small) await builderStory(browser, size);
      for (const size of sizes) await filmStory(browser, size);
    }
    console.log('Verified fullscreen' + (values.game ? ' on the game-only page' : '') + ': key and button, three sizes, no pause, no stuck key, Escape and P, the refused request, the picture after leaving' + (values.game ? '.' : ', F in a text field, the tools around the stage.'));
  }
  finally { await browser.close(); }
})().catch(error => {
  if (process.env.GITHUB_ACTIONS) console.error('::error title=Vesper fullscreen check::' + String(error.stack || error).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A'));
  console.error(error); process.exitCode = 1;
});
