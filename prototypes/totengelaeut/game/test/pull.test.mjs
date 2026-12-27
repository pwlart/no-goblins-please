// Pull (sim/pull.js): a thing hangs at a ring. Whoever has bitten it makes the chain go tight, by the throw button or by walking
// away from it, and only once it has been tight a moment the thing comes loose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, standing, DT } from '../src/sim/sim.js';
import { grip } from '../src/sim/grip.js';
import { rewind, pulling, LOOSE, TIE } from '../src/sim/pull.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
// The thing ends at 3..5, top 2.2, and begins 4 higher: beside the ring, to the right.
const THING = { id: 't', ring: 'a', x0: 3, x1: 5, y0: 1.7, y1: 2.2, from: 4 };
const room = (pulls = [THING], more = [], o) => ({ id: 'room', SOLIDS: [box(-40, 40, -2, 0), ...more], RINGS: [{ id: 'a', x: 0, y: 5 }], PULLS: pulls, CHECK: [{ x: -10, y: 0 }], ...o });
function at(area, x, { y = 0, way = 1 } = {}) {
  const G = create({ area, keep: { ...newKeep(), chain: true }, grip: grip(way) });
  G.en = []; Object.assign(G.p, { x, y, base: y, build: 0, inv: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
  return G;
}
const tick = (G, inp = {}) => step(G, { ...KEYS, ...inp });
function run(G, n, inp = {}, each) { const seen = []; for (let i = 0; i < n; i++) { tick(G, typeof inp === 'function' ? inp(i) : inp); seen.push(...G.ev.map(e => ({ ...e }))); each?.(i); } return seen; }
const types = seen => seen.map(e => e.type);
// Bites ring a from x -5 and leaves the head there; `held` is what way 1 goes on holding.
function biting(G) {
  run(G, 1, { u: true, throw: true }); for (let i = 0; i < 60 && G.s.st !== 'bite'; i++) tick(G, { u: G.grip.way === 1, throw: G.grip.way === 1 });
  assert.equal(G.s.st, 'bite'); return G.grip.way === 1 ? { throw: true } : {};
}
// The button's gesture: way 1 lets go, ways 2 and 3 press.
const ask = G => run(G, 1, { throw: G.grip.way !== 1 });
// ... and on with nothing held until the thing comes loose: the events of all those ticks.
function off(G) { const seen = ask(G); for (let i = 0; i < 90 && !types(seen).includes('pull'); i++) seen.push(...run(G, 1)); return seen; }

test('a level without pulls has none, and no other area gets the field', () => {
  for (const id of Object.keys(LEVELS)) if (!LEVELS[id].PULLS.length) assert.ok(!('pulls' in create({ area: id })), id);
  assert.ok(!('pulls' in create({ area: room([]) })));
});

test('the thing hangs from higher up, is a solid there, and shows in the state', () => {
  const G = create({ area: room() }), [o] = G.pulls;
  assert.deepEqual([o.id, o.ring, o.x0, o.x1, o.y0, o.y1, o.st, o.kind], ['t', 'a', 3, 5, 5.7, 6.2, 'up', 'ledge']);
  assert.ok(G.solids.includes(o) && Object.keys(G).includes('pulls'));
  run(G, 120); assert.deepEqual([o.y1, o.st], [6.2, 'up']);
  assert.equal(create({ area: room([{ ...THING, kind: 'stone' }]) }).pulls[0].kind, 'stone');
});

test('leaving a loaded ring by the throw button tears the thing loose, in every way; it lands where the level says', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -5, { way }), [o] = G.pulls, keep = biting(G);
    run(G, 60, keep); assert.equal(o.st, 'up', `way ${way}: holding on pulls nothing`);
    const seen = off(G); assert.equal(o.st, 'fall', `way ${way}`);
    assert.deepEqual(seen.filter(e => e.type === 'pull').map(e => [e.x, e.y, e.id]), [[0, 5, 't']]);
    let n = 0, y = o.y1; const after = run(G, 120, {}, () => { assert.ok(o.y1 <= y && y - o.y1 <= (LOOSE.speed * DT + 1e-9)); y = o.y1; if (o.st === 'fall') n++; });
    assert.deepEqual([o.st, o.y0, o.y1], ['down', 1.7, 2.2], `way ${way}`);
    assert.equal(types(after).filter(t => t === 'settle').length, 1);
    assert.ok(n * DT > 4 / LOOSE.speed && n * DT < 4 / LOOSE.speed + .5, `a jerk and then ${LOOSE.speed} a second: ${n} ticks`);
    assert.equal(G.s.st, 'home', 'the head comes home as usual');
  }
});

