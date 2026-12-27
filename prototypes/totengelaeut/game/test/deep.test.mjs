// The big tomb that shuts behind him and the board that comes out of the wall (sim/deep.js), in the cemetery itself.
import { secrets as countSecrets } from '../src/sim/collect.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, travel } from '../src/sim/sim.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { lying } from '../src/sim/collect.js';
import { setGod } from '../src/sim/spot.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { flood, traps } from './flood.mjs';
import { trial } from './late-deep.mjs';

const L = LEVELS.cemetery, { tomb: T, gutter: GUT, niche: NICHE } = L.DEEP;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const UNDER = L.COINS.filter(c => c.under === 'tenant');

function place(G, x, y = 0, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 9, freeze: 0, f, coyote: 0, buf: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
}
function at(x, y = 0, { keep, f, foes } = {}) { const G = create({ keep }); if (!foes) G.en = []; place(G, x, y, f); return G; }
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); return seen; };
const of = (seen, type) => seen.filter(e => e.type === type);
const solid = (G, key) => G.solids.find(s => s.tomb === key || key === 'tide' && s.tide);
const shut = G => !solid(G, 'door').off;
const kill = G => { G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; return run(G, 200); };
// In through the doorway until the door has fallen shut.
function enter(o) {
  const G = at(75, 0, o), seen = run(G, 30, { r: true });
  for (let i = 0; i < 60 && !of(seen, 'shut').length; i++) seen.push(...tick(G, { r: true }));
  assert.ok(of(seen, 'shut').length && shut(G), 'the door does not shut');
  run(G, 20);
  return G;
}
// Down and the button from where he stands, facing f.
function low(G, f = G.p.f) { G.p.f = f; const seen = run(G, 6, { d: true, throw: true }); seen.push(...run(G, 120)); return seen; }

test('the big tomb is hollow, with the same outline and the same top', () => {
  const G = at(75);
  assert.ok(G.L.SOLIDS.some(s => s.x0 === 77 && s.x1 === 84 && s.y0 === 0 && s.hollow), 'the block is still there to draw');
  const hard = (x, y) => G.solids.some(s => !s.off && x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1);
  for (const [x, y, is] of [[80, 1, false], [80, 3.5, false], [77.3, 1, false], [80, 3.7, true], [80, 8.5, true], [83.7, 1, true], [77.3, 3, true], [80, 8.7, false]]) assert.equal(hard(x, y), is, `${x},${y}`);
});

test('the door falls shut behind him only once he is wholly inside, never on him', () => {
  const G = at(75);
  for (let i = 0; i < 90; i++) {
    const ev = tick(G, { r: true });
    if (of(ev, 'shut').length) { assert.ok(G.p.x - G.p.w > T.room.x0, `${G.p.x}`); assert.deepEqual(ev.filter(e => e.type === 'tip').length, 1); break; }
    assert.ok(!shut(G));
  }
  assert.ok(shut(G));
});

test('shut in, pushing against the door does not open it', () => {
  const G = enter(), seen = run(G, 240, i => ({ l: true, jump: i % 60 < 20 }));
  assert.ok(shut(G) && G.p.x > T.room.x0, `${G.p.x}`);
  assert.equal(of(seen, 'shut').length, 0);
});

test('standing in the doorway, the door never shuts', () => {
  for (const x of [76.8, 77.2, 77.6, 77.9]) {
    const G = at(75); place(G, x);
    assert.equal(of(run(G, 120), 'shut').length, 0, `at ${x}`);
  }
});

test('a head left outside does not get shut out: it comes home through the door', () => {
  const H = at(78.5); Object.assign(H.s, { st: 'fly', x: 72, y: .3, vx: 0, vy: 0, idle: 0, low: false });
  H.half = { tomb: { came: true } };
  const seen = run(H, 300);
  assert.equal(of(seen, 'shut').length, 1);
  assert.equal(H.s.st, 'home');
});

