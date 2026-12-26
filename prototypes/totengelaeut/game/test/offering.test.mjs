// The offering box gilds: armour on and 15 coins make a second layer, lost at the first blow. In the keep it is the perk `gold`,
// there exactly as long as the layer is on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, enter, step, hurt } from '../src/sim/sim.js';
import { newKeep, pack, unpack, toSave, stamp } from '../src/sim/keep.js';
import { purse, PRICE } from '../src/sim/collect.js';
import { createOffering } from '../src/view/offering.js';
import { PAY } from '../src/cues.js';
import { riddles } from '../src/view/hints.js';
import { TX } from '../src/texts.js';
import { createAudio } from '../src/audio.js';
import { setGod, startAt } from '../src/sim/spot.js';
import { moveOn } from '../src/areas.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { arena, begins, tick as fight } from './splint-hand.mjs';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const floor = { x0: -60, x1: 60, y0: -2, y1: 0, kind: 'stone' };
const area = (o = {}) => ({ id: 'room', SOLIDS: [floor], CHECK: [{ x: -30, y: 0 }], BOXES: [{ x: 8, y: 0 }], ...o });
const ROOM = area();
const ids = n => Array.from({ length: n }, (_, i) => `k${i}`);
const keepWith = o => ({ ...newKeep(), ...o });
const rich = (n = 40, o) => keepWith({ coins: ids(n), ...o });
const golden = (o) => rich(40, { perks: ['gold'], ...o });
function place(G, x, y = 0, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 0, freeze: 0, f, tHeld: false });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
}
function at(x, { keep = rich(), level = ROOM, armour } = {}) {
  const G = create({ area: level, keep }); G.en = []; place(G, x); if (armour !== undefined) G.p.armour = armour; return G;
}
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); return seen; };
const of = (seen, type) => seen.filter(e => e.type === type);
const toss = (G, n = 300) => run(G, n, i => ({ throw: i < 2 }));
const offers = seen => of(seen, 'offer').map(e => [e.ok, e.why ?? (e.gold ? 'gilded' : 'armour')]);
const twice = G => [...toss(G), ...toss(G)]; // gold wants a second throw: the first one only asks
const blow = (G, dir = -1) => { G.p.inv = 0; G.ev.length = 0; hurt(G, dir); return G.ev.map(e => ({ ...e })); };
const pit = G => { G.p.inv = 0; G.p.y = G.L.deathY - 1; return run(G, 200); };
const foe = (k, x, y = 0, o) => ({ k, x, y, hx: x, hy: y, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 1, live: true, stun: 0, w: .42, h: .7, ...o });

test('with the armour on and 15 coins the box gilds it', () => {
  const G = at(4), seen = twice(G);
  assert.deepEqual(of(seen, 'offer'), [{ type: 'offer', x: 8, y: 0, ok: false, why: 'ask' }, { type: 'offer', x: 8, y: 0, ok: true, gold: true }]);
  assert.deepEqual([G.p.armour, G.keep.spent, G.keep.perks, purse(G.keep)], [2, 15, ['gold'], 25]);
});

test('without armour the box gives a new one and no gold', () => {
  const G = at(4, { armour: 0 }), seen = toss(G);
  assert.deepEqual(offers(seen), [[true, 'armour']]);
  assert.deepEqual([G.p.armour, G.keep.spent, G.keep.perks], [1, 15, []]);
});

test('a gilded one is refused as gold, a poor one as poor, and nothing else refuses', () => {
  for (const [armour, coins, perks, why] of [[2, 40, ['gold'], 'gold'], [2, 0, ['gold'], 'gold'], [1, 14, [], 'poor'], [0, 14, [], 'poor']]) {
    const G = at(4, { keep: keepWith({ coins: ids(coins), perks: [...perks] }), armour }), seen = toss(G);
    assert.deepEqual(offers(seen), [[false, why]]);
    assert.deepEqual([G.p.armour, G.keep.spent, G.keep.perks], [armour, 0, perks]);
  }
});

test('the first blow takes the gold only, with the same push, pause and safe time as any blow', () => {
  const G = at(0, { keep: golden({ perks: ['cap', 'gold', 'boot'] }) }), H = at(0, { keep: rich() });
  const g = blow(G), h = blow(H);
  assert.deepEqual(of(g, 'armour').map(e => [e.dir, e.gold]), [[-1, true]]);
  assert.deepEqual(of(h, 'armour').map(e => [e.dir, 'gold' in e]), [[-1, false]]);
  assert.deepEqual([G.p.armour, G.keep.perks, H.p.armour], [1, ['cap', 'boot'], 0]);
  for (const k of ['inv', 'vx', 'vy', 'freeze']) assert.equal(G.p[k], H.p[k], k);
  assert.deepEqual(blow(G).map(e => [e.type, e.gold]), [['armour', undefined]]);
  assert.deepEqual([G.p.armour, G.keep.perks], [0, ['cap', 'boot']]);
  blow(G); assert.ok(G.p.dead);
});

