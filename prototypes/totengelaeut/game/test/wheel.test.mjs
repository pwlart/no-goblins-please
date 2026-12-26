import test from 'node:test';
import assert from 'node:assert/strict';
import { level } from '../src/sim/levels/index.js';
import { create, step, hurt, DT } from '../src/sim/sim.js';
import { newKeep, pack, unpack, stamp } from '../src/sim/keep.js';
import { CHAIN, bite } from '../src/sim/chain.js';
import { WHEEL, turned, spoke } from '../src/sim/wheel.js';
import { oneWay, hitBox } from '../src/sim/core.js';
import { setGod } from '../src/sim/spot.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
const wheel = (o = {}) => ({ id: 'w', x: 0, y: 10, r: 5, dir: 1, ...o });
// One wheel in an open room; its rings are w-0 (right at the start), w-1 (top), w-2 (left), w-3 (bottom).
const ROOM = (o = {}, more = {}) => ({ id: 'room', chain: true, deathY: -30, SOLIDS: [box(-30, 30, -12, -10)], WHEELS: [wheel(o)], CHECK: [{ x: -20, y: -10 }], ...more });

function at(area, x, y = 0, { keep = { ...newKeep(), chain: true } } = {}) {
  const G = create({ area, keep });
  G.en = []; Object.assign(G.p, { x, y, base: y, build: 0, inv: 0, ground: false, coyote: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
  return G;
}
const tick = (G, inp = {}) => step(G, { ...KEYS, ...inp });
function run(G, seconds, inp = {}, each) { const seen = []; for (let i = 0, n = Math.round(seconds / DT); i < n; i++) { tick(G, inp); seen.push(...G.ev.map(e => ({ ...e }))); each?.(i); } return seen; }
// One tick in which nothing may throw him: a rider carried into stone is flung out of it again before the tick ends, so
// "not inside" alone would not see it. (The fastest the rules move him here is about .43.)
function calm(G, inp, what) { const x = G.p.x, y = G.p.y; step(G, { ...KEYS, ...inp }); const d = Math.hypot(G.p.x - x, G.p.y - y); assert.ok(d < .5, `${what}: thrown ${d.toFixed(2)} in one tick, t ${G.t.toFixed(2)}`); }
const calmly = (G, seconds, what, each) => { const seen = []; for (let i = 0, n = Math.round(seconds / DT); i < n; i++) { calm(G, { throw: true }, what); seen.push(...G.ev.map(e => ({ ...e }))); each?.(i); } return seen; };
const ringOf = (G, id) => G.rings.find(r => r.id === id);
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a} is not ${b}`);
// Hanging at rest, len below a ring.
function hung(area, id = 'w-0', len = 2, opt) {
  const G = at(area, 0, 0, opt), r = ringOf(G, id);
  Object.assign(G.p, { x: r.x, y: r.y - len - 1.3, base: r.y - len - 1.3, hang: true, tHeld: true });
  Object.assign(G.s, { st: 'bite', ring: r, x: r.x, y: r.y, len, held: true, fresh: true, free: false, rise: 0, top: 0 });
  return G;
}
// Climbed up and standing on the skull, all within the wheel's first rest.
function stood(area, id = 'w-0', opt) {
  const G = hung(area, id, 1.2, opt);
  for (let i = 0; i < 80 && !G.p.onSkull; i++) tick(G, { throw: true, u: true });
  assert.ok(G.p.onSkull, 'stands on the skull');
  return G;
}
const inside = G => G.solids.find(s => !s.off && !oneWay(s) && hitBox(G.p, s.x0 + .02, s.x1 - .02, s.y0 + .02, s.y1 - .02));
const jawsIn = G => G.s.st === 'bite' && G.solids.find(s => !s.off && !oneWay(s) && hitBox({ x: G.s.x, y: G.s.y - G.s.r, w: G.s.r, h: 2 * G.s.r }, s.x0 + .02, s.x1 - .02, s.y0 + .02, s.y1 - .02));
const where = (G, e) => `inside ${e.kind} ${e.x0}..${e.x1}, ${e.y0}..${e.y1} at ${G.p.x.toFixed(3)},${G.p.y.toFixed(3)}, t ${G.t.toFixed(2)}`;
// Every turning ring stands where the clock says.
const onTime = (G, what) => { for (const r of G.rings) if (r.wheel) { const a = spoke(r.wheel, r.k, G.t); near(r.x, a.x, 1e-9, `${what}: ${r.id} x`); near(r.y, a.y, 1e-9, `${what}: ${r.id} y`); } };
// He goes along: from the first tick on he keeps his place beside the ring within .05.
function carried(G, seconds, inp, what) {
  const r = G.s.ring, dx = G.p.x - r.x, dy = G.p.y - r.y; let worst = 0, far = 0;
  const from = { x: r.x, y: r.y };
  run(G, seconds, inp, i => {
    assert.ok(G.s.st === 'bite' && G.s.ring === r, `${what}: let go at tick ${i}`);
    assert.ok(G.s.x === r.x && G.s.y === r.y, `${what}: skull off its ring at tick ${i}`);
    worst = Math.max(worst, Math.hypot(G.p.x - r.x - dx, G.p.y - r.y - dy)); far = Math.max(far, Math.hypot(r.x - from.x, r.y - from.y));
  });
  assert.ok(far > 4, `${what}: the ring has hardly moved (${far})`);
  assert.ok(worst <= .05, `${what}: ${worst.toFixed(3)} beside the ring's way`);
}

