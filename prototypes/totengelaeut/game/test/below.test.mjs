// The dark below the cemetery, package A: the trial pit (x 15.8 to 43, under y -12). The runs of a scripted player are in
// below-play.mjs, the search for traps is flood-below.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, step, sync, THROWS } from '../src/sim/sim.js';
import * as rules from '../src/sim/sim.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { newKeep, pack, unpack, stamp } from '../src/sim/keep.js';
import { floorAt, hitBox, oneWay } from '../src/sim/core.js';
import { setGod, safeGround } from '../src/sim/spot.js';
import { vaultWay } from '../src/sim/ways.js';
import { beam, lit, stretchAt, inVault, LOOK } from '../src/sim/below.js';
import { flood, traps } from './flood.mjs';
import { wild } from './wild.mjs';
import { K, side, seed, hand, rand, at, begin, put, STONES, drive, until, toss, hops, walk, ladder, seq, wait, cross, trial } from './below-play.mjs';

const L = LEVELS.cemetery, open = o => ({ ...newKeep(), eggs: ['porter'], ...o }), lamp = { f: -1, k: { d: true } };
const run = (G, n, k = K()) => { const ev = []; for (let i = 0; i < n; i++) { step(G, typeof k === 'function' ? k(i) : k); ev.push(...G.ev); } return ev; };
const of = (ev, type) => ev.filter(e => e.type === type);
// Ticks until the head is on the neck again, after one press.
const called = G => { step(G, K({ throw: true })); let n = 1; for (; G.s.st !== 'home' && n < 300; n++) step(G, K()); return n; };
// The head lies on the bed of the black water; he stands on the bank.
const sunk = (o, x = 32.6) => { const G = at(x, -19.2, open(o)); drive(G, toss(G, lamp)); run(G, 180); assert.ok(G.s.wet && G.s.st === 'fly', 'the head is not in the water'); return G; };

const golden = JSON.parse(readFileSync(new URL('golden-wild.json', import.meta.url), 'utf8'));
const above = area => { const got = wild(rules, area), want = Object.fromEntries(Object.entries(golden).filter(([k]) => k.startsWith(area))); assert.ok(Object.keys(want).length > 10); assert.deepEqual(got, want); };
test('wild keys above ground run as before the dark, state for state: cemetery', () => above('cemetery'));
test('wild keys above ground run as before the dark, state for state: quarter', () => above('quarter'));

test('into pit 40 he falls and lives, on the lower deck, from 40 places and at a run', () => {
  assert.deepEqual(L.SPIKES.filter(s => s.x0 < 350).map(s => s.x0), [14, 56, 93, 150, 208, 216, 232]);
  assert.deepEqual(L.BELOW.map(b => [b.id, b.pit]), [['trial', { x0: 40, x1: 42.6, y: -3 }]]);
  const down = (G, keys, why) => {
    const armour = G.p.armour; run(G, 240, keys);
    assert.deepEqual([!!G.p.dead, G.p.armour, G.below?.id], [false, armour, 'trial'], why);
    assert.ok(G.p.ground && G.p.y < -19 && G.p.x > 31.6 && G.p.x < 42.6, `${why}: at ${G.p.x},${G.p.y}`);
  };
  for (let i = 0; i < 40; i++) {
    const G = begin(newKeep(), 40.31 + 1.98 * i / 39, .1); G.p.ground = false; down(G, K(), `drop ${i}`);
  }
  // With a run or a short hop, from either side: the grate keeps him off the upper deck.
  for (const d of [-1, 1]) for (const from of [1, 2.5, 5]) for (const jump of [false, true]) {
    const G = begin(newKeep(), d > 0 ? 40 - from : 42.6 + from, 0), lip = d > 0 ? 39.8 : 42.8;
    let hopped = false; down(G, () => { if (G.p.ground && G.p.y < -12) return K(); const hop = jump && !hopped && (G.p.x - lip) * d > 0; if (hop) hopped = true; return side(d, { jump: hop }); }, `run ${d} from ${from}, hop ${jump}`);
  }
});

test('the other seven pits stay deadly', () => {
  for (const k of L.SPIKES.filter(s => s.x0 < 350)) {
    const G = begin(newKeep(), (k.x0 + k.x1) / 2, k.y + 1.2); G.p.ground = false; // under the coffin lifts of 208 and 216
    const ev = run(G, 120);
    assert.equal(of(ev, 'die')[0]?.why, 'spikes', `pit ${k.x0}`); assert.equal(G.below, undefined);
  }
});

