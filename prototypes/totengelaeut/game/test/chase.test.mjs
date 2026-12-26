// The Great Chicken Chase (chase.js) on its own course: the works from x 251 to 478, nothing shifted, walled at both ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step } from '../src/sim/sim.js';
import { chase, gates, chasing, CHASE } from '../src/sim/chase.js';
import { setGod } from '../src/sim/spot.js';
import { newKeep, pack, unpack, stamp, toSave } from '../src/sim/keep.js';
import { works } from '../src/sim/levels/works.js';
import { hitBox } from '../src/sim/core.js';
import { chaser, legs, K, side, sgn, seed, rand, hand } from './chase-hand.mjs';

const X0 = 251, X1 = 478, inside = c => c.x > X0 && c.x < X1, wall = x => ({ x0: x, x1: x + 1, y0: -14, y1: 60, kind: 'void' });
const COURSE = {
  id: 'course', chain: true, deathY: -20, CHASE: works.CHASE, CHECK: works.CHECK.filter(inside), COINS: works.COINS.filter(inside),
  SOLIDS: [wall(X0 - 1), ...works.SOLIDS.filter(s => s.x1 > X0 && s.x0 < X1), wall(X1)],
};
// Checkpoints of the course.
const PLINTH = 0, R1 = 1, R2 = 2, R3 = 3, OVER = 4, ROUNDS = [R1, R2, R3];
const [SPOTS, PRESS, TICK] = [works.CHASE.spots, works.CHASE.press, 60];

const keep = o => ({ ...newKeep(), area: 'works', chain: true, ...o });
const make = (check = PLINTH, o = {}, s = 1, L = COURSE) => create({ area: L, check, seed: s * 9973, keep: keep(o) });
function put(G, x, y = 14) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, ground: true, on: null, hang: false, onSkull: false, fling: false });
  if (!G.chase) Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
  return G;
}
// n ticks of the same keys (or of what f(i) says); returns the events.
function run(G, n, f = K(), seen = []) { for (let i = 0; i < n; i++) { step(G, typeof f === 'function' ? f(i) : f); seen.push(...G.ev); } return seen; }
const until = (G, what, f = K(), max = 60 * TICK) => { const seen = []; for (let i = 0; !what(); i++) { assert.ok(i < max, `never: ${what}`); run(G, 1, typeof f === 'function' ? f(i) : f, seen); } return seen; };
// Lets the scripted player play until `stop` or the head is back. ok: nothing went wrong.
function play(G, stop = () => false, secs = 240, watch) {
  const g = chaser(G);
  for (let n = 0; n < secs * TICK && !stop(); n++) { const r = g.next(); if (r.done) return { ok: !r.value, why: r.value, n }; step(G, r.value); watch?.(G); }
  return { ok: stop(), why: 'out of time' };
}
const won = G => { const r = play(G); assert.ok(r.ok, `not won: ${r.why}, round ${G.chase?.r} ${G.chase?.st} at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`); assert.ok(G.keep.eggs.includes('chase') && !chasing(G)); return r; };
// On to the end of the course.
function home(G) { const go = legs(); run(G, 20 * TICK, () => (G.p.x >= 472 ? K() : go(G, 1))); assert.ok(G.p.x >= 472, `stuck at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`); }
const reload = (G, L = COURSE) => { const k = JSON.parse(pack(stamp(G))); return create({ area: L, check: k.check, keep: k }); };
const shut = G => G.solids.filter(s => s.chase && !s.off).map(s => s.x0);
const state = G => (G.keep.eggs.includes('chase') ? 'over' : G.chase ? G.chase.r + (G.chase.open ? .5 : 0) : 0);
// Which gates are down in which state: the plan's table.
const SHUT = { 0: [331, 369, 466], 1: [273, 331, 369, 466], 1.5: [273, 369, 466], 2: [331, 369, 466], 2.5: [331, 466], 3: [331, 369, 466], over: [] };
const inGate = (G, b) => G.solids.find(s => s.chase && !s.off && hitBox(b, s.x0, s.x1, s.y0, s.y1));

// Round 1 won at once: the chicken is out and Nib stands in the corner.
function corner(G) { const c = G.chase, p = G.p; put(G, 328); Object.assign(c.nib, { x: 328.6, y: 14, inv: 0, ground: true }); c.thrown = true; p.f = 1; run(G, 1); assert.equal(c.st, 'roll'); return G; }
// A chicken lands in the press.
const feed = G => { G.chase.hen = { x: (PRESS.x0 + PRESS.x1) / 2, y: PRESS.y + .5, vx: 0, vy: 0, w: .2, h: .3, t: 0, held: 0 }; };
// A find in round 2: he is set down on the right place.
function find(G) { const c = G.chase, was = c.finds, at = SPOTS[c.spot]; if (c.st !== 'hide') until(G, () => c.st === 'hide'); const to = SPOTS[c.spot]; put(G, to.x, to.y); c.at = -1; run(G, 1); assert.equal(c.finds, was + 1, `no find at ${to.x},${to.y} (was ${at.x})`); }

