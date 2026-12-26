// The Tacker and his nails, the rings with a wider bite and the checkpoint that gives no armour back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, hurt, DT } from '../src/sim/sim.js';
import { TACKER, tacker } from '../src/sim/tacker.js';
import { CHAIN } from '../src/sim/chain.js';
import { newKeep } from '../src/sim/keep.js';
import { aim } from '../src/sim/bot.js';

const { quarter } = LEVELS;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = () => ({}), each) => { const ev = []; for (let i = 0; i < n; i++) { ev.push(...tick(G, inp(i))); each?.(i); } return ev; };
const of = (ev, type) => ev.filter(e => e.type === type);
const put = (G, x, y = 0, f = 1) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, inv: 0, f, ground: true }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); };
// In the quarter at a spot, with only the Tackers of the named places (all of them: no name).
function at(x, y = 0, only, o) {
  const G = create({ area: 'quarter', ...o });
  if (only) G.en = G.en.filter(e => only.includes(e.x));
  put(G, x, y); return G;
}
// A level of one's own with Tackers put in by hand.
const room = (solids, o) => ({ id: 'room', SOLIDS: [box(-60, 60, -2, 0), ...solids], CHECK: [{ x: -30, y: 0 }], ...o });
function hall(solids = [], spawn = [], x = 0, o) {
  const G = create({ area: room(solids, { SPAWN: spawn.map(([x, y = 0]) => ({ k: 'tacker', x, y })) }), ...o });
  put(G, x); return G;
}
const nail = (x, y = TACKER.y, d = -1) => ({ x, y, d, go: 0 });

test('the numbers', () => assert.deepEqual(TACKER, { sight: 12, up: 2.6, wind: .7, rest: 1.5, v: 9, y: 1.3, r: .12, range: 14 }));

test('the quarter has its seven Tackers, and only an area with one has nails', () => {
  assert.deepEqual(quarter.SPAWN.filter(e => e.k === 'tacker').map(e => [e.x, e.y]), [[40, 0], [56, 0], [74, 0], [529.5, 11], [536, 9.6], [603, 2.6], [664, -5.4]]);
  const G = create({ area: 'quarter' }), e = G.en.find(e => e.k === 'tacker');
  assert.deepEqual([e.w, e.h, e.hp, e.act, e.at, G.nails], [.42, 1.5, 1, 'watch', 0, []]);
  assert.ok(!('nails' in create()), 'no new field in the cemetery');
  for (const t of quarter.SPAWN) assert.ok(quarter.SOLIDS.some(s => s.y1 === t.y && t.x - .42 >= s.x0 && t.x + .42 <= s.x1), `the Tacker at ${t.x} stands on a floor`);
});

test('he warns for .7 s, shoots a level nail and rests 1.5 s', () => {
  const G = hall([], [[10]]), seen = [];
  for (let i = 0; i < 300; i++) { G.p.inv = 99; for (const e of tick(G)) seen.push([e.type, i]); if (seen.at(-1)?.[0] === 'tack' && seen.at(-1)[1] === i) { const n = G.nails.at(-1); assert.deepEqual([n.y, n.d], [1.3, -1]); assert.ok(Math.abs(n.x - (10 - .6 - 9 * DT)) < 1e-9, `${n.x}`); } }
  const when = t => seen.filter(s => s[0] === t).map(s => s[1]), wind = when('tackwind'), shot = when('tack');
  assert.ok(wind.length >= 2 && shot.length >= 2);
  // He looks for .3 s before he aims: no warning out of nowhere in the first tick.
  assert.ok(Math.abs((wind[0] + 1) * DT - .3) <= DT + 1e-9, `the look before he aims took ${(wind[0] + 1) * DT}`);
  assert.ok(Math.abs((shot[0] - wind[0]) * DT - .7) < 2 * DT, `warning ${(shot[0] - wind[0]) * DT}`);
  assert.ok(Math.abs((wind[1] - shot[0]) * DT - 1.5) < 3 * DT, `rest ${(wind[1] - shot[0]) * DT}`);
});

test('he sees 12 far and 2.6 up or down, not farther, and does not aim at the dead', () => {
  for (const [x, y, sees] of [[-1.9, 0, true], [-2.1, 0, false], [21.9, 0, true], [22.1, 0, false], [5, 2.5, true], [5, 2.7, false]]) {
    const G = hall([], [[10]], x); if (y) Object.assign(G.p, { y, base: y }), G.solids.push(box(x - 1, x + 1, y - .3, y, 'ledge'));
    assert.equal(of(run(G, 90), 'tackwind').length > 0, sees, `hero at ${x}, ${y}`);
  }
  const G = hall([], [[10]], 5); G.p.dead = 99;
  assert.equal(of(run(G, 200), 'tackwind').length, 0);
});

