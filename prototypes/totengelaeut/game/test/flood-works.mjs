// Flood case (flood.mjs) for the works as a whole, from the front door: masonry open (the chase won, the hatch kicked in), no
// monsters, belts running, wheels turning. Ported from the measuring script of the plan (2c). The whole of it, or one of two
// halves so that each is done in a test's time: ?front goes from the door to the foot of the buffing line, ?back from there to
// the way out; what either reaches of the other's ground is not followed further.
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { turned } from '../src/sim/wheel.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { grip } from '../src/sim/grip.js';
import { hand, wayOf } from './flood-hand.mjs';
import { airOf, wander } from './flood-air.mjs';
const L = LEVELS.works, KN = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const eggs = ['hen', 'chase', 'hen-1', 'chute'];
const G = create({ area: 'works', keep: { ...newKeep(), area: 'works', chain: true, eggs }, grip: grip(wayOf(import.meta.url)) }), as = hand(G);
// ?way=1 flies it with the trainer's way 1.
const part = new URL(import.meta.url).search.slice(1).split('&')[0].replace(/^way=.*/, ''), LINE = 214;
export const starts = () => (part === 'back' ? [[L.CHECK[6].x, L.CHECK[6].y]] : [[3, 0]]);
export const cell = (x, y) => `${Math.round(x)},${Math.round(y * 5)}`;
// The way out: the door of the end of the shift.
const out = (x, y) => Math.abs(x - L.MARKS.exit.x) < 1 && Math.abs(y - L.MARKS.exit.y) < 1;
export const done = (x, y) => (part === 'front' ? x > LINE && y > 13.9 : part === 'back' ? x < LINE - 1 || out(x, y) : out(x, y));
function clean(x, y, f = 1, t = 0) {
  G.t = t; for (const l of G.lifts ?? []) { l.t = 0; l.y1 = l.high; l.y0 = l.y1 - l.deep; }
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, f, ground: true, on: null, coyote: 0, buf: 0, jHeld: false, tHeld: false, inv: 9, dead: 0, build: 0, freeze: 0, thr: 0, hang: false, onSkull: false, fling: false, slip: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0, held: false, ring: null, len: 0, free: false, rise: 0, top: 0, next: null, down: 0 });
  G.phase = 'play'; G.en = []; G.check = L.CHECK.length - 1; G.form.st = 'done'; delete G.s.last; delete G.s.wet; delete G.s.tie; as.reset();
}
let got = [];
// What is picked up on the way counts too: the coins on the wheels hang over no floor.
const tick = k => { G.p.inv = 9; step(G, { ...KN, ...as(k) }); G.en = []; for (const e of G.ev) if (['coin', 'tooth', 'good', 'egg'].includes(e.type)) got.push(`${e.type}:${e.id}`); return !G.p.dead; }, side = (d, k) => ({ l: d < 0, r: d > 0, ...k });
const still = () => G.p.ground && Math.abs(G.p.vx) < .01 && G.s.st !== 'bite';
const settle = (to, n = 260) => { for (let i = 0; i < n; i++) { if (!tick({})) return; if (i > 2 && still()) return to.push([G.p.x, G.p.y]); } };
function walks(x, y, to) {
  for (const d of [-1, 1]) {
    clean(x, y); for (let i = 0; i < 30; i++) if (!tick(side(d))) break; if (!G.p.dead) settle(to);
    for (const creep of [false, true]) {
      clean(x, y); let i = 0; while (i++ < 160 && G.p.ground && tick(creep && G.p.vx * d > .5 ? {} : side(d)));
      if (G.p.ground || G.p.dead) continue;
      for (i = 0; i < 90 && !G.p.ground; i++) if (!tick(side(-d))) break; if (!G.p.dead) settle(to);
    }
  }
  for (const d of [-1, 0, 1]) for (const run of d ? [0, 6, 10, 14, 19] : [0]) for (const h of d ? [10, 24, 60] : [0]) {
    clean(x, y); for (let i = 0; i < 200; i++) { if (!tick(side(i < run + h ? d : 0, { jump: i >= run && i < run + 40 }))) break; if (i > run + 2 && still()) { to.push([G.p.x, G.p.y]); break; } }
  }
}
const up = () => { for (let i = 0; i < 200 && !G.p.onSkull && tick({ u: i > 1, throw: true }); i++); return G.p.onSkull; };
const drops = (to, make) => { for (const [d, n] of [[-1, 12], [-1, 24], [-1, 60], [0, 0], [1, 12], [1, 24], [1, 60]]) { if (!make()) return; for (let i = 0; i < 80; i++) if (!tick(side(i < n ? d : 0, { jump: i < 30, throw: i < 3 }))) break; if (!G.p.dead) settle(to); } };
const bites = (x, y, a, t = 0) => { for (const u of [true, false]) { clean(x, y, Math.sign(a.x - x) || 1, t); for (let i = 0; i < 75 && G.s.st !== 'bite'; i++) if (!tick({ u, throw: true })) return false; if (G.s.st === 'bite' && Math.hypot(G.s.x - a.x, G.s.y - a.y) < .6) return true; } return false; };
function rings(x, y, to) {
  for (const a of L.RINGS) {
    if (Math.hypot(a.x - x, a.y - y - 1.3) > 9 || a.y < y - 2 || !bites(x, y, a)) continue;
    drops(to, () => bites(x, y, a) && up());
    drops(to, () => { if (!bites(x, y, a) || !up()) return false; return tick({ d: true, jump: true, throw: true }); });
    drops(to, () => bites(x, y, a) && tick({ throw: true }));
  }
  // The wheels: throw when a ring has just come to rest, stand, ride any number of quarters, get off to either side.
  for (const w of L.WHEELS) for (const [ox, oy] of [[-w.r, 0], [0, -w.r], [w.r, 0], [0, w.r]]) {
    const a = { x: w.x + ox, y: w.y + oy }; if (Math.hypot(a.x - x, a.y - y - 1.3) > 8 || a.y < y - 2) continue;
    const t = 4.5 * 4 + .1; if (!bites(x, y, a, t)) continue;
    for (const wait of [0, 270, 540, 810, 1080]) drops(to, () => { if (!bites(x, y, a, t) || !up()) return false; for (let i = 0; i < wait || turned(w, G.t).left < .4; i++) if (i > 2000 || G.s.st !== 'bite' || !tick({ throw: true })) return false; return true; });
  }
}
export function expand(x, y) { const to = []; got = []; if (!(part && done(x, y))) { walks(x, y, to); rings(x, y, to); if (airOf(import.meta.url)) wander(x, y, to, { G, as, clean, tick, settle }); } return { to, done: done(x, y), got }; }
