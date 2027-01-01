// The two gaps of the quarter that lead through flats: a clothes line catches the fallen, two rooms, two ways back up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, level } from '../src/sim/levels/index.js';
import { quarter } from '../src/sim/levels/quarter.js';
import { create, step, sync, reset, hurt, DT } from '../src/sim/sim.js';
import { newKeep, trialKeep, pack, unpack, stamp } from '../src/sim/keep.js';
import { setGod, safeGround } from '../src/sim/spot.js';
import { bot } from '../src/sim/bot.js';
import { moveOn } from '../src/areas.js';
import { flood, traps } from './flood.mjs';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
// The real level with nobody in it.
const L = { ...LEVELS.quarter, SPAWN: [], CROSSINGS: [], FORM: null };
const GAPS = [{ id: 'collector', x0: 166, x1: 180, to: { x: 182.6, y: 5 } }, { id: 'wake', x0: 206, x1: 226.5, to: { x: 229, y: 5 } }];

// A game with him in the air at a place; more: what else holds of him.
function at(x, y, more = {}, eggs = ['toll']) {
  const G = create({ area: L, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: [...eggs] } });
  G.en = []; sync(G);
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: false, on: null, coyote: 0, build: 0, inv: 0, ...more });
  Object.assign(G.s, { x, y: y + 1.3 });
  return G;
}
// Ticks him on and notes what is heard of the line. Returns after `n` ticks.
function run(G, n = 400, keys = {}, log = { line: [], indoors: [], die: [], rescue: [], tick: 0 }) {
  for (let i = 0; i < n; i++, log.tick++) {
    step(G, { ...KEYS, ...(typeof keys === 'function' ? keys(G, i) : keys) }); G.en = [];
    for (const e of G.ev) if (log[e.type]) log[e.type].push({ ...e, tick: log.tick });
  }
  return log;
}
// Where the head is in a flat: at home, unless the collector has it on his shelf.
const headIn = G => (G.flat?.st === 'shelf' ? 'stolen' : 'home');
// Caught once, set down .9 s later where the flat begins, and standing there.
function caught(G, gap, log, what) {
  assert.deepEqual([log.line.length, log.indoors.length, log.die.length], [1, 1, 0], `${what}: line, indoors, die`);
  assert.equal(log.line[0].id, gap.id, what); assert.equal(log.indoors[0].id, gap.id, what);
  assert.equal(log.indoors[0].tick - log.line[0].tick, Math.round(.9 / DT), `${what}: on the line`);
  assert.equal(G.phase, 'play', what); assert.ok(!G.p.dead && G.p.ground, `${what}: stands`);
  // the line's state is gone; without the egg whoever lives there has one of his own now
  assert.equal(G.flat?.id, G.keep.eggs.includes(gap.id) ? undefined : gap.id, what); assert.notEqual(G.flat?.st, 'line', what);
  assert.ok(Math.abs(G.p.y - gap.to.y) < .01, `${what}: floor, y ${G.p.y}`);
}

test('whoever falls into gap 1 or 2, from either rim, at any speed, is caught once and stands in the flat .9 s later, armour as before', () => {
  for (const gap of GAPS) {
    const xs = [gap.x0 + .3, gap.x1 - .3]; for (let x = gap.x0 + .5; x < gap.x1; x += .5) xs.push(x);
    for (const x of xs) for (const vx of [-6.2, 0, 6.2]) for (const armour of x === xs[0] ? [0, 1] : [0]) {
      const G = at(x, 12, { vx, armour }), what = `${gap.id} from ${x} at ${vx}`, held = { l: vx < 0, r: vx > 0 };
      let landed = null;
      const log = run(G, 130, g => { if (g.phase === 'line') return held; if (!landed && g.p.ground) landed = { x: g.p.x, y: g.p.y }; return landed ? {} : held; });
      caught(G, gap, log, what);
      assert.ok(Math.abs(G.p.x - gap.to.x) < .6, `${what}: x ${G.p.x}`); assert.equal(G.p.armour, armour, what);
      run(G, 90, {}, log); assert.equal(log.line.length, 1, `${what}: not twice`); assert.ok(G.p.ground, what);
    }
  }
});