test('the gilded one is safe for a while after losing the gold', () => {
  const G = at(0, { keep: golden() }); blow(G); hurt(G, 1);
  assert.deepEqual([G.p.armour, G.p.dead], [1, 0]);
});

test('the bell and the mourning armour act only when the armour itself breaks', () => {
  const G = at(0, { keep: golden({ perks: ['bell', 'mourn', 'gold'] }) }); G.en = [foe('beetle', 1.5)];
  blow(G); assert.deepEqual([G.p.inv, G.en[0].push], [1.8, undefined]);
  blow(G); assert.ok(G.p.inv === 3 && G.en[0].push);
});

test('for the pin of Madame Splint a blow on the gold is a blow', () => {
  const G = arena(705, { ...begins(3), x: 706, d: 1, act: 'charge' }, { perks: ['gold'] }); G.p.armour = 2; G.boss.x = 704;
  const seen = fight(G);
  assert.deepEqual(of(seen, 'armour').map(e => e.gold), [true]);
  assert.deepEqual([G.p.armour, G.boss.clean], [1, false]);
});

test('nothing that mends lowers gold: lantern, grave and the stall', () => {
  const level = area({ CHECK: [{ x: -30, y: 0 }, { x: -10, y: 0 }], GRAVES: [{ x: 4, y: 0, wants: 'eye', perk: 'mourn' }], WARES: [{ id: 'repair', x: 20, w: .5, hit: [.6, 1.8], price: 15 }] });
  const G = at(-20, { keep: golden({ goods: ['eye'] }), level });
  const seen = run(G, 150, { r: true }); assert.equal(of(seen, 'check').length, 1); assert.equal(G.p.armour, 2);
  place(G, 4); assert.equal(of(run(G, 5), 'thanks').length, 1); assert.deepEqual([G.p.armour, G.keep.perks], [2, ['gold', 'mourn']]);
  place(G, 16); assert.deepEqual(of(toss(G), 'sale').map(e => [e.ok, e.why]), [[false, 'whole']]);
  assert.deepEqual([G.p.armour, G.keep.spent], [2, 0]);
});

test('a lantern and a grave still mend what is broken, without gold', () => {
  const level = area({ CHECK: [{ x: -30, y: 0 }, { x: -10, y: 0 }] }), G = at(-20, { level, armour: 0 });
  run(G, 150, { r: true }); assert.deepEqual([G.p.armour, G.keep.perks], [1, []]);
});

test('a fall into a pit costs no gold, a death by blows leaves none', () => {
  const G = at(0, { keep: golden() }); assert.equal(G.p.armour, 2);
  assert.equal(of(pit(G), 'respawn').length, 1); assert.deepEqual([G.deaths, G.p.armour, G.keep.perks], [1, 2, ['gold']]);
  G.en = []; blow(G); blow(G); blow(G); assert.ok(G.p.dead); run(G, 200);
  assert.deepEqual([G.deaths, G.p.armour, G.keep.perks], [2, 1, []]);
});

test('spikes under a gilded one kill him and leave the gold on', () => {
  const G = at(0, { keep: golden(), level: area({ SPIKES: [{ x0: 2, x1: 3, y: 0 }] }) });
  place(G, 2.5); assert.equal(of(tick(G), 'die').length, 1); run(G, 200);
  assert.deepEqual([G.p.armour, G.keep.perks], [2, ['gold']]);
});

test('gold goes along to the next area and through the save; an old save has none', () => {
  const G = at(4, { level: LEVELS.cemetery, keep: golden() });
  const H = enter(stamp(G), 'quarter'); assert.deepEqual([H.p.armour, H.keep.perks], [2, ['gold']]);
  const loaded = unpack(pack(H.keep)); assert.equal(create({ area: loaded.area, keep: loaded }).p.armour, 2);
  assert.equal(create({ keep: unpack(pack(newKeep())) }).p.armour, 1);
  assert.equal(startAt({ x: 100, y: 0 }, 'cemetery', golden()).p.armour, 2);
  assert.equal(create({ keep: golden() }).p.armour, 2);
});

