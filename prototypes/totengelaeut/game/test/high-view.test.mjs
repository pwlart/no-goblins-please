// The picture of the three high places (view/high.js): the game from sim/, the view on lists that only take note.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHigh, armAngle, BELL_AT, HUNG } from '../src/view/high.js';
import { quake } from '../src/view/trainer.js';
import { useAssets } from '../src/view/actors.js';
import { create, step } from '../src/sim/sim.js';
import { grip } from '../src/sim/grip.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { SECRETS } from '../src/view/manifest.js';
import { BOX, SPH } from '../src/render/renderer.js';

const { HIGH } = LEVELS.cemetery;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
useAssets({ ids: {}, has: () => false }); // the hero's own rig, as the likeness draws it
const NONE = { ids: {}, has: () => false }, ALL = { ids: Object.fromEntries(SECRETS.map((n, i) => [n, 100 + i])), has: n => SECRETS.includes(n) };

function put(G, x, y, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, f, ground: true, on: null, build: 0, inv: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
}
function at(x, y, keep = newKeep()) {
  const G = create({ keep: { ...keep, chain: true }, grip: grip(3) });
  G.keep.chain = true; G.en = []; G.form.st = 'done';
  put(G, x, y); return G;
}
function run(G, n, inp = {}, each) {
  for (let i = 0; i < n; i++) { step(G, { ...KEYS, ...(typeof inp === 'function' ? inp(i) : inp) }); each?.(G); }
}
// Bite the ring over him, then the press that asks for the pull.
function bite(G) { run(G, 60, i => (i < 2 ? { u: true, throw: true } : {})); assert.equal(G.s.st, 'bite'); }
const pull = (G, n, each) => run(G, n, i => (i < 2 ? { throw: true } : {}), each);
function curtain(G) { put(G, 127.5, 13.8); run(G, 31); put(G, 126.2, 13.8); }

// Where he looks from at each place.
const PLACES = { wall: { at: [83.4, 8.6], cam: [85, 10.5] }, perch: { at: [113.6, 8.4], cam: [115.5, 10.5] }, arm: { at: [250.4, 8.8], cam: [249, 11.5] }, bell: { at: [90.9, 15.3], cam: [92.5, 16.8] }, frame: { at: [126.3, 13.8], cam: [128, 15.3] } };

// One picture: every instance of both lists, the upright boxes of them by their corners (however they were asked for), the particles and the lights.
function shoot(v, G, place, t = 1.3) {
  const [x, y] = Array.isArray(place) ? place : PLACES[place].cam, cam = { x, y, z: 5.75 }, items = [], P = [], lights = [];
  const add = (m, d) => items.push({ m, d: d.slice() });
  const shadowed = [], cast = (m, d) => { shadowed.push(m); add(m, d); }; // `add` throws shadows of the skull's light, `late` does not
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .06) => add(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, 0, 0, 0, 1, x1 - x0, y1 - y0, z1 - z0, bev, ...c, 0]);
  const seg = (sink, u, w, d0, d1, c, mat = 1) => sink(BOX, [...u.map((q, i) => (q + w[i]) / 2), mat, 0, 0, 0, 1, d0, Math.hypot(...u.map((q, i) => w[i] - q)), d1, 0, ...c, 0]);
  const model = (n, mx, my, mz, h, q, c, em, sink = cast) => { if (!v.A.has(n)) return false; sink(v.A.ids[n] ?? 90, [mx, my, mz, 10, ...(q || [0, 0, 0, 1]), h, h, h, 0, ...(c || [1, 1, 1]), em || 0]); return true; };
  v.draw(G, { jolt: quake(G, t), t, add: cast, late: add, P, lights, box, seg, model, flame: () => 1, cam, near: (px, py) => Math.abs(px - cam.x) < 12 && Math.abs(py - cam.y) < cam.z * 1.2 + 4 });
  const boxes = items.filter(({ m, d }) => m === BOX && d[4] === 0 && d[5] === 0 && d[6] === 0).map(({ d }) => ({ x0: d[0] - d[8] / 2, x1: d[0] + d[8] / 2, y0: d[1] - d[9] / 2, y1: d[1] + d[9] / 2, z0: d[2] - d[10] / 2, z1: d[2] + d[10] / 2 }));
  return { items, boxes, P, lights, shadowed };
}
const view = (A = NONE) => Object.assign(createHigh(A), { A });
// The state as a frame of the game gives it to the view: the events of a step, then time, then the picture.
const watch = v => G => { v.events(G); v.update(1 / 60, G); };
function sound(s, what) {
  for (const { d } of s.items) { assert.equal(d.length, 16, `${what}: sixteen numbers`); assert.ok(d.every(Number.isFinite), `${what}: ${d}`); }
  assert.ok(s.P.every(Number.isFinite), `${what}: particles`);
  for (const l of s.lights) assert.ok([l.x, l.y, l.z, l.r, ...l.c].every(Number.isFinite), `${what}: light`);
}