test('the same with the head flying, biting and coming home', () => {
  for (const gap of GAPS) {
    const mid = (gap.x0 + gap.x1) / 2;
    for (const [what, keys] of [['flying', { throw: true }], ['flying up', { throw: true, u: true }], ['flying down', { throw: true, d: true }]]) {
      const G = at(mid, 9.5), log = run(G, 1, keys); assert.notEqual(G.s.st, 'home', what);
      while (!log.line.length && log.tick < 60) run(G, 1, {}, log);
      assert.equal(G.s.st, 'home', `${what}: home at once`);
      run(G, 120, {}, log); caught(G, gap, log, what); assert.equal(G.s.st, headIn(G), what);
    }
    const back = at(mid, 9); Object.assign(back.s, { st: 'back', x: mid + 3, y: 12 });
    const b = run(back, 130); caught(back, gap, b, 'coming home'); assert.equal(back.s.st, headIn(back));
  }
});

test('a head that bites as he passes the line comes home, and the throw ends in the flat', async () => {
  const { flats } = await import('../src/sim/flats.js');
  const G = at(172, 7.3, { hang: true, freeze: .1, slip: .1 });
  Object.assign(G.s, { st: 'bite', ring: G.L.RINGS.find(r => r.id === 'one1'), len: 8, free: false, force: { asked: true, t: .1, way: 1 } });
  G.ev.length = 0; flats(G, KEYS, false);
  assert.equal(G.phase, 'line'); assert.equal(G.s.st, 'home'); assert.equal(G.s.force, undefined);
  assert.deepEqual([G.p.hang, G.p.fling, G.p.onSkull, G.p.freeze, G.p.slip], [false, false, false, 0, 0]);
  assert.deepEqual(G.ev.filter(e => e.type === 'line').map(e => e.id), ['collector']);
  const log = run(G, 120); assert.deepEqual([log.line.length, log.indoors.length, log.die.length], [0, 1, 0]);
});

test('on the full chain he hangs above the line; let go, he is caught once', () => {
  for (const [ring, gap] of [['one1', GAPS[0]], ['two2', GAPS[1]]]) {
    const r = L.RINGS.find(o => o.id === ring), G = at(r.x, 9, { tHeld: true });
    Object.assign(G.s, { st: 'bite', ring: r, len: 8, free: false, x: r.x, y: r.y });
    const log = run(G, 240, { d: true, throw: true });
    assert.equal(G.s.st, 'bite', ring); assert.deepEqual([log.line.length, log.die.length], [0, 0], `${ring}: taut at ${G.p.y}`);
    run(G, 1, {}, log); run(G, 200, (g, i) => (i < 2 && g.phase === 'play' ? { throw: true } : {}), log);
    caught(G, gap, log, `let go of ${ring}`);
  }
});

test('in the .22 s of a blow he is caught all the same, and moves again in the flat', () => {
  for (const gap of GAPS) for (const y of [7.3, 8]) {
    const G = at((gap.x0 + gap.x1) / 2, y, { armour: 1 }); hurt(G, 1); assert.ok(G.p.freeze > 0);
    const log = run(G, 130); caught(G, gap, log, `blow at ${y}`); assert.equal(G.p.freeze, 0);
    const x = G.p.x; run(G, 20, { r: true }, log); assert.ok(G.p.x > x + .5, 'walks');
  }
});

test('nothing hurts him on the line and nobody walks or throws there', () => {
  const G = at(172, 7.3), log = run(G, 2);
  assert.equal(G.phase, 'line'); assert.equal(G.flat.st, 'line'); assert.equal(G.flat.id, 'collector');
  hurt(G, 1); run(G, 20, { l: true, jump: true, throw: true }, log);
  assert.equal(G.phase, 'line'); assert.equal(G.s.st, 'home'); assert.ok(Math.hypot(G.s.x - G.p.x, G.s.y - G.p.y - 1.3) < .1, 'the head stays with him');
  run(G, 60, { jump: true }, log); caught(G, GAPS[0], log, 'keys on the line'); // a jump held through the landing does not fire
});

test('one who is dead already is not caught', () => {
  for (const gap of GAPS) {
    const G = at((gap.x0 + gap.x1) / 2, 7.2, { dead: 1 }), log = run(G, 40);
    assert.equal(log.line.length, 0); assert.equal(G.phase, 'play'); assert.equal(G.flat, undefined);
  }
});

test('loading or dying on the line leaves no G.flat and phase play', () => {
  for (const gap of GAPS) {
    const G = at((gap.x0 + gap.x1) / 2, 8), log = run(G, 30); assert.equal(G.phase, 'line', gap.id); assert.equal(log.line.length, 1);
    const keep = unpack(pack(stamp(G))), H = create({ area: keep.area, check: keep.check, keep });
    assert.equal(H.phase, 'play'); assert.equal(H.flat, undefined); assert.equal(H.p.x, H.L.CHECK[H.check].x);
    reset(G); assert.equal(G.phase, 'play'); assert.equal(G.flat, undefined); assert.equal(G.p.x, G.L.CHECK[G.check].x);
    const after = run(G, 90); assert.deepEqual([after.line.length, after.indoors.length], [0, 0]);
  }
});