test('the save follows the gold: written when it is bought and when a blow takes it', () => {
  const G = at(4); let bought = null; toss(G);
  for (let i = 0; i < 200 && !bought; i++) { tick(G, { throw: i < 2 }); bought = toSave(G); }
  assert.deepEqual(unpack_(bought), ['gold']);
  G.en = []; blow(G); assert.deepEqual(unpack_(toSave(G)), []);
  blow(G); assert.equal(toSave(G), null, 'breaking armour alone is no reason to save, as before');
});
const unpack_ = text => JSON.parse(text).perks;

test('a blow in the very tick of paying takes the fresh gold and nothing more', () => {
  const dry = at(4); toss(dry); let n = 0; while (!of(tick(dry, { throw: n < 2 }), 'offer').length) assert.ok(++n < 200);
  const G = at(4); toss(G); run(G, n, i => ({ throw: i < 2 }));
  G.p.inv = 0; G.en = [foe('beetle', G.p.x, 0, { d: -1 })]; const seen = tick(G);
  assert.deepEqual([of(seen, 'offer').map(e => e.gold), of(seen, 'armour').map(e => e.gold)], [[true], [true]]);
  assert.deepEqual([G.p.armour, G.keep.spent, G.keep.perks, G.p.dead], [1, 15, [], 0]);
});

test('a blow in the very tick of buying armour breaks it at once, as before', () => {
  const dry = at(4, { armour: 0 }); let n = 0; while (!of(tick(dry, { throw: n < 2 }), 'offer').length) assert.ok(++n < 200);
  const G = at(4, { armour: 0 }); run(G, n, i => ({ throw: i < 2 }));
  G.p.inv = 0; G.en = [foe('beetle', G.p.x, 0)]; const seen = tick(G);
  assert.deepEqual([of(seen, 'offer').length, of(seen, 'armour').map(e => e.gold), G.p.armour, G.keep.spent, G.keep.perks], [1, [undefined], 0, 15, []]);
});

// X over and over beside the box: the armour is paid at the first knock, as before; gold is asked, and no knock of the burst is a yes.
test('throwing on at once buys the armour and never the gold; after a pause one throw does', () => {
  const G = at(7, { armour: 0, keep: rich(40) }), seen = run(G, 320, i => ({ throw: i % 6 < 2 }));
  assert.deepEqual(offers(seen).slice(0, 3), [[true, 'armour'], [false, 'ask'], [false, 'ask']]);
  assert.ok(offers(seen).slice(1).every(o => !o[0] && o[1] === 'ask'), 'every further knock is refused');
  assert.deepEqual([G.p.armour, G.keep.spent, G.keep.perks], [1, 15, []]);
  run(G, 60); assert.deepEqual(offers(toss(G)), [[true, 'gilded']]);
  assert.deepEqual([G.p.armour, G.keep.spent, G.keep.perks], [2, 30, ['gold']]);
});

test('the test mode pays with its own coins, and its gold never reaches the save', () => {
  const real = rich(20), G = at(4, { keep: real }); setGod(G, true);
  assert.deepEqual(offers(twice(G)), [[false, 'ask'], [true, 'gilded']]);
  assert.deepEqual([G.p.armour, G.keep.perks, real.perks, real.spent, toSave(G)], [2, ['gold'], [], 0, null]);
  assert.deepEqual(stamp(G).perks, []);
  setGod(G, false);
  assert.deepEqual([G.p.armour, G.keep, real.perks, real.spent], [1, real, [], 0]);
});

test('a real gold stays through the test mode, whatever the trial does with it', () => {
  const real = golden(), G = at(4, { keep: real }); setGod(G, true); assert.equal(G.p.armour, 2);
  assert.deepEqual(offers(toss(G)), [[false, 'gold']]);
  G.keep.perks.length = 0; G.p.armour = 1; // however the trial lost it
  setGod(G, false);
  assert.deepEqual([G.p.armour, G.keep.perks], [2, ['gold']]);
});

test('broken armour bought in the test mode stays plain armour after it, as before', () => {
  const G = at(4, { armour: 0 }); setGod(G, true); assert.deepEqual(offers(toss(G)), [[true, 'armour']]);
  setGod(G, false); assert.deepEqual([G.p.armour, G.keep.perks], [0, []]); // what he gets back below 2 is the test mode's own rule: nothing comes free
});