test('the chicken is taken by walking past the plinth, also when jumping', () => {
  for (const jump of [false, true]) {
    const G = put(make(), 262), seen = run(G, 200, i => (G.p.x < 272 ? side(1, { jump: jump && G.p.x > 265.5 && i % 40 < 30 }) : K()));
    assert.ok(G.keep.eggs.includes('hen'), jump ? 'jumped past it' : 'walked past it'); assert.equal(seen.filter(e => e.type === 'egg' && e.id === 'hen').length, 1);
  }
  // Without it nothing happens beyond 276, and the next gate is shut.
  const G = put(make(), 272), go = legs(); run(G, 900, () => go(G, 1)); assert.ok(!G.chase && G.p.x < 331 && G.s.st === 'home');
});

test('round 1: after a throw three catches end it, and so does the cornering; without one neither counts', () => {
  const G = make(R1), c = G.chase, p = G.p, near = () => { put(G, 300); Object.assign(c.nib, { x: 300.5, y: 14, inv: 0, ground: true }); return run(G, 1); };
  assert.ok(!near().some(e => e.type === 'catch') && c.st === 'run', 'caught without a chicken');
  run(G, 2 * TICK); c.past = 0; c.thrown = true;
  for (let n = 1; n <= 3; n++) { const e = near().find(e => e.type === 'catch'); assert.deepEqual([e?.r, e?.n, e?.last], [1, n, n === 3]); if (n < 3) { assert.equal(c.st, 'run'); run(G, 2 * TICK); } }
  assert.equal(c.st, 'roll');
  const H = make(R1); put(H, 327); Object.assign(H.chase.nib, { x: 328.6, y: 14, inv: 0, ground: true });
  const seen = run(H, 1); assert.ok(seen.some(e => e.type === 'slip') && !seen.some(e => e.type === 'catch') && H.chase.past === -1, 'cornered without a chicken he slips past');
  corner(make(R1));
  // The head rolls to the shelves, the gate opens, and round 2 begins behind it.
  const open = until(G, () => c.open); assert.ok(open.some(e => e.type === 'pipe') && shut(G).join() === SHUT[1.5].join());
  const go = legs(); until(G, () => G.chase.r === 2, () => go(G, 1)); assert.equal(G.check, R2); assert.ok(p.x > 340 && p.x < 342);
});

test('round 1 without X never ends, however he runs, and one chicken later it can be won', () => {
  const WAYS = [['always right', () => 1], ['after Nib', G => sgn(G.chase.nib.x - G.p.x)], ['to and fro', G => (Math.floor(G.t / 3) % 2 ? 1 : -1)], ['in the corner', G => (G.p.x < 327 ? 1 : 0)], ['idle', () => 0]];
  for (const [name, way] of WAYS) {
    const G = make(R1), go = legs();
    const seen = run(G, 180 * TICK, () => { const d = way(G); if (d) G.p.f = d; return d ? go(G, d) : K(); });
    assert.ok(G.chase?.r === 1 && G.chase.st === 'run' && !seen.some(e => e.type === 'catch' || e.type === 'die'), `${name}: ${G.chase?.r} ${G.chase?.st}`);
    if (name === 'always right') assert.ok(seen.some(e => e.type === 'slip'), 'the hint comes again');
    won(G);
  }
});

test('every theft walked into freezes him, and every new round gives him his armour', () => {
  const G = put(make(), 262), got = []; G.p.armour = 0;
  const r = play(G, undefined, 240, () => { for (const e of G.ev) if (e.type === 'steal' && !e.again) got.push([e.r, G.p.freeze > 1.2, G.p.armour]); G.p.armour = 0; });
  assert.deepEqual(got, [[1, true, 1], [2, true, 1], [3, true, 1]], r.why);
});

test('round 1: a chicken thrown behind him brings Nib back to it, and after 1.5 s he has it with a squeak', () => {
  const G = make(R1), c = G.chase, n = c.nib; put(G, 278); Object.assign(n, { x: 285, y: 14, inv: 0, ground: true }); G.p.f = 1; // no belt here
  run(G, 1, K({ throw: true })); assert.ok(c.hen, 'nothing thrown'); assert.equal(n.d, 1, 'he runs from him');
  let dived = false, at = 0, seen = [];
  for (let i = 0; c.hen; i++) { assert.ok(i < 4 * TICK); seen = run(G, 1); dived ||= n.d === -1 && n.vx < 1 - CHASE.dive; if (c.hen && Math.abs(c.hen.x - n.x) <= .4) at++; }
  assert.ok(dived, `no dive back: ${n.x}`); assert.ok(Math.abs(at / TICK - CHASE.hold) < .1, `at the chicken for ${at / TICK} s`);
  assert.ok(seen.some(e => e.type === 'squeak' && e.x === n.x && e.y === n.y + 1), 'no squeak'); assert.equal(n.n, 0);
});

