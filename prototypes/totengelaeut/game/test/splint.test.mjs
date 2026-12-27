// Madame Splint: the whole fight as a late hand plays it, every window the player has, her steps from phase to phase, what
// a death, a save and a wild player make of it, and the grave. Literal test names: the runner cuts this file into parts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, hurt, DT } from '../src/sim/sim.js';
import { newKeep, toSave, unpack } from '../src/sim/keep.js';
import { bot } from '../src/sim/bot.js';
import { grip, GAME } from '../src/sim/grip.js';
import { setGod, startAt } from '../src/sim/spot.js';
import { SPLINT, bossWay } from '../src/sim/splint.js';
import { tick, put, dice, blows, arena, begins, play, steady } from './splint-hand.mjs';

const { quarter } = LEVELS, M = quarter.MARKS.splint;
const run = (G, n, inp = () => ({}), each) => { const ev = []; for (let i = 0; i < n; i++) { const e = tick(G, inp(i)); ev.push(...e); each?.(i, e); } return ev; };
const of = (ev, type) => ev.filter(e => e.type === type);
const doors = G => G.solids.filter(s => s.lock).map(s => !s.off);
const span = (a, b, by) => Array.from({ length: Math.round((b - a) / by) + 1 }, (_, i) => a + i * by);
// Parked at 706 in phase 2, in the act that is asked for.
const parked = (x, act, o) => arena(x, { ...begins(2), act, ...o });
// The head somewhere in the air, thrown.
const skull = (G, x, y, vx, vy, o) => Object.assign(G.s, { st: 'fly', x, y, vx, vy, idle: 0, low: false, held: false, ...o });
const somewhere = seed => 691 + dice(seed)() * 4;

// ---- the whole fight

function whole(from, to, late, least) {
  const R = []; for (let seed = from; seed <= to; seed++) R.push(play(arena(683), { seed, late }));
  assert.deepEqual(R.map((r, i) => (r.won ? 0 : from + i)).filter(Boolean), [], 'seeds that lost');
  const clean = R.filter(r => !r.blows).length;
  assert.ok(clean >= least, `${clean} of ${R.length} untouched`);
  for (const r of R) {
    assert.deepEqual(of(r.ev, 'phase').map(e => e.n), [1, 2, 3]);
    assert.deepEqual(of(r.ev, 'bosshit').map(e => [e.phase, e.hp]), [[1, 1], [1, 0], [2, 2], [2, 1], [2, 0], [3, 2], [3, 1], [3, 0]]);
    assert.deepEqual(of(r.ev, 'egg').map(e => e.id), r.blows ? ['splint'] : ['splint', 'pin']);
  }
}
// 200 seeds in four parts each: at least 190 of 200 with armour left at 24 ticks, 170 at 40.
test('the whole fight up to 24 ticks late, coffins a quarter of that, seeds 1 to 50', () => whole(1, 50, 24, 48));
test('the whole fight up to 24 ticks late, coffins a quarter of that, seeds 51 to 100', () => whole(51, 100, 24, 48));
test('the whole fight up to 24 ticks late, coffins a quarter of that, seeds 101 to 150', () => whole(101, 150, 24, 48));
test('the whole fight up to 24 ticks late, coffins a quarter of that, seeds 151 to 200', () => whole(151, 200, 24, 48));
test('the whole fight up to 40 ticks late, coffins a quarter of that, seeds 1 to 50', () => whole(1, 50, 40, 43));
test('the whole fight up to 40 ticks late, coffins a quarter of that, seeds 51 to 100', () => whole(51, 100, 40, 43));
test('the whole fight up to 40 ticks late, coffins a quarter of that, seeds 101 to 150', () => whole(101, 150, 40, 43));
test('the whole fight up to 40 ticks late, coffins a quarter of that, seeds 151 to 200', () => whole(151, 200, 40, 43));

test('each phase alone, seeds 1 to 20, up to 24 ticks late, coffins a quarter of that', () => {
  for (const phase of [1, 2, 3]) {
    const R = span(1, 20, 1).map(seed => play(arena(somewhere(seed), begins(phase)), { seed, late: 24, to: phase }));
    assert.ok(R.every(r => r.won), `phase ${phase} won`);
    assert.ok(R.filter(r => !r.blows).length >= 19, `phase ${phase} untouched`);
  }
});

