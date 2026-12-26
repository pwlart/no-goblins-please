import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, DT } from '../src/sim/sim.js';
import { BOOT } from '../src/sim/boot.js';
import { setGod } from '../src/sim/spot.js';
import { TX } from '../src/texts.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
const FLAT = { id: 'flat', SOLIDS: [box(-60, 60, -2, 0)], CHECK: [{ x: 0, y: 0 }] };
const PITS = { id: 'pits', SOLIDS: [box(-6, 1, -2, 0)], CHECK: [{ x: 0, y: 0 }] };
const WALLED = { id: 'walled', SOLIDS: [box(-30, 30, -2, 0), box(2, 3, 0, 8)], CHECK: [{ x: 0, y: 0 }] };
function at(area = FLAT, x = 0, f = 1) {
  const G = create({ area }); G.en = [];
  Object.assign(G.p, { x, y: 0, base: 0, build: 0, inv: 0, f }); Object.assign(G.s, { x, y: 1.3 });
  return G;
}
const foe = (k, x, y = 0, o) => ({ k, x, y, hx: x, hy: y, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 1, live: true, w: k === 'pall' ? 1.6 : .42, h: k === 'beetle' ? .7 : k === 'bat' ? .6 : k === 'pall' ? 2.2 : 1.2, stun: 0, ...o });
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}, each) => { const seen = []; for (let i = 0; i < n; i++) { seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); each?.(i); } return seen; };
// One low throw, and the head is back on the neck before the next.
function low(G) { const ev = tick(G, { d: true, throw: true }); for (let i = 0; i < 400 && (G.s.st !== 'home' || G.boot.st !== 'on'); i++) tick(G); assert.equal(G.s.st, 'home'); return ev; }
// The next low throw is the one that takes the boot along.
const fifth = G => { G.kicks = BOOT.every - 1; return tick(G, { d: true, throw: true }); };

test('the numbers', () => assert.deepEqual(BOOT, { every: 5, v: [9, 8], stun: 1.2 }));

test('every low throw is a kick, other throws are not', () => {
  const G = at(); assert.deepEqual(G.boot.st, 'on');
  assert.equal(low(G).filter(e => e.type === 'kick').length, 1);
  for (const inp of [{ throw: true }, { u: true, throw: true }, { u: true, d: true, throw: true }]) { const ev = tick(G, inp); assert.ok(ev.some(e => e.type === 'throw') && !ev.some(e => e.type === 'kick')); run(G, 300); }
  assert.equal(G.kicks, 1);
});

test('the fifth kick takes the boot along, and every fifth after it', () => {
  const G = at(), sent = [];
  for (let i = 1; i <= 15; i++) if (low(G).find(e => e.type === 'kick').boot) sent.push(i);
  assert.deepEqual(sent, [5, 10, 15]);
});

test('a kick with the boot leaves the head on exactly the path of a plain low throw', () => {
  const A = at(), B = at(); A.kicks = BOOT.every - 1;
  for (let i = 0; i < 240; i++) {
    const inp = { d: i < 3, throw: i < 3, r: i > 60 };
    tick(A, inp); tick(B, inp);
    assert.deepEqual([A.p.x, A.p.y, A.p.vx, A.s.x, A.s.y, A.s.vx, A.s.vy, A.s.st], [B.p.x, B.p.y, B.p.vx, B.s.x, B.s.y, B.s.vx, B.s.vy, B.s.st], `tick ${i}`);
    if (i === 0) assert.deepEqual([A.boot.st, B.boot.st], ['fly', 'on']);
  }
});