test('round 2: the thrown chicken squeaks as it bounces, and near the right shelf that makes the head laugh', () => {
  for (const spot of [2, 5]) for (const f of [1, -1]) {
    const G = make(R2); run(G, TICK); const c = G.chase, at = SPOTS[spot]; c.spot = spot; c.known = 0; put(G, at.x - 8); G.p.f = f;
    const seen = run(G, 1, K({ throw: true })); run(G, 2 * TICK, K(), seen);
    assert.ok(seen.some(e => e.type === 'squeak'), 'no squeak'); assert.equal(seen.some(e => e.type === 'laugh' && e.i === spot), f > 0, `shelf ${spot}, thrown ${f}`);
  }
});

test('round 2: a squeak within 5 makes the head laugh, and after 14 s it laughs by itself', () => {
  for (const [d, laughs] of [[4.9, true], [-4.9, true], [5.1, false], [-5.1, false]]) {
    const G = make(R2); run(G, TICK); const c = G.chase, at = SPOTS[c.spot];
    G.ev.length = 0; G.ev.push({ type: 'squeak', x: at.x + d, y: at.y }); chase(G);
    assert.equal(G.ev.some(e => e.type === 'laugh' && e.i === c.spot), laughs, `squeak at ${d}`); assert.equal(c.known > 0, laughs);
  }
  const G = make(R2); let n = 0; const seen = []; while (!seen.some(e => e.type === 'laugh')) { run(G, 1, K(), seen); assert.ok(++n < 20 * TICK); }
  assert.ok(Math.abs(n / TICK - 14) < .1, `laughs by itself after ${n / TICK} s`);
  // Known for 8 s and not taken, he dashes to another place.
  let m = 0; while (G.chase.st === 'hide') { run(G, 1); assert.ok(++m < 20 * TICK); } assert.ok(Math.abs(m / TICK - 8) < .1, `known for ${m / TICK} s`);
});

test('round 2: one snigger a visit at a wrong place, also hopping on it; the right one counts at once, known or not', () => {
  const G = make(R2); run(G, TICK); const c = G.chase, sniggers = (n, f) => run(G, n, f).filter(e => e.type === 'snigger').length;
  c.spot = 5;
  for (const i of [0, 1, 2, 3, 4]) {
    const at = SPOTS[i]; c.still = 0; put(G, at.x, at.y);
    assert.equal(sniggers(5 * TICK, k => (k % 60 < 20 ? side(k % 2 ? 1 : -1) : K({ jump: k % 60 > 40 }))), 1, `one a visit at ${at.x},${at.y}`);
  }
  put(G, 353, 14); run(G, 1); put(G, SPOTS[4].x, SPOTS[4].y); c.still = 0; assert.equal(sniggers(TICK, K()), 1, 'gone and back is a new visit');
  assert.equal(c.finds, 0);
  c.known = 0; c.still = 0; c.at = -1; const at = SPOTS[c.spot]; put(G, at.x, at.y);
  const seen = run(G, 1); assert.equal(c.finds, 1); assert.ok(seen.some(e => e.type === 'catch' && e.r === 2 && e.n === 1 && !e.last) && c.st === 'dash');
  const H = make(R2); run(H, TICK); H.chase.known = 8; find(H);
});

test('round 2: two finds end it, and the head always goes more than 7 away', () => {
  const places = new Set();
  for (let s = 1; s <= 60; s++) {
    const G = make(R2, {}, s), c = G.chase; assert.ok(Math.abs(SPOTS[c.spot].x - G.p.x) > 7, `begins at ${SPOTS[c.spot].x}`);
    places.add(c.spot); run(G, TICK);
    let at = SPOTS[c.spot].x; find(G); assert.ok(Math.abs(SPOTS[c.spot].x - at) > 7, `after a find from ${at} to ${SPOTS[c.spot].x}`);
    // Also when he dashes off because he was not taken.
    until(G, () => c.st === 'hide'); put(G, 340, 14); at = SPOTS[c.spot].x; c.known = .1; until(G, () => c.st === 'dash'); assert.ok(Math.abs(SPOTS[c.spot].x - at) > 7, `from ${at} to ${SPOTS[c.spot].x}`);
    until(G, () => c.st === 'hide'); put(G, 340, 14); run(G, 1); find(G); assert.equal(c.st, 'end'); assert.ok(c.ghost && G.p.freeze > 0 && G.ev.some(e => e.type === 'spook'));
    assert.ok(shut(G).includes(369)); const t = c.t; until(G, () => c.open); assert.ok(c.t - t > CHASE.dust - .05); assert.equal(shut(G).join(), SHUT[2.5].join());
  }
  assert.ok(places.size >= 4, 'by chance, not always the same');
});

