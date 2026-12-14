// Play the Bell tower from the foot to its last lantern in an offline browser, with real key events, god mode off and the page's clock under
// the script's control (a Playwright fake clock: one frame is 16 ms, so the run is the same every time). The run is the one the golden
// test records in vesper-golden.test.cjs ("bell-tower"): a wait for the thurible to close and a walk under it, the first stage of
// ledges, a shelf and a block, the gallery under the Bat ceiling with six throws straight up from a crouch, the ceiling top and a
// ledge to the terrace, where the gargoyle wakes, marks the stone he stands on and dives once while he is already on the block
// above, the last steps and the walk along the loft to the sixth lantern, where he stops with the Bell Warden asleep in front of him.
// Then god mode goes on and he walks to the bell: it does not ring while the Warden lives. (The fight itself is the bot of
// vesper-bell-tower.test.cjs and the scenario "bell-tower-warden" of the golden test; the monster check looks at the Warden.)
// Browser frames are not physics ticks, so the key times can be a tick off from the golden run; what must hold is the outcome: not
// caught once, six lanterns lit, the four bats put out, the gargoyle spent, the Warden asleep, the bell not rung.
//   --file <html>         a packed page instead of the checkout
//   --screenshots <dir>   also save, as pictures for the README: the tower, the gargoyle card marking its spot and diving, a practice
//                         yard dressed by Enhance level, and the trail of a run with the cross where the courier fell
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { followDev } = require('./vesper-dev-helper.cjs');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { values } = parseArgs({ options: { file: { type: 'string' }, screenshots: { type: 'string' } } });

// [tick, held keys]: r right, l left, d down, u up, j jump, t throw. The same list as the golden test; the tick is the tick of the simulation.
const script = [
  [0,''],[11,'r'],[107,'jr'],[119,'r'],[134,''],[154,'r'],[163,'jr'],[175,'r'],[189,''],[209,'l'],[219,'jl'],[231,'l'],
  [245,''],[265,'l'],[267,'jl'],[279,'l'],[293,''],[313,'r'],[324,'jr'],[384,''],[404,'r'],[416,'d'],[512,'dut'],[513,'d'],
  [526,'dut'],[527,'d'],[540,'dut'],[541,'d'],[554,'dut'],[555,'d'],[568,'dut'],[569,'d'],[582,'dut'],[583,'d'],[596,''],
  [597,'r'],[702,'jr'],[714,'r'],[728,''],[748,'l'],[758,'jl'],[770,'l'],[775,''],[804,'l'],[813,'jl'],[853,'j'],[873,''],
  [893,'l'],[923,'jl'],[935,'l'],[949,''],[969,'r'],[979,'jr'],[1039,''],[1059,'r'],[1111,'jr'],[1127,'r'],[1142,''],
  [1162,'jl'],[1178,'l'],[1191,''],[1213,'jl'],[1225,'l'],[1239,''],[1259,'l'],[1269,'jl'],[1281,'l'],[1292,''],[1315,'l'],
  [1320,'jl'],[1332,'l'],[1346,''],[1366,'r'],[1378,'jr'],[1438,''],[1458,'r'],[1468,''],
];
const keyOf = { r: 'ArrowRight', l: 'ArrowLeft', d: 'ArrowDown', u: 'ArrowUp', j: 'Space', t: 'KeyX' };
// Pictures of the run, taken at a tick, with where the gargoyle must be then: asleep at its perch ('home') or flying ('away').
const looks = [
  { tick: 1150, name: 'vesper-bell-tower', gargoyle: 'home' },
  { tick: 1262, name: 'vesper-gargoyle-card', gargoyle: 'away' },
];
const hideBuilderOverlay = page => page.evaluate(() => { for (const id of ['stage-overlay', 'perf-hud']) document.getElementById(id).style.visibility = 'hidden'; });

