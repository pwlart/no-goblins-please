import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, liftHeight, DT } from '../src/sim/sim.js';
import { flood, traps } from './flood.mjs';
import { isBell } from './flood-cemetery.mjs';

const { MARKS, CHECK, LIFTS, LIFT, CRUMBLE } = LEVELS.cemetery;

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
// Steps n ticks without enemies (the ride brings its own) and returns the events.
function run(G, n, inp = {}, seen = [], each) {
  for (let i = 0; i < n; i++) { step(G, { ...KEYS, ...inp }); seen.push(...G.ev); G.en.length = 0; each?.(i); }
  return seen;
}
function stand(x, y, check = 0) {
  const G = create({ check });
  G.en = [];
  Object.assign(G.p, { x, y, base: y, build: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
  return G;
}
const mid = l => (l.x0 + l.x1) / 2;
function onRide() {
  const G = stand(mid(LIFTS[2]), LIFTS[2].low, 5);
  run(G, 2);
  return G;
}

test('the circling coffins carry the hero without sinking in, hopping or drifting', () => {
  for (const i of [0, 1]) {
    const x = mid(LIFTS[i]), G = stand(x, LIFTS[i].low);
    const l = G.lifts[i]; G.p.y = G.p.base = l.y1;
    let lo = l.y1, hi = l.y1;
    run(G, 900, {}, [], n => {
      assert.ok(G.p.on === l && G.p.ground, `lift ${i} tick ${n}: off the lid`);
      assert.ok(Math.abs(G.p.y - l.y1) < 1e-9 && G.p.x === x, `lift ${i} tick ${n}: ${G.p.x},${G.p.y} vs ${l.y1}`);
      lo = Math.min(lo, l.y1); hi = Math.max(hi, l.y1);
    });
    assert.deepEqual([lo, hi], [LIFTS[i].low, LIFTS[i].high]);
    assert.equal(G.deaths, 0);
  }
});

// Half over the edge he jumps while the coffin comes down on him: the lid must not knock him down into the floor he stood on,
// or that floor throws him to its far side.
test('jumping from the edge under a sinking coffin never throws the hero through the floor', () => {
  for (const [i, y, from] of [[0, -6, LIFTS[0].x0 - .28], [1, -1.5, LIFTS[1].x0 - .28]]) {
    let bumped = 0;
    for (const keys of [{ jump: true, r: true }, { jump: true }]) for (let k = 0; k <= 6; k++) for (let n = 0; n < 2 * (LIFT.rest + LIFT.move) * 120; n++) {
      const x = from + k * .08, t = n / 120, G = stand(x, y, 3), l = G.lifts[i];
      G.t = t; l.y1 = liftHeight(l, t + DT, LIFT); l.y0 = l.y1 - .5;
      if (l.y0 < y + G.p.h || l.y0 > y + G.p.h + 2.5) continue; // over his head already, or out of his reach
      for (let m = 0; m < 60; m++) {
        const a = G.p.x, b = G.p.y; run(G, 1, keys);
        assert.ok(Math.abs(G.p.x - a) < 1 && Math.abs(G.p.y - b) < 1, `lift ${i} from ${x.toFixed(2)} at ${t.toFixed(2)} s: from ${a.toFixed(2)},${b.toFixed(2)} to ${G.p.x.toFixed(2)},${G.p.y.toFixed(2)}`);
        if (!keys.r && G.p.y < y - .2 && x < LIFTS[i].x0) bumped++; // with Right held he may well jump on into the pit
      }
    }
    assert.equal(bumped, 0, `lift ${i}: below the floor he jumped from`);
  }
});

test('a hero half on the neighbouring floor is not thrown across it when the coffin sinks', () => {
  for (const [i, x] of [[0, LIFTS[0].x1 + .1], [1, LIFTS[1].x1 + .1]]) {
    const G = stand(x, LIFTS[i].high);
    run(G, 900, {}, [], () => assert.ok(Math.abs(G.p.x - x) < .05, `pushed to ${G.p.x}`));
    assert.equal(G.deaths, 0);
  }
});

test('the big coffin waits for a passenger with his head on, then rides to the tower top', () => {
  const G = stand(mid(LIFTS[2]), LIFTS[2].low, 5);
  Object.assign(G.s, { st: 'back', idle: -99, x: 300 }); // head far away
  const l = G.lifts[2];
  step(G, { ...KEYS });
  assert.equal(l.st, 'wait');
  let t = 0;
  G.s.st = 'home';
  const ev = [];
  while (l.st !== 'top' && t < 600) {
    run(G, 1, {}, ev); t++;
    assert.ok(G.p.ground && Math.abs(G.p.y - l.y1) < 1e-9, `tick ${t}: ${G.p.y} vs ${l.y1}`);
  }
  assert.ok(Math.abs(t * DT - (l.high - l.low) / LIFT.speed) < .1, `${t * DT} s`);
  assert.equal(l.y1, LIFTS[2].high);
  assert.equal(ev.filter(e => e.type === 'lift').length, 1);
  assert.equal(ev.filter(e => e.type === 'screech').length, 2, 'two bats');
  assert.equal(ev.filter(e => e.type === 'crumble').length, 1, 'one falling stone');
});

test('the tower coffin is back at the bottom after a death, and rides again', () => {
  const G = onRide(), l = G.lifts[2];
  run(G, 120);
  assert.ok(l.y1 > LIFTS[2].low + 4);
  Object.assign(G.p, { y: LEVELS.cemetery.deathY - 7, on: null });
  run(G, 1);
  assert.equal(G.deaths, 1);
  run(G, 200);
  assert.equal(G.p.dead, 0);
  assert.deepEqual([l.y1, l.st, l.sent], [LIFTS[2].low, 'wait', 0]);
});

test('the tower coffin comes back for a passenger who has left it', () => {
  const G = onRide(), l = G.lifts[2];
  run(G, 150);
  Object.assign(G.p, { x: 318, y: 8.4, vx: 0, vy: 0 });
  run(G, 300);
  assert.deepEqual([l.y1, l.st], [LIFTS[2].low, 'wait']);
});

test('recall works while riding', () => {
  const G = onRide(), l = G.lifts[2];
  run(G, 30);
  run(G, 1, { throw: true });
  run(G, 20);
  assert.equal(G.s.st, 'fly');
  const before = l.y1, ev = run(G, 1, { throw: true });
  assert.ok(ev.some(e => e.type === 'recall'));
  run(G, 60, {}, ev);
  assert.equal(G.s.st, 'home');
  assert.ok(ev.some(e => e.type === 'home'));
  assert.ok(l.y1 > before && G.p.ground && G.p.on === l);
});

test('a crumbling step shakes, falls, costs no life and returns', () => {
  const G = stand(240, 4.8), c = G.crumbles[0];
  const ev = run(G, 2);
  assert.ok(ev.some(e => e.type === 'crumble' && e.step === 0));
  assert.equal(c.st, 'shake');
  run(G, Math.round(CRUMBLE.shake / DT) - 3);
  assert.ok(G.p.on === c && !c.off, 'still there while shaking');
  run(G, 20);
  assert.ok(c.st === 'fall' && c.off && c.fallen > 0);
  run(G, 40);
  assert.equal(G.p.y, 3);
  run(G, Math.round(CRUMBLE.back / DT));
  assert.deepEqual([c.st, c.off, c.fallen], ['idle', false, 0]);
  assert.equal(G.deaths, 0);
});

// From every place the hero can get to, can he still reach the bell, or die?
test('the hero cannot get stuck anywhere', async () => {
  const f = await flood(new URL('./flood-cemetery.mjs', import.meta.url)), stuck = traps(f);
  assert.ok([...f.done].some(k => isBell(f.nodes.get(k))), 'the bell is never reached');
  assert.deepEqual(stuck.slice(0, 20), [], `${stuck.length} of ${f.nodes.size} places are traps`);
  // Without the chain nobody gets up onto the galleries: own grave, lychgate beam, early riser, weathercock, tea roof, crypt roof, purse.
  const galleries = [[-6.5, -3, 6.2], [35.5, 38, 10], [60, 62.5, 7], [87.5, 89.5, 13.2], [118, 125, 13.8], [136, 198, 1.2], [253.5, 256, 14]];
  const up = [...f.nodes.values()].filter(n => galleries.some(([x0, x1, y]) => n.x > x0 - .3 && n.x < x1 + .3 && Math.abs(n.y - y) < .05));
  assert.deepEqual(up.slice(0, 5), []);
});

// A bat that bites in this very tick (it hangs for .4 s before it moves).
const bat = (x, y) => ({ k: 'bat', x, y, hx: x, hy: y, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 1, live: true, w: .42, h: .6 });
// Largest move in one tick of the hero or the skull over n ticks, until he dies.
function leap(G, what, n, each) {
  let worst = 0, x = G[what].x;
  for (let i = 0; i < n && !G.p.dead; i++) {
    step(G, { ...KEYS });
    if (!G.p.dead && (what === 'p' || G.s.st === 'fly')) worst = Math.max(worst, Math.abs(G[what].x - x));
    x = G[what].x; each?.(i);
  }
  return worst;
}
// Puts him on a circling coffin and waits until the lid is on its way up (or down) by that much.
function onLid(i, rise, going = 1) {
  const G = stand(mid(LIFTS[i]), LIFTS[i].low), l = G.lifts[i];
  G.p.y = G.p.base = l.y1;
  let old = l.y1;
  for (let n = 0; n < 1200; n++) {
    run(G, 1);
    if ((l.y1 - old) * going > 0 && (l.y1 - l.low) / (l.high - l.low) > rise) return G;
    old = l.y1;
  }
  assert.fail('the lid never moved');
}

test('a hit on a rising or sinking coffin never throws the hero across it', () => {
  const hit = (G, side, what) => {
    G.p.inv = 0; G.p.armour = 1;
    G.en.push(bat(G.p.x + side * .2, G.p.y + .4));
    let armoured = false;
    const worst = leap(G, 'p', 90, () => { armoured ||= G.ev.some(e => e.type === 'armour'); G.en.length = 0; });
    assert.ok(armoured, `${what}: not hit`);
    assert.ok(worst <= .3, `${what}: jumped ${worst.toFixed(2)} in one tick`);
  };
  for (const x of [322.9, 324, 325, 326, 327.1]) for (const side of [-1, 1]) for (const wait of [30, 180]) {
    const G = onRide();
    G.p.x = x;
    run(G, wait);
    hit(G, side, `ride ${x} ${side} after ${wait}`);
  }
  for (const i of [0, 1]) for (const rise of [.1, .6]) for (const side of [-1, 1]) for (const going of [1, -1]) hit(onLid(i, going > 0 ? rise : 0, going), side, `lift ${i} ${side} ${going} ${rise}`);
});

test('whatever comes to meet the passenger comes out of open air, with a second of warning', () => {
  for (const x of [323, 325, 327]) {
    const G = onRide(), l = G.lifts[2], born = new Map(), met = new Set();
    G.p.x = x;
    for (let i = 0; i < 900; i++) {
      G.p.inv = 9;
      step(G, { ...KEYS });
      const p = G.p;
      for (const e of G.en) if (e.loose && e.live) {
        if (!born.has(e)) born.set(e, i);
        const wall = G.solids.find(s => !s.off && s.kind !== 'ledge' && s.kind !== 'lift' && e.x + e.w > s.x0 && e.x - e.w < s.x1 && e.y + e.h > s.y0 + 1e-6 && e.y < s.y1 - 1e-6);
        assert.ok(!wall, `${e.k} at ${e.x.toFixed(1)},${e.y.toFixed(1)} is inside ${wall?.kind} ${wall?.x0}..${wall?.x1}`);
        const touching = p.x + p.w > e.x - e.w && p.x - p.w < e.x + e.w && p.y + p.h > e.y + .08 && p.y < e.y + e.h * .85;
        if (touching && !met.has(e)) { met.add(e); assert.ok((i - born.get(e)) * DT >= 1, `${e.k} is on him ${((i - born.get(e)) * DT).toFixed(2)} s after it appears`); }
      }
    }
    assert.equal(born.size, 3);
    assert.equal(l.st, 'top');
  }
});

// The head lying or rolling on the lid travels with it.
function skullStays(G, l, what) {
  for (const vx of [-1, 0, 1]) for (const dx of [-1, 1]) {
    Object.assign(G.s, { st: 'fly', x: mid(l) + dx, y: l.y1 + G.s.r, vx, vy: 0, idle: -9, low: true });
    let n = 0;
    const worst = leap(G, 's', 40, () => {
      G.en.length = 0; n++;
      if (G.s.x > l.x0 && G.s.x < l.x1) assert.ok(Math.abs(G.s.y - G.s.r - l.y1) < .12, `${what} vx ${vx}: tick ${n}, skull ${(G.s.y - G.s.r).toFixed(2)} lid ${l.y1.toFixed(2)}`);
    });
    assert.ok(worst <= .5, `${what} vx ${vx} at ${dx}: skull jumped ${worst.toFixed(2)}`);
  }
}

test('a skull lying on a moving lid stays with it', () => {
  const G = onRide(); G.p.x = mid(G.lifts[2]);
  run(G, 30);
  skullStays(G, G.lifts[2], 'ride');
  for (const i of [0, 1]) for (const going of [1, -1]) { const H = onLid(i, 0, going); skullStays(H, H.lifts[i], `lift ${i} ${going}`); }
});

test('low throws on a moving lid never shoot sideways, and the head still comes back', () => {
  const lids = [() => [onRide(), 2], () => [onLid(0, 0), 0], () => [onLid(1, 0), 1]];
  for (const make of lids) for (const dir of [-1, 1]) for (const wait of [1, 20]) {
    const [G, i] = make();
    run(G, wait);
    G.p.f = dir;
    run(G, 1, { d: true, throw: true });
    assert.equal(G.s.st, 'fly');
    const worst = leap(G, 's', 40, () => { G.en.length = 0; });
    assert.ok(worst <= .5, `lift ${i} dir ${dir} after ${wait}: skull jumped ${worst.toFixed(2)}`);
    if (G.s.st === 'fly') run(G, 1, { throw: true });
    run(G, 120);
    assert.equal(G.s.st, 'home');
  }
});