test('nothing drawn is NaN, at any moment of any place, with every model and with none', () => {
  for (const A of [NONE, ALL]) {
    for (const id of HUNG) {
      const v = view(A), G = at(...PLACES[id].at), seen = [];
      sound(shoot(v, G, id), `${id} first`);
      bite(G); pull(G, 240, g => { watch(v)(g); if (g.tick % 3 === 0) { const s = shoot(v, g, id, g.tick / 60); sound(s, `${id} in the pull`); seen.push(s.items.length); } });
      assert.ok(seen.every(n => n > 10), `${id}: something is always drawn`);
      sound(shoot(v, G, id), `${id} after`);
    }
    const v = view(A), G = at(...PLACES.bell.at);
    G.ev = [{ type: 'knell', x: BELL_AT.x, y: 16.3 }, { type: 'egg', id: 'knell' }]; watch(v)(G); G.ev = [];
    for (let i = 0; i < 220; i++) { v.update(1 / 60, G); if (i % 4 === 0) sound(shoot(v, G, 'bell', i / 60), 'knell'); }
    const F = at(...PLACES.frame.at), w = view(A);
    curtain(F); run(F, 80, {}, g => { watch(w)(g); sound(shoot(w, g, 'frame', g.tick / 60), 'curtain and flash'); });
    assert.ok(F.keep.eggs.includes('still'));
    const K = at(247.7, 15.1), k = view(A);
    K.keep.eggs.push('visor'); K.ev = [{ type: 'egg', id: 'visor' }]; watch(k)(K); K.ev = [];
    for (let i = 0; i < 120; i++) { k.update(1 / 60, K); sound(shoot(k, K, [246.3, 16.6], i / 60), 'visor'); }
    const C = at(...PLACES.arm.at), c = view(A);
    bite(C); pull(C, 45, watch(c)); assert.ok(quake(C, 1.3)?.e > .5); sound(shoot(c, C, 'arm'), 'wind-up');
  }
});

test('likeness in any pose, and without one', () => {
  for (const pose of [null, [1, 0, 1, 0, 0, 0, 0], [-1, 1, 2, 0, 0, 1.3, .9], [1, 2, 0, 1, 9, -9, 0]]) {
    const G = at(...PLACES.frame.at, { ...newKeep(), eggs: ['still'], ...(pose && { pose }) }), s = shoot(view(), G, 'frame');
    sound(s, `pose ${pose}`);
    // Flat and inside the frame, his head too, however far off it was.
    const him = s.items.filter(({ d }) => Math.abs(d[0] - HIGH.frame.x) < .9 && d[1] > HIGH.frame.y && Math.abs(d[2] + .58) < .08);
    assert.ok(him.length > 20, `pose ${pose}: somebody is in the frame`);
  }
});

test('after a reload the picture is the finished one, at once and without the show', () => {
  // Played: the curtain, the flash, and the likeness left behind.
  const played = view(), G = at(...PLACES.frame.at);
  curtain(G); run(G, 200, {}, watch(played));
  G.keep.eggs.push('visor', 'knell');
  const loaded = view(), H = at(...PLACES.frame.at, unpack(pack(G.keep)));
  loaded.update(1 / 60, H);
  const likeness = s => s.items.filter(({ d }) => Math.abs(d[0] - HIGH.frame.x) < .9 && d[1] > HIGH.frame.y && Math.abs(d[2] + .58) < .08).map(({ m, d }) => [m, ...d.map(n => n.toFixed(4))].join(' '));
  const a = shoot(played, G, 'frame'), b = shoot(loaded, H, 'frame');
  assert.ok(likeness(b).length > 20);
  assert.deepEqual(likeness(b), likeness(a), 'the very same likeness');
  assert.equal(b.P.length, 0, 'no flash');
  assert.equal(shoot(loaded, H, 'bell').P.length, 0, 'no knell');
  // The visor stands open, its two lights in the dark behind it, not blinking.
  const eyes = s => s.items.filter(({ m, d }) => m === SPH && d[3] === 5 && d[12] === 1 && d[13] === .7);
  const lit = eyes(shoot(loaded, H, [246.3, 16.6]));
  assert.equal(lit.length, 2); assert.ok(lit.every(e => e.d[9] > .03), 'eyes open');
  assert.equal(eyes(shoot(view(), at(247.7, 15.1), [246.3, 16.6])).length, 0, 'shut: no eyes');
  // What has been pulled lies where it lies for a view that did not watch it fall (the pulls themselves are not kept:
  // after a reload they hang again, sim/pull.js).
  const P = at(...PLACES.arm.at), v = view();
  bite(P); pull(P, 300, watch(v));
  assert.deepEqual(shoot(view(), P, 'arm').boxes, shoot(v, P, 'arm').boxes);
});

test('far from all three places nothing is drawn', () => {
  const G = at(30, 6, { ...newKeep(), eggs: ['still', 'visor', 'knell'] }), v = view(ALL);
  for (const cam of [[30, 7], [180, 7], [320, 7]]) {
    const s = shoot(v, G, cam);
    assert.deepEqual([s.items.length, s.P.length, s.lights.length], [0, 0, 0], `from ${cam}`);
  }
});