test('the test mode: caught once, set down and safe in the flat; switched over on the line, the throw is finished', () => {
  for (const gap of GAPS) {
    const mid = (gap.x0 + gap.x1) / 2, G = at(mid, 12); setGod(G, true, { x: mid, y: 12 });
    Object.assign(G.p, { ground: false, build: 0 });
    const log = run(G, 300); caught(G, gap, log, 'god'); assert.equal(log.rescue.length, 0); assert.equal(G.god.y, gap.to.y);
    for (const on of [true, false]) {
      const H = at(mid, 8); if (!on) { setGod(H, true, { x: mid, y: 12.6 }); Object.assign(H.p, { x: mid, y: 8, ground: false, build: 0 }); }
      const h = run(H, 20); assert.equal(H.phase, 'line'); setGod(H, on);
      assert.equal(H.phase, 'play'); assert.equal(H.flat, undefined); assert.deepEqual([H.p.x, H.p.y], [gap.to.x, gap.to.y]);
      run(H, 200, {}, h); assert.deepEqual([h.line.length, h.die.length, h.rescue.length], [1, 0, 0], `switched ${on}`); assert.ok(H.p.ground);
    }
  }
});

test('the test mode never sets him down under the line from above it', () => {
  for (const x of [172, 214, 216, 222]) {
    const G = at(x, 12.6), w = safeGround(G, x, 12.6);
    assert.ok(!w || !GAPS.some(g => w.x > g.x0 && w.x < g.x1 && w.y < 7.4), `from ${x}: ${w?.x}, ${w?.y}`);
  }
  // down in the cellar its floor still holds him
  assert.deepEqual(safeGround(at(214, -3), 214, -3), { x: 214, y: -3 });
});

const pit = (x0, x1, y) => ({ x0, x1, y });
test('the other ten gaps kill as before', () => {
  assert.equal(L.SPIKES.length, 10); assert.deepEqual(L.NETS.map(n => n.id), ['collector', 'wake']);
  assert.deepEqual(L.SPIKES, quarter.SPIKES);
  for (const k of L.SPIKES) {
    const G = at((k.x0 + k.x1) / 2, k.y + 2), log = run(G, 40);
    assert.deepEqual([log.die.length, log.line.length], [1, 0], `gap at ${k.x0}`); assert.equal(log.die[0].why, 'spikes');
  }
});

test('the bot’s way over the roofs is the same to the tick with and without the flats', () => {
  // the quarter as it was: its own lists, and spikes in the two gaps
  const bare = level({ ...quarter, SPIKES: [pit(166, 180, 6), pit(206, 226.5, 6), ...quarter.SPIKES.filter(k => k.x0 !== 166 && k.x0 !== 206)] });
  for (const seed of [1, 2, 3, 4, 5]) {
    const [was, is] = [bare, LEVELS.quarter].map(area => {
      const G = create({ area, seed, keep: trialKeep(LEVELS.quarter) }), trace = [];
      for (let i = 0; i < 60 * 420 && G.phase !== 'end'; i++) { step(G, bot(G)); trace.push(`${G.p.x.toFixed(4)},${G.p.y.toFixed(4)}`); }
      return trace;
    });
    assert.ok(was.length > 600, `seed ${seed}: ${was.length} ticks`);
    const off = was.findIndex((v, i) => v !== is[i]);
    assert.deepEqual([off, is.length], [-1, was.length], `seed ${seed}: tick ${off}, ${was[off]} and ${is[off]}`);
  }
});

test('each tub can be cleared by a press window of 20 ticks or more, in either direction', () => {
  const tubs = L.WATERS.filter(w => w.back && w.y === -3.5);
  assert.equal(tubs.length, 2);
  for (const [i, { x0, x1 }] of tubs.entries()) {
    // running up from where one lands or is set down: [start, direction, far rim]
    for (const [x, dir, far] of [...(i ? [[212.4, 1], [214.8, 1], [224.6, -1]] : [[202.5, 1], [206.8, 1], [215.6, -1]])].map(([x, d]) => [x, d, d > 0 ? x1 : x0])) {
      let open = 0;
      for (let n = 0; n < 120; n++) {
        const G = at(x, -3, { ground: true }, ['toll', 'collector']);
        let wet = false, over = false;
        for (let t = 0; t < 260 && !wet && !over; t++) {
          run(G, 1, { l: dir < 0, r: dir > 0, jump: t >= n && t < n + 60 });
          wet = G.ev.some(e => e.type === 'rinse'); over = t > n && G.p.ground && (G.p.x - far) * dir > .3;
        }
        if (over && !wet) open++;
      }
      assert.ok(open >= 20, `tub ${i + 1} from ${x} towards ${dir}: ${open} ticks`);
    }
  }
});

