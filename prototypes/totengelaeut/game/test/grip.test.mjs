// The grip: the one object the chain's rules read (sim/grip.js). Way 1 is the game as it is; 2 and 3 are the trainer's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { create, step, path, target, DT } from '../src/sim/sim.js';
import { grip, WAYS, GAME } from '../src/sim/grip.js';
import { CHAIN, letGo, draw } from '../src/sim/chain.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { RUNS } from './golden.mjs';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
const ring = (id, x, y, o) => ({ id, x, y, ...o });
const floor = (rings, more = [], o) => ({ id: 'flat', SOLIDS: [box(-40, 40, -2, 0), ...more], RINGS: rings, CHECK: [{ x: -10, y: 0 }], ...o });
const FLAT = floor([ring('a', 0, 5)]);
const DEEPFLOOR = { id: 'deep', SOLIDS: [box(-40, 40, -20, -18)], RINGS: [ring('a', 0, 5)], CHECK: [{ x: -10, y: 0 }] };
function at(area, x, { y = 0, f = 1, way = 1, over, chain = true, air = false } = {}) {
  const G = create({ area, keep: { ...newKeep(), chain }, grip: grip(way, over) });
  G.en = []; Object.assign(G.p, { x, y, base: y, build: 0, inv: 0, f }); if (air) Object.assign(G.p, { ground: false, coyote: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
  return G;
}
const tick = (G, inp = {}) => step(G, { ...KEYS, ...inp });
function run(G, n, inp = {}, each) { const seen = []; for (let i = 0; i < n; i++) { tick(G, typeof inp === 'function' ? inp(i) : inp); seen.push(...G.ev.map(e => ({ ...e }))); each?.(i); } return seen; }
const types = seen => seen.map(e => e.type);
// One press of throw, then nothing but what `keep` holds.
const tap = (G, inp = { u: true }, n = 60, keep = inp) => run(G, n, i => i ? { ...keep, throw: false } : { ...inp, throw: true });
// Hanging at rest, len below the first ring, the button that threw let go.
function hung(area, len, o) {
  const G = at(area, 0, o), r = G.L.RINGS[0];
  Object.assign(G.p, { x: r.x, y: r.y - len - 1.3, ground: false, coyote: 0, hang: true, tHeld: false });
  Object.assign(G.s, { st: 'bite', ring: r, x: r.x, y: r.y, len, held: true, fresh: true, free: false, rise: 0, top: 0 });
  return G;
}
const inside = (G, b, deep = .02) => G.solids.find(s => !s.off && !['ledge', 'crumble', 'skull'].includes(s.kind) && b.x + b.w > s.x0 + deep && b.x - b.w < s.x1 - deep && b.y + b.h > s.y0 + deep && b.y < s.y1 - deep);

test('a grip is the chain with its way on top; a game carries it unseen and may change it', () => {
  assert.deepEqual(grip(), { ...CHAIN, way: 1, sticky: false, smart: false, atOnce: false, line: false, split: false });
  assert.deepEqual(grip(2), { ...grip(), way: 2, sticky: true, reach: 1.2, atOnce: true });
  assert.deepEqual(grip(3), { ...grip(2), way: 3, smart: true });
  assert.deepEqual(grip(2, { reach: .8, climb: 9 }), { ...grip(2), reach: .8, climb: 9 });
  assert.deepEqual(Object.keys(WAYS), ['1', '2', '3']);
  assert.deepEqual(CHAIN, { max: 8, min: 1, climb: 5, pump: 11, reach: .6, up: .25, rise: .15, leap: .6, drag: 1, slip: .15 });
  const G = create({ area: 'test' }), H = create({ area: 'test', grip: grip(3) });
  assert.equal(GAME, 3); assert.deepEqual(G.grip, grip(GAME)); assert.equal(H.grip.way, 3);
  assert.deepEqual(Object.keys(G), Object.keys(H));
  assert.ok(!Object.keys(G).includes('grip') && !Object.keys(G).includes('pulls'));
  G.grip = grip(2); assert.equal(G.grip.way, 2);
});

// The script of chain.test.mjs's "the same inputs give the same swing", as a hash of every state.
function swung(o) {
  const G = create({ area: 'test', keep: { ...newKeep(), chain: true }, ...o }), h = createHash('sha256');
  for (let i = 0; i < 900; i++) { tick(G, { r: i < 60 || i % 70 < 30, l: i > 60 && i % 70 > 40, u: i % 50 < 40, throw: i % 300 > 30, jump: i % 170 < 9 }); h.update(JSON.stringify(G)); if (G.grip.way === 1) assert.ok(!('wide' in G.s) && !('last' in G.s), `tick ${i}`); }
  return h.digest('hex');
}
test('the game\'s grip given by name runs tick for tick like no grip at all', () => {
  assert.equal(swung({ grip: grip(GAME) }), swung({}));
  swung({ grip: grip(1) }); // way 1 has neither a wide throw nor a ring it left
});

// The runs end before he owns the chain: no way of the chain may show in them.
test('way 1 and the game\'s grip give the recorded runs', () => {
  const golden = JSON.parse(readFileSync(new URL('golden.json', import.meta.url)));
  for (const way of [1, GAME]) for (const name of ['deaths', 'bot1']) {
    const { seed, play, done, max } = RUNS[name], G = create({ seed, check: 0, grip: grip(way) }), h = createHash('sha256'); let n = 0, over = false;
    while (!over && n < max) { step(G, play(G, n)); n++; h.update(`${G.p.x},${G.p.y},${G.s.x},${G.s.y};`); over = done(G, n); }
    assert.deepEqual([n, h.digest('hex').slice(0, 16)], [golden[name].ticks, golden[name].hash], `${name}, way ${way}`);
  }
});

test('ways 2 and 3: one press bites and stays, tapped or held; way 1 wants it held', () => {
  for (const way of [1, 2, 3]) for (const held of [false, true]) {
    const G = at(FLAT, -5, { way }), seen = run(G, 240, i => ({ u: i < 30, throw: held || i === 0 }));
    const bites = way > 1 || held;
    assert.equal(G.s.st === 'bite', bites, `way ${way}, held ${held}: ${G.s.st}`);
    assert.equal(types(seen).filter(t => t === 'bite').length, bites ? 1 : 0, `way ${way}, held ${held}`);
  }
});

test('ways 2 and 3: a second press calls the head home; the press that threw never does', () => {
  for (const way of [2, 3]) {
    const G = at(FLAT, -5, { way }); run(G, 60, { u: true, throw: true }); assert.equal(G.s.st, 'bite');
    run(G, 60, { throw: true }); assert.equal(G.s.st, 'bite', 'still the same press');
    run(G, 60); assert.equal(G.s.st, 'bite', 'let go of');
    const seen = run(G, 90, { throw: true }); assert.equal(G.s.st, 'home');
    assert.deepEqual(types(seen).filter(t => ['recall', 'home', 'throw'].includes(t)), ['recall', 'home'], 'and nothing more from that press');
    // Also while he hangs.
    const H = hung(DEEPFLOOR, 3, { way }); run(H, 30); assert.equal(H.s.st, 'bite');
    tick(H, { throw: true }); assert.equal(H.s.st, 'back'); assert.ok(!H.p.hang);
  }
});

test('ways 2 and 3: a press in flight recalls, also on a ring it would have bitten', () => {
  for (const way of [2, 3]) {
    const G = at(floor([]), -5, { way }); tap(G, { u: true }, 10); assert.equal(G.s.st, 'fly'); tick(G, { throw: true }); assert.equal(G.s.st, 'back');
    // In the very tick the head would reach the ring.
    const A = at(FLAT, -5, { way }); let n = 0; while (A.s.st !== 'bite') { tick(A, { u: true, throw: !n }); n++; assert.ok(n < 60); }
    const B = at(FLAT, -5, { way }); for (let i = 0; i < n - 1; i++) tick(B, { u: true, throw: !i }); tick(B, { u: true, throw: true });
    assert.equal(B.s.st, 'back', `way ${way}`);
  }
});

test('ways 2 and 3: a press while it comes home from a ring is remembered, held or not, and throws once', () => {
  for (const way of [2, 3]) for (const held of [false, true]) {
    const G = hung(DEEPFLOOR, 3, { way }); tick(G, { throw: true }); assert.equal(G.s.st, 'back'); tick(G);
    const seen = run(G, 200, i => ({ throw: i === 2 || (held && i > 2) }));
    assert.equal(types(seen).filter(t => t === 'throw').length, 1, `way ${way}, held ${held}: ${types(seen)}`);
    const list = types(seen); assert.ok(list.indexOf('throw') - list.indexOf('home') >= 0);
    // Without a press on the way home there is none.
    const H = hung(DEEPFLOOR, 3, { way }); tick(H, { throw: true }); assert.ok(!types(run(H, 200)).includes('throw'));
  }
});

test('ways 2 and 3: jump while he hangs leaps; jump off the skull brings the head home as well', () => {
  for (const way of [1, 2, 3]) {
    const H = hung(DEEPFLOOR, 3, { way }); if (way === 1) H.p.tHeld = true;
    const seen = run(H, 2, { throw: way === 1, jump: true }); assert.ok(types(seen).includes('leap') && H.s.st === 'back', `way ${way}`);
    // Onto the skull, then a jump straight up.
    const G = hung(FLAT, 1, { way }), inp = way === 1 ? { throw: true } : {};
    if (way === 1) G.p.tHeld = true;
    for (let i = 0; i < 90 && !G.p.onSkull; i++) tick(G, { ...inp, u: true }); assert.ok(G.p.onSkull, `way ${way}`);
    run(G, 10, inp);
    const up = run(G, 90, i => ({ ...inp, jump: i < 30 }));
    assert.ok(types(up).includes('jump'));
    if (way === 1) assert.ok(G.p.onSkull && G.s.st === 'bite', 'as ever: he comes down on it again');
    else { assert.ok(types(up).includes('recall'), `way ${way}`); assert.equal(G.s.st, 'home'); assert.ok(G.p.ground && G.p.y === 0); }
    // The jump is a full one from the skull.
    const J = hung(FLAT, 1, { way }); if (way === 1) J.p.tHeld = true;
    for (let i = 0; i < 90 && !J.p.onSkull; i++) tick(J, { ...inp, u: true }); run(J, 10, inp); let top = 0; run(J, 60, i => ({ ...inp, jump: i < 40 }), () => { top = Math.max(top, J.p.y); });
    assert.ok(top > 7.5, `way ${way}: ${top}`);
  }
});

// A ring .9 above the top of a throw, which passes it by with reach .6 and not with 1.2. From the floor at x 0 facing right.
const apex = (vx, vy, y = 0) => ({ x: .05 + vx * vy / 26, y: y + 1.3 + vy * vy / 52 });
const nearly = (vx, vy, y = 0, more = []) => { const a = apex(vx, vy, y); return floor([ring('a', a.x, a.y + .9)], more); };

test('the magnet draws the head to a ring it nearly hits: with Up or in the air, never flat or low from the floor', () => {
  const bites = (G, inp) => { const seen = tap(G, inp, 90, {}); return types(seen).includes('bite'); };
  for (const way of [2, 3]) {
    assert.ok(bites(at(nearly(7.5, 14.5), 0, { way, over: { smart: false } }), { u: true }), 'up');
    assert.ok(!bites(at(nearly(7.5, 14.5), 0, { way, over: { smart: false, reach: .6 } }), { u: true }), 'not with the reach of old');
    const flat = apex(13.5, 4.2), F = at(floor([ring('a', flat.x, flat.y + .9)]), 0, { way, over: { smart: false } });
    assert.ok(!bites(F, {}), 'flat from the floor');
    assert.ok(bites(at(nearly(13.5, 4.2, 6), 0, { y: 6, air: true, way, over: { smart: false } }), {}), 'flat in the air');
    const low = floor([ring('a', 2.1, 1.6)]);
    assert.ok(!bites(at(low, 0, { way, over: { smart: false } }), { d: true }), 'low from the floor');
    // Masonry between head and ring.
    const a = apex(7.5, 14.5), slab = box(a.x - 2.5, a.x + 2.5, a.y + .4, a.y + .5, 'ceil');
    const W = at(nearly(7.5, 14.5, 0, [slab]), 0, { way, over: { smart: false } });
    assert.ok(!bites(W, { u: true }), 'through a slab'); run(W, 300); assert.equal(W.s.st, 'home');
    // Nor down through a ledge; from below a ledge is no masonry.
    for (const [ring_y, head_y, ledge, drawn] of [[4, 5.3, false, true], [4, 5.3, true, false], [5.3, 4, true, true]]) {
      const G = at(floor([ring('a', 2, ring_y)], ledge ? [box(0, 4, 4.5, 4.7, 'ledge')] : []), 0, { way, over: { reach: 2 } });
      Object.assign(G.s, { st: 'fly', x: 2.2, y: head_y, vx: 3, vy: 0, wide: true });
      assert.equal(!!draw(G, G.p, G.s), drawn, `ring at ${ring_y}, ledge ${ledge}`);
    }
  }
});

test('in way 1 the moved slider draws too, only while throw is held', () => {
  const G = at(nearly(7.5, 14.5), 0, { over: { reach: 1.2 } }); run(G, 60, { u: true, throw: true }); assert.equal(G.s.st, 'bite');
  const H = at(nearly(7.5, 14.5), 0, { over: { reach: 1.2 } }); const seen = run(H, 90, i => ({ u: true, throw: i < 5 })); assert.ok(!types(seen).includes('bite'));
  const O = at(nearly(7.5, 14.5), 0); assert.ok(!types(run(O, 90, { u: true, throw: true })).includes('bite'));
});

test('a throw marked plain never bites, is never drawn or aimed; a plain press calls a biting head home', () => {
  for (const way of [1, 2, 3]) {
    for (const area of [FLAT, nearly(7.5, 14.5)]) {
      const G = at(area, area === FLAT ? -5 : 0, { way }), seen = run(G, 300, { u: true, throw: true, plain: true });
      assert.ok(!types(seen).includes('bite') && G.s.st === 'home', `way ${way}`);
      assert.equal(target(at(area, 0, { way }), { u: true, plain: true }), null);
    }
  }
  for (const way of [2, 3]) { const G = hung(DEEPFLOOR, 3, { way }); tick(G, { throw: true, plain: true }); assert.equal(G.s.st, 'back'); }
  const H = hung(DEEPFLOOR, 3); H.p.tHeld = true; run(H, 30, { throw: true, plain: true }); assert.equal(H.s.st, 'bite', 'way 1: held is held');
});

test('atOnce: Up still held from the throw climbs right after the bite', () => {
  for (const [way, over, climbs] of [[1, {}, false], [2, {}, true], [3, {}, true], [1, { atOnce: true }, true], [2, { atOnce: false }, false]]) {
    const G = at(FLAT, -5, { way, over }); run(G, 150, { u: true, throw: true });
    assert.equal(G.p.y > 1, climbs, `way ${way} ${JSON.stringify(over)}: ${G.p.y}`);
  }
});

test('the settings of the grip are the ones the chain reads', () => {
  const climb = c => { const G = hung(DEEPFLOOR, 6, { over: { climb: c } }); G.p.tHeld = true; run(G, 30, { throw: true, u: true }); return 6 - G.s.len; };
  assert.ok(Math.abs(climb(3) - 1.5) < .06 && Math.abs(climb(10) - 5) < .15, `${climb(3)}, ${climb(10)}`);
  const push = k => { const G = hung(DEEPFLOOR, 4, { over: { pump: k } }); G.p.tHeld = true; run(G, 1, { throw: true, r: true }); return G.p.vx; };
  assert.ok(Math.abs(push(20) / push(10) - 2) < .05);
  const jump = l => { const G = hung(DEEPFLOOR, 3, { over: { leap: l } }); G.p.tHeld = true; run(G, 1, { throw: true, jump: true }); return G.p.vy; };
  assert.ok(Math.abs(jump(1) - jump(.4) - .6 * 13.6) < .7, `${jump(1)}, ${jump(.4)}`);
  const long = hung(DEEPFLOOR, 4, { over: { max: 5 } }); long.p.tHeld = true; run(long, 60, { throw: true, d: true }); assert.ok(Math.abs(long.s.len - 5) < 1e-9);
});

// Three rings ahead, one behind, one too low to be of use.
const FIELD = floor([ring('near', 4, 5), ring('far', 6.5, 5.5), ring('behind', -4, 5), ring('low', 2, 1)]);
const aims = (G, inp = {}) => target(G, { ...KEYS, ...inp })?.id ?? null;

test('smart: target picks the nearest ring he faces, and the press goes there', () => {
  const G = at(FIELD, 0, { way: 3 }), before = JSON.stringify(G);
  assert.equal(aims(G), 'near'); assert.equal(aims(G, { u: true }), 'near'); assert.equal(aims(G, { l: true }), 'behind');
  assert.equal(JSON.stringify(G), before, 'it changes nothing');
  assert.equal(aims(at(FIELD, 0, { way: 3, f: -1 })), 'behind');
  assert.equal(aims(at(floor([ring('low', 2, 1)]), 0, { way: 3 })), null, 'too low from the floor');
  assert.equal(aims(at(floor([ring('low', 2, 3)]), 0, { y: 5, air: true, way: 3 })), 'low', 'in the air it is of use');
  assert.equal(aims(at(floor([ring('a', 12, 9)]), 0, { way: 3 })), null, 'too far for the chain');
  for (const id of ['near', 'behind']) {
    const H = at(FIELD, 0, { way: 3, f: id === 'near' ? 1 : -1 }), seen = tap(H, {}, 60, {});
    assert.deepEqual(seen.filter(e => e.type === 'bite').map(e => e.id), [id]);
  }
  // Behind a wall it is not reachable: the next one is, or none.
  const wall = floor([ring('near', 4, 2.9), ring('over', 3, 7)], [box(1.5, 2.5, 0, 3.4)]);
  assert.equal(aims(at(wall, 0, { way: 3 })), 'over');
});

test('smart: null with the head away, for a plain or a low throw, and in the other ways', () => {
  const G = at(FIELD, 0, { way: 3 }); tap(G, {}, 3, {}); assert.equal(aims(G), null);
  assert.equal(aims(at(FIELD, 0, { way: 3 }), { plain: true }), null);
  assert.equal(aims(at(FIELD, 0, { way: 3 }), { d: true }), null);
  for (const way of [1, 2]) assert.equal(aims(at(FIELD, 0, { way })), null);
  assert.equal(aims(at(FIELD, 0, { way: 3, chain: false })), null);
  // Down held is the ordinary low throw.
  const L = at(FIELD, 0, { way: 3 }); tick(L, { d: true, throw: true }); assert.ok(L.s.low && !('wide' in L.s) && L.s.vy === -2);
  // No ring to aim at: the ordinary throw.
  const N = at(floor([]), 0, { way: 3 }); tick(N, { throw: true }); assert.deepEqual([N.s.vx, N.s.vy], [13.5, 4.2]);
});

test('smart: in the air the ring he left last comes only if there is no other; on the floor it is forgotten', () => {
  const two = [ring('a', 2, 7), ring('b', 5, 5.5)];
  const G = at(floor(two), 0, { y: 3, air: true, way: 3 }); assert.equal(aims(G), 'a'); G.s.last = 'a'; assert.equal(aims(G), 'b');
  const only = at(floor([two[0]]), 0, { y: 3, air: true, way: 3 }); only.s.last = 'a'; assert.equal(aims(only), 'a');
  const H = at(floor(two), 0, { way: 3 }); H.s.last = 'a'; assert.equal(aims(H), 'a'); tick(H); assert.ok(!('last' in H.s));
  // Leaving a ring remembers it, in smart grip only.
  for (const way of [1, 2, 3]) { const L = hung(DEEPFLOOR, 3, { way }); letGo(L); assert.equal(L.s.last, way === 3 ? 'a' : undefined); }
});

// The head's way tick by tick against what path() said before the press.
function follows(G, inp, note) {
  const before = JSON.stringify(G), P = path(G, { ...KEYS, ...inp, throw: true }); assert.equal(JSON.stringify(G), before, `${note}: path changes something`);
  const way = [], n = P.points.length;
  for (let i = 0; i < 2 * n - 1 && i < 60; i++) { tick(G, { ...inp, throw: true }); way.push([G.s.x, G.s.y]); if (G.s.st !== 'fly') break; }
  assert.ok(n > 1, note);
  const close = (a, b, where) => assert.ok(b && Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9, `${note}, ${where}: ${a} and ${b}`);
  for (let i = 0; i < n - 1; i++) close(P.points[i], way[2 * i], `point ${i}`);
  const end = P.points[n - 1], last = [way[2 * n - 3], way[2 * n - 2]].find(w => w && Math.abs(w[0] - end[0]) < 1e-9 && Math.abs(w[1] - end[1]) < 1e-9);
  assert.ok(last, `${note}: ends at ${end}, was at ${way[2 * n - 3]} and ${way[2 * n - 2]}`);
  if (P.ring) { assert.equal(G.s.st, 'bite', note); assert.equal(G.s.ring.id, P.ring.id, note); } else assert.notEqual(G.s.st, 'bite', note);
  return P;
}

test('path is what the throw then does, in every way, standing, walking and jumping', () => {
  const area = floor([ring('a', 0, 5), ring('b', 7, 5.5), ring('c', 13, 4.5)], [box(3, 4, 0, 2), box(9, 11, 6.5, 7, 'ceil')]);
  let bites = 0, ends = 0;
  for (const way of [1, 2, 3]) for (let x = -6; x <= 14; x += 1.3) for (const inp of [{}, { u: true }, { d: true }, { r: true, u: true }, { l: true }, { u: true, jump: true }, { u: true, plain: true }]) for (const air of [false, true]) {
    const G = at(area, x, { y: air ? 3 : x > 2.5 && x < 4.5 ? 2 : 0, air, way });
    const P = follows(G, inp, `way ${way}, x ${x.toFixed(1)}, ${JSON.stringify(inp)}, air ${air}`); if (P.ring) bites++; else ends++;
    assert.ok(P.points.length <= 29);
  }
  assert.ok(bites > 50 && ends > 100, `${bites}, ${ends}`);
});

test('path with the head away is empty', () => {
  const G = hung(FLAT, 2); assert.deepEqual(path(G, { ...KEYS }), { points: [], ring: null });
});

test('the grip may change at any moment, also while he hangs', () => {
  for (const to of [1, 2, 3]) for (const from of [1, 2, 3]) {
    const G = hung(DEEPFLOOR, 3, { way: from }); G.p.tHeld = true; run(G, 30, { throw: true }); G.grip = grip(to);
    run(G, 30, { throw: true }); assert.ok(G.s.st === 'bite' && G.p.hang, `${from} to ${to}`);
    run(G, 5); assert.equal(G.s.st === 'bite', to > 1, `${from} to ${to}: let go of the button`);
    run(G, 1, { throw: true }); run(G, 90); assert.equal(G.s.st, 'home', `${from} to ${to}`);
  }
  // Also with the head in the air.
  for (let n = 1; n < 30; n += 3) for (const to of [1, 2, 3]) {
    const G = at(FLAT, -5, { way: n % 2 ? 2 : 3 }); tap(G, { u: true }, n, {}); G.grip = grip(to); run(G, 300); assert.ok(G.s.st === 'home' || G.s.st === 'bite');
  }
});

test('200 runs of senseless input per way on the test level: no NaN, never in masonry, the head always comes home', () => {
  const L = LEVELS.test;
  for (const way of [1, 2, 3]) {
    const seen = {};
    for (let seed = 1; seed <= 200; seed++) {
      let r = seed * 7919 + way; const rand = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
      const over = seed % 3 === 0 ? { reach: 2, climb: 10, pump: 20, leap: 1 } : {};
      const G = create({ area: L, keep: { ...newKeep(), chain: true }, grip: grip(way, over) });
      const g = L.RINGS[seed % L.RINGS.length];
      do { G.p.x = g.x - 5 + rand() * 6; G.p.y = rand() < .7 ? 0 : g.y - 2 * rand(); } while (inside(G, G.p) || L.SPIKES.some(k => G.p.x > k.x0 - .3 && G.p.x < k.x1 + .3));
      G.p.build = 0;
      let inp = { u: true, throw: true }, left = 30, away = 0;
      const check = where => {
        const { p, s } = G;
        assert.ok([p.x, p.y, p.vx, p.vy, s.x, s.y, s.vx, s.vy].every(Number.isFinite), `${where}: not a number`);
        if (p.dead) return;
        const hit = inside(G, p); assert.ok(!hit, `${where}: hero at ${p.x.toFixed(3)},${p.y.toFixed(3)} in ${hit?.kind} ${hit?.x0}..${hit?.x1}`);
        if (s.st === 'bite') assert.ok(!inside(G, { x: s.x, y: s.y - s.r, w: s.r, h: 2 * s.r }), `${where}: skull in a solid`);
        else assert.ok(!p.hang && !p.onSkull, `${where}: hangs on nothing`);
        away = s.st === 'fly' || s.st === 'back' ? away + 1 : 0; assert.ok(away * DT < 5, `${where}: head ${s.st} for ${away} ticks at ${s.x},${s.y}`);
      };
      for (let i = 0; i < 700; i++) {
        if (left-- <= 0) { left = Math.floor(rand() * 30); const k = rand(); inp = { l: rand() < .35, r: rand() < .5, u: k < .45, d: k > .85, jump: rand() < .14, throw: rand() < (way === 1 ? .92 : .6), plain: rand() < .1 }; }
        tick(G, inp); check(`way ${way}, seed ${seed}, tick ${i}`);
        for (const e of G.ev) seen[e.type] = (seen[e.type] || 0) + 1;
      }
      // Everything let go, then one press for a head that still bites.
      run(G, 200, {}); if (G.s.st === 'bite') run(G, 1, { throw: true }); run(G, 400, {}, i => check(`way ${way}, seed ${seed}, at rest ${i}`));
      assert.equal(G.s.st, 'home', `way ${way}, seed ${seed}`);
    }
    for (const k of ['bite', 'leap', 'recall']) assert.ok(seen[k] > 50, `way ${way}, ${k}: ${seen[k]}`);
  }
});

// ---- An enemy goes before a ring (sim.js, TAKERS): smart aim alone, without Up.
const foe = (k, x, y, o) => ({ k, x, y, hx: x, hy: y, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: true, stun: 0, w: .42, h: k === 'beetle' ? .7 : k === 'bat' ? .6 : 1.2, ...o });
// He at -6 facing the ring at 0,5; `more` stands or hangs between.
function facing(area = FLAT, o, en = []) { const G = at(area, -6, { way: 3, ...o }); G.en = en; return G; }
const goes = (G, inp = {}) => target(G, inp)?.id ?? null;

test('smart: an enemy the ordinary throw would reach goes before the ring; with Up the ring goes before the enemy', () => {
  for (const k of ['candle', 'bat']) {
    const G = facing(FLAT, {}, [foe(k, -3, k === 'bat' ? .8 : 0)]);
    assert.equal(goes(G), null, k); assert.equal(path(G, {}).ring, null); assert.equal(goes(G, { u: true }), 'a', k);
    const seen = run(G, 90, i => ({ throw: !i }));
    assert.ok(types(seen).includes('kill') && !types(seen).includes('bite') && G.s.st === 'home', `${k}: ${types(seen)}`);
    const H = facing(FLAT, {}, [foe(k, -3, k === 'bat' ? .8 : 0)]), up = run(H, 90, i => ({ u: true, throw: !i }));
    assert.equal(types(up).find(t => t === 'bite' || t === 'kill'), 'bite', `${k} with Up: ${types(up)}`);
  }
});

test('smart: what takes no throw does not count: dead, a falling stone, a rider, behind him, too far, behind masonry', () => {
  const none = (e, area) => assert.equal(goes(facing(area, {}, e)), 'a', JSON.stringify(e[0]));
  assert.equal(goes(facing()), 'a');
  none([foe('candle', -3, 0, { live: false })]);
  none([foe('rock', -3, .5, { w: .6, h: 1 })]);
  none([foe('candle', -3, .5, { ride: true })]);
  none([foe('candle', -8.5, 0)]);
  none([foe('candle', 8, 0)]);
  none([foe('candle', -2, 0)], floor([ring('a', 0, 5)], [box(-4, -3.6, 0, 1.9)]));
});

test('smart: a throw that goes at an enemy is neither drawn to a ring nor bites one on its way', () => {
  // A ring right on the flat throw's way, and on the one in the air.
  for (const [y, air, ry, ey] of [[0, false, 1.5, 0], [2, true, 3.4, 2.2]]) {
    const area = floor([ring('a', 0, 5), ring('way', -3.6, ry)], ey ? [box(-3, -1.4, ey - .3, ey, 'ledge')] : []); // so that it stays up there
    const bare = at(area, -6, { way: 3, y, air });
    const free = run(bare, 90, i => ({ throw: !i }));
    assert.ok(types(free).includes('bite'), `air ${air}: without an enemy ${types(free)}`);
    const G = facing(area, { y, air }, [foe('candle', -2.2, ey)]);
    assert.equal(goes(G), null);
    const seen = run(G, 90, i => ({ throw: !i }));
    assert.ok(types(seen).includes('kill') && !types(seen).includes('bite'), `air ${air}: ${types(seen)}`);
  }
});

test('smart: each kind of thing that takes a throw, once', () => {
  const rings = [ring('a', 0, 5)];
  const check = (name, G, inp) => { assert.equal(goes(G, inp), null, name); assert.equal(goes(G, { ...inp, u: true }), 'a', `${name}: Up`); };
  const without = (name, G) => assert.equal(goes(G), 'a', name);
  const hit = (G, type) => assert.ok(types(run(G, 60, i => ({ throw: !i }))).includes(type), type);

  const bell = () => facing(floor(rings, [], { MARKS: { bell: { x: -3, y: 1.4 } }, BELL_R: 1.2 }));
  check('bell', bell()); hit(bell(), 'toll');
  const rung = bell(); rung.bell.st = 'struck'; without('a struck bell', rung);

  const boxes = () => facing(floor(rings, [], { BOXES: [{ x: -3, y: 0 }] }));
  check('offering box', boxes()); hit(boxes(), 'offer');

  const stall = o => { const G = facing(floor(rings, [], { WARES: [{ id: 'cap', x: -3, w: .4, hit: [.5, 2], price: 5 }] })); Object.assign(G.keep, o); return G; };
  check('a ware', stall()); without('sold out', stall({ perks: ['cap'] }));

  const egg = o => { const G = facing(floor(rings, [], { EGGS: [{ id: 'skulls', k: 'hit', x: -3, y: 1.4, w: .7, n: 1 }] })); Object.assign(G.keep, o); return G; };
  check('an egg that wants the head', egg()); hit(egg(), 'egg'); without('an egg found', egg({ eggs: ['skulls'] }));

  const safe = (holds, o) => facing(floor(rings, [], { SAFES: [{ x0: -3, x1: -2, y0: 0, y1: 2, knocks: 4, holds }] }), o);
  check('safe', safe('gold')); hit(safe('gold'), 'knocksafe'); // An open one is masonry like any other: the ring over it.
  without('an open safe', safe('chain'));

  const wall = (top, o) => facing(floor(rings, [], { DOORS: { wall: { x0: -3, x1: -2, y0: 0, y1: 2, kind: 'stone' } }, SECRET: { top, tooth: 'none' } }), o);
  check('the blank wall from high enough', wall(0)); hit(wall(0), 'wallhit');
  const low = wall(3); assert.equal(goes(low), 'a', 'from below it is masonry: the ring over it');

  // Madame Splint: the driver while she stands, her back only while she has slumped.
  const her = (o, x = -4.6) => {
    const G = facing(floor(rings, [], { MARKS: { splint: { x0: -20, x1: 20, y: -.8, stops: [-10, 10], start: 10, grave: 30, trigger: 99 } } }));
    G.boss = { st: 'fight', phase: 1, x, d: 1, act: 'open', t: 0, hp: 2, n: 1, pass: 0, cargo: [], ...o }; return G;
  };
  check('the driver', her());
  without('while she turns', her({ act: 'turn' })); without('beaten', her({ hp: 0 })); without('before the fight', her({ st: 'wait' })); without('deaf before her first drive of phase 3', her({ phase: 3, act: 'horn', n: 0 }));
  check('her slumped back', her({ phase: 2, act: 'slump' }, -.2)); without('upright in phase 2', her({ phase: 2, act: 'open' }, -.2));

  // What only a low throw reaches needs no entry: a low throw never goes to a ring.
  assert.equal(goes(facing(), { d: true }), null);
});

test('smart: only smart aim looks: ways 1 and 2 throw the same with and without an enemy', () => {
  for (const way of [1, 2]) {
    const flight = en => { const G = at(FLAT, -6, { way }); G.en = en; const at_ = []; run(G, 8, i => ({ throw: true }), () => at_.push([G.s.x, G.s.y, G.s.held, G.s.wide])); return at_; };
    assert.deepEqual(flight([foe('candle', 3, 0)]), flight([]), `way ${way}`);
  }
});
