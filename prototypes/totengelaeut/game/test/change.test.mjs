// From area to area: the cemetery's exit leads into the quarter, the same keep goes along, each area counts its own finds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, enter, step, DT } from '../src/sim/sim.js';
import { newKeep, pack, unpack, stamp, toSave, trialKeep } from '../src/sim/keep.js';
import { tally } from '../src/sim/collect.js';
import { setGod, startAt } from '../src/sim/spot.js';
import { bot } from '../src/sim/bot.js';
import { play } from './golden.mjs';

const { cemetery, quarter } = LEVELS;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, n, keys = () => ({})) => { const ev = []; for (let i = 0; i < n; i++) { step(G, { ...KEYS, ...keys(i) }); ev.push(...G.ev); } return ev; };
// Keys as an unsure player presses them: forth and back, stops, late jumps, throws in every direction.
const unsure = i => ({ r: i % 200 < 90, l: i % 200 > 130, u: i % 150 < 40, d: i % 150 > 110, jump: i % 70 < 14, throw: i % 45 < 20 });
const put = (G, x, y) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); };
const kill = G => { G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; run(G, 1); };
const of = type => ev => ev.filter(e => e.type === type).length;
const LISTS = ['teeth', 'coins', 'goods', 'given', 'perks', 'eggs'];
// A keep as one has it in the vault after the blow of the bell.
const vaulted = () => ({ ...newKeep(), check: 8, deaths: 2, t: 400, teeth: ['cemetery-1'], coins: ['coin-riser'], goods: ['eye'], given: ['shoe'], perks: ['boot'], chain: true, eggs: ['toll', 'post'], spent: 1 });

test('the vault exit still ends in phase end with one event end, and leads to the quarter', () => {
  const G = create({ check: 8, keep: vaulted() }); G.en = [];
  const { x, y, to } = cemetery.MARKS.exit;
  put(G, x, y);
  const ev = [...run(G, 30), ...run(G, 300, unsure)];
  assert.deepEqual([G.phase, of('end')(ev), G.L.MARKS.exit.to], ['end', 1, 'quarter']);
  assert.ok(Object.hasOwn(LEVELS, to));
  assert.deepEqual([G.L.id, G.keep.area], ['cemetery', 'cemetery'], 'the rules change nothing by themselves');
});

test('enter keeps coins, teeth, goods, perks, deaths and time', () => {
  const keep = vaulted(), G = create({ check: keep.check, keep }); G.en = [];
  run(G, 90, unsure); kill(G); run(G, 200);
  const before = LISTS.map(k => [keep[k], [...keep[k]]]), { t, deaths } = G;
  assert.equal(deaths, 3);
  // What the run has counted is in the keep once it is stamped, as before a save.
  const H = enter(stamp(G), 'quarter');
  assert.equal(H.keep, keep);
  assert.equal(H.teeth, keep.teeth);
  LISTS.forEach((k, i) => { assert.equal(keep[k], before[i][0], k); assert.deepEqual(keep[k], before[i][1], k); });
  assert.deepEqual([keep.area, keep.check, keep.chain, keep.spent, H.t, H.deaths], ['quarter', 0, true, 1, t, 3]);
  const { x, y } = quarter.CHECK[0];
  assert.deepEqual([H.L, H.check, H.phase, H.p.x, H.p.y, H.p.armour, H.p.dead, H.s.st], [quarter, 0, 'play', x, y, 1, 0, 'home']);
  assert.deepEqual([H.p.hang, H.p.onSkull, H.form.st, H.bell.st, H.en.length, H.gate.off, H.yard.length], [false, false, 'wait', 'struck', quarter.SPAWN.length, true, 2]);
  const ev = run(H, 120);
  assert.ok(H.p.ground && H.p.y === y && H.phase === 'play');
  assert.ok(Math.abs(H.t - t - 120 * DT) < 1e-9);
  assert.equal(of('end')(ev) + of('die')(ev), 0);
});

test('whoever enters has the chain, and an unknown area leaves the keep as it was', () => {
  assert.equal(quarter.chain, true);
  assert.equal(cemetery.chain, false);
  const keep = newKeep(), G = enter(keep, 'quarter');
  assert.deepEqual([keep.chain, G.p.hang, G.p.onSkull, G.p.fling], [true, false, false, false]);
  assert.equal(create({ area: 'quarter' }).keep.chain, true);
  assert.equal(create().keep.chain, false, 'the cemetery gives it only in its safe');
  const old = vaulted(), text = pack(old);
  for (const to of ['nowhere', undefined, null, '']) assert.throws(() => enter(old, to), /Unknown area/);
  assert.equal(pack(old), text);
});

test('a save made in the quarter comes back in the quarter', () => {
  const G = enter(vaulted(), 'quarter'), c = quarter.CHECK[1];
  put(G, c.x, c.y);
  const ev = run(G, 1), text = toSave(G);
  assert.equal(of('check')(ev), 1);
  const keep = unpack(text);
  assert.deepEqual([keep.area, keep.check, keep.chain], ['quarter', 1, true]);
  const H = create({ area: keep.area, check: keep.check, keep });
  assert.deepEqual([H.L.id, H.check, H.p.x, H.p.y, H.t, H.deaths, H.bell.st], ['quarter', 1, c.x, c.y, G.t, G.deaths, 'struck']);
  run(H, 60); kill(H); run(H, 200);
  assert.deepEqual([H.L.id, H.p.dead, H.check, H.p.x, H.p.y, H.deaths, H.phase], ['quarter', 0, 1, c.x, c.y, keep.deaths + 1, 'play']);
});

