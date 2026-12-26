import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, step } from '../src/sim/sim.js';
import { newKeep, pack, unpack, toSave } from '../src/sim/keep.js';
import { purse, lying, safeOpen, broke, PRICE, KNOCK } from '../src/sim/collect.js';
import { setGod } from '../src/sim/spot.js';
import { TX } from '../src/texts.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, o) => ({ x0, x1, y0, y1, kind: 'stone', ...o });
const floor = box(-60, 60, -2, 0);
const area = (o, solids = []) => ({ id: 'room', SOLIDS: [floor, ...solids], CHECK: [{ x: -30, y: 0 }], ...o });
const keepWith = o => ({ ...newKeep(), ...o });
const ids = n => Array.from({ length: n }, (_, i) => `k${i}`);
function place(G, x, y = 0, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 0, freeze: 0, f });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
}
function at(a, x, { keep, f } = {}) { const G = create({ area: a, keep }); G.en = []; place(G, x, 0, f); return G; }
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); return seen; };
const of = (seen, type) => seen.filter(e => e.type === type);
const kill = G => { G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; return run(G, 200); };
const fly = (G, o) => Object.assign(G.s, { st: 'fly', idle: 0, low: false, ...o });
const foe = (k, x, y = 0, o) => ({ k, x, y, hx: x, hy: y, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 1, live: true, stun: 0, w: k === 'pall' ? 1.6 : .42, h: k === 'beetle' ? .7 : k === 'bat' ? .6 : k === 'pall' ? 2.2 : 1.2, ...o });

// ---- coins and grave goods
const COINS = area({ COINS: [{ id: 'a', x: 3, y: .7 }, { id: 'b', x: 8, y: 1.5 }] });

test('the hero picks up a coin, once, for good', () => {
  const G = at(COINS, 0), seen = run(G, 60, { r: true });
  assert.deepEqual(of(seen, 'coin'), [{ type: 'coin', x: 3, y: .7, id: 'a' }]);
  assert.deepEqual(G.keep.coins, ['a']);
  assert.equal(purse(G.keep), 1);
  seen.push(...run(G, 60, { l: true }), ...kill(G)); place(G, 3); seen.push(...run(G, 5));
  assert.equal(of(seen, 'coin').length, 1);
  const H = at(COINS, 3, { keep: unpack(pack(G.keep)) });
  assert.equal(of(run(H, 5), 'coin').length, 0);
  assert.deepEqual(lying(H).coins.map(c => c.id), ['b']);
});

test('the flying skull picks up a coin where the hero is not', () => {
  const G = at(COINS, 4), seen = run(G, 90, i => ({ throw: i < 2 }));
  assert.deepEqual(of(seen, 'coin').map(e => e.id), ['b']);
});

test('a recalled skull, which flies through masonry, picks up nothing on the way', () => {
  const G = at(COINS, -4);
  Object.assign(G.s, { st: 'back', x: 14, y: 1.5, idle: 0 });
  const seen = [];
  for (let i = 0; i < 90 && G.s.st !== 'home'; i++) seen.push(...tick(G));
  assert.equal(G.s.st, 'home');
  assert.deepEqual(of(seen, 'coin'), []);
});

test('nothing is picked up by one who lies in pieces', () => {
  const G = at(COINS, 0);
  G.p.dead = 2; G.p.x = 3;
  assert.equal(of(run(G, 3), 'coin').length, 0);
});

const GOOD = area({ GOODS: [{ id: 'eye', x: 6, y: 1.2 }] });

test('a grave good is picked up by the hero only, once', () => {
  const G = at(GOOD, 2), seen = run(G, 90, i => ({ throw: i < 2 }));
  assert.equal(of(seen, 'good').length, 0);
  seen.push(...run(G, 90, { r: true }), ...run(G, 90, { l: true }));
  assert.deepEqual(of(seen, 'good'), [{ type: 'good', x: 6, y: 1.2, id: 'eye' }]);
  assert.deepEqual(G.keep.goods, ['eye']);
  assert.deepEqual(lying(G).goods, []);
});

