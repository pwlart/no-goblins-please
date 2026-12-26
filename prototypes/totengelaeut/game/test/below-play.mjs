// A scripted player for the dark: generators of keys. Every press that matters comes up to hand.late ticks late, and the
// runs are the same every time (seed). Used by below.test.mjs; trial pit only.
import { create, step, floorAt } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';

export const sgn = v => (v < 0 ? -1 : 1), K = o => ({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...o }), side = (d, o) => K({ l: d < 0, r: d > 0, ...o });
let mul = 1; export const rand = () => { mul = Math.imul(mul ^ mul >>> 15, 1 | mul) + 0x6D2B79F5 | 0; return ((mul ^ mul >>> 14) >>> 0) / 4294967296; };
export const seed = n => { mul = n * 7919 + 1; }, hand = { late: 0 }, late = () => Math.round(rand() * hand.late);
// The three stones of the trial pit and the step behind them.
export const STONES = [[28.8, 30, -19.2], [26, 27.2, -19.2], [23.2, 24.4, -19.2], [16.8, 21.6, -19.2]];

// Sets him down at a place, standing, his head on.
export function put(G, x, y) { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, ground: true, on: null, dead: 0 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); return G; }
export const begin = (keep = newKeep(), x = 39, y = 0, o) => put(create({ check: 0, keep, ...o }), x, y);
// Down there and settled: three ticks, so that G.below is there.
export function at(x, y, keep = newKeep(), o) { const G = begin(keep, x, y, o); for (let i = 0; i < 3; i++) step(G, K()); return G; }