test('phase 2 with a constant delay of 18 and 22 ticks, each coffin misjudged by up to 4', () => {
  for (const lag of [18, 22]) {
    const R = span(1, 20, 1).map(seed => steady(arena(somewhere(seed), begins(2)), { seed, lag, err: 4 }));
    assert.deepEqual(R.map((r, i) => (r.won ? 0 : i + 1)).filter(Boolean), [], `seeds that lost, ${lag} late`);
    assert.ok(R.filter(r => !r.hurt).length >= 10, `${lag} late: ${R.filter(r => !r.hurt).length} of 20 untouched`);
  }
});

function lastHit(at) {
  for (let seed = 1; seed <= 20; seed++) {
    const G = arena(somewhere(seed), { ...begins(1), x: at, d: at === M.stops[0] ? -1 : 1, act: 'stand', hp: 1 });
    const seen = []; let turned = 0;
    const r = play(G, { seed, late: 24, to: 2, each: (n, ev) => { if (G.boss.act === 'turn' && G.boss.phase === 2) { turned++; assert.deepEqual([blows(ev), G.boss.hp], [0, 3]); } if (seen.at(-1) !== G.boss.act + G.boss.x) seen.push(G.boss.act + G.boss.x); } });
    assert.deepEqual([r.won, r.blows], [true, 0], `seed ${seed}`);
    assert.ok(Math.abs(turned * DT - SPLINT.turn) < 3 * DT, `turned for ${turned} ticks`);
    assert.ok(seen.includes(`turn${at}`) && seen.indexOf('park706') > seen.indexOf(`turn${at}`), seen.slice(0, 5).join(' '));
    assert.equal(of(r.ev, 'charge').length, at === 686 ? 1 : 0, 'from 686 she drives over to 706 first');
  }
}
test('the last hit of phase 1 with her at 686', () => lastHit(686));
test('the last hit of phase 1 with her at 706', () => lastHit(706));

test('nothing hurts in a turn, and no hit counts in it', () => {
  for (const [phase, x] of [[2, 686], [2, 706], [3, 706]]) for (const d of [-1, 1]) {
    const G = arena(x - 1, { ...begins(phase), x, d, act: 'turn' }), hp = G.boss.hp;
    run(G, 70, () => ({}), (i, ev) => {
      assert.equal(blows(ev), 0); assert.equal(G.boss.hp, hp); assert.equal(G.boss.act, 'turn');
      put(G, x - 3 + i / 12); skull(G, x + d * SPLINT.seat, -4.8, d * 5, 3, { st: i % 2 ? 'fly' : 'back' }); G.boss.spent = false;
    });
  }
});

test('a last hit during a charge counts, but she drives on to the end first', () => {
  for (const phase of [1, 3]) {
    const G = arena(690, { ...begins(phase), x: 700, d: -1, act: 'charge', hp: 1 }); G.p.inv = 9;
    skull(G, 698.3, -4.8, 3, 0, { st: 'back' });
    const ev = tick(G); assert.deepEqual(of(ev, 'bosshit').map(e => e.hp), [0]);
    const more = run(G, 260, () => ({}), () => { G.p.inv = 9; });
    const acts = [G.boss.phase, G.boss.st];
    assert.deepEqual(acts, phase === 1 ? [2, 'fight'] : [3, 'done']);
    assert.equal(of(more, 'bosshit').length, 0);
    assert.equal(of(more, 'brake')[0].x, 686); if (phase === 3) assert.equal(of(more, 'brake')[1].x, 706);
  }
});

// ---- the windows, as measured for the plan, two ticks of tolerance

// A throw at the ring n ticks after the horn began, up on the skull with Up held anew. Is he hit?
function ring(x, boss, n, way) {
  const G = arena(x, boss); G.grip = grip(way); G.p.f = x < 696 ? 1 : -1; let bit = 0;
  for (let i = 0; i < 480 && G.boss.act !== 'stand' && G.boss.act !== 'swing'; i++) { if (G.s.st === 'bite') bit++; if (blows(tick(G, i < n ? {} : { throw: true, u: bit !== 1 && bit !== 2 }))) return true; }
  return false;
}
test('how late the throw at the ring may come', () => {
  const at = [691, 692, 693, 699, 700, 701];
  // Way 1's windows as measured for the plan; the game's way reaches further to a ring (grip.js) and leaves .1 to .2 s more.
  for (const [way, phase, x, d, last] of [
    [1, 1, 714, -1, [116, 132, 144, 148, 134, 118]], [1, 1, 706, -1, [78, 94, 108, 110, 98, 82]], [1, 3, 706, -1, [78, 94, 108, 110, 98, 82]], [1, 1, 686, 1, [82, 98, 110, 108, 94, 78]],
    [GAME, 1, 714, -1, [128, 140, 150, 152, 144, 132]], [GAME, 1, 706, -1, [92, 104, 112, 116, 106, 94]], [GAME, 3, 706, -1, [92, 104, 112, 116, 106, 94]], [GAME, 1, 686, 1, [94, 106, 116, 112, 104, 92]],
  ]) at.forEach((from, i) => {
    const o = { ...begins(phase), x, d, act: 'horn' }, what = `way ${way}, phase ${phase} from ${x}, at ${from}`;
    for (const n of [0, last[i] / 2 | 0, last[i] - 2]) assert.ok(!ring(from, o, n, way), `${what}, ${n} ticks after the horn`);
    assert.ok(ring(from, o, last[i] + 4, way), `${what}: later is too late`);
  });
});