test('ring 0 of a clockwise wheel stands a quarter further after 4.5 s and rests 1.5 s there', () => {
  const G = at(ROOM(), -20, -10), r = ringOf(G, 'w-0');
  assert.deepEqual([G.rings.length, r.reach, r.k], [WHEEL.n, .9, 0]);
  near(r.x, 5, 1e-9, 'x'); near(r.y, 10, 1e-9, 'y');
  run(G, 1.5, {}, () => { near(r.x, 5, 1e-6, 'resting x'); near(r.y, 10, 1e-6, 'resting y'); });
  let y = r.y; run(G, 3, {}, () => { assert.ok(r.y <= y + 1e-9 && r.x >= -1e-9, `goes down on the right: ${r.x},${r.y}`); near(Math.hypot(r.x, r.y - 10), 5, 1e-9, 'on the circle'); y = r.y; });
  near(G.t, 4.5, 1e-6, 'clock'); near(r.x, 0, 1e-6, 'bottom x'); near(r.y, 5, 1e-6, 'bottom y');
  run(G, 1.5, {}, () => { near(r.x, 0, 1e-6, 'rests at the bottom x'); near(r.y, 5, 1e-6, 'rests at the bottom y'); });
  run(G, .5); assert.ok(r.x < -.1, `on again: ${r.x}`);
  // The other way it goes up; a phase and own times shift the clock alone.
  const H = at(ROOM({ dir: -1 }), -20, -10); run(H, 4.5); near(ringOf(H, 'w-0').y, 15, 1e-6, 'counterclockwise');
  near(turned(wheel({ phase: 1.5 }), 3).q, 1, 1e-9, 'phase'); near(turned(wheel({ rest: 1, move: 2 }), 3).q, 1, 1e-9, 'own times');
  near(turned(wheel(), 2.25).q, .15625, 1e-9, 'a smooth start'); near(turned(wheel(), 3).q, .5, 1e-9, 'half way');
  near(turned(wheel(), .5).left, 1, 1e-9, 'left standing'); assert.equal(turned(wheel(), 2).left, 0);
});

test('every run has rings of its own and the level never changes', () => {
  const L = level(ROOM({}, { RINGS: [{ id: 'fixed', x: 12, y: 3 }] })), freeze = o => { Object.values(o).forEach(v => v && typeof v === 'object' && freeze(v)); return Object.freeze(o); };
  freeze(L.RINGS); freeze(L.WHEELS);
  const was = JSON.stringify([L.RINGS, L.WHEELS]), A = create({ area: L }), B = create({ area: L });
  assert.notEqual(A.rings, B.rings); assert.equal(A.rings.length, 1 + WHEEL.n);
  for (const r of A.rings) if (r.wheel) assert.ok(!B.rings.includes(r), `${r.id} is shared`);
  // The level's own rings stand still and are handed on as they are: the picture knows a bitten one by the object.
  assert.equal(A.rings[0], L.RINGS[0]);
  run(A, 10); assert.equal(L.RINGS.length, 1); assert.equal(JSON.stringify([L.RINGS, L.WHEELS]), was);
  onTime(A, 'the one that ran'); assert.notEqual(ringOf(A, 'w-0').x, ringOf(B, 'w-0').x);
});

