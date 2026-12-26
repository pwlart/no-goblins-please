// Hesitant play over the whole works: a way in taps of 50-400 ms (now and then a long one) with looks of up to 3 s between
// them, jumps, throws, kicks and rides left hanging. After every tick: nowhere in masonry. Not a test itself.
import { step, drive, K } from './works-hand.mjs';
import * as chase from './chase-hand.mjs';
import { startAt } from '../src/sim/spot.js';
import { trialKeep } from '../src/sim/keep.js';
import { oneWay } from '../src/sim/core.js';
import { LEVELS } from '../src/sim/levels/index.js';

const L = LEVELS.works;
export const rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// Every checkpoint and what lies between them.
export const STARTS = [...L.CHECK.map(c => [c.x, c.y]), [30, 0], [44, 0], [48, -3.4], [56, 0], [90, 0], [132, 0], [152, 10], [184, 14], [188, 14], [205, 30.2], [220, 14], [240, 14], [270, 14], [300, 14], [326, 14], [336, 14], [352, 14], [366, 14], [400, 14], [430, 14], [447, 14], [461, 14], [471, 14]];

const masonry = G => G.solids.find(s => !s.off && !oneWay(s) && Math.min(G.p.x + G.p.w - s.x0, s.x1 - G.p.x + G.p.w, G.p.y + G.p.h - s.y0, s.y1 - G.p.y) > .02);

// Returns { inside: ticks in masonry, why: what went wrong first, stood: places he stood at, G }.
export function wander([x, y], seed, ticks = 2400) {
  const r = rng(seed * 977 + Math.round(x * 10) + 1), G = startAt({ x, y }, 'works', trialKeep(L)), stood = [];
  let go = 0, look = 20, keys = {}, ride = 0, inside = 0, why = null;
  for (let n = 0; n < ticks && G.phase === 'play'; n++) {
    if (go > 0) go--; else if (look > 0) look--; else {
      go = r() < .12 ? 60 + r() * 120 : 3 + r() * 21; look = r() < .5 ? 18 + r() * 162 : r() * 12;
      const d = r(); keys = { l: d < .35, r: d >= .35 && d < .9, u: r() < .3, d: r() < .1, jump: r() < .45, throw: r() < .35 };
    }
    const was = G.s.st;
    let inp = go > 0 ? keys : {};
    if (ride > 0) { ride--; inp = { ...inp, throw: true }; }
    step(G, K(inp));
    if (G.s.st === 'bite' && was !== 'bite') ride = r() * 500;
    const s = masonry(G); if (s) { inside++; why ||= `tick ${n}: in a ${s.kind} at ${s.x0}, he at ${G.p.x.toFixed(2)},${G.p.y.toFixed(2)}`; }
    const p = G.p; if (![p.x, p.y, p.vx, p.vy, G.s.x, G.s.y].every(Number.isFinite)) why ||= `tick ${n}: not a number`;
    if (p.x < -4.01 || p.x > 478.01 || p.y < L.deathY - 1 || p.y > 42) why ||= `tick ${n}: out of the level at ${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    if (p.ground && !p.onSkull && !p.dead && !G.chase && n % 30 === 0) stood.push([p.x, p.y]);
  }
  return { inside, why, stood, G };
}

// A chase left standing by all that must still be winnable from where it left him. null, or what went wrong.
export function goesOn(G, seed) {
  if (!G.chase) return null;
  chase.seed(seed); chase.hand.late = 0;
  const hand = chase.chaser(G), r = drive(G, hand, 300);
  return G.keep.eggs.includes('chase') ? null : `stuck in round ${G.chase?.r} (${G.chase?.st}) at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}: ${r.why}`;
}