test('two worn lines beside the ring: from 3 units a throw up bites with either grip; from 2 it does not with way 1', () => {
  const ring = quarter.RINGS.find(r => r.id === M.ring);
  // The game's way is aimed at the ring and reaches further (grip.js): there the lines mark a place that works, not the only one.
  for (const [way, off, bites] of [[1, 3, true], [1, 2, false], [1, 1.5, false], [GAME, 3, true], [GAME, 2, true], [GAME, 1.5, true]]) for (const side of [-1, 1]) {
    const G = arena(ring.x + side * off, { ...begins(1), act: 'horn' }); G.grip = grip(way); G.p.f = -side; let bit = false;
    run(G, 40, () => ({ throw: true, u: true }), () => { bit ||= G.s.st === 'bite'; }); assert.equal(bit, bites, `way ${way}, ${off} beside it, side ${side}`);
  }
});

test('where on the ground a charge misses him: a trick behind her, and nowhere else', () => {
  const hit = (x, o) => { const G = arena(x, o); let n = 0; for (let i = 0; i < 460 && G.boss.act !== 'stand'; i++) n += blows(tick(G)); return n > 0; };
  for (const [phase, x, d, safe] of [[1, 714, -1, null], [1, 706, -1, [708.5, 709.6]], [1, 686, 1, [682.5, 683.5]], [3, 706, -1, null]]) for (const at of span(682.5, 709.5, 1)) {
    const inside = safe && at >= safe[0] - 1e-9 && at <= safe[1];
    assert.equal(hit(at, { ...begins(phase), x, d, act: 'horn' }), !inside, `phase ${phase} from ${x}, at ${at}`);
  }
});

// One coffin, its edge `gap` away from him at 695. Is he hit?
const jump = (raised, go, gap) => blows(run(parked(695, 'open', { cargo: [{ x: 695 + .3 + SPLINT.half + gap, raised }] }), 90, i => ({ jump: i < 20, r: go && i < 45 }))) > 0;
test('the low coffin: 14 ticks on the spot, 39 when jumping at it', () => {
  for (const [go, a, b] of [[false, .6, 2.4], [true, .7, 5.9]]) {
    for (const g of span(a + .1, b - .1, .2)) assert.ok(!jump(false, go, g), `gap ${g}`);
    assert.ok(jump(false, go, a - .3) && jump(false, go, b + .3));
  }
});
test('the raised coffin: 17 ticks, only when jumping at it', () => {
  for (const g of span(1.6, 2.8, .1)) assert.ok(!jump(true, true, g), `gap ${g}`);
  assert.ok(jump(true, true, 1.5 - .2) && jump(true, true, 2.9 + .2));
  for (const g of span(.1, 5.9, .2)) assert.ok(jump(true, false, g), `on the spot, gap ${g}`);
});

test('the brake is kicked from x 694 to 701, only low, only from the left, only under a raised coffin', () => {
  const kick = (x, k = { d: true }, act = 'open') => { const G = parked(x, act, { cargo: [{ x: 703, raised: true }] }); let n = 0; for (let i = 0; i < 70; i++) n += of(tick(G, { ...k, throw: i > 1 && i < 6 }), 'slump').length; return n; };
  for (const x of span(694, 701, .5)) assert.equal(kick(x), 1, `from ${x}`);
  for (const x of [692.5, 693]) assert.equal(kick(x), 0, `from ${x}`);
  for (const x of [695, 698, 701]) { assert.equal(kick(x, {}), 0, 'a flat throw'); assert.equal(kick(x, { u: true }), 0, 'a throw up'); assert.equal(kick(x, { d: true }, 'park'), 0, 'no raised coffin out'); }
  const G = parked(695, 'open', { cargo: [{ x: 690, raised: true }] }); skull(G, 703.6, -7.7, -8, 0, { low: true });
  assert.equal(of(run(G, 5), 'slump').length, 0, 'from the right');
});