test('round 3: two stamps within the parade end it, one alone never does', () => {
  for (const [gap, ends] of [[null, false], [1, true], [2.5, true], [4.5, true], [5, false], [8, false]]) {
    const G = make(R3); run(G, TICK); feed(G);
    const seen = run(G, Math.round((gap ?? 0) * TICK)); if (gap !== null) feed(G);
    run(G, 12 * TICK, K(), seen);
    assert.equal(seen.filter(e => e.type === 'stamp').length, gap === null ? 1 : 2, `gap ${gap}`);
    assert.equal(seen.some(e => e.type === 'lured'), ends, `gap ${gap}`); assert.equal(G.chase === undefined, ends, `gap ${gap}: ${G.chase?.st}`);
  }
});

test('round 3: after 30 s without a stamp Nib throws one in and then another; a stamp of his own starts the time again', () => {
  const press = (G, secs, at = {}) => { const got = []; for (let n = 1; n <= secs * TICK; n++) { if (at.n === n) feed(G); step(G, K()); for (const e of G.ev) if (e.type === 'press') got.push([n / TICK, !!e.nib]); } return got; };
  const a = press(make(R3), 40);
  assert.ok(a.length === 2 && a.every(p => p[1]), JSON.stringify(a)); assert.ok(Math.abs(a[0][0] - 30) < .1 && Math.abs(a[1][0] - a[0][0] - CHASE.press.again - CHASE.press.warn) < .1, JSON.stringify(a));
  const b = press(make(R3), 60, { n: 20 * TICK });
  assert.deepEqual(b.map(p => p[1]), [false, true, true], JSON.stringify(b)); assert.ok(Math.abs(b[1][0] - b[0][0] - CHASE.press.warn - 30) < .1, JSON.stringify(b));
});

test('round 3: a chicken every 8 or 20 s, each too late for the one before, still gets Nib to help after 60 s', () => {
  const press = (every, secs, watch) => { const G = make(R3), got = []; for (let n = 1; n <= secs * TICK && G.chase; n++) { if (n % (every * TICK) === 0) feed(G); step(G, K()); for (const e of G.ev) if (e.type === 'press' && e.nib) got.push(n / TICK); watch?.(G); } return { G, got }; };
  for (const every of [8, 20]) {
    const { G, got } = press(every, 90);
    assert.ok(got[0] >= 60 && got[0] < 61, `every ${every}: ${got}`); assert.ok(!G.chase && G.keep.eggs.includes('chase'), `every ${every}: not over`);
  }
  // Were the pair lost, he helps again 60 s after it (the parade is taken away here).
  const { got } = press(8, 200, G => { if (G.chase) G.chase.hens.length = 0; }), pair = CHASE.press.again + CHASE.press.warn;
  assert.equal(got.length, 6, `${got}`); for (const i of [1, 3, 5]) assert.ok(Math.abs(got[i] - got[i - 1] - pair) < .1, `${got}`);
  for (const i of [2, 4]) assert.ok(Math.abs(got[i] - got[i - 1] - CHASE.press.latest) < .1, `${got}`);
});

test('round 3: hands off the throw, wherever he is, the head is back within 45 s', () => {
  for (const x of [375, 429, 441, 459, 465]) {
    const G = make(R3); let n = 0;
    for (; n < 60 * TICK && G.chase; n++) { const d = x - G.p.x; step(G, K({ r: d > .5, l: d < -.5, jump: G.p.ground ? [402, 428].some(e => e - G.p.x > 0 && e - G.p.x < 1.2) || G.p.x > 402 && G.p.x < 405 && !G.p.jHeld : G.p.vy > 0 })); }
    assert.ok(!G.chase && n / TICK <= 45, `at ${x}: ${n / TICK} s, ${G.chase?.st}, he is at ${G.p.x.toFixed(1)}`);
    assert.ok(Math.abs(G.p.x - x) < 3, `at ${x}: he got to ${G.p.x}`); assert.ok(G.s.turned);
  }
});

