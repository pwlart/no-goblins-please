// Nib's stall: what hangs there is bought by hitting it with the thrown head, as at the offering box, and one throw gets one
// thing at most (G.s.paid, cleared by collect() at the next throw, so this runs after it). Same law as sim.js. The level names
// the wares (WARES: x, w their middle and half their width, hit the heights between which the head meets them; y and h are for
// the picture) and the stall itself (MARKS.stall: x0, x1, floor y).
// Whoever comes up to the stall has his skull valued, once a visit: G.visit, there only during one.
import { emit } from './core.js';
import { purse } from './collect.js';

// How high above the floor a visit begins; how far beyond the stall and above or below it one ends, so that a jump or a step
// back and forth at the edge is no new visit.
const HIGH = 3, AWAY = 1, FAR = 5;

function visit(G, m) {
  const p = G.p, mid = (m.x0 + m.x1) / 2, out = Math.abs(p.x - mid) - (m.x1 - m.x0) / 2, up = p.y - m.y;
  if (out > AWAY || Math.abs(up) > FAR) delete G.visit;
  else if (!G.visit && out <= 0 && up > -.5 && up < HIGH) {
    G.visit = true;
    // rank: how many of the wares he could pay for, each by itself.
    emit(G, 'valuation', mid, m.y, { rank: G.L.WARES.filter(w => purse(G.keep) >= w.price).length });
  }
}

// What hangs where a head at s is. What is sold out is not there any more: its empty hook stops nothing and uses up no throw.
export const wareAt = (G, s) => G.L.WARES?.find(w => !(w.id === 'cap' && G.keep.perks.includes('cap')) && Math.abs(s.x - w.x) < w.w + s.r && s.y > w.hit[0] - s.r && s.y < w.hit[1] + s.r);

// The armour is mended as often as it is broken; the nightcap is the perk `cap`, sold once, and changes only the picture.
function sell(G) {
  const p = G.p, s = G.s, k = G.keep;
  if (s.st !== 'fly' || s.paid) return;
  const w = wareAt(G, s);
  if (!w) return;
  const why = w.id === 'repair' && p.armour ? 'whole' : purse(k) < w.price ? 'poor' : null;
  if (!why) { k.spent += w.price; if (w.id === 'repair') p.armour = 1; else k.perks.push(w.id); }
  s.paid = true;
  emit(G, 'sale', w.x, w.y, why ? { id: w.id, ok: false, why } : { id: w.id, ok: true });
}

export function stall(G) {
  if (G.p.dead || G.phase === 'end') return;
  if (G.L.MARKS.stall) visit(G, G.L.MARKS.stall);
  sell(G);
}