test('a whole slump gives three hits from x 697.5 to 702', () => {
  const hits = x => { const G = parked(x, 'slump'); let n = 0; for (let i = 0; i < 178 && G.boss.phase === 2; i++) n += of(tick(G, { throw: G.s.st === 'home' ? !G.p.tHeld : G.s.st === 'fly' && G.s.idle > .35 && !G.p.tHeld }), 'bosshit').length; return n; };
  for (const x of span(697.5, 702, .5)) assert.equal(hits(x), 3, `from ${x}`);
  for (const x of [694, 696, 696.5]) assert.equal(hits(x), 0, `from ${x}`);
});

// He waits `late` ticks, then steps back and jumps at each coffin as it comes.
const jumper = (G, late, back) => i => {
  const p = G.p, c = G.boss.cargo.filter(c => c.x > p.x - 1.2).sort((a, c) => a.x - c.x)[0], gap = c ? c.x - 1.3 - p.x : 99;
  return i < late ? {} : !p.ground ? { jump: p.vy > 0, r: !!c?.raised } : gap < (c?.raised ? 2.4 : 1.6) ? { jump: true, r: c.raised } : { l: back(p, c) };
};
test('after the slump he is hit nowhere if he reacts within 30 ticks', () => {
  for (const late of [15, 30]) for (const x of span(690, 703.5, 1.5)) { const G = parked(x, 'park'); assert.equal(blows(run(G, 420, jumper(G, late, p => p.x > 694.3))), 0, `at ${x}, ${late} late`); }
});
test('the sign alone is warning enough up to x 700, 15 ticks late', () => {
  for (const raised of [false, true]) for (const x of span(690, 700, 1)) { const G = parked(x, 'ready', { n: raised ? 2 : 0 }); assert.equal(blows(run(G, 100, jumper(G, 15, (p, c) => !c && 701.7 - p.x < 3.4))), 0, `at ${x}, raised ${raised}`); }
});

test('every coffin is announced .6 s before, and they come low, low, raised, 1.6 s apart', () => {
  const G = parked(690, 'park'), seen = []; let n = 0;
  run(G, 1500, () => ({}), () => { n++; G.p.inv = 9; for (const e of G.ev) if (e.type === 'ready' || e.type === 'cargo') seen.push({ n, ...e }); });
  const signs = of(seen, 'ready'), out = of(seen, 'cargo');
  assert.ok(out.length >= 7);
  out.forEach((c, i) => { assert.equal(c.raised, i % 3 === 2); assert.equal(signs[i].raised, c.raised); assert.ok(Math.abs((c.n - signs[i].n) * DT - .6) < 2 * DT); assert.equal(c.x, 703); });
  assert.ok(Math.abs((out[1].n - out[0].n) * DT - 1.6) < 3 * DT);
  // After a raised one nothing new until it is off the road: 23 units at 5 a second.
  assert.ok((signs[3].n - out[2].n) * DT > 4.5);
});

// ---- standing still, staying up

test('who stands still in front of her is hit in every phase', () => {
  for (const phase of [1, 2, 3]) for (const x of span(684, 702, 2)) assert.ok(blows(run(arena(x, begins(phase)), 720)) > 0, `phase ${phase}, at ${x}`);
});

test('who stays on his skull is never hit in phases 1 and 3', () => {
  for (const phase of [1, 3]) {
    const G = arena(693, begins(phase)); let up = 0;
    const ev = run(G, 3000, () => ({ throw: true, u: G.s.st !== 'bite' || G.s.fresh && !G.p.onSkull }), () => { if (G.p.onSkull) up++; });
    assert.ok(up > 2700 && of(ev, 'charge').length >= 7, `${up} ticks up, ${of(ev, 'charge').length} charges`); assert.equal(blows(ev), 0);
  }
});

test('in phase 2 he is swept out from behind her, on the ground and over the roof', () => {
  const wall = 703.7 + 1e-9;
  for (const [x, y] of [[709.5, -8], [706, -8], [704, -8], [706, -5.4], [709, 0], [705, 2]]) for (const act of ['turn', 'park', 'slump']) {
    const G = parked(x, act); G.p.y = y;
    const ev = run(G, 60, () => ({ r: true, jump: true }), i => { if (i > 27) assert.ok(G.p.x <= wall, `${act} from ${x}, ${y}: ${G.p.x}`); });
    assert.equal(blows(ev.filter((e, i) => i < 10)), 0, 'without harm');
  }
  // From the left he never gets past the tailboard, not even swinging in at full speed.
  for (let seed = 1; seed <= 12; seed++) {
    const G = parked(700, 'slump'), r = dice(seed);
    run(G, 170, i => ({ r: i % 40 < 34, jump: r() < .5 }), i => { assert.ok(G.p.x <= wall, `seed ${seed}: ${G.p.x}`); if (i % 50 === 9) Object.assign(G.p, { x: 702, y: -8 + r() * 6, vx: 10 + r() * 8, vy: 6, ground: false }); });
  }
});

