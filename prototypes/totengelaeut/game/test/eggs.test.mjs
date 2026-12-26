import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step } from '../src/sim/sim.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { lying } from '../src/sim/collect.js';
import { setGod } from '../src/sim/spot.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const AREA = {
  id: 'eggs', SOLIDS: [{ x0: -60, x1: 60, y0: -2, y1: 0, kind: 'stone' }], CHECK: [{ x: -30, y: 0 }],
  EGGS: [
    { id: 'tomb', k: 'step', x: 0, y: 0, w: 1.25, n: 3 },
    { id: 'riser', k: 'visit', x: 10, y: 0, w: 1, n: 1, gives: { k: 'coin', id: 'riser-coin', x: 14, y: .7 } },
    { id: 'cock', k: 'hit', x: 20, y: 4, w: .8, n: 1, gives: { k: 'tooth', id: 'tooth-3', x: 25, y: .7 } },
    { id: 'door', k: 'visit', x: -10, y: 0, w: 1, n: 2 },
  ],
};
function place(G, x, f = 1) {
  Object.assign(G.p, { x, y: 0, base: 0, vx: 0, vy: 0, ground: true, build: 0, inv: 0, freeze: 0, f });
  Object.assign(G.s, { st: 'home', x, y: 1.3, vx: 0, vy: 0, idle: 0 });
}
function at(x, keep) { const G = create({ area: AREA, keep }); G.en = []; place(G, x); return G; }
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); return seen; };
const of = (seen, type) => seen.filter(e => e.type === type);
const kill = G => { G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; run(G, 200); };
const hop = G => run(G, 80, i => ({ jump: i < 30 }));
// Each of the three tried once: from a fresh start at its place, and how to set it off.
const step3 = G => { place(G, 0); return [...hop(G), ...hop(G), ...hop(G)]; };
const visit = G => { place(G, 10.5); return run(G, 5); };
const hit = G => { place(G, 18); return run(G, 200, i => ({ u: true, throw: i < 2 })); };

test('step counts landings on its spot', () => {
  const G = at(0);
  assert.equal(of([...hop(G), ...hop(G)], 'egg').length, 0);
  place(G, 3); assert.equal(of(hop(G), 'egg').length, 0, 'a landing beside it');
  place(G, -3); assert.equal(of(run(G, 90, { r: true }), 'egg').length, 0, 'walking over it');
  place(G, .5);
  assert.deepEqual(of(hop(G), 'egg'), [{ type: 'egg', x: 0, y: 0, id: 'tomb', gives: undefined }]);
  assert.deepEqual(G.keep.eggs, ['tomb']);
});

test('visit needs the hero within w, and counts visits, not ticks', () => {
  const G = at(12);
  assert.equal(of(run(G, 30), 'egg').length, 0);
  place(G, 10.9);
  const seen = run(G, 30);
  assert.deepEqual(of(seen, 'egg').map(e => [e.id, e.gives]), [['riser', AREA.EGGS[1].gives]]);
  place(G, -10); assert.equal(of(run(G, 90), 'egg').length, 0, 'one long visit is one');
  place(G, -5); run(G, 2); place(G, -10);
  assert.deepEqual(of(run(G, 2), 'egg').map(e => e.id), ['door']);
});

test('hit needs a flying skull within w', () => {
  const G = at(7);
  // Its straight way home runs right through the cock.
  Object.assign(G.s, { st: 'back', x: 30, y: 6.08, idle: 0 });
  assert.equal(of(run(G, 90), 'egg').length, 0, 'a recalled one does not count');
  assert.deepEqual(of(hit(G), 'egg').map(e => e.id), ['cock']);
});

for (const [name, id, go] of [['step', 'tomb', step3], ['visit', 'riser', visit], ['hit', 'cock', hit]]) {
  test(`${name}: fires once, survives a death and a load, and does nothing on a second try`, () => {
    const G = at(30);
    assert.deepEqual(of(go(G), 'egg').map(e => e.id), [id]);
    kill(G);
    assert.deepEqual(G.keep.eggs, [id]);
    assert.equal(of(go(G), 'egg').length, 0);
    const H = at(30, unpack(pack(G.keep)));
    assert.equal(of(go(H), 'egg').length, 0);
    assert.deepEqual(H.keep.eggs, [id]);
  });
}

test('a given coin lies at its place until it is picked up there', () => {
  const G = at(30);
  assert.deepEqual(lying(G).coins, [], 'not before the egg');
  place(G, 14); assert.equal(of(run(G, 5), 'coin').length, 0);
  visit(G);
  assert.deepEqual(lying(G).coins, [AREA.EGGS[1].gives]);
  assert.deepEqual(G.keep.coins, []);
  kill(G);
  const H = at(14, unpack(pack(G.keep)));
  assert.deepEqual(lying(H).coins.map(c => c.id), ['riser-coin'], 'still there after loading');
  assert.deepEqual(of(run(H, 5), 'coin').map(e => e.id), ['riser-coin']);
  assert.deepEqual([H.keep.coins, lying(H).coins], [['riser-coin'], []]);
  kill(H); place(H, 14); assert.equal(of(run(H, 5), 'coin').length, 0);
});

test('a given tooth is picked up like any other', () => {
  const G = at(30); hit(G);
  assert.deepEqual(lying(G).teeth, [AREA.EGGS[2].gives]);
  place(G, 25);
  assert.deepEqual(of(run(G, 5), 'tooth'), [{ type: 'tooth', x: 25, y: .7, id: 'tooth-3' }]);
  assert.deepEqual([G.teeth, G.keep.teeth, lying(G).teeth], [['tooth-3'], ['tooth-3'], []]);
});

test('an egg found in god mode does not reach the save', () => {
  const keep = newKeep(), G = at(30, keep);
  setGod(G, true);
  visit(G); place(G, 14); run(G, 5);
  assert.deepEqual([G.keep.eggs, G.keep.coins], [['riser'], ['riser-coin']]);
  assert.deepEqual(keep, newKeep());
});

test('a kind the game does not know is left alone', () => {
  const G = create({ area: { ...AREA, EGGS: [{ id: 'x', k: 'sing', x: 0, y: 0, w: 5, n: 1 }] } });
  assert.equal(of(run(G, 30), 'egg').length, 0);
});

test('landings made in god mode are not finished in the real run', () => {
  const keep = newKeep(), G = at(0, keep);
  setGod(G, true); hop(G); hop(G); setGod(G, false); place(G, 0);
  assert.equal(of(hop(G), 'egg').length, 0);
  assert.deepEqual(keep.eggs, []);
  assert.deepEqual(of([...hop(G), ...hop(G)], 'egg').map(e => e.id), ['tomb']);
});

test('nothing counts for one who lies in pieces, nor on the end card', () => {
  for (const o of [{ dead: 2 }, {}]) {
    const G = at(30);
    Object.assign(G.p, { x: 10, ...o });
    if (!o.dead) G.phase = 'end';
    assert.equal(of(run(G, 5), 'egg').length, 0);
    assert.deepEqual(G.keep.eggs, []);
  }
});

test('a landing below the thing does not count', () => {
  const G = create({ area: { ...AREA, EGGS: [{ id: 'roof', k: 'step', x: 0, y: 3, w: 1.25, n: 1 }] } });
  place(G, 0);
  const seen = hop(G);
  assert.ok(of(seen, 'land').length, 'it did land');
  assert.equal(of(seen, 'egg').length, 0);
});