test('a low throw from anywhere in the room reaches the lever: coffin up, door open, the tenant found, for good', () => {
  for (const chain of [false, true]) for (const boot of [false, true]) for (const x of [78, 79, 80, 80.8]) for (const f of [1, -1]) {
    const G = enter(); G.keep.chain = chain; if (boot) G.keep.perks.push('boot');
    place(G, x);
    const seen = low(G, f); if (!G.keep.eggs.includes('tenant')) seen.push(...low(G, 1));
    const is = `from ${x} facing ${f}, chain ${chain}, boot ${boot}`;
    assert.ok(G.keep.eggs.includes('tenant'), is);
    assert.deepEqual([of(seen, 'latch').length, of(seen, 'free').length, of(seen, 'egg').filter(e => e.id === 'tenant').length], [1, 1, 1], is);
    assert.ok(solid(G, 'door').off && solid(G, 'lid').off, is);
    assert.equal(of(run(G, 240, i => ({ r: i % 60 < 30, l: i % 60 >= 30 })), 'shut').length, 0, is);
  }
});

test('no other throw opens it before the mercy', () => {
  const G = enter(), seen = [];
  for (let n = 0; n < 38 * 60; n += 80) {
    place(G, 78 + (n % 7) * .4, 0, n % 160 < 80 ? 1 : -1);
    const up = n % 240 < 80;
    seen.push(...run(G, 80, i => ({ u: up && i < 5, throw: i < 5, jump: n % 320 < 80 && i < 20 })));
  }
  assert.deepEqual([of(seen, 'latch').length, of(seen, 'mercy').length, shut(G), G.keep.eggs.includes('tenant')], [0, 0, true, false]);
});

test('after 40 s the lid lifts a little and an ordinary throw does it', () => {
  const G = enter(), seen = run(G, 40 * 60);
  assert.equal(of(seen, 'mercy').length, 1);
  assert.ok(shut(G));
  place(G, 80); seen.push(...run(G, 120, i => ({ throw: i < 5 })));
  assert.ok(G.keep.eggs.includes('tenant') && !shut(G));
});

test('20 s later the door opens by itself, without the find; he walks out and it can happen again', () => {
  const G = enter(), seen = run(G, 59 * 60);
  assert.ok(shut(G));
  seen.push(...run(G, 90));
  assert.ok(!shut(G) && of(seen, 'free')[0]?.self);
  assert.equal(of(run(G, 300), 'shut').length, 0, 'not shut again while he is inside');
  run(G, 90, { l: true });
  assert.ok(G.p.x < 76);
  assert.ok(solid(G, 'lid').off && !G.keep.eggs.includes('tenant'));
  assert.equal(of(run(G, 90, { r: true }), 'shut').length, 1);
});

test('it always opens again: death', () => {
  const G = enter(); kill(G);
  assert.ok(G.deaths === 1 && !shut(G) && solid(G, 'lid').off);
  assert.ok(G.p.x < T.room.x0 - 1, 'he comes back outside');
});

test('it always opens again: test mode on or off, and no trace of what it did', () => {
  for (const off of [false, true]) {
    const G = enter();
    setGod(G, true); assert.ok(!shut(G) && solid(G, 'lid').off);
    if (off) { setGod(G, false); assert.ok(!shut(G) && solid(G, 'lid').off); }
  }
  const G = at(75); setGod(G, true); run(G, 60, { r: true }); assert.ok(shut(G));
  low(G, 1); assert.ok(G.keep.eggs.includes('tenant'));
  setGod(G, false);
  assert.ok(!G.keep.eggs.includes('tenant') && !G.half?.tomb?.shut && !shut(G));
});

test('it always opens again: reload, and a coffin post that carries him off', () => {
  const G = enter(), H = create({ keep: unpack(pack(G.keep)), check: G.check });
  assert.ok(!shut(H) && solid(H, 'lid').off);
  travel(G, { to: 'start' }); run(G, 2);
  assert.ok(!shut(G) && solid(G, 'lid').off);
});

test('found once, the tomb stays open in every later game', () => {
  const G = enter(); low(G, 1);
  const keep = unpack(pack(G.keep)), H = at(75, 0, { keep });
  assert.equal(of(run(H, 90, { r: true }), 'shut').length, 0);
  assert.ok(solid(H, 'lid').off && !shut(H));
});

