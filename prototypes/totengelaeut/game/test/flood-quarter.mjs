// The whole quarter with the chain, for flood.mjs: every place one gets to from the front door, what is picked up and found
// on the way, and whether the exit can still be reached from there. Real rules and real level, but nobody lives in it (no
// foes, no hearse, no procession) and the crumbling steps hold still. The query of the address names the variant:
// ?open the hatch and the folding ruler already found, ?shut not yet, ?peg open with the clothes pegs, ?boot open with the
// iron boot from the cemetery. The break room under the bridge is among the places reached, so the way out of it is judged
// with all the others.
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, sync } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { CHAIN } from '../src/sim/chain.js';
import { grip } from '../src/sim/grip.js';
import { hand, wayOf } from './flood-hand.mjs';
import { airOf, wander } from './flood-air.mjs';

// ?way=1 flies it with the trainer's way 1.
const variant = new URL(import.meta.url).search.slice(1).split('&')[0].replace(/^way=.*/, '') || 'open';
// Splint counts as buried, so that her arena stays quiet. The two flats under the gaps (flats.js) count as opened in every
// variant: whoever falls into a shut one waits for those who live there, which flood-flats.mjs looks at.
const EGGS = ['toll', 'splint', 'collector', 'wake', ...(variant === 'shut' ? [] : ['hatch', 'ruler'])], PERKS = variant === 'peg' || variant === 'boot' ? [variant] : [];
const L = { ...LEVELS.quarter, SPAWN: [], CROSSINGS: [], FORM: null, COINS: [] }, KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const keep = { ...newKeep(), area: 'quarter', chain: true, eggs: [...EGGS], perks: [...PERKS] };
const G = create({ area: L, keep, grip: grip(wayOf(import.meta.url)) }), as = hand(G);
G.crumbles = [];
// Only the masonry and the coins near a place are looked at, which changes nothing: from one place nothing gets 40 far.
const SOLIDS = G.solids, FAR = 40;

export const starts = () => [[L.CHECK[0].x, L.CHECK[0].y]];
export const cell = (x, y) => `${Math.round(x)},${Math.round(y * 10)}`;

let got = null, out = false;
const sgn = v => (v < 0 ? -1 : 1), side = (d, k) => ({ l: d < 0, r: d > 0, ...k });
function clean(x, y, f = 1) {
  for (const k of ['coins', 'teeth', 'goods', 'given']) keep[k].length = 0;
  keep.eggs.splice(0, keep.eggs.length, ...EGGS); keep.perks.splice(0, keep.perks.length, ...PERKS);
  delete G.tally; delete G.visit; delete G.grave; delete G.flat; delete G.below;
  G.solids = SOLIDS.filter(s => s.x1 > x - FAR && s.x0 < x + FAR); sync(G);
  L.COINS.length = 0; for (const c of LEVELS.quarter.COINS) if (Math.abs(c.x - x) < FAR) L.COINS.push(c);
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, f, ground: true, on: null, coyote: 0, buf: 0, jHeld: false, tHeld: false, inv: 9, dead: 0, build: 0, freeze: 0, thr: 0, hang: false, onSkull: false, fling: false, slip: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0, held: false, ring: null, len: 0, free: false, rise: 0, top: 0, next: null });
  G.phase = 'play'; G.check = -1; delete G.s.last; delete G.s.wet; delete G.s.tie; as.reset();
}
function tick(k) {
  step(G, { ...KEYS, ...as(k) });
  for (const e of G.ev) {
    if (e.type === 'coin' || e.type === 'tooth' || e.type === 'good' || e.type === 'egg' || e.type === 'plea') got.add(`${e.type}:${e.id}`);
    else if (e.type === 'check') got.add(`check:${L.CHECK[e.i].name}`);
    else if (e.type === 'end') { got.add('exit'); out = true; }
  }
  return !G.p.dead;
}
const still = () => G.p.ground && Math.abs(G.p.vx) < .01 && G.s.st !== 'bite';
// Lets go of everything and waits until he stands.
function settle(to, n = 200) { for (let i = 0; i < n; i++) { if (!tick({})) return; if (i > 2 && still()) return to.push([G.p.x, G.p.y]); } }

function walks(x, y, to) {
  for (const d of [-1, 1]) {
    clean(x, y); for (let i = 0; i < 30; i++) if (!tick(side(d))) break; if (!G.p.dead) settle(to);
    // Off the edge and back in under it: walking, or creeping there.
    for (const creep of [false, true]) {
      // Against a wall he gets no further: no need to push on.
      clean(x, y); let i = 0, was = x - d; while (i++ < 160 && G.p.ground && (i % 20 || Math.abs(G.p.x - was) > .02) && tick(creep && G.p.vx * d > .5 ? {} : side(d))) if (i % 20 === 0) was = G.p.x;
      if (G.p.ground || G.p.dead) continue;
      for (i = 0; i < 90 && !G.p.ground; i++) if (!tick(side(-d))) break; if (!G.p.dead) settle(to);
    }
  }
  for (const d of [-1, 0, 1]) for (const run of d ? [0, 6, 10, 14, 19] : [0]) for (const hold of d ? [10, 24, 60] : [0]) {
    clean(x, y); for (let i = 0; i < 200; i++) { if (!tick(side(i < run + hold ? d : 0, { jump: i >= run && i < run + 40 }))) break; if (i > run + 2 && still()) { to.push([G.p.x, G.p.y]); break; } }
  }
}