test('a leap, a blow, a fall or a gate do not pull', () => {
  for (const way of [1, 2, 3]) {
    const hang = o => { const G = at(o, -5, { way }), keep = biting(G); for (let i = 0; i < 40; i++) tick(G, { ...keep, u: way === 1 ? i > 2 : true }); tick(G, keep); return [G, keep]; };
    const climbless = room([THING], [], { SOLIDS: [box(-40, 40, -20, -18)] });
    let [G, keep] = [at(climbless, 0, { way }), way === 1 ? { throw: true } : {}];
    Object.assign(G.p, { y: -1.3, ground: false, coyote: 0, hang: true, tHeld: way === 1 }); Object.assign(G.s, { st: 'bite', ring: G.L.RINGS[0], x: 0, y: 5, len: 5, held: true, fresh: true, free: false, rise: 0, top: 0 });
    const leap = run(G, 3, { ...keep, jump: true }); assert.ok(types(leap).includes('leap') && !types(leap).includes('pull') && G.pulls[0].st === 'up', `way ${way}: leap`);
    [G, keep] = hang(room()); G.p.inv = 0; G.en.push({ k: 'candle', x: G.p.x, y: G.p.y, hx: G.p.x, hy: G.p.y, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: true, w: .42, h: 1.2 });
    run(G, 2, keep); assert.ok(G.s.st !== 'bite' && G.pulls[0].st === 'up', `way ${way}: blow`);
    [G, keep] = hang(room()); G.p.y = -50; run(G, 2, keep); assert.ok(G.p.dead && G.pulls[0].st === 'up', `way ${way}: fall`);
    // A gate coming into the biting head.
    [G, keep] = hang(room([THING], [], { SHUTTERS: [{ x0: -.5, x1: .5, y0: 4.5, y1: 9, rest: 3, move: 1, phase: 4 }] }));
    const seen = run(G, 400, keep); assert.ok(!types(seen).includes('pull') && G.pulls[0].st === 'up', `way ${way}: gate`);
  }
});

test('at a loaded ring he cannot climb, everything else is as usual; afterwards it is an ordinary ring', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -5, { way }), keep = biting(G), len = G.s.len;
    run(G, 120, { ...keep, u: true }); assert.ok(G.p.ground && G.s.len >= len - 1e-9 && G.s.st === 'bite', `way ${way}: ${G.s.len} of ${len}`);
    run(G, 30, { ...keep, d: true }); assert.ok(G.s.len > len);
    off(G); run(G, 60); assert.equal(G.pulls[0].st, 'down');
    const again = biting(G); tick(G, again); run(G, 120, { ...again, u: true }); assert.ok(G.p.y > 1, `way ${way}: climbs at it, ${G.p.y}`);
  }
});

test('what is down stays down after a death, not in a new game; rewind puts all up again', () => {
  const two = [THING, { ...THING, id: 'u', x0: -12, x1: -11 }];
  const G = at(room(two), -5, { way: 2 }); biting(G); off(G); run(G, 90);
  assert.deepEqual(G.pulls.map(o => o.st), ['down', 'down']);
  G.p.y = -50; tick(G); assert.ok(G.p.dead); run(G, 300); assert.ok(!G.p.dead);
  assert.deepEqual(G.pulls.map(o => [o.st, o.y1]), [['down', 2.2], ['down', 2.2]]);
  assert.deepEqual(create({ area: room(two) }).pulls.map(o => o.st), ['up', 'up']);
  rewind(G, ['u']); assert.deepEqual(G.pulls.map(o => [o.st, o.y1]), [['down', 2.2], ['up', 6.2]]);
  rewind(G); assert.deepEqual(G.pulls.map(o => [o.st, o.y0, o.y1]), [['up', 5.7, 6.2], ['up', 5.7, 6.2]]);
  rewind(create({ area: 'test' })); // nothing to do
  // Dying while it falls: it goes on falling.
  const H = at(room(), -5, { way: 2 }); biting(H); off(H); assert.equal(H.pulls[0].st, 'fall'); H.p.y = -50; run(H, 90); assert.equal(H.pulls[0].st, 'down');
});

test('a one-way thing carries whoever stands on it and never crushes', () => {
  const G = at(room(), 4, { y: 6.2, way: 2 }); run(G, 5); assert.ok(G.p.on === G.pulls[0]);
  assert.equal(standing(G)?.y, 6.2, 'still: safe ground');
  G.pulls[0].st = 'fall'; let off = 0; run(G, 90, {}, () => { if (G.p.on !== G.pulls[0]) off++; assert.ok(G.p.y === G.pulls[0].y1 || off < 1, `${G.p.y} and ${G.pulls[0].y1}`); });
  assert.deepEqual([G.p.y, off, G.pulls[0].st, G.deaths], [2.2, 0, 'down', 0]);
  // Coming down over one who stands under it, to the floor and below: it passes him.
  for (const y1 of [2.2, 1, 0]) {
    const H = at(room([{ ...THING, y0: y1 - .5, y1 }]), 4, { way: 2 }); H.pulls[0].st = 'fall';
    run(H, 90, {}, () => assert.ok(H.p.x === 4 && Math.abs(H.p.y) < .03 && !H.p.dead, `${H.p.x},${H.p.y}`)); assert.equal(H.pulls[0].st, 'down');
  }
  // Moving it is not safe ground for the test mode.
  const M = at(room(), 4, { y: 6.2, way: 2 }); M.pulls[0].st = 'fall'; run(M, 20); assert.ok(M.p.on === M.pulls[0]); assert.equal(standing(M), null);
});