test('Up tilts the look in a quarter of a second, level again when let go; above ground nothing tilts', () => {
  const G = at(33, -19.2);
  run(G, 18, K({ u: true })); assert.equal(G.below.look, 1); assert.ok(Math.abs(beam(G).dy - Math.sin(.6)) < 1e-9);
  run(G, 18); assert.equal(G.below.look, 0); assert.equal(beam(G).dy, 0);
  run(G, 18, K({ d: true })); assert.equal(G.below.look, -1);
  run(G, 18, K({ u: true, d: true })); assert.equal(G.below.look, 0);
  const H = at(20, 0); run(H, 18, K({ u: true })); assert.equal(H.below, undefined); assert.equal(beam(H).dy, 0);
});

test('a throw with Up flies below as it does above, and the look is level while the head is away', () => {
  const G = at(33, -19.2), H = at(20, 0); for (const g of [G, H]) { run(g, 1, K({ l: true })); put(g, g.p.x, g.p.y); }
  for (const g of [G, H]) run(g, 1, K({ u: true, throw: true }));
  assert.deepEqual([G.s.vx, G.s.vy], [H.s.vx, H.s.vy]); assert.equal(G.s.vy, THROWS.up[1]);
  run(G, 17, K({ u: true, throw: true })); assert.equal(G.s.st, 'fly'); assert.equal(G.below.look, 0);
});

test('a throw in the jump under the low ceiling begins below it', () => {
  for (const k of [{ u: true }, {}]) {
    const G = at(33, -19.2); run(G, 1, K({ l: true })); put(G, 33, -19.2);
    let n = 0; run(G, 1, K({ jump: true })); while (G.p.vy > 0 && n++ < 60) run(G, 1, K({ jump: true }));
    assert.ok(G.p.y + 1.3 + G.s.r > -16, 'the head would not be in the ceiling'); run(G, 1, K({ ...k, jump: true, throw: true }));
    assert.ok(G.s.y < -16 && Math.abs(G.s.x - G.p.x) < 1, `head at ${G.s.x},${G.s.y}, he at ${G.p.x}`);
    run(G, 10); assert.ok(G.s.y < -16);
  }
});

test('the head in the water lies there until it is called, from the black water home within a second from anywhere', () => {
  const G = sunk(); run(G, 1800); assert.deepEqual([G.s.st, !!G.s.wet], ['fly', true]); assert.ok(Math.abs(G.s.y - (-22 + G.s.r)) < .01, `it lies at ${G.s.y}`);
  assert.ok(called(G) <= 60);
  const heads = [[22, -21], [26, -21.7], [31.2, -21.7], [38, -19.7], [42, -19.7]], stands = [[17, -19.2], [33, -19.2], [39, -20.1], [42, -20.1], [21, -15.4], [39, -15.4]];
  for (const [hx, hy] of heads) for (const [x, y] of stands) {
    const g = at(x, y, open()); Object.assign(g.s, { st: 'fly', x: hx, y: hy, vx: 0, vy: 0, idle: 0 }); run(g, 2);
    if (g.s.st === 'home') continue; // he stands on it: picked up
    const most = hx < 35 ? 60 : 90; // the drain basin under the pit is only wet, and as far from the other end as it gets
    assert.ok(g.s.wet, `head at ${hx} is not wet`); assert.ok(called(g) <= most, `head at ${hx},${hy}, he at ${x},${y}`);
  }
});

test('the window loses its focus while the head lies in the water: one press still calls it home', () => {
  const G = at(32.6, -19.2, open()); run(G, 1, K({ l: true })); put(G, 32.6, -19.2); run(G, 90, K({ d: true, throw: true })); // the key is still down
  run(G, 900); assert.deepEqual([G.s.st, !!G.s.wet], ['fly', true]); // what clearInput leaves: nothing held
  assert.ok(called(G) <= 60);
});

test('black water rinses him back to his bank, unhurt, and counts', () => {
  const G = at(32.6, -19.2), armour = G.p.armour;
  for (const [n, d] of [[1, -1], [2, -1]]) {
    let ev = []; for (let i = 0; i < 200 && !of(ev, 'rinse').length; i++) ev = run(G, 1, side(d));
    assert.equal(of(ev, 'rinse')[0]?.n, n); assert.deepEqual([G.p.x, G.p.y, G.p.armour, !!G.p.dead, G.below.rinsed], [32.6, -19.2, armour, false, n]); run(G, 90);
  }
  // From the far bank, with the head in the air.
  put(G, 20, -19.2); Object.assign(G.s, { st: 'fly', x: 26, y: -17.5, vx: 0, vy: 6, idle: 0 });
  let ev = []; for (let i = 0; i < 200 && !of(ev, 'rinse').length; i++) ev = run(G, 1, side(1));
  assert.equal(of(ev, 'rinse')[0]?.n, 3); assert.deepEqual([G.p.x, G.p.y, G.p.armour], [32.6, -19.2, armour]);
  run(G, 60); assert.equal(G.s.st, 'home');
});

