// The roofs over the cemetery (sim/roofs.js): the basket up, the way over the tiles, the wage, and the basket down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step } from '../src/sim/sim.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { TILE } from '../src/sim/roofs.js';
import { K, solve, naive, NAIVE } from './late-staff.mjs';

const L = LEVELS.cemetery, F = L.ROOFTOPS, [UP, FIRST, LAST] = F.baskets, NICHE = L.DEEP.niche;
const keep = o => ({ ...newKeep(), eggs: ['board'], ...o });
function place(G, x, y, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, on: null, build: 0, inv: 9, freeze: 0, dead: 0, f, coyote: 0, buf: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
}
function at(x, y, check = 2, k = keep()) { const G = create({ check, keep: k }); G.en = []; G.form.st = 'done'; place(G, x, y); return G; }
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) { step(G, K(typeof inp === 'function' ? inp(i) : inp)); seen.push(...G.ev.map(e => ({ ...e }))); } return seen; };
const of = (seen, type) => seen.filter(e => e.type === type);
const tiles = G => G.solids.filter(s => s.tile);

test('the basket takes him up, and down again when he holds down on a chimney', () => {
  const G = at(UP.x, UP.y), up = run(G, 60);
  assert.equal(of(up, 'basket').length, 1); assert.ok(G.p.y > 55);
  run(G, 30);
  run(G, 200, { d: true });
  assert.ok(G.p.y < 5 && Math.abs(G.p.x - UP.x) < 1, `${G.p.x},${G.p.y}`);
  for (const b of [FIRST, LAST]) { const H = at(b.x + (b === FIRST ? 13.4 : 4), b.y); run(H, 200, { d: true }); assert.ok(H.p.y < 5, `from ${b.y}`); }
});

test('let down with down still held he stays down', () => {
  const G = at(118.8, 60), seen = run(G, 600, { d: true });
  assert.equal(of(seen, 'basket').length, 1); assert.ok(G.p.y < 5);
});

test('passing the basket at a run does nothing', () => {
  const G = at(150, 1.2), seen = run(G, 200, { r: true });
  assert.equal(of(seen, 'basket').length, 0); assert.ok(G.p.y < 40);
});

test('the basket and the niche with the armour live on one roof', () => {
  const G = at(NICHE.x, NICHE.y); G.p.armour = 0;
  const seen = run(G, 30);
  assert.equal(of(seen, 'niche').length, 1); assert.equal(G.p.armour, 1); assert.equal(of(seen, 'basket').length, 0);
  place(G, UP.x, UP.y);
  assert.equal(of(run(G, 60), 'basket').length, 1); assert.ok(G.p.y > 55);
});

test('a tile gives way under him with his head on and comes back', () => {
  const G = at(FIRST.x + 3, FIRST.y); run(G, 5); const t = tiles(G)[0];
  place(G, (t.x0 + t.x1) / 2, t.y1); run(G, Math.ceil(60 * TILE.bear) + 3);
  assert.ok(t.off);
  run(G, 60 * 8);
  assert.ok(!t.off && !G.p.dead && G.p.y > 55, `${G.p.x},${G.p.y}`);
});

test('a fall off the roofs puts him back on the last chimney, never dead', () => {
  const G = at(FIRST.x, FIRST.y); run(G, 10);
  const seen = run(G, 60 * 10, { r: true });
  assert.ok(of(seen, 'shroud').length >= 1); assert.ok(!G.p.dead && G.p.y > 55, `${G.p.y}`);
});

test('the wage: gold once a visit for whoever gets to the end of the way', () => {
  const G = at(F.wage.x, F.wage.y); G.p.armour = 0;
  const seen = run(G, 90);
  assert.equal(of(seen, 'wage').length, 1); assert.equal(G.p.armour, 2); assert.ok(G.keep.eggs.includes('roofer'));
});

test('test mode on, off and a death in the middle of the roofs: nothing of it is left, and no chain', () => {
  for (const how of ['on', 'off', 'death']) {
    const G = at(FIRST.x, FIRST.y); run(G, 10); const t = tiles(G)[0]; t.off = true;
    assert.ok(G.half.roof);
    if (how === 'death') { G.p.dead = .01; run(G, 200); } else { setGod(G, true); if (how === 'off') { run(G, 30); setGod(G, false); } }
    if (how === 'on') assert.ok(!G.half?.roof);
    assert.ok(tiles(G).every(s => !s.off), how);
    run(G, 200); assert.ok(!G.p.dead, how); assert.equal(G.keep.chain, false);
  }
});

test('test mode never takes a tile for a safe spot', () => {
  const G = at(FIRST.x, FIRST.y), t = tiles(G)[0];
  place(G, (t.x0 + t.x1) / 2, t.y1); run(G, 2); setGod(G, true);
  assert.ok(Math.abs(G.god.y - t.y1) > .05 || !tiles(G).some(s => G.god.x > s.x0 && G.god.x < s.x1 && Math.abs(s.y1 - G.god.y) < .05), `${G.god.x},${G.god.y}`);
});

test('a reload with the eggs of the roofs goes on', () => {
  const k = unpack(pack(keep({ check: 2, eggs: ['board', 'roofer'] }))), G = create({ check: k.check, keep: k });
  run(G, 90); assert.ok(!G.p.dead && G.p.y < 40);
});

test('who does not use his head gets no further than the third chimney', () => {
  for (const name in NAIVE) { const r = naive(name); assert.ok(r.far < 137, `${name}: ${r.far}`); }
});

test('by a late hand: up, over the tiles to the wage and down, with and without the chain', () => {
  for (const id of ['basket', 'roofs']) for (const chain of [false, true]) { const r = solve(id, chain, 40, 2); assert.equal(r.ok, 2, `${id} ${chain} ${JSON.stringify(r.why)}`); }
});
