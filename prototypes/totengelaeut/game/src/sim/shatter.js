// The fifth encore. Every blow after the first that rings outside the fight is a step, paid, free or golden: 0 to 4, each a third
// higher. The fifth brings the bell down, and while it is down there is no bell: no blow, no price, no question (bill.js).
// G.half.peal { n } counts the steps; from the fall on it is { n: 5, t, given }, t the seconds since the yoke gave way. It is gone
// with a new life, a new visit, the test mode and when he is farther than SHATTER.far from the tower; then a cheaper bell hangs
// there (cheap), good for all the old one did. The splinter (egg shatter) is left at his feet, once. Same law as sim.js.
import { DT, emit } from './core.js';
import { has, find } from './secrets.js';

// hit, town, souls, gift: seconds after the fifth blow. The splinter waits for his feet to stand, not past end.
export const SHATTER = { steps: 5, hit: 1, town: 2.6, souls: 4, gift: 7.2, end: 9, far: 40 };
export const reached = G => G.half?.peal?.n ?? 0;
export const fallen = G => G.half?.peal?.t !== undefined;
export const cheap = G => has(G, 'shatter') && !fallen(G);

// A blow that rings (bill.js, bailiff.js). The event carries its step n. In the fight it sounds the step reached and counts nothing.
export function peal(G, b, how) {
  if (how.fight) return emit(G, 'encore', b.x, b.y, { ...how, n: Math.max(0, reached(G) - 1) });
  const p = ((G.half ||= {}).peal ||= { n: 0 });
  emit(G, 'encore', b.x, b.y, { ...how, n: p.n });
  if (++p.n >= SHATTER.steps) { p.t = 0; emit(G, 'shatter', b.x, b.y); }
}

function tribute(G, p) {
  p.given = true; const { x, y } = G.p;
  find(G, 'shatter', x, y); emit(G, 'tribute', x, y);
}

export function shatter(G) {
  const p = G.half?.peal; if (!p || G.p.dead) return;
  const b = G.L.MARKS.bell, off = Math.hypot(G.p.x - b.x, G.p.y - b.y) > SHATTER.far;
  if (p.t !== undefined) {
    const was = p.t; p.t += DT;
    for (const [type, at] of [['bellcrash', SHATTER.hit], ['towncall', SHATTER.town], ['soulrise', SHATTER.souls]]) if (was < at && p.t >= at && !off) emit(G, type, b.x, b.y);
    if (!p.given && (off || p.t >= SHATTER.gift && (G.p.ground || p.t >= SHATTER.end))) tribute(G, p);
  }
  if (!off) return;
  delete G.half.peal; if (!Object.keys(G.half).length) delete G.half;
}