test('the events of the dark: in, splash, stones on, fading, stones off, out', () => {
  const G = begin(open(), 32.6, -19.2); let ev = run(G, 3);
  assert.deepEqual(of(ev, 'below').map(e => [e.in, e.id]), [[true, 'trial']]);
  const solid = () => G.solids.filter(s => s.ghost).map(s => !s.off);
  assert.deepEqual(solid(), [false, false, false]);
  run(G, 1, K({ l: true })); put(G, 32.6, -19.2); ev = run(G, 1, K({ d: true, throw: true })); ev.push(...run(G, 180));
  assert.equal(of(ev, 'splash').length, 1); assert.deepEqual(of(ev, 'ghosts').map(e => e.on), [true]); assert.equal(G.below.glow, .9); assert.deepEqual(solid(), [true, true, true]);
  ev = run(G, 1, K({ throw: true })); ev.push(...run(G, 30)); assert.equal(of(ev, 'fading').length, 1); assert.deepEqual(solid(), [true, true, true]); assert.ok(G.below.glow > 0 && G.below.glow < .9);
  ev = run(G, 60); assert.deepEqual(of(ev, 'ghosts').map(e => e.on), [false]); assert.deepEqual(solid(), [false, false, false]);
  put(G, 42, -10); ev = run(G, 3); assert.deepEqual(of(ev, 'below').map(e => [e.in, e.id]), [[false, undefined]]); assert.equal(G.below, undefined);
  assert.ok(!G.en.some(e => e.deep), 'the foes from below are still about'); assert.deepEqual([G.s.wet, G.s.f, G.s.in], [undefined, undefined, undefined]);
});

test('the beam points up from a wet head, else where he looks, and reaches 3 in a draught', () => {
  const G = at(33, -19.2);
  assert.deepEqual(beam(G), { x: 33, y: -19.2 + 1.3, dx: G.p.f, dy: 0, reach: LOOK.reach, wet: false });
  G.below.look = .5; const b = beam(G); assert.ok(Math.abs(b.dx - G.p.f * Math.cos(.3)) < 1e-9 && Math.abs(b.dy - Math.sin(.3)) < 1e-9);
  Object.assign(G.s, { st: 'fly', f: -1, x: 30, y: -17 }); const c = beam(G); assert.ok(c.dx < 0 && c.dy < 0 && c.x === 30 && c.y === -17);
  G.s.wet = true; assert.deepEqual(beam(G), { x: 30, y: -17, dx: 0, dy: 1, reach: LOOK.reach, wet: true });
  const D = at(33, -19.2, newKeep(), { area: { ...L, DRAUGHTS: [{ x0: 30, x1: 36, y0: -20, y1: -16 }] } });
  assert.equal(beam(D).reach, LOOK.dim);
  // lit() and the beam agree about the draught.
  const e = { x: 28, y: -19.2 + .7, h: 1 }, E = at(33, -19.2); E.p.f = D.p.f = -1; // the porter's grate is the other way
  assert.ok(lit(E, e), 'five units ahead is lit'); assert.ok(!lit(D, e), 'and not in a draught');
});

test('rinsed out of the water he loses the hold of a biting head, and it comes home', () => {
  const G = sunk(); called(G); Object.assign(G.keep, { chain: true }); G.p.x = 27; G.p.y = G.p.base = -20; G.p.ground = false;
  Object.assign(G.s, { st: 'bite', ring: { id: 'over', x: 27, y: -17, reach: .9 }, x: 27, y: -17, len: 2, free: false });
  const ev = run(G, 1); assert.equal(of(ev, 'rinse').length, 1);
  assert.deepEqual([G.s.st, G.s.ring, G.p.hang, G.p.onSkull, of(ev, 'recall').length], ['back', null, false, false, 1]);
  run(G, 90); assert.equal(G.s.st, 'home');
});

test('the black water does not solve itself: with the head never thrown nobody gets over it', () => {
  const over = (G, gen, secs = 40) => { let got = false; drive(G, gen, secs, g => { got ||= g.p.x < 21.4 && g.p.ground; }); return got; };
  const porterless = [
    ['never throws, porter closed', 0, [], G => seq(() => walk(G, 32.6))],
    ['never throws, porter open', 24, ['porter'], G => (function* () { for (;;) { yield K(); yield* walk(G, 32.6); if ((yield* hops(G, STONES, -1)) === undefined) return; } })()],
  ];
  for (const [name, late, eggs, gen] of porterless) {
    let out = 0, dead = 0; for (let i = 0; i < 20; i++) { seed(i); hand.late = late; const G = at(39, -20.1, open({ eggs: [...eggs] })); if (over(G, gen(G))) out++; if (G.p.dead) dead++; }
    assert.deepEqual([out, dead], [0, 0], name);
  }
  // Holding left and hopping blindly, in three rhythms.
  for (const every of [1, 20, 45]) for (let i = 0; i < 20; i++) {
    const G = at(39, -20.1, open()), got = over(G, (function* () { for (let t = 0;; t++) yield side(-1, { jump: G.p.ground ? !G.p.jHeld && (t + i) % every === 0 : G.p.vy > 0 }); })(), 30);
    assert.ok(!got && !G.p.dead, `every ${every}, seed ${i}`);
  }
});