test('round 3: in the press he comes out flat, a chicken beside it is gone, and the head comes home turned', () => {
  const G = make(R3); run(G, TICK); put(G, 447); feed(G); const seen = until(G, () => !G.chase.press.on && G.chase.press.t > 0);
  assert.ok(seen.some(e => e.type === 'flat') && G.p.freeze > .9 && G.p.flat > .9); run(G, 2 * TICK); assert.ok(G.p.flat <= 0);
  run(G, 8 * TICK); put(G, 440); G.chase.hen = { x: PRESS.x1 + .3, y: 14.5, vx: 0, vy: 0, w: .2, h: .3, t: 0, held: 0 }; G.chase.press.on = true; G.chase.press.hen = true; run(G, TICK); assert.equal(G.chase.hen, null);
  const end = []; feed(G); run(G, TICK, K(), end); feed(G); until(G, () => !G.chase).forEach(e => end.push(e));
  for (const t of ['lured', 'gulp', 'gothead', 'check']) assert.ok(end.some(e => e.type === t), t);
  assert.ok(!('flat' in G.p) && G.s.turned && G.check === OVER && G.p.armour >= 1); assert.deepEqual(['chase', 'hen-1'].filter(i => !G.keep.eggs.includes(i)), []); assert.equal(shut(G).length, 0);
  until(G, () => G.s.st === 'home'); assert.ok(G.s.turned); run(G, 2, i => K({ throw: i > 0 })); assert.ok(G.s.st === 'fly' && !('turned' in G.s));
});

test('a whole run: every gate is as the table says in every state, and nobody is ever in one', () => {
  for (const late of [0, 30]) {
    hand.late = late; seed(late + 1);
    const G = put(make(), 262), states = new Set();
    const r = play(G, () => false, 240, () => { const s = state(G); states.add(s); assert.equal(shut(G).join(), SHUT[s].join(), `state ${s}`); assert.ok(!inGate(G, G.p), `in a gate at ${G.p.x}`); });
    assert.ok(r.ok, r.why); home(G);
    assert.deepEqual([...states].map(String).sort(), Object.keys(SHUT).sort());
  }
  hand.late = 0;
});

test('the gates from the state alone', () => {
  const G = make();
  for (const [s, want] of Object.entries(SHUT)) {
    G.keep.eggs = s === 'over' ? ['chase'] : [];
    G.chase = s === 'over' || s === '0' ? undefined : { r: Math.floor(+s), open: +s % 1 > 0 };
    gates(G); assert.equal(shut(G).join(), want.join(), `state ${s}`);
  }
});

test('nobody stands in a gate when it shuts: 200 crossings at any pace, stopping, turning and jumping', () => {
  // Before each of the three thefts, with the gate behind him still open.
  const BEFORE = [
    () => put(make(PLINTH, { eggs: ['hen'] }), 270 + rand() * 4),
    () => { const G = corner(make(R1)); until(G, () => G.chase.open); return put(G, 333 + rand() * 5); },
    () => { const G = make(R2); run(G, TICK); find(G); put(G, 340); find(G); until(G, () => G.chase.open); return put(G, 368 + rand() * 4); },
  ];
  seed(7);
  for (let i = 0; i < 200; i++) {
    const G = BEFORE[i % 3](), r = G.chase?.r ?? 0; let left = 0, d = 1, j = false, was = shut(G), stole = false;
    for (let n = 0; (G.chase?.r ?? 0) === r; n++) {
      assert.ok(n < 60 * TICK, `crossing ${i % 3} never made`);
      if (left-- <= 0) { left = 3 + rand() * 30; d = rand() < .65 ? 1 : rand() < .5 ? -1 : 0; j = rand() < .35; G.p.vx = (rand() * 2 - 1) * 9; }
      step(G, side(d, { jump: j && n % 30 < 20 })); stole ||= G.ev.some(e => e.type === 'steal');
      const now = shut(G);
      for (const x of now.filter(x => !was.includes(x))) { const g = G.solids.find(s => s.chase && s.x0 === x); for (const [who, b] of [['he', G.p], ['Nib', G.chase.nib]]) assert.ok(!hitBox(b, g.x0, g.x1, g.y0, g.y1), `${who} stands in gate ${x} at ${b.x}`); }
      was = now; assert.ok(!inGate(G, G.p), `in a gate at ${G.p.x}`);
    }
    assert.ok(stole && G.s.st === 'stolen');
  }
});

