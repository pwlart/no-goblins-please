import test from 'node:test';
import { grip as way } from '../src/sim/grip.js';
import assert from 'node:assert/strict';
import { chainPoints, createFinds, PITCHED } from '../src/view/finds.js';
import { createKit } from '../src/render/kit.js';
import { BOX } from '../src/render/renderer.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { buildQuarter, SLATE } from '../src/view/quarter.js';
import { Q } from '../src/math.js';
import { buildWorld, openSky } from '../src/view/world.js';
import { buildVault } from '../src/view/vault.js';
import { QUIET } from '../src/sim/collect.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';

const along = pts => pts.reduce((s, q, i) => s + (i ? Math.hypot(...q.p.map((v, c) => v - pts[i - 1].p[c])) : 0), 0);

test('a stretched chain is straight, one link after the other', () => {
  const pts = chainPoints([0, 0, 0], [0, 3, 0], 3);
  assert.ok(Math.abs(pts.length - 3 / PITCHED) <= 1);
  for (const q of pts) assert.ok(Math.abs(q.p[0]) < 1e-9);
});

test('a slack chain bellies out and never goes under the floor', () => {
  const up = chainPoints([0, 1.3, 0], [0, 5, 0], 5, { side: -1, floor: .06 });
  assert.ok(Math.min(...up.map(q => q.p[0])) < -.3, 'a steep one to the side');
  assert.ok(along(up) > 3.7 + .2);
  const level = chainPoints([0, 1, 0], [3, 1, 0], 5, { floor: .06 });
  assert.ok(Math.min(...level.map(q => q.p[1])) >= .06 - 1e-9);
  assert.ok(Math.min(...level.map(q => q.p[1])) < .3, 'a level one downwards');
});

test('hung still under a ring the drawn chain is straight, though it ends below the skull', () => {
  const G = create({ area: 'test', keep: { ...newKeep(), area: 'test', chain: true }, grip: way(1) }), r = G.L.RINGS.find(r => r.id === 'floor'); // he holds on by the button
  G.p.build = 0; Object.assign(G.p, { x: r.x, y: r.y - 4.3, ground: false, hang: true, vx: 0, vy: 0 });
  Object.assign(G.s, { st: 'bite', ring: r, x: r.x, y: r.y, len: 3, rise: 0, free: false, top: 0, fresh: true, held: true });
  for (let i = 0; i < 90; i++) step(G, { l: false, r: false, u: false, d: false, jump: false, throw: true });
  assert.ok(G.p.hang && G.s.st === 'bite');
  const grip = [G.p.x, G.p.y + 1.3, 0], tip = [G.s.x, G.s.y, 0], end = [G.s.x, G.s.y - .14, 0];
  const off = o => Math.max(...chainPoints(grip, end, G.s.len, o).map(q => Math.abs(q.p[0] - grip[0])));
  assert.ok(off({ side: -1, tip }) < .02, `bellies ${off({ side: -1, tip })}`);
  assert.ok(off({ side: -1 }) > .2, 'without the tip the end looks like slack');
});

test('the hour hand of the clock on the safe counts the knocks and keeps the number for a moment', () => {
  const finds = createFinds({ has: () => false }), G = { L: { SAFES: [{ x0: 0, x1: 2, y0: 0, y1: 2 }] } }, fx = { puff() {}, sparks() {} };
  const knock = n => finds.event(G, { type: 'knocksafe', x: 0, y: 1, n }, fx), wait = s => { for (let i = 0; i < s * 60; i++) finds.update(1 / 60); };
  assert.equal(finds.hour, 4, 'stopped at four');
  for (const n of [1, 2, 3, 4, 5]) { knock(n); wait(.8); assert.equal(finds.hour, n); }
  wait(QUIET - .8); finds.event(G, { type: 'safe', x: 1, y: 2, open: false }, fx); wait(1);
  assert.equal(finds.hour, 5, 'still to be read after the verdict');
  wait(1); assert.equal(finds.hour, 4);
  knock(1); finds.reset(); assert.equal(finds.hour, 4);
});

