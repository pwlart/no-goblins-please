// A chain the test mode gave is lent for where he stands (keep.js giveBack): his own at the first checkpoint that needs it,
// taken back by a death or a load at one before the safe, which is shut again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, travel } from '../src/sim/sim.js';
import { newKeep, pack, unpack, stamp, giveBack } from '../src/sim/keep.js';
import { setGod, startAt, needsChain, bequeath } from '../src/sim/spot.js';
import { safeOpen } from '../src/sim/collect.js';
import { moveOn } from '../src/areas.js';

const L = LEVELS.cemetery, { CHECK, SAFES: [SAFE] } = L, at = n => CHECK.findIndex(c => c.name === n);
const save = o => unpack(JSON.stringify({ ...newKeep(), ...o })); // as an old save: no lent key
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, n, inp = {}) => { for (let i = 0; i < n; i++) step(G, { ...KEYS, ...inp }); };
const place = (G, x, y = -24) => { G.en = []; Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, on: null, ground: true, build: 0 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3 }); };
const die = G => { G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; run(G, 1); assert.ok(G.p.dead > 0, 'dead'); for (let i = 0; i < 600 && G.p.dead; i++) run(G, 1); assert.equal(G.p.dead, 0); };
// The tester takes the chain and switches off at x, the real checkpoint being `check`.
function lent(x = 450, check = 0, keep = newKeep()) {
  const G = create({ check, keep }); setGod(G, true); G.keep.chain = true; place(G, x);
  assert.equal(setGod(G, false), true); assert.deepEqual([keep.chain, keep.lent], [true, true]);
  return G;
}

test('an old save with a chain before the safe gives it back', () => {
  const k = save({ check: 1, chain: true }); assert.equal(giveBack(k), true); assert.equal(k.chain, false); assert.ok(!('lent' in k));
});
test('behind the safe, by coffin post or in the quarter it is his own', () => {
  for (const o of [{ check: at('chain') }, { check: 1, eggs: ['post'] }, { area: 'quarter', check: 0 }]) {
    const k = save({ chain: true, ...o }); assert.equal(giveBack(k), false); assert.equal(k.chain, true);
  }
});
test('a new save with the safe open but the lantern not yet lit keeps the chain', () => {
  const k = unpack(pack({ ...newKeep(), check: at('vault'), chain: true })); assert.equal(giveBack(k), false); assert.equal(k.chain, true);
});

test('lent is saved, always as a yes or no, and nothing else makes a save', () => {
  assert.equal(JSON.parse(pack(newKeep())).lent, false);
  const k = unpack(pack({ ...newKeep(), chain: true, lent: true })); assert.equal(k.lent, true);
  assert.equal(giveBack(k), true); assert.equal(k.chain, false);
  assert.equal(giveBack(k), false, 'once');
  for (const bad of [1, 'true', null, []]) assert.equal(save({ lent: bad }), null, String(bad));
});

test('a lent chain at a checkpoint that needs it is his own from there on', () => {
  const k = { ...newKeep(), check: at('chain'), chain: true, lent: true };
  assert.equal(giveBack(k), false); assert.deepEqual([k.chain, 'lent' in k], [true, false]);
});

test('switched off behind the safe with the checkpoint before it: a death takes the chain and shuts the safe', () => {
  const G = lent();
  run(G, 5); assert.equal(G.keep.chain, true, 'while he stands there it is his');
  die(G);
  assert.deepEqual([G.check, G.p.x, G.keep.chain, 'lent' in G.keep], [0, CHECK[0].x, false, false]);
  assert.equal(safeOpen(G.keep, SAFE), false);
});

test('walking to the next lantern behind the safe makes it his', () => {
  const G = lent(), c = CHECK[at('post')];
  place(G, c.x - 2, c.y); run(G, 90, { r: true });
  assert.equal(G.check, at('post')); assert.equal('lent' in G.keep, false);
  die(G); assert.equal(G.keep.chain, true);
});

test('switched off before the safe or with a checkpoint behind it: nothing is lent', () => {
  const G = create({ check: at('chain'), keep: newKeep() }); setGod(G, true); place(G, SAFE.x0 - 4);
  assert.equal(setGod(G, false), true); assert.equal('lent' in G.keep, false);
});

test('at a death the live checkpoint counts, not what the keep last said', () => {
  const stale = lent(); stale.keep.check = at('post'); // not stamped since
  die(stale); assert.equal(stale.keep.chain, false);
  const on = lent(); on.check = at('chain'); on.keep.check = 0; die(on);
  assert.deepEqual([on.keep.chain, 'lent' in on.keep], [true, false]);
  const coffin = lent(); coffin.check = at('chain'); coffin.away = { x: 10, y: 0 }; die(coffin);
  assert.equal(coffin.keep.chain, false, 'the coffin leads back before the safe');
});

test('walked into the next area with a lent chain and dead there before any save, he has it', () => {
  const G = lent(); G.phase = 'end';
  const H = moveOn(G, 'quarter'); assert.ok(needsChain(H.L, 0));
  die(H); assert.deepEqual([H.keep.chain, 'lent' in H.keep], [true, false]);
});

test('lent in the test mode, switched off in an area only the trial has been to: the loan stands until a lantern there', () => {
  const keep = newKeep(), G = create({ check: at('vault'), keep }); setGod(G, true); G.keep.chain = true; G.phase = 'end';
  const H = moveOn(G, 'quarter'); H.en = [];
  assert.equal(setGod(H, false), true); assert.equal(keep.lent, true);
  die(H); assert.equal(keep.chain, true, 'there he needs it');
  const back = unpack(pack(stamp(H))); assert.equal(back.area, 'cemetery'); assert.equal(giveBack(back), true);
  const c = H.L.CHECK[1]; place(H, c.x, c.y); run(H, 1); assert.equal('lent' in keep, false);
});

test('the way left with the mode on in another area: the save is before the safe, so the chain is lent', () => {
  const keep = newKeep(), G = create({ check: at('vault'), keep }); setGod(G, true); G.keep.chain = true; G.phase = 'end';
  const H = moveOn(G, 'quarter'); assert.equal(bequeath(H), true); assert.equal(keep.lent, true);
});

test('the test mode on again: what the copy does leaves the real loan alone, and so does a second switch-off', () => {
  const G = lent(), real = G.keep, c = CHECK[at('post')];
  setGod(G, true); assert.notEqual(G.keep, real); assert.equal(G.keep.lent, true);
  place(G, c.x, c.y); run(G, 2); assert.deepEqual(['lent' in G.keep, real.lent], [false, true], 'the trial\'s lantern does not count');
  place(G, 450); assert.equal(setGod(G, false), false);
  assert.equal(G.keep, real); assert.deepEqual([real.chain, real.lent], [true, true]);
  die(G); assert.deepEqual([real.chain, 'lent' in real], [false, false]);
  setGod(G, true); G.keep.chain = true; place(G, 450);
  assert.equal(setGod(G, false), true); assert.equal(real.lent, true, 'lent anew');
});

test('a run that starts at a spot behind the safe with a new keep has lent nothing', () => {
  const G = startAt({ x: 450, y: -24 }); assert.equal('lent' in G.keep, false);
});

test('come back by coffin post with a lent chain: it is his own, and a death leaves it to him', () => {
  const G = lent(), o = L.POSTS.find(o => o.home);
  travel(G, o); // the post itself: no lantern on the way there settles the loan first
  assert.ok(G.keep.eggs.includes('post') && G.away);
  assert.equal('lent' in G.keep, false);
  die(G); assert.equal(G.keep.chain, true);
});