// The arc goes over a beetle close by (the rolling head is for those): it meets one further out, on the way down.
for (const [k, x0, y0] of [['beetle', 6, 0], ['bat', 3, 1], ['candle', 3, 0]]) test(`the boot stuns a ${k} for 1.2 s and does it no harm`, () => {
  const G = at(); fifth(G); G.s.x = -40; // the head is out of the way
  G.en = [foe(k, x0, y0)]; const e = G.en[0];
  let when = -1, x = 0, t = 0, ticks = 0;
  for (let i = 0; i < 200; i++) {
    G.s.st === 'fly' && (G.s.x = -40);
    const ev = tick(G);
    if (when < 0 && ev.some(v => v.type === 'stun')) { when = i; x = e.x; t = e.t; assert.ok(Math.abs(e.stun - BOOT.stun) < 2 * DT); }
    else if (e.stun > 0) { ticks++; assert.deepEqual([e.x, e.t], [x, t], 'stands still'); }
  }
  assert.ok(when >= 0, 'never met it'); assert.ok(e.live); assert.equal(e.hp, 1);
  assert.ok(Math.abs(ticks * DT - BOOT.stun) < .05, `${ticks} ticks`);
  assert.ok(e.stun <= 0 && e.t > t, 'and then it goes on');
});

test('only the first one it meets is stunned', () => {
  const G = at(); fifth(G);
  G.en = [foe('candle', 2.5), foe('candle', 4.5)];
  let stuns = 0; for (let i = 0; i < 200; i++) { G.s.x = -40; stuns += tick(G).filter(e => e.type === 'stun').length; }
  assert.equal(stuns, 1);
});

test('the boot passes a pallbearer, a stone and the candle on the coffin', () => {
  const G = at(); fifth(G);
  G.en = [foe('pall', 3, 0, { form: true, act: 'rest', at: 0, hit: 0, cd: 9 }), foe('candle', 3, 0, { ride: true }), foe('rock', 2, 0, { w: .6, h: 1 })];
  const ev = run(G, 200, {}, () => { G.s.x = -40; });
  assert.ok(!ev.some(e => e.type === 'stun')); assert.ok(G.en.every(e => !(e.stun > 0)));
});

test('the boot right at the candle on the coffin does not stun it', () => {
  // A kick from the ground stays below the coffin's top, so the boot is put there by hand. Off the coffin, the same aim hits.
  for (const ride of [true, false]) {
    const G = at(); fifth(G); G.s.x = -40;
    G.en = [foe('pall', 3, 0, { form: true, act: 'rest', at: 0, hit: 0, cd: 9 }), foe('candle', 3, 2.2, { ride })];
    Object.assign(G.boot, { st: 'fly', x: 3, y: 2.6, vx: 0, vy: 0, t: 0, spent: false });
    assert.equal(tick(G).some(e => e.type === 'stun'), !ride, `ride ${ride}`);
  }
});

test('an escort beetle stunned on the march goes its own way afterwards, without a jump', () => {
  const G = at({ ...FLAT, MARKS: { arena: { x0: -50, x1: 50 } } }); fifth(G);
  // It marches ahead of its bearers, at 6.
  G.en = [foe('pall', 9.8, 0, { form: true, act: 'walk', at: 0, hit: 0, cd: 99 }), foe('beetle', 6, 0, { form: true, escort: 1 })]; const e = G.en[1];
  G.form.st = 'fight'; let was = e.x, stunned = false;
  for (let i = 0; i < 200; i++) { G.s.x = -40; G.p.inv = 9; tick(G); if (e.stun > 0) stunned = true; if (stunned) assert.ok(Math.abs(e.x - was) < .1, `jumped ${e.x - was}`); was = e.x; }
  assert.ok(stunned);
});

test('touching a stunned beetle still hurts', () => {
  const G = at(); G.en = [foe('beetle', 0, 0, { stun: 1 })];
  assert.ok(run(G, 2).some(e => e.type === 'armour'));
});

test('left alone the boot lies and comes home by itself', () => {
  const G = at(); fifth(G); const seen = new Set();
  run(G, 300, {}, () => seen.add(G.boot.st));
  assert.deepEqual([...seen], ['fly', 'lie', 'back', 'on']);
});