test('into another area in the test mode: the trial keeps its gold, the save gets none', () => {
  const real = rich(20, { area: 'cemetery' }), G = at(4, { keep: real, level: LEVELS.cemetery }); setGod(G, true);
  G.keep.perks.push('gold'); G.p.armour = 2;
  const H = moveOn(G, 'quarter'); assert.deepEqual([H.p.armour, real.perks], [2, []]);
  setGod(H, false); assert.deepEqual([H.p.armour, H.keep.perks], [1, []]);
});

// Gold is asked first, so that a stray throw costs nothing.
test('a stray throw costs nothing: with the armour on the box only asks', () => {
  const G = at(4), seen = toss(G);
  assert.deepEqual(offers(seen), [[false, 'ask']]);
  assert.deepEqual([G.p.armour, G.keep.spent, G.keep.perks, purse(G.keep)], [1, 0, [], 40]);
  assert.ok(G.ask && !pack(stamp(G)).includes('ask'), 'the question lives in the game only, not in the save');
});

test('a second throw at the same box within 8 s pays; at 8 s it asks again', () => {
  for (const [after, second] of [[120, [true, 'gilded']], [479, [true, 'gilded']], [480, [false, 'ask']], [700, [false, 'ask']]]) {
    const G = at(4), seen = run(G, after + 200, i => ({ throw: i < 2 || i >= 30 && i < 32 || i >= after && i < after + 2 })); // thrown, called back, thrown
    assert.deepEqual(offers(seen), [[false, 'ask'], second], `thrown again after ${after} ticks`);
  }
  const G = at(4); toss(G); run(G, 200); assert.ok(!('ask' in G), 'nothing of it is left once the time is up');
});

test('another box asks for itself, and the first one anew after it', () => {
  const level = area({ BOXES: [{ x: 8, y: 0 }, { x: 0, y: 0 }] }), G = at(4, { level }), turn = f => { place(G, 4); G.p.f = f; return offers(toss(G, 100)); };
  assert.deepEqual([turn(1), turn(-1), turn(1), turn(1)], [[[false, 'ask']], [[false, 'ask']], [[false, 'ask']], [[true, 'gilded']]]);
});

test('one throw is never question and answer, however the head bounces or comes back through the box', () => {
  const level = area({ SOLIDS: [floor, { x0: 9, x1: 10, y0: 0, y1: 5, kind: 'stone' }] }); let knocks = 0;
  for (let x = 1; x <= 8.4; x += .2) for (const inp of [{}, { u: true }]) for (const [armour, only] of [[1, [false, 'ask']], [0, [true, 'armour']]]) {
    const G = at(x, { level, armour }), seen = run(G, 300, i => ({ ...inp, throw: i < 2 || i >= 14 && i < 16 && G.s.st === 'fly' })); // and called back on the way
    knocks += of(seen, 'knock').length; const got = offers(seen); if (got.length) assert.deepEqual(got, [only], `from ${x.toFixed(1)} ${JSON.stringify(inp)}`);
  }
  assert.ok(knocks > 20, 'the wall was hit');
});

test('the question is forgotten over a death and in another area', () => {
  const G = at(4); toss(G, 60); assert.ok(G.ask); // the death comes well within the 8 s
  assert.equal(of(pit(G), 'respawn').length, 1); assert.ok(!('ask' in G)); place(G, 4);
  assert.deepEqual(offers(toss(G, 60)), [[false, 'ask']]);
  const C = at(4, { level: LEVELS.cemetery, keep: rich(40, { area: 'cemetery' }) }); C.ask = { i: 0, t: 8 };
  assert.ok(!('ask' in moveOn(C, 'quarter')));
});

test('armour just bought is not gilded without the question', () => {
  const G = at(4, { armour: 0 });
  assert.deepEqual([offers(toss(G)), offers(toss(G))], [[[true, 'armour']], [[false, 'ask']]]);
  // asked, then the armour is lost: what buys a new one answers nothing. All well within the 8 s.
  const H = at(4, { keep: rich(60) }), next = () => { place(H, 4); return offers(toss(H, 60)); };
  assert.deepEqual(next(), [[false, 'ask']]); blow(H);
  assert.deepEqual([next(), next()], [[[true, 'armour']], [[false, 'ask']]]);
  // nor does the yes stand for a second gold, once the first is gone
  assert.deepEqual(next(), [[true, 'gilded']]); blow(H); assert.deepEqual(next(), [[false, 'ask']]);
});

