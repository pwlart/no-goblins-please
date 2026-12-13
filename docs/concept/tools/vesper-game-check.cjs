// Prove that the game runs alone, and that the development tools come and go cleanly.
// A first visit has the tools off: none of their scripts is loaded, none of their globals exists, none of their markup shows, nothing
// is written to storage. The four game scenes start and the crossing is replayed to its first checkpoint with the golden inputs.
// Then the tools are switched on (button and F2), the builder places one part per click, god mode, slow motion and a look-away view are
// set, and the tools are switched off: the page is a fresh crossing, the courier has no god mode and no look, the game runs at 60
// ticks a second again, Ctrl+Z, Delete and a press on the stage change nothing, and no builder key is written. Three more on/off
// cycles still place one part per click. A stored 'on' survives a reload, a fresh profile opening #builder switches on by itself,
// and a tool script that cannot be loaded leaves the game running with a notice.
//   --file <html>   check a packed page instead of the checkout (the whole pack: every case of the plain page that does not need a tool
//                   file to take away)
//   --game          with --file: the file is the game-only pack (pack-vesper.cjs --game). It has no switch, no tool markup and no tool
//                   script: F2 and the old tool links do nothing, the four game scenes start, the crossing is replayed to its first
//                   checkpoint, nothing is stored, nothing is requested from outside, and no console error appears.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { waitDev, devKey } = require('./vesper-dev-helper.cjs');
const { values } = parseArgs({ options: { file: { type: 'string' }, game: { type: 'boolean' } } });
if (values.game && !values.file) throw new Error('--game checks a game-only pack: give it with --file');

const { toolScripts, toolGlobals } = require('./vesper-tool-list.cjs');
const dt = 16.667;   // just over one 60 Hz tick, so every frame steps exactly once
// The golden crossing's first inputs (docs/concept/tools/tests/vesper-golden.test.cjs): [tick, held buttons]. The lantern is lit about tick 200.
const goldenStart = [[0, 'r'], [34, 'j'], [74, 'd'], [90, 'dj'], [91, ''], [107, 'r'], [131, 'jr'], [159, 'r'], [198, 'w'], [199, 'j']];
const keyOf = { r: 'ArrowRight', j: 'Space', d: 'ArrowDown', w: 'KeyK' };

// A frame clock the check drives by hand, a record of the view the game draws last (it holds the running state), and a log of storage writes.
function install() {
  let now = performance.now(), next = 0; const queue = new Map();
  window.requestAnimationFrame = fn => { queue.set(++next, fn); return next; };
  window.cancelAnimationFrame = id => queue.delete(id);
  window.advance = (n, step) => { for (let i = 0; i < n; ++i) { now += step; for (const [id, fn] of [...queue]) if (queue.delete(id)) fn(now); } };
  window.pending = () => queue.size;   // the frames asked for and not yet run
  window.writes = [];
  for (const name of ['setItem', 'removeItem', 'clear']) {
    const original = Storage.prototype[name];
    Storage.prototype[name] = function (k, ...rest) { window.writes.push(name + ':' + k); return original.call(this, k, ...rest); };
  }
}
const watchView = () => {
  const draw = VesperPlayArt.draw;
  VesperPlayArt.draw = (d, v) => { window.lastView = v; return draw(d, v); };
};

async function session(browser, { hash = 'play' } = {}) {
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 1100 } });
  const errors = [], external = [];
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  await context.addInitScript(install);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const target = pathToFileURL(path.resolve(values.file || path.join(__dirname, '../demos/vesper-lines/index.html'))).href;
  const api = {
    context, page, errors, external, target,
    advance: (n = 1) => page.evaluate(([n, step]) => window.advance(n, step), [n, dt]),
    stage: page.locator('#stage'),
    state: () => page.evaluate(() => document.documentElement.dataset.devTools),
    facts: () => page.locator('#stage').evaluate(s => ({ ...s.dataset })),
    open: async (h = hash) => { await page.goto(target + '#' + h); await page.waitForSelector('#stage'); },
    close: () => context.close(),
  };
  return api;
}