test('not even the fastest swing gets a tick past the tailboard', () => {
  for (const vx of [8, 14, 20]) for (const y of [-8, -6.5, -4, -2]) for (const from of [702.6, 703.2, 703.69]) {
    const G = parked(700, 'slump'); Object.assign(G.p, { x: from, y, vx, vy: 3, ground: false });
    run(G, 20, () => ({ r: true }), i => assert.ok(G.p.x <= 703.7 + 1e-9, `${vx} at ${from}, ${y}, tick ${i}: ${G.p.x}`));
  }
});

// ---- hits

test('from the end of phase 2, who hammers Up and throw under the driver gets no hit in before she has driven', () => {
  let hits = 0;
  for (const every of [12, 16, 20]) for (const hop of [false, true]) for (const x of [702, 703, 703.6]) {
    const G = parked(x, 'slump', { hp: 1 }); skull(G, 703.2, -6.4, 9, 0);
    assert.equal(of(tick(G), 'phase')[0].n, 3); let driven = false;
    run(G, 600, i => ({ u: true, throw: i % every < 3, jump: hop && i % 40 < 12, l: G.p.x > 704.6, r: G.p.x < 704.2 }), (i, ev) => {
      if (!driven) hits += of(ev, 'bosshit').length; driven ||= of(ev, 'charge').length > 0; G.p.inv = 9;
    });
    assert.equal(hits, 0, `every ${every}, from ${x}`); assert.ok(driven);
  }
  // The horn after a stand is no such shelter: the recall counts in it as in the stand.
  const G = arena(690, { ...begins(3), x: 706, d: 1, act: 'swing', pass: 1 }); Object.assign(G.boss, { x: 687, d: 1, act: 'charge' }); G.p.inv = 9;
  run(G, 330, () => ({}), () => { G.p.inv = 9; }); assert.equal(G.boss.act, 'horn');
  skull(G, 704.4, -4.8, -7, 0, { st: 'back' }); assert.equal(of(tick(G), 'bosshit').length, 1);
});

test('one throw counts once', () => {
  // Thrown up onto the driver, called back through her, over and over within the same throw.
  const G = arena(700.2, { ...begins(1), x: 706, d: 1, act: 'stand' });
  skull(G, 707.6, -4.8, 7.5, -6); assert.equal(of(tick(G), 'bosshit').length, 1);
  for (let i = 0; i < 40; i++) { Object.assign(G.s, { st: i % 2 ? 'back' : 'fly', x: 707.6, y: -4.8, vx: 7, vy: -5, idle: .5 }); assert.equal(of(tick(G), 'bosshit').length, 0); }
  G.s.st = 'home'; tick(G); skull(G, 707.6, -4.8, 7.5, -6); assert.equal(of(tick(G), 'bosshit').length, 1);
});

test('in the slump only a throw from the left counts, not the way home', () => {
  for (const [st, vx, hits] of [['fly', 9, 1], ['fly', -9, 0], ['back', -20, 0]]) {
    const G = parked(698, 'slump'); skull(G, 703.2, -6.4, vx, 0, { st });
    assert.equal(of(tick(G), 'bosshit').length, hits, `${st} ${vx}`);
  }
});

test('in phase 3 what comes from the front only clanks, and the recall counts', () => {
  const G = arena(702, { ...begins(3), x: 706, d: 1, act: 'stand' }), mid = 706 + SPLINT.seat;
  skull(G, mid - 1.6, -4.8, 13.5, 1);
  const ev = run(G, 20); assert.deepEqual([of(ev, 'block').length, of(ev, 'bosshit').length, G.boss.hp], [1, 0, 3]); assert.equal(of(ev, 'block')[0].by, 'hat'); assert.ok(G.s.vx < 0);
  skull(G, mid + 2, -4.6, 7, -3, { st: 'back' });
  assert.deepEqual(of(run(G, 30), 'bosshit').map(e => [e.phase, e.hp]), [[3, 2]]);
  // The throw that beat her in phase 1 lands on the plate; from nearer it goes over, and home through her.
  for (const [far, clanks, hp] of [[7.6, 1, 3], [6.2, 0, 2]]) {
    const H = arena(mid - far, { ...begins(3), x: 706, d: 1, act: 'stand' });
    const got = run(H, 110, i => ({ u: true, throw: i === 2 || H.s.st === 'fly' && H.s.x > mid + .8 && H.s.vy < 0 }));
    assert.deepEqual([of(got, 'block').length, H.boss.hp], [clanks, hp], `from ${far}`);
  }
});

