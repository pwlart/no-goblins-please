// A scripted player for the works (2c's measuring scripts play.mjs and liner.mjs): generators of keys, every press that
// matters up to hand.late ticks late. Later tests use walk, climb, biteRing, polisher, liner and drive. Not a test itself.
import { create, step, floorAt } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { turned } from '../src/sim/wheel.js';
export { create, step, floorAt, newKeep, LEVELS };
export const sgn = v => (v < 0 ? -1 : 1), K = o => ({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...o }), side = (d, o) => K({ l: d < 0, r: d > 0, ...o });
let mul = 1; export const rand = () => { mul = Math.imul(mul ^ mul >>> 15, 1 | mul) + 0x6D2B79F5 | 0; return ((mul ^ mul >>> 14) >>> 0) / 4294967296; };
export const seed = n => { mul = n * 7919 + 1; }, hand = { late: 0 }, late = () => Math.round(rand() * hand.late);
export const keepOf = o => ({ ...newKeep(), area: 'works', chain: true, ...o });
export function put(G, x, y) { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, ground: true, on: null, dead: 0, hang: false, onSkull: false, fling: false }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, ring: null, held: false, free: false, rise: 0 }); return G; }
export function* wait(n) { for (let i = 0; i < n; i++) yield K(); }
const block = (G, d) => { const p = G.p, x = p.x + d * .9; return G.solids.some(s => !s.off && !['ledge', 'crumble', 'lift', 'void', 'ceil'].includes(s.kind) && x > s.x0 && x < s.x1 && s.y1 > p.y + .2 && s.y1 < p.y + 2.5 && s.y0 < p.y + 1); };
// Walks and hops to x. Jumps at an edge between .15 and 1.1 before it (a late hand jumps nearer to it), over blocks, and
// fights a Polisher that stands in the way.
export function* walk(G, x, { tol = .3, y } = {}) {
  let lead = .95 - rand() * .5 * Math.min(1, hand.late / 24), hold = 0;
  for (;;) {
    const p = G.p, d = sgn(x - p.x);
    if (Math.abs(p.x - x) <= tol && p.ground && Math.abs(p.vx) < 2 && (y === undefined || Math.abs(p.y - y) < .1)) return;
    const foe = G.en.find(e => e.live && e.k === 'polisher' && (e.x - p.x) * d > 0 && Math.abs(e.x - p.x) < 10.5 && Math.abs(e.y - p.y) < 2);
    if (foe) { yield* polisher(G, foe); continue; }
    if (p.ground) hold = 0;
    const edge = p.ground && floorAt(G, p.x + d * lead, p.y) < p.y - 2.3 && p.vx * d > 4, up = p.ground && block(G, d);
    if (edge || up) hold = 40;
    yield side(Math.abs(p.x - x) <= tol * .6 ? 0 : d, { jump: hold-- > 0 && (p.ground ? !p.jHeld : true) });
  }
}
// From floor to floor upwards: under or beside the next one, jump, steer onto it.
export function* climb(G, list) {
  for (const f of list) for (let t = 0; !(G.p.ground && Math.abs(G.p.y - f.y) < .05); t++) {
    const p = G.p, to = Math.max(f.x0 + .5, Math.min(f.x1 - .5, p.x)), away = to - p.x, near = Math.abs(away) < 1.4;
    if (t > 900) return `no way up to ${f.x0}@${f.y}`;
    yield side(Math.abs(away) < .1 ? 0 : sgn(away), { jump: near && (p.ground ? !p.jHeld : p.vy > 0) });
  }
}
// One Polisher, with a memory of what the player last understood of him (late ticks behind).
export function* polisher(G, e) {
  let seen = e.act, lag = late(), was = e.act;
  for (let n = 0; e.live && n < 60 * 40; n++) {
    const p = G.p, s = G.s, dx = e.x - p.x, d = sgn(dx), far = Math.abs(dx);
    if (e.act !== was) { was = e.act; lag = 6 + late(); } if (lag-- <= 0) seen = e.act;
    const open = seen !== 'spin', edge = floorAt(G, p.x - d * 1.2, p.y) < p.y - 1.5;
    if (s.st === 'fly') { yield side(far < 4.5 && !edge && !open ? -d : 0, { throw: s.idle > .45 && !p.tHeld }); continue; }
    if (s.st === 'back') { yield side(far < 4.5 && !edge ? -d : 0); continue; }
    if (!open) { yield side(far < 5.2 && !edge ? -d : 0); continue; }
    if (far > 6) { yield side(d); continue; }
    if (far < 2.8 && !edge) { yield side(-d); continue; }
    yield p.f !== d ? side(d) : K({ throw: !p.tHeld });
  }
}
const ringOf = (G, id) => (G.rings ?? G.L.RINGS).find(r => r.id === String(id));
// Bites a ring from x on the floor; when(): the moment the throw may leave.
export function* biteRing(G, id, x, when = () => true) {
  for (let tries = 0; tries < 6; tries++) {
    yield* walk(G, x, { tol: .25 }); const r = ringOf(G, id), d = sgn(r.x - G.p.x);
    while (G.p.f !== d) yield side(d); while (Math.abs(G.p.vx) > .3 || G.s.st !== 'home') yield K();
    while (!when()) yield K(); for (let i = late(); i > 0; i--) yield K();
    for (let i = 0; i < 75 && G.s.st !== 'bite'; i++) yield K({ u: true, throw: true });
    if (G.s.st === 'bite') return;
    while (G.s.st !== 'home') yield K();
  }
  return `never bit ${id}`;
}
export function* stand(G) { for (let i = 0; !G.p.onSkull; i++) { if (G.s.st !== 'bite') return 'lost the ring'; if (i > 300) return 'never stood on it'; yield K({ throw: true, u: i > 2 }); } }
// Off the skull to a floor: jump that way, let go, steer.
export function* off(G, to) {
  const d = sgn((to.x0 + to.x1) / 2 - G.p.x);
  for (let i = 0; i < 240 && !(G.p.ground && !G.p.onSkull && i > 5); i++) { const x = Math.max(to.x0 + .6, Math.min(to.x1 - .6, G.p.x)); yield side(i < 3 ? d : Math.abs(x - G.p.x) < .15 ? 0 : sgn(x - G.p.x), { jump: i < 40, throw: i < 6 }); }
  if (Math.abs(G.p.y - to.y) > .1 && !to.any) return `landed at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`;
  while (G.s.st !== 'home') yield K();
}
export const wheel = (G, id) => G.L.WHEELS.find(w => w.id === id), left = (G, id) => turned(wheel(G, id), G.t).left;
export function drive(G, gen, secs = 40, watch) {
  let n = 0; for (; n < 60 * secs; n++) { const r = gen.next(); if (r.done) return { ok: !r.value, why: r.value, n }; const a = G.p.armour; step(G, r.value); watch?.(G); if (G.p.armour < a) G.hits = (G.hits || 0) + 1; if (G.p.dead) return { ok: false, why: `died ${G.ev.find(e => e.type === 'die')?.why} at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`, n }; }
  return { ok: false, why: `too long, at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`, n };
}