// ---- the four game scenes start
async function fourScenes(s) {
  const { page, advance } = s;
  for (const [name, fact] of [['play', 'checkpoint'], ['watch', 'practiceWatch'], ['toad', 'practiceToad'], ['belfry', 'practiceBelfry']]) {
    await page.locator('#mode-' + name).click(); await advance(3);
    assert.equal(await page.locator('#mode-' + name).getAttribute('aria-pressed'), 'true', name + ' is selected');
    assert.notEqual((await s.facts())[fact], undefined, name + ' shows its facts');
    if (name !== 'play') assert.equal((await s.facts())[fact], 'true', name + ' is the practice it says');
    assert.equal(await page.locator('#fallback').isVisible(), false);
  }
}
// ---- the crossing replayed with the golden inputs reaches the first checkpoint
async function goldenReplay(s) {
  const { page, advance, stage } = s;
  await page.locator('#mode-play').click(); await page.locator('#restart-crossing').click(); await advance(2);
  await stage.focus();
  const held = new Set();
  for (let tick = 0; tick < 230; tick++) {
    const entry = goldenStart.filter(([at]) => at <= tick).at(-1)[1];
    const want = new Set([...entry].map(c => keyOf[c]));
    for (const k of held) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
    await advance(1);
  }
  for (const k of held) await page.keyboard.up(k);
  const reached = await s.facts();
  assert.ok(Number(reached.checkpoint) >= 1, 'the golden inputs reach the first lantern: ' + JSON.stringify(reached));
  assert.equal(reached.retries, '0');
  return reached;
}

// The event listeners on the page's main objects as a sorted list of "target type capture handler-place", through the browser's debugging
// interface. Two lists of one page are compared, so the listeners the test driver itself adds cancel out.
async function listenerSet(context, page) {
  const cdp = await context.newCDPSession(page);
  const urls = new Map();
  cdp.on('Debugger.scriptParsed', e => urls.set(e.scriptId, e.url));
  await cdp.send('Debugger.enable');
  const entries = [];
  const targets = [['window', 'window'], ['document', 'document'], ...['#stage', '#minimap', '#tuning-canvas', '#scrub', '#depth', '#mode-builder'].map(q => [q, 'document.querySelector(' + JSON.stringify(q) + ')'])];
  try {
    for (const [name, expression] of targets) {
      const { result } = await cdp.send('Runtime.evaluate', { expression });
      if (!result.objectId) continue;
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
      for (const l of listeners) entries.push([name, l.type, l.useCapture ? 'capture' : 'bubble', (urls.get(l.scriptId) || '?').split('/').pop() + ':' + l.lineNumber + ':' + l.columnNumber].join(' '));
    }
  } finally { await cdp.detach(); }
  return entries.sort();
}

