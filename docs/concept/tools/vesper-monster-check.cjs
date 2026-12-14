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
//   --part yard|cards     only the yard run or only the run of the nine newest cards (default: both, one after the other)
// The second run puts each of the guardian, mimic, hollow, thief, ember censer, spire fiend, scarab, small scarab and Bell Warden on a fresh yard from the palette,
// ticks the game until it wakes or acts, sees the courier caught where the card hurts, puts it out the way the card says, and looks at its drawing
// (the scarabs: curled and rolling, caught by the roll, a full jump over it, then on its back until the knives break it; the Bell Warden: woken, a throw from
// the ground blocked, a throw from a jump counted at the light in its chest, its drawing, then caught by the wave of its slam).
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { followDev } = require('./vesper-dev-helper.cjs');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { values } = parseArgs({ options: { file: { type: 'string' }, screenshots: { type: 'string' }, part: { type: 'string' } } });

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

async function checkYard(browser, file) {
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

// ---- The nine newest monsters, one after the other, each on a fresh Monster yard: placed from the palette, woken, seen to hurt where the
// card hurts, put out the way its text says, and drawn. The page's clock is the script's, and the script waits for ticks, never for time.
// The builder's small view does not show what a monster is doing, so the check wraps the page's step function (a test hook on the page
// of this one browser context): it keeps the latest play state and every sound cue with its tick. Nothing of the page's files is changed.
const free = 560;   // the spot on the yard's floor, 428 px east of the start and clear of the yard's own monsters, where every card is placed
async function checkCards(browser, file) {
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
    await page.clock.pauseAt(10000);
    await page.goto(target + '#builder');
    await page.clock.runFor(300);
    const stage = page.locator('#stage');
    const state = () => page.evaluate(() => __builder.state());
    const press = name => page.locator('#' + name).click();
    await press('level-monsters');
    await page.waitForFunction(() => __builder.state().level.id === 'monster-yard');
    await page.evaluate(() => {
      const original = globalThis.VesperPlay, cues = [], tags = new WeakMap();
      let next = 0;
      window.__cues = cues;
      // The builder's reach study also steps throwaway copies of the state; they have no monsters, the run on the stage always has some.
      globalThis.VesperPlay = { ...original, step(s, input) {
        const result = original.step(s, input);
        if (s.monsters.length) {
          if (!tags.has(s)) tags.set(s, ++next);
          window.__cur = s; window.__tag = tags.get(s);
          for (const e of s.events) cues.push([window.__tag, s.ticks, e.id]);
        }
        return result;
      } };
      for (const id of ['stage-overlay', 'perf-hud']) document.getElementById(id).style.visibility = 'hidden';
    });
    const trace = text => { if (process.env.CHECK_TRACE) console.log(new Date().toISOString().slice(11, 19) + ' ' + text); };
    const sim = () => page.evaluate(() => { const s = __cur; return { ticks: s.ticks, retries: s.retries, x: s.player.x, y: s.player.y, found: [...s.found], weapon: s.weapon }; });
    const mon = id => page.evaluate(id => { const m = __cur.monsters.find(x => x.id === id); return m && JSON.parse(JSON.stringify(m)); }, id);
    const cueCount = (id, since = 0) => page.evaluate(([id, since]) => __cues.filter(c => c[0] === __tag && c[2] === id && c[1] > since).length, [id, since]);
    const held = new Set();
    const keys = async (...codes) => {
      for (const k of [...held]) if (!codes.includes(k)) { await page.keyboard.up(k); held.delete(k); }
      for (const k of codes) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
    };
    const ticksNow = async () => (await sim()).ticks;
    const advance = async n => {
      const goal = (await ticksNow()) + n;
      let last = -1, still = 0;
      for (let t = await ticksNow(); t < goal; t = await ticksNow()) {
        still = t === last ? still + 1 : 0;
        if (still >= 30) assert.fail('the ticks did not advance from ' + t + ' (a stalled page)');
        last = t;
        await page.clock.runFor(16 * Math.max(1, Math.floor((goal - t) / .96) - 2));
      }
    };
    const tap = async code => { await keys(...held, code); await advance(1); await keys(...[...held].filter(k => k !== code)); };
    // Go on tick by tick until the test on the page's play state holds; the test sees the state `s` and the monster `m` (or null).
    const until = async (label, id, test, limit = 900, step = 3) => {
      trace('  ' + label);
      for (let i = 0; i < limit; i += step) {
        if (await page.evaluate(([id, source]) => { const s = __cur; return new Function('s', 'm', 'return (' + source + ')(s, m)')(s, id ? s.monsters.find(x => x.id === id) : null); }, [id, test.toString()])) return;
        await advance(step);
      }
      assert.fail(label + ': not within ' + limit + ' ticks (' + JSON.stringify(await sim()) + ' ' + JSON.stringify(id ? await mon(id) : null) + ')');
    };
    // How much of a crop of the stage is drawn: the pixels that differ from the first pixel of their own row (the sky is a gradient down, never sideways).
    const ink = async (cx, cy, w, h) => {
      await stage.scrollIntoViewIfNeeded();
      const box = await stage.boundingBox(), cam = (await state()).camera, k = box.width / 1280;
      const clip = { x: Math.max(0, box.x + (cx - w / 2 - cam) * k), y: box.y + (cy - h / 2) * k, width: w * k, height: h * k };
      const png = await page.screenshot({ clip }), b64 = png.toString('base64');
      const n = await page.evaluate(async b64 => {
        const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
        const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
        c.drawImage(bitmap, 0, 0);
        const { data, width, height } = c.getImageData(0, 0, bitmap.width, bitmap.height);
        let n = 0;
        for (let y = 0; y < height; y++) for (let x = 1; x < width; x++) {
          const i = (y * width + x) * 4, j = y * width * 4;
          if (Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]) > 60) n++;
        }
        return n;
      }, b64);
      return { n, png };
    };
    const looked = [];
    const draws = async (name, id, dy = -35) => {
      trace('look at ' + name);
      const m = await mon(id), { n: here, png } = await ink(m.x, m.y + dy, 110, 110), { n: empty } = await ink(free, 100, 110, 110);
      if (values.screenshots) { await fs.mkdir(path.resolve(values.screenshots), { recursive: true }); await fs.writeFile(path.join(path.resolve(values.screenshots), 'vesper-' + name + '-drawn.png'), png); }
      trace('  ink ' + here + ' against ' + empty);
      assert.ok(here > 120 && here > empty + 100, name + ': the drawing is not blank (' + here + ' inked pixels, ' + empty + ' on an empty stretch)');
      looked.push(name);
    };
    // A fresh yard, god mode on, the card placed from its palette button; then god mode off, which starts a clean run with the tools locked.
    const place = async (type, x, y, before) => {
      await press('level-reset'); await press('confirm-yes');
      await page.waitForFunction(() => __builder.state().level.id === 'monster-yard' && __builder.state().player.x === 132);
      if ((await page.locator('#god-mode').getAttribute('aria-pressed')) === 'false') await press('god-mode');
      await stage.focus();
      const click = async (px, py) => {
        await stage.scrollIntoViewIfNeeded();
        const box = await stage.boundingBox(), cam = (await state()).camera;
        await page.mouse.click(box.x + (px - cam) / 1280 * box.width, box.y + py / 560 * box.height);
      };
      if (before) await before();
      await press('palette-' + type);
      assert.equal(await page.locator('#palette-' + type).getAttribute('aria-pressed'), 'true', type + ' is chosen in the palette');
      await click(x, y);
      const s = await state(), entity = s.level.entities.filter(e => e.type === type);
      assert.equal(entity.length, 1, 'one ' + type + ' was placed');
      assert.ok(Math.abs(entity[0].x - x) <= 1, type + ' stands where it was put');
      assert.ok(s.monsters.some(m => m.id === entity[0].id), 'and it is a monster of the run');
      await press('god-mode');
      assert.equal(await page.locator('#god-mode').getAttribute('aria-pressed'), 'false');
      await stage.focus();
      // The run steps, so that the page's state is the new run's (the first frame after a restart may not make a tick).
      for (let i = 0; i < 60 && !(await page.evaluate(id => globalThis.__cur?.monsters.some(m => m.id === id), entity[0].id)); i++) await page.clock.runFor(16);
      const after = await state();
      assert.deepEqual([after.player.x, after.retries], [132, 0], 'a clean run');
      return entity[0].id;
    };
    const caught = async (label, limit) => { const before = (await sim()).retries; await until(label, null, `(s) => s.retries > ${before}`, limit, 4); assert.ok((await sim()).retries > before); };
    const walkTo = async (x, label = 'walk') => { await keys('ArrowRight'); await until(label, null, `(s) => s.player.x >= ${x}`, 200); await keys(); };

    // ---- Guardian: touching it catches him; six knives put it out ----
    {
      trace('guardian');
      const id = await place('guardian', free, 400);
      await keys('ArrowRight');
      await caught('the guardian catches a courier that walks into it', 400);
      await keys();
      assert.equal((await sim()).retries, 1);
      assert.equal((await mon(id)).hp, 6, 'a fresh guardian again after the catch');
      await walkTo(300);
      await draws('guardian', id, -40);
      for (let i = 0; i < 40 && (await mon(id)).hp > 0; i++) { await tap('KeyX'); await advance(12); }
      assert.equal((await mon(id)).hp, 0, 'the guardian was put out by knives');
      assert.equal((await sim()).retries, 1, 'and the courier was not caught again');
      assert.equal(await cueCount('break-scarab'), 1);
      await keys('ArrowRight'); await advance(120); await keys();
      assert.equal((await sim()).retries, 1, 'the wreck is harmless to walk through');
    }

    // ---- Mimic: a harmless chest until he is near, then it hops after him and catches him; duck and throw ----
    {
      trace('mimic');
      const id = await place('mimic', free, 400);
      await keys('ArrowRight');
      await until('the mimic wakes', id, (s, m) => m.state === 'awake', 200, 1);
      assert.equal((await sim()).retries, 0, 'a courier beside the sleeping chest was not caught');
      assert.ok((await mon(id)).hp === 3 && (await sim()).x > free - 130, 'he was within its reach when it woke');
      await caught('the awake mimic catches him', 200);
      await keys();
      assert.equal((await mon(id)).state, 'sleep', 'asleep again after the courier respawned');
      await keys('ArrowRight'); await until('the mimic wakes again', id, (s, m) => m.state === 'awake', 200, 1);
      await keys('ArrowLeft'); await advance(20); await keys();
      await tap('ArrowRight'); await keys('ArrowDown');
      await draws('mimic', id, -15);
      const before = (await sim()).retries;
      for (let i = 0; i < 12 && (await mon(id)).hp > 0; i++) {
        await until('the mimic rests on the ground', id, (s, m) => m.grounded || m.hp <= 0, 120, 1);
        await tap('KeyX'); await advance(9);
      }
      assert.equal((await mon(id)).hp, 0, 'three low knives put the mimic out');
      assert.equal((await sim()).retries, before, 'without a catch');
      await keys();
    }

    // ---- Hollow: the grave lets one rise when he is within 400 px; it walks, catches him and falls to one knife ----
    {
      trace('hollow');
      const id = await place('hollow', free, 400);
      await walkTo(260);
      await until('the hollow rises', id, (s, m) => m.state === 'rise', 400);
      await until('and walks', id, (s, m) => m.state === 'walk', 60);
      await draws('hollow', id, -40);
      await caught('the walking hollow catches a courier that stands still', 700);
      assert.equal((await mon(id)).state, 'grave', 'a grave again after the courier respawned');
      await walkTo(300);
      await until('the hollow rises again', id, (s, m) => m.state === 'walk' || m.state === 'rise', 400);
      await until('and walks', id, (s, m) => m.state === 'walk' && m.x < s.player.x + 260, 400);
      const before = (await sim()).retries, breaks = await cueCount('break-scarab');
      for (let i = 0; i < 30 && (await mon(id)).state === 'walk'; i++) { await tap('KeyX'); await advance(10); }
      assert.equal((await mon(id)).state, 'grave', 'one knife laid it down');
      assert.equal(await cueCount('break-scarab'), breaks + 1);
      assert.equal((await sim()).retries, before);
    }

    // ---- Thief: harmless; runs from him, turns at the stub behind it, falls to a knife and leaves a badge that is taken like any badge ----
    {
      const stub = async () => {
        await press('tool-block');
        await stage.scrollIntoViewIfNeeded();
        const box = await stage.boundingBox(), at = (x, y) => ({ x: box.x + x / 1280 * box.width, y: box.y + y / 560 * box.height });
        const a = at(free + 60, 329), b = at(free + 180, 409);
        await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
        await press('tool-select');
      };
      trace('thief');
      const id = await place('thief', free, 400, stub);
      const stone = (await state()).level.platforms.find(p => p.id.startsWith('block-'));
      assert.ok(stone && stone.x1 - free <= 70, 'the stub stands close behind the thief');
      await keys('ArrowRight');
      await until('the thief bolts', id, (s, m) => m.state === 'run', 200);
      await tap('KeyX');
      await draws('thief', id, -30);
      await keys();
      await until('one knife lays it down', id, (s, m) => m.state === 'dead', 120);
      const m = await mon(id);
      assert.ok(m.drop && m.drop.id === id + '-badge' && m.x < stone.x1, 'at the stub, with its badge on the floor');
      assert.equal((await sim()).retries, 0, 'a thief never catches him');
      await keys('ArrowRight');
      await until('the courier takes the badge', null, (s) => s.found.length === 1, 200);
      await keys();
      assert.deepEqual((await sim()).found, [id + '-badge']);
      assert.ok(await cueCount('bell-greeting') >= 1, 'taking it sounded like taking a placed badge');
    }

    // ---- Ember censer: a shut lid stops a knife; embers catch a courier who stands still; three knives while it is open ----
    {
      trace('censer');
      const id = await place('censer', free, 400);
      await walkTo(330);
      await until('the lid is shut', id, (s, m) => m.phase === 'closed' && m.ticks > 5 && m.ticks < 100, 200);
      const hp = (await mon(id)).hp, stops = await cueCount('debris-stone');
      await tap('KeyX'); await advance(25);
      assert.equal((await mon(id)).hp, hp, 'a knife against the shut lid does nothing');
      assert.equal(await cueCount('debris-stone'), stops + 1, 'and is stopped with its cue');
      await until('the censer opens', id, (s, m) => m.phase === 'open', 300);
      await draws('censer', id, -25);
      assert.equal((await sim()).retries, 0, 'the urn itself does not hurt');
      await caught('an ember catches a courier who stands still', 400);
      assert.equal((await mon(id)).phase, 'closed', 'a shut censer again after the courier respawned');
      await walkTo(330);
      await until('the censer opens again', id, (s, m) => m.phase === 'open', 500, 1);
      for (let i = 0; i < 3; i++) { await tap('KeyX'); await advance(i < 2 ? 8 : 2); }
      await keys('ArrowLeft'); await advance(20); await keys();   // the first ember is aimed at where he stood
      await until('three hits put it out', id, (s, m) => m.hp <= 0, 120);
      await advance(60);
      assert.equal((await sim()).retries, 1, 'no second catch');
    }

    // ---- Spire fiend: hovers over him, dives at the mark, hangs dazed; five knives while it hangs ----
    {
      trace('fiend');
      const id = await place('fiend', free, 230);
      await walkTo(180);
      await until('the fiend leaves its perch', id, (s, m) => m.state === 'hover', 60);
      await draws('fiend', id, 0);
      await keys();
      await caught('the dive catches a courier who stands still', 600);
      assert.equal((await mon(id)).state, 'perch', 'back on its perch after the courier respawned');
      await walkTo(180);
      let marked = false;
      for (let i = 0; i < 500 && (await mon(id)).hp > 0; i++) {
        const m = await mon(id), s = await sim();
        if (m.state === 'windup' && !marked) { marked = true; await keys('ArrowLeft'); await advance(10); await keys(); await tap('ArrowRight'); continue; }
        if (m.state === 'hover' || m.state === 'recover') marked = false;
        if (m.state === 'dazed' && m.timer > 8) { await tap('KeyX'); await advance(9); continue; }
        await advance(m.state === 'hover' ? 4 : 1);
        assert.equal(s.retries, 1, 'the courier stepped out of the dive');
      }
      assert.equal((await mon(id)).hp, 0, 'five knives while it hung dazed put it out');
      assert.equal(await cueCount('toad-windup') > 0, true);
      await advance(40);
      assert.equal((await sim()).retries, 1);
    }

    // ---- Scarab and small scarab: a walking beetle curls when it sees him and rolls at him; a roll catches a courier who stands still,
    // a full jump clears it, and it ends on its back, where knives break it (two for the scarab, one for the small one) ----
    for (const [type, hits] of [['scarab', 2], ['scarablet', 1]]) {
      trace(type);
      const id = await place(type, free, 400);
      await walkTo(380);
      await until('the ' + type + ' curls up', id, (s, m) => m.phase === 'curl', 600, 1);
      await until('and rolls', id, (s, m) => m.phase === 'roll', 80, 1);
      await caught('the roll catches a courier who stands still', 200);
      assert.equal((await mon(id)).phase, 'walk', 'a walking ' + type + ' again after the courier respawned');
      await walkTo(380);
      await until('the ' + type + ' curls up again', id, (s, m) => m.phase === 'curl', 600, 1);
      await until('and rolls', id, (s, m) => m.phase === 'roll' && m.rolled > 30, 80, 1);
      await draws(type, id, -18);
      const before = (await sim()).retries;
      await until('it is close enough to jump', id, (s, m) => Math.abs(m.x - s.player.x) < 150, 80, 1);
      await keys('Space'); await advance(34); await keys();
      await until('the ' + type + ' lies on its back', id, (s, m) => m.phase === 'back', 200, 1);
      assert.equal((await sim()).retries, before, 'a full jump cleared the roll');
      assert.equal(await cueCount('break-scarab'), 0, 'nothing broke yet');
      // Turn to it and throw while it lies there: a standing throw reaches a scarab on its back.
      for (let i = 0; i < 300 && (await mon(id)).hp > 0; i++) {
        const m = await mon(id), s = await sim(), gap = m.x - s.x;
        if (m.phase === 'back' && Math.abs(gap) < 230) { await keys(); await tap(gap > 0 ? 'ArrowRight' : 'ArrowLeft'); await tap('KeyX'); await advance(8); continue; }
        await keys(gap > 0 ? 'ArrowRight' : 'ArrowLeft');
        await advance(1);
        const now = await mon(id);
        if (now.phase === 'walk' || now.phase === 'rise') break;
      }
      await keys();
      assert.equal((await mon(id)).hp, 0, 'the ' + hits + ' knives landed on its back and broke it');
      assert.equal((await sim()).retries, before, 'and the courier was not caught again');
    }

    // ---- Bell Warden: a statue until he is within 620 px, then it stands for its intro and fights. A throw from the ground is blocked by its body,
    // a level throw from a jump reaches the light in its chest and counts; its slam sends a wave along the floor that catches a courier who stands still ----
    {
      trace('warden');
      const id = await place('warden', free, 400);
      await until('the warden wakes', id, (s, m) => m.phase !== 'sleep', 120, 1);
      assert.equal((await mon(id)).hp, 20, 'a fresh warden');
      await walkTo(330);
      await until('the intro is over', id, (s, m) => m.phase === 'idle', 200, 1);
      assert.equal((await sim()).retries, 0, 'standing before it is not a catch');
      const feet = (await mon(id)).y;
      // From the ground: the knife meets the body below the light, so it is blocked.
      await tap('KeyX');
      await until('the throw from the ground is blocked', id, (s, m) => m.blocked > 0 || m.hp < 20, 80, 1);
      assert.equal((await mon(id)).hp, 20, 'a throw from the ground does not count');
      assert.ok((await mon(id)).blocked > 0, 'it shows the blocked flash');
      // From a jump: the level throw at the light's height counts.
      await keys('Space');
      await until('the jump rises to the light', null, `(s) => s.player.y <= ${feet - 78} && s.player.y >= ${feet - 100}`, 60, 1);
      await tap('KeyX');
      await keys();
      await until('the throw from a jump counts', id, (s, m) => m.hp < 20, 80, 1);
      assert.equal((await mon(id)).hp, 19, 'one counted hit');
      assert.equal((await mon(id)).hits, 1);
      await draws('warden', id, -120);
      await keys();
      await caught('the wave of the slam catches a courier who stands still', 700);
      const fresh = await mon(id);
      assert.ok(['sleep', 'intro'].includes(fresh.phase) && fresh.hp === 20 && fresh.hits === 0, 'a fresh warden, with full hit points, after the courier respawned (it wakes again at once: the start is within its range): ' + JSON.stringify([fresh.phase, fresh.hp, fresh.hits]));
    }

    assert.deepEqual(looked, ['guardian', 'mimic', 'hollow', 'thief', 'censer', 'fiend', 'scarab', 'scarablet', 'warden'], 'every drawing was looked at');
    assert.deepEqual(errors, [], 'no uncaught page errors');
    assert.deepEqual(external, [], 'all resources are available offline');
    console.log('Placed the guardian, mimic, hollow, thief, ember censer, spire fiend, scarab, small scarab and Bell Warden from the palette on the Monster yard: each one woke or acted as its card says, ' +
      'hurt where it hurts, was put out the way its text says, and its drawing was not blank.');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader']
  });
  const file = values.file || path.join(__dirname, '../demos/vesper-lines/index.html');
  try {
    if (values.part !== 'cards') await checkYard(browser, file);
    if (values.part !== 'yard') await checkCards(browser, file);
  }
  finally { await browser.close(); }
})().catch(err => {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(err.stack || err).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Vesper monster check::' + message);
  }
  console.error(err); process.exitCode = 1;
});