// ---- graves
const GRAVES = area({ GRAVES: [{ x: 0, y: 0, wants: 'dentures', perk: 'bell' }, { x: 10, y: 0, wants: 'eye', perk: 'mourn' }, { x: 20, y: 0, wants: 'shoe', perk: 'boot' }] });

test('bringing a good takes less than 1 unit to its grave, gives the reward and puts armour back on', () => {
  const G = at(GRAVES, 11.05, { keep: keepWith({ goods: ['eye'] }) });
  G.p.armour = 0;
  assert.deepEqual(of(run(G, 2), 'thanks'), []);
  place(G, 10.9); G.p.armour = 0;
  const seen = run(G, 2);
  assert.deepEqual(of(seen, 'thanks'), [{ type: 'thanks', x: 10, y: 0, id: 'eye', perk: 'mourn' }]);
  assert.deepEqual([G.p.armour, G.keep.given, G.keep.perks, G.keep.goods], [1, ['eye'], ['mourn'], ['eye']]);
});

test('a second visit gives nothing', () => {
  const G = at(GRAVES, 10, { keep: keepWith({ goods: ['eye'] }) });
  run(G, 2); G.p.armour = 0;
  place(G, 4); G.p.armour = 0; run(G, 2); place(G, 10); G.p.armour = 0;
  const seen = run(G, 30);
  assert.deepEqual([of(seen, 'thanks'), of(seen, 'plea'), G.p.armour, G.keep.given, G.keep.perks], [[], [], 0, ['eye'], ['mourn']]);
});

test('the wrong grave answers once a visit and keeps nothing', () => {
  const G = at(GRAVES, 0, { keep: keepWith({ goods: ['eye'] }) });
  G.p.armour = 0;
  const seen = run(G, 90);
  assert.deepEqual(of(seen, 'plea'), [{ type: 'plea', x: 0, y: 0, id: 'dentures' }]);
  assert.deepEqual([G.p.armour, G.keep.goods, G.keep.given, G.keep.perks], [0, ['eye'], [], []]);
  place(G, 5); seen.push(...run(G, 2)); place(G, 0); seen.push(...run(G, 2));
  assert.equal(of(seen, 'plea').length, 2);
});

test('a good survives the death of its finder and is taken only once', () => {
  const a = area({ GOODS: [{ id: 'eye', x: 3, y: .7 }], GRAVES: GRAVES.GRAVES });
  const G = at(a, 0);
  run(G, 60, { r: true }); assert.deepEqual(G.keep.goods, ['eye']);
  kill(G); assert.equal(G.deaths, 1);
  assert.deepEqual([G.keep.goods, G.keep.given], [['eye'], []]);
  place(G, 10); const seen = run(G, 5); kill(G); place(G, 10); seen.push(...run(G, 5));
  assert.equal(of(seen, 'thanks').length, 1);
  assert.deepEqual([G.keep.given, G.keep.perks], [['eye'], ['mourn']]);
});

// ---- the safe
const SAFE = area({ SAFES: [{ x0: 8, x1: 10, y0: 0, y1: 2, knocks: 4, holds: 'chain' }] });
// One throw from x at the safe; after the blow the head is called back, as a player would.
function knock(G, x = 4) {
  place(G, x);
  const seen = run(G, 1, { throw: true });
  for (let i = 0; i < 90 && !of(seen, 'knocksafe').length; i++) seen.push(...tick(G));
  assert.equal(of(seen, 'knocksafe').length, 1, `no knock from ${x}`);
  seen.push(...tick(G, { throw: true }));
  for (let i = 0; i < 90 && G.s.st !== 'home'; i++) seen.push(...tick(G));
  return seen;
}
const knocks = (G, n) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...knock(G)); return seen; };
// Ticks from the last knock to the answer of the safe.
function silence(G, seen) {
  for (let i = 0; i < 400; i++) { const ev = tick(G); seen.push(...ev); if (of(ev, 'safe').length) return of(ev, 'safe')[0]; }
  return null;
}

test('the safe is masonry', () => {
  const G = at(SAFE, 5);
  run(G, 90, { r: true });
  assert.ok(G.p.x < 8 - G.p.w + .01, `${G.p.x}`);
});

