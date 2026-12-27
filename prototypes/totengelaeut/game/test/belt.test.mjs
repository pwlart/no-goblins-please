// Belts (belt.js) against small levels written here: they carry through move(), so masonry always wins, and nothing of them
// is kept on leaving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { hitBox, oneWay, DT, RUN } from '../src/sim/core.js';
import { CHAIN } from '../src/sim/chain.js';
import { hand } from './flood-hand.mjs';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'house', o) => ({ x0, x1, y0, y1, kind, ...o });
const floor = (x0, x1, o) => box(x0, x1, -5, 0, 'house', o), belt = (x0, x1, v, o) => box(x0, x1, -.8, 0, 'belt', { belt: v, ...o });
const walls = (w, h = 9) => [box(-3, 0, -5, h), box(w, w + 3, -5, h)];
// A game on these solids, the hero standing at x, y with his head on.
function game(SOLIDS, x = 2, { y = 0, keep, ...data } = {}) {
  const G = create({ area: { id: 'x', deathY: -30, CHECK: [{ x, y }], SOLIDS, ...data }, keep: { ...newKeep(), ...keep } });
  place(G, x, y); return G;
}
function place(G, x, y = 0) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, ground: true, dead: 0, on: G.solids.find(s => !s.off && x > s.x0 && x < s.x1 && s.y1 === y) ?? null });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
}
const run = (G, n, inp = {}, each, as = k => k) => { for (let i = 0; i < n; i++) { step(G, as({ ...KEYS, ...inp })); each?.(G, i); } };
const inside = (G, b = G.p) => G.solids.find(s => !s.off && !oneWay(s) && hitBox(b, s.x0 + .03, s.x1 - .03, s.y0 + .03, s.y1 - .06));
const clear = G => { const s = inside(G); assert.ok(!s, `inside ${s?.kind} ${s?.x0} at ${G.p.x.toFixed(2)},${G.p.y.toFixed(2)}`); };
const near = (a, b, e = 1e-6, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not ${b}`);

test('one second on a belt of 3 moves him 3.0, and leaving it he keeps nothing', () => {
  const G = game([belt(0, 20, 3)]);
  run(G, 60); near(G.p.x, 5); near(G.p.vx, 0); assert.ok(G.p.ground);
});

test('against a wall he stops at it, never inside, for ten seconds', () => {
  for (const v of [3, -3]) {
    const G = game([belt(0, 10, v), ...walls(10)], 5);
    run(G, 600, {}, clear);
    near(G.p.x, v > 0 ? 10 - G.p.w - .001 : G.p.w + .001, 1e-9, `v ${v}:`); assert.ok(G.p.ground && !G.p.dead);
  }
});

test('two belts against each other hold him at the seam', () => {
  for (const order of [1, -1]) {
    const G = game([belt(0, 8, 3), belt(8, 16, -3)][order > 0 ? 'slice' : 'reverse'](), 2);
    let lo = 99, hi = -99;
    run(G, 600, {}, (g, i) => { if (i > 180) { lo = Math.min(lo, g.p.x); hi = Math.max(hi, g.p.x); } assert.ok(g.p.ground); });
    // Within his half width of the seam, shaking by a tick of belt at most.
    assert.ok(lo > 8 - G.p.w - .06 && hi < 8 + G.p.w + .06 && hi - lo < .06, `held ${lo}..${hi}`);
  }
});

test('under a ceiling 1.6 above the belt he slides through', () => {
  const G = game([belt(0, 20, 3), box(5, 9, 1.6, 4)], 2);
  run(G, 240, {}, clear); near(G.p.x, 14); assert.ok(G.p.ground);
});

test('running against -3 gives 3.2, with the hobnails 4.7; standing they do not help', () => {
  const pace = (v, inp, perks = []) => { const G = game([belt(0, 60, v)], 20, { keep: { perks } }); run(G, 30, inp); const x = G.p.x; run(G, 60, inp); return G.p.x - x; };
  near(pace(-3, { r: true }), 3.2); near(pace(-3, { r: true }, ['nails']), 4.7);
  near(pace(3, { l: true }), -3.2); near(pace(3, { l: true }, ['nails']), -4.7);
  near(pace(-3, {}, ['nails']), -3); near(pace(-3, { l: true }, ['nails']), -RUN - 3); near(pace(-3, { r: true, l: true }, ['nails']), -3);
});

test('a jump from a belt is as long as one from firm floor', () => {
  // Carried from take-off to landing, on the firm floor behind the belt.
  const flight = (v, dir) => {
    const G = game([v ? belt(0, 8, v) : floor(0, 8), floor(-20, 0), floor(8, 30)], 4), inp = { r: dir > 0, l: dir < 0 };
    run(G, 20, inp); place(G, 4); G.p.vx = dir * RUN; G.p.jHeld = false;
    step(G, { ...KEYS, ...inp, jump: true }); assert.ok(!G.p.ground);
    const from = G.p.x; let n = 0; while (!G.p.ground && n++ < 120) step(G, { ...KEYS, ...inp, jump: true });
    return [G.p.x - from, n];
  };
  for (const dir of [1, 0, -1]) for (const v of [3, -3]) { const [dx, n] = flight(v, dir), [want, ticks] = flight(0, dir); near(dx, want, 1e-9, `v ${v} dir ${dir}:`); assert.equal(n, ticks); }
});

test('the dead, the frozen and the one still building himself up lie still', () => {
  for (const o of [{ dead: 2 }, { freeze: 1 }, { build: .8 }]) {
    const G = game([belt(0, 20, 3)]); Object.assign(G.p, o);
    run(G, 45); near(G.p.x, 2, 1e-9, JSON.stringify(o));
  }
});

// A head kicked along the belt: it lies on it a while before it flies home.
function kicked(v, crate) {
  const G = game([belt(0, 20, v), ...(crate ? [box(crate, crate + 1.5, 0, 1.4, 'crate')] : [])]);
  Object.assign(G.s, { st: 'fly', x: 4, y: G.s.r, vx: 3, vy: 0, idle: 0 });
  let far = 4, n = 0;
  while (G.s.st === 'fly' && n++ < 240) { step(G, KEYS); if (G.s.st === 'fly') far = Math.max(far, G.s.x); assert.ok(!inside(G, { x: G.s.x, y: G.s.y - G.s.r, w: G.s.r, h: 2 * G.s.r }), 'the skull in masonry'); }
  return { far, t: n * DT, r: G.s.r };
}
test('a grounded skull travels along until a crate', () => {
  const firm = kicked(0), free = kicked(3), stopped = kicked(3, 6.5);
  assert.ok(free.far > firm.far + 2, `${free.far} against ${firm.far}`);
  near(stopped.far, 6.5 - stopped.r, .02);
});

test('a belt that changes its sign under him takes him back, and the level stays as written', () => {
  const data = [belt(0, 20, 3, { id: 'line' })], G = game(data, 5), line = G.solids.find(s => s.id === 'line');
  run(G, 60); near(G.p.x, 8);
  line.belt = -3; run(G, 60); near(G.p.x, 5);
  line.belt = 0; run(G, 60); near(G.p.x, 5);
  assert.equal(data[0].belt, 3);
});

test('beside a crumbling floor it sets him down there and carries him no further', () => {
  const G = game([belt(0, 6, 3), floor(9, 14)], 4, { CRUMBLES: [{ x0: 6, x1: 9, y0: -.4, y1: 0, kind: 'crumble' }] });
  let n = 0; while (G.p.on?.kind !== 'crumble' && n++ < 90) step(G, KEYS);
  const x = G.p.x; near(x, 6 + G.p.w, .06); run(G, 20, {}, clear); near(G.p.x, x); assert.equal(G.crumbles[0].st, 'shake');
});

test('beside a lifted floor he is never inside and never crushed, standing or walking', () => {
  for (const v of [3, -3]) {
    // The belt pushes him into the shaft from the left (3) or from the right (-3).
    const sides = v > 0 ? [belt(0, 8, v), floor(11, 16)] : [floor(0, 8), belt(11, 16, v)], start = v > 0 ? 4 : 14;
    const G = game([...sides, floor(-3, 0), floor(16, 19), box(8, 11, -9, -5), box(-3, 19, -20, -19)], start, { LIFTS: [{ id: 'l', x0: 8, x1: 11, low: 0, high: 3, phase: 0 }] });
    let t = 0, ups = 0, was = 0;
    run(G, 60 * 40, {}, g => {
      clear(g); assert.ok(!g.p.dead, 'crushed');
      // A hesitant player: stands, steps back, walks on.
      if (++t % 90 === 0) { const d = (t / 90) % 3; g.p.vx = d === 1 ? -RUN : d === 2 ? RUN : 0; }
      if (g.p.on?.kind === 'lift' && g.p.y > 1 && was <= 1) ups++; was = g.p.y;
      if (g.p.y < -4 || (v > 0 ? g.p.x > 12 : g.p.x < 7)) place(g, start); // across: once more
    });
    assert.ok(ups > 0, 'never rode up');
  }
});

test('hanging on the chain with his feet on a belt he stays within its length and out of the floor', () => {
  for (const v of [3, -3, 6]) {
    const G = game([floor(-30, 0), belt(0, 40, v), floor(40, 50)], 8, { keep: { chain: true }, RINGS: [{ id: 'a', x: 10, y: 3.2, reach: .9 }] });
    G.p.f = 1;
    const as = hand(G);
    let n = 0; while (G.s.st !== 'bite' && n++ < 90) step(G, as({ ...KEYS, u: true, throw: true }));
    assert.equal(G.s.st, 'bite', 'no bite');
    let lo = 99, hi = -99;
    run(G, 600, { throw: true }, (g, i) => { clear(g); assert.equal(g.s.st, 'bite'); assert.ok(g.p.y > -.02); if (i <= 120) return;
      lo = Math.min(lo, g.p.x); hi = Math.max(hi, g.p.x);
      // His feet are on the belt and it has dragged him to the downstream end of the chain.
      assert.ok(g.p.ground && g.p.on?.belt === v && Math.sign(v) * (g.p.x - 10) > 1, `v ${v} tick ${i}: not carried, at ${g.p.x}`);
    }, as);
    assert.ok(Math.hypot(G.p.x - 10, G.p.y + 1.3 - 3.2) <= CHAIN.max + .5);
    assert.ok(lo > 10 - CHAIN.max && hi < 10 + CHAIN.max && hi - lo < 1, `v ${v}: ${lo}..${hi}`);
    // Letting go, the belt has him again.
    run(G, 60, {}, null, as); const x = G.p.x; run(G, 60, {}, null, as); near(G.p.x, x + v, .01, `v ${v} after letting go:`);
  }
});

// The chicken and Nib are carried by the same slide(): the chase set up by hand, far from its places.
test('a chicken and Nib ride a belt', () => {
  const after = v => {
    const G = game([belt(-10, 60, v)], 0, { CHASE: { hen: { x: -50, y: 0 }, enter: [0, 0, 0, 0], pipe: { x: 999, y: 1 }, end: 999, spots: [] }, keep: { eggs: ['hen'] } });
    G.chase = { r: 1, st: 'run', t: 0, hens: [], hen: { x: 2, y: 0, vx: 0, vy: 0, w: .2, h: .3, t: 0, held: 0 }, nib: { x: 30, y: 0, vx: 0, vy: 0, w: .3, h: 1.2, d: 1, n: 0, t: 0, inv: 0, ground: true, on: null } };
    G.s.st = 'stolen'; G.p.freeze = 9; // he stands, so Nib waits out of reach and the chicken lies where it fell
    run(G, 60);
    return [G.chase.hen.x - 2, G.chase.nib.x - 30];
  };
  const [hen0, nib0] = after(0), [hen3, nib3] = after(3);
  near(hen0, 0); near(nib0, 0);
  assert.ok(hen3 > 2.8 && hen3 <= 3.01, `chicken ${hen3}`); assert.ok(nib3 > .5 && nib3 <= 3.01, `Nib ${nib3}`);
});

// Belts against both walls, against each other, under a low ceiling (he fits by .1) and up to a step: random, hesitant hands.
// The long proof (60 runs of 25 s, the plan's moving.mjs) was run once; this is its first 12.
test('300 s of random play on belts: never inside masonry, never out, never crushed', () => {
  let mul = 1; const rand = () => { mul = Math.imul(mul ^ mul >>> 15, 1 | mul) + 0x6D2B79F5 | 0; return ((mul ^ mul >>> 14) >>> 0) / 4294967296; };
  const K = o => ({ ...KEYS, ...o }), keys = () => K({ [['l', 'r', 'x'][Math.floor(rand() * 3)]]: true, u: rand() < .3, d: rand() < .25, jump: rand() < .4, throw: rand() < .75 });
  const SOLIDS = [...walls(24, 10), box(-3, 27, 7, 10), box(0, 8, -1, 0, 'house', { belt: -3 }), box(8, 16, -1, 0, 'house', { belt: 4 }), box(16, 24, -1, 0, 'house', { belt: 3 }), box(18, 20, 1.6, 2.2), box(13, 14, 0, 1)];
  const RINGS = [{ id: 'a', x: 6, y: 5, reach: .9 }, { id: 'b', x: 12, y: 5, reach: .9 }], starts = [2, 10, 22];
  let bites = 0;
  for (let s = 1; s <= 12; s++) {
    mul = s * 7919 + 1;
    const G = game(SOLIDS, starts[0], { RINGS, keep: { chain: true } }); place(G, starts[s % 3]);
    let k = K(), left = 0, plan = [];
    for (let n = 0; n < 25 * 60; n++) {
      if (left-- <= 0) {
        if (!plan.length && rand() < .4) { const d = rand() < .5 ? { l: true } : { r: true }, up = K({ u: true, throw: true }), h = K({ throw: true }); plan = [[K(d), 4], [up, 55], [h, 3], [up, 60], [rand() < .5 ? h : K({ ...d, throw: true }), rand() * 150]]; }
        if (plan.length) [k, left] = plan.shift(); else { left = 3 + rand() * 25; k = keys(); }
      }
      step(G, k); G.p.armour = 1; G.p.inv = 9;
      for (const e of G.ev) { assert.notEqual(e.type, 'die', `run ${s} tick ${n}: ${e.why}`); if (e.type === 'bite') bites++; }
      clear(G);
      assert.ok(G.p.x > 0 && G.p.x < 24 && (G.s.st !== 'fly' || G.s.x > -.2 && G.s.x < 24.2), `run ${s} tick ${n}: out at ${G.p.x}, head ${G.s.x}`);
    }
  }
  assert.ok(bites > 0);
});
