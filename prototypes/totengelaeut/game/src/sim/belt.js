// Belts: masonry whose top runs along at `belt` units a second (right is positive). It carries whoever stands on it and what
// rolls on it, and it always does so through move(), so a belt pushes against a wall but never into it. Leaving it, he keeps
// nothing of it: a jump off a belt is as long as any other.
import { DT, move } from './core.js';

// With the hobnails (perk `nails`) a belt that runs against him has half its strength.
export const pull = (G, want = 0) => { const v = G.p.on?.belt ?? 0; return v && want && want * v < 0 && G.keep.perks.includes('nails') ? v / 2 : v; };

export function slide(G, b, v) {
  if (!v) return;
  const o = { x: b.x, y: b.y, w: b.w, h: b.h, vx: v, vy: 0 }; move(G, o, DT); b.x = o.x;
}
// Before the hero moves by himself. A dead one lies still.
export function belts(G, inp) {
  const p = G.p;
  if (p.ground && p.on?.belt) slide(G, p, pull(G, (inp.r ? 1 : 0) - (inp.l ? 1 : 0)));
}