test('the safe opens after exactly 4 knocks and 2.5 s of silence', () => {
  const G = at(SAFE, 4), seen = knocks(G, 4);
  assert.deepEqual(of(seen, 'knocksafe').map(e => e.n), [1, 2, 3, 4]);
  assert.deepEqual([of(seen, 'safe'), G.keep.chain], [[], false]);
  place(G, 4);
  assert.equal(of(run(G, 60), 'safe').length, 0);
  assert.equal(silence(G, seen).open, true);
  assert.deepEqual([G.keep.chain, safeOpen(G.keep, G.L.SAFES[0])], [true, true]);
  assert.deepEqual([G.p.hang, G.p.onSkull, G.p.fling], [false, false, false]);
});

test('the silence is 2.5 s from the last knock', () => {
  const G = at(SAFE, 4);
  place(G, 4); tick(G, { throw: true });
  while (!of(G.ev, 'knocksafe').length) tick(G);
  let n = 0; while (!of(G.ev, 'safe').length && n < 400) { tick(G); n++; }
  assert.ok(Math.abs(n / 60 - 2.5) < .03, `${n} ticks`);
});

for (const n of [3, 5]) test(`${n} knocks: the safe coughs and starts again`, () => {
  const G = at(SAFE, 4), seen = knocks(G, n);
  assert.equal(silence(G, seen).open, false);
  assert.deepEqual([of(seen, 'safe').length, G.keep.chain], [1, false]);
  seen.push(...knocks(G, 4));
  assert.equal(silence(G, seen).open, true);
});

test('one flat throw from 2 to 6 units away is one knock', () => {
  for (let d = 2; d <= 6.001; d += .25) {
    const G = at(SAFE, 8 - d), seen = run(G, 400, i => ({ throw: i < 2 }));
    assert.equal(of(seen, 'knocksafe').length, 1, `from ${d} away`);
  }
});

test('no throw from anywhere in front of the safe knocks twice, and nose to nose it knocks once', () => {
  const tally = { up: 0, flat: 0, low: 0 };
  for (const [name, inp] of [['up', { u: true }], ['flat', {}], ['low', { d: true }]])
    for (let d = .3; d <= 8.001; d += .1) {
      const G = at(SAFE, 8 - d), n = of(run(G, 400, i => ({ ...inp, throw: i < 2 })), 'knocksafe').length;
      assert.ok(n <= 1, `${name} from ${d.toFixed(1)} away: ${n}`);
      tally[name] += n;
      if (name === 'flat' && d < 1) assert.equal(n, 1, `flat from ${d.toFixed(1)}`);
    }
  assert.ok(tally.up > 0 && tally.low > 0, JSON.stringify(tally));
});

test('a skull that bounces to rest on the lid, or rolls up to the side, adds no knocks of its own', () => {
  const count = o => { const G = at(SAFE, -10); fly(G, o); return of(run(G, 240), 'knocksafe').length; };
  assert.equal(count({ x: 8.3, y: 12, vx: .65, vy: -15 }), 1, 'hard drop');
  assert.equal(count({ x: 9, y: 2.3, vx: 0, vy: 0 }), 0, 'set down');
  assert.equal(count({ x: 9, y: 2.9, vx: 0, vy: 0 }), 0, 'a small fall');
  assert.equal(count({ x: 7, y: .28, vx: KNOCK - 2, vy: 0 }), 0, 'a slow roll');
});

test('a low throw from a jump that touches the floor right before the safe is one knock', () => {
  // Both found by measuring: low throws from a jump that touch the floor right before the safe.
  for (const [x, when] of [[5.1, 4], [4, 30]]) {
    const G = at(SAFE, x), n = of(run(G, 300, i => ({ d: true, jump: i < 25, throw: i >= when && i < when + 2 })), 'knocksafe').length;
    assert.equal(n, 1, `from ${x} at tick ${when}`);
  }
});

test('a recall through the safe does not knock', () => {
  const G = at(SAFE, 0);
  Object.assign(G.s, { st: 'back', x: 14, y: 1, idle: 0 });
  const seen = run(G, 90);
  assert.equal(G.s.st, 'home');
  assert.equal(of(seen, 'knocksafe').length, 0);
});

