// The cabin of the lift attendant behind its boards, and the gold that is in it. Numbers: CABIN in levels/secrets.js.
// Nothing here is ever half done: the boards are low masonry with an egg, so the iron boot breaks them and rubble() keeps
// them open (collect.js).
import { emit, hitBox } from './core.js';

// Armour with the box's second layer on it, for nothing: what hangs in the cabin, and the roofs' wage.
export function gild(G) { G.p.armour = 2; if (!G.keep.perks.includes('gold')) G.keep.perks.push('gold'); emit(G, 'gilded', G.p.x, G.p.y); }

export function cabin(G) {
  const R = G.L.CABIN.room;
  // Whoever is inside, however he got there, never finds the boards shut behind him.
  if (hitBox(G.p, R.x0, R.x1, R.y0, R.y1)) for (const w of G.solids) if (w.egg === 'boards') w.off = true;
  // What hangs there fits him. The egg is found this very tick (eggs.js).
  if (G.ev.some(e => e.type === 'egg' && e.id === 'boards')) gild(G);
}

// The test mode is off and the real keep is back: boards that only the trial has broken are whole again.
export function reboard(G) { for (const w of G.solids) if (w.off && w.low === true && w.egg && !G.keep.eggs.includes(w.egg)) w.off = false; }