test('whoever never looks up does not get past the porter', () => {
  for (let i = 0; i < 20; i++) {
    seed(i); const G = at(39, -20.1); let k = K(), left = 0, past = false;
    for (let n = 0; n < 1800; n++) { if (left-- <= 0) { left = rand() * 30; const d = rand(); k = { l: d > .3, r: d < .2, u: false, d: rand() < .2, jump: rand() < .5, throw: rand() < .5 }; } step(G, k); past ||= G.p.x < 34.4; }
    assert.deepEqual([past, G.keep.eggs.includes('porter'), !!G.p.dead], [false, false, false], `seed ${i}`);
  }
});

test('the porter opens to a look up, never to a level one or one down', () => {
  const stand = (x, k) => { const G = at(x, x > 37.6 ? -20.1 : -19.2); G.p.f = -1; for (let n = 0; n < 300; n++) { step(G, K(k)); if (G.keep.eggs.includes('porter')) return n / 60; } return null; };
  const xs = []; for (let x = 35.4; x < 42.2; x += .2) xs.push(x);
  assert.equal(xs.length, 34);
  assert.deepEqual(xs.filter(x => stand(x, {}) !== null || stand(x, { d: true }) !== null), []);
  for (let x = 35.4; x < 37.45; x += .2) { const t = stand(x, { u: true }); assert.ok(t !== null && t > .45 && t < .8, `from ${x.toFixed(1)}: ${t}`); }
  // Walking, jumping and level throwing before it opens nothing.
  for (let s = 1; s <= 20; s++) {
    seed(s); const G = at(37, -19.2); for (let n = 0; n < 1800; n++) step(G, side(n % 120 < 60 ? -1 : 1, { jump: n % 47 < 12, throw: n % (61 + s) === 0 }));
    assert.ok(!G.keep.eggs.includes('porter'), `seed ${s}`);
  }
});

test('jumping at the porter without Up opens nothing, from anywhere near him', () => {
  // A jump under the low ceiling holds the head level with his face for longer than he needs. From 10 ticks on every hold
  // gives the same jump there.
  let all = 0; const opened = [];
  for (let i = 0; i <= 132; i++) for (let hold = 1; hold <= 12; hold++) for (const d of [false, true]) for (const running of [false, true]) {
    const x = 31.9 + i * .05, G = at(x, x > 37.6 ? -20.1 : -19.2), f = x < 34.7 ? 1 : -1; G.p.f = f; all++;
    for (let n = 0; n < 45; n++) step(G, side(running ? f : 0, { d, jump: n < hold }));
    if (G.keep.eggs.includes('porter')) opened.push(`x ${x.toFixed(2)}, held ${hold}${d ? ', Down' : ''}${running ? ', running' : ''}`);
  }
  assert.ok(all > 6000);
  assert.deepEqual(opened.slice(0, 5), [], `${opened.length} of ${all}`);
});

test('a look up half counted in the test mode is not finished after it', () => {
  for (const ticks of [20, 29, 45]) { // short of opening him, and past it (then only the trial keep has him open)
    const G = at(36, -19.2); G.p.f = -1; setGod(G, true); run(G, ticks, K({ u: true })); assert.ok(G.below.gaze > .15, `${G.below.gaze} after ${ticks}`); setGod(G, false);
    let n = 0; while (n < 120 && !G.keep.eggs.includes('porter')) { step(G, K({ u: true })); n++; }
    assert.ok(n > 28 && n < 60, `after ${ticks} ticks in the mode: open ${n} ticks after it`);
  }
});

