// The roofs: a bonus above the clouds. Tiles carry Klapper alone; with his head on he goes through them. Chimneys carry
// both. A fall costs nothing but the way back to the last chimney. Numbers: TILE here, places: ROOFTOPS in levels/secrets.js.
// A tile keeps how long it is still broken (gone). Half done, in G.half, never saved: roof { x, y the last chimney, t, falls,
// h on tiles with the head on, low holding down, paid }, there only while he is up there, and basket { t, sent }.
import { DT, emit } from './core.js';
import { put } from './office.js';
import { gild } from './cabin.js';

// bear: seconds a tile bears him with his head on. back: when a broken one is whole again. deep: how far below the last chimney
// the shroud hangs. wait: so long he stands in a basket before it goes. hit: a landing faster than this with the head on breaks a tile at once.
// down: so long he holds down on a chimney to be let down again. Nobody has to finish the roofs to get off them.
export const TILE = { bear: .35, back: 2.5, deep: 5, wait: .8, hit: 5, down: 1.2 };
const heal = G => { for (const s of G.solids) if (s.tile) { delete s.gone; s.off = false; } };

// Whoever stands still in one with his head on is taken to the other; set down, he has to step off before it takes him again.
function baskets(G, list, inp) {
  const p = G.p, i = p.ground ? list.findIndex(b => Math.abs(p.x - b.x) < .7 && Math.abs(p.y - b.y) < .1) : -1;
  if (i < 0) { if (G.half) delete G.half.basket; return; }
  const b = ((G.half ||= {}).basket ||= { t: 0 }); if (b.sent) return;
  b.t = Math.abs(p.vx) < .05 && G.s.st === 'home' && !inp.jump && !inp.throw && G.phase === 'play' ? b.t + DT : 0;
  if (b.t < TILE.wait) return;
  const to = list[list[i].to]; put(G, to.x, to.y, to.x < 150 ? 1 : p.f); G.half.basket = { t: 0, sent: true }; emit(G, 'basket', to.x, to.y, { from: i });
}

export function roofs(G, inp) {
  const F = G.L.ROOFTOPS, p = G.p, s = G.s, z = F.zone;
  if (p.dead) return forgetRoofs(G);
  if (!(p.x > z.x0 && p.x < z.x1 && p.y > z.y0 && p.y < z.y1)) { if (G.half?.roof) { delete G.half.roof; heal(G); } return baskets(G, F.baskets, inp); }
  const r = ((G.half ||= {}).roof ||= { x: F.baskets[1].x, y: F.baskets[1].y, t: 0, falls: 0 }), on = p.ground ? p.on : null, land = G.ev.find(e => e.type === 'land'); r.t += DT;
  // The time with the head on counts over all tiles, or he could run across; without the head, or on a chimney, it starts anew.
  if (r.h && (s.st !== 'home' || on && !on.tile)) delete r.h;
  if (on && !on.tile) { r.x = Math.max(on.x0 + .5, Math.min(on.x1 - .5, p.x)); r.y = on.y1; }
  for (const o of G.solids) if (o.tile) {
    if (o.gone > 0) { o.gone -= DT; if (o.gone <= 0) { delete o.gone; o.off = false; } continue; }
    if (o !== on || s.st !== 'home') continue;
    if (!r.h) emit(G, 'crunch', p.x, p.y);
    r.h = (r.h || 0) + DT;
    // Whoever comes down on it with his head on goes straight through, so that it cannot be crossed by hopping.
    if (r.h < TILE.bear && !(land && land.v > TILE.hit)) continue;
    delete r.h; o.gone = TILE.back; o.off = true; p.ground = false; p.on = null; p.coyote = p.buf = 0; emit(G, 'tile', (o.x0 + o.x1) / 2, o.y1);
  }
  if (p.y < r.y - TILE.deep) { r.falls++; put(G, r.x, r.y); p.freeze = .35; heal(G); emit(G, 'shroud', r.x, r.y, { n: r.falls }); }
  r.low = on && !on.tile && inp.d && Math.abs(p.vx) < .05 ? (r.low || 0) + DT : 0;
  if (r.low >= TILE.down) { const b = F.baskets[0]; delete G.half.roof; heal(G); put(G, b.x, b.y); G.half.basket = { t: 0, sent: true }; return emit(G, 'basket', b.x, b.y, { given: true }); }
  // The wage is paid every time.
  if (on && !r.paid && Math.hypot(p.x - F.wage.x, p.y - F.wage.y) < 1.2) { r.paid = true; if (p.armour < 2) gild(G); emit(G, 'wage', p.x, p.y, { t: r.t, falls: r.falls }); }
  baskets(G, F.baskets, inp);
}

export function forgetRoofs(G) {
  if (!G.L.ROOFTOPS) return;
  if (G.half) { delete G.half.roof; delete G.half.basket; }
  heal(G);
}
