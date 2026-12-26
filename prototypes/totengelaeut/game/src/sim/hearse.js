// The funeral that does not stop: a hearse crosses the street. It is heard first, then its stretch of the street is deadly
// for a moment. CROSSINGS: x: the place that calls it when he passes it going right, once per life; x0 to x1: the stretch;
// y: the floor there; warn, live: seconds.
// G.cross: null, or { i, t }: which one is under way and for how long. G.crossed, one for each: 0 he has not been on the
// near side of x yet, 1 he has, 2 it has come.
import { DT, sgn, emit, hitBox } from './core.js';
import { hurt } from './sim.js';

// How high above the floor it reaches.
export const HEARSE = { top: 4 };

// With every new life. Only a level with a crossing has the two fields.
export function unhitch(G) {
  if (G.L.CROSSINGS.length) Object.assign(G, { cross: null, crossed: G.L.CROSSINGS.map(() => 0) });
}

export function hearse(G) {
  const p = G.p, list = G.L.CROSSINGS;
  if (!list.length) return;
  const mid = c => (c.x0 + c.x1) / 2;
  list.forEach((c, i) => {
    if (p.x <= c.x) G.crossed[i] ||= 1;
    else if (G.crossed[i] === 1 && !G.cross && !p.dead) { G.crossed[i] = 2; G.cross = { i, t: 0 }; emit(G, 'hooves', mid(c), c.y, { i }); }
  });
  const k = G.cross;
  if (!k) return;
  const c = list[k.i], was = k.t;
  k.t += DT;
  if (k.t < c.warn) return;
  if (was < c.warn) emit(G, 'cross', mid(c), c.y, { i: k.i });
  if (hitBox(p, c.x0, c.x1, c.y, c.y + HEARSE.top)) hurt(G, sgn(p.x - mid(c)));
  if (k.t >= c.warn + c.live) G.cross = null;
}
