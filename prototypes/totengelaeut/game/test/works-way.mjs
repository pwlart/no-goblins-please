// The ways of the works by hand (2c's route.mjs and extras.mjs): the main way step by step from the front door to the door at
// the end, and what lies off it. Every press that matters comes up to `late` ticks late. Not a test itself.
import { create, step, put, seed, hand, walk, climb, biteRing, stand, off, left, liner, drive, keepOf, K, side } from './works-hand.mjs';
import * as chase from './chase-hand.mjs';
import { toSave, unpack } from '../src/sim/keep.js';

const floor = (x0, x1, y) => ({ x0, x1, y });
// The ring of wheel w that will stand at x, y at the next rest.
const ringAt = (G, w, x, y) => ({ toString: () => (G.rings.find(r => r.wheel?.id === w && Math.hypot(r.x - x, r.y - y) < .3) ?? G.rings.find(r => r.wheel?.id === w)).id });
// Carried until there(G); how(G): pull up on the chain ('up') or climb down it ('down').
function* ride(G, there, how) {
  for (let n = 0; !there(G); n++) { if (G.s.st !== 'bite') return 'lost the wheel'; if (n > 1200) return 'rode for ever'; yield (how?.(G) ?? 'up') === 'up' ? K({ throw: true, u: !G.p.onSkull && G.t * 60 % 40 > 2 }) : K({ throw: true, d: G.p.onSkull, u: G.p.hang && G.s.len > 1.05 }); }
}
function* bite(G, w, x, y, from) { const bad = yield* biteRing(G, ringAt(G, w, x, y), from, () => left(G, w) > 1.3); return bad ?? (yield* stand(G)); }

// [name, keys, where it starts]
export const MAIN = [
  ['belts, kick, polisher', function* (G) { yield* walk(G, 72); }, [3, 0]],
  ['floating belts', function* (G) { yield* walk(G, 107.5, { y: 3 }); }, [72, 0]],
  ['second polisher, steps', function* (G) { yield* walk(G, 138); return yield* climb(G, [floor(139, 142, 5.1), floor(142, 145, 7.2), floor(145, 148, 9.2), floor(148, 152.6, 10)]); }, [107.5, 3]],
  ['first wheel', function* (G) {
    const bad = yield* bite(G, 'w1', 156, 15, 151.8); if (bad) return bad;
    const f = yield* ride(G, G => Math.abs(G.s.x - 174) < .3 && left(G, 'w1') > .1, G => (G.s.x > 163 ? 'down' : 'up')); if (f) return f; const g = yield* stand(G); if (g) return g;
    return yield* off(G, floor(177.5, 188, 14)); }, [150, 10]],
  ['second wheel', function* (G) {
    const bad = yield* bite(G, 'w2', 192, 19, 187.5); if (bad) return bad;
    const f = yield* ride(G, G => Math.abs(G.s.x - 210) < .3 && left(G, 'w2') > .1); if (f) return f;
    return yield* off(G, floor(213.5, 231, 14)); }, [180, 14]],
  ['buffing line', function* (G) { yield* walk(G, 237, { tol: .6 }); const bad = yield* liner(G); if (bad) return bad; yield* walk(G, 260); }, [215, 14]],
  ['chase', function* (G) { yield* walk(G, 266); return yield* chase.chaser(G); }, [260, 14]],
  ['to the door', function* (G) { const go = walk(G, G.L.MARKS.exit.x); while (G.phase === 'play') { const r = go.next(); if (r.done) break; yield r.value; } }, [464, 14]], // the door ends the run before he is quite there
];

const late = n => { hand.late = n; chase.hand.late = n; }, sow = n => { seed(n); chase.seed(n); };
// What a tick of the run would save: the events in order, the last text.
const watch = log => G => { const text = toSave(G); if (!text) return; log.text = text; for (const e of G.ev) if (e.type === 'check') log.checks.push(e.i); };

// The main way in one go from the front door. A step that fails is tried again from its start, up to `tries` times; the
// blows and deaths of play stand. Returns { G, failed: what went wrong, stuck: the step never done, ticks, checks, text }.
export function mainWay(n, lateness, tries = 8) {
  late(lateness); sow(n);
  const G = create({ area: 'works', seed: n, keep: keepOf({ eggs: ['toll'] }) }), log = { checks: [], text: null }, failed = [];
  let ticks = 0; G.t += n * 1.37;
  for (const [name, make, at] of MAIN) {
    let r;
    for (let k = 0; k < tries; k++) {
      r = drive(G, make(G), 150, watch(log)); ticks += r.n; if (r.ok) break;
      failed.push(`${name}: ${r.why}`); G.en = G.en.filter(e => e.live); if (G.p.dead) while (G.p.dead) step(G, K()); put(G, ...at); G.p.inv = 1; G.p.armour = 1;
    }
    if (!r.ok) return { G, failed, stuck: name, ticks, ...log };
    if (G.phase === 'play') G.p.armour = 1;
  }
  return { G, failed, ticks, ...log };
}

// What lies off the way in 2c-1: [name, start, keys, what must be in the save]
export const SIDE = [
  ['the kick against the belt opens the hatch: cellar, tooth, hobnails, and their grave', [30, 0], function* (G) {
    yield* walk(G, 41.5); yield side(1); for (let i = 0; i < 90 && G.s.st === 'home'; i++) yield K({ d: true, throw: !G.p.tHeld }); while (G.s.st !== 'home') yield K();
    if (!G.keep.eggs.includes('chute')) return 'hatch shut';
    yield* walk(G, 48, { y: -2.1, tol: .6 }); yield* walk(G, 45.4, { tol: .4, y: -4.2 }); yield* walk(G, 48.8, { tol: .4 }); yield* walk(G, 48);
    const bad = yield* climb(G, [floor(46.6, 49.4, -2.1), floor(49.5, 56, 0)]); if (bad) return bad; yield* walk(G, 56, { tol: .5 });
  }, k => k.eggs.includes('chute') && k.eggs.includes('cellar-w') && k.teeth.includes('works-1') && k.given.includes('hobnails') && k.perks.includes('nails')],
  ['off the second wheel to the reliquary', [180, 14], function* (G) {
    const bad = yield* bite(G, 'w2', 192, 19, 187.5); if (bad) return bad;
    while (!(Math.abs(G.s.x - 201) < .2 && G.s.y > 27.9 && left(G, 'w2') > .3)) { if (G.s.st !== 'bite') return 'lost the wheel'; yield K({ throw: true }); }
    const no = yield* off(G, floor(203.6, 207, 30.2)); if (no) return no; yield* walk(G, 205); yield* walk(G, 206.3); yield* walk(G, 216, { y: 14, tol: 2 });
  }, k => k.eggs.includes('reliquary') && k.teeth.includes('works-2')],
];
export function sideWay(i, n, lateness) {
  late(lateness); sow(n);
  const [, at, make, got] = SIDE[i], G = put(create({ area: 'works', seed: n, keep: keepOf({ eggs: ['toll'] }) }), ...at), log = { checks: [], text: null };
  G.t += n * 1.3;
  const r = drive(G, make(G), 60, watch(log)), saved = log.text && unpack(log.text);
  return { ok: r.ok && !!saved && got(saved), why: r.why, ticks: r.n };
}