test('foes stay out: whatever got in is put outside the door', () => {
  const G = enter();
  G.en = [{ k: 'beetle', x: 79, y: 0, hx: 79, hy: 0, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 1, live: true, stun: 0, w: .42, h: .7 }];
  const seen = run(G, 30);
  assert.equal(of(seen, 'hurt').length, 0);
  assert.ok(G.en[0].x + G.en[0].w < T.room.x0 - .5, `${G.en[0].x}`);
});

test('five coins of the 100 lie under the coffin, ids kept, and none can be had before the tenant', () => {
  assert.equal(L.COINS.length + L.EGGS.filter(e => e.gives?.k === 'coin').length, 100);
  assert.deepEqual(UNDER.map(c => c.id).sort(), ['coin-pit-1', 'coin-pit-2', 'coin-pit-3', 'coin-pit-4', 'coin-step-4']);
  for (const c of UNDER) assert.ok(c.x > T.lid.x0 + .3 && c.x < T.room.x1 && c.y < T.lid.y0, c.id);
  // By walking and jumping about, by the head, by the magnet.
  const G = enter(); G.keep.perks.push('magnet');
  for (const c of UNDER) { Object.assign(G.s, { st: 'fly', x: c.x, y: c.y, vx: 0, vy: 0, idle: 0, low: false }); tick(G); }
  place(G, 80.9); run(G, 400, i => ({ r: true, jump: i % 50 < 25 }));
  assert.deepEqual(G.keep.coins, []);
});

test('once the coffin is up they can be picked up, and an old save that has them finds none', () => {
  const G = enter(); low(G, 1); place(G, 80.5); run(G, 60, { r: true });
  assert.deepEqual(UNDER.filter(c => !G.keep.coins.includes(c.id)), []);
  const H = at(80, 0, { keep: unpack(pack(G.keep)) });
  assert.equal(lying(H).coins.filter(c => c.under).length, 0);
});

// ---- the water and the board
const EDGE = 126.5;
// A flat throw from x, and time until the head is home again.
function flat(G, x = EDGE, o = {}) { place(G, x); const seen = run(G, 4, { throw: true, ...o }); for (let i = 0; i < 400 && G.s.st !== 'home'; i++) seen.push(...tick(G)); return seen; }
// Two knocks, up to the tick the water begins to run.
function turned() {
  const G = at(EDGE), seen = flat(G); place(G, EDGE); seen.push(...run(G, 3, { throw: true }));
  for (let i = 0; i < 90 && !G.half?.tide; i++) seen.push(...tick(G));
  assert.ok(G.half.tide);
  return { G, seen };
}
const board = G => solid(G, 'tide');

test('a flat throw along the top rocks the gutter, a second one turns it, and the head flies on as before', () => {
  const G = at(EDGE), one = flat(G);
  assert.deepEqual(of(one, 'gutter').map(e => e.n), [1]);
  assert.ok(board(G).off && !G.half.tide);
  const H = at(EDGE); H.keep.eggs.push('board');
  const a = at(EDGE), seenA = [], seenH = [];
  for (let i = 0; i < 90; i++) { seenA.push([tick(a, { throw: i < 3 }), a.s.x, a.s.y]); seenH.push([tick(H, { throw: i < 3 }), H.s.x, H.s.y]); }
  assert.deepEqual(seenA.map(([, x, y]) => [x, y]), seenH.map(([, x, y]) => [x, y]));
  const two = flat(G);
  assert.deepEqual(of(two, 'gutter').map(e => e.n), [2]);
});

test('it reaches the gutter from anywhere within 2.5 m of the edge, standing or running', () => {
  for (const x of [124.3, 125, 126, 126.9]) assert.equal(of(flat(at(x), x), 'gutter').length, 1, `from ${x}`);
  for (const at0 of [25, 35]) { const G = at(121); assert.equal(of(run(G, 90, i => ({ r: i < at0 + 5, throw: i >= at0 && i < at0 + 3 })), 'gutter').length, 1, `running, thrown after ${at0} ticks`); }
});