test('the state of a level without wheels is as before, and the rings never show in a state', () => {
  const bare = { id: 'bare', chain: true, deathY: -30, SOLIDS: [box(-30, 30, -2, 0)], RINGS: [{ id: 'a', x: 0, y: 5 }], CHECK: [{ x: -10, y: 0 }] };
  const A = create({ area: bare }), B = create({ area: { ...bare, WHEELS: [], TEETH: [] } }), C = create({ area: { ...bare, WHEELS: [wheel({ x: 200 })], TEETH: [box(100, 101, 0, 1)] } });
  assert.ok(!('rings' in A) && !('rings' in B)); assert.equal(C.rings.length, 1 + WHEEL.n); assert.ok(!Object.keys(C).includes('rings'));
  const script = i => ({ r: i % 200 < 130, l: i % 200 > 170, u: i % 90 < 70, jump: i % 110 < 25, throw: i % 90 < 80 }); let bites = 0;
  for (let i = 0; i < 900; i++) { for (const G of [A, B, C]) tick(G, script(i)); bites += A.ev.some(e => e.type === 'bite'); assert.equal(JSON.stringify(B), JSON.stringify(A), `tick ${i}`); assert.equal(JSON.stringify(C), JSON.stringify(A), `tick ${i}, with a wheel out of the way`); }
  assert.ok(bites > 0, 'the script never bit');
});

test('whoever hangs on a wheel goes along with its ring', () => {
  for (const [dir, id] of [[1, 'w-0'], [-1, 'w-0'], [1, 'w-2']]) for (const len of [1, 2.5]) {
    const G = hung(ROOM({ dir }), id, len);
    carried(G, 18, { throw: true }, `dir ${dir}, ${id}, len ${len}`);
    assert.ok(G.p.hang); near(G.s.len, len, .02, 'the chain keeps its length');
  }
});

test('whoever stands on the skull goes along with it and stays on his feet', () => {
  for (const [dir, id] of [[1, 'w-0'], [-1, 'w-0'], [1, 'w-1'], [-1, 'w-3']]) {
    const G = stood(ROOM({ dir }), id);
    carried(G, 18, { throw: true }, `dir ${dir}, ${id}`);
    assert.ok(G.p.onSkull && G.p.ground && !G.p.hang, `dir ${dir}, ${id}: off his feet`); near(G.p.base, G.p.y, .05, 'base');
  }
});

test('masonry in his way holds him back and he is never inside it', () => {
  // The pillar stands in his way, not in the ring's: the ring goes by above it.
  const G = hung(ROOM({}, { SOLIDS: [box(-30, 30, -12, -10), box(1.5, 3, -10, 4.5)] }), 'w-0', 2.5), r = G.s.ring; let held = 0;
  calmly(G, 18, 'past the pillar', () => {
    const e = inside(G); assert.ok(!e, e && where(G, e));
    assert.ok(!G.p.dead && G.s.st === 'bite' && G.s.ring === r, 'the skull stays on'); assert.ok(G.s.len <= CHAIN.max);
    held += Math.hypot(G.p.x - r.x, G.p.y + 3.8 - r.y) > .2;
  });
  assert.ok(held > 10, `never held back (${held})`);
  // Standing, under a lintel the ring passes below and his head does not: the skull stays on, he is held back.
  const H = stood(ROOM({}, { SOLIDS: [box(-30, 30, -12, -10), box(-1, 1, 15.6, 16.2)] }), 'w-2'), q = H.s.ring, dx = H.p.x - q.x, dy = H.p.y - q.y; let under = 0;
  calmly(H, 9, 'under the lintel', () => {
    const e = inside(H); assert.ok(!e, e && where(H, e));
    assert.ok(!H.p.dead && H.s.st === 'bite' && H.s.ring === q, 'the skull stays on');
    under += Math.hypot(H.p.x - q.x - dx, H.p.y - q.y - dy) > .2;
  });
  assert.ok(under > 100, `never held back under the lintel (${under})`);
  // The pillar in the ring's own way takes the skull off before it is in the stone; he drops and is not crushed.
  const K = hung(ROOM({}, { SOLIDS: [box(-30, 30, -12, -10), box(2, 3, -10, 7)] })); let off = 0;
  const seen = calmly(K, 9, 'into the pillar', () => { const e = inside(K) || jawsIn(K); assert.ok(!e, e && where(K, e)); if (!off && K.s.st !== 'bite') off = K.t; });
  assert.ok(off > 1.5 && off < 4.5, `the skull comes off at ${off}`);
  assert.ok(seen.some(e => e.type === 'recall') && !seen.some(e => e.type === 'die')); assert.equal(K.s.ring, null);
});