test('a solid thing gives way to him, and waits where he has no place to go', () => {
  const solid = { ...THING, kind: 'stone', y0: 0, y1: .8, from: 4 };
  const inside = G => { const o = G.pulls[0], p = G.p; return p.x + p.w > o.x0 + .02 && p.x - p.w < o.x1 - .02 && p.y + p.h > o.y0 + .02 && p.y < o.y1 - .02; };
  for (const x of [3.1, 3.6, 4.8]) {
    const G = at(room([solid]), x, { way: 2 }); G.pulls[0].st = 'fall';
    run(G, 120, {}, () => { assert.ok(!inside(G) && !G.p.dead, `at ${x}: ${G.p.x},${G.p.y} against ${G.pulls[0].y0}`); });
    assert.deepEqual([G.pulls[0].st, G.deaths], ['down', 0], `at ${x}`);
  }
  // A niche as wide as the thing: nowhere to go.
  const niche = [box(1, 3, 0, 9), box(5, 7, 0, 9)];
  const G = at(room([solid], niche), 4, { way: 2 }); G.pulls[0].st = 'fall';
  run(G, 200, {}, () => assert.ok(!inside(G) && !G.p.dead && G.p.x === 4 && G.p.y === 0, `${G.p.x},${G.p.y} against ${G.pulls[0].y0}`));
  assert.ok(G.pulls[0].st === 'fall' && G.pulls[0].y0 >= 1.5 - 1e-9 && G.pulls[0].y0 < 1.7, `${G.pulls[0].y0}`);
  // Once he is gone it comes down.
  G.p.x = -8; run(G, 90); assert.equal(G.pulls[0].st, 'down');
  // Standing on a solid one he rides it down.
  const H = at(room([solid]), 4, { y: 4.8, way: 2 }); run(H, 5); assert.ok(H.p.on === H.pulls[0]); H.pulls[0].st = 'fall'; run(H, 90);
  assert.deepEqual([H.p.y, H.p.on === H.pulls[0], H.pulls[0].st], [.8, true, 'down']);
});

test('pull works by the level data alone: two things at one ring come together, another ring keeps its own', () => {
  const area = room([THING, { ...THING, id: 'u', x0: -12, x1: -11 }, { ...THING, id: 'v', ring: 'b', x0: 8, x1: 9 }], [], { RINGS: [{ id: 'a', x: 0, y: 5 }, { id: 'b', x: 12, y: 5 }] });
  const G = at(area, -5, { way: 2 }); biting(G); const seen = off(G);
  assert.deepEqual(seen.filter(e => e.type === 'pull').map(e => e.id), ['t', 'u']);
  assert.deepEqual(G.pulls.map(o => o.st), ['fall', 'fall', 'up']);
});

// A loaded ring does not carry him (ruling 6): no hanging, so no swing, no climb and no leap from it.
const pulled = seen => seen.some(e => e.type === 'pull');
// The ring over a ledge he can run off, with a pit beside it that is deeper than the chain is long.
const brink = (o = {}) => room([THING], [], { SOLIDS: [box(-40, -3, -2, 0), box(-3, 40, -40, -20)], deathY: -60, ...o });

test('bitten in the air the chain runs out to its full length, he comes down and pulls from the floor', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -3.5, { way }), held = way === 1;
    run(G, 1, { jump: true });
    let hung = false, air = false;
    run(G, 1, { u: true, throw: true, jump: true });
    for (let i = 0; i < 90; i++) { tick(G, { u: held, throw: held, jump: i < 10 }); hung ||= G.p.hang; air ||= G.s.st === 'bite' && !G.p.ground; }
    assert.ok(air, `way ${way}: the bite was in the air`);
    assert.deepEqual([hung, G.p.ground, G.p.y, G.s.st, G.pulls[0].st], [false, true, 0, 'bite', 'up'], `way ${way}`);
    assert.ok(Math.abs(G.s.len - Math.min(G.grip.max, dist(G) + TIE.slack)) < .02, `way ${way}: slack again from the landing, ${G.s.len} at ${dist(G)}`);
    assert.ok(pulled(off(G)) && G.pulls[0].st === 'fall', `way ${way}`);
  }
});

test('run off an edge at a loaded ring he falls, the chain runs out freely and the head slips off at its end', () => {
  for (const way of [1, 2, 3]) {
    const H = at(brink(), -5, { way }), held = biting(H);
    let hung = false, fell = false;
    const seen = run(H, 150, { ...held, r: true }, () => { hung ||= H.p.hang; fell ||= H.s.st === 'bite' && !H.p.ground; if (H.s.st === 'bite' && !H.p.ground) assert.equal(H.s.len, H.grip.max); });
    assert.ok(fell && !hung, `way ${way}`);
    assert.ok(seen.some(e => e.type === 'recall') && !pulled(seen) && H.pulls[0].st === 'up', `way ${way}`);
    assert.ok(H.s.st !== 'bite' && H.p.y < -3, `way ${way}: ${H.s.st} at ${H.p.y}`);
  }
});

test('a jump within the chain leaves the head biting; nothing is pulled', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -5, { way }), keep = biting(G);
    run(G, 30, { ...keep, r: true }); run(G, 60, keep);
    const seen = run(G, 45, i => ({ ...keep, jump: i < 30 }));
    assert.deepEqual([G.s.st, G.p.ground, pulled(seen)], ['bite', true, false], `way ${way}`);
    assert.ok(Math.abs(G.s.len - Math.min(G.grip.max, dist(G) + TIE.slack)) < .02, `way ${way}: ${G.s.len} at ${dist(G)}`);
  }
});

