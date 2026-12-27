// The trainer (levels/trainer.js, drill.js, ways-trainer.js): six stations for the chain, none of which is passed without it,
// no death, a clock per attempt, and a coach that solves each station in each way with real key presses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, DT } from '../src/sim/sim.js';
import { grip } from '../src/sim/grip.js';
import { LEVELS, level } from '../src/sim/levels/index.js';
import { newKeep, trialKeep, toSave } from '../src/sim/keep.js';
import { restart, skip } from '../src/sim/drill.js';
import { setGod } from '../src/sim/spot.js';
import { coach } from '../src/sim/ways-trainer.js';
import { bot } from '../src/sim/bot.js';

const L = LEVELS.trainer, KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const IDS = ['bite', 'climb', 'swing', 'pull', 'rings', 'all'];
function game({ check = 0, way = 1, over, keep = trialKeep(L) } = {}) { return create({ area: 'trainer', check, keep: { ...keep, perks: [], eggs: [] }, grip: grip(way, over) }); }
const tick = (G, inp = {}) => step(G, { ...KEYS, ...inp });
function run(G, n, inp = {}) { const seen = []; for (let i = 0; i < n; i++) { tick(G, typeof inp === 'function' ? inp(i) : inp); seen.push(...G.ev.map(e => ({ ...e }))); } return seen; }
const drills = seen => seen.filter(e => e.type === 'drill').map(e => [e.what, e.id]);

test('the trainer is a trial area of six stations with a checkpoint at each start, no enemies and no coins', () => {
  assert.ok(L.trial);
  assert.deepEqual([L.SPAWN, L.COINS, L.GOODS], [[], [], []]);
  assert.deepEqual(L.DRILLS.map(d => d.id), IDS);
  assert.deepEqual(L.CHECK.map(c => [c.x, c.y]), L.DRILLS.map(d => [d.start.x, d.start.y]));
  L.DRILLS.forEach((d, i) => {
    assert.ok(d.start.x > d.x0 && d.start.x < d.x1, d.id);
    if (i) assert.equal(d.x0, L.DRILLS[i - 1].x1, d.id);
    for (const id of d.rings) assert.ok(L.RINGS.some(r => r.id === id && r.x > d.x0 && r.x < d.x1), `${d.id}: ${id}`);
  });
  assert.equal(L.DRILLS.flatMap(d => d.rings).length, L.RINGS.length);
  for (let check = 0; check < 6; check++) {
    const G = game({ check });
    assert.deepEqual([G.p.x, G.p.y, G.check, G.drill.at], [L.DRILLS[check].start.x, 0, check, check]);
    run(G, 120); assert.ok(G.p.ground && G.p.y === 0 && !G.deaths, `${check}`);
  }
});

test('only the trainer has a drill', () => {
  for (const id of Object.keys(LEVELS)) assert.equal('drill' in create({ area: id }), id === 'trainer', id);
  assert.deepEqual(game().drill, { at: 0, t: 0, on: false, tries: 0, done: [], cleared: false });
});

test('the keep that goes in has the chain, and nothing of it is ever saved', () => {
  assert.deepEqual([trialKeep(L).chain, trialKeep(L).area], [true, 'trainer']);
  const G = game(), before = JSON.stringify(G.keep);
  const seen = run(G, 200, { u: true, throw: true });
  assert.equal(toSave(G), null);
  G.ev.push({ type: 'check' }); assert.equal(toSave(G), null);
  assert.equal(JSON.stringify(G.keep), before);
  assert.ok(!seen.some(e => e.type === 'check'));
});

test('an attempt begins with the first input after a start, and its clock runs until the station is done', () => {
  const G = game({ way: 2 });
  run(G, 90); assert.deepEqual([G.drill.on, G.drill.t, G.drill.tries], [false, 0, 0]);
  tick(G, { l: true }); assert.deepEqual([G.drill.on, G.drill.tries], [true, 1]);
  run(G, 59); assert.ok(Math.abs(G.drill.t - 60 * DT) < 1.5 * DT, `${G.drill.t}`);
});

test('station 1 is done when he has hung at its ring for .3 s, once per attempt, and the clock stops', () => {
  const G = game({ way: 2 }); run(G, 60);
  let at = 0, hung = 0, t = 0;
  const seen = [];
  for (let i = 0; i < 400; i++) { tick(G, { u: true, throw: i < 2 }); if (G.p.hang) hung++; seen.push(...G.ev.map(e => ({ ...e }))); if (!at && G.drill.cleared) { at = hung; t = G.drill.t; } }
  assert.ok(at >= 17 && at <= 19, `done after ${at} ticks hanging`);
  const done = seen.filter(e => e.type === 'drill');
  assert.deepEqual(done.map(e => [e.what, e.id, e.tries]), [['done', 'bite', 1]]);
  assert.ok(Math.abs(done[0].t - t) < 1e-9 && t > .5 && t < 3, `${t}`);
  assert.equal(G.drill.t, t); assert.ok(!G.drill.on);
  assert.deepEqual(G.drill.done, ['bite']);
});