async function check(browser) {
  // ---- 1. first visit: tools off, nothing of them loaded or visible, nothing stored
  const s = await session(browser);
  const { page, advance, stage } = s;
  await s.open('play');
  await advance(3);
  assert.equal(await s.state(), 'off', 'a first visit has the tools off');
  assert.equal(await page.evaluate(names => names.filter(n => n in globalThis), toolGlobals).then(a => a.join()), '', 'no tool global is defined');
  assert.equal(await page.evaluate(names => [...document.scripts].filter(x => x.src && !x.type).map(x => x.getAttribute('src')).filter(n => names.includes(n)).join(), toolScripts), '', 'no tool script is loaded');
  const toolElements = await page.evaluate(() => [...document.querySelectorAll('[data-dev]')].filter(e => e.tagName !== 'SCRIPT').map(e => ({ id: e.id, shown: e.getClientRects().length > 0 })));
  assert.ok(toolElements.length >= 10, 'the tool markup is on the page, hidden: ' + toolElements.length);
  assert.deepEqual(toolElements.filter(e => e.shown), [], 'no tool markup is visible');
  assert.equal(await page.locator('#fallback').isVisible(), false, 'WebGL must initialise');
  assert.equal(await page.evaluate(() => localStorage.length), 0, 'the tools off write nothing to storage');
  const button = page.locator('#dev-tools');
  const hasSources = await page.evaluate(() => Boolean(document.querySelector('script[data-dev][src]')));
  assert.equal(await button.isVisible(), true, 'the switch is on the page');
  assert.equal(await button.getAttribute('aria-pressed'), 'false');
  // The crossing at rest, then its walk: 60 frames of ArrowRight are the measure of the tick rate for the rest of the run.
  const spawn = await s.facts();
  assert.equal(spawn.checkpoint, '0');
  const walk = async () => {
    await page.locator('#restart-crossing').click(); await advance(2);
    const from = Number((await s.facts()).playerX);
    await stage.focus(); await page.keyboard.down('ArrowRight'); await advance(60); await page.keyboard.up('ArrowRight');
    return Number((await s.facts()).playerX) - from;
  };
  const walked = await walk();
  assert.ok(walked > 20, 'the courier walks: ' + walked);

  await fourScenes(s);
  const reached = await goldenReplay(s);
  assert.deepEqual(s.errors, [], 'no console or page error with the tools off');

  const firstVisitListeners = await listenerSet(s.context, page);
  assert.ok(firstVisitListeners.length > 10, 'the listener list is read: ' + firstVisitListeners.length);

  // ---- 4. switch on by the button and by F2
  await button.click(); await waitDev(page, 'on');
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => localStorage.getItem('vesper-dev-tools')), 'on', 'the choice is kept');
  assert.equal(await page.evaluate(names => names.filter(n => !(n in globalThis) && n !== '__builder').join(), toolGlobals), '', 'the tool globals are defined');
  assert.equal(await page.locator('#mode-builder').isVisible(), true, 'the builder tile appears');
  await page.keyboard.press('F2'); await waitDev(page, 'off');
  assert.equal(await page.evaluate(() => localStorage.getItem('vesper-dev-tools')), null, 'off leaves no key');
  assert.equal(await page.locator('#mode-builder').isVisible(), false);
  await page.keyboard.press('F2'); await waitDev(page, 'on');
  assert.equal(await page.locator('#mode-builder').isVisible(), true, 'F2 switches on again');

  // ---- 5. the builder: one click, one part
  await page.evaluate(watchView);
  const builder = () => page.evaluate(() => __builder.state());
  const clickStage = async (x, y) => {
    const box = await stage.boundingBox(), st = await builder();
    await page.mouse.click(box.x + (x - st.camera) / 1280 * box.width, box.y + y / 560 * box.height);
  };
  const enterBuilder = async () => { await page.locator('#mode-builder').click(); await advance(3); await page.evaluate(watchView); };
  const place = async x => {
    const before = await builder();
    await page.locator('#palette-candle').click();
    await clickStage(x, 380); await advance(2);
    const after = await builder();
    assert.equal(after.level.entities.length, before.level.entities.length + 1, 'one click places one part');
    assert.equal(after.undoDepth, before.undoDepth + 1, 'and is one undo step');
  };
  await enterBuilder();
  assert.equal(await page.locator('#mode-builder').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#builder-bar').isVisible(), true);
  await place(300);

  // ---- 6. god mode, slow motion and a look-away view, then off
  assert.equal((await builder()).god, true, 'god mode starts on in the builder');
  await page.locator('#slow-motion').click(); await page.locator('#slow-motion').click();
  assert.equal((await builder()).speed, 0.25);
  const ticksOf = () => page.evaluate(() => window.lastView.playState.ticks);
  const t0 = await ticksOf(); await advance(60); const slowTicks = (await ticksOf()) - t0;
  assert.ok(slowTicks <= 20, 'slow motion runs the builder at a quarter: ' + slowTicks + ' ticks in 60 frames');
  const strip = await page.locator('#minimap').boundingBox();
  await page.locator('#minimap').click({ position: { x: strip.width * .8, y: strip.height / 2 } }); await advance(2);
  assert.ok((await builder()).look, 'a look-away view is set');
  const oldWorld = await page.evaluateHandle(() => window.lastView.playState);
  assert.equal(await oldWorld.evaluate(w => w.god === true && Boolean(w.look)), true, 'the running state carries god and look');
  await page.evaluate(() => { window.writes.length = 0; });
  await button.click(); await waitDev(page, 'off');
  const storedAfterOff = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('vesper-builder')).map(k => [k, localStorage.getItem(k)])));
  await page.evaluate(() => { window.writes.length = 0; });
  assert.equal(await page.locator('#mode-play').getAttribute('aria-pressed'), 'true', 'the scene is play');
  await advance(3);
  assert.equal(await oldWorld.evaluate(w => w.god === false && !('look' in w)), true, 'the old state lost god mode and its look');
  assert.deepEqual(await page.evaluate(() => ({ god: window.lastView.playState.god ?? false, look: 'look' in window.lastView.playState, tint: window.lastView.tint ?? false })),
    { god: false, look: false, tint: false }, 'the new state has no god mode, no look and no tint');
  const fresh = await s.facts();
  assert.equal(fresh.checkpoint, '0'); assert.equal(fresh.retries, '0'); assert.equal(fresh.throws, '0');
  assert.equal(fresh.playerX, spawn.playerX, 'a fresh crossing stands where the first one began');
  assert.equal(await stage.evaluate(c => c.style.cursor), '', 'no cursor of the builder is left');
  assert.equal(await stage.evaluate(c => c.parentElement.classList.contains('building')), false);
  assert.equal(await page.locator('#builder-bar').isVisible(), false);
  assert.equal(await page.evaluate(() => '__builder' in globalThis), false);
  const walkedAgain = await walk();
  assert.equal(walkedAgain, walked, 'the game runs at its own speed again');
  const t1 = await ticksOf(); await advance(60); assert.ok((await ticksOf()) - t1 >= 58, 'sixty ticks a second');
  // Keys and pointer of the builder do nothing now.
  await page.keyboard.press('KeyP'); await advance(1);
  const levelBefore = await page.evaluate(() => JSON.stringify(window.lastView.playState.level));
  const factsBefore = await s.facts();
  await stage.focus();
  await page.keyboard.press('Control+z'); await page.keyboard.press('Delete'); await page.keyboard.press('Backspace');
  const box = await stage.boundingBox();
  await page.mouse.click(box.x + box.width * .4, box.y + box.height * .5); await page.mouse.click(box.x + box.width * .6, box.y + box.height * .5, { button: 'right' });
  await advance(3);
  assert.equal(await page.evaluate(() => JSON.stringify(window.lastView.playState.level)), levelBefore, 'the level did not change');
  assert.deepEqual(await s.facts(), factsBefore, 'the courier did not move');
  assert.deepEqual(await page.evaluate(() => window.writes.filter(w => /vesper-builder/.test(w))), [], 'no builder key is written after off');
  assert.deepEqual(await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('vesper-builder')).map(k => [k, localStorage.getItem(k)]))), storedAfterOff, 'no builder key changed after off');
  assert.deepEqual(await listenerSet(s.context, page), firstVisitListeners, 'off leaves the listeners of a first visit');

  // ---- 7. three more cycles: still one part per click
  for (let cycle = 0; cycle < 3; cycle++) {
    await button.click(); await waitDev(page, 'on');
    await enterBuilder();
    await place(340 + cycle * 30);
    if (cycle < 2) { await button.click(); await waitDev(page, 'off'); }
  }
  assert.deepEqual(s.errors, [], 'no error in the cycles');
  await button.click(); await waitDev(page, 'off');
  assert.deepEqual(await listenerSet(s.context, page), firstVisitListeners, 'the listeners do not grow over more cycles');

  // ---- 7b. an edit followed at once by off: the pending autosave is flushed once, and nothing is written after
  await button.click(); await waitDev(page, 'on'); await enterBuilder();
  const autosave = () => page.evaluate(() => localStorage.getItem('vesper-builder-autosave'));
  const autosaves = () => page.evaluate(() => window.writes.filter(w => w === 'setItem:vesper-builder-autosave').length);
  const storedBefore = await autosave();
  await page.evaluate(() => { window.writes.length = 0; });
  await page.locator('#palette-candle').click(); await clickStage(420, 380);
  // Whether the 500 ms timer has fired already depends on the machine; the property does not: the edit is written exactly once by the
  // time the tools are off (by the timer or by the flush of switching off), and never again afterwards.
  await button.click(); await waitDev(page, 'off');
  assert.equal(await autosaves(), 1, 'the edit was written exactly once by the time the tools are off (a pending autosave is flushed once)');
  assert.notEqual(await autosave(), storedBefore, 'and the edit is in storage');
  await page.evaluate(() => { window.writes.length = 0; });
  await page.waitForTimeout(700);
  assert.deepEqual(await page.evaluate(() => window.writes.filter(w => /vesper-builder/.test(w))), [], 'no timer of the builder writes after off (waited past the autosave delay)');

  // ---- 7c. what the kit and the studies leave behind
  const until = async (label, test) => {
    for (let i = 0; i < 60; i++) { if (await test()) return; await advance(5); await page.waitForTimeout(40); }
    assert.fail('gave up waiting for ' + label);
  };
  await button.click(); await waitDev(page, 'on');
  assert.ok(await page.locator('#cues .cue').count() > 0 && await page.locator('#sound-choice option').count() > 0, 'the tools filled their lists');
  await page.locator('#tuning > summary').click();
  await until('the panel', () => page.locator('#tuning-canvas[data-ready=true]').count());
  await page.locator('#glow').click(); await page.locator('#depth').click();
  await page.locator('#mode-action').click(); await advance(3);
  await page.locator('#slow').click();
  assert.equal(await page.locator('#slow').getAttribute('aria-pressed'), 'true');
  await page.locator('.sound-library > summary').click();
  await page.locator('#audition-sound').click();
  await button.click(); await waitDev(page, 'off');   // at once: the audition may still be unlocking the sound
  await advance(3); await page.waitForTimeout(300);
  assert.equal(await page.locator('#cues .cue').count(), 0, 'the cue buttons are gone');
  assert.equal(await page.locator('#sound-choice option').count(), 0, 'the sound list is empty');
  assert.equal(await page.locator('#tuning-canvas[data-ready=true]').count(), 0, 'the panel is destroyed');
  assert.equal(await page.evaluate(() => document.getElementById('tuning').open), false, 'the drawer is closed');
  assert.equal(await page.locator('#sound-status').innerText(), '', 'no audition text is left');
  for (const [name, pressed] of [['glow', 'true'], ['depth', 'true'], ['slow', 'false']]) {
    assert.equal(await page.locator('#' + name).getAttribute('aria-pressed'), pressed, name + ' is back to how a fresh page has it');
  }
  assert.equal(await page.locator('#mode-play').getAttribute('aria-pressed'), 'true');
  await button.click(); await waitDev(page, 'on');
  assert.equal(await page.evaluate(() => document.getElementById('tuning').open), false, 'on again: the drawer starts closed');
  await page.locator('#tuning > summary').click();
  await until('the panel again', () => page.locator('#tuning-canvas[data-ready=true]').count());
  await button.click(); await waitDev(page, 'off');
  assert.deepEqual(s.errors, [], 'no error in the kit and studies cleanup');

  // ---- 8. a stored 'on' survives a reload
  await button.click(); await waitDev(page, 'on');
  await page.reload(); await waitDev(page, 'on');
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => typeof VesperBuilderUI), 'object');
  assert.deepEqual(s.external, [], 'entire page works offline');
  assert.deepEqual(s.errors, []);
  await s.close();

  // ---- 9. a fresh profile opening #builder switches on by itself
  const f = await session(browser);
  await f.open('builder'); await waitDev(f.page, 'on');
  assert.equal(await f.page.locator('#mode-builder').getAttribute('aria-pressed'), 'true');
  assert.equal(await f.page.locator('#builder-bar').isVisible(), true);
  assert.equal(await f.page.evaluate(() => __builder.state().active), true);
  assert.deepEqual(f.errors, []);
  await f.close();
  // An unknown hash is the crossing, with the tools still off.
  const u = await session(browser);
  await u.open('nowhere'); await u.advance(2);
  assert.equal(await u.state(), 'off');
  assert.equal(await u.page.locator('#mode-play').getAttribute('aria-pressed'), 'true');
  await u.close();

  // ---- 10. a tool script that is missing: state failed, a notice, the crossing still plays; a stored 'on' is forgotten, so the next reload is off
  // (A packed page carries its tool scripts inside the page; there is no file to take away.)
  if (hasSources) {
    const m = await session(browser);
    await m.context.route(/panel\.js$/, route => route.abort());
    await m.open('play'); await m.advance(2);
    await m.page.evaluate(storageKey => localStorage.setItem(storageKey, 'on'), devKey);
    await m.page.reload(); await waitDev(m.page, 'failed');
    assert.equal(await m.page.locator('#dev-tools-note').isVisible(), true, 'the notice shows');
    assert.match(await m.page.locator('#dev-tools-note').innerText(), /could not be loaded/);
    assert.equal(await m.page.locator('#dev-tools').isDisabled(), true);
    assert.equal(await m.page.locator('#mode-builder').isVisible(), false, 'no tool is started');
    assert.equal(await m.page.locator('#fallback').isVisible(), false);
    assert.equal(await m.page.evaluate(storageKey => localStorage.getItem(storageKey), devKey), null, 'the failed stored choice is forgotten');
    await m.advance(2);
    const home = Number((await m.facts()).playerX);
    await m.stage.focus(); await m.page.keyboard.down('ArrowRight'); await m.advance(60); await m.page.keyboard.up('ArrowRight');
    assert.ok(Number((await m.facts()).playerX) > home + 20, 'the crossing still plays');
    await m.page.reload(); await m.advance(3);
    assert.equal(await m.state(), 'off', 'after the reload the tools are off');
    assert.equal(await m.page.locator('#dev-tools').isDisabled(), false, 'and the switch works again');
    assert.equal(await m.page.evaluate(storageKey => localStorage.getItem(storageKey), devKey), null, 'storage no longer holds on');
    await m.close();
  }

  // ---- 10b. a tool that stops while the game is paused takes its scene with it at once (a test tool rides on the last tool script)
  if (hasSources) {
    const p = await session(browser);
    const tripTool = `;VesperShell.register({name:'trip',scenes:{trip:{kind:'play',track:'action',restart:'Restart trip',hint:'h',world:()=>VesperPlay.create({}),intro:'i',stage:'s',opponent:'o'}},start:()=>({draw(){if(window.tripNow)throw new Error('trip boom');}})});`;
    const kit = require('node:fs').readFileSync(path.join(__dirname, '../demos/vesper-lines/dev-kit.js'), 'utf8');
    await p.context.route(/dev-kit\.js$/, route => route.fulfill({ status: 200, contentType: 'text/javascript', body: kit + tripTool }));
    await p.open('play'); await p.advance(2);
    await p.page.locator('#dev-tools').click(); await waitDev(p.page, 'on');
    await p.page.evaluate(() => VesperShell.services.select('trip')); await p.advance(2);
    assert.equal(await p.page.evaluate(() => VesperShell.services.scene()), 'trip', 'the test scene is on');
    await p.page.locator('#play-toggle').click(); await p.advance(2);   // paused
    await p.page.evaluate(() => { window.tripNow = true; VesperShell.services.repaint(); });
    assert.equal(await p.page.evaluate(() => VesperShell.services.scene()), 'play', 'the halted tool scene is gone at once, though the game is paused');
    assert.equal(await p.page.locator('#mode-play').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.page.locator('#restart-crossing').innerText(), 'Restart crossing');
    assert.deepEqual(p.errors.filter(e => !/trip boom/.test(e)), [], 'only the thrown error');
    await p.close();
  }

  // ---- 10c. a tool that throws in draw while the game runs leaves one frame loop, not two
  // (The tool registers late, in the page, and starts with the next switch-on: this works for the checkout and for the packed page.)
  {
    const f = await session(browser);
    await f.open('play'); await f.advance(2);
    await f.page.locator('#dev-tools').click(); await waitDev(f.page, 'on');
    await f.page.evaluate(() => VesperShell.register({ name: 'crash', scenes: { crash: { kind: 'play', track: 'action', restart: 'Restart crash', hint: 'h', world: () => VesperPlay.create({}), intro: 'i', stage: 's', opponent: 'o' } },
      start: () => ({ draw() { if (window.crashNow) throw new Error('crash boom'); } }) }));
    await f.page.locator('#dev-tools').click(); await waitDev(f.page, 'off');
    await f.page.locator('#dev-tools').click(); await waitDev(f.page, 'on');
    await f.page.evaluate(() => VesperShell.services.select('crash')); await f.advance(3);
    assert.equal(await f.page.evaluate(() => VesperShell.services.scene()), 'crash', 'the test scene is on and the game runs');
    assert.equal(await f.page.evaluate(() => window.pending()), 1, 'one frame is pending while the game runs');
    await f.page.evaluate(() => { window.crashNow = true; });
    await f.advance(1);
    assert.equal(await f.page.evaluate(() => VesperShell.services.scene()), 'play', 'the crashed tool took its scene with it');
    assert.equal(await f.page.evaluate(() => window.pending()), 1, 'exactly one frame is pending after the crash');
    await f.advance(5);
    assert.equal(await f.page.evaluate(() => window.pending()), 1, 'and it stays one');
    assert.deepEqual(f.errors.filter(e => !/crash boom/.test(e)), [], 'only the thrown error');
    await f.close();
  }

  // ---- 11. the loader and the routing
  // A double click and F2 while the scripts load start one load only, and a hash that changes meanwhile is honoured afterwards.
  // (A packed page runs its inline tool scripts at once: there is no time to load in.)
  if (hasSources) {
    const l = await session(browser);
    const requests = [];
    l.context.on('request', r => { if (/\/reach\.js$/.test(r.url())) requests.push(r.url()); });
    await l.context.route(/builder-ui\.js$/, async route => { await new Promise(done => setTimeout(done, 600)); await route.continue(); });
    await l.open('play');
    const b = l.page.locator('#dev-tools');
    await b.dblclick();
    assert.equal(await l.state(), 'loading');
    assert.equal(await b.isDisabled(), true, 'the button is disabled while loading');
    await l.page.keyboard.press('F2'); await l.page.keyboard.press('F2');
    await l.page.evaluate(() => { location.hash = 'builder'; });
    await waitDev(l.page, 'on');
    await l.page.waitForFunction(() => document.getElementById('mode-builder').getAttribute('aria-pressed') === 'true', null, { polling: 50 });
    assert.equal(requests.length, 1, 'one load only: ' + requests.length);
    assert.equal(await l.page.evaluate(() => document.querySelectorAll('script[src="reach.js"]:not([type])').length), 1, 'one script element per tool');
    assert.deepEqual(l.errors, []);
    await l.close();
  }
  // A hash change to a tool scene while the tools are off switches them on and selects the scene; a hash that is no scene does not.
  {
    const h = await session(browser);
    await h.open('play'); await h.advance(2);
    await h.page.evaluate(() => { location.hash = 'nowhere'; }); await h.advance(2);
    assert.equal(await h.state(), 'off');
    await h.page.evaluate(() => { location.hash = 'greeting'; });
    await waitDev(h.page, 'on');
    await h.page.waitForFunction(() => document.getElementById('mode-greeting').getAttribute('aria-pressed') === 'true', null, { polling: 50 });
    assert.equal(await h.page.evaluate(() => localStorage.getItem('vesper-dev-tools')), null, 'a link switches on for this visit and keeps nothing');
    assert.deepEqual(h.errors, []);
    await h.close();
  }
  // A tool script that throws while it loads: the window error path. State failed, the notice, the crossing plays.
  if (hasSources) {
    const t = await session(browser);
    await t.context.route(/minimap\.js$/, route => route.fulfill({ status: 200, contentType: 'text/javascript', body: 'throw new Error("tool script boom");' }));
    await t.open('play');
    await t.page.locator('#dev-tools').click(); await waitDev(t.page, 'failed');
    assert.match(await t.page.locator('#dev-tools-note').innerText(), /could not be loaded/);
    assert.equal(await t.page.locator('#dev-tools').isDisabled(), true);
    assert.equal(await t.page.locator('#mode-builder').isVisible(), false, 'no tool was started');
    assert.deepEqual(t.errors.filter(e => !/tool script boom/.test(e)), [], 'the only error is the one thrown');
    await t.advance(2);
    const home = Number((await t.facts()).playerX);
    await t.stage.focus(); await t.page.keyboard.down('ArrowRight'); await t.advance(60); await t.page.keyboard.up('ArrowRight');
    assert.ok(Number((await t.facts()).playerX) > home + 20, 'the crossing still plays');
    await t.close();
  }
  // Storage that throws counts as off: the page works, nothing is written, the choice is for this visit only.
  {
    const q = await session(browser);
    await q.context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
    });
    await q.open('play'); await q.advance(3);
    assert.equal(await q.state(), 'off');
    assert.equal(await q.page.locator('#fallback').isVisible(), false);
    await q.page.locator('#dev-tools').click(); await waitDev(q.page, 'on');
    assert.equal(await q.page.locator('#mode-builder').isVisible(), true, 'the tools switch on without storage');
    await q.page.locator('#mode-builder').click(); await q.advance(3);
    assert.equal(await q.page.locator('#builder-bar').isVisible(), true);
    await q.page.locator('#dev-tools').click(); await waitDev(q.page, 'off');
    await q.page.locator('#dev-tools').click(); await waitDev(q.page, 'on');
    await q.page.reload(); await q.advance(2);
    assert.equal(await q.state(), 'off', 'nothing was kept');
    assert.deepEqual(q.errors, [], 'no error without storage');
    await q.close();
  }
}