test('a death forgets the knocks so far', () => {
  const G = at(SAFE, 4); knocks(G, 3); kill(G);
  const seen = knocks(G, 4);
  assert.deepEqual(of(seen, 'knocksafe').map(e => e.n), [1, 2, 3, 4]);
  assert.equal(silence(G, seen).open, true);
});

test('an open safe stays open after a death and after loading, and knocking does nothing', () => {
  const G = at(SAFE, 4); silence(G, knocks(G, 4));
  kill(G); place(G, 4);
  const H = at(SAFE, 4, { keep: unpack(pack(G.keep)) });
  assert.ok(H.keep.chain);
  for (const g of [G, H]) {
    assert.ok(safeOpen(g.keep, g.L.SAFES[0]));
    const seen = run(g, 300, i => ({ throw: i < 2 }));
    assert.deepEqual([of(seen, 'knocksafe'), of(seen, 'safe')], [[], []]);
  }
});

// ---- the offering box
const BOX = area({ BOXES: [{ x: 8, y: 0 }] });
const offering = (o, armour = 0, x = 4) => { const G = at(BOX, x, { keep: keepWith(o) }); G.p.armour = armour; return [G, run(G, 200, i => ({ throw: i < 2 }))]; };

test('a box hit by the skull takes 15 coins and gives armour back', () => {
  assert.equal(PRICE, 15);
  const [G, seen] = offering({ coins: ids(17) });
  assert.deepEqual(of(seen, 'offer'), [{ type: 'offer', x: 8, y: 0, ok: true }]);
  assert.deepEqual([G.p.armour, G.keep.spent, G.keep.coins.length, purse(G.keep)], [1, 15, 17, 2]);
});

test('one offering a throw, from any distance, and the next throw pays again', () => {
  for (const x of [8, 7, 6, 5, 3, 2]) {
    const [G, seen] = offering({ coins: ids(40) }, 0, x);
    assert.equal(of(seen, 'offer').length, 1, `from ${8 - x}`);
    G.p.armour = 0; place(G, x); G.p.armour = 0;
    assert.equal(of(run(G, 200, i => ({ throw: i < 2 })), 'offer').length, 1);
    assert.equal(G.keep.spent, 30);
  }
});

test('with too few coins or with gold on, the box takes nothing', () => {
  for (const [o, armour, why] of [[{ coins: ids(14) }, 0, 'poor'], [{ coins: ids(30), spent: 16 }, 0, 'poor'], [{ coins: ids(30) }, 2, 'gold']]) {
    const [G, seen] = offering(o, armour);
    assert.deepEqual(of(seen, 'offer').map(e => [e.ok, e.why]), [[false, why]]);
    assert.deepEqual([G.p.armour, G.keep.spent], [armour, o.spent ?? 0]);
  }
});

test('a recall past the box pays nothing', () => {
  const G = at(BOX, 0, { keep: keepWith({ coins: ids(20) }) });
  G.p.armour = 0; Object.assign(G.s, { st: 'back', x: 14, y: 1, idle: 0 });
  assert.equal(of(run(G, 90), 'offer').length, 0);
});

// ---- the three rewards
const broken = (keep, foes) => {
  const G = at(area({}, []), 0, { keep });
  G.en = [foe('candle', .1), ...foes];
  const seen = run(G, 1);
  assert.equal(of(seen, 'armour').length, 1);
  return G;
};
const crowd = () => [foe('beetle', 2.5), foe('bat', -2.5, 1, { st: 0 }), foe('beetle', 6), foe('pall', -3, 0, { hp: 3, act: 'rest', at: -99, cd: 99, hit: 0 })];