test('both doors open: from the window to the roof in under 10 s with a hand 24 ticks late', () => {
  for (const [x0, lx] of [[182.6, 198.8], [229, 244.2]]) for (const late of [0, 6, 12, 24]) {
    const G = at(x0, 5, { ground: true, inv: 9 }, ['toll', 'collector', 'wake']);
    let w = 0, i = 0;
    for (; G.p.y < 12.55 && i < 1500; i++) {
      G.en = []; const p = G.p, dx = lx - p.x, near = Math.abs(dx) < .25; w = p.ground ? w + 1 : 0;
      step(G, { ...KEYS, l: dx < -.15, r: dx > .15, jump: near && w > late || !p.ground && p.vy > 0 });
      assert.ok(!p.dead && G.phase === 'play', `from ${x0}: tick ${i}`);
    }
    assert.ok(i < 600, `from ${x0}, ${late} late: ${(i / 60).toFixed(1)} s, at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
  }
});

test('whoever climbs out of a hatch without a stop is not met by the pallbearer, at any moment of his round, armoured or not', () => {
  for (const [id, x0, lo, hi] of [['collector', 194, 198, 199.6], ['wake', 239, 243.4, 245]]) for (const armour of [1, 0]) {
    const met = [];
    for (let wait = 0; wait < 600; wait += 7) { // ten seconds at the foot: his round is under four
      const G = create({ area: 'quarter', check: 3, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: ['toll', id] } });
      Object.assign(G.p, { x: x0, y: 5, base: 5, vx: 0, vy: 0, ground: true, on: null, build: 0, inv: 0, armour }); Object.assign(G.s, { x: x0, y: 6.3 });
      for (let i = 0; i < wait; i++) step(G, KEYS);
      let held = 0, hit = false, i = 0;
      for (; i < 900 && !(G.p.ground && G.p.y > 12.55) && !hit; i++) {
        const p = G.p, to = (lo + hi) / 2, jump = p.x > lo + .2 && p.x < hi - .1 && (p.ground ? !p.jHeld && !(held = 0) : ++held < 40);
        step(G, { ...KEYS, r: p.x < to - .15, l: p.x > to + .15, jump });
        hit = G.p.dead > 0 || G.ev.some(e => ['armour', 'die'].includes(e.type));
      }
      assert.ok(i < 900, `${id}, wait ${wait}: not up, at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
      if (hit) met.push(wait);
    }
    assert.deepEqual(met, [], `${id}, armour ${armour}: hit after these waits`);
  }
});

test('the flats and the cellar have no place without a way out, whichever of the two doors is open', async () => {
  const url = new URL('./flood-flats.mjs', import.meta.url).href, states = ['', 'collector', 'wake', 'collector,wake'];
  const all = await Promise.all(states.map(v => flood(`${url}?${v}`, { threads: 1 })));
  const shut = await Promise.all(states.map(async v => (await import(`${url}?${v}`)).spots()));
  all.forEach((r, i) => {
    const N = [...r.nodes.values()], some = f => N.some(f);
    // From everywhere: a roof, or in a shut room each of the places its resident needs him at, one after the other.
    for (let k = 0; k < 5; k++) {
      const done = new Set(r.done);
      for (const room of shut[i]) {
        const [a, b] = room.at[k % room.at.length], here = [...r.nodes].filter(([, n]) => Math.abs(n.y - room.y) < .05 && n.x >= a && n.x <= b);
        assert.ok(here.length, `eggs '${states[i]}': ${room.id}, place ${k} is reached`); for (const [key] of here) done.add(key);
      }
      assert.deepEqual(traps({ ...r, done }), [], `eggs '${states[i]}', place ${k}`);
    }
    assert.deepEqual([...r.got].filter(g => g !== 'rinse'), [], `eggs '${states[i]}': nobody dies there`);
    // shut in, he stays in his room; the way down to the cellar lies behind the collector's door
    assert.equal(some(n => n.y < 0), states[i].startsWith('collector'), `eggs '${states[i]}': the cellar`);
    assert.equal(some(n => n.y > 12), states[i] !== '', `eggs '${states[i]}': a roof`);
  });
});