test('the view changes nothing in the game', () => {
  for (const [id, o] of Object.entries(PLACES)) {
    const G = at(...o.at), v = view();
    G.ev = [{ type: 'force', id: 'arm', x: 1, y: 1 }, { type: 'knell', x: 92, y: 16 }, { type: 'flash' }, { type: 'egg', id: 'visor' }, { type: 'pull', id: 'wall' }];
    const before = JSON.stringify([G.keep, G.pulls, G.half, G.p, G.s, G.ev, G.L.SOLIDS]), r = String(G.r);
    v.events(G); v.update(1 / 60, G); shoot(v, G, id);
    assert.equal(JSON.stringify([G.keep, G.pulls, G.half, G.p, G.s, G.ev, G.L.SOLIDS]), before, id);
    assert.equal(String(G.r), r);
  }
});

test('what carries him is drawn exactly on the solids, before the pull and after', () => {
  for (const id of HUNG) {
    const G = at(...PLACES[id].at), v = view();
    const check = when => {
      const { boxes } = shoot(v, G, id), parts = G.pulls.filter(o => o.id === id);
      assert.ok(parts.length, id);
      for (const p of parts) {
        const top = boxes.filter(b => Math.abs(b.y1 - p.y1) < 1e-9 && b.x0 > p.x0 - 1e-9 && b.x1 < p.x1 + 1e-9);
        assert.ok(top.length, `${id} ${when}: a top at ${p.y1}`);
        assert.ok(Math.abs(Math.min(...top.map(b => b.x0)) - p.x0) < 1e-9 && Math.abs(Math.max(...top.map(b => b.x1)) - p.x1) < 1e-9, `${id} ${when}: ${p.x0}..${p.x1}`);
      }
    };
    check('before'); bite(G); pull(G, 300, watch(v)); assert.ok(G.pulls.filter(o => o.id === id).every(o => o.st === 'down'), id); check('after');
  }
  assert.equal(armAngle(99), -0, 'raised');
  assert.ok(armAngle(10.9) < -.7, 'lowered');
  // The two ledges that the sim hides from the masonry are drawn here.
  for (const [place, x] of [['bell', BELL_AT.x], ['frame', HIGH.frame.x]]) {
    const G = at(...PLACES[place].at), s = G.L.SOLIDS.find(s => s.hid && s.x0 < x && s.x1 > x), { boxes } = shoot(view(), G, place);
    assert.ok(boxes.some(b => Math.abs(b.y1 - s.y1) < 1e-9 && Math.abs(b.x0 - s.x0) < 1e-9), place);
  }
});

test('nothing of the high places throws a shadow of the skull', () => {
  const v = view(ALL);
  for (const place of Object.keys(PLACES)) {
    const G = at(...PLACES[place].at, { ...newKeep(), eggs: ['still', 'visor'] });
    v.reset(); G.ev = [{ type: 'knell' }]; v.events(G); v.update(.5, G);
    const s = shoot(v, G, place);
    assert.ok(s.items.length > 0 && s.boxes.length > 0, place); assert.deepEqual(s.shadowed, [], place);
  }
});
test('in the wind-up a thing of the high places trembles and sheds grit, more the longer it lasts; while the head only holds it rests', () => {
  for (const id of HUNG) {
    const G = at(...PLACES[id].at), v = view(), o = () => G.pulls.find(o => o.id === id);
    const moved = () => { let far = 0; for (let i = 0; i < 12; i++) { const tops = shoot(v, G, id, 2 + i / 60).boxes; far = Math.max(far, Math.min(...tops.map(b => Math.hypot(b.x0 - o().x0, b.y1 - o().y1)))); } return far; };
    const count = () => shoot(v, G, id, 2).items.length;
    bite(G); const rest = count(); assert.ok(moved() < 1e-9, `${id} held`);
    pull(G, 30, watch(v)); const some = count(), little = moved(); run(G, 20, {}, watch(v)); assert.equal(o().st, 'up', id);
    assert.ok(some > rest && count() > some, `${id}: ${rest} ${some} ${count()}`); assert.ok(little > 0 && moved() > little, `${id}: ${little} ${moved()}`);
  }
});

test('the row the bell calls up stays at the lower edge while the camera comes after him', () => {
  const v = view(), G = at(...PLACES.bell.at), see = watch(v), mounds = cam => shoot(v, G, cam).items.filter(({ m, d }) => m === SPH && d[3] === 2).map(({ d }) => d);
  assert.equal(mounds(PLACES.bell.cam).length, 0);
  run(G, 70, i => (i < 2 ? { throw: true } : {}), see); assert.ok(G.keep.eggs.includes('knell'));
  const [x, y] = PLACES.bell.cam, before = mounds([x, y]), after = mounds([x, y - 2.5]);
  assert.ok(before.length > 3); assert.equal(after.length, before.length);
  before.forEach((d, i) => { assert.equal(after[i][0], d[0]); assert.ok(Math.abs(after[i][1] - (d[1] - 2.5)) < 1e-9); });
});