test('a head does not get through a coffin, from neither side', () => {
  for (const raised of [false, true]) for (const d of [1, -1]) {
    const G = parked(688, 'open', { cargo: [{ x: 697, raised }] }), y = raised ? -6.8 : -7.5; G.p.inv = 9;
    skull(G, 697 - d * 1.6, y, d * 12, 0);
    const ev = run(G, 14, () => ({}), () => { G.p.inv = 9; assert.ok((G.s.x - G.boss.cargo[0].x) * d < 0, `raised ${raised}, from ${-d}`); });
    assert.equal(of(ev, 'block').filter(e => e.by === 'cargo').length, 1);
  }
});

// ---- the frame: doors, death, save

test('she waits at 714 with open doors until he passes 683, then both doors shut', () => {
  const G = arena(676);
  assert.deepEqual([G.boss.st, G.boss.x, G.boss.phase, doors(G)], ['wait', 714, 1, [false, false]]);
  run(G, 300); assert.equal(G.boss.st, 'wait');
  const ev = run(G, 90, () => ({ r: G.p.x < 683.1 }));
  assert.deepEqual([G.boss.st, G.boss.act, doors(G)], ['fight', 'horn', [true, true]]);
  assert.deepEqual([of(ev, 'gate').map(e => e.open), of(ev, 'phase').map(e => e.n), of(ev, 'horn').map(e => e.n)], [[false], [1], [1]]);
  // Two blasts in the 2.6 s before she comes.
  const more = run(G, 150); assert.deepEqual([of(more, 'horn').map(e => e.n), of(more, 'charge').length], [[2], 1]);
});

test('the doors hold him, whatever he does at them', () => {
  for (const [x, k] of [[683.5, 'l'], [709, 'r']]) { const G = arena(x, begins(1)); run(G, 200, i => ({ [k]: true, jump: i % 30 < 15 }), () => { G.p.inv = 9; assert.ok(G.p.x >= 682.3 && G.p.x <= 709.7, `${G.p.x}`); }); }
});

test('a death opens the doors and phase 1 waits, with nothing left on the road', () => {
  for (const phase of [1, 2, 3]) {
    const G = arena(695, begins(phase)); if (phase === 2) G.boss.cargo.push({ x: 699, raised: false }, { x: 690, raised: true });
    G.p.armour = 0; G.boss.clean = false; hurt(G, 1);
    assert.ok(G.p.dead); const hp = G.boss.hp; skull(G, 707.6, -4.8, 6, 3); G.boss.act = 'stand'; G.boss.x = 706; G.boss.d = 1; if (phase === 2) G.boss.act = 'slump';
    let back = null; const ev = run(G, 160, () => ({}), (i, e) => { if (G.p.dead) { assert.ok(G.boss.hp === hp, 'a dead man hits nobody'); assert.equal(blows(e), 0); } else back ??= structuredClone(G.boss); });
    assert.equal(of(ev, 'respawn').length, 1); assert.deepEqual(of(ev, 'gate').map(e => e.open), [true]);
    assert.deepEqual(back, create({ area: 'quarter' }).boss); assert.deepEqual(doors(G), [false, false]);
    assert.ok(G.p.x < 675);
    run(G, 200, () => ({ r: G.p.x < 684 })); assert.deepEqual([G.boss.st, G.boss.phase, G.boss.hp, G.boss.clean], ['fight', 1, 2, true]);
  }
});

test('who dies under her after the last hit has not won, however soon she comes to rest', () => {
  for (const [phase, d, x] of [[3, 1, 700], [3, 1, 690], [1, -1, 692], [1, 1, 700]]) {
    const G = arena(x + d * 6, { ...begins(phase), x, d, act: 'charge', pass: phase === 3 ? 1 : 0, hp: 0 }); G.p.armour = 0;
    const ev = run(G, 170), name = `phase ${phase} from ${x}`;
    assert.deepEqual(['die', 'brake', 'respawn'].map(t => of(ev, t).length), [1, 1, 1], name);
    assert.deepEqual([of(ev, 'phase').length, of(ev, 'egg').length, G.keep.eggs.filter(e => e === 'splint' || e === 'pin')], [0, 0, []], name);
    assert.deepEqual([G.boss.st, G.boss.phase, G.boss.hp, doors(G)], ['wait', 1, 2, [false, false]], name);
  }
});