test('Space right after a bite in the air is no leap', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -3, { way }), held = way === 1;
    run(G, 1, { jump: true }); run(G, 1, { u: true, throw: true, jump: true });
    let i = 0; for (; i < 60 && G.s.st !== 'bite'; i++) tick(G, { u: held, throw: held, jump: i < 8 });
    assert.ok(G.s.st === 'bite' && !G.p.ground && !G.p.hang, `way ${way}: in the bite's own tick`);
    const vy = G.p.vy, seen = run(G, 3, { u: held, throw: held, jump: true });
    assert.ok(!seen.some(e => e.type === 'leap' || e.type === 'jump') && !pulled(seen), `way ${way}`);
    assert.ok(G.p.vy < vy && !G.p.hang && G.s.st === 'bite', `way ${way}: ${G.p.vy} after ${vy}`);
  }
});

test('once it is torn loose the ring is ordinary: he climbs and hangs there, in every way', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -5, { way }); biting(G); off(G); run(G, 90);
    const again = biting(G); tick(G, again); run(G, 90, { ...again, u: true });
    assert.ok(G.p.hang || G.p.onSkull, `way ${way}`);
    assert.ok(G.s.len < G.grip.max, `way ${way}`);
  }
});

test('biting a loaded ring in full flight, and slipping off it, does not brake him', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -2, { way, y: 2 });
    Object.assign(G.p, { ground: false, coyote: 0, fling: true, vy: 12, tHeld: true });
    Object.assign(G.s, { st: 'fly', x: -.2, y: 5, vx: 3, vy: 0, held: true, idle: 0 });
    const held = way === 1;
    tick(G, { throw: held }); assert.ok(G.s.st === 'bite' && G.p.fling, `way ${way}`);
    let vy = G.p.vy; tick(G, { throw: held }); assert.ok(Math.abs(G.p.vy - (vy - 38 * DT)) < 1e-9, `way ${way}: ${G.p.vy} after ${vy}`);
    // Far out, the chain snaps taut while he still rises.
    Object.assign(G.p, { x: -9, vx: -3, vy: 12 }); vy = G.p.vy;
    tick(G, { throw: held }); assert.equal(G.s.st, 'back', `way ${way}`);
    tick(G, { throw: held }); assert.ok(G.p.vy > vy - 3 * 38 * DT, `way ${way}: ${G.p.vy} after ${vy}`);
  }
});

// ---- The chain goes tight, then the thing comes down (TIE: slack, reel, hold).
const dist = G => Math.hypot(G.p.x - G.s.x, G.p.y + 1.3 - G.s.y);
const held = G => ({ throw: G.grip.way === 1 });
// The head already at ring a, he where it says.
function bitten(way, x, { area = room(), y = 0 } = {}) {
  const G = at(area, x, { way, y }), r = G.rings?.find(o => o.id === G.L.PULLS[0].ring) ?? G.L.RINGS[0];
  Object.assign(G.s, { st: 'fly', x: r.x - .1, y: r.y, vx: 3, vy: 0, held: true, idle: 0 });
  tick(G, { throw: way === 1 }); assert.equal(G.s.st, 'bite'); return G;
}
// Ticks on with these keys until the pull: { at: in which tick, taut: in which it went tight last, seen }; at -1: it did not come.
function until(G, inp = {}, most = 240, each) {
  const seen = []; let taut = pulling(G)?.phase === 'taut' ? -1 : null;
  for (let i = 0; i < most; i++) {
    const before = pulling(G)?.phase;
    seen.push(...run(G, 1, typeof inp === 'function' ? inp(i) : inp));
    if (G.ev.some(e => e.type === 'taut')) taut = i;
    if (pulling(G)?.phase === 'taut') assert.ok(G.s.len <= dist(G) + .02 && pulling(G).slack <= .02, `taut at ${G.s.len}, ${dist(G)} off`);
    each?.(i);
    if (G.ev.some(e => e.type === 'pull')) { assert.ok(before === 'taut' && taut !== null && taut < i, 'taut before pull'); return { at: i, taut, seen }; }
  }
  return { at: -1, taut, seen };
}
// Ring a low enough to stand right at it; its thing as ever.
const low = () => room([THING], [], { RINGS: [{ id: 'a', x: 0, y: 2.2 }] });

test('the numbers of the pull', () => { assert.deepEqual(TIE, { slack: .9, reel: 3.5, hold: .2 }); });