test('teeth take one blow and no second within the protected time', () => {
  const L = { id: 'jaws', chain: true, SOLIDS: [box(-30, 30, -2, 0)], TEETH: [box(-3, 3, 0, 2), box(8, 10, 0, 2)], CHECK: [{ x: -10, y: 0 }] };
  for (const [x, way] of [[1, 1], [-1, -1]]) {
    const G = at(L, x); tick(G);
    assert.deepEqual(G.ev.filter(e => e.type === 'armour').map(e => e.dir), [way], 'thrown away sideways');
    assert.ok(G.p.armour === 0 && G.p.vx * way > 0 && G.p.vy > 0);
    // Held in the teeth all the while: nothing more until the protection is over, then he dies of them.
    const stay = () => { G.p.x = x; G.p.y = 0; };
    const seen = run(G, 1.7, {}, stay); assert.ok(!G.p.dead && !seen.some(e => e.type === 'armour' || e.type === 'die'));
    const more = run(G, .2, {}, stay); assert.equal(more.filter(e => e.type === 'die' && e.why === 'hit').length, 1);
    assert.equal(G.deaths, 1);
  }
  // Teeth only touched from outside do nothing.
  const G = at(L, 3.31); tick(G); assert.equal(G.p.armour, 1);
  const H = at(L, 9); tick(H); assert.equal(H.p.armour, 0, 'the second box bites too');
});

test('carried into teeth he takes the blow and the skull comes off the wheel', () => {
  // The teeth stand under the ring's way on the right, where the rider comes down.
  const G = hung(ROOM({}, { TEETH: [box(1, 4, 2, 4)] }), 'w-0', 2), r = G.s.ring;
  const seen = run(G, 6, { throw: true }), blows = seen.filter(e => e.type === 'armour');
  assert.equal(blows.length, 1); assert.ok(!seen.some(e => e.type === 'die'));
  assert.ok(G.s.st !== 'bite' && G.s.ring === null && !G.p.hang && !G.p.onSkull); onTime(G, 'the wheel goes on'); assert.equal(ringOf(G, 'w-0'), r);
});

test('a death on the wheel frees the skull, and he comes back while it turns', () => {
  for (const up of [false, true]) {
    const L = ROOM({}, { TEETH: [box(1, 4, up ? 7 : 2, up ? 9 : 4)] }), G = up ? stood(L) : hung(L);
    G.p.armour = 0;
    let died = null; for (let i = 0; i < 600 && !died; i++) { tick(G, { throw: true }); died = G.ev.find(e => e.type === 'die'); }
    assert.equal(died?.why, 'hit', `standing ${up}`); assert.ok(G.t > 1.5 && G.t < 4.5, `in a turn: ${G.t}`);
    assert.deepEqual([G.s.st, G.s.ring, G.p.hang, G.p.onSkull], ['home', null, false, false]);
    const back = run(G, 2.5, { throw: true }, i => { if (G.p.dead) onTime(G, `dead, tick ${i}`); });
    assert.ok(back.some(e => e.type === 'respawn') && !G.p.dead);
    near(G.p.x, -20, .1, 'at the checkpoint'); assert.equal(G.s.st, 'home'); run(G, .1); onTime(G, 'after the respawn');
  }
  // Falling off the world while he hangs far down does the same.
  const G = hung({ ...ROOM(), deathY: 3 }); const seen = run(G, 6, { throw: true });
  assert.equal(seen.find(e => e.type === 'die')?.why, 'fall'); assert.equal(G.s.ring ?? null, null);
});

