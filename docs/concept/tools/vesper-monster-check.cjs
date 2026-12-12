// Play the Monster yard from the start to its bell in an offline browser, with real key events, god mode off and the page's clock
// under the script's control (a Playwright fake clock: one frame is 16 ms, so the run is the same every time).
// The run is the one the golden test records in vesper-golden.test.cjs ("monster-yard"): crouch for the single bellbat and throw up
// from the crouch, wait out a thurible's cloud and walk under it while it is closed, knives at the moth, four throws up at the bat
// ceiling, a volley at the moth trio, the bell. Browser frames are not physics ticks, so the key times can be a tick off from the
// golden run; what must hold is the outcome: not caught once, every lantern lit, every moth and bat of the run put out, the bell rung.
// Along the way it looks at each monster in each state: the page's small view says where each one is, and the thurible's beat is
// read from its sway, which is a function of the tick.
//   --file <html>         a packed page instead of the checkout
//   --screenshots <dir>   save the stage, without the builder's overlay, in each state, as vesper-<monster>-<state>.png
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { followDev } = require('./vesper-dev-helper.cjs');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { values } = parseArgs({ options: { file: { type: 'string' }, screenshots: { type: 'string' } } });

// [tick, held keys]: r right, d down, u up, t throw. The same list as the golden test; the tick is the tick of the simulation.
const script = [
  [0, 'r'], [100, 'd'], [200, 'dut'], [201, 'd'], [215, 'r'], [382, ''], [520, 'r'], [710, ''],
  [722, 't'], [723, ''], [734, 't'], [735, ''], [746, 't'], [747, ''], [760, 'r'],
  [970, 'd'], [1066, 'dut'], [1067, 'd'], [1080, 'dut'], [1081, 'd'], [1094, 'dut'], [1095, 'd'], [1108, 'dut'], [1109, 'd'],
  [1122, 'dut'], [1123, 'd'], [1136, 'dut'], [1137, 'd'], [1175, 'r'], [1357, ''],
  [1360, 't'], [1361, ''], [1370, 't'], [1371, ''], [1380, 't'], [1381, ''], [1390, 't'], [1391, ''], [1400, 't'], [1401, ''],
  [1410, 't'], [1411, ''], [1420, 't'], [1421, ''], [1430, 't'], [1431, ''], [1440, 't'], [1441, ''], [1450, 't'], [1451, ''],
  [1460, 't'], [1461, ''], [1470, 't'], [1471, ''], [1480, 't'], [1481, ''], [1490, 't'], [1491, ''], [1505, 'r'],
];
const keyOf = { r: 'ArrowRight', d: 'ArrowDown', u: 'ArrowUp', t: 'KeyX' };
// The states to look at: the tick, the file name and what must be true of the monster then.
const looks = [
  { tick: 60, name: 'vesper-bellbat-hanging', monster: 'yard-bat', is: (m, home) => m.x === home.x && m.y === home.y + 20 },
  { tick: 100, name: 'vesper-bellbat-dropping', monster: 'yard-bat', is: (m, home) => m.x === home.x && m.y > home.y + 30 && m.y < 364 },
  { tick: 120, name: 'vesper-bellbat-swooping', monster: 'yard-bat', is: (m, home) => m.x < home.x - 10 },
  { tick: 400, name: 'vesper-thurible-closed', monster: 'yard-thurible', beat: phase => phase >= 80 && phase < 140 },
  { tick: 462, name: 'vesper-thurible-opening', monster: 'yard-thurible', beat: phase => phase >= 5 && phase <= 20 },
  { tick: 490, name: 'vesper-thurible-cloud-falling', monster: 'yard-thurible', beat: phase => phase >= 38 && phase <= 46 },
  { tick: 690, name: 'vesper-moth-sitting', monster: 'yard-moth', is: (m, home) => m.x === home.x && m.y === home.y },
  { tick: 735, name: 'vesper-moth-chasing', monster: 'yard-moth', is: (m, home) => m.x < home.x - 10 },
];