test('walking into the next station starts it; walking back does not start an attempt', () => {
  const G = game({ way: 2 }); run(G, 60);
  G.p.x = 615.9; run(G, 5, { r: true }); assert.equal(G.drill.at, 1);
  assert.deepEqual([G.check, G.drill.cleared], [1, false]);
  // He is walking: the first input after the start is the key still held.
  run(G, 2, { r: true }); assert.deepEqual([G.drill.on, G.drill.tries], [true, 1]);
  G.p.x = 615.9; run(G, 30, { l: true }); assert.equal(G.drill.at, 0);
  assert.deepEqual([G.drill.on, G.drill.t], [false, 0]);
  run(G, 30, { l: true }); assert.deepEqual([G.drill.on, G.drill.t, G.drill.tries], [false, 0, 0]);
  restart(G); run(G, 30, { l: true }); assert.deepEqual([G.drill.on, G.drill.tries], [true, 1]);
});

test('no death: a ditch puts him back at the start of the station, with and without the test mode', () => {
  for (const god of [false, true]) for (const [check, x] of [[2, 649], [4, 697], [5, 739], [5, 775]]) {
    const G = game({ check, way: 2 }); if (god) setGod(G, true); run(G, 60, { r: true });
    Object.assign(G.p, { x, y: -.5, ground: false, coyote: 0, vx: 0, vy: 0 });
    const tries = G.drill.tries, seen = run(G, 60);
    assert.deepEqual(seen.filter(e => ['die', 'respawn'].includes(e.type)), [], `${check}, ${x}`);
    const r = seen.findIndex(e => e.type === 'rescue'), a = seen.findIndex(e => e.type === 'drill');
    assert.ok(r >= 0 && a === r + 1, `${check}, ${x}`);
    assert.deepEqual(drills(seen), [['again', L.DRILLS[check].id]]);
    const { start } = L.DRILLS[check];
    assert.deepEqual([G.p.x, G.p.y, G.p.vx, G.p.f, G.s.st, G.deaths, G.drill.at], [start.x, start.y, 0, 1, 'home', 0, check]);
    assert.deepEqual([G.drill.on, G.drill.t, G.drill.tries], [false, 0, tries]);
    run(G, 30, { r: true }); assert.ok(G.p.x > start.x && G.drill.on && G.drill.tries === tries + 1);
    restart(G); tick(G, { r: true }); assert.deepEqual([G.p.x, G.drill.on], [start.x, false], 'a short build');
  }
});

test('restart does the same by hand, with the pulls of the station up again; skip goes a station on or back, clamped', () => {
  const G = game({ check: 3, way: 2 }); run(G, 60);
  G.pulls[0].st = 'fall'; G.pulls[1].st = 'fall'; run(G, 120);
  assert.deepEqual(G.pulls.map(o => o.st), ['down', 'down']);
  run(G, 10, { r: true }); G.ev.length = 0; restart(G);
  assert.deepEqual(G.ev.map(e => [e.type, e.what, e.id]), [['rescue', undefined, undefined], ['drill', 'again', 'pull']]);
  assert.deepEqual([G.p.x, G.p.y], [L.DRILLS[3].start.x, 0]);
  assert.deepEqual(G.pulls.map(o => o.st), ['up', 'down']);
  skip(G, 1); assert.deepEqual([G.drill.at, G.check, G.p.x], [4, 4, L.DRILLS[4].start.x]);
  assert.deepEqual([G.drill.on, G.drill.t, G.drill.tries, G.drill.cleared], [false, 0, 0, false]);
  skip(G, 5); assert.equal(G.drill.at, 5); skip(G, -1); assert.equal(G.drill.at, 4);
  skip(G, -9); assert.equal(G.drill.at, 0); skip(G, -1); assert.equal(G.drill.at, 0);
});

test('a rescue while the head bites or flies brings it home with him', () => {
  for (const way of [1, 2, 3]) {
    const G = game({ check: 0, way }); run(G, 60); G.p.x = G.s.x = 605.9;
    for (let i = 0; i < 90 && G.s.st !== 'bite'; i++) tick(G, { u: true, throw: way === 1 || i === 0 });
    assert.equal(G.s.st, 'bite', `way ${way}`);
    restart(G); assert.deepEqual([G.s.st, G.p.hang, G.p.onSkull, G.s.ring], ['home', false, false, null]);
    run(G, 60); assert.equal(G.s.st, 'home');
    run(G, 5, { throw: true }); assert.equal(G.s.st, 'fly'); restart(G); assert.equal(G.s.st, 'home');
  }
});

