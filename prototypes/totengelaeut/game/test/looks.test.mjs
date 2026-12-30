// The look ideas of 2026-12-30: rings that hang from something, marks that stay, soft bodies, water, colour sliders.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOUNTS, createMounts } from '../src/view/mounts.js';
import { MOST, createMarks } from '../src/view/marks.js';
import { stretch } from '../src/view/actors.js';
import { SLIDERS, text } from '../src/look.js';
import { LOOK, POOLS, fsFinal, fsMain, fsWater, lean } from '../src/render/shaders.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { newKeep } from '../src/sim/keep.js';

const OWN = ['over-cock', 'over-roof', 'over-purse']; // these hang from something the level has anyway
const A = { ids: { fist: 7 }, size: { fist: [1, 1, 1] }, has: () => false };
const finite = (m, d) => { assert.equal(d.length, 16); assert.ok(d.every(Number.isFinite), `${d}`); };

test('every ring in the cemetery hangs from something, and nothing carries a ring that is not there', () => {
  const ids = LEVELS.cemetery.RINGS.map(r => r.id);
  for (const id of ids) assert.ok(MOUNTS[id] || OWN.includes(id), `${id} floats`);
  for (const id of Object.keys(MOUNTS)) assert.ok(ids.includes(id), id);
});
test('a mount is drawn next to its ring, nods under his weight and leaves the ring alone', () => {
  const G = { L: LEVELS.cemetery, s: { st: 'home' }, keep: newKeep() }, before = JSON.stringify(G.L.RINGS);
  for (const r of G.L.RINGS.filter(r => MOUNTS[r.id])) {
    const draw = createMounts(A), shot = (s, t) => { const got = []; draw({ ...G, s }, { t, near: (x, y) => x === r.x && y === r.y, add: (m, d) => { finite(m, d); got.push([...d]); } }); return got; };
    const free = shot({ st: 'home' }, 0); assert.ok(free.length > 1, r.id); assert.ok(free.some(d => Math.hypot(d[0] - r.x, d[1] - r.y) < .9), `${r.id} is not reached`);
    let held; for (let i = 1; i < 20; i++) held = shot({ st: 'bite', ring: r }, i * .05);
    if (MOUNTS[r.id].kind !== 'chain') assert.notDeepEqual(held, free, r.id);
  }
  assert.equal(JSON.stringify(G.L.RINGS), before);
});
test('stretching keeps the volume and moves nothing at rest', () => {
  const d = [1, 2, 0, 3, 0, 0, 0, 1, .5, .5, .5, 0, 1, 1, 1, 0]; let got; const sink = (m, v) => { got = v; };
  assert.equal(stretch(sink, [1, 1, 0], [1, 0, 0], 0), sink);
  for (const k of [-.3, .12]) { stretch(sink, [1, 1, 0], [0, 1, 0], k)(0, d); finite(0, got); assert.ok(Math.abs(got[8] * got[9] * got[10] - .125) < .002); assert.ok(Math.abs(got[1] - (1 + 1 + k)) < 1e-9); }
  assert.equal(d[1], 2);
});
test('marks stay on still ground only, are few, and are gone with the area', () => {
  const G = { L: { SOLIDS: [{ x0: 0, x1: 50, y0: -2, y1: 0, kind: 'stone' }, { x0: 60, x1: 70, y0: -2, y1: 0, kind: 'grate', door: 'a' }, { x0: 80, x1: 81, y0: 0, y1: 9, kind: 'tomb' }] } }, m = createMarks(() => .5), all = () => { const got = []; m.draw((_, d) => { finite(_, d); got.push(d); }, () => true); return got; };
  assert.ok(m.blot(G, 5, 0, 0, .1)); assert.ok(!m.blot(G, 65, 0, 0, .1)); assert.ok(!m.blot(G, 55, 0, 0, .1)); assert.ok(all().length >= 3 && all().length <= 5);
  assert.ok(!m.strike(G, 9, .3, 3, .3, 1), 'a gentle knock'); assert.ok(m.strike(G, 9, .3, 14, .3, 1)); assert.ok(!m.strike(G, 9, .3, 14, .3, 1.02)); assert.ok(m.strike(G, 79.7, 4, 14, .3, 2)); assert.ok(!m.strike(G, 30, 6, 14, .3, 3), 'in the air');
  for (let i = 0; i < 300; i++) m.blot(G, 5 + i % 40, 0, 0, .1); assert.equal(m.count, MOST); m.update(2); assert.equal(all().length, MOST); m.clear(); assert.equal(all().length, 0);
});
test('the picture has the look the sliders start with, and every slider reaches it', () => {
  assert.deepEqual(SLIDERS.map(s => s[0]).sort(), Object.keys(LOOK).sort());
  for (const [n, min, max] of SLIDERS) assert.ok(LOOK[n] > min && LOOK[n] < max, n); assert.match(text(LOOK), /exposure: 1\.18, saturation: 1\.06/);
  for (const u of ['uEx', 'uVi', 'uBl', 'uSa', 'uCo', 'uWm']) assert.ok(fsFinal.split(u).length > 2, u);
});
test('water throws its light in both sets of shaders', () => { for (const s of [fsMain, lean(fsMain)]) assert.match(s, new RegExp(`uPool\\[${POOLS}\\]`)); assert.match(fsWater, /mirror\(/); });