test('recalling the head brings the boot back at once', () => {
  const G = at(); fifth(G); run(G, 10); assert.equal(G.boot.st, 'fly');
  tick(G, { throw: true }); assert.equal(G.boot.st, 'back');
  run(G, 60); assert.equal(G.boot.st, 'on');
});

test('it comes back through walls', () => {
  const G = at(WALLED, 0); fifth(G); run(G, 20);
  assert.ok(G.boot.x < 2, 'it bounced off the wall'); assert.equal(G.boot.st, 'fly');
  Object.assign(G.p, { x: 8 }); tick(G, { throw: true });
  run(G, 120); assert.equal(G.boot.st, 'on');
});

test('lying on a rising coffin it goes up with the lid', () => {
  const G = at({ ...FLAT, SOLIDS: [box(-30, 30, -20, -18)], LIFTS: [{ x0: -12, x1: 12, low: 0, high: 4.5, phase: 0 }] }, -4);
  const l = G.lifts[0]; fifth(G);
  let was = G.boot.x, up = 0;
  for (let i = 0; i < 200 && G.boot.st !== 'back' && G.boot.st !== 'on'; i++) {
    G.s.st = 'home'; tick(G);
    if (G.boot.st === 'on' || G.boot.st === 'back') break;
    assert.ok(Math.abs(G.boot.x - was) < .2, `tick ${i}: jumped from ${was} to ${G.boot.x}`); was = G.boot.x;
    assert.ok(G.boot.y >= l.y1 - 1e-9, `tick ${i}: under the lid`);
    if (G.boot.st === 'lie' && l.y1 > .1 && l.y1 < 4.4) up++;
  }
  assert.ok(up > 20, `only ${up} ticks lying on the rising lid`);
});

test('over a pit it comes back', () => {
  for (const f of [1, -1]) { const G = at(PITS, f > 0 ? .5 : -5.5, f); fifth(G); let lowest = 0; run(G, 400, {}, () => { lowest = Math.min(lowest, G.boot.y); }); assert.equal(G.boot.st, 'on'); assert.ok(lowest > -12, `${lowest}`); }
});

test('while the boot is out, the fifth kick is a bare one', () => {
  const G = at(); fifth(G); G.s.st = 'home'; G.kicks = 2 * BOOT.every - 1; run(G, 1); const was = [G.boot.x, G.boot.vx];
  const k = tick(G, { d: true, throw: true }).find(e => e.type === 'kick');
  assert.ok(k && !k.boot); assert.ok(G.boot.x > was[0], 'still on its old way');
});

test('death puts the boot back; the count of kicks stays', () => {
  const G = at(); fifth(G); run(G, 10);
  G.p.armour = 0; G.p.inv = 0; G.en = [foe('beetle', G.p.x, 0)]; assert.ok(tick(G).some(e => e.type === 'die'));
  assert.equal(G.boot.st, 'on'); run(G, 200); assert.ok(!G.p.dead); assert.equal(G.boot.st, 'on'); assert.equal(G.kicks, BOOT.every);
});

test('a god mode rescue puts it back too', () => {
  const G = at(); setGod(G, true); fifth(G); G.p.y = -60; assert.ok(tick(G).some(e => e.type === 'rescue')); assert.equal(G.boot.st, 'on');
});

test('run speed and jump height are the same without the boot', () => {
  const go = out => {
    const G = at(); if (out) { fifth(G); G.s.st = 'home'; }
    const a = [];
    for (let i = 0; i < 100; i++) { if (out) Object.assign(G.boot, { st: 'lie', t: 0, x: -30, y: 0, vx: 0, vy: 0 }); tick(G, { r: true, jump: i > 30 && i < 60 }); a.push([G.p.x, G.p.y, G.p.vx, G.p.vy]); }
    return a;
  };
  assert.deepEqual(go(true), go(false));
});

test('the line', () => assert.deepEqual(TX.boot, ['Kopfsache. Mit Fuß.', 'Headwork. With a foot.']));