// Blind play: keys held for a while, jumps, X hammered. Returns the seconds it took.
function blind(s, mins) {
  seed(s); const G = put(make(PLINTH, {}, s), 262); let d = 1, left = 0, n = 0, jump = false, armour = G.p.armour;
  for (; n < mins * 60 * TICK && !G.keep.eggs.includes('chase'); n++) {
    if (left-- <= 0) { left = 20 + rand() * 100; d = rand() < .66 ? 1 : rand() < .6 ? -1 : 0; }
    step(G, side(d, { jump: n % 45 === 0 ? (jump = rand() < .5, false) : jump && n % 45 < 25, throw: n % 9 < 3, u: rand() < .1 }));
    assert.ok(!G.p.dead && !G.ev.some(e => e.type === 'die' || e.type === 'armour'), `seed ${s}: hurt at ${G.p.x}`); assert.ok(G.p.armour >= armour, `seed ${s}: armour`); armour = G.p.armour;
    assert.ok(G.p.y > 11 && G.p.x > X0 && G.p.x < X1 && !inGate(G, G.p), `seed ${s}: out at ${G.p.x},${G.p.y}`); if (G.chase) assert.equal(G.s.st, 'stolen');
  }
  assert.ok(G.keep.eggs.includes('chase'), `seed ${s}: not done, round ${G.chase?.r} ${G.chase?.st} at ${G.p.x.toFixed(1)}`);
  return n / TICK;
}
test('blind random runs: nobody dies, no armour is lost, all finish', () => { for (let s = 1; s <= 5; s++) blind(s, 10); });

test('each round from its checkpoint is won, also by a late hand', () => {
  for (const late of [0, 24, 40]) {
    hand.late = late;
    for (const check of ROUNDS) for (let s = 1; s <= 3; s++) { seed(s); const G = make(check, {}, s); assert.equal(G.chase.r, check); assert.equal(G.s.st, 'stolen'); assert.ok(G.keep.eggs.includes('hen')); won(G); home(G); }
  }
  hand.late = 0;
});

// Some way into a round: one catch, one find, chickens on the belt.
function midway(check) {
  const G = make(check);
  if (check === R1) assert.ok(play(G, () => G.chase.nib.n >= 1).ok);
  if (check === R2) assert.ok(play(G, () => G.chase.finds === 1).ok);
  if (check === R3) { run(G, TICK); feed(G); run(G, 2 * TICK); assert.ok(G.chase.hens.length === 3); }
  return G;
}
const fresh = (G, r) => {
  const c = G.chase; assert.equal(c?.r, r); assert.equal(G.s.st, 'stolen'); assert.equal(G.check, r); assert.equal(c.hen, null); assert.equal(c.nib.n, 0);
  assert.equal(c.st, r === 2 ? 'hide' : 'run'); assert.equal(c.finds ?? 0, 0); assert.equal(c.hens.length, 0); assert.ok(!c.thrown && !c.open && G.p.armour >= 1);
  assert.equal(shut(G).join(), SHUT[r].join());
};

test('a death in the middle of a round starts that round again with the chicken in hand', () => {
  for (const check of ROUNDS) {
    const G = midway(check); G.p.dead = .05; const seen = run(G, 10);
    assert.ok(seen.some(e => e.type === 'respawn') && seen.some(e => e.type === 'steal' && e.again)); fresh(G, check);
    assert.ok(run(G, TICK, i => K({ throw: i === 50 })).some(e => e.type === 'hen'), 'the chicken is in hand'); won(G);
  }
});

test('a save and reload in the middle of a round comes back to the start of that round', () => {
  for (const check of ROUNDS) { const G = reload(midway(check)); fresh(G, check); won(G); home(G); }
  // Also while the head rolls to the shelves.
  const H = corner(make(R1)); until(H, () => H.chase.open); const G = reload(H); fresh(G, R1); won(G);
});

test('walk to 465 in round 3, save, reload: round 3, by the real save', () => {
  for (const x of [441, 455, 465]) {
    const G = create({ area: 'works', check: 10, keep: keep() }); const go = legs(); run(G, 30 * TICK, () => (G.p.x >= x ? K() : go(G, 1)));
    assert.ok(G.p.x >= x && G.chase?.r === 3, `at ${G.p.x}`); assert.equal(G.check, 10);
    const k = unpack(pack(stamp(G))), H = create({ area: k.area, check: k.check, keep: k });
    assert.equal(H.check, 10); assert.equal(H.chase?.r, 3); assert.equal(H.s.st, 'stolen'); won(H); assert.equal(H.check, 11);
  }
});

test('no checkpoint of the chase is lit by walking past it', () => {
  for (const x of [278, 342, 376, 465]) { const G = put(make(), x); run(G, TICK, side(1)); assert.equal(G.check, PLINTH, `at ${x}`); }
});

test('begun behind it, he has it behind him', () => {
  const G = make(OVER); assert.ok(!G.chase && G.s.st === 'home'); assert.deepEqual(['hen', 'chase', 'hen-1'].filter(i => !G.keep.eggs.includes(i)), []); assert.equal(shut(G).length, 0);
  // Never again, forwards or back.
  const go = legs(); run(G, 30 * TICK, i => go(G, i < 15 * TICK ? -1 : 1)); assert.ok(!G.chase);
});