test('switching the test mode on or off clears the question', () => {
  const G = at(4); toss(G);
  setGod(G, true); assert.ok(!('ask' in G)); assert.deepEqual(offers(toss(G)), [[false, 'ask']]);
  setGod(G, false); assert.ok(!('ask' in G)); assert.deepEqual([offers(toss(G)), G.keep.spent], [[[false, 'ask']], 0]);
});

test('for the hint at the box the question counts as found', () => {
  const help = riddles(), L = LEVELS.cemetery, b = L.BOXES[0], G = { phase: 'play', L, keep: newKeep(), p: { x: b.x, y: b.y, dead: 0 }, ev: [{ type: 'offer', ok: false, why: 'ask' }] };
  help(G); G.ev = [];
  for (let i = 0; i < 3000; i++) { G.p.x = b.x + (i % 120 < 60 ? 0 : 3); assert.notEqual(help(G)?.key, 'boxHint'); }
});

// The picture: the rules armour him in the tick of the throw, the view shows it when the coins are in and the plates there.
const seen = () => { const said = [], tossed = []; return { said, tossed, fx: { puff() {}, sparks() {}, say: k => said.push(k), toss: name => tossed.push(name) } }; };
const scene = (armour = 1) => ({ p: { x: 4, y: 0, f: 1, armour, inv: 0 }, keep: rich(), L: ROOM });
const wait = (o, G, s) => { for (let i = 0; i < s * 60; i++) o.update(1 / 60, G); };
const offer = gold => ({ type: 'offer', x: 8, y: 0, ok: true, ...(gold ? { gold } : {}) });

test('what was paid for is seen only when the coins are in and it has crossed over', () => {
  const o = createOffering(), G = scene(1), { fx, said } = seen(); G.p.armour = 2;
  o.event(G, offer(true), fx); assert.equal(o.worn(2), 1); wait(o, G, PAY.answer); assert.equal(o.worn(2), 1);
  wait(o, G, PAY.motes + PAY.sweep / 2); assert.equal(o.worn(2), 2); assert.ok(o.gild() > .2 && o.gild() < .8, `gild ${o.gild()}`);
  wait(o, G, PAY.sweep); assert.deepEqual([o.worn(2), o.gild(), o.busy, said], [2, 1, false, ['offer_gilded']]);
});

test('a second throw while the coins fly: both arrive, one after the other', () => {
  const o = createOffering(), G = scene(2), { fx } = seen();
  o.event(G, offer(false), fx); wait(o, G, .4); o.event(G, offer(true), fx); assert.equal(o.worn(2), 0);
  wait(o, G, PAY.answer + PAY.plates - .4 + .05); assert.equal(o.worn(2), 1);
  wait(o, G, .6); assert.equal(o.worn(2), 2);
});

test('a blow while the coins fly: nothing more arrives; gold leaves in pieces and he blinks until safe time is over', () => {
  const o = createOffering(), G = scene(1), { fx, said, tossed } = seen(); G.p.inv = 1.8;
  o.event(G, offer(true), fx); o.event(G, { type: 'armour', x: 4, y: 0, dir: 1, gold: true }, fx);
  assert.deepEqual([o.worn(1), o.shed, tossed, said], [1, true, ['gild'], ['gold_lost']]);
  wait(o, G, 2); assert.deepEqual([o.worn(1), o.busy], [1, false]);
  G.p.inv = 0; wait(o, G, .1); assert.equal(o.shed, false);
});

test('getting up again clears what was under way', () => {
  for (const type of ['die', 'respawn']) {
    const o = createOffering(), G = scene(0), { fx } = seen(); o.event(G, offer(false), fx);
    o.event(G, { type, x: 0, y: 0 }, fx); assert.deepEqual([o.worn(1), o.busy], [1, false]);
  }
});

test('the refusals are said in the box\'s own words, and the poor one names the price', () => {
  const o = createOffering(), { fx, said } = seen();
  for (const why of ['poor', 'gold', 'ask']) o.event(scene(), { type: 'offer', x: 8, y: 0, ok: false, why }, fx);
  assert.deepEqual(said, ['offer_poor', 'offer_gold', 'offer_ask']);
  let vars; o.event(scene(), { type: 'offer', x: 8, y: 0, ok: false, why: 'ask' }, { ...fx, say: (key, sec, wait, v) => { vars = v; } });
  for (const s of TX.offer_ask) assert.ok(s.includes('{p}') && s.replace('{p}', vars.p).startsWith(`${PRICE} `), s);
  for (const key of ['offer_poor', 'offer_gold', 'offer_gilded', 'gold_lost']) assert.ok(TX[key]?.length === 2 && TX[key].every(s => s), key);
  for (const s of TX.offer_poor) assert.ok(s.includes(String(PRICE)), s);
});