test('bell armour: breaking it pushes enemies within 4 units away, pallbearers are too heavy', () => {
  const G = broken(keepWith({ perks: ['bell'] }), crowd()), H = broken(newKeep(), crowd());
  run(G, 24); run(H, 24);
  const [c, b, bat, far, pall] = G.en, [c2, b2, bat2, far2, pall2] = H.en;
  for (const [what, e, o] of [['the one that hit', c, c2], ['beetle', b, b2], ['bat', bat, bat2]]) {
    assert.ok(Math.abs(e.x) > 4, `${what} is at ${e.x}`);
    assert.ok(Math.abs(e.x) > Math.abs(o.x) + 1.5, `${what}: ${e.x} against ${o.x}`);
  }
  assert.deepEqual([far.x, pall.x], [far2.x, pall2.x]);
  assert.ok(G.en.every(e => !('push' in e)), 'the push is over');
});

test('a pushed walker stops at an edge', () => {
  const a = { id: 'gap', SOLIDS: [box(-30, 3, -2, 0), box(7, 30, -2, 0)], CHECK: [{ x: -20, y: 0 }] };
  const G = at(a, 0, { keep: keepWith({ perks: ['bell'] }) });
  G.en = [foe('candle', .1), foe('beetle', 2.4)];
  run(G, 40);
  assert.ok(G.en[1].y > -.01 && G.en[1].x < 3.45, `${G.en[1].x},${G.en[1].y}`);
});

test('mourning armour: 3 s instead of 1.8 s safe after losing armour', () => {
  for (const [perks, safe] of [[[], 1.8], [['mourn'], 3]]) {
    for (const [when, dies] of [[safe - .1, false], [safe + .1, true]]) {
      const G = broken(keepWith({ perks }), []);
      assert.equal(G.p.inv, safe);
      G.en = []; run(G, Math.round(when * 60) - 1);
      G.en = [foe('candle', G.p.x + .1)];
      assert.equal(of(run(G, 1), 'die').length, dies ? 1 : 0, `${perks} at ${when}`);
    }
  }
});

const LOW = area({}, [box(6, 7, 0, 1, { low: true, hides: ['h1', 'h2'] })]);
const low = G => G.solids.find(s => s.low);
const lowThrow = (G, inp = { d: true }) => { const seen = run(G, 1, { ...inp, throw: true }), vx = G.s.vx; seen.push(...run(G, 300)); return [vx, seen]; };

test('iron boot: a low throw starts at 15 instead of 11 and breaks low masonry', () => {
  const [plain] = lowThrow(at(LOW, 1)), H = at(LOW, 1, { keep: keepWith({ perks: ['boot'] }) }), [iron, seen] = lowThrow(H);
  assert.deepEqual([plain, iron], [11, 15]);
  assert.equal(low(H).off, true);
  assert.equal(of(seen, 'crumble').filter(e => e.smash).length, 1);
});

test('without the boot the skull bounces off; with it, other throws do too', () => {
  for (const [perks, inp] of [[[], { d: true }], [['boot'], {}]]) {
    const G = at(LOW, 1, { keep: keepWith({ perks }) }), [, seen] = lowThrow(G, inp);
    assert.ok(of(seen, 'knock').length, 'it met the wall or the floor');
    assert.ok(!low(G).off);
    assert.equal(of(seen, 'crumble').length, 0);
  }
});

test('broken low masonry stays broken in this game, and is whole after loading unless its coins are taken', () => {
  const keep = keepWith({ perks: ['boot'] }), G = at(LOW, 1, { keep });
  lowThrow(G); kill(G);
  assert.equal(low(G).off, true);
  assert.ok(!LOW.SOLIDS[1].off, 'the level is shared and stays whole');
  assert.ok(!low(create({ area: LOW, keep: unpack(pack(keep)) })).off);
  assert.ok(!low(create({ area: LOW, keep: keepWith({ coins: ['h1'] }) })).off);
  assert.equal(low(create({ area: LOW, keep: keepWith({ coins: ['h2', 'h1'] }) })).off, true);
});

test('a reward applies at once', () => {
  const a = area({ GRAVES: [{ x: 1, y: 0, wants: 'shoe', perk: 'boot' }] }, [box(6, 7, 0, 1, { low: true })]);
  const G = at(a, 1, { keep: keepWith({ goods: ['shoe'] }) });
  run(G, 1);
  assert.equal(lowThrow(G)[0], 15);
  assert.equal(low(G).off, true);
});

