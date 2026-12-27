// How often the last window is found by somebody who does not think of it: one ride up the tower each, throwing in every way
// that comes to mind, beginning 0 to 3 s after he has boarded. Blows do not count here, or the ride would often end before
// the window. node test/blinds-chance.mjs [rides]
import { pathToFileURL } from 'node:url';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';

let dice = 1;
const rand = () => { dice = Math.imul(dice ^ dice >>> 15, 1 | dice) + 0x6D2B79F5 | 0; return ((dice ^ dice >>> 14) >>> 0) / 4294967296; };
const side = (d, o) => ({ l: d < 0, r: d > 0, u: false, d: false, jump: false, throw: false, ...o });
const free = G => !G.p.tHeld && G.s.st === 'home';
// every: seconds between two wishes to throw, on average. up: how often he aims up.
const now = up => G => free(G) && { u: rand() < up }, some = (every, up) => G => rand() < 1 / 60 / every && !G.p.tHeld && { u: rand() < up };
export const WAYS = { 'whenever he can, flat': now(0), 'whenever he can, up': now(1), 'whenever he can, any way': now(1 / 3), 'every .5 s or so, any way': some(.5, 1 / 3), 'every 1 s or so, any way': some(1, 1 / 3), 'every 2 s or so, any way': some(2, 1 / 3), 'every 1 s or so, only up': some(1, 1), 'every 2 s or so, only up': some(2, 1) };

export function ride(way, n, chain = false) {
  dice = n * 7919 + 1;
  const G = create({ check: 5, keep: { ...newKeep(), chain } }), l = G.lifts.find(l => l.ride);
  Object.assign(G.p, { x: 318.5, y: 8.4, base: 8.4, vx: 0, vy: 0, build: 0, ground: true, on: null, f: 1 }); Object.assign(G.s, { st: 'home', x: 318.5, y: 9.7 });
  G.en = G.en.filter(e => e.k === 'rock');
  const from = rand() * 180; let t = 0, on = 0;
  for (; t < 60 * 30 && !G.p.dead && !G.keep.eggs.includes('blinds') && !(l.st === 'top' && on++ > 60); t++) {
    if (G.p.on !== l && l.y1 < 9) { step(G, side(G.p.x < 324.5 ? 1 : 0, { jump: G.p.x > 320 && G.p.x < 322.5 })); continue; }
    // He steps aside for the falling stones.
    const q = G.en.find(e => e.live && Math.abs(e.x - 325) < 1.6), x = q ? q.x > 325 ? 323 : 327 : 325, go = Math.abs(x - G.p.x) > .2 ? x - G.p.x : 0, k = t > from + 60 && way(G);
    G.p.inv = 1; step(G, side(go, k ? { ...k, throw: true } : {}));
  }
  return { found: G.keep.eggs.includes('blinds'), secs: t / 60 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const N = +(process.argv[2] || 100);
  for (const chain of [false, true]) for (const [name, way] of Object.entries(WAYS)) {
    let f = 0, t = 0; for (let n = 1; n <= N; n++) { const r = ride(way, n, chain); f += r.found; t += r.secs; }
    console.log(chain ? 'chain' : 'bare ', name.padEnd(28), `found ${f} of ${N} rides, ${(t / N).toFixed(0)} s a ride`);
    if (f >= N / 5) process.exitCode = 1;
  }
}
