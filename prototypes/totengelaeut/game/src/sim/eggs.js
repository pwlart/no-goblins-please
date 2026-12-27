// The easter eggs of a level. step: land on the spot n times. visit: be within w of it n times. hit: the thrown head within w
// of it n times. own: found by a rule of its own (secrets.js), here only to be counted. Then the egg is noted in the keep for good, and what it gives lies at its place (collect.js).
// Same law as sim.js. The counting is in G.tally, there only once something counts.
import { emit } from './core.js';

const within = (e, o) => Math.hypot(o.x - e.x, o.y - e.y) <= e.w;
// The egg not yet found that a head at s is at, if it wants the head. For sim.js's list of what takes a throw.
export const eggAt = (G, s) => G.L.EGGS?.find(e => e.k === 'hit' && !G.keep.eggs.includes(e.id) && within(e, s));

export function eggs(G) {
  const p = G.p, s = G.s;
  if (p.dead || G.phase === 'end') return;
  for (const e of G.L.EGGS) {
    if (G.keep.eggs.includes(e.id)) continue;
    let c = G.tally?.[e.id], more;
    if (e.k === 'step') more = G.ev.some(v => v.type === 'land' && Math.abs(v.x - e.x) <= e.w && Math.abs(v.y - e.y) < .5);
    else {
      // A visit or a hit counts when it begins, not for as long as it lasts.
      const o = e.k === 'visit' ? p : e.k === 'hit' && s.st === 'fly' ? s : null, here = !!o && within(e, o);
      more = here && !c?.here;
      if (c) c.here = here;
    }
    if (!more) continue;
    c = (G.tally ||= {})[e.id] ||= { n: 0, here: true };
    if (++c.n < e.n) continue;
    delete G.tally[e.id]; G.keep.eggs.push(e.id); emit(G, 'egg', e.x, e.y, { id: e.id, gives: e.gives });
  }
}