// ---- the keep
const ALL = area({ COINS: [{ id: 'a', x: 3, y: .7 }], GOODS: [{ id: 'eye', x: 5, y: .7 }], GRAVES: [{ x: 7, y: 0, wants: 'eye', perk: 'mourn' }], BOXES: [{ x: -4, y: 0 }], SAFES: [{ x0: 14, x1: 16, y0: 0, y1: 2, knocks: 1, holds: 'chain' }] });

test('finds made in god mode do not reach the save', () => {
  const keep = keepWith({ coins: ids(20) }), before = structuredClone(keep), G = at(ALL, 0, { keep });
  setGod(G, true);
  const seen = run(G, 90, { r: true });
  place(G, 0, 0, -1); G.p.armour = 0; seen.push(...run(G, 90, i => ({ throw: i < 2 })));
  place(G, 11); seen.push(...run(G, 300, i => ({ throw: i < 2 })));
  assert.deepEqual(['coin', 'good', 'thanks', 'offer', 'safe'].map(t => of(seen, t).length), [1, 1, 1, 1, 1]);
  assert.deepEqual(keep, before);
  setGod(G, false);
  assert.equal(G.keep, keep);
});

test('every find writes the save', () => {
  const G = create({ keep: newKeep() });
  for (const t of ['check', 'tooth', 'coin', 'good', 'thanks', 'safe', 'offer', 'egg', 'bill', 'post']) { G.ev = [{ type: t }]; assert.ok(toSave(G), t); }
  for (const t of ['step', 'jump', 'die']) { G.ev = [{ type: t }]; assert.equal(toSave(G), null, t); }
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /toSave\(G\)/); assert.match(main, /step\(G, inp\); save\(\);/, 'and the game asks after every tick');
});

test('ids the level does not know do no harm', () => {
  const keep = keepWith({ coins: ['zz'], goods: ['nose'], given: ['ear'], eggs: ['ghost'], perks: ['wings'], teeth: ['y'] });
  const G = at(ALL, 0, { keep });
  run(G, 90, { r: true });
  assert.deepEqual([lying(G).coins, lying(G).teeth, G.keep.coins, purse(G.keep)], [[], [], ['zz', 'a'], 2]);
});

test('a level without any of it keeps its state free of it', () => {
  const G = at(area({}), 0), keys = Object.keys(G).join();
  run(G, 120, i => ({ r: true, throw: i % 40 < 2, d: i > 60, jump: i % 50 < 20 }));
  assert.equal(Object.keys(G).join(), keys);
});

test('the words of the graves', () => {
  assert.deepEqual(TX.plea_dentures, ['Mir fehlen die Fähne.', 'I mithed my teeth.']);
  assert.deepEqual(TX.plea_eye, ['Ich hab dich im Auge. Leider nicht dabei.', 'I had my eye on you. It is elsewhere.']);
  assert.deepEqual(TX.plea_shoe, ['Links ist es kalt.', 'It is cold on the left.']);
  assert.deepEqual(TX.thanks, ['Nimm meine Rüstung. Ich geh nicht mehr aus.', 'Take my armour. I no longer go out.']);
});

// ---- one throw, one knock, also where it comes back: off a step before the safe, off a wall behind it
const STEP = area({ SAFES: SAFE.SAFES }, [box(6, 7, 0, 1)]), BACKED = area({ SAFES: SAFE.SAFES }, [box(12, 13, 0, 6)]);
const blows = (a, x, inp) => of(run(at(a, x), 320, i => ({ ...inp, throw: i < 2 })), 'knocksafe').length;

test('a throw that comes back off a step or a wall is still one knock', () => {
  // Every one of these knocked twice when only the lid was counted once a throw.
  for (const [a, from, inp] of [[STEP, 1.4, {}], [BACKED, 2.2, { u: true }]])
    for (let i = 0; i <= 5; i++) assert.equal(blows(a, from + i / 100, inp), 1, `from ${from + i / 100}`);
  for (const a of [STEP, BACKED]) for (const inp of [{}, { u: true }, { d: true }])
    for (let x = -2; x <= 5.6; x += .2) assert.ok(blows(a, x, inp) <= 1, `${JSON.stringify(inp)} from ${x.toFixed(1)}`);
});