// The Buffing Line by hand: keep near the middle, run against the belt, hit the one who winds.
export function* liner(G) {
  let was = '', see = null, lag = 0;
  for (let n = 0; n < 60 * 90; n++) {
    const f = G.form, p = G.p, s = G.s; if (f.st === 'done') return;
    const two = G.en.filter(e => e.line && e.live), now = f.st + f.act + f.turn + two.length;
    if (now !== was) { was = now; lag = 6 + late(); } if (lag-- <= 0 || !see) { const on = two.find(e => e.act === 'spin'); see = { on, open: two.find(e => e !== on) }; }
    if (f.st !== 'fight') { yield K(); continue; }
    const { on, open } = see, danger = on?.live && on.act === 'spin' ? on : null;
    const t = open?.live && !open.safe ? open : null, dx = t ? t.x - p.x : 0, d = sgn(dx), far = Math.abs(dx);
    if (s.st === 'fly') { yield side(danger && Math.abs(danger.x - p.x) < 9 ? -sgn(danger.x - p.x) : 0, { throw: s.idle > .5 && !p.tHeld }); continue; }
    if (s.st === 'back' || !t) { const near = (e, r) => e?.live && Math.abs(e.x - p.x) < r ? -sgn(e.x - p.x) : 0; yield side(near(danger, t ? 9 : 4.5) || (t ? 0 : near(open, 8)) || near(danger, 9)); continue; } // the one just hit is the next to spin: away from him
    if (far > 6.2) { yield side(d); continue; }
    if (far < 2.2) { yield side(-d); continue; }
    yield p.f !== d ? side(d) : K({ throw: !p.tHeld, l: danger && d < 0, r: danger && d > 0 });
  }
  return 'line too long';
}
