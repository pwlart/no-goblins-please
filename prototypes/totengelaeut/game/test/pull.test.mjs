// Pull (sim/pull.js): a thing hangs at a ring. With the chain or without it the head bites there; the throw button asks for the
// pull, and from the floor he stands frozen a moment before the thing comes loose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, standing, target, path, DT } from '../src/sim/sim.js';
import { grip } from '../src/sim/grip.js';
import { rewind, tear, pulling, LOOSE, FORCE } from '../src/sim/pull.js';
import { setGod } from '../src/sim/spot.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
// The thing ends at 3..5, top 2.2, and begins 4 higher: beside the ring, to the right.
const THING = { id: 't', ring: 'a', x0: 3, x1: 5, y0: 1.7, y1: 2.2, from: 4 };
const room = (pulls = [THING], more = [], o) => ({ id: 'room', SOLIDS: [box(-40, 40, -2, 0), ...more], RINGS: [{ id: 'a', x: 0, y: 5 }], PULLS: pulls, CHECK: [{ x: -10, y: 0 }], ...o });
function at(area, x, { y = 0, way = 1, chain = true } = {}) {
  const G = create({ area, keep: { ...newKeep(), chain }, grip: grip(way) });
  G.keep.chain = chain; G.en = []; Object.assign(G.p, { x, y, base: y, build: 0, inv: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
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
// Every way, with the chain and without it.
const BOTH = [1, 2, 3].flatMap(way => [true, false].map(chain => ({ way, chain, name: `way ${way}, ${chain ? 'with' : 'without'} the chain` })));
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
  for (const { way, chain } of BOTH) {
    const G = at(room(), -5, { way, chain }), [o] = G.pulls, keep = biting(G);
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

test('at a loaded ring he cannot climb, neither Up nor Down does anything; afterwards it is an ordinary ring', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -5, { way }), keep = biting(G), len = G.s.len;
    run(G, 120, { ...keep, u: true }); assert.ok(G.p.ground && !G.p.hang && G.s.len === len && G.s.st === 'bite', `way ${way}: ${G.s.len} of ${len}`);
    run(G, 30, { ...keep, d: true }); assert.equal(G.s.len, len);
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
  for (const chain of [true, false]) {
    const G = at(area, -5, { way: 2, chain }); biting(G); const seen = off(G);
    assert.deepEqual(seen.filter(e => e.type === 'force').map(e => e.id), ['t', 'u']);
    assert.deepEqual(seen.filter(e => e.type === 'pull').map(e => e.id), ['t', 'u']);
    assert.deepEqual(G.pulls.map(o => o.st), ['fall', 'fall', 'up']);
  }
});

// A loaded ring does not carry him (ruling 6): no hanging, so no swing, no climb and no leap from it.
const pulled = seen => seen.some(e => e.type === 'pull');
// The ring over a ledge he can run off, with a pit beside it that is deeper than the head lets him go.
const brink = (o = {}) => room([THING], [], { SOLIDS: [box(-40, -3, -2, 0), box(-3, 40, -40, -20)], deathY: -60, ...o });
const dist = G => Math.hypot(G.p.x - G.s.x, G.p.y + 1.3 - G.s.y);
const held = G => ({ throw: G.grip.way === 1 });
const candle = G => G.en.push({ k: 'candle', x: G.p.x, y: G.p.y, hx: G.p.x, hy: G.p.y, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: true, w: .42, h: 1.2 });
// The head already at ring a, he where it says.
function bitten(way, x, { area = room(), y = 0, chain = true } = {}) {
  const G = at(area, x, { way, y, chain }), r = G.rings?.find(o => o.id === G.L.PULLS[0].ring) ?? G.L.RINGS[0];
  Object.assign(G.s, { st: 'fly', x: r.x - .1, y: r.y, vx: 3, vy: 0, held: chain, idle: 0 });
  tick(G, { throw: way === 1 }); assert.equal(G.s.st, 'bite'); return G;
}
// Ticks on until the pull: { at: in which tick, force: in which the wind-up began last (-1: it had begun before), seen };
// at -1: it did not come.
function until(G, inp = {}, most = 240, each) {
  const seen = []; let force = pulling(G)?.phase === 'wind' ? -1 : null;
  for (let i = 0; i < most; i++) {
    const before = pulling(G);
    seen.push(...run(G, 1, typeof inp === 'function' ? inp(i) : inp));
    if (G.ev.some(e => e.type === 'force')) force = i;
    each?.(i);
    if (G.ev.some(e => e.type === 'pull')) { assert.ok(before?.phase === 'wind' && before.k > .97 && force !== null, 'force before pull'); return { at: i, force, seen }; }
  }
  return { at: -1, force, seen };
}
// Bitten and asked, n ticks into the wind-up (n 0: bitten only, not asked).
function winding(way, x, n, o) {
  const G = bitten(way, x, o);
  if (n) { ask(G); run(G, n - 1); assert.equal(pulling(G).phase, 'wind'); } else { run(G, 5, held(G)); assert.equal(pulling(G).phase, 'held'); }
  return G;
}

test('the numbers of the pull', () => { assert.deepEqual(FORCE, { wind: .9, far: 14 }); });

test('J at a loaded ring: force, then pull after .9 s, then settle; nothing hangs him meanwhile', () => {
  for (const { way, chain, name } of BOTH) for (const x of [-5, -2, 0, 3, -6.9]) {
    const G = bitten(way, x, { chain }), [thing] = G.pulls, r = G.s.ring, what = `${name}, x ${x}`;
    run(G, 30, held(G));
    assert.deepEqual([G.s.force.asked, G.s.force.t, pulling(G).phase, pulling(G).k, pulling(G).ring.id], [false, null, 'held', 0, 'a'], what);
    let k = 0;
    const got = until(G, i => (i ? {} : { throw: way !== 1 }), 90, () => {
      assert.ok(!G.p.hang && G.p.ground && G.p.x === x && G.p.y === 0, `${what}: ${G.p.x},${G.p.y}`);
      const now = pulling(G); if (!now) return;
      assert.ok(now.phase === 'wind' && now.k >= k && now.k <= 1 && G.p.freeze > 0, `${what}: ${now.phase} ${now.k}`); k = now.k;
      assert.deepEqual([G.s.st, thing.st, G.s.force.asked], ['bite', 'up', true], what);
    });
    assert.ok(got.force === 0 && got.at - got.force <= 55 && (got.at - got.force) * DT >= FORCE.wind - 1e-9, `${what}: ${got.force}, ${got.at}`);
    assert.deepEqual(got.seen.filter(e => ['force', 'pull', 'throw', 'jump'].includes(e.type)).map(e => [e.type, e.x, e.y, e.id]), [['force', r.x, r.y, 't'], ['pull', r.x, r.y, 't']], what);
    assert.deepEqual([G.s.st, thing.st, thing.y1, pulling(G), 'force' in G.s], ['back', 'fall', 6.2, null, false], what);
    const after = run(G, 120, {}, () => assert.ok(!G.p.hang));
    assert.deepEqual([types(after).filter(t => t === 'settle').length, G.s.st, thing.st, G.p.freeze], [1, 'home', 'down', 0], what);
  }
});

test('nothing pressed: he walks freely, jumps, and the head holds on; a ring higher up or further out than the chain is no matter', () => {
  for (const { way, chain, name } of BOTH) {
    const G = bitten(way, -5, { chain }), x = G.p.x;
    run(G, 60, { ...held(G), l: true }); assert.ok(x - G.p.x > 5 && dist(G) > G.grip.max && G.s.st === 'bite', `${name}: ${G.p.x}`);
    run(G, 90, { ...held(G), r: true });
    const seen = run(G, 60, i => ({ ...held(G), jump: i < 30 }));
    assert.ok(seen.some(e => e.type === 'jump') && !pulled(seen) && !seen.some(e => e.type === 'force'), name);
    assert.deepEqual([G.s.st, G.p.ground, !!G.p.hang, pulling(G).phase], ['bite', true, false, 'held'], name);
  }
});

test('in the air the press waits for the floor', () => {
  for (const { way, chain, name } of BOTH) {
    const G = bitten(way, -3, { y: 3, chain }); run(G, 1, held(G)); ask(G);
    let air = 0;
    while (!G.p.ground) { assert.deepEqual([G.p.freeze, pulling(G).phase, G.pulls[0].st, G.s.st, G.s.force.asked], [0, 'held', 'up', 'bite', true], name); tick(G); air++; }
    assert.ok(air > 5);
    const got = until(G); assert.ok(got.at >= 0 && got.force <= 0 && got.at <= 55, `${name}: ${got.force}, ${got.at} after landing`);
    // The press in the very tick he lands.
    const H = bitten(way, -3, { y: 3, chain }); for (let i = 0; i <= air; i++) tick(H, held(H)); assert.ok(!H.p.ground);
    const seen = ask(H); assert.ok(H.p.ground && types(seen).includes('force'), `${name}: the landing tick`);
    assert.ok(until(H).at <= 55, name);
    // Never landing: the head comes home at its far end, nothing is pulled.
    const F = bitten(way, -3, { area: brink(), y: 3, chain }); F.p.x = -2; ask(F);
    const fall = run(F, 200, {}, () => assert.equal(F.p.freeze, 0));
    assert.ok(!pulled(fall) && !types(fall).includes('force') && F.s.st !== 'bite' && F.pulls[0].st === 'up', `${name}: fallen`);
  }
});

test('the floor goes away during the wind-up: the freeze ends at once, and on the next floor the pull begins anew', () => {
  for (const { way, chain, name } of BOTH) for (const n of [1, 30, 54]) {
    const G = winding(way, -5, n, { area: room([THING], [box(-7, -3, .7, 1, 'ledge')]), y: 1, chain }), ledge = G.solids.find(o => o.y1 === 1);
    ledge.off = true;
    const first = run(G, 1);
    assert.deepEqual([G.p.ground, G.p.freeze, pulling(G).phase, pulling(G).k, G.s.force.asked, pulled(first)], [false, 0, 'held', 0, true, false], `${name}, after ${n}`);
    const got = until(G, {}, 120, () => { if (!G.p.ground) assert.equal(G.p.freeze, 0, `${name}: frozen in the air`); });
    assert.equal(got.seen.filter(e => e.type === 'force').length, 1, `${name}: a new force`);
    assert.ok((got.at - got.force) * DT >= FORCE.wind - 1e-9, `${name}: the whole wind-up again, ${got.force} to ${got.at}`);
  }
});

test('out of play the wind-up is over; back in play it begins anew', () => {
  for (const { way, chain, name } of BOTH) {
    const G = winding(way, -5, 30, { chain });
    G.phase = 'toll';
    const seen = run(G, 90); assert.ok(!pulled(seen) && pulling(G).phase === 'held' && G.p.freeze === 0, name);
    G.phase = 'play';
    const got = until(G, {}, 120); assert.ok(got.force === 0 && got.at >= 53 && got.at <= 55, `${name}: ${got.force}, ${got.at}`);
  }
});

test('Space and J during the wind-up are nothing: no jump, also later, no throw, no recall', () => {
  for (const { way, chain, name } of BOTH) for (const when of [2, 20, 52, 53, 54]) {
    // Asked in tick 0, pulled in tick 54.
    const G = bitten(way, -5, { chain }), seen = ask(G);
    for (let i = 1; i <= 90; i++) seen.push(...run(G, 1, i < when ? {} : { jump: true, throw: way !== 1 && i < 54 && i % 2 === 0 }, () => {}));
    assert.ok(pulled(seen) && !seen.some(e => ['jump', 'leap', 'throw'].includes(e.type)), `${name}, from ${when}: ${types(seen)}`);
    assert.equal(seen.filter(e => e.type === 'recall').length, 1, `${name}: home once, with the pull`);
    assert.deepEqual([G.p.y, G.p.ground, G.s.st], [0, true, 'home'], `${name}, from ${when}`);
  }
});

test('a blow, a death, a gate, a change of way and rewind end it without a pull', () => {
  // 53 is the last tick before the pull: a blow comes after the hero's turn in a tick, so one in the next is too late.
  for (const { way, chain, name } of BOTH) for (const n of [0, 1, 30, 53]) {
    const make = () => winding(way, -5, n, { chain });
    const end = (G, what, most = 120) => {
      const seen = run(G, most);
      assert.ok(!pulled(seen) && G.pulls[0].st === 'up', `${name}, ${n}, ${what}: pulled`);
      assert.deepEqual(['force' in G.s, pulling(G), G.s.st], [false, null, 'home'], `${name}, ${n}, ${what}`);
    };
    // With armour the blow's own freeze runs out as it would anyway; without it he dies.
    let G = make(); candle(G); tick(G); G.en = [];
    assert.ok(G.p.freeze === .22 && !('force' in G.s) && G.s.st === 'back', `${name}, ${n}: blow, ${G.p.freeze}`);
    for (let i = 1, f = .22; i <= 20; i++) { tick(G); f = Math.max(0, f - DT); assert.equal(G.p.freeze, f, `${name}, ${n}: tick ${i} after the blow`); }
    end(G, 'blow');
    G = make(); G.p.armour = 0; candle(G); tick(G); assert.ok(G.p.dead && !('force' in G.s), `${name}, ${n}: killed`); end(G, 'killed', 300);
    G = make(); G.p.y = -50; tick(G); assert.ok(G.p.dead && !('force' in G.s), `${name}, ${n}: fall`); end(G, 'fall', 300);
    // A gate coming into the biting head.
    G = make(); G.solids.push(box(-.5, .5, 4.5, 9)); const shut = run(G, 1); assert.ok(!pulled(shut) && G.s.st === 'back', `${name}, ${n}: gate, ${G.s.st}`); end(G, 'gate');
    for (const to of [1, 2, 3]) if (to !== way) {
      G = make(); G.grip = grip(to); const seen = run(G, 1);
      assert.ok(!pulled(seen) && G.s.st === 'back' && !('force' in G.s), `${name}, ${n}: to way ${to}, ${G.s.st}`); end(G, `way ${to}`);
    }
    G = make(); rewind(G, ['t']); assert.equal(pulling(G), null); const seen = run(G, 1);
    assert.ok(!pulled(seen) && G.s.st === 'back', `${name}, ${n}: rewind, ${G.s.st}`); end(G, 'rewind');
    // Another thing put back up is none of its business.
    G = make(); rewind(G, ['nothing']); assert.ok(until(G, n ? {} : i => (i ? {} : { throw: way !== 1 })).at >= 0, `${name}, ${n}`);
  }
});

test('put back up under a head that bites it as an ordinary ring: the head comes home, nothing is pulled', () => {
  for (const way of [1, 2, 3]) {
    const G = at(room(), -5, { way }); biting(G); off(G); run(G, 90);
    const again = biting(G); tick(G, again); run(G, 90, { ...again, u: true }); assert.ok(G.p.hang || G.p.onSkull, `way ${way}`);
    rewind(G); const seen = run(G, 120, again);
    assert.ok(!pulled(seen) && !types(seen).includes('force') && G.pulls[0].st === 'up' && G.s.st !== 'bite' && !('force' in G.s), `way ${way}: ${G.s.st}`);
  }
});

test('the test mode switched on in the wind-up changes nothing; switched off for one without the chain, what is up again is not pulled', () => {
  for (const { way, chain, name } of BOTH) {
    const G = winding(way, -5, 20, { chain }); setGod(G, true);
    assert.ok(until(G, {}, 60).at >= 0, `${name}: on`);
    const H = at(room(), -5, { way, chain }); setGod(H, true);
    Object.assign(H.s, { st: 'fly', x: -.1, y: 5, vx: 3, vy: 0, held: chain, idle: 0 }); tick(H, held(H)); ask(H); run(H, 20); assert.equal(pulling(H)?.phase, 'wind', name);
    setGod(H, false); const seen = run(H, 120);
    // With the chain nothing is hung up again, and the pull goes on.
    assert.deepEqual([pulled(seen), H.s.st, 'force' in H.s], [chain, 'home', false], `${name}: off`);
  }
});

test('beyond 14 units the head comes home and nothing is pulled', () => {
  for (const { way, chain, name } of BOTH) {
    const G = bitten(way, -5, { chain });
    let last = 0, seen = [];
    for (let i = 0; i < 200 && G.s.st === 'bite'; i++) { last = dist(G); seen.push(...run(G, 1, { ...held(G), l: true })); }
    assert.ok(G.s.st === 'back' && last <= FORCE.far && Math.hypot(G.p.x, 3.7) > FORCE.far - .2 && last > FORCE.far - .2, `${name}: ${G.s.st} at ${last}`);
    seen.push(...run(G, 90));
    assert.ok(!pulled(seen) && G.s.st === 'home' && G.pulls[0].st === 'up' && !('force' in G.s), name);
    // Run off an edge: the same, on the way down.
    const H = bitten(way, -5, { area: brink(), chain });
    const fall = run(H, 150, { ...held(H), r: true }, () => assert.ok(!H.p.hang));
    assert.ok(fall.some(e => e.type === 'recall') && !pulled(fall) && H.s.st !== 'bite' && H.p.y < -3 && H.pulls[0].st === 'up', `${name}: ${H.s.st} at ${H.p.y}`);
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

test('without the chain a bare ring is never bitten, a torn one no more either', () => {
  const keys = i => ({ u: i < 2, throw: i < 2 });
  for (const way of [1, 2, 3]) for (const hold of [false, true]) {
    // Every throw that would bite with the chain: nothing, and no trace of the chain's on the head.
    for (const x of [-5, -3, -1]) {
      const G = at(room([]), x, { way, chain: false }), seen = run(G, 90, i => ({ u: hold || i < 2, throw: hold || i < 2 }), () => assert.notEqual(G.s.st, 'bite'));
      assert.ok(types(seen).includes('throw') && !types(seen).includes('bite') && !('held' in G.s) && !('wide' in G.s), `way ${way}, x ${x}`);
      assert.deepEqual([target(G, { u: true }), path(G, { u: true }).ring], [null, null]);
    }
    const G = at(room(), -5, { way, chain: false });
    assert.equal(path(G, { u: true }).ring?.id, 'a', `way ${way}: the way ahead`);
    assert.equal(target(G, { u: true })?.id, way === 3 ? 'a' : undefined, `way ${way}: the aim`);
    biting(G); off(G); run(G, 90); assert.deepEqual([G.pulls[0].st, G.s.st], ['down', 'home']);
    const seen = run(G, 90, hold ? i => ({ u: true, throw: true }) : keys, () => assert.notEqual(G.s.st, 'bite'));
    assert.ok(types(seen).includes('throw') && !types(seen).includes('bite'), `way ${way}`);
    assert.equal(path(G, { u: true }).ring, null);
  }
});

// A ring low enough for the ordinary flat throw from x -4 to pass it, and something the head has business with on that line:
// before the ring or behind it.
const lowRing = o => room([THING], [], { RINGS: [{ id: 'a', x: 0, y: 1.35 }], ...o });
const foe = x => ({ k: 'candle', x, y: 0, hx: x, hy: 0, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: true, w: .42, h: 1.4 });

test('an enemy or an offering box goes before a loaded ring too, without the chain as with it', () => {
  for (const chain of [false, true]) for (const what of ['enemy', 'box']) for (const x of [-2.5, 1.5]) {
    const G = at(lowRing(what === 'box' ? { BOXES: [{ x, y: 0 }] } : {}), -4, { way: 3, chain }), name = `${what} at ${x}, ${chain ? 'with' : 'without'} the chain`;
    const e = foe(x); if (what === 'enemy') G.en.push(e);
    tick(G); assert.deepEqual([target(G, {}), path(G, {}).ring], [null, null], name);
    const seen = run(G, 90, i => ({ throw: !i }), i => { assert.notEqual(G.s.st, 'bite', `${name}, tick ${i}`); if (!i) assert.ok(!('wide' in G.s) && !G.s.held, name); });
    assert.ok(what === 'box' ? seen.some(o => o.type === 'offer') : !e.live, `${name}: not reached`);
    // Nothing of that throw is left on the head: the next one, with the line free, takes the ring.
    G.en = []; if (what === 'box') G.L.BOXES.length = 0;
    run(G, 240); assert.equal(G.s.st, 'home', name);
    assert.ok(run(G, 60, i => ({ throw: !i })).some(o => o.type === 'bite'), `${name}: the next throw`);
  }
});

test('without the chain: a throw smart aim gives to a loaded ring is held and drawn, an ordinary one that passes it bites too', () => {
  const G = at(lowRing(), -4, { way: 3, chain: false });
  tick(G); assert.deepEqual([target(G, {})?.id, path(G, {}).ring?.id], ['a', 'a']);
  tick(G, { throw: true }); assert.deepEqual([G.s.st, G.s.held, G.s.wide, 'bare' in G.s], ['fly', true, true, false]);
  run(G, 60); assert.equal(G.s.st, 'bite');
  for (const way of [1, 2]) {
    const H = at(lowRing(), -4, { way, chain: false }); tick(H); assert.equal(path(H, {}).ring?.id, 'a', `way ${way}`);
    assert.ok(run(H, 60, i => ({ throw: !i })).some(e => e.type === 'bite'), `way ${way}`);
    assert.ok(!('held' in H.s) || H.s.held === false, `way ${way}`);
  }
});

test('two loaded rings side by side: each pull takes its own thing, and the other ring stays loaded', () => {
  const area = room([THING, { ...THING, id: 'v', ring: 'b', x0: 8, x1: 9 }], [], { RINGS: [{ id: 'a', x: 0, y: 5 }, { id: 'b', x: 1, y: 5 }] });
  for (const { way, chain, name } of BOTH) {
    const G = at(area, -5, { way, chain }); biting(G); const first = G.s.ring.id, seen = off(G); run(G, 90);
    assert.deepEqual([seen.filter(e => e.type === 'pull').length, G.pulls.filter(o => o.st === 'down').length, G.pulls.find(o => o.st === 'down').ring], [1, 1, first], name);
    if (chain) continue; // with it the torn ring is a ring like any other
    const keep = biting(G); assert.ok(G.s.ring.id !== first && pulling(G).phase === 'held', `${name}: the other one`);
    run(G, 5, keep); assert.ok(pulled(off(G)), name);
  }
});

test('biting a loaded ring in full flight, and losing it far out, does not brake him', () => {
  for (const { way, chain, name } of BOTH) {
    const G = at(room(), -2, { way, y: 2, chain });
    Object.assign(G.p, { ground: false, coyote: 0, fling: true, vy: 12, tHeld: true });
    Object.assign(G.s, { st: 'fly', x: -.2, y: 5, vx: 3, vy: 0, held: chain, idle: 0 });
    const keys = { throw: way === 1 };
    tick(G, keys); assert.ok(G.s.st === 'bite' && G.p.fling, name);
    let vy = G.p.vy; tick(G, keys); assert.ok(Math.abs(G.p.vy - (vy - 38 * DT)) < 1e-9, `${name}: ${G.p.vy} after ${vy}`);
    Object.assign(G.p, { x: -15, vx: -3, vy: 12 }); vy = G.p.vy;
    tick(G, keys); assert.equal(G.s.st, 'back', name);
    tick(G, keys); assert.ok(G.p.vy > vy - 3 * 38 * DT, `${name}: ${G.p.vy} after ${vy}`);
  }
});

test('the ring is ordinary once its thing is down; a thing that comes down on him gives way, one under him carries him', () => {
  for (const { way, chain, name } of BOTH) {
    // A solid one onto him, where he stands to pull it.
    const H = bitten(way, 4, { area: room([{ ...THING, kind: 'stone', y0: 0, y1: .8 }]), chain }); ask(H);
    assert.ok(until(H).at > 0, name); run(H, 120); assert.deepEqual([H.pulls[0].st, H.deaths, H.p.dead], ['down', 0, 0], name);
    // Standing on what hangs at it.
    const S = bitten(way, 4, { y: 6.2, chain }); run(S, 5, held(S)); ask(S); assert.ok(until(S).at >= 0, name); run(S, 90);
    assert.deepEqual([S.p.y, S.p.on === S.pulls[0], S.deaths], [2.2, true, 0], name);
  }
});

test('a loaded ring on a wheel: nothing lifts him, and the pull still comes', () => {
  const wheel = room([{ ...THING, ring: 'w-3' }], [], { RINGS: [], WHEELS: [{ id: 'w', x: 0, y: 7, r: 2, n: 4 }] });
  for (const { way, chain } of BOTH) for (const [wait, walk] of [[0, null], [95, null], [95, 'l'], [95, 'r'], [150, 'l']]) {
    const G = bitten(way, -1, { area: wheel, chain }); let got = false;
    const each = () => { assert.ok(G.p.y === 0 && G.p.ground && [G.p.x, G.s.x, G.s.len ?? 0].every(Number.isFinite), `way ${way}: ${G.p.x},${G.p.y}`); got ||= G.ev.some(e => e.type === 'pull'); };
    run(G, wait, held(G), each);
    if (walk) run(G, 30, { ...held(G), [walk]: true }, each);
    ask(G); each(); run(G, 120, {}, each);
    assert.ok(got, `way ${way}, after ${wait}, ${walk}`);
  }
});

test('200 runs of senseless input per way at a loaded ring: no NaN, never in masonry, force before every pull, the head always comes home', () => {
  const area = room([THING, { ...THING, id: 'u', ring: 'b', x0: -15, x1: -13, kind: 'stone', y0: 0, y1: .8 }], [box(7, 8, 0, 2), box(-9, -7, 3, 3.5, 'ledge')], { RINGS: [{ id: 'a', x: 0, y: 5 }, { id: 'b', x: -7, y: 2.4 }] });
  for (const way of [1, 2, 3]) {
    const seen = {};
    for (let seed = 1; seed <= 200; seed++) {
      let r = seed * 7919 + way; const rand = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
      const chain = seed % 2 === 0, G = bitten(way, -6 + rand() * 9, { area, chain }), inside = () => G.solids.find(s => !s.off && !['ledge', 'skull'].includes(s.kind) && G.p.x + G.p.w > s.x0 + .02 && G.p.x - G.p.w < s.x1 - .02 && G.p.y + G.p.h > s.y0 + .02 && G.p.y < s.y1 - .02);
      let inp = {}, left = 0, away = 0, forces = new Set(), was = null;
      const check = where => {
        const { p, s } = G;
        assert.ok([p.x, p.y, p.vx, p.vy, p.freeze, s.x, s.y, s.vx, s.vy, s.len ?? 0].every(Number.isFinite), `${where}: not a number`);
        for (const e of G.ev) {
          seen[e.type] = (seen[e.type] || 0) + 1;
          if (e.type === 'force') forces.add(e.id);
          if (e.type === 'pull') assert.ok(forces.has(e.id) && was?.phase === 'wind' && was.k > .97, `${where}: pulled with ${was?.phase} ${was?.k}`);
        }
        was = pulling(G);
        if (p.dead) return;
        const hit = inside(); assert.ok(!hit, `${where}: hero at ${p.x.toFixed(3)},${p.y.toFixed(3)} in ${hit?.x0}..${hit?.x1}`);
        assert.ok(s.st === 'bite' || !('force' in s), `${where}: a pull with the head ${s.st}`);
        assert.ok(was?.phase !== 'wind' || p.ground && !p.hang, `${where}: wound up in the air`);
        away = s.st === 'fly' || s.st === 'back' ? away + 1 : 0; assert.ok(away * DT < 5, `${where}: head ${s.st} for ${away} ticks`);
      };
      for (let i = 0; i < 900; i++) {
        if (left-- <= 0) { left = Math.floor(rand() * 40); const k = rand(); inp = { l: rand() < .35, r: rand() < .35, u: k < .3, d: k > .85, jump: rand() < .08, throw: rand() < (way === 1 ? .8 : .5) }; if (rand() < .2) { rewind(G); } }
        tick(G, inp); check(`way ${way}, seed ${seed}, tick ${i}`);
      }
      // Everything let go, then one press for a head that still bites.
      for (let i = 0; i < 200; i++) { tick(G); check(`way ${way}, seed ${seed}, let go ${i}`); }
      if (G.s.st === 'bite') { tick(G, { throw: true }); check(`way ${way}, seed ${seed}, the press`); }
      for (let i = 0; i < 400; i++) { tick(G); check(`way ${way}, seed ${seed}, at rest ${i}`); }
      assert.equal(G.s.st, 'home', `way ${way}, seed ${seed}`);
    }
    for (const k of ['bite', 'force', 'pull', 'jump']) assert.ok(seen[k] > 50, `way ${way}, ${k}: ${seen[k]}`);
  }
});

test('while the head flies to the ring a second press calls it back and pulls nothing', () => {
  for (const way of [2, 3]) for (const chain of [true, false]) {
    const G = at(room(), -5, { way, chain }); run(G, 1, { u: true, throw: true }); run(G, 5); assert.equal(G.s.st, 'fly');
    const seen = run(G, 90, i => ({ throw: !i })); assert.ok(!pulled(seen) && G.s.st === 'home' && G.pulls[0].st === 'up', `way ${way}`);
  }
});

test('the test mode switched off takes back only what came down while it was on', () => {
  const two = () => room([THING, { ...THING, id: 'u', ring: 'b', x0: 13, x1: 15 }], [], { RINGS: [{ id: 'a', x: 0, y: 5 }, { id: 'b', x: 10, y: 5 }] });
  const states = G => G.pulls.map(o => [o.st, o.y1]);
  const G = winding(2, -5, 1, { area: two(), chain: false }); run(G, 120); assert.equal(G.pulls[0].st, 'down', 'pulled by hand');
  setGod(G, true); setGod(G, false); assert.deepEqual(states(G), [['down', 2.2], ['up', 6.2]], 'on and off');
  setGod(G, true); setGod(G, true); tear(G, G.L.RINGS[1]); run(G, 120); assert.equal(G.pulls[1].st, 'down');
  setGod(G, false); assert.deepEqual(states(G), [['down', 2.2], ['up', 6.2]], 'pulled with the mode on');
  // What the mode saw come down is forgotten with it: pulled by hand afterwards, it is his.
  tear(G, G.L.RINGS[1]); run(G, 120); setGod(G, true); setGod(G, false); assert.deepEqual(states(G), [['down', 2.2], ['down', 2.2]]);
});
