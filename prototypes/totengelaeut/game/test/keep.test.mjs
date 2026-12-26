import test from 'node:test';
import assert from 'node:assert/strict';
import { newKeep, pack, unpack, stamp, toSave } from '../src/sim/keep.js';
import { create, step } from '../src/sim/sim.js';
import { secretScript } from '../src/sim/bot.js';
import { setGod } from '../src/sim/spot.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, n) => { for (let i = 0; i < n; i++) step(G, { ...KEYS }); };
const full = () => ({ ...newKeep(), check: 4, deaths: 7, t: 912.3, teeth: ['cemetery-1'], coins: ['c1', 'c2'], goods: ['eye'], given: ['shoe'], perks: ['boot'], chain: true, eggs: ['grave'], spent: 3 });
const LISTS = ['teeth', 'coins', 'goods', 'given', 'perks', 'eggs'];
const kill = G => { G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; run(G, 1); };

test('a new keep is empty and each one is its own', () => {
  assert.deepEqual(newKeep(), { v: 1, area: 'cemetery', check: 0, deaths: 0, t: 0, teeth: [], coins: [], goods: [], given: [], perks: [], chain: false, eggs: [], spent: 0 });
  newKeep().teeth.push('x');
  assert.deepEqual(newKeep().teeth, []);
});

test('what is packed comes back as it was', () => {
  for (const k of [newKeep(), full()]) assert.deepEqual(unpack(pack(k)), k);
});

test('an older or broken save gives null', () => {
  const bad = [null, undefined, '', '{', 'null', '[]', '7', '"x"', '{"v":0}', '{"v":1}', JSON.stringify({ ...full(), v: 2 }),
    JSON.stringify({ ...full(), area: 'nowhere' }), JSON.stringify({ ...full(), area: 'toString' }), JSON.stringify({ ...full(), check: 9 }),
    JSON.stringify({ ...full(), check: -1 }), JSON.stringify({ ...full(), check: 1.5 }), JSON.stringify({ ...full(), deaths: '3' }),
    JSON.stringify({ ...full(), deaths: 1.5 }), JSON.stringify({ ...full(), spent: -1 }),
    JSON.stringify({ ...full(), t: null }), JSON.stringify({ ...full(), chain: 1 }), ...LISTS.map(k => JSON.stringify({ ...full(), [k]: 'x' }))];
  for (const s of bad) assert.equal(unpack(s), null, String(s));
});

test('a run goes on from its keep: checkpoint, deaths, time and finds', () => {
  const keep = full(), G = create({ area: keep.area, check: keep.check, keep });
  assert.equal(G.keep, keep);
  assert.equal(G.teeth, keep.teeth);
  assert.deepEqual([G.check, G.deaths, G.t, G.p.x], [4, 7, 912.3, 256]);
});

test('stamping writes where the run stands into its keep', () => {
  const G = create({ check: 2 });
  run(G, 30); kill(G);
  const k = stamp(G);
  assert.equal(k, G.keep);
  assert.deepEqual([k.area, k.check, k.deaths, k.t], ['cemetery', 2, 1, G.t]);
  assert.deepEqual(unpack(pack(k)), k);
});

test('a death leaves every list in the keep as it was', () => {
  const keep = full(), G = create({ check: 4, keep }), before = LISTS.map(k => [keep[k], [...keep[k]]]);
  run(G, 5); kill(G); run(G, 200);
  assert.deepEqual([G.deaths, G.p.dead, G.keep], [8, 0, keep]);
  assert.equal(G.teeth, keep.teeth);
  LISTS.forEach((k, i) => { assert.equal(keep[k], before[i][0], k); assert.deepEqual(keep[k], before[i][1], k); });
});

test('god mode works on a copy of the keep and hands the old one back', () => {
  const keep = newKeep(), G = create({ check: 1, keep }), teeth = keep.teeth;
  setGod(G, true); setGod(G, true);
  assert.notEqual(G.keep, keep);
  assert.deepEqual(G.keep, keep);
  assert.equal(G.teeth, G.keep.teeth);
  for (let i = 0; i < 60 * 90 && !G.teeth.length; i++) step(G, secretScript(G));
  assert.equal(G.teeth.length, 1, 'found in god mode');
  G.keep.coins.push('c1'); G.keep.spent = 2;
  assert.deepEqual(keep, newKeep());
  // Stamping, as before a save or a reload, still concerns the real one.
  assert.equal(stamp(G), keep);
  setGod(G, false);
  assert.equal(G.keep, keep);
  assert.equal(G.teeth, teeth);
  assert.deepEqual([keep.teeth, keep.coins, keep.spent], [[], [], 0]);
  // The next time it is a fresh copy again.
  setGod(G, true);
  assert.deepEqual(G.keep.coins, []);
});

test('god mode never writes finds or deaths into the save', () => {
  const G = create({ check: 1, keep: newKeep() }), saved = [];
  setGod(G, true);
  for (let i = 0; i < 60 * 90 && !G.teeth.length; i++) { step(G, secretScript(G)); if (G.ev.length) saved.push(toSave(G)); }
  assert.equal(G.teeth.length, 1, 'found in god mode');
  for (let i = 0; i < 3; i++) { kill(G); saved.push(toSave(G)); run(G, 200); }
  assert.ok(saved.every(t => t === null), 'nothing is saved while it is on');
  setGod(G, false);
  G.ev = [{ type: 'check' }]; // the next checkpoint
  const keep = unpack(toSave(G));
  assert.deepEqual([keep.teeth, keep.coins, keep.goods, keep.eggs, keep.deaths], [[], [], [], [], 0]);
});