test('the test mode switched off behind a flat’s door, the egg won in the trial alone: he stands in that flat, not shut in', async () => {
  const { behind, switchedOff } = await import('./flood-flats.mjs');
  for (const [id, other] of [['collector', 'wake'], ['wake', 'collector']]) for (const found of [[], [other]]) {
    const places = behind(id); assert.ok(places.length > 40, `${id}: ${places.length} places`);
    for (const at of places) {
      const G = switchedOff(id, at, found), what = `${id} at ${at}, eggs '${found}'`;
      const { room } = G.L.NETS.find(n => n.id === id);
      assert.ok(G.p.ground && G.p.y === room.y0 && G.p.x > room.x0 && G.p.x < room.x1, `${what}: stands at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
      assert.deepEqual([G.s.st === 'home' || G.s.st === 'stolen', G.p.hang, G.p.onSkull, !!G.god], [true, false, false, false], what);
    }
  }
});

test('a load or a reset never leaves him behind a flat’s door', () => {
  const beyond = (x, y) => y > 4 && y < 12.5 && (x > 196.4 && x < 205.2 || x > 241.8 && x < 251.2);
  for (const c of quarter.CHECK) assert.ok(!beyond(c.x, c.y), c.name);
  for (const [x, id] of [[200, 'collector'], [248, 'wake']]) {
    const G = at(x, 5, { ground: true }); setGod(G, true); G.keep.eggs.push(id); sync(G); run(G, 2); assert.ok(beyond(G.p.x, G.p.y));
    const keep = unpack(pack(stamp(G))), H = create({ area: keep.area, check: keep.check, keep }); run(H, 5); assert.ok(!beyond(H.p.x, H.p.y), `${id}: load`);
    reset(G); setGod(G, false); run(G, 5); assert.ok(!beyond(G.p.x, G.p.y), `${id}: reset`);
  }
});

test('a throw asked for while the head was coming home is not thrown in the flat', () => {
  for (const gap of GAPS) for (const keys of [{}, { throw: true }]) {
    const x = (gap.x0 + gap.x1) / 2, G = at(x, 7.3, {}, ['toll', 'collector', 'wake']); Object.assign(G.s, { st: 'back', next: true, x: x + 3, y: 12, idle: 0 });
    const thrown = []; let log = run(G, 1, { throw: true });
    for (let i = 0; i < 120; i++) { log = run(G, 1, keys, log); thrown.push(...G.ev.filter(e => e.type === 'throw')); }
    caught(G, gap, log, gap.id); assert.deepEqual([thrown.length, G.s.st], [0, 'home'], `${gap.id}, ${keys.throw ? 'held' : 'let go'}`);
  }
});

// ---- the two residents
const SHELF = [183.5, 186, 188.5, 191, 193.5];
// In a flat, on his feet, without its egg (unless `eggs` says otherwise), one tick on: whoever lives there is there.
function inside(x, more = {}, eggs = ['toll']) { const G = at(x, 5, { ground: true, ...more }, eggs); run(G, 1); return G; }
// Ticks on and returns what was heard.
function hear(G, n, keys = {}) {
  const ev = [];
  for (let i = 0; i < n; i++) { run(G, 1, typeof keys === 'function' ? keys(G, i) : keys); ev.push(...G.ev.map(e => ({ ...e, tick: i }))); }
  return ev;
}
const of = (ev, ...types) => ev.filter(e => types.includes(e.type)).map(e => e.type);
// J once, beside a place of the shelf.
function call(G, x) { Object.assign(G.p, { x, vx: 0 }); G.p.tHeld = false; return hear(G, 1, { throw: true }); }
const HOME = G => assert.deepEqual([G.flat, G.s.st], [undefined, 'home']);

test('landing in the flats without their eggs: the skull is on the shelf, the husband out of his coffin', () => {
  for (const [gap, id] of [[GAPS[0], 'collector'], [GAPS[1], 'wake']]) {
    const G = at((gap.x0 + gap.x1) / 2, 8), log = { line: [], indoors: [], die: [], rescue: [], tick: 0 };
    while (!log.indoors.length && log.tick < 90) run(G, 1, {}, log);
    assert.equal(G.flat?.id, id, 'on the tick he lands'); assert.equal(G.phase, 'play');
    if (id === 'collector') {
      assert.deepEqual(G.flat, { id, st: 'shelf', own: 3, n: 0, t: 0, on: true, wait: 0 });
      assert.deepEqual([G.s.st, G.s.x, G.s.y, G.s.vx, G.s.vy], ['stolen', 191, 7.2, 0, 0]);
      assert.deepEqual(G.L.NETS[0].shelf, { x: SHELF, y: 7.2 });
    } else {
      assert.deepEqual([G.flat.st, G.flat.x, G.flat.d, G.flat.hits, G.flat.t], ['run', 239.5, -1, 0, 0]); assert.ok(G.flat.rise > 0);
      assert.equal(G.s.st, 'home');
    }
  }
});

test('however he comes in: standing in the room is enough, and the collector waits for the head to be home', () => {
  for (const [x, id] of [[189, 'collector'], [234, 'wake']]) assert.equal(inside(x).flat?.id, id);
  const G = at(189, 5, { ground: true }); Object.assign(G.s, { st: 'back', x: 184, y: 9 });
  run(G, 2); assert.equal(G.flat, undefined); run(G, 40); assert.deepEqual([G.flat?.st, G.s.st], ['shelf', 'stolen']);
  // in the air, on a roof, in the cellar: nobody
  for (const [x, y] of [[189, 6], [189, 12.6], [214, -3], [233, .8]]) { const H = at(x, y, { ground: true }); run(H, 1); assert.equal(H.flat, undefined, `${x},${y}`); }
});

test('the own skull comes when called: egg, door, head home', () => {
  const G = inside(189, { armour: 1 }), door = () => G.solids.find(s => s.door === 'collector').off;
  // nobody within .9 beside him: nothing, and no other key brings the head back
  for (const x of [184.75, 191 + .95, 181, 196]) assert.deepEqual(of(call(G, x), 'mine', 'wrong', 'throw', 'recall', 'armour'), [], `at ${x}`);
  hear(G, 40, { u: true, jump: true }); hear(G, 40, { d: true });
  assert.deepEqual([G.flat.st, G.flat.own, G.flat.n, G.s.st, G.s.x], ['shelf', 3, 0, 'stolen', 191]); assert.equal(door(), false);
  const ev = call(G, 191 + .9);
  assert.deepEqual(of(ev, 'mine', 'egg', 'wrong', 'armour'), ['mine', 'egg']); assert.equal(ev.find(e => e.type === 'egg').id, 'collector');
  assert.deepEqual([G.flat, G.s.st, G.p.armour, door()], [undefined, 'back', 1, true]); assert.ok(G.keep.eggs.includes('collector'));
  // a throw pressed while it flies home is not stored up for its arrival
  const home = [...hear(G, 1), ...hear(G, 1, { throw: true }), ...hear(G, 90, { throw: true }), ...hear(G, 30)];
  assert.deepEqual(of(home, 'home', 'throw'), ['home']); HOME(G);
  run(G, 120, { r: true }); assert.ok(G.p.x > 197, `through the door: ${G.p.x}`); HOME(G);
});

test('a wrong one costs the armour, a second kills, he is back at the last lantern with his head', () => {
  const G = inside(189, { armour: 1 });
  let ev = call(G, SHELF[0] + .3);
  assert.deepEqual(of(ev, 'wrong', 'armour', 'mine', 'die'), ['wrong', 'armour']); assert.equal(ev.find(e => e.type === 'wrong').i, 0);
  assert.deepEqual([G.p.armour, G.flat.own, G.flat.n, G.s.st, G.s.x], [0, 1, 1, 'stolen', SHELF[1]]); assert.ok(G.p.vx > 0, 'knocked away from it');
  assert.ok(G.flat.wait > 1.19);
  // no call counts for 1.2 s, neither of the own one nor of a wrong one
  hear(G, 30);
  for (const x of [SHELF[1], SHELF[4]]) assert.deepEqual(of(call(G, x), 'mine', 'wrong', 'die'), [], `early at ${x}`);
  hear(G, 90); assert.equal(G.flat.wait, 0);
  ev = call(G, SHELF[4]);
  assert.deepEqual(of(ev, 'wrong', 'die'), ['wrong', 'die']); assert.ok(G.p.dead > 0);
  hear(G, 200);
  assert.ok(!G.p.dead); assert.equal(G.p.x, G.L.CHECK[G.check].x); HOME(G); assert.ok(!G.keep.eggs.includes('collector'));
});

test('the own one is recognisable: at each place its eyes are on for .9 s before he can reach it from the last', () => {
  const order = [3, 1, 4, 0, 2];
  for (let k = 0; k <= 6; k++) {
    // k mistakes, then straight to the new place and J there all the time
    const G = inside(182.6, { inv: 999 });
    for (let j = 0; j < k; j++) {
      assert.equal(G.flat.own, order[j % 5], `before mistake ${j + 1}`);
      hear(G, 100); assert.equal(of(call(G, SHELF[(G.flat.own + 1) % 5]), 'wrong').length, 1, `mistake ${j + 1}`);
    }
    const own = order[k % 5], x = SHELF[own]; assert.deepEqual([G.flat.own, G.flat.n, G.flat.t, G.flat.on], [own, k, 0, true]);
    let called = null; const lit = [];
    for (let i = 1; i < 300 && called === null; i++) {
      const ev = hear(G, 1, g => ({ r: x - g.p.x > .2, l: g.p.x - x > .2, throw: Math.abs(g.p.x - x) <= .9 && i % 2 === 0 }));
      if (of(ev, 'mine').length) called = i; else { assert.equal(of(ev, 'wrong').length, 0); lit.push(G.flat.on); }
    }
    assert.ok(called !== null, `after ${k} mistakes: the hand gets there`);
    assert.deepEqual(lit.slice(0, 53), Array(53).fill(true), `after ${k} mistakes: lit from the change for .9 s before the call`);
  }
  // .9 s on, .7 s off
  const G = inside(182.6), on = [true]; for (let i = 0; i < 191; i++) { run(G, 1); on.push(G.flat.on); }
  assert.deepEqual(on, Array.from({ length: 192 }, (_, i) => i % 96 < 54));
});

// The head sent at him from just beside him.
function fling(G) { Object.assign(G.s, { st: 'fly', x: G.flat.x - .7, y: 6.2, vx: 13.5, vy: 0, idle: 0, wide: false }); delete G.s.wide; }
const comeHome = G => Object.assign(G.s, { st: 'home', x: G.p.x, y: 6.3, vx: 0, vy: 0 });

test('two throws put the husband to bed; one does not; he hurts neither before .6 s nor in the coffin', () => {
  // .6 s of notice: he stands, and may be touched
  const G = inside(239.5, { armour: 1 });
  let ev = hear(G, 34);
  assert.deepEqual([G.flat.x, of(ev, 'armour', 'die').length], [239.5, 0]);
  ev = hear(G, 4); assert.deepEqual(of(ev, 'armour'), ['armour'], 'touching him is a blow'); assert.ok(G.flat.x < 239.5);
  // 4.6 a second, turning at both ends
  const R = inside(227.6, { inv: 999 }), xs = []; for (let i = 0; i < 600; i++) { run(R, 1); xs.push(R.flat.x); }
  assert.ok(Math.abs(xs[96] - xs[36] + 4.6) < .01, `speed ${xs[36] - xs[96]}`);
  assert.deepEqual([Math.min(...xs), Math.max(...xs.slice(100))].map(v => +v.toFixed(2)), [228.2, 241]);
  // one hit: he stops for .8 s and turns to the coffin, and no more than that
  const H = inside(229, { inv: 999 }); run(H, 120); const was = H.flat.x; assert.equal(H.flat.d, -1);
  fling(H); ev = hear(H, 1);
  assert.deepEqual([H.flat.st, H.flat.hits, H.flat.d], ['stun', 1, 1]); assert.equal(of(ev, 'knock').length, 1); assert.ok(H.s.vx < 0, 'it bounces off');
  const stood = H.flat.x; assert.ok(Math.abs(stood - was) < .1);
  run(H, 46); assert.deepEqual([H.flat.st, H.flat.x], ['stun', stood]);
  run(H, 6); assert.equal(H.flat.st, 'run'); assert.ok(H.flat.x > stood);
  // the same throw does not count again, wherever he walks into it, nor does a head on its way home
  for (let i = 0; i < 100; i++) { Object.assign(H.s, { x: H.flat.x, y: 6, vx: 0, vy: 0 }); if (H.s.st !== 'fly') break; run(H, 1); }
  comeHome(H); run(H, 1); Object.assign(H.s, { st: 'back', x: H.flat.x - .3, y: 6, idle: 0 }); run(H, 1);
  assert.deepEqual([H.flat.hits, H.flat.st, H.keep.eggs.includes('wake')], [1, 'run', false]);
  // the second: into the coffin, harmless, and the lid
  comeHome(H); run(H, 2); H.p.inv = 0; H.p.armour = 1; const door = H.solids.find(s => s.door === 'wake'); assert.equal(door.off, false);
  Object.assign(H.p, { x: H.flat.x < 235 ? 240 : 229 }); fling(H); run(H, 1);
  assert.deepEqual([H.flat.st, H.flat.hits, H.flat.d], ['bed', 2, Math.sign(239.5 - H.flat.x) || 1]);
  ev = hear(H, 100, g => { if (g.flat) Object.assign(g.p, { x: g.flat.x, vx: 0, inv: 0 }); return {}; });
  assert.deepEqual(of(ev, 'armour', 'die'), []); assert.deepEqual(of(ev, 'lid', 'egg'), ['lid', 'egg']);
  const lid = ev.find(e => e.type === 'lid'); assert.deepEqual([lid.x, lid.y], [239.5, 5]);
  assert.equal(H.flat, undefined); assert.ok(H.keep.eggs.includes('wake') && door.off);
  run(H, 120); assert.equal(H.flat, undefined);
});

test('a head that lies on the floor is no throw: he runs over it', () => {
  const G = inside(229, { inv: 999 }); run(G, 90); const at = G.flat.x - 1;
  let touched = false;
  for (let i = 0; i < 30; i++) { Object.assign(G.s, { st: 'fly', x: at, y: 5.28, vx: 0, vy: 0, idle: 0 }); run(G, 1); touched ||= Math.abs(G.flat.x - at) < .5; }
  assert.deepEqual([G.flat.hits, G.flat.st], [0, 'run']); assert.ok(touched);
});

test('a real throw at him: from across the room', () => {
  const G = inside(229, { armour: 1 }); run(G, 90);
  const ev = hear(G, 60, (g, i) => ({ throw: i === 0 }));
  assert.deepEqual([G.flat.hits, of(ev, 'armour').length], [1, 0]);
});

test('a hand 18 ticks late gets through both flats without a blow', async () => {
  const { run: hand } = await import('./flats-hand.mjs');
  for (const id of ['collector', 'wake']) for (const late of [0, 6, 12, 18]) for (let i = 0; i < 5; i++) {
    const o = hand(id, late, i);
    assert.ok(o.ok, `${id}, ${late} late, fall ${i}: ${o.heard} ${o.why ?? ''}`);
  }
});

test('test mode on or off, death, leaving the room or the area in either flat: no G.flat, head home', () => {
  for (const x of [189, 234]) {
    const what = `flat at ${x}`, fresh = () => { const G = inside(x, { armour: 1 }); run(G, 20); assert.ok(G.flat, what); return G; };
    let G = fresh(); setGod(G, true); HOME(G);
    run(G, 1); assert.ok(G.flat, `${what}: with the mode on he is there all the same`);
    assert.deepEqual(of(hear(G, 400, g => (g.flat?.st === 'run' ? { r: g.flat.x > g.p.x, l: g.flat.x < g.p.x } : {})), 'armour', 'die'), []);
    setGod(G, false); HOME(G);
    G = fresh(); reset(G); HOME(G);
    G = fresh(); G.p.armour = 0; G.p.inv = 0; hurt(G, 1); assert.ok(G.p.dead > 0); run(G, 200); HOME(G);
    G = fresh(); const keep = unpack(pack(stamp(G))), H = create({ area: keep.area, check: keep.check, keep }); HOME(H); run(H, 5); HOME(H);
    // a real change of area (areas.js, the way the exit leads on), with the mode off and with it on
    for (const god of [false, true]) {
      G = fresh(); if (god) { setGod(G, true); run(G, 1); assert.ok(G.flat, what); }
      const W = moveOn(G, 'works'); assert.equal(W.L.id, 'works'); HOME(W); W.en = []; step(W, KEYS); HOME(W);
    }
    // out of the room by whatever means (the test mode)
    for (const [ox, oy] of [[x, 12.6], [214, -3], [200, 5]]) { G = fresh(); Object.assign(G.p, { x: ox, y: oy, base: oy }); run(G, 1); HOME(G); }
  }
});

test('the test mode’s rescue gives the head back and the collector takes it anew', () => {
  const G = inside(189); setGod(G, true); run(G, 1); assert.equal(G.s.st, 'stolen');
  G.p.y = G.L.deathY - 1; const ev = hear(G, 1); assert.deepEqual(of(ev, 'rescue'), ['rescue']);
  run(G, 2); assert.deepEqual([G.flat?.st, G.s.st], ['shelf', 'stolen']);
});

test('with both eggs neither resident appears', () => {
  for (const [x, id, other] of [[189, 'collector', 'wake'], [234, 'wake', 'collector']]) {
    const G = inside(x, {}, ['toll', 'collector', 'wake']); run(G, 200); HOME(G);
    HOME(inside(x, {}, ['toll', id]));
    assert.equal(inside(x, {}, ['toll', other]).flat?.id, id);
  }
  for (const gap of GAPS) {
    const G = at((gap.x0 + gap.x1) / 2, 8, {}, ['toll', 'collector', 'wake']); run(G, 400); HOME(G); assert.equal(G.phase, 'play');
  }
});