// The coach at the keys from a station's start, or through all six; `delay` ticks of lag between what it sees and what is pressed.
function solve(check, way, { over, delay = 0, all = false, seconds = 30 } = {}) {
  const G = game({ check, way, over }), late = Array(delay).fill(KEYS), want = all ? IDS.length : 1;
  let n = 0, held = 0, most = 0, rescues = 0;
  while (n < seconds / DT && G.drill.done.length < want) {
    late.push(coach(G)); const k = late.shift();
    most = Math.max(most, held = k.throw ? held + 1 : 0);
    step(G, k); n++; rescues += G.ev.filter(e => e.type === 'rescue').length;
  }
  return { ok: G.drill.done.length === want, t: n * DT, most: most * DT, rescues, G };
}

test('the coach solves every station in every way from its start, at the first try and without a fall', () => {
  // Seconds, the walk to the mark and the pauses included.
  const within = [4, 5, 5, 8, 8, 20];
  for (const way of [1, 2, 3]) within.forEach((max, check) => {
    const r = solve(check, way), at = `way ${way}, ${IDS[check]}: ${r.t.toFixed(1)} s`;
    assert.ok(r.ok && r.t <= max, at);
    assert.deepEqual([r.rescues, r.G.drill.tries], [0, 1], at);
    if (way > 1) assert.ok(r.most <= .15, `${at}: throw held ${r.most.toFixed(2)} s`);
  });
});

test('and all six in one go, in every way', () => {
  for (const way of [1, 2, 3]) {
    const r = solve(0, way, { all: true, seconds: 60 });
    assert.ok(r.ok, `way ${way}: ${r.G.drill.done} after ${r.t.toFixed(1)} s`);
    assert.deepEqual([r.G.drill.done, r.rescues], [IDS, 0]);
    if (way > 1) assert.ok(r.most <= .15);
  }
});

test('and with every setting of the chain at either end of its range, one at a time', () => {
  const settings = { reach: [.6, 2], climb: [3, 10], pump: [6, 20], leap: [.4, 1], line: [false, true], atOnce: [false, true], split: [false, true] };
  const failed = [];
  for (const way of [1, 2, 3]) for (const [name, ends] of Object.entries(settings)) for (const v of ends) {
    IDS.forEach((id, check) => { if (!solve(check, way, { over: { [name]: v } }).ok) failed.push(`way ${way}, ${name} ${v}, ${id}`); });
  }
  assert.deepEqual(failed, []);
});

test('stations 1 to 4 are not frame work: in ways 2 and 3 keys that arrive late still solve them', () => {
  for (const delay of [3, 6]) for (const way of [2, 3]) for (let check = 0; check < 4; check++) {
    assert.ok(solve(check, way, { delay }).ok, `${delay} ticks, way ${way}, ${IDS[check]}`);
  }
});

test('the coach is what ?bot plays, and it only reads the game', () => {
  const G = game({ check: 4, way: 3 }); run(G, 200, () => coach(G));
  const before = JSON.stringify([G.p, G.s, G.drill, G.pulls, G.t]);
  assert.deepEqual(bot(G), coach(G));
  assert.equal(JSON.stringify([G.p, G.s, G.drill, G.pulls, G.t]), before);
});

test('without the chain no station from the second on has a way out: run and jump everywhere there is to get to', () => {
  // Where the first thing that needs the chain begins, station by station from the second.
  [628, 645.3, 671.2, 690.3, 723.2].forEach((stop, i) => {
    const G = game({ check: i + 1, keep: { ...trialKeep(L), chain: false } });
    run(G, 60);
    const acts = [];
    for (const h of [{}, { l: true }, { r: true }]) for (const jump of [false, true]) acts.push({ ...h, jump });
    const key = () => { const p = G.p; return [Math.round(p.x * 4), Math.round(p.y * 3), Math.round(p.vx / 2), Math.round(p.vy / 4), p.ground, p.jHeld, p.coyote > 0].join(); };
    const open = [{ ...G.p }], seen = new Set([key()]);
    let far = G.p.x;
    while (open.length) {
      const from = open.pop();
      for (const a of acts) {
        Object.assign(G.p, from);
        let fell = false;
        for (let n = 0; n < 6 && !fell; n++) { tick(G, a); fell = G.ev.some(e => e.type === 'rescue'); }
        if (fell) continue;
        if (G.p.ground) far = Math.max(far, G.p.x);
        const k = key(); if (!seen.has(k)) { seen.add(k); open.push({ ...G.p }); }
      }
    }
    assert.ok(far < stop + .01 && far > stop - 1.5, `${IDS[i + 1]}: stood as far as ${far.toFixed(2)}`);
  });
});