test('a nail started 1.7 to 4.5 units away misses a hero who jumps on the spot', () => {
  for (let gap = 1.7; gap <= 4.5001; gap += .1) for (const jump of [true, false]) {
    const G = at(53, 0, []); G.nails = [nail(53 + gap)];
    run(G, 90, i => ({ jump: jump && i < 20 }));
    assert.equal(G.p.armour, jump ? 1 : 0, `gap ${gap.toFixed(1)}, ${jump ? 'jumping' : 'standing'}`);
  }
});

test('a nail stops at masonry, not at ledges, and ends after 14 units', () => {
  const G = hall([box(3, 4, 1, 2), box(-6, -5, 1, 2, 'ledge')], [], 30);
  G.nails = [nail(8, 1.3), nail(0, 1.3), nail(0, 3, 1)];
  const ev = run(G, 40);
  assert.deepEqual(of(ev, 'nailstick').map(e => [+e.x.toFixed(1) <= 4, e.y]), [[true, 1.3]], 'one stuck in the block');
  assert.equal(G.nails.length, 2, 'the one through the ledge flies on');
  assert.ok(G.nails[0].x < -5);
  const ev2 = run(G, 90);
  assert.deepEqual([G.nails.length, of(ev2, 'nailstick').length], [0, 0], 'both are spent without a sound');
});

test('the nails of the first Tacker never pass his board', () => {
  // standing, walking back and forth, hopping: the clumsy ways in front of the board
  for (const play of [() => ({}), i => ({ r: i % 120 < 40, l: i % 120 >= 60 && i % 120 < 100 }), i => ({ jump: i % 41 < 15, r: i % 120 < 30, l: i % 120 >= 60 && i % 120 < 90 })]) for (const x of [30, 30.6, 35.5, 36.4]) {
    const G = at(x, 0, [40]); let shots = 0;
    run(G, 720, play, () => { G.p.inv = 0; shots += of(G.ev, 'tack').length; for (const n of G.nails) assert.ok(n.x > 37.55, `nail at ${n.x}`); assert.equal(G.p.armour, 1); if (G.p.x > 36.6) put(G, x); });
    assert.ok(shots >= 3, `${shots} shots at ${x}`);
  }
});

test('a kick from x 27.5 to 30 goes under the bench and kills him, a flat throw never does', () => {
  const tryIt = (x, aimed) => { const G = at(x, 0, [40]); run(G, 140, i => ({ ...aimed, throw: i > 1 && i < 6 }), () => { G.p.inv = 1; }); return !G.en[0].live; };
  for (let x = 27.5; x <= 30.001; x += .25) assert.ok(tryIt(x, { d: true }), `kick from ${x}`);
  for (let x = 26; x <= 36.5; x += .25) assert.ok(!tryIt(x, {}), `flat throw from ${x}`);
});

test('a hero who stands still is hit by every Tacker but the first', () => {
  for (const [tx, x, y] of [[56, 46, 0], [56, 53, 0], [74, 66, 0], [74, 72, 0], [529.5, 525, 11], [536, 533.5, 9.6], [603, 592.5, 2.6], [664, 660, -5.4]]) {
    const G = at(x, y, [tx]), ev = run(G, 240);
    assert.ok(of(ev, 'armour').length === 1, `Tacker ${tx} against ${x}: ${of(ev, 'armour').length}`);
  }
});

test('a nail in the air vanishes with the Tacker who shot it, and only that one', () => {
  const G = hall([], [[10], [-10]], 0);
  for (let i = 0; i < 300 && G.nails.length < 2; i++) tick(G);
  assert.equal(G.nails.length, 2);
  const [a] = G.en;
  Object.assign(G.s, { st: 'fly', x: a.x - .6, y: 1, vx: 12, vy: 2, idle: 0 });
  const ev = tick(G);
  assert.deepEqual([a.live, of(ev, 'kill').map(e => e.k), G.nails.map(n => n.d)], [false, ['tacker'], [1]]);
  assert.ok(G.s.vx < 0, 'the skull comes back off him');
});

test('a nail and a respawn in the same tick leave no nail', () => {
  const G = at(10, 0, [40]); G.p.dead = DT / 2; G.nails = [nail(3.4, 1.3), nail(20)];
  const ev = tick(G);
  assert.equal(of(ev, 'respawn').length, 1);
  assert.deepEqual([G.nails, G.p.armour, G.p.dead], [[], 1, 0]);
});