// What a box shows in one frame: its light, and the angle and height of the coin above it (null: not there).
const shown = (o, G, t) => {
  const lights = []; let q = null, y = null;
  o.beacon(G, ROOM.BOXES[0], { t, P: [], lights, add: () => {}, model: (name, x, cy, z, h, turn) => { q = turn; y = cy + h / 2; return true; } }, () => {});
  return { k: lights[0].c[0] / .8, q, y };
};
const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.reduce((s, v, i) => s + v * b[i], 0))));

for (const age of [5, 300]) test(`the light and the coin change smoothly while he comes and goes and the purse changes, ${age} s into play`, () => {
  const o = createOffering(), G = scene(1), full = G.keep.coins; G.p.x = -4; let t = 0;
  while (t < age) { t += 1 / 60; o.update(1 / 60, G); }
  let last = shown(o, G, t), light = 0, turn = 0; const ks = [];
  for (let i = 0; i < 900; i++) {
    // in, a purse emptied and filled again beside the box, out, and in again
    G.p.x = Math.min(7, i < 500 ? -4 + i * 5.5 / 60 : i < 650 ? 7 - (i - 500) * 5.5 / 60 : -6.75 + (i - 650) * 5.5 / 60);
    G.keep.coins = i >= 240 && i < 360 ? [] : full;
    t += 1 / 60; o.update(1 / 60, G); const now = shown(o, G, t); ks.push(now.k);
    light = Math.max(light, Math.abs(now.k - last.k)); if (now.q && last.q) turn = Math.max(turn, angle(now.q, last.q)); last = now;
  }
  assert.ok(light < .12, `the light jumps by ${light.toFixed(2)} from one frame to the next`);
  assert.ok(turn < .12, `the coin jumps by ${turn.toFixed(2)} rad from one frame to the next`);
  assert.ok(Math.min(...ks) < .8 && Math.max(...ks) > 1.3, 'and it does answer to him');
});

test('the test mode switched off while the coins fly: he wears at once what the rules give him', () => {
  const G = at(4, { keep: rich() }); setGod(G, true);
  const o = createOffering(), { fx, said } = seen();
  for (const e of twice(G)) if (e.type === 'offer' && e.ok) o.event(G, e, fx);
  o.update(1 / 60, G); assert.equal(o.worn(G.p.armour), 1);
  setGod(G, false); o.update(1 / 60, G);
  assert.deepEqual([G.p.armour, o.worn(G.p.armour), o.busy], [1, 1, false]);
  wait(o, G, 3); assert.deepEqual(said, [], 'nothing is said of gold he does not have');
});

test('while the box waits for the yes it shows it: bright, a coin held over the slot; then it closes', () => {
  const o = createOffering(), G = scene(1); G.p.x = -20; let t = 0; // from far off, where it is at its quietest
  const frames = s => Array.from({ length: s * 60 }, () => { t += 1 / 60; o.update(1 / 60, G); return shown(o, G, t); });
  const idle = frames(3); G.ask = { i: 0, t: 8 }; const asked = frames(5).slice(60); delete G.ask; const after = frames(4).slice(60);
  const top = f => Math.max(...f.map(v => v.k)), low = f => Math.min(...f.map(v => v.k));
  assert.ok(low(asked) > top(idle) + .3, `light ${low(asked)} against ${top(idle)}`);
  assert.ok(asked.every(v => v.q), 'the coin is there all the while');
  assert.ok(Math.max(...asked.map(v => v.y)) - Math.min(...asked.map(v => v.y)) < .1, 'and does not drop in');
  assert.ok(top(after) < top(idle) + .02, 'closed again');
  assert.ok(Math.max(...idle.filter(v => v.q).map(v => v.y)) - Math.min(...idle.filter(v => v.q).map(v => v.y)) > .3, 'which it does when it is not asking');
  // Closing, the coin goes on from where it hung, whenever that is: it neither vanishes nor jumps into its drop.
  for (const held of [2, 2.5, 3, 3.5, 4]) {
    G.ask = { i: 0, t: 8 }; const last = frames(held).at(-1); delete G.ask;
    assert.ok(frames(1).every(v => v.q && Math.abs(v.y - last.y) < .2), `closed after ${held} s`);
  }
});

