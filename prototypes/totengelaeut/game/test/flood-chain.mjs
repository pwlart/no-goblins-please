// The places one gets to with the chain, for flood.mjs: from every one of them, is there still a way out alive? In the
// vault a way out is the floor at the coffin post; off a gallery or a roof of the cemetery it is earth or stone underfoot
// (from there on flood-cemetery.mjs, which needs no chain, has it).
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, floorAt } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { stretchAt } from '../src/sim/below.js';
import { grip } from '../src/sim/grip.js';
import { hand, wayOf } from './flood-hand.mjs';
import { airOf, wander } from './flood-air.mjs';

const L = LEVELS.cemetery, { vault } = L.MARKS;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const G = create({ keep: { ...newKeep(), chain: true }, grip: grip(wayOf(import.meta.url)) }), as = hand(G);
Object.assign(G.gate, { lever: true, open: 1 }); Object.assign(G.wall, { hits: 3, open: 1 }); G.form.st = 'done';
G.solids = G.solids.filter(s => s.kind !== 'lift' && s.kind !== 'crumble');
G.lifts = []; G.crumbles = [];

// One place on every floor only the chain leads to, and one on each stretch of the vault.
export const HIGH = [[-4.5, 6.2], [36.7, 10], [61, 7], [88.5, 13.2], [121, 13.8], [150, 1.2], [254.5, 14]];
// ?ground also throws from the ground of the cemetery, from every unit within reach of a ring.
const ground = new URL(import.meta.url).searchParams.has('ground');
const below = () => L.RINGS.filter(r => r.y > 0).flatMap(r => Array.from({ length: 19 }, (_, i) => r.x - 9 + i).map(x => [x, floorAt(G, x, 1)]).filter(([, y]) => y > -1));
export const starts = () => [...(ground ? below() : []), ...HIGH, [366, -24], [420, -24], [448, -19], [460, -24], [468, -26.8], [490, -24], [518, -18.6], [511, -13.2], [519, -7.8],
  [436, -17.6], [484, -17.4], [481, -17.4], [478.8, -17.4]]; // the coffin out of the rack, the sill, the closet, behind its door
// A grid twice as wide as the other case's: the throws from here reach far, so nearer places tell little new.
export const cell = (x, y) => `${Math.round(x)},${Math.round(y * 10)}`;
export const home = (x, y) => y < vault.y && Math.abs(y + 24) < .1 && x > 484 && x < 504;

const under = (x, y) => G.solids.find(s => !s.off && Math.abs(s.y1 - y) < .01 && x + .3 > s.x0 && x - .3 < s.x1);
function clean(x, y, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, f, ground: true, on: null, coyote: 0, buf: 0, jHeld: false, tHeld: false, inv: 9, dead: 0, build: 0, freeze: 0, thr: 0, hang: false, onSkull: false, fling: false, slip: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0, held: false, ring: null, len: 0, free: false, rise: 0, top: 0, next: null });
  G.check = L.CHECK.length - 1; G.phase = 'play'; G.en = []; delete G.s.last; delete G.s.wet; delete G.s.tie; as.reset();
  // The two rings that bear weight have borne it (the ledge out, the slab up), the closet's door standing: the new ground.
  delete G.half?.weights; (G.half ||= {}).weights = { hall: 1, bats: 1, tended: true };
  for (const s of G.solids) if (s.weight) s.off = s.weight === 'bats'; else if (s.privy) s.off = false;
}
const tick = k => { step(G, { ...KEYS, ...as(k) }); G.en = []; return !G.p.dead; };
const side = (d, k) => ({ l: d < 0, r: d > 0, ...k });
const still = () => G.p.ground && Math.abs(G.p.vx) < .01 && G.s.st !== 'bite';
// Lets go of everything and waits until he stands.
function settle(to, n = 200) {
  for (let i = 0; i < n; i++) { if (!tick({})) return; if (i > 2 && still()) return to.push([G.p.x, G.p.y]); }
}

function walks(x, y, to) {
  for (const d of [-1, 1]) {
    for (const n of [30]) { clean(x, y); for (let i = 0; i < n; i++) if (!tick(side(d))) break; if (!G.p.dead) settle(to); }
    // Off the edge and back in under it: walking, or creeping there.
    for (const creep of [false, true]) {
      clean(x, y); let i = 0;
      while (i++ < 160 && G.p.ground && tick(creep && (G.p.vx * d > .5) ? {} : side(d)));
      if (G.p.ground || G.p.dead) continue;
      for (i = 0; i < 90 && !G.p.ground; i++) if (!tick(side(-d))) break;
      if (!G.p.dead) settle(to);
    }
  }
  for (const d of [-1, 0, 1]) for (const run of d ? [0, 14] : [0]) for (const hold of d ? [10, 60] : [0]) {
    clean(x, y);
    for (let i = 0; i < 200; i++) {
      if (!tick(side(i < run + hold ? d : 0, { jump: i >= run && i < run + 40 }))) break;
      if (i > run + 2 && still()) { to.push([G.p.x, G.p.y]); break; }
    }
  }
}

// Throws at a ring and, if it bites, goes on in one of several ways.
function rings(x, y, to) {
  for (const ring of L.RINGS) {
    if (Math.hypot(ring.x - x, ring.y - y - 1.3) > 9 || ring.y < y - 2) continue;
    const face = Math.sign(ring.x - x) || 1;
    for (const u of ring.y - y > 3 ? [true, false] : [false]) {
      const bite = () => {
        clean(x, y, face);
        for (let i = 0; i < 45; i++) { if (!tick({ u, throw: true })) return false; if (G.s.st === 'bite') return G.s.ring === ring; }
        return false;
      };
      if (!bite()) continue;
      // Up onto the skull, then off it to either side.
      for (const d of [-1, 0, 1]) {
        if (!bite()) break;
        for (let i = 0; i < 200 && !G.p.onSkull && tick({ u: i > 1, throw: true }); i++);
        if (!G.p.onSkull) break;
        for (let i = 0; i < 60; i++) if (!tick(side(i < 40 ? d : 0, { jump: i < 30, throw: true }))) break;
        if (!G.p.dead) settle(to);
      }
      // Across: pumping towards a side, shortened or not, and off with a leap at one of several moments.
      for (const d of [-1, 1]) for (const short of [0, 30]) for (const at of [28, 46]) {
        if (!bite()) break;
        let ok = true;
        for (let i = 0; i < at && ok; i++) ok = tick(side(G.p.hang && Math.abs(G.p.vx) > .5 ? Math.sign(G.p.vx) : d, { u: i > 1 && i < short, throw: true }));
        for (let i = 0; i < 70 && ok; i++) ok = tick(side(d, { jump: i < 30, throw: i < 1 }));
        if (ok) settle(to);
      }
    }
  }
}

export function expand(x, y) {
  // The dark below the cemetery has a search of its own (flood-below.mjs).
  if (stretchAt(L, { x, y })) return { to: [], done: true };
  const down = y < vault.y, on = under(x, y);
  // On the ground of the cemetery: out, and no business of this search.
  if (!ground && !down && (on?.kind === 'earth' || on?.kind === 'stone')) return { to: [], done: true };
  const to = [];
  walks(x, y, to); rings(x, y, to);
  if (airOf(import.meta.url)) wander(x, y, to, { G, as, clean, tick, settle });
  return { to, done: down ? home(x, y) : ground && (on?.kind === 'earth' || on?.kind === 'stone') };
}