test('a nail hurts once: it passes the dead, and whoever is still blinking takes none', () => {
  const G = at(53, 0, []); G.p.armour = 0; G.nails = [nail(54), nail(56)];
  const ev = run(G, 40);
  assert.deepEqual([of(ev, 'die').length, of(ev, 'armour').length, G.deaths, G.nails.length], [1, 0, 1, 1], 'the second flies over him');
  const all = run(G, 200);
  assert.deepEqual([of(all, 'respawn').length, of(all, 'die').length, G.nails, G.p.armour], [1, 0, [], 1]);
  const H = at(53, 0, []); H.p.inv = 9; H.nails = [nail(54)]; run(H, 30);
  assert.deepEqual([H.p.armour, H.nails], [1, []]);
});

test('a nail knocks him off the chain once, hanging or standing on his skull', () => {
  const level = { id: 'ring', SOLIDS: [box(-60, 60, -12, -10)], RINGS: [{ id: 'a', x: 0, y: 6 }], CHECK: [{ x: -30, y: -10 }] };
  for (const onSkull of [false, true]) {
    const G = create({ area: level, keep: { ...newKeep(), chain: true } });
    const y = onSkull ? 6.28 : 2;
    put(G, 0, y); Object.assign(G.p, { ground: onSkull, hang: !onSkull, onSkull });
    Object.assign(G.s, { st: 'bite', ring: level.RINGS[0], x: 0, y: 6, vx: 0, vy: 0, len: 4, free: onSkull, rise: 0, top: 0, fresh: true, held: true });
    G.nails = [nail(1, y + .8), nail(3, y + .8)];
    const ev = run(G, 40, () => ({ throw: true }));
    assert.deepEqual([of(ev, 'armour').length, of(ev, 'die').length, G.p.armour, G.p.hang, G.p.onSkull, G.s.st !== 'bite'], [1, 0, 0, false, false, true], onSkull ? 'on the skull' : 'hanging');
  }
});

test('the boot stuns him: no shot while he sees stars', () => {
  const G = hall([], [[5]], -6), [e] = G.en; G.p.inv = 99;
  Object.assign(G.boot, { st: 'fly', x: 4.3, y: .4, vx: 9, vy: 0, t: 0, spent: false });
  const ev = run(G, 70);
  assert.deepEqual([of(ev, 'stun').map(s => s.k), of(ev, 'tackwind').length, e.live, e.act], [['tacker'], 0, true, 'watch']);
  assert.ok(of(run(G, 120), 'tack').length >= 1, 'awake he shoots again');
});

test('the bell armour pushes him, and he stops at the edge of his roof', () => {
  for (const [perks, moved] of [[[], false], [['bell'], true]]) {
    const level = { id: 'roofs', SOLIDS: [box(-30, 3, -2, 0), box(7, 30, -2, 0)], CHECK: [{ x: -20, y: 0 }], SPAWN: [{ k: 'tacker', x: 2, y: 0 }] };
    const G = create({ area: level, keep: { ...newKeep(), perks } }); put(G, 0);
    hurt(G, -1); run(G, 40);
    const [e] = G.en;
    assert.equal(e.x > 2.2, moved, `${perks}: ${e.x}`);
    assert.ok(e.x < 3.45 && Math.abs(e.y) < .01, `${e.x}, ${e.y}`);
  }
});

test('aim() knows him: under the board only the kick, in the open a throw that finds him', () => {
  for (const [x, y, tx, want] of [[29, 0, 40, 'low'], [46, 0, 56, null], [533.5, 9.6, 536, null], [592.5, 2.6, 603, null]]) {
    const G = at(x, y, [tx]), kind = aim(G, G.en[0]);
    assert.ok(want ? kind === want : kind, `from ${x}: ${kind}`);
    run(G, 140, i => ({ u: kind === 'up', d: kind === 'low', throw: i > 1 && i < 6 }), () => { G.p.inv = 1; });
    assert.ok(!G.en[0].live, `the ${kind} throw from ${x}`);
  }
});

test('a Tacker of the formation is put where he belongs from outside, and shoots past who stands before him', () => {
  const G = hall([], [[10]], 0), [e] = G.en; e.form = true;
  G.en.push({ k: 'pall', x: 6, y: 0, hx: 6, hy: 0, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 3, live: true, stun: 0, w: 1.6, h: 2.2, form: true, act: 'rest', at: -99, cd: 99, hit: 0 });
  const ev = run(G, 150, () => ({}), () => { e.x = 11; });
  assert.deepEqual([of(ev, 'tack').length, of(ev, 'armour').length, e.x, e.y], [1, 1, 11, 0]);
});