test('on the floor the chain at a loaded ring hangs .9 longer than the way to it, never beyond its full length; in the air it runs out', () => {
  for (const way of [1, 2, 3]) {
    for (const x of [-5, -2, 0, 3, -6.9]) {
      const G = bitten(way, x), want = Math.min(G.grip.max, dist(G) + TIE.slack);
      assert.ok(Math.abs(G.s.len - want) < .02, `way ${way}, x ${x}: ${G.s.len}, ${want}`);
      run(G, 60, held(G)); assert.ok(Math.abs(G.s.len - want) < .02 && G.p.x === x && G.p.y === 0, `way ${way}, x ${x}`);
      assert.deepEqual([pulling(G).phase, pulling(G).k, pulling(G).ring.id], ['slack', 0, 'a']);
      assert.ok(Math.abs(pulling(G).slack - (want - dist(G))) < .02);
    }
    const G = bitten(way, -3, { y: 2 }); assert.equal(G.s.len, G.grip.max, `way ${way}: in the air`);
    for (let i = 0; i < 40; i++) tick(G, held(G)); assert.ok(G.p.ground && Math.abs(G.s.len - dist(G) - TIE.slack) < .02, `way ${way}: ${G.s.len} at ${dist(G)}`);
    assert.equal(pulling(at(room(), -5, { way })), null);
  }
});

test('the button reels it in: slack, reel, taut, then the pull .2 to .6 s later, and the head comes home as the thing begins to fall', () => {
  const cases = [[-5, {}], [-2, {}], [0, {}], [-6.9, {}], [3, {}], [0, { area: low() }], [-.3, { area: low() }], [-6, { area: low() }]];
  for (const way of [1, 2, 3]) for (const [x, o] of cases) {
    const G = bitten(way, x, o), [thing] = G.pulls, name = `way ${way}, x ${x}${o.area ? ', low ring' : ''}`, was = [G.p.x, G.p.y], r = G.s.ring;
    run(G, 20, held(G));
    let len = G.s.len, k = 0; const phases = ['slack'];
    const { at: n, seen } = until(G, i => (i ? {} : { throw: way !== 1 }), 90, () => {
      assert.deepEqual([G.p.x, G.p.y], was, `${name}: reeling neither drags nor lifts`);
      const now = pulling(G); if (!now) return;
      assert.ok(G.s.len <= len + 1e-9, `${name}: only shorter`); len = G.s.len;
      if (now.phase !== phases.at(-1)) { phases.push(now.phase); k = 0; }
      assert.ok(now.k >= k - 1e-9 && now.k >= 0 && now.k <= 1, `${name}: ${now.phase} ${now.k} after ${k}`); k = now.k;
      assert.deepEqual([G.s.st, thing.st], ['bite', 'up'], name);
    });
    assert.ok(n * DT >= .2 - 1e-9 && n * DT <= .6 + 1e-9, `${name}: the pull ${n} ticks after the press`);
    assert.ok(['slack,reel,taut', 'slack,taut'].includes(String(phases)), `${name}: ${phases}`);
    assert.deepEqual(seen.filter(e => e.type === 'taut' || e.type === 'pull').map(e => [e.type, e.x, e.y, e.id]), [['taut', r.x, r.y, 't'], ['pull', r.x, r.y, 't']], name);
    assert.deepEqual([G.s.st, thing.st, thing.y1, pulling(G)], ['back', 'fall', 6.2, null], name);
    assert.ok(!('tie' in G.s), name);
  }
});

test('walking away from the ring until the chain holds him, and on, does it too; standing still never does', () => {
  for (const way of [1, 2, 3]) for (const [x, o, walk] of [[-3, {}, 'l'], [3, {}, 'r'], [0, {}, 'l'], [0, {}, 'r'], [-6.9, {}, 'l'], [-.5, { area: low() }, 'l']]) {
    const G = bitten(way, x, o), name = `way ${way}, x ${x}`;
    assert.ok(!types(run(G, 600, held(G))).some(t => t === 'taut' || t === 'pull'), `${name}: standing`);
    const { at: n, taut } = until(G, { ...held(G), [walk]: true }, 240, () => assert.ok(G.p.ground && G.p.y === 0, `${name}: not off the floor`));
    assert.ok(n > 0 && n - taut === 12, `${name}: ${taut}, ${n}`);
    // At the full length of the chain he got no further than it lets him.
    assert.ok(Math.hypot(G.p.x, 1.3 - G.L.RINGS[0].y) <= G.grip.max + .02, `${name}: at ${G.p.x}`);
  }
  // At the full length he walks as far as the slack lets him and no further.
  const G = bitten(1, -3), len = G.s.len; until(G, { throw: true, l: true }); assert.ok(Math.abs(Math.hypot(G.p.x, 3.7) - len) < .02, `${G.p.x}, ${len}`);
});

// What bars the way is what one pulls down: he stands at it and keeps the arrow pressed.
test('masonry between him and the ring: with the arrow held towards the ring the pull comes all the same', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room([THING], [box(-2, -1.4, 0, 2)]), -4, { way }), keep = biting(G);
    run(G, 60, { ...keep, r: true }); const x = G.p.x; assert.ok(x > -2.6 && x < -2, `way ${way}: he stands at the wall, ${x}`);
    const seen = [...run(G, 1, { r: true, throw: way !== 1 }), ...run(G, 36, { r: true })];
    assert.deepEqual(types(seen).filter(t => t === 'taut' || t === 'pull'), ['taut', 'pull'], `way ${way}`);
  }
});