async function play(browser, file) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width: 1406, height: 1000 } });
  const errors = [], external = [];
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  try {
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.setDefaultTimeout(15000);
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(100); // from here on the page's time moves only when the script says so
    await page.goto(target + '#builder');
    await page.clock.runFor(300);
    const stage = page.locator('#stage');
    const state = () => page.evaluate(() => __builder.state());
    const press = name => page.locator('#' + name).click();

    await press('level-tower');
    await page.waitForFunction(() => __builder.state().level.id === 'bell-tower');
    await press('god-mode');
    assert.equal(await page.locator('#god-mode').getAttribute('aria-pressed'), 'false', 'god mode is off: the tower plays as it would for anyone else');
    await press('level-reset'); await press('confirm-yes');
    await page.waitForFunction(() => __builder.state().level.id === 'bell-tower' && __builder.state().player.x === 132);
    const level = (await state()).level;
    assert.equal(level.top, -1120);
    assert.equal((await state()).god, false, 'resetting the level keeps god mode off');
    await stage.focus();
    await hideBuilderOverlay(page);
    if (values.screenshots) await fs.mkdir(path.resolve(values.screenshots), { recursive: true });

    const events = [];
    for (const [tick, keys] of script) events.push({ at: tick, keys });
    for (const look of looks) events.push({ at: look.tick, look });
    events.sort((a, b) => a.at - b.at || (a.look ? 1 : 0) - (b.look ? 1 : 0));
    const held = new Set();
    let clock = 0;
    const advance = async ms => {
      const step = Math.round(ms - clock);
      if (step > 0) { await page.clock.runFor(step); clock += step; }
    };
    // One frame of the fake clock is 16 ms, which is .96 of a tick, and the first frame of a run takes no step: the key times are in
    // ticks of 1000/60 ms from the second frame.
    const tickMs = 1000 / 60, saved = [];
    let flew = false;
    for (const event of events) {
      await advance((event.at + 1) * tickMs);
      if (event.keys !== undefined) {
        const want = new Set([...event.keys].map(k => keyOf[k]));
        for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
        for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
      } else {
        const { look } = event, s = await state(), g = s.monsters.find(x => x.id === 'tower-gargoyle');
        const home = level.entities.find(e => e.id === 'tower-gargoyle');
        assert.equal(g.x === home.x && g.y === home.y - 18 ? 'home' : 'away', look.gargoyle, look.name + ': the gargoyle is where the picture wants it: ' + JSON.stringify(g));
        if (values.screenshots) {
          await stage.screenshot({ path: path.join(path.resolve(values.screenshots), look.name + '.png') });
          saved.push(look.name);
        }
      }
      const now = await state();
      const g = now.monsters.find(x => x.id === 'tower-gargoyle'), perch = level.entities.find(e => e.id === 'tower-gargoyle');
      if (g.x !== perch.x || g.y !== perch.y - 18) flew = true;
      assert.equal(now.retries, 0, 'the courier was caught by tick ' + event.at + ' (' + JSON.stringify(now.player) + ')');
    }
    // He has stopped on the loft at the sixth lantern: a few more frames for the last tick to land.
    await page.clock.runFor(200);
    for (const k of [...held]) await page.keyboard.up(k);
    const dataset = await stage.evaluate(s => ({ ...s.dataset }));
    const end = await state();
    assert.equal(end.retries, 0, 'never caught, never fell');
    assert.equal(dataset.finished, 'false', 'the bell is not rung yet: ' + JSON.stringify(dataset));
    assert.equal(dataset.checkpoint, '6', 'all six lanterns were lit, one at each stage and the sixth at the entrance of the arena');
    const bell = level.entities.find(e => e.type === 'bell'), lantern6 = level.entities.find(e => e.id === 'tower-lantern-6');
    assert.ok(end.player.x >= lantern6.x && end.player.x < 1745 && end.player.y === bell.y, 'the courier stands on the loft at the last lantern: ' + JSON.stringify(end.player));
    // The builder's state shows a monster's id and place only: a sleeping Warden stands at its home, an awake one walks.
    const wardenHome = level.entities.find(e => e.id === 'tower-warden'), warden = end.monsters.find(m => m.id === 'tower-warden');
    assert.deepEqual([warden.x, warden.y], [wardenHome.x, wardenHome.y], 'the Bell Warden sleeps at its home');
    assert.ok(wardenHome.x - end.player.x > 620, 'he stands outside its wake range');
    // A put-out bat stays where it was hit: out in the air near the courier's crouch, not back at its ceiling.
    const bats = end.monsters.filter(m => m.id.startsWith('bat-ceiling-bat'));
    assert.equal(bats.length, 4);
    assert.ok(bats.every(m => Math.abs(m.x - level.entities.find(e => e.id === m.id).x) > 150), 'the four bats of the ceiling were put out where they fell');
    const gargoyle = end.monsters.find(m => m.id === 'tower-gargoyle');
    const perch = level.entities.find(e => e.id === 'tower-gargoyle');
    assert.ok(flew, 'the gargoyle left its perch');
    assert.deepEqual([gargoyle.x, gargoyle.y], [perch.x, perch.y - 18], 'and settled on it again, never to wake once more');
    assert.equal(values.screenshots ? saved.length : looks.length, looks.length, 'every picture was taken');
    // God mode on, he walks through the arena to the bell (the Warden wakes and walks after him, but cannot hurt him): the bell does not ring
    // while the Warden lives. He stops a little past it, short of the end of the loft.
    await press('god-mode');
    assert.equal(await page.locator('#god-mode').getAttribute('aria-pressed'), 'true');
    await stage.focus();
    await page.keyboard.down('ArrowRight');
    let x = (await state()).player.x;
    for (let i = 0; i < 400 && x < bell.x + 14; i++) { await page.clock.runFor(x < bell.x - 120 ? 96 : 16); x = (await state()).player.x; }
    await page.keyboard.up('ArrowRight');
    await page.clock.runFor(300);
    const walked = await state();
    assert.ok(walked.player.x >= bell.x && walked.player.x < 2700 && walked.player.y === bell.y, 'he stands past the bell, on the loft: ' + JSON.stringify(walked.player));
    assert.ok(walked.monsters.find(m => m.id === 'tower-warden').x !== wardenHome.x, 'the Warden woke and walked toward him');
    assert.equal(await stage.getAttribute('data-finished'), 'false', 'the bell does not ring while the Warden lives');
    assert.equal(await page.locator('#course-status').textContent().then(t => /Run complete/.test(t)), false);
    assert.deepEqual(errors, [], 'no uncaught page errors');
    assert.deepEqual(external, [], 'all resources are available offline');
    console.log('Played the Bell tower from the foot to the arena with god mode off and no retry: six lanterns lit, four bats put out, the gargoyle woke and dived once, the Warden asleep; in god mode the bell does not ring while it lives' +
      (values.screenshots ? ', and saved ' + saved.join(', ') + ' to ' + values.screenshots : '') + '.');
  } finally { await context.close(); }
}