test('the water takes 4 s, the board comes out in the same measure and is found', () => {
  const G = at(EDGE); flat(G); place(G, EDGE);
  const seen = run(G, 3, { throw: true }); let n = 0, k = 0;
  while (!G.half?.tide && n++ < 60) seen.push(...tick(G));
  assert.ok(G.half.tide);
  for (n = 0; !G.keep.eggs.includes('board') && n < 400; n++) {
    seen.push(...tick(G));
    if (!G.half?.tide) break;
    assert.ok(G.half.tide.k >= k && G.half.tide.k <= 1); k = G.half.tide.k;
    assert.ok(Math.abs(board(G).x0 - (136 - 1.4 * k)) < 1e-9 && !board(G).off);
  }
  assert.ok(Math.abs(n / 60 - 4) < .05, `${n} ticks`);
  assert.deepEqual([of(seen, 'board').length, of(seen, 'egg').filter(e => e.id === 'board').length], [1, 1]);
  assert.deepEqual([board(G).x0, board(G).x1, board(G).y1, board(G).off], [134.6, 136, -.8, false]);
});

test('one flight counts once, and a knock that comes too late is a first one again', () => {
  const G = at(EDGE), seen = flat(G); seen.push(...run(G, 7 * 60), ...flat(G));
  assert.deepEqual(of(seen, 'gutter').map(e => e.n), [1, 1]);
  seen.push(...flat(G));
  assert.deepEqual(of(seen, 'gutter').map(e => e.n), [1, 1, 2]);
  const H = at(EDGE);
  Object.assign(H.s, { st: 'fly', x: GUT.x0 + .4, y: GUT.y0, vx: 0, vy: 0, idle: 0, low: false });
  const held = []; for (let i = 0; i < 30; i++) { Object.assign(H.s, { st: 'fly', x: GUT.x0 + .4, y: GUT.y0, vx: 0, vy: 0, idle: 0 }); held.push(...tick(H)); }
  assert.equal(of(held, 'gutter').length, 1);
});

test('death while the water runs forgets it; found, the board stays, also in a later game', () => {
  const { G } = turned(); run(G, 60); assert.ok(G.half.tide && !board(G).off);
  kill(G); assert.ok(board(G).off && !G.half?.tide && !G.keep.eggs.includes('board'));
  const { G: H } = turned(); run(H, 300); assert.ok(H.keep.eggs.includes('board'));
  kill(H); assert.ok(!board(H).off);
  const I = create({ keep: unpack(pack(H.keep)) });
  assert.ok(!board(I).off && board(I).x0 === 134.6);
  assert.equal(of(flat(I), 'gutter').length, 0);
});

test('the board never moves him while it comes out, wherever he waits', () => {
  for (const [x, y] of [[132, -3], [133.6, -4.5], [134.4, -4.5], [135.2, -4.5], [135.7, -4.5]]) {
    const { G } = turned(); place(G, x, y);
    run(G, 300);
    assert.deepEqual([G.p.x, G.p.y], [x, y], `at ${x},${y}`);
    assert.ok(G.keep.eggs.includes('board'));
  }
  // Dropped onto it while it grows he rides nothing: it only comes further out under him.
  const { G } = turned(); run(G, 150); place(G, 135.6, -.8); run(G, 150);
  assert.deepEqual([G.p.x, G.p.y], [135.6, -.8]);
});

test('with the chain, J from the edge goes to the gutter as long as it is not turned; Up + J still to the ring', () => {
  const chain = () => { const G = at(EDGE); G.keep.chain = true; Object.assign(G.p, { hang: false, onSkull: false, fling: false }); return G; };
  const G = chain(), seen = run(G, 60, i => ({ throw: i < 3 }));
  assert.equal(of(seen, 'gutter').length, 1);
  assert.equal(of(seen, 'bite').length, 0);
  const H = chain(), up = run(H, 60, i => ({ u: i < 3, throw: i < 3 }));
  assert.ok(of(up, 'bite').length && H.s.ring?.id === 'over-crypt', 'Up is the ring');
  const I = chain(); I.keep.eggs.push('board'); run(I, 2);
  assert.ok(of(run(I, 60, j => ({ throw: j < 3 })), 'bite').length, 'turned, the gutter claims no throw');
});

