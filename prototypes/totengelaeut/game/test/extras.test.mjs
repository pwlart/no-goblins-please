// The extras of the quarter need no mesh of their own after the lettering has been made: a mesh made inside a picture
// has no list in it, and the first picture near such a thing fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createExtras, loadExtras, sackMesh } from '../src/view/extras.js';
import { create } from '../src/sim/sim.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { newKeep } from '../src/sim/keep.js';

const stub = () => new Proxy({}, { get: (o, k) => k === 'measureText' ? () => ({ width: 100 }) : o[k] ?? (() => {}), set: (o, k, v) => (o[k] = v, true) });

test('at every checkpoint of the quarter every mesh the extras draw was made before the picture', t => {
  globalThis.document = { createElement: () => ({ getContext: stub }) }; t.after(() => { delete globalThis.document; });
  let meshes = 6, painting = false; const names = {};
  const R = { addModel: name => { assert.ok(!painting, `${name} made inside a picture`); return names[name] ??= meshes++; } };
  const A = { ids: {}, has: () => false };
  loadExtras(R, A);
  for (const n of ['sack', 'q_epi1', 'q_epi2', 'q_epi3', 'q_epi4', 'q_slate0', 'q_slate1', 'q_slate2']) assert.ok(A.ids[n] !== undefined, n);
  const extras = createExtras(A), near = new Set();
  for (let check = 0; check < LEVELS.quarter.CHECK.length; check++) {
    const G = create({ area: 'quarter', check, keep: { ...newKeep(), area: 'quarter' } }), L = Array.from({ length: meshes }, () => []);
    painting = true;
    extras.update(G, 1 / 60);
    extras.draw(G, { add: (m, d) => { assert.ok(L[m], `no list for mesh ${m} at checkpoint ${check}`); L[m].push(...d); if (m >= 6) near.add(m); }, late: () => {}, P: [], lights: [], near: x => Math.abs(x - G.p.x) < 60 });
    painting = false;
  }
  assert.ok(near.size >= 4, 'stones and the slate came into view on the way');
});

test('the sack is a closed, sound mesh', () => {
  const g = sackMesh(), n = g.position.length / 3;
  assert.equal(g.normal.length, n * 3); assert.equal(g.uv.length, n * 2);
  assert.ok(g.index.every(i => i < n));
  for (let i = 0; i < n; i++) { assert.ok(Math.abs(Math.hypot(g.normal[i * 3], g.normal[i * 3 + 1], g.normal[i * 3 + 2]) - 1) < 1e-5); assert.ok(g.position[i * 3 + 1] >= 0 && g.position[i * 3 + 1] < 1.6); }
  assert.ok(g.uv.every(u => u >= 0 && u <= 1));
});