async function check(browser, file) {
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
    await page.clock.pauseAt(10000); // well past any real time between the two calls, even under load; from here on the page's time moves only when the script says so
    await page.goto(target + '#builder');
    await page.clock.runFor(300);
    const stage = page.locator('#stage');
    const state = () => page.evaluate(() => __builder.state());
    const press = name => page.locator('#' + name).click();

    await press('level-monsters');
    await page.waitForFunction(() => __builder.state().level.id === 'monster-yard');
    await press('god-mode');
    assert.equal(await page.locator('#god-mode').getAttribute('aria-pressed'), 'false', 'god mode is off: the yard plays as it would for anyone else');
    await press('level-reset'); await press('confirm-yes');
    await page.waitForFunction(() => __builder.state().level.id === 'monster-yard' && __builder.state().player.x === 132);
    const level = (await state()).level;
    assert.equal((await state()).god, false, 'resetting the level keeps god mode off');
    await stage.focus();
    // The builder's overlay and the frame meter are not part of the picture.
    await page.evaluate(() => { for (const id of ['stage-overlay', 'perf-hud']) document.getElementById(id).style.visibility = 'hidden'; });
    if (values.screenshots) await fs.mkdir(path.resolve(values.screenshots), { recursive: true });

    // The sway of a thurible is a function of the tick only, so the tick, and with it the beat, can be read from where it hangs:
    // the tick near `around` at which the model puts it where it is.
    const tickOf = async (home, around) => page.evaluate(({ home, around }) => {
      const tune = VesperMonsters.thurible.tuning, m = __builder.state().monsters.find(x => x.id === home.id);
      let best = null;
      for (let n = around - 40; n <= around + 40; n++) {
        const a = 2 * Math.PI * n / tune.swayTicks, x = home.x + tune.sway * .8 * Math.sin(a), y = home.y + tune.sway * .5 * Math.sin(a * 1.3 + 1);
        const err = Math.hypot(x - m.x, y - m.y);
        if (!best || err < best.err) best = { n, err };
      }
      return { ...best, period: tune.period };
    }, { home, around });

    const events = [];
    for (const [tick, keys] of script) events.push({ at: tick, keys });
    for (const look of looks) events.push({ at: look.tick, look });
    events.sort((a, b) => a.at - b.at || (a.look ? 1 : 0) - (b.look ? 1 : 0));
    const held = new Set();
    // Keys and looks go by the page's own tick count, not by the fake clock's milliseconds: a frame makes at most one tick, and which
    // frame a tick falls on depends on the phase of the clock's 16 ms grid, which shifts with the real time the page took to load.
    // Run in steps that cannot overshoot, then frame by frame until the tick is there.
    const toTick = async n => {
      let last = -1, still = 0;
      for (let round = 0; round < 2000; round++) {   // a page that does not advance fails here instead of hanging the run
        const { ticks } = await state();
        if (ticks >= n) return ticks;
        still = ticks === last ? still + 1 : 0;
        if (still >= 30) assert.fail('the ticks did not advance from ' + ticks + ' towards ' + n + ' (a stalled page)');
        last = ticks;
        await page.clock.runFor(16 * Math.max(1, Math.floor((n - ticks) / .96) - 2));
      }
      assert.fail('tick ' + n + ' was not reached in 2000 rounds');
    };
    const seen = [];
    for (const event of events) {
      assert.equal(await toTick(event.at), event.at, 'the script reached tick ' + event.at + ' exactly');
      if (event.keys !== undefined) {
        const want = new Set([...event.keys].map(k => keyOf[k]));
        for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
        for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
      } else {
        const { look } = event, s = await state(), m = s.monsters.find(x => x.id === look.monster), home = level.entities.find(e => e.id === look.monster);
        if (look.is) assert.ok(look.is(m, { x: home.x, y: home.y }), look.name + ': the monster is in the state the picture is for: ' + JSON.stringify(m));
        else {
          const { n, err, period } = await tickOf(home, event.at);
          assert.ok(err < .05, look.name + ': the thurible hangs where its sway says (' + err.toFixed(3) + ' px off)');
          assert.ok(look.beat(n % period), look.name + ': beat phase ' + (n % period) + ' at tick ' + n);
        }
        assert.equal(s.retries, 0, look.name + ': not caught so far');
        if (values.screenshots) {
          const png = path.join(path.resolve(values.screenshots), look.name + '.png');
          await stage.screenshot({ path: png });
          seen.push(look.name);
        }
      }
      const now = await state();
      assert.equal(now.retries, 0, 'the courier was caught by tick ' + event.at + ' (' + JSON.stringify(now.player) + ')');
    }
    // The last walk to the bell, key still held: three seconds at most.
    for (let i = 0; i < 30 && (await stage.getAttribute('data-finished')) !== 'true'; i++) await page.clock.runFor(100);
    for (const k of [...held]) await page.keyboard.up(k);
    const dataset = await stage.evaluate(s => ({ ...s.dataset }));
    const end = await state();
    assert.equal(end.retries, 0, 'never caught, never fell');
    assert.equal(dataset.finished, 'true', 'the bell was rung: ' + JSON.stringify(dataset));
    assert.equal(dataset.checkpoint, '5', 'all five lanterns were lit');
    assert.equal(await page.locator('#course-status').textContent(), 'Knife · Last bell rung. Run complete.');
    assert.ok(end.player.x >= level.entities.find(e => e.type === 'bell').x);
    assert.equal(values.screenshots ? seen.length : looks.length, looks.length, 'every state was looked at');
    assert.deepEqual(errors, [], 'no uncaught page errors');
    assert.deepEqual(external, [], 'all resources are available offline');
    console.log('Played the monster yard from the start to its bell with god mode off and no retry: five lanterns lit, ' + looks.length +
      ' monster states looked at (bellbat hanging, dropping, swooping; thurible closed, opening, cloud falling; moth sitting, chasing)' +
      (values.screenshots ? ' and saved to ' + values.screenshots : '') + '.');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader']
  });
  try { await check(browser, values.file || path.join(__dirname, '../demos/vesper-lines/index.html')); }
  finally { await browser.close(); }
})().catch(err => {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(err.stack || err).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Vesper monster check::' + message);
  }
  console.error(err); process.exitCode = 1;
});