test('armour lost in the fight costs the pin, armour lost before it does not', () => {
  for (const [before, during, eggs] of [[true, false, ['splint', 'pin']], [false, true, ['splint']], [false, false, ['splint', 'pin']]]) {
    const G = arena(705, { ...begins(3), x: 706, d: 1, act: 'stand', hp: 1 }); if (before) G.p.armour = 0;
    if (during) { G.boss.act = 'charge'; G.boss.x = 704; G.boss.d = 1; assert.equal(blows(tick(G)), 1); run(G, 30); G.boss.act = 'stand'; }
    skull(G, 707.6, -4.8, -3, 0, { st: 'back' }); G.boss.spent = false; tick(G);
    assert.deepEqual([G.boss.st, G.keep.eggs.filter(e => e === 'splint' || e === 'pin')], ['done', eggs]);
  }
});

test('the victory is in the save of its own tick, with the pin', () => {
  const G = arena(683); let saved = null;
  play(G, { seed: 3, each: () => { const s = toSave(G); if (s && unpack(s).eggs.includes('splint')) saved ??= [unpack(s), G.boss.act, G.boss.t]; } });
  assert.ok(saved); assert.deepEqual(saved[0].eggs, ['splint', 'pin']); assert.deepEqual(saved.slice(1), ['fall', 0]);
  assert.equal(saved[0].area, 'quarter');
});

test('once buried she never comes back, not after a death and not after loading', () => {
  for (const G of [arena(676, null, { eggs: ['splint'] }), create({ area: 'quarter', check: 12, keep: unpack(JSON.stringify({ ...newKeep(), area: 'quarter', check: 12, chain: true, eggs: ['toll', 'splint', 'pin'] })) })]) {
    const still = () => { assert.deepEqual([G.boss.st, G.boss.act, G.boss.x, G.boss.cargo, doors(G)], ['done', 'fall', 718.5, [], [false, false]]); };
    still(); const ev = run(G, 500, () => ({ r: G.p.x < 700 }), still);
    assert.ok(G.p.x > 699); assert.deepEqual(ev.filter(e => ['horn', 'charge', 'gate', 'phase', 'egg', 'buried'].includes(e.type)), []);
    G.p.armour = 0; G.p.inv = 0; hurt(G, 1); run(G, 160, () => ({}), still); assert.ok(G.p.x < 675);
  }
});

test('no trace of her in the other areas', () => {
  for (const area of ['cemetery', 'test']) { const G = create({ area }); run(G, 30); assert.ok(!('boss' in G) && !G.solids.some(s => s.lock)); assert.equal(bossWay(G), null); }
  assert.ok(!('boss' in create({ area: { id: 'bare', SOLIDS: [{ x0: -5, x1: 5, y0: -1, y1: 0, kind: 'stone' }], CHECK: [{ x: 0, y: 0 }] } })));
});

test('in the test mode she neither hurts nor leaves a mark in the real keep', () => {
  const G = arena(695); setGod(G, true); tick(G); let blow = 0;
  run(G, 900, () => ({}), (i, ev) => { blow += blows(ev); }); assert.equal(blow, 0); assert.equal(G.boss.st, 'fight');
  Object.assign(G.boss, { ...begins(3), x: 706, d: 1, act: 'stand', hp: 1 }); skull(G, 707.6, -4.8, -3, 0, { st: 'back' }); G.boss.spent = false; tick(G);
  assert.equal(G.boss.st, 'done'); assert.ok(G.keep.eggs.includes('splint') && !G.own.eggs.includes('splint')); assert.equal(toSave(G), null);
});

test('a start from the test mode beyond the arena finds her in the grave, one before it finds her waiting', () => {
  for (const [x, st] of [[676, 'wait'], [713, 'done'], [728, 'done']]) {
    const G = startAt({ x, y: -8 }, 'quarter'); assert.deepEqual([G.boss.st, doors(G)], [st, [false, false]], `at ${x}`);
    assert.deepEqual(of(run(G, 60, () => ({ l: st === 'done' })), 'phase'), [], `at ${x}`);
  }
});

// ---- the end