// The sound, built on enough of an AudioContext (as in audio.test).
function context() {
  const made = [], heard = { n: 0 }, node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = node())), apply: () => node(), set: (o, k, v) => (o[k] = v, true) });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  C.createStereoPanner = () => { const p = node(); p.connect = to => to; made.push(p); return p; };
  C.createGain = () => { const g = node(); g.connect = to => to; return g; };
  // What makes a tone: oscillators and buffers played.
  C.createOscillator = () => { heard.n++; return node(); }; C.createBufferSource = () => { heard.n++; return node(); };
  return { C, made, heard };
}

test('the box and the gold can be sounded: every answer and both kinds of blow', () => {
  const { C, heard } = context(), a = createAudio({ base: 'assets/audio', context: C }); a.start(); a.tick({ x: 0, y: 0 });
  const warned = [], warn = console.warn; console.warn = (...m) => warned.push(m.join(' ')); // play() catches all and only warns
  try {
    for (const [type, e] of [['offer', { ok: true }], ['offer', { ok: true, gold: true }], ['offer', { ok: false, why: 'ask' }], ['offer', { ok: false, why: 'poor' }], ['offer', { ok: false, why: 'gold' }], ['armour', { gold: true }], ['armour', {}]]) {
      const before = heard.n; a.play(type, { x: 1, y: 0, dir: 1, ...e });
      assert.ok(heard.n > before, `${type} ${JSON.stringify(e)} makes no sound`);
    }
  } finally { console.warn = warn; }
  assert.deepEqual(warned.filter(m => m.startsWith('audio:')), []);
});

// The two rules together (spot.js): the armour from before the trial is back, and it is as gilded as the real keep says.
for (const [name, before, real, after] of [['whole', 1, [], 1], ['none', 0, [], 0], ['gilded', 2, ['gold'], 2]]) test(`offering: a trial's gold is gone when the test mode ends, armour before: ${name}`, () => {
  const G = create(); G.keep.perks.push(...real); G.p.armour = before; setGod(G, true);
  if (!G.keep.perks.includes('gold')) G.keep.perks.push('gold'); G.p.armour = 2;
  setGod(G, false);
  assert.equal(G.p.armour, after); assert.deepEqual(G.keep.perks, real);
});

// ---- a yes is a throw after the throw key has rested .6 s (36 ticks) since the box knocked

const AIMS = [{}, { u: true }, { d: true }];
const unpaid = (G, what) => assert.deepEqual([G.p.armour, G.keep.spent, G.keep.perks], [1, 0, []], what);

// 20 s each, far past the 8 s of one question. Every 2 ticks is as fast as a key can be pressed; every 35 is 1.7 a second.
test('the throw key hammered never buys gold: from 30 presses a second down to 1.7, from wherever', () => {
  let knocks = 0;
  for (let every = 2; every <= 35; every++) for (let x = 0; x <= 10; x += .5) for (const aim of AIMS) {
    const G = at(x, { keep: rich(), armour: 1 }); G.p.f = x > 8 ? -1 : 1;
    knocks += of(run(G, 1200, i => ({ ...aim, throw: i % every === 0 })), 'offer').length;
    unpaid(G, `every ${every} ticks from ${x} ${JSON.stringify(aim)}`);
  }
  assert.ok(knocks > 20000, `the box was hit ${knocks} times`);
});

// The fastest there is: the head is called back the tick it knocks and thrown again the first tick it is home.
test('calling back on the knock and throwing again at once never buys gold, from any distance', () => {
  let again = 0;
  for (let x = -6; x <= 10; x += .25) for (const aim of AIMS) {
    const G = at(x); G.p.f = x > 8 ? -1 : 1; let knocked = false, held = false, n = 0;
    run(G, 1200, () => {
      if (of(G.ev, 'offer').length) knocked = true, n++;
      const t = !held && (G.s.st === 'home' || G.s.st === 'fly' && knocked); if (G.s.st === 'home') knocked = false;
      held = t; return { ...aim, throw: t };
    });
    unpaid(G, `from ${x} ${JSON.stringify(aim)}`); if (n > 1) again++;
  }
  assert.ok(again > 40, `${again} spots hit more than once`);
});

test('hammering while walking and jumping about before the box buys no gold either', () => {
  let knocks = 0;
  for (let seed = 1; seed <= 300; seed++) {
    let r = seed, inp = {}; const dice = () => (r = r * 48271 % 2147483647) / 2147483647;
    const G = at(3 + dice() * 4), every = 2 + Math.floor(dice() * 34);
    knocks += of(run(G, 1200, i => {
      if (i % 20 === 0) inp = { l: G.p.x > 7 || G.p.x > 3 && dice() < .3, r: G.p.x < 3 || G.p.x < 7 && dice() < .3, jump: dice() < .3, u: dice() < .15 };
      return { ...inp, throw: i % every === 0 };
    }), 'offer').length;
    unpaid(G, `seed ${seed}, every ${every}`);
  }
  assert.ok(knocks > 2000, `the box was hit ${knocks} times`);
});