test('head in the air, biting or lying while he crosses 276: stolen, the chain gone, no recall left over', () => {
  const over = (G, f, what) => {
    let was; const seen = until(G, () => G.chase, i => { was = G.s.st; return typeof f === 'function' ? f(i) : f; }, 20 * TICK); assert.notEqual(was, 'home', `${what}: the head was not away`); assert.equal(G.s.st, 'stolen', what); assert.ok(!G.p.hang && !G.p.onSkull && !G.s.ring, what);
    for (const k of ['recall', 'home']) assert.ok(!seen.slice(seen.findIndex(e => e.type === 'steal')).some(e => e.type === k), `${what}: ${k}`);
    const after = run(G, 5 * TICK, i => side(i % 100 < 50 ? 1 : -1, { throw: i % 7 < 4, d: i % 90 < 9 }));
    assert.ok(!after.some(e => ['recall', 'home', 'throw'].includes(e.type)) && G.s.st === 'stolen' && !G.s.next, what);
  };
  for (const [u, d, from] of [[false, false, 274.5], [true, false, 274.5], [false, true, 272]]) for (const n0 of [0, 2, 4, 6]) {
    const G = put(make(PLINTH, { eggs: ['hen'] }), from); let n = 0;
    over(G, () => side(1, { throw: n++ === n0, u, d }), `thrown ${u ? 'up' : d ? 'low' : 'flat'} at tick ${n0}`);
  }
  // It lies on the floor behind him.
  const L = put(make(PLINTH, { eggs: ['hen'] }), 275); L.p.f = -1; run(L, 45, i => K({ d: true, throw: i < 2 })); assert.equal(L.s.st, 'fly'); over(L, side(1), 'lying');
  // It bites a ring just beyond the line while he walks under it.
  for (const up of [false, true]) {
    const G = put(make(PLINTH, { eggs: ['hen'] }, 1, { ...COURSE, RINGS: [{ id: 'near', x: 277.7, y: 18.9, reach: .9 }] }), 274.6);
    until(G, () => G.s.st === 'bite', i => K({ u: true, throw: true }), TICK); assert.ok(!G.chase);
    over(G, () => side(1, { throw: true, u: up, jump: up && G.p.x > 275 }), `biting${up ? ', in the air' : ''}`);
  }
});

test('every change of the keep by the chase is saved, and what a load adds is added again by the next load', () => {
  const G = put(make(), 264), saves = []; const note = () => { const t = toSave(G); if (t) saves.push(JSON.parse(t)); };
  for (let i = 0; i < 300 && !G.chase; i++) { step(G, side(1)); note(); }
  assert.ok(saves.some(k => k.eggs.includes('hen')), 'the chicken'); assert.equal(saves.at(-1).check, R1);
  const r = play(G, () => false, 240, note); assert.ok(r.ok);
  const end = saves.findLast(k => k.eggs.includes('chase')); assert.ok(end.eggs.includes('hen-1') && end.check === OVER);
  assert.deepEqual([...new Set(saves.map(k => k.check))], [PLINTH, R1, R2, R3, OVER]);
  // A load adds silently what its checkpoint means; a page closed at once keeps the old save, and the next load adds it again.
  for (const check of [...ROUNDS, OVER]) { const k = keep({ check }), H = create({ area: COURSE, check, keep: structuredClone(k) }); assert.equal(toSave(H), null); assert.ok(H.keep.eggs.includes('hen')); assert.equal(H.keep.eggs.includes('chase'), check === OVER); }
});

test('test mode: the rescue leaves the head stolen, and switched off during a round it goes on for real', () => {
  for (const check of ROUNDS) {
    const G = make(check); setGod(G, true); run(G, 3 * TICK, side(1)); G.p.y = -30; const seen = run(G, 5);
    assert.ok(seen.some(e => e.type === 'rescue') && G.chase.r === check && G.s.st === 'stolen');
    const c = G.chase; setGod(G, false); assert.equal(G.chase, c); assert.equal(G.check, check); won(G); home(G);
  }
});