test('a 2a save without any new entry still loads', () => {
  const text = '{"v":1,"area":"cemetery","check":8,"deaths":3,"t":512.5,"teeth":["cemetery-1"],"coins":["coin-riser"],"goods":[],"given":["eye"],"perks":["mourn"],"chain":true,"eggs":["toll"],"spent":15}';
  const keep = unpack(text);
  assert.deepEqual(keep, JSON.parse(text));
  assert.deepEqual(Object.keys(newKeep()), Object.keys(keep), 'a keep has no new field');
  const G = create({ area: keep.area, check: keep.check, keep });
  assert.deepEqual([G.L.id, G.check, G.deaths, G.t, G.bell.st, G.phase], ['cemetery', 8, 3, 512.5, 'struck', 'play']);
});

test('a save with a checkpoint beyond the list of the quarter gives null', () => {
  const save = check => pack({ ...vaulted(), area: 'quarter', check });
  assert.equal(quarter.CHECK.length, 13);
  assert.equal(unpack(save(12)).check, 12);
  assert.equal(unpack(save(13)), null);
});

test('the tally of each area ignores the finds of the other', () => {
  const keep = { ...newKeep(), teeth: ['cemetery-1', 'cemetery-3', 'quarter-2'], coins: [cemetery.COINS[0].id, 'coin-riser', quarter.COINS[0].id, quarter.COINS.at(-1).id, 'coin-q-descent-1'], given: ['shoe', 'eye', 'peg'], goods: ['horseshoe'] };
  const text = pack(keep), held = L => L.EGGS.filter(e => e.gives?.k === 'coin').length;
  assert.deepEqual(tally(keep, cemetery), { teeth: 2, coins: 2, dead: 2, of: { teeth: 3, coins: cemetery.COINS.length + held(cemetery), dead: 3 } });
  assert.deepEqual(tally(keep, quarter), { teeth: 1, coins: 3, dead: 1, of: { teeth: 3, coins: quarter.COINS.length + held(quarter), dead: quarter.GRAVES.length } });
  assert.deepEqual(tally(newKeep(), quarter), { teeth: 0, coins: 0, dead: 0, of: tally(keep, quarter).of });
  assert.equal(pack(keep), text, 'counting changes nothing');
});

test('no tooth, coin, good or egg of one area is named like one of another', () => {
  const ids = L => [...(L.SECRET ? [L.SECRET.tooth] : []), ...L.COINS.map(c => c.id), ...L.GOODS.map(g => g.id), ...L.EGGS.flatMap(e => [e.id, ...(e.gives ? [e.gives.id] : [])])];
  const all = [...ids(cemetery), ...ids(quarter), 'toll', 'post'];
  assert.deepEqual(all.filter((id, i) => all.indexOf(id) !== i), []);
});

test('a direct start in the quarter has the chain and has struck the bell', () => {
  const keep = trialKeep(quarter);
  assert.deepEqual(keep, { ...newKeep(), area: 'quarter', chain: true, eggs: ['toll'] });
  keep.eggs.push('x');
  assert.deepEqual(trialKeep(quarter).eggs, ['toll'], 'each one is its own');
  assert.equal(trialKeep(cemetery), undefined, 'the cemetery starts with a new keep');
  assert.deepEqual(trialKeep(LEVELS.test), { ...newKeep(), area: 'test', chain: true });
  const G = create({ area: 'quarter', check: 6, keep: trialKeep(quarter) });
  assert.deepEqual([G.p.x, G.p.y, G.bell.st, G.keep.chain], [quarter.CHECK[6].x, quarter.CHECK[6].y, 'struck', true]);
  const H = startAt({ x: 300, y: 8 }, 'quarter', trialKeep(quarter));
  assert.deepEqual([H.L.id, H.check, H.p.x, H.p.y, H.keep.chain], ['quarter', 5, 300, 8, true]);
});

test('the exit of the quarter leads into the works', () => {
  const G = enter(vaulted(), 'quarter'), { x, y, to } = quarter.MARKS.exit;
  assert.equal(to, 'works');
  put(G, x, y);
  const ev = [...run(G, 30), ...run(G, 200, unsure)];
  assert.deepEqual([G.phase, of('end')(ev)], ['end', 1]);
});

test('the quarter takes unsure play, the bot and a tester without an error', () => {
  for (const [who, god] of [[(G, i) => unsure(i), false], [(G, i) => unsure(i), true], [G => bot(G), false]]) {
    const G = enter(vaulted(), 'quarter');
    if (god) setGod(G, true);
    for (let i = 0; i < 900; i++) { step(G, { ...KEYS, ...who(G, i) }); if (god) assert.equal(toSave(G), null); }
    assert.ok([G.p.x, G.p.y, G.s.x, G.s.y].every(Number.isFinite));
    assert.equal(G.L.id, 'quarter');
  }
});

test('the cemetery runs as it was recorded', () => {
  const golden = JSON.parse(readFileSync(new URL('golden.json', import.meta.url), 'utf8'));
  for (const name of ['bot1', 'deaths']) assert.deepEqual(play(name), golden[name], name);
});