// Pictures of the builder for the README (only with --screenshots): the practice yard dressed by Enhance level, with the courier
// stood by one of the lanterns it added, and the trail of a run with the cross where the courier fell.
async function builderShots(browser, file, dir) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 1600 } });
  try {
    await context.addInitScript(() => {
      let queue = [], now = 0, nextId = 1;
      window.requestAnimationFrame = cb => { const id = nextId++; queue.push([id, cb]); return id; };
      window.cancelAnimationFrame = id => { queue = queue.filter(q => q[0] !== id); };
      window.__pump = n => { for (let i = 0; i < n; i++) { now += 1000 / 60; const run = queue; queue = []; for (const [, cb] of run) cb(now); } };
    });
    const page = followDev(await context.newPage());
    page.setDefaultTimeout(8000);
    const state = () => page.evaluate(() => __builder.state());
    const pump = n => page.evaluate(n => window.__pump(n), n);
    const stage = page.locator('#stage');
    const at = async (x, y) => { const box = await stage.boundingBox(), s = await state(); return { x: box.x + (x - s.camera) / 1280 * box.width, y: box.y + (y - s.cameraY) / 560 * box.height }; };
    await page.goto(target + '#builder');
    await pump(5);
    await page.evaluate(() => { document.getElementById('perf-hud').style.visibility = 'hidden'; });
    const cropBarToStage = async name => {
      const bar = await page.locator('#level-choice').boundingBox(), box = await stage.boundingBox();
      await page.screenshot({ path: path.join(dir, name), clip: { x: 0, y: bar.y - 12, width: 1280, height: box.y + box.height - bar.y + 24 } });
    };
    // Enhance level on the practice yard; then Test from here (right click) beside the lantern that it put in.
    await page.locator('#level-yard').click();
    await pump(3);
    const before = new Set((await state()).level.entities.map(e => e.id));
    await page.locator('#enhance-level').click();
    await pump(3);
    const dressed = await state();
    assert.match(dressed.note, /^Added /);
    const lantern = dressed.level.entities.find(e => e.type === 'lantern' && !before.has(e.id));
    const spot = await at(lantern.x - 150, lantern.y - 60);
    await page.mouse.click(spot.x, spot.y, { button: 'right' });
    await pump(90);
    await cropBarToStage('vesper-enhanced.png');
    // The trail and a cross: the crossing, a walk, a Test from here over the first gap, and the fall.
    await page.locator('#level-crossing').click();
    await pump(3);
    await stage.focus();
    await page.keyboard.down('ArrowRight');
    await pump(60);
    await page.keyboard.up('ArrowRight');
    const gap = { x: (await state()).player.x + 250 };
    const over = await at(gap.x, 550);
    await page.mouse.click(over.x, over.y, { button: 'right' });
    await pump(1);
    await pump(200);
    const fell = await state();
    assert.ok(fell.marks.length >= 1 && fell.trail > 0 || fell.fading > 0, 'a cross and a trail are on the stage');
    // He walks on from the lantern that put him back: the dots of the new run lie beside the cross.
    await stage.focus();
    await page.keyboard.down('ArrowRight');
    await pump(45);
    await page.keyboard.up('ArrowRight');
    await page.mouse.move(5, 5);
    await cropBarToStage('vesper-trail.png');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader']
  });
  const file = values.file || path.join(__dirname, '../demos/vesper-lines/index.html');
  try {
    await play(browser, file);
    if (values.screenshots) await builderShots(browser, file, path.resolve(values.screenshots));
  }
  finally { await browser.close(); }
})().catch(err => {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(err.stack || err).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Vesper tower check::' + message);
  }
  console.error(err); process.exitCode = 1;
});