test('test mode, the chain first: on before the chase, off wherever, he gets through for real, also after a reload', () => {
  for (const [on, name] of [[PLINTH, 'the plinth'], [R1, 'round 1']]) for (const off of ['after', 'r2', 'r3', 'back']) {
    const G = make(on); if (on === PLINTH) put(G, 262);
    setGod(G, true); delete G.own.chain;
    assert.ok(play(G, () => off === 'r2' && G.chase?.r === 2 || off === 'r3' && G.chase?.r === 3).ok);
    if (off === 'back') put(G, 270);
    const label = `from ${name}, off ${off}`;
    assert.equal(setGod(G, false), true, `${label}: bequeath's answer`); assert.ok(G.keep.chain && !G.god && !G.own, label);
    assert.ok(!G.keep.eggs.includes('chase') && G.keep.eggs.includes('hen'), `${label}: ${G.keep.eggs}`); assert.ok(!inGate(G, G.p), label);
    assert.equal(shut(G).join(), SHUT[state(G)].join(), label);
    // What the save gets is never behind what he had, never beyond the round he is put in.
    assert.equal(stamp(G).check, off === 'r2' || off === 'r3' ? on : G.check, label); assert.ok(G.check === on || G.check === R1, label);
    for (const H of [reload(G), G]) {
      const go = legs(); for (let i = 0; i < 900 && !H.chase; i++) step(H, go(H, 1));
      won(H); home(H); assert.deepEqual(['hen', 'chase', 'hen-1'].filter(e => !H.keep.eggs.includes(e)), [], label);
    }
  }
});

test('test mode: a trial that won the chase does not throw the real run back, nor let it skip anything', () => {
  for (const check of ROUNDS) {
    const G = make(check); setGod(G, true); won(G); setGod(G, false); fresh(G, check); assert.equal(stamp(G).check, check);
    // On and off again at once changes nothing about the round.
    const c = G.chase; setGod(G, true); setGod(G, false); assert.equal(G.chase, c); assert.equal(G.check, check);
  }
  // Still before the chase, walked back in front of the start: the gates are as before, not as the trial left them.
  const G = put(make(), 262); setGod(G, true); won(G); put(G, 262); assert.ok(G.s.turned); setGod(G, false);
  assert.ok(!('turned' in G.s), 'the head is still the wrong way round');
  assert.ok(!G.chase && !G.keep.eggs.includes('hen') && G.check === PLINTH); assert.equal(shut(G).join(), SHUT[0].join()); won(G);
});

test('test mode: a round begun in the trial lights its next checkpoint for real, also after a trial from another area', () => {
  // As after a trial that walked in from the area before: the save still says that one (moveOn, areas.js).
  const G = put(make(), 262); setGod(G, true); G.held = { area: 'quarter', check: 3 };
  assert.ok(play(G, () => G.chase?.r === 2).ok); setGod(G, false);
  assert.ok(G.chase.r === 2); assert.deepEqual([stamp(G).area, stamp(G).check], ['quarter', 3]);
  assert.ok(play(G, () => G.chase?.r === 3).ok); assert.deepEqual([stamp(G).area, stamp(G).check], ['course', R3]); assert.ok(!G.held);
  const H = put(make(), 262); setGod(H, true); H.held = { area: 'quarter', check: 3 }; assert.ok(play(H, () => H.chase?.r === 3).ok); setGod(H, false);
  won(H); assert.deepEqual([stamp(H).area, stamp(H).check], ['course', OVER]);
  // Lit in the trial alone, the save keeps the other area.
  const T = put(make(), 262); setGod(T, true); T.held = { area: 'quarter', check: 3 }; won(T); assert.equal(stamp(T).area, 'quarter');
});

test('test mode: a real run that never came to the plinth is not moved on into the chase', () => {
  const W = works.CHECK, at = (check, x) => { const G = create({ area: 'works', check, keep: keep() }); setGod(G, true); put(G, x); G.check = 8; setGod(G, false); return G; };
  // Past the start: back to the real checkpoint, with nothing of the chase.
  for (const x of [300, 400, 472]) { const G = at(3, x); assert.equal(G.check, 3, `from ${x}`); assert.equal(G.p.x, W[3].x); assert.ok(!G.chase && G.s.st === 'home' && !G.keep.eggs.includes('hen')); assert.equal(shut(G).join(), SHUT[0].join()); assert.equal(stamp(G).check, 3); }
  // From the plinth's own checkpoint it is the first round.
  const H = at(7, 400); assert.equal(H.check, 8); assert.equal(H.chase?.r, 1); won(H); home(H);
  // Still before the start, he stays.
  const T = at(3, 250); assert.equal(T.check, 3); assert.equal(T.p.x, 250); assert.ok(!T.chase && !T.keep.eggs.includes('hen'));
});

test('switching off a test mode that is not running changes nothing, at any point of the chase', () => {
  const G = put(make(), 262), same = () => { const a = JSON.stringify([G, G.keep]), ev = G.ev.length; assert.equal(setGod(G, false), false); assert.equal(JSON.stringify([G, G.keep]), a); assert.equal(G.ev.length, ev); };
  same(); for (const r of [1, 2, 3]) { assert.ok(play(G, () => G.chase?.r === r).ok); same(); } won(G); same();
  // Also where the rule of the test mode would have something to say.
  const H = put(make(), 300), a = JSON.stringify(H); setGod(H, false); assert.equal(JSON.stringify(H), a);
});