test('four such throws open the safe, the fifth would not have been needed', () => {
  const G = at(STEP, 1.42), seen = [];
  for (let i = 0; i < 4; i++) { place(G, 1.42); seen.push(...run(G, 100, n => ({ throw: n < 2 }))); }
  assert.deepEqual(of(seen, 'knocksafe').map(e => e.n), [1, 2, 3, 4]);
  assert.equal(silence(G, seen).open, true);
});

test('exactly 15 coins buy armour, 14 do not', () => {
  const [G, paid] = offering({ coins: ids(15) }), [H, poor] = offering({ coins: ids(14) });
  assert.deepEqual([of(paid, 'offer').map(e => e.ok), G.p.armour, G.keep.spent, purse(G.keep)], [[true], 1, 15, 0]);
  assert.deepEqual([of(poor, 'offer').map(e => e.ok), H.p.armour, H.keep.spent, purse(H.keep)], [[false], 0, 0, 14]);
});

test('knocks counted in god mode are not finished in the real run', () => {
  const keep = newKeep(), G = at(SAFE, 4, { keep });
  setGod(G, true); knocks(G, 4); setGod(G, false);
  assert.equal(of(run(G, 300), 'safe').length, 0);
  assert.equal(keep.chain, false);
  // And the count begins anew.
  const seen = knocks(G, 4);
  assert.deepEqual(of(seen, 'knocksafe').map(e => e.n), [1, 2, 3, 4]);
  assert.equal(silence(G, seen).open, true);
});

// ---- who the bell armour leaves alone, and where its shove ends
const belled = (a, foes) => { const G = at(a, 0, { keep: keepWith({ perks: ['bell'] }) }); G.en = foes; G.p.inv = 99; broke(G); return G; };
// Runs the shove out and checks every tick.
const watch = (G, ok) => { for (let i = 0; i < 30; i++) { tick(G); G.p.inv = 99; G.en.forEach(ok); } };

test('bell armour leaves stones and the candle up on the coffin where they are', () => {
  const G = belled(area({}), [foe('rock', 1, 4, { w: .6, h: 1 }), foe('candle', 1, 2.2, { ride: true }), foe('beetle', 1.5)]);
  assert.deepEqual(G.en.map(e => !!e.push), [false, false, true]);
});

test('the shove ends at a wall, for walkers and for bats', () => {
  const G = belled(area({}, [box(3, 4, 0, 3), box(-4, -3, 0, 3)]), [foe('beetle', 1.5), foe('bat', -1.5, 1)]);
  watch(G, e => assert.ok(Math.abs(e.x) + e.w <= 3.001, `${e.k} at ${e.x}`));
  assert.ok(G.en.every(e => !e.push));
});

const YARD = area({ MARKS: { arena: { x0: -3, x1: 30 } } });

test('nothing of the procession is shoved out of its yard', () => {
  const G = belled(YARD, [foe('beetle', -1.5, 0, { form: true })]);
  watch(G, e => e.push && assert.ok(e.x - e.w >= -3.001, `at ${e.x}`));
});

test('a shoved escort leaves the procession for good', () => {
  const lead = foe('pall', 14, 0, { form: true, hp: 3, act: 'walk', at: 0, hit: 0, cd: 99 });
  // It flies past the reach within which the second escort is put back in step (4.5).
  const G = belled(YARD, [lead, foe('beetle', 2, 0, { form: true, escort: 1 })]);
  watch(G, () => {});
  assert.ok(G.en[1].st && G.en[1].x > 4.5 && G.en[1].x < 8, `at ${G.en[1].x}`);
});

test('the iron boot changes the low throw only', () => {
  for (const [inp, vx] of [[{}, 13.5], [{ u: true }, 7.5], [{ d: true }, 15]]) assert.equal(lowThrow(at(LOW, 1, { keep: keepWith({ perks: ['boot'] }) }), inp)[0], vx);
});

test('nothing is taken or said on the end card', () => {
  const G = at(ALL, 3);
  G.phase = 'end';
  assert.equal(of(run(G, 5), 'coin').length, 0);
});