test('from the step onto the board and from the board onto the roof', () => {
  const G = at(132, -3); G.keep.eggs.push('board'); run(G, 2);
  run(G, 18, { jump: true, r: true }); run(G, 40, i => ({ r: G.p.x < 135, jump: i < 1 }));
  run(G, 30);
  assert.ok(Math.abs(G.p.y + .8) < .01, `on the board: ${G.p.x},${G.p.y}`);
  run(G, 60, i => ({ r: true, jump: i < 30 }));
  assert.ok(Math.abs(G.p.y - 1.2) < .01 && G.p.x > 136, `on the roof: ${G.p.x},${G.p.y}`);
});

test('the niche gives a layer to whoever has none, once a visit, and leaves the whole alone', () => {
  const G = at(NICHE.x, NICHE.y); G.p.armour = 1;
  assert.equal(of(run(G, 30), 'niche').length, 0);
  G.p.armour = 0;
  assert.equal(of(run(G, 30), 'niche').length, 1);
  assert.equal(G.p.armour, 1);
  G.p.armour = 0;
  assert.equal(of(run(G, 60), 'niche').length, 0, 'once');
  place(G, NICHE.x - 5, NICHE.y); G.p.armour = 0; run(G, 2); place(G, NICHE.x, NICHE.y);
  assert.equal(of(run(G, 30), 'niche').length, 1, 'a new visit');
});

test('the niche stands in nobody\'s way: he walks the roof past it', () => {
  const G = at(137, 1.2); run(G, 150, { r: true });
  assert.ok(G.p.x > 146 && Math.abs(G.p.y - 1.2) < .01, `${G.p.x},${G.p.y}`);
});

// Heights, gaps and traps by search (flood-deep.mjs has the cases, deep-table.mjs prints them all).
const search = async c => { const r = await flood(new URL(`flood-deep.mjs?${c}`, import.meta.url).href); return { ...r, at: [...r.nodes.values()], under: [...r.got].filter(id => UNDER.some(u => u.id === id)) }; };
const roof = r => r.at.filter(n => n.x > 135.7 && n.x < 199 && n.y > 1.19);

test('without board and chain the roof is out of reach', async () => {
  const r = await search('roof');
  assert.ok(r.at.length > 300);
  assert.equal(Math.max(...r.at.filter(n => n.x > 135.7).map(n => n.y)), -4.5);
});
test('with the board he gets onto the roof, and from board and roof there is always a way back up', async () => {
  const r = await search('board');
  assert.ok(roof(r).length > 100);
  assert.deepEqual(traps(r), []);
});
test('shut in, with and without chain and boot, every place has its way out, and the coffin keeps its coins until then', async () => {
  for (const c of ['tomb', 'tomb&chain&boot']) {
    const r = await search(c);
    assert.deepEqual([traps(r), r.under, r.at.every(n => n.x < T.room.x1)], [[], [], true], c);
  }
});
test('when the door has opened by itself no place in there is a trap, and the coins still lie under the coffin', async () => {
  const r = await search('open&chain&boot');
  assert.deepEqual([traps(r), r.under], [[], []]);
});

// By hand, with foes in place, the keys 0, 24 and 40 ticks late (late-deep.mjs prints the table).
for (const [name, what] of [['tomb', 'the tomb is solved'], ['clumsy', 'a hand that never throws low is out after 60 s'], ['water', 'the water is turned and the roof reached']]) {
  for (const late of [0, 24, 40]) test(`${what}, ${late} ticks late, 20 of 20`, () => {
    const bad = [];
    for (let i = 0; i < 20; i++) { const r = trial(name, late, i); if (!r.ok) bad.push(i); }
    assert.deepEqual(bad, []);
  });
}

test('the card counts every secret, also those with a rule of their own', () => {
  const ids = ['knell', 'visor', 'still', 'tenant', 'board'], keep = newKeep(), was = countSecrets(keep, L);
  for (const id of ids) assert.equal(L.EGGS.filter(e => e.id === id).length, 1, id);
  keep.eggs.push(...ids);
  assert.deepEqual(countSecrets(keep, L), { found: was.found + 5, of: was.of });
});