// The game-only pack: nothing of the tools is on the page, and nothing they would do happens.
async function checkGameOnly(browser) {
  const s = await session(browser);
  const { page, advance } = s;
  const nothingOfTools = async label => {
    assert.equal(await page.locator('#dev-tools').count(), 0, label + ': no switch');
    assert.equal(await page.locator('#dev-tools-note').count(), 0, label + ': no notice');
    assert.equal(await page.locator('[data-dev]').count(), 0, label + ': no tool markup, no inert tool script');
    assert.equal(await page.evaluate(names => names.filter(n => n in globalThis).join(), toolGlobals), '', label + ': no tool global');
    assert.equal(await page.evaluate(names => [...document.scripts].filter(x => x.src || x.type).map(x => x.getAttribute('src')).concat(names.filter(n => document.documentElement.outerHTML.includes(n))).join(), toolScripts), '', label + ': no tool script');
    assert.equal(await page.evaluate(() => localStorage.length), 0, label + ': nothing is stored');
    assert.deepEqual(await page.evaluate(() => window.writes), [], label + ': no storage write');
    assert.equal(await page.locator('#fallback').isVisible(), false, label + ': WebGL initialises');
  };
  await s.open('play'); await advance(3);
  await nothingOfTools('first visit');
  assert.equal(await page.locator('#mode-play').getAttribute('aria-pressed'), 'true');
  for (const name of ['builder', 'action', 'greeting']) assert.equal(await page.locator('#mode-' + name).count(), 0, 'no ' + name + ' tile');
  assert.equal(await page.evaluate(() => document.querySelectorAll('audio').length), 1, 'one score on the page');
  // F2 does nothing.
  await page.locator('#stage').focus();
  await page.keyboard.press('F2'); await advance(3);
  await nothingOfTools('after F2');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.devTools), 'off');
  // The old tool links fall back to the crossing, whether they are opened or followed.
  for (const name of ['builder', 'action', 'greeting', 'nowhere']) {
    await page.evaluate(h => { location.hash = h; }, name); await advance(3);
    assert.equal(await page.locator('#mode-play').getAttribute('aria-pressed'), 'true', '#' + name + ' stays on the crossing');
    await nothingOfTools('#' + name);
  }
  const o = await session(browser);
  await o.open('builder'); await o.advance(3);
  assert.equal(await o.page.locator('#mode-play').getAttribute('aria-pressed'), 'true', 'a page opened on #builder is the crossing');
  assert.equal(await o.page.locator('[data-dev]').count(), 0);
  assert.deepEqual(o.errors, [], 'no error on #builder');
  await o.close();
  await page.evaluate(() => { location.hash = 'play'; }); await advance(2);
  const spawn = await s.facts();
  assert.equal(spawn.checkpoint, '0');
  await fourScenes(s);
  const reached = await goldenReplay(s);
  assert.ok(Number(reached.checkpoint) >= 1);
  await nothingOfTools('after the replay');
  assert.deepEqual(s.external, [], 'entire page works offline');
  assert.deepEqual(s.errors, [], 'no console or page error');
  await s.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'] });
  try {
    if (values.game) { await checkGameOnly(browser); console.log('Verified the game-only page: no switch, no tool, F2 and the old tool links do nothing, four scenes, the crossing to its first lantern.'); }
    else { await check(browser); console.log('Verified the game alone, the switch, the clean off, three cycles, the stored choice and a failed load.'); }
  }
  finally { await browser.close(); }
})().catch(error => {
  if (process.env.GITHUB_ACTIONS) console.error('::error title=Vesper game check::' + String(error.stack || error).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A'));
  console.error(error); process.exitCode = 1;
});