test('walking back in slackens it and the hold starts anew; so it delays a reeling one', () => {
  for (const way of [1, 2, 3]) {
    const G = bitten(way, -3), keep = held(G);
    for (let i = 0; i < 120 && pulling(G).phase !== 'taut'; i++) tick(G, { ...keep, l: true });
    run(G, 6, { ...keep, l: true }); assert.deepEqual([pulling(G).phase, G.pulls[0].st], ['taut', 'up']); assert.ok(pulling(G).k > .4 && pulling(G).k < .6, `${pulling(G).k}`);
    run(G, 1, { ...keep, r: true }); assert.deepEqual([pulling(G).phase, pulling(G).k], ['slack', 0], `way ${way}: the first step back`);
    assert.ok(!types(run(G, 20, { ...keep, r: true })).includes('pull'));
    assert.ok(!types(run(G, 60, keep)).some(t => t === 'taut' || t === 'pull'), `way ${way}: standing again does nothing`);
    const { at: n, taut } = until(G, { ...keep, l: true }); assert.ok(n - taut === 12, `way ${way}: ${taut}, ${n}`);
    // The button: walking in while it reels, then standing.
    const H = bitten(way, -5); ask(H);
    assert.ok(!types(run(H, 45, { r: true })).includes('pull') && H.pulls[0].st === 'up', `way ${way}: walking in`);
    const after = until(H, {}); assert.ok(after.at >= 11 && after.at < 45, `way ${way}: ${after.at}`);
  }
});

test('pressed again and again meanwhile nothing changes; Down pays out only before he has asked', () => {
  for (const way of [1, 2, 3]) {
    const once = until(bitten(way, -5), i => (i ? {} : { throw: way !== 1 })).at;
    for (const inp of [i => ({ throw: way === 1 ? i % 4 === 2 : i % 2 === 0 }), i => ({ throw: way !== 1 && !i, d: i > 0 }), i => ({ throw: way !== 1 && !i, u: i > 0 })]) {
      const G = bitten(way, -5), r = until(G, inp); assert.equal(r.at, once, `way ${way}`); assert.equal(r.seen.filter(e => e.type === 'pull' || e.type === 'throw').length, 1, `way ${way}`);
    }
    const G = bitten(way, -3); run(G, 30, { ...held(G), d: true }); assert.equal(G.s.len, G.grip.max, `way ${way}: paid out`);
    const n = until(G, {}).at; assert.ok(n * DT <= .6, `way ${way}: ${n}: the press gives up what is beyond .9`);
  }
});

test('in the air nothing is reeled in or torn: a press there is remembered and begins on landing', () => {
  for (const way of [1, 2, 3]) {
    const G = bitten(way, -3, { y: 3 }); run(G, 1, held(G)); ask(G);
    let air = 0; while (!G.p.ground) { assert.deepEqual([G.s.len, pulling(G).phase, G.pulls[0].st, G.s.st], [G.grip.max, 'slack', 'up', 'bite'], `way ${way}`); tick(G); air++; }
    assert.ok(air > 5);
    const { at: n } = until(G, {}); assert.ok(n >= 0 && (n + 1) * DT >= .2 && n * DT <= .6, `way ${way}: ${n} after landing`);
    // The press in the very tick he lands.
    const H = bitten(way, -3, { y: 3 }); for (let i = 0; i <= air; i++) tick(H, held(H)); assert.ok(!H.p.ground); ask(H); assert.ok(H.p.ground, 'the landing tick');
    const m = until(H, {}).at; assert.ok(m * DT >= .2 - 1e-9 && m * DT <= .6, `way ${way}: ${m}`);
    // Never landing: the head slips off at the end of the chain, nothing is pulled.
    const F = bitten(way, -3, { area: brink() , y: 3 }); Object.assign(F.p, { x: -2 }); ask(F);
    assert.ok(!types(run(F, 200)).includes('pull') && F.s.st !== 'bite' && F.pulls[0].st === 'up', `way ${way}: fallen`);
  }
});