test('reach .9 bites at .85 and a plain ring does not; the clothes pegs add .3 to every ring', () => {
  const bites = (ring, off, perks = []) => {
    const G = create({ area: { id: 'r', SOLIDS: [box(-30, 30, -2, 0)], RINGS: [ring], CHECK: [{ x: 0, y: 0 }] }, keep: { ...newKeep(), chain: true, perks } });
    put(G, 0); G.p.tHeld = true;
    Object.assign(G.s, { st: 'fly', x: -off, y: ring.y + 13 * DT * DT, vx: 0, vy: 0, idle: 0, held: true });
    tick(G, { throw: true });
    return G.s.st === 'bite';
  };
  const plain = { id: 'p', x: 0, y: 5 }, wide = { id: 'w', x: 0, y: 5, reach: .9 };
  assert.equal(CHAIN.reach, .6);
  assert.deepEqual([bites(wide, .85), bites(plain, .85), bites(plain, .55), bites(wide, .95)], [true, false, true, false]);
  assert.deepEqual([bites(plain, .85, ['peg']), bites(plain, .95, ['peg']), bites(wide, 1.15, ['peg']), bites(wide, 1.25, ['peg'])], [true, false, true, false]);
  assert.deepEqual([...new Set(quarter.RINGS.filter(r => r.id !== 'arena').map(r => r.reach))], [.9]);
  assert.equal(quarter.RINGS.find(r => r.id === 'arena').reach, undefined);
});

test('without armour he is still without it after nib, and has it after eaves', () => {
  for (const [name, check, x, y, armour] of [['nib', 7, 482.5, 8, 0], ['eaves', 8, 543.4, 7.8, 1]]) {
    const G = create({ area: 'quarter', check }); G.en = []; put(G, x, y); G.p.armour = 0;
    const ev = run(G, 60, i => ({ r: i < 40 }));
    assert.deepEqual([of(ev, 'check').length, quarter.CHECK[G.check].name, G.p.armour], [1, name, armour]);
  }
  assert.deepEqual(quarter.CHECK.filter(c => c.bare).map(c => c.name), ['nib']);
  // A death there does give it back.
  const G = create({ area: 'quarter', check: 8 }); G.en = []; G.p.inv = 0; G.p.armour = 0; hurt(G, 1); run(G, 240);
  assert.deepEqual([G.check, G.p.x, G.p.armour, G.p.dead], [8, 484, 1, 0]);
});

test('clumsy play among the Tackers: nobody dead is hurt, and no nail outlives a respawn', () => {
  let shots = 0, lost = 0, backs = 0;
  for (const [check, x, y] of [[0, 30, 0], [0, 45, 0], [0, 62, 0], [9, 528, 11], [10, 594, 2.6], [11, 656, -3.4]]) for (let seed = 1; seed <= 6; seed++) {
    const G = create({ area: 'quarter', check, seed }); put(G, x, y);
    let r = seed * 977 + x | 0, keys = {};
    const rand = () => (r = Math.imul(r, 1664525) + 1013904223 >>> 0) / 4294967296;
    for (let i = 0; i < 2400; i++) {
      if (i % 12 === 0) keys = { l: rand() < .25, r: rand() < .35, u: rand() < .15, d: rand() < .2, jump: rand() < .2, throw: rand() < .3 };
      const dead = G.p.dead > 0, armour = G.p.armour;
      tick(G, keys);
      const hit = G.ev.filter(e => e.type === 'armour' || e.type === 'die').length;
      assert.ok(hit <= 1, `two blows in one tick at ${i}`);
      if (dead) assert.equal(hit, 0, `a blow on the dead at ${i}`);
      if (G.ev.some(e => e.type === 'respawn')) { backs++; assert.deepEqual(G.nails, []); assert.equal(G.p.armour, 1); }
      for (const n of G.nails) assert.ok(G.en[n.of].live && n.go <= TACKER.range + 1e-9 && Number.isFinite(n.x));
      assert.ok(G.nails.length <= G.en.length);
      shots += of(G.ev, 'tack').length; lost += armour && !G.p.armour ? 1 : 0;
    }
  }
  assert.ok(shots > 50 && lost > 5 && backs > 5, `${shots} shots, ${lost} armours, ${backs} respawns`);
});