// Beside the box: thrown, knocked, called back at once, and thrown again `after` ticks after the head is home again.
// since: ticks from the knock to the end.
function answer(after, G = at(7)) {
  let since = 0; while (!of(tick(G, { throw: since < 1 }), 'offer').length) assert.ok(++since < 100);
  since = 0; const go = inp => { since++; return tick(G, inp); };
  go({ throw: true }); while (G.s.st !== 'home') go();
  for (let i = 1; i < after; i++) go();
  const seen = go({ throw: true }); assert.equal(of(seen, 'throw').length, 1, 'thrown once more');
  for (let i = 0; i < 30; i++) seen.push(...go());
  return [G, offers(seen), since];
}

test('a yes needs a rest of the key, from when the head is back; before that the box only knocks again', () => {
  for (const after of [1, 20, 35]) {
    const [G, got, since] = answer(after); assert.deepEqual(got, [[false, 'ask']], `${after} ticks after`); unpaid(G);
    assert.ok(Math.abs(G.ask.t - (8 - since / 60)) < .02, `the question runs on, it is not asked anew: ${G.ask.t}`);
  }
  for (const after of [36, 60, 200]) assert.deepEqual(answer(after)[1], [[true, 'gilded']], `${after} ticks after`);
});

// He reads, calls the head back and throws the moment it is there: the rest was before the call, so that throw counts.
test('to read, call the head back and throw at once is a yes', () => {
  for (const x of [1, 4, 7]) for (const read of [36, 60, 150]) {
    const G = at(x); let n = 0; while (!of(tick(G, { throw: n < 1 }), 'offer').length) assert.ok(++n < 100);
    run(G, read - 1); let held = false; const got = run(G, 120, i => (held = !held && (i === 0 || G.s.st === 'home' && i < 90), { throw: held }));
    assert.deepEqual(offers(got).slice(0, 1), [[true, 'gilded']], `from ${x} after ${read} ticks`);
  }
});

test('after a yes that came too early the next one needs the pause again, within the same 8 s', () => {
  const [G] = answer(20); run(G, 300); assert.deepEqual(offers(toss(G)), [[true, 'gilded']]);
  const [H] = answer(20); run(H, 480 - 50); assert.deepEqual(offers(toss(H)), [[false, 'ask']], 'the 8 s count from the question, not from the last knock');
  unpaid(H);
});

test('a blow that takes the armour ends the question: the next hit pays for a new one at once', () => {
  const G = at(4); toss(G, 60); assert.ok(G.ask); blow(G); tick(G);
  assert.ok(!('ask' in G), 'the box asks of gold no more');
  place(G, 4); assert.deepEqual(offers(toss(G)), [[true, 'armour']]);
});

test('the coin starts and ends its question without a jump, wherever in its drop it is', () => {
  for (let start = 0; start < 160; start += 3) for (const held of [2, 8, 40]) {
    const o = createOffering(), G = scene(1); G.p.x = -20; let t = 0, last = null, n = 0;
    const frame = () => {
      t += 1 / 60; o.update(1 / 60, G); let c = null;
      o.beacon(G, ROOM.BOXES[0], { t, P: [], lights: [], add: () => {}, model: (name, x, y, z, h) => { c = { y: y + h / 2, h }; return true; } }, () => {});
      if (last && c) assert.ok(Math.abs(c.y - last.y) < .1 && Math.abs(c.h - last.h) < .08, `jumps ${(c.y - last.y).toFixed(2)} high, ${(c.h - last.h).toFixed(2)} big: start ${start}, held ${held}`);
      if (last && !c) assert.ok(last.y < ROOM.BOXES[0].y + 1.9, `vanishes over the box: start ${start}, held ${held}`);
      if (n++ && !last && c) assert.ok(c.h < .08, `appears at ${c.h.toFixed(2)}: start ${start}, held ${held}`);
      last = c;
    };
    for (let i = 0; i < 180 + start; i++) frame();
    G.ask = { i: 0, t: 8 }; for (let i = 0; i < held; i++) frame();
    delete G.ask; for (let i = 0; i < 90; i++) frame();
  }
});