// A search for a way past a pull station's block with the thing still up: random presses from the states reached so far, the far
// and high ones more often. Returns how many states it had to expand, 0 if it found none.
function around(area, check, way, over, budget, { pull, face, end }) {
  const G = create({ area, check, keep: { ...trialKeep(L), perks: [], eggs: [] }, grip: grip(way, over) });
  run(G, 60);
  const up = G.pulls.map(o => ({ ...o })), thing = G.pulls.find(o => o.id === pull), acts = [];
  for (const h of [{}, { l: true }, { r: true }]) for (const v of [{}, { u: true }, { d: true }]) for (const jump of [false, true]) for (const throw_ of [false, true]) acts.push({ ...h, ...v, jump, throw: throw_ });
  const buckets = new Map(), seen = new Set();
  let rnd = 5;
  const rand = () => (rnd = rnd * 48271 % 2147483647) / 2147483647;
  // Back to a state exactly: some keys come and go (s.last, s.wide).
  const put = (to, from) => { for (const k in to) if (!(k in from)) delete to[k]; Object.assign(to, from); };
  const keep = () => {
    const p = G.p, s = G.s;
    const k = [Math.round(p.x * 3), Math.round(p.y * 4), Math.round(p.vx / 2), Math.round(p.vy / 3), s.st, s.st === 'bite' ? Math.round(s.len * 2) : s.st === 'home' ? 0 : [Math.round(s.x), Math.round(s.y)], s.free, p.onSkull, p.hang, p.ground, p.jHeld, p.tHeld, p.fling, s.last, s.wide].join();
    if (seen.has(k)) return;
    seen.add(k);
    const b = [Math.floor(p.x), Math.floor(p.y), s.st, p.ground].join();
    if (!buckets.has(b)) buckets.set(b, { rank: p.x + 1.5 * p.y, list: [] });
    buckets.get(b).list.push({ p: { ...p }, s: { ...s }, t: G.t });
  };
  keep();
  for (let i = 0; i < budget && buckets.size; i++) {
    let id, most = -Infinity;
    if (rand() < .5) for (const [k, b] of buckets) { const rank = b.rank + 3 * rand(); if (rank > most) { most = rank; id = k; } }
    else id = [...buckets.keys()][Math.floor(rand() * buckets.size)];
    const b = buckets.get(id), from = b.list.splice(Math.floor(rand() * b.list.length), 1)[0];
    if (!b.list.length) buckets.delete(id);
    for (const a of acts) {
      put(G.p, from.p); put(G.s, from.s); G.t = from.t; G.drill.at = check; G.drill.cleared = true;
      G.pulls.forEach((o, j) => Object.assign(o, up[j]));
      const long = rand() < .3 ? 1 + Math.floor(rand() * 3) : 6;
      let out = false;
      for (let n = 0; n < long && !out; n++) {
        tick(G, a); out = thing.st !== 'up' || G.ev.some(e => e.type === 'rescue');
        const p = G.p;
        if (!out && p.ground && !p.onSkull && (p.x > face - .3 && p.y > 4.3 && p.x < end + .5 || p.x > end + .3)) return i + 1;
      }
      if (!out) keep();
    }
  }
  return 0;
}

// The pull stations: station 6 from just behind its second ditch. Without the loaded ring the same data is the control.
const PAST = [
  { check: 3, pull: 'step', face: 671.5, end: 676, x: 661 },
  { check: 5, pull: 'step6', face: 756, end: 760, x: 745 },
];
for (const at of PAST) {
  test(`station ${at.check + 1} is not passed with the thing still up, in any way, with ordinary and with the strongest values`, () => {
    const data = { ...L, CHECK: L.CHECK.map((c, i) => (i === at.check ? { ...c, x: at.x } : c)) };
    const real = level(data), free = level({ ...data, PULLS: L.PULLS.map(o => (o.id === at.pull ? { ...o, ring: 'none' } : o)) });
    for (const way of [1, 2, 3]) for (const over of [undefined, { leap: 1, pump: 20, climb: 10, reach: 2 }]) {
      const name = `way ${way}, ${over ? 'strongest' : 'ordinary'} values`;
      const found = around(free, at.check, way, over, 5000, at);
      assert.ok(found, `${name}: the search finds the shortcut where the ring is not loaded`);
      // The same search, allowed half as much again as the control needed.
      assert.equal(around(real, at.check, way, over, Math.max(1500, Math.ceil(found * 1.5)), at), 0, name);
    }
  });
}
