// The last window of the tower (sim/blinds.js): on the ride up, one head thrown up past it out of the quiet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, enter } from '../src/sim/sim.js';
import { newKeep, pack, unpack, stamp } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { trial } from './late-figure.mjs';
import { WAYS, ride } from './blinds-chance.mjs';

const L = LEVELS.cemetery, B = L.BLINDS;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const keep = o => ({ ...newKeep(), ...o });
const liftOf = G => G.lifts.find(o => o.ride), h = G => G.half?.blinds;
// Each tick he is put back to the middle of the lid and nothing can hit him, unless walk says otherwise.
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...tick(G, inp)); return seen; };
function riding({ height = 14.4, chain = false, area } = {}) {
  const G = create({ check: 5, keep: keep({ chain }), area }); G.en = []; const l = liftOf(G);
  Object.assign(G.p, { x: 325, y: l.y1, base: l.y1, vx: 0, vy: 0, ground: true, build: 0, inv: 99, f: 1, on: l }); Object.assign(G.s, { st: 'home', x: 325, y: l.y1 + 1.3 });
  for (let i = 0; l.y1 < height; i++) { assert.ok(i < 900, 'no ride'); G.en = []; tick(G); }
  return G;
}
function toss(G, k = { u: true }) { const seen = run(G, 1, k); seen.push(...run(G, 2, { ...k, throw: true })); for (let i = 0; i < 90; i++) { G.en = []; G.p.inv = 9; seen.push(...tick(G)); } return seen; }
const eggs = seen => seen.filter(e => e.type === 'egg' && e.id === 'blinds').length;
const peeps = seen => seen.filter(e => e.type === 'peep').length;

for (const chain of [false, true]) test(`one head thrown up out of the quiet: he peeps after it and is found, ${chain ? 'with' : 'without'} the chain`, () => {
  const G = riding({ chain }); run(G, 30);
  const seen = toss(G); assert.equal(peeps(seen), 1); assert.equal(eggs(seen), 1); assert.ok(seen.findIndex(e => e.type === 'peep') < seen.findIndex(e => e.type === 'egg'));
  assert.ok(G.keep.eggs.includes('blinds')); assert.equal(h(G), undefined);
  assert.equal(peeps(toss(G)) + eggs(toss(G)), 0, 'once');
});

test('no ring is in reach of the ride, so Up+J is the throw', () => {
  for (const [x, y] of L.RINGS.map(r => [r.x ?? r[0], r.y ?? r[1]])) assert.ok(Math.hypot(x - 325, y - Math.max(8.4, Math.min(22.4, y))) > 20, `${x} ${y}`);
});

test('not a flat one, not a low one', () => {
  for (const k of [{}, { d: true }]) { const G = riding(); run(G, 30); const seen = toss(G, k); assert.equal(peeps(seen) + eggs(seen), 0); }
});

test('not one among many: the head has to have been on its neck a while', () => {
  // A flat one first, and the next one as soon as the head is back, or after the quiet.
  const second = pause => {
    const G = riding({ height: 13 }); run(G, 2, { throw: true }); for (let i = 0; G.s.st !== 'home'; i++) { assert.ok(i < 200); G.en = []; tick(G); }
    for (let i = 0; i < pause; i++) { G.en = []; tick(G); }
    assert.ok(liftOf(G).y1 < B.y, `${liftOf(G).y1}`); const seen = toss(G); return peeps(seen) + eggs(seen);
  };
  assert.equal(second(0), 0); assert.equal(second(Math.ceil(B.quiet * 60)), 2);
});

test('not from below the middle of the way', () => {
  const G = riding({ height: 9 }); run(G, 30); assert.ok(liftOf(G).y1 < B.from - 2.5); const seen = run(G, 1, { u: true }); seen.push(...run(G, 2, { u: true, throw: true })); seen.push(...run(G, 45));
  assert.equal(peeps(seen) + eggs(seen), 0);
});

test('death, test mode, a reload, another area and stepping off: what was half done is gone and never saved', () => {
  const half = () => { const G = riding(); run(G, 100); run(G, 1, { u: true }); run(G, 2, { u: true, throw: true }); assert.equal(h(G).over, 1); return G; };
  let G = half(); Object.assign(G.p, { armour: 0, inv: 0, on: null, ground: false, y: G.L.deathY - 1 }); tick(G); tick(G); assert.ok(G.p.dead > 0); assert.equal(h(G), undefined);
  G = half(); setGod(G, true); assert.equal(h(G), undefined);
  G = half(); setGod(G, true); setGod(G, false); assert.equal(h(G), undefined);
  G = half(); const text = pack(stamp(G)); assert.ok(!/blinds|hush|over/.test(text), text); assert.equal(h(create({ keep: unpack(text), check: 5 })), undefined);
  G = half(); assert.equal(h(enter(stamp(G), 'quarter')), undefined);
  G = half(); Object.assign(G.p, { x: 318.5, y: 8.4, base: 8.4, on: null }); liftOf(G).away = 1; tick(G); assert.equal(h(G), undefined);
  assert.deepEqual(G.keep.eggs, []);
});

test('no NaN, and nothing of his ride changes with the window there', () => {
  for (let n = 1; n <= 6; n++) {
    const make = area => riding({ height: 8.5, chain: n % 2 === 0, area });
    const G = make(), H = make({ ...L, BLINDS: null }); let a = n * 7919;
    const rand = () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648; let k = {};
    for (let i = 0; i < 1200; i++) {
      if (i % 20 === 0) k = { l: rand() < .1, r: rand() < .1, u: rand() < .5, d: rand() < .15, jump: rand() < .1, throw: rand() < .4 };
      G.p.inv = H.p.inv = 9; tick(G, k); tick(H, k);
      assert.deepEqual([G.p.x, G.p.y, G.s.st, G.s.x, G.s.y, G.r], [H.p.x, H.p.y, H.s.st, H.s.x, H.s.y, H.r], `ride ${n} tick ${i}`);
      for (const v of Object.values(h(G) || {})) assert.ok(Number.isFinite(v));
    }
  }
});

test('late hand, foes in place', () => {
  for (const chain of [false, true]) { const r = trial('blinds', 40, 3, chain); assert.ok(r.ok, `${chain}: ${r.why}`); }
});

test('found by chance in under 1 ride in 5', () => {
  for (const chain of [false, true]) {
    let f = 0; for (const name of ['whenever he can, up', 'whenever he can, any way']) for (let n = 1; n <= 60; n++) f += ride(WAYS[name], n, chain).found;
    assert.ok(f <= 18, `${chain}: ${f} of 120`);
  }
});