test('the test mode goes on and off while he hangs or stands on a wheel', () => {
  for (const up of [false, true]) {
    const keep = { ...newKeep(), chain: true }, L = ROOM({}, { TEETH: [box(1, 4, up ? 7 : 2, up ? 9 : 4)] }), G = up ? stood(L, 'w-0', { keep }) : hung(L, 'w-0', 2, { keep }), r = G.s.ring;
    const dx = G.p.x - r.x, dy = G.p.y - r.y; let worst = 0; const along = () => { worst = Math.max(worst, Math.hypot(G.p.x - r.x - dx, G.p.y - r.y - dy)); };
    setGod(G, true); assert.notEqual(G.keep, keep); assert.equal(G.s.ring, r);
    // Through the teeth and round: no blow, and he goes along.
    const seen = run(G, 9, { throw: true }, along); assert.ok(!seen.some(e => ['armour', 'die', 'rescue'].includes(e.type)));
    setGod(G, false); assert.equal(G.keep, keep); assert.ok(!G.god && !('god' in G) && G.s.ring === r && G.s.st === 'bite');
    run(G, 4.5, { throw: true }, along); assert.ok(worst <= .05, `standing ${up}: ${worst}`); assert.equal(G.p.armour, 1); assert.equal(up, G.p.onSkull);
    setGod(G, true); run(G, .5, { throw: true }, along); setGod(G, false); assert.ok(worst <= .05);
  }
  // A fall in the test mode puts him back on safe ground, and the wheel lets go of him.
  const G = hung({ ...ROOM(), deathY: 3, SOLIDS: [box(-30, -15, -12, -10)] }); setGod(G, true, { x: -20, y: -10 });
  const seen = run(G, 6, { throw: true }); assert.ok(seen.some(e => e.type === 'rescue') && !seen.some(e => e.type === 'die'));
  assert.deepEqual([G.s.ring ?? null, G.p.hang, G.deaths], [null, false, 0]); setGod(G, false); run(G, 1); onTime(G, 'after the mode');
});

test('a copy or a save of the state leaves the rings behind, and a loaded game has them by its clock', () => {
  const G = hung(ROOM()); run(G, 3, { throw: true });
  for (const c of [structuredClone(G), JSON.parse(JSON.stringify(G))]) {
    assert.ok(!('rings' in c) && !('L' in c)); assert.equal(c.s.ring.id, 'w-0'); near(c.s.ring.x, G.s.x, 1e-9, 'the bitten ring as it stands');
  }
  assert.equal(Object.getOwnPropertyDescriptor(G, 'rings').enumerable, false);
  // The works as they are: saved in the middle of a turn, loaded again.
  const A = create({ area: 'works', check: 4 }); run(A, 2.7);
  const text = pack(stamp(A)); assert.ok(!text.includes('ring'));
  const keep = unpack(text), B = create({ area: keep.area, check: keep.check, keep });
  assert.equal(B.t, A.t); assert.equal(B.rings.length, 2 * WHEEL.n); assert.equal(B.s.st, 'home'); onTime(B, 'loaded');
  assert.deepEqual(B.rings.map(r => [r.id, r.x, r.y]), A.rings.map(r => [r.id, r.x, r.y]));
});

test('a wheel ring names its own bite, and the pegs widen it', () => {
  const tries = (dist, { reach, pegs } = {}) => {
    const G = at(ROOM(reach ? { reach } : {}), 5, 5, { keep: { ...newKeep(), chain: true, perks: pegs ? ['peg'] : [] } }), r = ringOf(G, 'w-0');
    Object.assign(G.s, { st: 'fly', held: true, x: r.x + dist, y: r.y });
    return bite(G, { throw: true }) && G.s.ring === r;
  };
  assert.ok(tries(.85)); assert.ok(!tries(.95)); assert.ok(tries(.95, { pegs: true })); assert.ok(tries(1.15, { pegs: true })); assert.ok(!tries(1.25, { pegs: true }));
  assert.ok(tries(1.35, { reach: 1.4 })); assert.ok(!tries(.7, { reach: .6 })); assert.ok(tries(.85, { reach: .6, pegs: true }));
});

// Puts him on a ring in the middle of a run, only where neither he nor the skull would be in anything.
function hang(G, r, len) {
  const was = { x: G.p.x, y: G.p.y }; Object.assign(G.p, { x: r.x, y: r.y - len - 1.3 });
  const tight = G.p.y < 0 || inside(G) || G.solids.some(s => !s.off && !oneWay(s) && hitBox({ x: r.x, y: r.y - .28, w: .28, h: .56 }, s.x0, s.x1, s.y0, s.y1));
  if (tight) return Object.assign(G.p, was);
  Object.assign(G.p, { vx: 0, vy: 0, ground: false, on: null, coyote: 0, buf: 0, hang: true, onSkull: false, fling: false, base: G.p.y });
  Object.assign(G.s, { st: 'bite', ring: r, x: r.x, y: r.y, vx: 0, vy: 0, len, held: true, fresh: true, free: false, rise: 0, top: 0 });
}