test('the hearse goes into the grave, both doors open, and he walks over it to the end card', () => {
  const G = arena(701, { ...begins(3), x: 706, d: 1, act: 'stand', hp: 1 });
  skull(G, 707.6, -4.8, -3, 0, { st: 'back' });
  const ev = run(G, 90, () => ({ r: true }));
  assert.deepEqual(doors(G), [false, false]); assert.deepEqual([G.boss.st, G.boss.act, G.boss.x], ['done', 'fall', M.grave]);
  assert.equal(of(ev, 'buried').length, 1); assert.equal(blows(ev), 0); assert.deepEqual(of(ev, 'gate').map(e => e.open), [true]);
  // Into the open grave, where she lies, and out of it on the other side: only the bot's own keys from here.
  const more = run(G, 600, () => bot(G)); assert.equal(G.phase, 'end'); assert.equal(of(more, 'end').length, 1); assert.equal(blows(more), 0); assert.equal(of(more, 'buried').length, 0);
  assert.ok(Math.abs(G.p.x - 730) < 1);
});

test('the bot of the game plays from the last checkpoint to the end card', () => {
  const G = create({ area: 'quarter', check: 12 }); let n = 0;
  for (; n < 9000 && G.phase !== 'end'; n++) step(G, bot(G));
  assert.equal(G.phase, 'end', `after ${n} ticks at ${G.p.x}`); assert.equal(G.deaths, 0); assert.ok(G.keep.eggs.includes('pin'));
});

// ---- hesitant and wrong play

function wild(phase, from, to) {
  let deaths = 0, wins = 0, hits = 0;
  for (let seed = from; seed <= to; seed++) {
    const r = dice(seed * 31 + phase), G = arena(683.5 + r() * 25, begins(phase)); let k = {}, left = 0;
    for (let i = 0; i < 1500; i++) {
      // Holds what he holds for a while, tends to throw up and hold, and mends his armour now and then, to live long enough.
      if (left-- <= 0) { left = 4 + r() * 40; k = { l: r() < .35, r: r() < .4, u: r() < .5, d: r() < .25, jump: r() < .4, throw: r() < .6 }; }
      if (r() < .004) G.p.armour = 1;
      const was = G.p.dead, ev = tick(G, k), p = G.p, b = G.boss, where = `phase ${phase}, seed ${seed}, tick ${i}: ${p.x}, ${p.y}`;
      hits += of(ev, 'bosshit').length;
      assert.ok([p.x, p.y, p.vx, p.vy, G.s.x, G.s.y, b.x].every(Number.isFinite), where);
      if (was) assert.equal(blows(ev), 0, where);
      if (of(ev, 'die').length) deaths++;
      if (of(ev, 'respawn').length) { assert.deepEqual([b.st, b.phase, b.cargo.length, b.hp, doors(G)], ['wait', 1, 0, 2, [false, false]], where); put(G, 684); G.p.inv = 1; continue; }
      if (b.st === 'done') { wins++; break; }
      if (p.dead) continue;
      assert.ok(!G.solids.some(s => !s.off && s.kind !== 'ledge' && s.kind !== 'crumble' && p.x + p.w > s.x0 + .01 && p.x - p.w < s.x1 - .01 && p.y + p.h > s.y0 + .01 && p.y < s.y1 - .01), `in the masonry, ${where}`);
      if (b.st === 'fight') assert.ok(p.x >= 682.3 - .01 && p.x <= 709.7 + .01 && p.y >= -8 - 1e-6, `out of the arena, ${where}`);
    }
    if (G.boss.st === 'done') continue;
    // From whatever he has got himself into, the fight can still be won.
    if (G.p.dead) { while (G.p.dead) tick(G); put(G, 684); tick(G); }
    G.p.armour = 1;
    const r2 = play(G, { seed, each: () => { G.p.armour = 1; } });
    assert.ok(r2.won, `phase ${phase}, seed ${seed}: stuck in ${r2.acts.slice(-3)}`);
  }
  return { deaths, wins, hits };
}
test('wild play from phase 1 on: never through a wall, never stuck, nothing left after a death', () => { const w = wild(1, 1, 40); assert.ok(w.deaths > 5 && w.hits > 0, JSON.stringify(w)); });
test('wild play from phase 2 on: never through a wall, never stuck, nothing left after a death', () => { const w = wild(2, 1, 40); assert.ok(w.deaths > 5 && w.hits > 0, JSON.stringify(w)); });
test('wild play from phase 3 on: never through a wall, never stuck, nothing left after a death', () => { const w = wild(3, 1, 40); assert.ok(w.deaths > 5, JSON.stringify(w)); });
