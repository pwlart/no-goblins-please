// The office behind the turning door and the lift attendant's cabin (sim/office.js, sim/cabin.js), and the fifteen coins in them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, step } from '../src/sim/sim.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { K, solve } from './late-staff.mjs';

const L = LEVELS.cemetery, F = L.OFFICE, R = L.CABIN.room;
const keep = o => ({ ...newKeep(), ...o });
function place(G, x, y, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, on: null, build: 0, inv: 9, freeze: 0, dead: 0, f, coyote: 0, buf: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
}
function at(x, y, check, k = keep()) { const G = create({ check, keep: k }); G.en = []; G.form.st = 'done'; place(G, x, y); return G; }
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) { step(G, K(typeof inp === 'function' ? inp(i) : inp)); seen.push(...G.ev.map(e => ({ ...e }))); } return seen; };
const turns = seen => seen.filter(e => e.type === 'turn').map(e => e.n);
const toss = (G, k = { d: true }) => run(G, 60, i => (i < 4 ? { ...k, throw: true } : {}));
const boards = G => G.solids.find(s => s.egg === 'boards');
const inCoins = (x0, x1, y0, y1) => L.COINS.filter(c => c.x > x0 && c.x < x1 && c.y > y0 && c.y < y1);

test('fifteen coins have gone out of sight, ten into the office and five into the cabin, ids kept and none twice', () => {
  assert.equal(L.COINS.length, 99);
  assert.equal(new Set(L.COINS.map(c => c.id)).size, 99);
  assert.equal(inCoins(F.inside.x - 1, 572, 50, 52).length, 10);
  assert.equal(inCoins(R.x0, R.x1, R.y0, R.y1).length, 5);
  assert.ok(!L.COINS.some(c => c.y > 40 && Math.abs(c.x - 565) < 1), 'the counter of the next package has its place');
});

test('the door: only a head rolled low moves it, once rocks it, a second time soon after turns it', () => {
  for (const k of [{}, { u: true }]) { const G = at(325, 3, 5); assert.deepEqual(turns([...toss(G, k), ...toss(G, k)]), []); }
  const G = at(325, 3, 5);
  assert.deepEqual(turns(toss(G)), [1]);
  assert.ok(!G.half.turn && G.p.x < F.x);
  assert.deepEqual(turns(toss(G)), [2]);
  assert.ok(G.half.turn);
  const H = at(325, 3, 5); toss(H); run(H, 60 * F.again);
  assert.deepEqual(turns(toss(H)), [1], 'too late: it only rocks again');
});

test('pushing while it turns takes him in, against it from within takes him out; not pushing leaves him outside', () => {
  const G = at(325, 3, 5); toss(G); toss(G);
  const seen = run(G, 90, { r: true });
  assert.ok(seen.some(e => e.type === 'inside' && e.in) && G.p.y === F.inside.y, `${G.p.x},${G.p.y}`);
  run(G, 120, { l: true });
  assert.ok(G.p.y < 4 && G.p.x < F.x, `${G.p.x},${G.p.y}`);
  const H = at(325, 3, 5); toss(H); toss(H); run(H, 60 * 3); run(H, 90, { r: true });
  assert.ok(H.p.y === 3 && !H.half?.turn && H.s.st === 'home');
});

test('test mode on, off and a death in the middle of the door: nothing of it is left', () => {
  for (const n of [1, 2]) for (const how of ['on', 'off', 'death']) {
    const G = at(325, 3, 5); for (let i = 0; i < n; i++) toss(G);
    assert.ok(n === 1 ? G.half.stone : G.half.turn);
    if (how === 'death') { G.p.dead = .01; run(G, 200); } else { setGod(G, true); if (how === 'off') { run(G, 30); setGod(G, false); } }
    assert.ok(!G.half?.stone && !G.half?.turn && !G.half?.out, `${n} ${how}`);
    run(G, 200); assert.ok(!G.p.dead && G.p.y < 40, `${n} ${how}`);
  }
});

test('test mode in the office does not give the chain', () => {
  const G = at(565, 50, 5); run(G, 5); setGod(G, true); run(G, 30); setGod(G, false); run(G, 60);
  assert.equal(G.keep.chain, false); assert.ok(!G.p.dead && G.p.y === 50);
});

test('the boards hold without the boot', () => {
  const G = at(217.2, 4.2, 3); G.lifts = []; G.solids.push({ x0: 215.9, x1: 219, y0: 3.9, y1: 4.2, kind: 'ledge' });
  for (let i = 0; i < 4; i++) { G.p.f = -1; toss(G); toss(G, {}); }
  assert.ok(!boards(G).off && !G.keep.eggs.includes('boards'));
});

test('boards broken in the test mode are whole again after it, found ones stay open, also after a reload', () => {
  for (const eggs of [[], ['boards']]) {
    const G = at(218, 3, 3, keep({ eggs, perks: ['boot'], given: ['shoe'] }));
    setGod(G, true); boards(G).off = true; setGod(G, false);
    assert.equal(boards(G).off, eggs.length > 0, `${eggs}`);
  }
  const k = unpack(pack(keep({ check: 3, eggs: ['boards', 'office'], coins: ['coin-purse-5'] }))), G = create({ check: k.check, keep: k });
  assert.ok(boards(G).off); run(G, 60); assert.ok(!G.p.dead && boards(G).off);
});

test('who gets into the cabin has found it and wears gold', () => {
  const G = at(213.6, 4.2, 3); boards(G).off = true; G.p.armour = 0; run(G, 2);
  assert.ok(G.keep.eggs.includes('boards')); assert.equal(G.p.armour, 2); assert.ok(G.keep.perks.includes('gold'));
});

test('with the boards whole, neither throws nor the magnet get a coin out of the cabin', () => {
  const inside = inCoins(R.x0, R.x1, R.y0, R.y1).map(c => c.id), spots = [[216.3, 4.2], [217, 4.2], [216.3, 3], [216.3, 6], [215.7, 7.2], [213.5, 7.2], [212, 7.2], [211.4, 3], [213.5, 1.6], [216.3, 2]];
  for (const [x, y] of spots) for (const f of [-1, 1]) for (const k of [{}, { u: true }, { d: true }]) {
    const G = at(x, y, 3, keep({ perks: ['magnet'] })); G.lifts = []; G.p.f = f;
    G.solids.push({ x0: x - .35, x1: x + .35, y0: y - .2, y1: y, kind: 'ledge' });
    toss(G, k); run(G, 40);
    assert.ok(!G.keep.coins.some(id => inside.includes(id)), `${x},${y} ${f} ${JSON.stringify(k)}`);
  }
});

test('a save from before the move goes on at every lantern, its coins taken stay taken', () => {
  for (const file of ['./save-2a.json', './save-works.json']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8').trim(), old = unpack(text), coins = old.coins.length;
    for (let check = 0; check < LEVELS[old.area].CHECK.length; check++) {
      const k = unpack(text), G = create({ area: k.area, check, keep: k }); run(G, 90);
      assert.ok(!G.p.dead, `${file} ${check}`); assert.ok(G.keep.coins.length >= coins);
    }
  }
});

test('by a late hand: into the office and out, with the boot into the cabin, with and without the chain', () => {
  for (const id of ['office', 'cabin']) for (const chain of [false, true]) { const r = solve(id, chain, 40, 2); assert.equal(r.ok, 2, `${id} ${chain} ${JSON.stringify(r.why)}`); }
});