// Random hands, hesitant ones too, around a wheel with a pillar, a shelf and a ledge in its riders' way, and a floor its lowest
// ring nearly touches. WHEEL_LONG=1 plays 2000 s each way instead of 100.
test('random play on a wheel among masonry never gets him inside it', () => {
  const RUNS = process.env.WHEEL_LONG ? 80 : 4, K = o => ({ ...KEYS, ...o }), sum = { bites: 0, hanging: 0, standing: 0, held: 0 };
  const SOLIDS = [box(-3, 0, -5, 27), box(26, 29, -5, 27), box(-3, 29, 24, 27), box(0, 26, -5, 0), box(19.5, 21, 8, 14), box(3, 5, 12, 13), box(6, 9, 7.7, 8, 'ledge')];
  for (const dir of [1, -1]) for (let n = 1; n <= RUNS; n++) {
    let a = n * 1009 + dir; const rand = () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const starts = [8, 13, 17], start = starts[n % 3], area = { id: 'x', chain: true, deathY: -30, SOLIDS, WHEELS: [wheel({ x: 13, y: 9.5, r: 7.5, dir, rest: 1, move: 2 })], RINGS: [{ id: 'a', x: 5, y: 5, reach: .9 }], CHECK: [{ x: start, y: 0 }] };
    const G = at(area, start); let k = K(), left = 0, plan = [];
    for (let i = 0; i < 25 * 60; i++) {
      if (left-- <= 0) {
        if (!plan.length && rand() < .4) { const d = rand() < .5 ? { l: true } : { r: true }, up = K({ u: true, throw: true }), h = K({ throw: true }); plan = [[K(d), 4], [up, 55], [h, 3], [up, 60], [rand() < .5 ? h : K({ ...d, throw: true }), rand() * 150], [K({ d: true, jump: true, throw: true }), 2]]; }
        if (plan.length) [k, left] = plan.shift(); else { left = 3 + rand() * 25; k = K({ [['l', 'r', 'x'][Math.floor(rand() * 3)]]: true, u: rand() < .3, d: rand() < .25, jump: rand() < .4, throw: rand() < .75 }); }
      }
      // Luck alone rides too rarely: every six seconds, if he is on no wheel, he is hung under one of its rings, where there is room.
      if (i % 360 === 0 && !G.s.ring?.wheel) hang(G, G.rings.filter(r => r.wheel)[Math.floor(rand() * 4)], 1 + rand() * 2.5);
      const r = G.s.st === 'bite' && G.s.ring, rel = r && r.wheel && (G.p.hang || G.p.onSkull) && { x: G.p.x - r.x, y: G.p.y - r.y };
      const at_ = () => `dir ${dir}, run ${n}, tick ${i}`;
      calm(G, k, `dir ${dir}, run ${n}, tick ${i}`); G.p.armour = 1; G.p.inv = 9;
      for (const e of G.ev) { if (e.type === 'bite' && e.id[0] === 'w') sum.bites++; assert.ok(e.type !== 'die', `${at_()}: died of ${e.why} at ${e.x.toFixed(2)},${e.y.toFixed(2)}`); }
      const e = inside(G); assert.ok(!e, e && `${at_()}: ${where(G, e)}`);
      assert.ok(G.p.x > 0 && G.p.x < 26 && G.p.y > -.1 && G.p.y < 24, `${at_()}: out at ${G.p.x},${G.p.y}`);
      onTime(G, at_());
      if (rel && G.s.st === 'bite' && G.s.ring === r) { if (G.p.onSkull) sum.standing++; else if (G.p.hang) sum.hanging++; if (Math.hypot(G.p.x - r.x - rel.x, G.p.y - r.y - rel.y) > .05) sum.held++; }
    }
  }
  if (process.env.WHEEL_LONG) console.log(`${2 * RUNS * 25} s of random play:`, JSON.stringify(sum));
  assert.ok(sum.bites > 3 && sum.hanging > 500 && sum.standing > 300 && sum.held > 100, JSON.stringify(sum));
});