// The masonry that stands out before the play plane, as boxes. The camera looks past him to where he is heading (2.6 ahead
// when he pushes at a wall), from z / (2 tan .28) away: whatever it has to look through there hides him.
test('on the coffin in the shaft nothing stands between him and the camera, left or right, down or up', () => {
  const k = createKit(5, {}), A = { ids: {}, has: () => false }, L = LEVELS.cemetery, lift = L.LIFTS.find(l => l.sink);
  buildWorld(k, A, L); buildVault(k, A, L);
  const front = k.list.filter(i => i.m === BOX && i.d[2] + i.d[10] / 2 > .3 && Math.abs(i.d[0] - 359) - i.d[8] / 2 < 12)
    .map(({ d }) => [0, 1, 2].map(a => [d[a] - d[8 + a] / 2, d[a] + d[8 + a] / 2]));
  const hides = (from, eye) => front.find(box => { // the part of the sight line that is inside the box, axis by axis
    let t0 = 0, t1 = 1;
    for (let a = 0; a < 3; a++) { const d = eye[a] - from[a] || 1e-9, u = (box[a][0] - from[a]) / d, v = (box[a][1] - from[a]) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
    return t0 < t1;
  });
  // Near the rim he goes down behind the floor's edge, as one does into a hole.
  for (let y = lift.low; y <= lift.high - 3.5; y += .25) for (const x of [357.3, 359, 360.7]) for (const side of [-1, 1]) for (const z of [8, 9.6]) {
    const eye = [x + side * 2.6, y + .335 * z + .7, z / (2 * Math.tan(.28))];
    for (const dx of [-.45, 0, .45]) for (const dy of [.3, .9, 1.5]) {
      const at = Math.max(lift.x0 - .15, Math.min(lift.x1 + .15, x + dx)), box = hides([at, y + dy, 0], eye);
      assert.ok(!box, `him at ${x},${y.toFixed(2)} (the point ${at.toFixed(2)},${(y + dy).toFixed(2)}), camera ${side < 0 ? 'left' : 'right'}: hidden by ${JSON.stringify(box?.map(e => e.map(v => +v.toFixed(2))))}`);
    }
  }
});

test('it rains on the tower and in the graveyard, and not in the shaft or the vault under it', () => {
  const L = LEVELS.cemetery.MARKS, open = (x, y) => openSky(L, { x, y });
  assert.deepEqual([open(60, 0), open(130, -3), open(336, 22.4), open(360, 22.4), open(359, 20.5), open(359, 19), open(359, -10), open(500, -24), open(360.7, 3)], [1, 1, 1, 1, .5, 0, 0, 0, 0]);
  assert.equal(openSky({}, { x: 360, y: 0 }), 1, 'a level without a vault has no such place');
});

// The slates of the roofs hang at their own fronts only: before the play plane none reaches into the space over any top he
// can stand on, and over a pit there are none but those on the wall at its back.
test('the quarter has no slate before the hero and none hanging over a pit', () => {
  const L = LEVELS.quarter, ids = new Proxy({}, { get: (_, n) => n }), k = createKit(5, ids);
  buildQuarter(k, { ids, has: () => true }, L, true);
  const [r, g, b] = SLATE, slates = k.list.filter(({ d: [, , , mat, , , , , , , , , x, y, z] }) => mat === 1 && Math.abs(y / x - g / r) < 1e-6 && Math.abs(z / x * r / b - 1) < .09).map(({ d }) => {
    const q = d.slice(4, 8), axes = [0, 1, 2].map(i => Q.rot(q, [0, 1, 2].map(j => i === j ? d[8 + i] / 2 : 0))), e = [0, 1, 2].map(j => axes.reduce((s, a) => s + Math.abs(a[j]), 0));
    return { x0: d[0] - e[0], x1: d[0] + e[0], y0: d[1] - e[1], y1: d[1] + e[1], z1: d[2] + e[2] };
  });
  assert.ok(slates.length > 500, `${slates.length} slates found`);
  const where = s => `slate at ${((s.x0 + s.x1) / 2).toFixed(1)},${((s.y0 + s.y1) / 2).toFixed(1)}, front ${s.z1.toFixed(2)}`;
  const over = (s, a, slack) => s.x0 < a.x1 - slack && s.x1 > a.x0 + slack;
  for (const f of [...L.SOLIDS.filter(s => s.kind !== 'void'), ...L.CRUMBLES]) {
    const bad = slates.find(s => s.z1 > .35 && over(s, f, .15) && s.y1 > f.y1 + .05 && s.y0 < f.y1 + 2);
    assert.ok(!bad, bad && `${where(bad)} stands before the floor ${f.x0}..${f.x1} at ${f.y1}`);
  }
  for (const p of L.SPIKES) {
    const bad = slates.find(s => s.z1 > -2 && over(s, p, .15) && s.y1 > p.y);
    assert.ok(!bad, bad && `${where(bad)} hangs over the pit ${p.x0}..${p.x1}`);
  }
});
