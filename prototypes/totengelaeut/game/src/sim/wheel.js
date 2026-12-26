// The Great Rosette: wheels that carry rings, a quarter turn at a time, and the teeth that stand still in their way.
// Where a wheel stands is a function of the clock alone, like the coffin lifts. G.rings is there only in a level with wheels:
// its own rings and those on the wheels, moved every tick; a level's data is shared and never changes.
import { DT, sgn, hitBox, move } from './core.js';

export const WHEEL = { rest: 1.5, move: 3, n: 4 };
// How far the wheel has turned at time t, in quarters; `left`: how long it still stands (0 while it turns).
export function turned(w, t) {
  const { rest, move: m } = { ...WHEEL, ...w }, c = t + (w.phase ?? 0), k = Math.floor(c / (rest + m)), r = c - k * (rest + m), u = r < rest ? 0 : (r - rest) / m;
  return { q: k + u * u * (3 - 2 * u), left: r < rest ? rest - r : 0 };
}
export function spoke(w, k, t) { const a = Math.PI / 2 * (k - (w.dir ?? 1) * turned(w, t).q); return { x: w.x + w.r * Math.cos(a), y: w.y + w.r * Math.sin(a) }; }

export function hang(G) { // called by create()
  if (!G.L.WHEELS?.length) return;
  const on = G.L.WHEELS.flatMap(w => Array.from({ length: w.n ?? WHEEL.n }, (_, k) => ({ id: `${w.id}-${k}`, wheel: w, k, reach: w.reach ?? .9, ...spoke(w, k, G.t) })));
  Object.defineProperty(G, 'rings', { value: [...G.L.RINGS, ...on] });
}

// Before the hero moves. A biting skull goes with its ring and takes along whoever hangs on it or stands on it, so that he
// neither swings nor slips; masonry in his way holds him back and the chain does the rest (chain.js).
export function wheels(G) {
  if (!G.rings) return;
  const p = G.p, s = G.s;
  for (const r of G.rings) if (r.wheel) {
    const at = spoke(r.wheel, r.k, G.t), dx = at.x - r.x, dy = at.y - r.y; r.x = at.x; r.y = at.y;
    if (s.st !== 'bite' || s.ring !== r || (!dx && !dy)) continue;
    s.x = r.x; s.y = r.y;
    if (p.dead || !(p.hang || s.free)) continue;
    const b = { x: p.x, y: p.y, w: p.w, h: p.h, vx: dx / DT, vy: dy / DT }, on = p.onSkull;
    move(G, b, DT); p.x = b.x; p.y = b.y; if (on) p.base = p.y;
  }
}

// Teeth and bars that hurt from every side. They stand still and glow by themselves.
export function teeth(G, hurt) {
  const p = G.p;
  if (!p.dead) for (const t of G.L.TEETH ?? []) if (hitBox(p, t.x0, t.x1, t.y0, t.y1)) return hurt(G, sgn(p.x - (t.x0 + t.x1) / 2));
}
