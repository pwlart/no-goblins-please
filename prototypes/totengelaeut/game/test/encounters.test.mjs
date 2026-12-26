import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, DT } from '../src/sim/sim.js';

const { MARKS, DOORS, CHECK } = LEVELS.cemetery;

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, n, inp = {}, seen = []) => { for (let i = 0; i < n; i++) { step(G, { ...KEYS, ...inp }); seen.push(...G.ev); } return seen; };
const until = (G, cond, inp = {}, max = 900) => { const seen = []; for (let i = 0; i < max && !cond(); i++) run(G, 1, inp, seen); assert.ok(cond(), 'condition never met'); return seen; };
const has = (ev, type) => ev.some(e => e.type === type);
// Put the hero somewhere and let him finish assembling.
function at(x, y, { check = 0, seed = 7, keep = false } = {}) {
  const G = create({ check, seed });
  Object.assign(G.p, { x, y, base: y, build: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
  if (!keep) G.en = [];
  return G;
}
function yard() {
  const G = at(272, 3, { check: 4 });
  run(G, 1);
  until(G, () => G.form.st === 'fight');
  return G;
}
const pall = G => G.en.find(e => e.k === 'pall');
// Only the coffin, at a set distance, standing still.
function alone(G, dist) {
  G.en = G.en.filter(e => e.k === 'pall');
  const e = pall(G); Object.assign(e, { x: G.p.x + dist, d: -1, act: 'rest', at: -99, cd: 99 });
  G.p.inv = 1; return e;
}
const throwIt = (G, inp = {}) => run(G, 1, { ...inp, throw: true });

test('the gates close when the procession enters and open when it rests', () => {
  const G = at(268, 3, { check: 4 });
  assert.ok(G.yard.every(y => y.off));
  const ev = until(G, () => G.form.st === 'enter', { r: true });
  assert.ok(has(ev, 'formation') && ev.some(e => e.type === 'gate' && !e.open));
  assert.ok(G.yard.every(y => !y.off));
  assert.deepEqual(G.en.filter(e => e.form).map(e => e.k).sort(), ['beetle', 'beetle', 'candle', 'pall']);
  until(G, () => G.form.st === 'fight');
  run(G, 90, { l: true });
  assert.ok(G.p.x > MARKS.arena.x0, 'the gate holds');
  for (const e of G.en) if (e.form) e.live = false;
  const done = run(G, 1);
  assert.equal(G.form.st, 'done');
  assert.ok(done.some(e => e.type === 'gate' && e.open) && G.yard.every(y => y.off));
});

test('a flat throw at the front of the coffin is blocked', () => {
  const G = yard(), e = alone(G, 6);
  throwIt(G);
  const ev = until(G, () => G.ev.some(v => v.type === 'block'));
  assert.equal(e.hp, 3); assert.ok(!has(ev, 'pallhit'));
  assert.ok(G.s.vx < 0, 'it bounces back');
  const rest = run(G, 200);
  assert.ok(!has(rest, 'pallhit')); assert.equal(e.hp, 3); assert.equal(G.s.st, 'home');
});

test('thrown high over the coffin, the returning skull hits the bearers from behind', () => {
  const G = yard(), e = alone(G, 4.2);
  throwIt(G, { u: true });
  const ev = until(G, () => G.s.x > e.x + e.w + 1.5 && G.s.y < G.p.y + 2);
  assert.ok(!has(ev, 'block') && !has(ev, 'pallhit'), 'it clears the coffin');
  const back = throwIt(G).map(v => v); run(G, 90, {}, back);
  assert.ok(has(back, 'pallhit')); assert.equal(e.hp, 2);
});

test('three hits from behind lay the bearers down and the candle hops off', () => {
  const G = yard(), e = pall(G);
  G.en = G.en.filter(o => o.k !== 'beetle');
  const candle = G.en.find(o => o.ride);
  const ev = [];
  for (let i = 0; i < 3; i++) {
    Object.assign(e, { x: G.p.x + 4, act: 'rest', at: -99, hit: 0 }); G.p.inv = 1;
    Object.assign(G.s, { st: 'back', idle: 0, x: G.p.x + 9, y: G.p.y + .5 });
    run(G, 40, {}, ev);
  }
  assert.equal(ev.filter(v => v.type === 'pallhit').length, 3);
  assert.ok(!e.live && ev.some(v => v.type === 'kill' && v.k === 'pall'));
  assert.ok(candle.live && !candle.ride);
  assert.equal(G.form.st, 'fight', 'the candle still has to go');
});

test('the coffin shove is announced at least half a second ahead', () => {
  const G = yard(), e = pall(G);
  G.en = [e]; Object.assign(e, { x: G.p.x + 4, d: -1, act: 'walk', cd: 0 });
  until(G, () => e.act === 'wind');
  let warned = 0; const x = e.x;
  until(G, () => { if (e.act === 'wind') warned = e.at; return e.act === 'shove'; });
  assert.ok(warned >= .5, `warning ${warned}`);
  assert.ok(Math.abs(e.x - x) < .3, 'it holds still while winding up');
  until(G, () => e.act === 'rest');
  assert.ok(x - e.x > 2, 'the lunge covers ground');
});

test('a skull rolled low ploughs through both beetles', () => {
  const G = at(98, 0);
  G.en = [3, 5].map(d => ({ k: 'beetle', x: 98 + d, y: 0, hx: 98 + d, hy: 0, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 1, w: .42, h: .7, live: true }));
  run(G, 1, { d: true, throw: true });
  run(G, 60);
  assert.ok(G.en.every(e => !e.live));
});

test('dying during the fight resets the formation, opens the gates and heals the bearers', () => {
  const G = yard();
  pall(G).hp = 1;
  G.p.armour = 0; G.p.inv = 0; pall(G).x = G.p.x;
  const ev = run(G, 1);
  assert.ok(has(ev, 'die'));
  const after = until(G, () => G.ev.some(e => e.type === 'respawn'));
  assert.ok(after.some(e => e.type === 'gate' && e.open));
  assert.equal(G.form.st, 'wait'); assert.ok(G.yard.every(y => y.off));
  assert.equal(pall(G), undefined);
  assert.equal(G.p.x, CHECK[4].x);
  until(G, () => G.form.st === 'fight', { r: true }, 600);
  assert.equal(pall(G).hp, 3);
  assert.equal(G.en.filter(e => e.form).length, 4);
});

// Stand in front of the portcullis and throw; returns whether the lever moved.
function tryLever(dist, keys) {
  const G = at(DOORS.gate.x0 - dist, -6, { check: 2 });
  run(G, 1, { ...keys, throw: true });
  const ev = run(G, 300, {});
  assert.equal(has(ev, 'lever'), G.gate.lever);
  assert.equal(G.s.st, 'home');
  return G;
}

test('only a low rolling throw reaches the lever through the drain', () => {
  for (let d = 2; d <= 6; d++) assert.ok(tryLever(d, { d: true }).gate.lever, `low from ${d}`);
  for (let d = 1; d <= 13; d += .1) {
    assert.ok(!tryLever(d, {}).gate.lever, `flat from ${d.toFixed(1)}`);
    assert.ok(!tryLever(d, { u: true }).gate.lever, `up from ${d.toFixed(1)}`);
  }
});

test('the lever answers only to a skull that came through the drain', () => {
  const G = at(150, -6, { check: 2 }), l = MARKS.lever;
  // Set down right beside it, as if it had fallen from somewhere else.
  Object.assign(G.s, { st: 'fly', low: true, drain: false, x: l.x, y: l.y + .4, vx: .5, vy: 0, idle: 0 });
  const ev = run(G, 20);
  assert.ok(!has(ev, 'lever') && !G.gate.lever);
});

test('the pulled lever opens the portcullis for good', () => {
  const G = tryLever(4, { d: true });
  assert.ok(G.gate.open >= 1 && G.gate.off);
  G.p.armour = 0; G.p.inv = 0; G.p.y = LEVELS.cemetery.deathY - 1;
  until(G, () => G.ev.some(e => e.type === 'respawn'));
  assert.ok(G.gate.lever && G.gate.off);
});

test('recall from behind the closed gate reaches home within 3 s', () => {
  for (const [x, y] of [[180, -5.7], [185, -2], [MARKS.lever.x, -5.7]]) {
    const G = at(155, -5, { check: 2 });
    Object.assign(G.s, { st: 'fly', low: true, x, y, vx: 0, vy: 0, idle: 0 });
    run(G, 1, { throw: true });
    run(G, Math.round(3 / DT), {});
    assert.equal(G.s.st, 'home', `from ${x},${y}`);
  }
});

test('a skull that lands in the drain or in the secret comes home by itself', () => {
  for (const [x, y] of [[166.5, -5.7], [121, 9]]) {
    const G = at(150, -6, { check: 2 });
    Object.assign(G.s, { st: 'fly', low: true, x, y, vx: 0, vy: 0, idle: 0 });
    run(G, 600);
    assert.equal(G.s.st, 'home');
  }
});

test('the gargoyle sneezes at most once per 6 s and pushes a flying skull back', () => {
  const G = at(MARKS.gargoyle.x, 0), times = [];
  for (let i = 0; i < 60 * 20; i++) { step(G, KEYS); if (G.ev.some(e => e.type === 'sneeze')) times.push(G.t); }
  assert.ok(times.length >= 3);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= 6 - DT, `${times[i] - times[i - 1]}`);
  const H = at(MARKS.gargoyle.x - 4, 0);
  throwIt(H);
  until(H, () => H.ev.some(e => e.type === 'sneeze'));
  assert.ok(H.s.vx < 0, 'the sneeze sends it back');
});

test('lightning shows the giant once', () => {
  const G = at(MARKS.giant1.x - .9, MARKS.giant1.y);
  const ev = run(G, 120, { r: true });
  assert.equal(ev.filter(e => e.type === 'lightning' && e.giant).length, 1);
  assert.ok(G.giant.seen);
});

test('the relief copies the hero one second late', () => {
  const G = at(MARKS.relief.x0, -6, { check: 2 });
  G.gate.lever = true;
  const xs = [];
  for (let i = 0; i < 120; i++) { step(G, { ...KEYS, r: i < 90 }); xs.push(G.p.x); }
  assert.equal(G.relief.pose.x, xs[xs.length - 61]);
});

test('the bell turns the phase to toll, and after nine seconds the game goes on with a bill', () => {
  for (const d of [2.5, 3.5]) {
    const G = at(MARKS.bell.x - d, 22.4, { check: 5 });
    throwIt(G, { u: true });
    const ev = until(G, () => G.phase === 'toll');
    assert.ok(has(ev, 'toll') && G.bell.st === 'struck');
    const t = G.t;
    const end = until(G, () => G.phase === 'play', { r: true, jump: true, throw: true });
    assert.ok(has(end, 'bill') && !has(end, 'end'));
    assert.ok(G.t - t > 8 && G.t - t < 10, `toll took ${G.t - t}`);
    assert.equal(G.s.st, 'home');
  }
});

test('a flat throw or a skull dropping on the crown does not ring the bell', () => {
  const G = at(MARKS.bell.x - 3, 22.4, { check: 5 });
  throwIt(G); run(G, 240);
  assert.equal(G.phase, 'play');
  Object.assign(G.s, { st: 'fly', x: MARKS.bell.x, y: MARKS.bell.y + 1.4, vx: 0, vy: -4, idle: 0 });
  run(G, 5);
  assert.equal(G.phase, 'play');
});

test('two games run side by side without sharing state', () => {
  const a = create({ seed: 3 }), b = create({ seed: 3 }), c = create({ seed: 3 });
  for (let i = 0; i < 300; i++) { const k = { ...KEYS, r: true, throw: i % 40 < 3 }; step(a, k); step(c, { ...KEYS }); step(b, k); }
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});