const up = () => { for (let i = 0; i < 200 && !G.p.onSkull && tick({ u: i > 1, throw: true }); i++); return G.p.onSkull; };
// Along a list of rings: the first from the floor, each next one by a jump off the skull and a low kick.
function along(x, y, path) {
  const f = sgn(path[0].x - x);
  for (const aim of [{ u: true }, {}]) {
    clean(x, y, f); for (let i = 0; i < 45 && G.s.st !== 'bite'; i++) if (!tick({ ...aim, throw: true })) return false;
    if (G.s.st !== 'bite' || G.s.ring.id !== path[0].id) continue;
    if (!up()) return false;
    for (const r of path.slice(1)) {
      const d = sgn(r.x - G.p.x); let ok = false;
      for (let i = 0; i < 14; i++) if (!tick(side(d, { jump: true, throw: i < 3 }))) return false;
      for (let i = 0; i < 90 && !(ok = G.s.st === 'bite' && G.s.ring.id === r.id); i++) if (!tick(side(d, { d: r.y < G.p.y + 3, u: r.y >= G.p.y + 3, throw: true }))) return false;
      if (!ok || !up()) return false;
    }
    return true;
  }
  return false;
}
function rings(x, y, to) {
  for (const a of L.RINGS) {
    if (Math.hypot(a.x - x, a.y - y - 1.3) > CHAIN.max + 1 || a.y < y - 2) continue;
    const paths = [[a]];
    for (const p of paths) {
      if (p.length > 3) break;
      if (!along(x, y, p)) { p.bad = true; continue; }
      for (const b of L.RINGS) if (!p.includes(b) && Math.abs(b.x - p.at(-1).x) < 12 && Math.abs(b.y - p.at(-1).y) < 6) paths.push([...p, b]);
    }
    // Off the skull: to either side, or straight up.
    for (const p of paths) if (!p.bad) for (const [d, n] of [[-1, 12], [-1, 20], [-1, 40], [0, 0], [1, 12], [1, 20], [1, 40]]) {
      if (!along(x, y, p)) break;
      for (let i = 0; i < 60; i++) if (!tick(side(i < n ? d : 0, { jump: i < 30, throw: i < 3 }))) break;
      if (!G.p.dead) settle(to);
    }
    // Across: pumping towards a side, shortened or not, and off with a leap at one of several moments.
    for (const d of [-1, 1]) for (const short of [0, 30]) for (const at of [28, 46]) {
      clean(x, y, sgn(a.x - x)); let ok = false;
      for (let i = 0; i < 45 && !ok; i++) { if (!tick({ u: a.y - y > 3, throw: true })) break; ok = G.s.st === 'bite'; }
      if (!ok || G.s.ring.id !== a.id) break;
      for (let i = 0; i < at && ok; i++) ok = tick(side(G.p.hang && Math.abs(G.p.vx) > .5 ? sgn(G.p.vx) : d, { u: i > 1 && i < short, throw: true }));
      for (let i = 0; i < 70 && ok; i++) ok = tick(side(d, { jump: i < 30, throw: i < 1 }));
      if (ok) settle(to);
    }
  }
}

// A ring hardly above the feet, or below them: off the edge towards it, hopping at the last moment or not, the head thrown in
// the fall, up onto it and off to a side. That is the way into the break room.
function falls(x, y, to) {
  for (const a of L.RINGS) {
    if (a.y > y + 1 || y - a.y > 6 || Math.abs(a.x - x) > 8) continue;
    const d = sgn(a.x - x);
    for (const hop of [false, true]) for (const wait of [4, 16, 30]) for (const aim of [{}, { d: true }]) {
      const bite = () => {
        clean(x, y, d); const on = SOLIDS.find(o => !o.off && Math.abs(o.y1 - y) < .01 && x + .3 > o.x0 && x - .3 < o.x1), edge = on && (d > 0 ? on.x1 : on.x0);
        let i = 0; while (i++ < 120 && G.p.ground) tick(side(d, { jump: hop && (edge - G.p.x) * d < .4 }));
        if (G.p.ground || G.p.dead || Math.abs(G.p.x - a.x) > 8) return false;
        for (i = 0; i < wait; i++) if (!tick({})) return false;
        for (i = 0; i < 60 && !G.p.dead && G.s.st !== 'bite'; i++) tick({ ...aim, throw: true });
        return !G.p.dead && G.s.st === 'bite';
      };
      for (const off of [d, -d, 0]) {
        if (!bite() || !up()) break;
        for (let i = 0; i < 90; i++) if (!tick(side(i < 60 ? off : 0, { jump: i < 20, throw: i < 3 }))) break;
        if (!G.p.dead) settle(to);
      }
    }
  }
}

// What a thrown head has to hit (the delivery flap's counterweight, the ruler): one throw of each kind at it.
function hits(x, y) {
  for (const e of L.EGGS) if (e.k === 'hit' && Math.abs(e.x - x) < 10 && Math.abs(e.y - y) < 6) for (const aim of [{}, { u: true }, { d: true }]) {
    clean(x, y, sgn(e.x - x));
    for (let i = 0; i < 60; i++) if (!tick(i < 2 ? { ...aim, throw: true } : {})) break;
  }
}

export function expand(x, y) {
  const to = []; got = new Set(); out = false;
  walks(x, y, to); rings(x, y, to); falls(x, y, to); hits(x, y);
  if (airOf(import.meta.url)) wander(x, y, to, { G, as, clean, tick, settle });
  return { to, done: out, got: [...got] };
}