test('a blow, a death, a gate, a change of way and rewind end it without a pull, reeling or walked tight', () => {
  const candle = G => G.en.push({ k: 'candle', x: G.p.x, y: G.p.y, hx: G.p.x, hy: G.p.y, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: true, w: .42, h: 1.2 });
  // Halfway: the reel begun, or a few ticks into the hold.
  const half = { reel: way => { const G = bitten(way, -5); ask(G); run(G, 6); assert.equal(pulling(G).phase, 'reel'); return [G, {}]; },
    walk: way => { const G = bitten(way, -3), keep = { ...held(G), l: true }; for (let i = 0; i < 120 && pulling(G).phase !== 'taut'; i++) tick(G, keep); run(G, 5, keep); assert.equal(pulling(G).phase, 'taut'); return [G, keep]; },
    hold: way => { const G = bitten(way, -5); ask(G); for (let i = 0; i < 40 && pulling(G).phase !== 'taut'; i++) tick(G); run(G, 8); assert.equal(pulling(G).phase, 'taut'); return [G, {}]; } };
  for (const way of [1, 2, 3]) for (const [name, make] of Object.entries(half)) {
    const clean = (G, seen, what) => { assert.ok(!types(seen).includes('pull') && G.pulls[0].st === 'up', `way ${way}, ${name}, ${what}`); };
    for (const armour of [0, 1]) {
      const [G, keep] = make(way); G.p.armour = armour; candle(G); const seen = run(G, 60, keep); clean(G, seen, `blow ${armour}`); assert.ok(G.s.st !== 'bite' && !('tie' in G.s), `way ${way}, ${name}: blow`);
    }
    let [G, keep] = make(way); G.p.y = -50; let seen = run(G, 1, keep); assert.ok(G.p.dead && !('tie' in G.s)); seen.push(...run(G, 300)); clean(G, seen, 'death');
    [G, keep] = make(way); G.solids.push(box(-.5, .5, 4.5, 9));
    seen = run(G, 1, keep); clean(G, seen, 'gate'); assert.ok(G.s.st !== 'bite', `way ${way}, ${name}: gate`);
    for (const to of [1, 2, 3]) if (to !== way) {
      [G, keep] = make(way); G.grip = grip(to); const inp = { ...keep, throw: to === 1 && !!keep.throw }; seen = run(G, 1, inp);
      clean(G, seen, `way ${to}`);
      // Nothing of the old tightening is left: without a new gesture nothing happens.
      seen = run(G, 90, { throw: to === 1 && !!keep.throw }); if (to !== 1 || keep.throw) { clean(G, seen, `way ${to}, later`); assert.deepEqual([G.s.st, pulling(G).phase], ['bite', 'slack'], `${way} to ${to}`); }
    }
    // Way 1 with the button up: the head comes home, as the trainer has it.
    if (way > 1) { [G, keep] = make(way); G.grip = grip(1); seen = run(G, 90); clean(G, seen, 'to way 1'); assert.equal(G.s.st, 'home'); }
    [G, keep] = make(way); rewind(G, ['t']); seen = run(G, 1, keep); clean(G, seen, 'rewind');
    seen = run(G, 90, { throw: way === 1 && !!keep.throw }); if (way > 1 || keep.throw) clean(G, seen, 'rewind, later'); else assert.equal(G.s.st, 'home');
    // Another thing put back up is none of its business.
    [G, keep] = make(way); rewind(G, ['nothing']); assert.ok(until(G, keep).at >= 0, `way ${way}, ${name}`);
  }
});

test('Space from the floor while it tightens is off: the head comes home and nothing is pulled; before, it changes nothing', () => {
  for (const way of [1, 2, 3]) for (const when of [1, 6, 14, 18, 26]) {
    const G = bitten(way, -5); ask(G); run(G, when - 1);
    const seen = run(G, 1, { jump: true }); seen.push(...run(G, 90));
    assert.ok(seen.some(e => e.type === 'jump') && !types(seen).includes('pull') && !types(seen).includes('leap'), `way ${way}, after ${when}`);
    assert.deepEqual([G.s.st, G.pulls[0].st, pulling(G)], ['home', 'up', null], `way ${way}, after ${when}`);
  }
  for (const way of [1, 2, 3]) {
    const G = bitten(way, -3), keep = { ...held(G), l: true }; for (let i = 0; i < 120 && pulling(G).phase !== 'taut'; i++) tick(G, keep);
    const seen = run(G, 1, { ...keep, jump: true }); seen.push(...run(G, 90, held(G)));
    assert.ok(G.s.st === 'home' && !types(seen).includes('pull'), `way ${way}: walked tight`);
    // A jump while it hangs slack: the head stays, and on landing it is slack again.
    const H = bitten(way, -3), before = run(H, 45, i => ({ ...held(H), jump: i < 20 }));
    assert.ok(before.some(e => e.type === 'jump') && H.s.st === 'bite' && H.p.ground && Math.abs(H.s.len - dist(H) - TIE.slack) < .02, `way ${way}`);
  }
});

test('while the head flies to the ring a second press calls it back and pulls nothing', () => {
  for (const way of [2, 3]) {
    const G = at(room(), -5, { way }); run(G, 1, { u: true, throw: true }); run(G, 5); assert.equal(G.s.st, 'fly');
    const seen = run(G, 90, i => ({ throw: !i })); assert.ok(!types(seen).includes('pull') && G.s.st === 'home' && G.pulls[0].st === 'up', `way ${way}`);
  }
});

test('walking off a ledge while it is taut or reeling: nothing drags him, and in the air nothing tears', () => {
  // The floor ends just behind him, away from the ring, or between him and it.
  const away = room([THING], [], { SOLIDS: [box(-5.6, 40, -2, 0), box(-40, 40, -40, -20)], deathY: -60 });
  for (const way of [1, 2, 3]) {
    const G = bitten(way, -5, { area: away }), r = until(G, { ...held(G), l: true });
    assert.ok(r.at < 0 && G.s.st !== 'bite' && G.p.y < -3 && G.pulls[0].st === 'up', `way ${way}: over the edge behind him`);
    const H = bitten(way, -5, { area: brink() }); ask(H); run(H, 3);
    const seen = run(H, 150, { r: true }); assert.ok(!types(seen).includes('pull') && H.s.st !== 'bite' && H.pulls[0].st === 'up', `way ${way}: into the pit while reeling`);
  }
});