export function* wait(n) { for (let i = 0; i < n; i++) yield K(); }
function* think() { yield* wait(late()); }
// Walks to x on this floor; hops over what stands in the way, and jumps a gap late by up to a third of a unit.
export function* walk(G, x, o = {}) {
  let hold = 0, lead = .75 - rand() * .5 * Math.min(1, hand.late / 24);
  for (let t = 0; t < 1500; t++) {
    const p = G.p, d = sgn(x - p.x); if (Math.abs(p.x - x) < (o.tol ?? .3) && p.ground && Math.abs(p.vx) < 3) return;
    if (p.ground) hold = 0; const to = p.x + d * lead, block = G.solids.some(s => !s.off && s.kind !== 'ledge' && p.x + d * .9 > s.x0 && p.x + d * .9 < s.x1 && s.y1 > p.y + .2 && s.y1 < p.y + 2.3 && s.y0 < p.y + 1);
    if (p.ground && (block || floorAt(G, to, p.y) < p.y - .5)) hold = 40;
    yield side(Math.abs(p.x - x) < .15 ? 0 : d, { jump: hold-- > 0 && (p.ground ? !p.jHeld : true) });
  } return `never came to ${x}`;
}
// One jump onto a floor: under or beside it, jump, steer onto it.
function* up(G, f, o = {}) {
  yield* think();
  for (let t = 0; t < 500; t++) {
    const p = G.p; if (p.ground && Math.abs(p.y - f.y) < .05) return; const to = Math.max(f.x0 + .5, Math.min(f.x1 - .5, p.x)), away = to - p.x;
    yield side(Math.abs(away) < .1 ? 0 : sgn(away), { jump: Math.abs(away) < (o.near ?? 2.2) && (p.ground ? !p.jHeld : p.vy > 0) });
  } return `no way up to ${f.y}`;
}
// Up the ladder to `top`: board after board. A person looks at every board first: pause ticks.
export function* ladder(G, x0, x1, top, pause = 0) {
  for (let t = 0; t < 2400; t++) {
    const p = G.p; if (p.ground && Math.abs(p.y - top) < .05) return; const to = (x0 + x1) / 2, out = p.y > top - .1 ? 1 : 0;
    if (p.ground && pause) yield* wait(Math.round(rand() * pause));
    yield side(out ? 1 : Math.abs(to - p.x) < .2 ? 0 : sgn(to - p.x), { jump: p.ground ? !p.jHeld : p.vy > 0 });
  } return 'never up the ladder';
}
export function* until(f, k = K(), max = 900) { for (let i = 0; !f(); i++) { if (i > max) return 'waited in vain ' + String(f).slice(0, 60); yield typeof k === 'function' ? k(i) : k; } }
export function* toss(G, o) { yield* think(); while (G.p.f !== o.f) yield side(o.f); while (G.s.st !== 'home') yield K(); yield K({ ...o.k, throw: false }); yield K({ ...o.k, throw: true }); yield K(); }
export function* recall(G) { yield* think(); if (G.s.st === 'fly') yield K({ throw: true }); yield* until(() => G.s.st === 'home'); }
// Plays a generator of keys: ok when it has run out without a complaint and he is alive.
export function drive(G, gen, secs = 90, watch) {
  let n = 0;
  for (; n < 60 * secs; n++) {
    const r = gen.next(); if (r.done) return { ok: !r.value, why: r.value, n };
    step(G, r.value); watch?.(G, n);
    if (G.p.dead) return { ok: false, why: `died at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`, n };
  }
  return { ok: false, why: `too long, at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`, n };
}
export const seq = function* (...g) { for (const f of g) { const r = yield* f(); if (r) return r; } };
export const fall = (G, y) => () => until(() => G.p.ground && G.p.y < y, side(1));
// Looks the porter in the eyes until the grate opens.
function* porter(G) { yield* think(); if (G.p.f > 0) yield side(-1); return yield* until(() => G.keep.eggs.includes('porter'), K({ u: true }), 400); }
// The lamp into the water and, once the stones are there, over them without it.
export function* cross(G) {
  for (let n = 0; n < 5; n++) {
    yield* walk(G, 32.6); yield* until(() => G.s.st === 'home', K(), 300); yield* toss(G, { f: -1, k: { d: true } });
    if (yield* until(() => G.below.glow > 0, K(), 150)) continue;
    const r = yield* hops(G, STONES, -1); if (r) { yield* wait(60); continue; }
    yield* recall(G); return;
  } return 'never across';
}
export function* hops(G, list, d = 1) {
  for (const [x0, x1, y] of list) {
    const p = G.p; yield* think(); const f = p.on; if (!f) return 'off his feet'; const edge = () => (d > 0 ? f.x1 - p.x : p.x - f.x0) < .18 + rand() * .2;
    yield* until(edge, side(d), 200);
    for (let t = 0; t < 200; t++) {
      if (G.ev.some(e => e.type === 'rinse')) return 'rinsed'; if (p.ground && t > 2 && p.x > x0 - .3 && p.x < x1 + .3 && Math.abs(p.y - y) < .05) break;
      const mid = Math.max(x0 + .35, Math.min(x1 - .35, p.x)), away = mid - p.x; yield side(Math.abs(away) < .12 ? 0 : sgn(away), { jump: t < 40 && (t > 0 || !p.jHeld) });
      if (t > 190) return `missed ${x0}`;
    }
    yield* until(() => Math.abs(p.vx) < .5, K(), 60);
  }
}
// Something ahead that walks (the beetle): throw at it from a distance, else go on.
function* hunt(G, x) {
  for (let t = 0; t < 2400; t++) {
    const p = G.p, d = sgn(x - p.x); if (Math.abs(p.x - x) < .4 && p.ground) return;
    const e = G.en.find(e => e.deep && e.live && e.k === 'beetle' && Math.abs(e.y - p.y) < 1.2 && Math.abs(e.x - p.x) < 5), f = e && sgn(e.x - p.x);
    if (e && G.s.st === 'home') { if (p.f !== f) yield side(f); else { yield* wait(late() >> 2); yield K({ d: true, throw: !p.tHeld }); } continue; }
    const block = G.solids.some(s => !s.off && s.kind !== 'ledge' && p.x + d * .9 > s.x0 && p.x + d * .9 < s.x1 && s.y1 > p.y + .2 && s.y1 < p.y + 2.3 && s.y0 < p.y + 1);
    yield side(d, { jump: p.ground ? block && !p.jHeld : p.vy > 0, throw: G.s.st === 'fly' && G.s.idle > .7 && !p.tHeld });
  } return `never past to ${x}`;
}
// The whole trial pit, from the fall to the top of the ladder.
export const trial = G => seq(fall(G, -20), () => walk(G, 37, { tol: .5 }), () => porter(G), () => cross(G),
  () => up(G, { x0: 16.8, x1: 18.6, y: -17.3 }), () => up(G, { x0: 20.4, x1: 24, y: -15.4 }, { near: 3.4 }), () => hunt(G, 27), () => walk(G, 39.2), () => ladder(G, 41.3, 42.6, 0));