test('a throw beside any block begins on his side of it, never in the masonry', () => {
  const inside = (G, x, y, rx, ry0, ry1) => G.solids.find(o => !o.off && !oneWay(o) && x + rx > o.x0 && x - rx < o.x1 && y + ry1 > o.y0 && y + ry0 < o.y1);
  const spots = [], base = at(39, -20.1), { x0, x1 } = LEVELS.cemetery.BELOW[0];
  for (const o of base.solids.filter(o => !oneWay(o) && o.x1 > x0 && o.x0 < x1 && o.y1 > -24 && o.y0 <= -12)) for (const x of [o.x0 - .301, o.x0 - .4, o.x1 + .301, o.x1 + .4]) for (const from of [-18.5, -14.6]) {
    const y = floorAt(base, x, from); if (x > x0 && x < x1 && y >= -20.1 && !inside(base, x, y, .3, 0, 1.5)) spots.push([x, y]);
  }
  for (let x = 16.9; x < 42.4; x += .7) for (const from of [-18.5, -14.6]) { const y = floorAt(base, x, from); if (y >= -20.1 && !inside(base, x, y, .3, 0, 1.5)) spots.push([x, y]); }
  const moves = [[0, 0], [8, 0], [0, 4], [0, 9], [0, 14], [8, 9], [0, 22]], bad = []; let all = 0;
  for (const [x, y] of spots) for (const f of [-1, 1]) for (const k of [{ d: true }, {}, { u: true }]) for (const [runs, jumps] of moves) {
    const G = at(x, y); if (G.p.x !== x || Math.abs(G.p.y - y) > .01) continue; // in the black water
    G.en = []; G.p.f = f; for (let n = 0; n < runs; n++) step(G, side(f, k)); for (let n = 0; n < jumps; n++) step(G, K({ ...k, jump: true }));
    if (G.p.f !== f) G.p.f = f; step(G, K({ ...k, jump: jumps > 0, throw: true })); if (G.s.st !== 'fly') continue; all++;
    const say = w => bad.push(`${w}: from ${x.toFixed(2)},${y} facing ${f} ${JSON.stringify(k)} run ${runs} jump ${jumps}`);
    if (inside(G, G.s.x, G.s.y, 0, 0, 0)) say('begins in masonry');
    for (let n = 0; n < 60 && G.s.st === 'fly'; n++) {
      const was = { x: G.s.x, y: G.s.y }; step(G, K()); if (G.s.st !== 'fly') break;
      if (Math.hypot(G.s.x - was.x, G.s.y - was.y) > .6) { say(`thrown from ${was.x.toFixed(1)},${was.y.toFixed(1)} to ${G.s.x.toFixed(1)},${G.s.y.toFixed(1)}`); break; }
      if (!n && inside(G, G.s.x, G.s.y, G.s.r - .002, .002 - G.s.r, G.s.r - .002)) say('stays in masonry');
    }
  }
  assert.ok(all > 4000, `${all} throws from ${spots.length} places`);
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} of ${all}`);
});

test('the test mode switched off in the porter gate kills nobody, and from the bed the light reaches every stone', () => {
  for (let x = 34.2; x <= 35.6; x += .1) for (const chain of [false, true]) {
    const G = at(37, -19.2, { ...newKeep(), chain }); setGod(G, true); G.keep.eggs.push('porter'); step(G, K()); put(G, x, -19.2); step(G, K()); setGod(G, false); run(G, 60);
    const masonry = () => G.solids.some(o => !o.off && !oneWay(o) && hitBox(G.p, o.x0, o.x1, o.y0, o.y1 - .02)), from = G.p.x, away = from < 34.85 ? -1 : 1;
    assert.ok(!G.p.dead && !masonry(), `at ${x.toFixed(1)}, chain ${chain}: at ${from.toFixed(2)},${G.p.y.toFixed(2)}`);
    run(G, 30, side(away)); assert.ok((G.p.x - from) * away > 1 && !G.p.dead && !masonry(), `at ${x.toFixed(1)}, chain ${chain}: from ${from.toFixed(2)} only to ${G.p.x.toFixed(2)}`);
  }
  const G = at(32.6, -19.2, open()); let all = 0, free = 0;
  for (const [x0, x1] of STONES.slice(0, 3)) for (const x of [x0, (x0 + x1) / 2, x1]) for (const dx of [-1.2, 0, 1.2]) { Object.assign(G.s, { st: 'fly', wet: true, x: Math.max(22, Math.min(31.2, x + dx)), y: -21.72 }); all++; if (lit(G, { x, y: -19.2, h: 0 })) free++; }
  assert.equal(free, all);
});

test('natural throws from the bank wake the stones', () => {
  let all = 0, good = 0;
  for (const k of [{ d: true }, {}, { u: true }]) for (const move of ['standing', 'running', 'jumping']) for (let x = 31.8; x <= 37.31; x += .25) {
    const G = begin(open(), Math.min(37.3, x + (move === 'standing' ? 0 : .5)), -19.2); G.p.f = -1; step(G, K()); G.p.f = -1;
    const go = move === 'standing' ? {} : { l: true }; run(G, move === 'standing' ? 1 : move === 'running' ? 6 : 10, K({ ...go, ...k, jump: move === 'jumping' })); step(G, K({ ...k, throw: true }));
    let shone = false; for (let i = 0; i < 240; i++) { step(G, K()); shone = G.below?.glow > 0; } all++; if (shone) good++;
  }
  assert.ok(all > 150 && good >= all * .9, `${good} of ${all}`);
});

test('without the head he hops over the stones, also jumping well before the edge', () => {
  const hop = function* (G, [x0, x1], off) {
    const p = G.p, f = p.on; yield* until(() => p.x - f.x0 < .2 + off, side(-1), 200);
    for (let t = 0; t < 200; t++) { if (G.ev.some(e => e.type === 'rinse')) return 'rinsed'; if (p.ground && t > 2 && p.x < x1 + .3 && p.x > x0 - .3) break; const mid = Math.max(x0 + .35, Math.min(x1 - .35, p.x)), a = mid - p.x; yield side(Math.abs(a) < .12 ? 0 : a, { jump: t < 40 }); }
    yield* until(() => Math.abs(p.vx) < .5, K(), 60);
  };
  for (const late of [0, 24, 40]) for (const sloppy of [0, .5]) for (let s = 1; s <= 20; s++) {
    seed(s); hand.late = late; const G = at(32.6, -19.2, open());
    const r = drive(G, (function* () {
      yield* toss(G, lamp); if (yield* until(() => G.below.glow > 0, K(), 150)) return 'no stones';
      if (!sloppy) return yield* hops(G, STONES, -1);
      for (const st of STONES) { const e = yield* hop(G, st, sloppy * ((s * 37 % 100) / 100)); if (e) return e; }
    })());
    assert.ok(r.ok && G.p.x < 21.6, `late ${late}, sloppy ${sloppy}, seed ${s}: ${r.why}`);
  }
});

test('stones going under his feet hurt nobody, and he is across at the second try', () => {
  hand.late = 0;
  for (const chain of [false, true]) for (const [i, [, x1]] of STONES.slice(0, 3).entries()) for (let s = 1; s <= 10; s++) {
    seed(s); const G = at(32.6, -19.2, open({ chain })), armour = G.p.armour; let carried = 0;
    const r = drive(G, (function* () {
      yield* toss(G, lamp); yield* until(() => G.below.glow > 0, K(), 200); const e = yield* hops(G, STONES.slice(0, i + 1), -1); if (e) return e;
      yield* wait(s * 3); yield K({ throw: true }); while (G.p.ground && G.p.x < x1 + .4 && !G.ev.some(e => e.type === 'rinse')) { carried++; yield K(); if (carried > 300) return 'the stone stays'; }
      yield* until(() => G.p.ground && G.p.x > 32 && G.s.st === 'home', K(), 300); if (G.p.armour !== armour) return 'armour lost'; return yield* cross(G);
    })(), 40);
    assert.ok(r.ok, `stone ${i}, chain ${chain}, seed ${s}: ${r.why}`); assert.ok(carried >= 54, `it carried ${carried} ticks`);
  }
});

test('into the water with the head in it, then across: unhurt', () => {
  hand.late = 0;
  for (let s = 1; s <= 40; s++) {
    seed(s); const G = at(32.6, -19.2, open()), armour = G.p.armour;
    const r = drive(G, (function* () { yield* toss(G, lamp); yield* until(() => G.ev.some(e => e.type === 'rinse'), side(-1), 300); yield* until(() => G.p.ground && G.s.st === 'home', K(), 200); if (G.p.armour !== armour) return 'armour'; return yield* cross(G); })(), 40);
    assert.ok(r.ok, `seed ${s}: ${r.why}`);
  }
});

test('a stone that comes never moves or hurts him', () => {
  // Feet below the top of a stone, jumping or falling: with or without the stones he moves alike.
  for (const [x0, x1] of STONES.slice(0, 3)) for (const x of [x0 + .1, (x0 + x1) / 2, x1 - .1]) for (const y of [-19.45, -19.3, -19.23]) for (const vy of [-4, 0, 6]) {
    const two = [false, true].map(shine => {
      const G = at(32.6, -19.2, open()); Object.assign(G.p, { x, y, vy, ground: false, on: null, base: y }); if (shine) { G.below.glow = .9; sync(G); }
      const way = []; for (let i = 0; i < 4; i++) { if (shine) G.below.glow = .9; step(G, K()); way.push([G.p.x, G.p.y, G.p.armour, !!G.p.dead]); } return way;
    });
    assert.deepEqual(two[1], two[0], `at ${x},${y} vy ${vy}`);
  }
});

test('hopping at the rim of the pit changes the stretch once, not every time', () => {
  const G = begin(open({ eggs: ['ladder-trial', 'porter'] }), 42, -2.3); const board = L.SOLIDS.filter(s => s.grows === 'ladder-trial').map(s => s.y1).filter(y => y < -12).sort((a, b) => b - a)[0];
  run(G, 1); put(G, 42, board); const ev = run(G, 900, i => K({ jump: G.p.ground ? !G.p.jHeld : i % 40 < 6 }));
  assert.equal(of(ev, 'below').length, 1);
});

test('the scripted way goes through the trial pit, however late the keys come', () => {
  for (const late of [0, 24, 40]) for (let s = 1; s <= 20; s++) {
    seed(s); hand.late = late; const G = begin(); const r = drive(G, trial(G));
    assert.ok(r.ok && G.p.y === 0, `late ${late}, seed ${s}: ${r.why}`);
  }
});

test('the whole way also with the chain, the boot and both', () => {
  for (const o of [{ chain: true }, { perks: ['boot'] }, { chain: true, perks: ['boot'] }]) for (const late of [0, 40]) for (let s = 1; s <= 20; s++) {
    seed(s); hand.late = late; const G = begin({ ...newKeep(), ...o }), r = drive(G, trial(G));
    assert.ok(r.ok, `${JSON.stringify(o)}, late ${late}, seed ${s}: ${r.why}`);
  }
});

test('the second fall, with the ladder down: up again from 40 places, at 24 late within 8.5 s', () => {
  for (const late of [0, 24, 40]) for (let i = 0; i < 40; i++) {
    seed(i + 1); hand.late = late; const G = begin({ ...newKeep(), eggs: ['ladder-trial'] }, 40.31 + 1.98 * i / 39, .1); G.p.ground = false;
    const r = drive(G, (function* () { yield* until(() => G.p.ground, K()); yield* wait(18); return yield* ladder(G, 41.3, 42.6, 0, late); })(), 20);
    assert.ok(r.ok, `late ${late}, place ${i}: ${r.why}`); if (late === 24) assert.ok(r.n <= 8.5 * 60, `place ${i}: ${(r.n / 60).toFixed(1)} s`);
  }
});

// The traps: from every place the search finds, is there a way on? Rows as in the plan.
const search = async (query, places) => {
  const u = new URL('flood-below.mjs', import.meta.url); u.search = query + (places ? `&places=${places.join(';')}` : '');
  return flood(u.href);
};
const clear = (r, what, min = 1) => { assert.deepEqual(traps(r), [], what); assert.ok(r.nodes.size >= min, `${what}: only ${r.nodes.size} places`); };
test('nothing traps him: with everything found, and with the finds taken away from anywhere', async () => {
  const all = await search('eggs=ladder-trial,porter&open=1&chain=1&glow=1'); clear(all, 'all open, chain, boot', 100);
  const places = [...all.nodes.values()].filter(n => n.y < -12 || n.y < -1).map(n => `${n.x},${n.y}`);
  for (const [what, q] of [['finds taken away anywhere', 'from=1'], ['only the porter, stones gone under his feet', 'eggs=porter&from=1'], ['only the ladder', 'eggs=ladder-trial&from=1']]) clear(await search(q, places), what, 50);
});
test('nothing traps him: on the first fall, and with the porter open and the stones there', async () => {
  for (const [what, q, min] of [['first fall, nothing found', '', 10], ['first fall, chain', 'chain=1', 10], ['porter open, stones there', 'eggs=porter&glow=1', 50], ['porter open, stones, chain', 'eggs=porter&glow=1&chain=1', 50]]) clear(await search(q), what, min);
});

test('saved below, he comes back to the last lantern, with the ladder exactly if he had it', () => {
  for (const eggs of [[], ['ladder-trial']]) for (const wet of [false, true]) {
    const G = wet ? sunk({ eggs: [...eggs, 'porter'] }) : at(21, -19.2, { ...newKeep(), eggs: [...eggs] });
    const back = unpack(pack(stamp(G))), H = create({ area: 'cemetery', check: back.check, keep: back }); step(H, K());
    assert.deepEqual([H.check, H.p.x, H.p.y, H.below, H.s.st, H.s.wet, H.en.filter(e => e.deep).length], [0, 0, 0, undefined, 'home', undefined, 0]);
    assert.equal(H.solids.filter(s => s.grows === 'ladder-trial' && !s.off).length > 0, eggs.length > 0);
  }
});

test('a death below returns to the last lantern and leaves nothing of the dark', () => {
  const G = sunk(); G.p.armour = 0; G.p.inv = 0; G.en.find(e => e.deep).x = G.p.x; G.en.find(e => e.deep).y = G.p.y; G.en.find(e => e.deep).hx = G.p.x;
  run(G, 1); assert.ok(G.p.dead, 'the beetle did not get him'); const ev = run(G, 200);
  assert.equal(of(ev, 'respawn').length, 1); assert.deepEqual([G.p.x, G.p.y, G.below, G.s.st, G.s.wet, G.s.f, G.en.filter(e => e.deep).length], [0, 0, undefined, 'home', undefined, undefined, 0]);
  assert.ok(G.solids.filter(s => s.ghost).every(s => s.off));
});

test('the test mode below: switched off on a board, after a deadly fall, and with the head in the water', () => {
  const G = at(39, 0); setGod(G, true); const board = L.SOLIDS.filter(s => s.grows === 'ladder-trial')[4];
  G.keep.eggs.push('ladder-trial'); step(G, K()); put(G, (board.x0 + board.x1) / 2, board.y1); run(G, 5); assert.equal(G.p.y, board.y1); setGod(G, false); run(G, 120);
  assert.deepEqual([!!G.p.dead, G.p.y < -12, G.keep.eggs.includes('ladder-trial')], [false, true, false]);
  const D = at(39, 0); setGod(D, true); put(D, 24.8, -19.2); run(D, 40); D.p.y = -45; step(D, K()); assert.deepEqual([!!D.p.dead, D.p.y < -12], [false, true]);
  const W = at(32.6, -19.2, open()); setGod(W, true); drive(W, toss(W, lamp)); run(W, 180); assert.ok(W.s.wet); setGod(W, false); run(W, 30);
  assert.ok(!W.p.dead && W.s.st === 'fly' && W.s.wet); assert.ok(called(W) <= 60);
  // Where the grate comes back, with the chain.
  const H = at(39, 0, { ...newKeep(), chain: true }); setGod(H, true); H.keep.eggs.push('ladder-trial'); step(H, K()); put(H, 39.8, -15.4); step(H, K()); setGod(H, false); run(H, 60); assert.ok(!H.p.dead);
});

test('wild keys below: never in masonry, the head never long away', () => {
  let longest = 0;
  for (let s = 1; s <= 25; s++) {
    let r = s * 7919, k = K(), left = 0, away = 0; const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
    const G = at(19.3, -14, { ...newKeep(), chain: s % 2 === 0, perks: s % 3 ? [] : ['boot'] });
    for (let i = 0; i < 2400; i++) {
      if (left-- <= 0) { left = rnd() * 40; const d = rnd(); k = { l: d > .55, r: d < .45, u: rnd() < .3, d: rnd() < .3, jump: rnd() < .5, throw: rnd() < .5 }; }
      step(G, k); away = G.s.st === 'home' ? 0 : away + 1; longest = Math.max(longest, away);
      const inside = G.solids.some(o => !o.off && !['ledge', 'crumble', 'lift', 'shutter'].includes(o.kind) && G.p.x > o.x0 + .05 && G.p.x < o.x1 - .05 && G.p.y + .7 > o.y0 && G.p.y + .1 < o.y1 - .05);
      assert.ok([G.p.x, G.p.y, G.s.x, G.s.y, G.p.vx].every(Number.isFinite) && !inside && (G.below || !G.en.some(e => e.deep)), `seed ${s}, tick ${i}, at ${G.p.x},${G.p.y}`);
      if (!G.below || G.p.dead) break; // the beetle may get him, with two blows
    }
  }
  assert.ok(longest < 8 * 60, `${(longest / 60).toFixed(1)} s`);
});

test('safe ground from inside a tomb above a stretch stays above, from inside masonry below stays below', () => {
  const G = create(), solids = G.solids.filter(s => !s.off && !['ledge', 'crumble', 'lift'].includes(s.kind));
  let n = 0;
  for (const b of L.BELOW) for (const s of solids) {
    if (s.y1 <= -12 || s.x1 <= b.x0 || s.x0 >= b.x1) continue;
    for (let x = Math.max(s.x0, b.x0) + .1; x < Math.min(s.x1, b.x1); x += .7) for (const y of [s.y1 - .1, (Math.max(s.y0, -12) + s.y1) / 2, Math.max(s.y0, -12) + .2]) {
      const w = safeGround(G, x, y); n++; assert.ok(w && w.y > -12, `from ${x},${y}: ${JSON.stringify(w)}`);
    }
  }
  assert.ok(n > 100);
  const w = safeGround(G, 17, -21); assert.ok(w.y < -12, JSON.stringify(w));
});

test('below is not the vault: no giant, spikes only six deep, the bot knocks on no safe', () => {
  assert.ok(!inVault(L, { x: 30, y: -19 }) && inVault(L, { x: 364, y: -24 }) && stretchAt(L, { x: 30, y: -19 })?.id === 'trial' && !stretchAt(L, { x: 30, y: 0 }));
  const G = at(33, -19.2); assert.equal(vaultWay(G), null);
  const W = at(33, -19.2); W.away = { x: 400, y: -24 }; run(W, 30); assert.deepEqual(W.away, { x: 400, y: -24 }, 'only the vault ends being away');
  const A = { ...L, MARKS: { ...L.MARKS, giant1: { x: 20, y: 8 } }, SPIKES: [...L.SPIKES, { x0: 32, x1: 34, y: -3 }] };
  const H = at(33, -19.2, newKeep(), { area: A }); run(H, 30); assert.deepEqual([!!H.p.dead, H.giant.seen], [false, false]);
  const J = at(33, -19.2, newKeep(), { area: { ...L, SPIKES: [...L.SPIKES, { x0: 32, x1: 34, y: -19.4 }] } }); assert.ok(J.p.dead, 'within its own depth it still kills');
});