test('the ring is ordinary once its thing is down; a thing that comes down on him gives way, one under him carries him', () => {
  for (const way of [1, 2, 3]) {
    const down = bitten(way, -5); off(down); run(down, 90); const G = bitten(way, -5, { area: room() }); G.pulls[0].st = 'down'; delete G.s.tie; run(G, 30, held(G));
    assert.equal(pulling(G), null, `way ${way}`);
    // A solid one onto him, torn by walking away past where it lands.
    const H = bitten(way, 4, { area: room([{ ...THING, kind: 'stone', y0: 0, y1: .8 }]) }), r = until(H, { ...held(H), r: true });
    assert.ok(r.at > 0, `way ${way}`); run(H, 120); assert.deepEqual([H.pulls[0].st, H.deaths, H.p.dead], ['down', 0, 0]);
    // Standing on what hangs at it.
    const S = bitten(way, 4, { y: 6.2 }); run(S, 5, held(S)); ask(S); assert.ok(until(S, {}).at >= 0, `way ${way}`); run(S, 90); assert.deepEqual([S.p.y, S.p.on === S.pulls[0], S.deaths], [2.2, true, 0]);
  }
});

test('a loaded ring on a wheel: nothing lifts him, and the pull still comes', () => {
  const wheel = room([{ ...THING, ring: 'w-3' }], [], { RINGS: [], WHEELS: [{ id: 'w', x: 0, y: 7, r: 2, n: 4 }] });
  for (const way of [1, 2, 3]) for (const [wait, walk] of [[0, null], [95, null], [95, 'l'], [95, 'r'], [150, 'l']]) {
    const G = bitten(way, -1, { area: wheel }); let got = false;
    const each = () => { assert.ok(G.p.y === 0 && G.p.ground && [G.p.x, G.s.x, G.s.len ?? 0].every(Number.isFinite), `way ${way}: ${G.p.x},${G.p.y}`); got ||= G.ev.some(e => e.type === 'pull'); };
    run(G, wait, held(G), each);
    if (walk) run(G, 120, { ...held(G), [walk]: true }, each); else { ask(G); each(); run(G, 120, {}, each); }
    assert.ok(got, `way ${way}, after ${wait}, ${walk}`);
  }
});

test('200 runs of senseless input per way at a loaded ring: no NaN, never in masonry, taut before every pull, the head always comes home', () => {
  const area = room([THING, { ...THING, id: 'u', ring: 'b', x0: -15, x1: -13, kind: 'stone', y0: 0, y1: .8 }], [box(7, 8, 0, 2), box(-9, -7, 3, 3.5, 'ledge')], { RINGS: [{ id: 'a', x: 0, y: 5 }, { id: 'b', x: -7, y: 2.4 }] });
  for (const way of [1, 2, 3]) {
    const seen = {};
    for (let seed = 1; seed <= 200; seed++) {
      let r = seed * 7919 + way; const rand = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
      const G = bitten(way, -6 + rand() * 9, { area }), inside = () => G.solids.find(s => !s.off && !['ledge', 'skull'].includes(s.kind) && G.p.x + G.p.w > s.x0 + .02 && G.p.x - G.p.w < s.x1 - .02 && G.p.y + G.p.h > s.y0 + .02 && G.p.y < s.y1 - .02);
      let inp = {}, left = 0, away = 0, tauts = new Set(), was = null;
      const check = where => {
        const { p, s } = G;
        assert.ok([p.x, p.y, p.vx, p.vy, s.x, s.y, s.vx, s.vy, s.len ?? 0].every(Number.isFinite), `${where}: not a number`);
        for (const e of G.ev) {
          seen[e.type] = (seen[e.type] || 0) + 1;
          if (e.type === 'taut') tauts.add(e.id);
          if (e.type === 'pull') assert.ok(tauts.has(e.id) && was?.phase === 'taut' && was.slack <= .02, `${where}: pulled with ${was?.phase} ${was?.slack}`);
        }
        was = pulling(G) && { ...pulling(G) };
        if (p.dead) return;
        const hit = inside(); assert.ok(!hit, `${where}: hero at ${p.x.toFixed(3)},${p.y.toFixed(3)} in ${hit?.x0}..${hit?.x1}`);
        assert.ok(s.st === 'bite' || !('tie' in s), `${where}: a tie with the head ${s.st}`);
        away = s.st === 'fly' || s.st === 'back' ? away + 1 : 0; assert.ok(away * DT < 5, `${where}: head ${s.st} for ${away} ticks`);
      };
      for (let i = 0; i < 900; i++) {
        if (left-- <= 0) { left = Math.floor(rand() * 40); const k = rand(); inp = { l: rand() < .35, r: rand() < .35, u: k < .3, d: k > .85, jump: rand() < .08, throw: rand() < (way === 1 ? .8 : .5) }; if (rand() < .2) { rewind(G); } }
        tick(G, inp); check(`way ${way}, seed ${seed}, tick ${i}`);
      }
      // Everything let go, then one press for a head that still bites.
      run(G, 200); if (G.s.st === 'bite') run(G, 1, { throw: true }); for (let i = 0; i < 400; i++) { tick(G); check(`way ${way}, seed ${seed}, at rest ${i}`); }
      assert.equal(G.s.st, 'home', `way ${way}, seed ${seed}`);
    }
    for (const k of ['bite', 'taut', 'pull', 'jump']) assert.ok(seen[k] > 50, `way ${way}, ${k}: ${seen[k]}`);
  }
});
