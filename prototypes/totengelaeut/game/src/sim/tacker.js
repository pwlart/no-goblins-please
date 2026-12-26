// The Tacker of the quarter: a foot that stands where it is put, warns and shoots a nail along the floor. Nails fly level,
// high enough to clear the benches; they stop at masonry, not at ledges, pass the dead and every other foot, and go with
// the Tacker who shot them. He never moves by himself: whoever puts him into a formation sets his place from outside.
// e.act: watch -> wind (the warning) -> rest, e.at: seconds in it (below zero: so much longer until he may look up).
import { DT, sgn, emit, oneWay, hitBox } from './core.js';
import { hurt } from './sim.js';

// sight and up: how far he sees along and up or down. wind, rest: seconds. v, y, r: speed, height and half the thickness of a
// nail, range: how far it flies.
export const TACKER = { sight: 12, up: 2.6, wind: .7, rest: 1.5, v: 9, y: 1.3, r: .12, range: 14 };
// Half the length of a nail, how far ahead of him it starts, how long he looks before he aims.
const HALF = .25, MUZZLE = .6, LOOK = .3;

export function tacker(G, e) {
  const p = G.p, to = act => { e.act = act; e.at = 0; };
  e.at += DT;
  if (e.act === 'watch') {
    const dx = p.x - e.x;
    e.d = sgn(dx);
    if (!p.dead && Math.abs(dx) < TACKER.sight && Math.abs(p.y - e.y) < TACKER.up && e.at > LOOK) { to('wind'); emit(G, 'tackwind', e.x, e.y + TACKER.y); }
  } else if (e.act === 'wind') {
    if (e.at < TACKER.wind) return;
    // of: his place in G.en, which only grows while one lives.
    const n = { x: e.x + e.d * MUZZLE, y: e.y + TACKER.y, d: e.d, go: 0, of: G.en.indexOf(e) };
    (G.nails ||= []).push(n); to('rest'); emit(G, 'tack', n.x, n.y, { d: n.d });
  } else if (e.at >= TACKER.rest) { to('watch'); e.at = LOOK; }
}

// A stun or a shove takes his warning from him: once over it he looks again and warns for the full time.
export const startle = e => { if (e.act === 'wind') Object.assign(e, { act: 'watch', at: LOOK }); };

// The nails fly wherever the hero is. A nail without a shooter (of) belongs to nobody and flies on.
export function nails(G) {
  if (!G.nails?.length) return;
  const p = G.p;
  G.nails = G.nails.filter(n => {
    if (n.of !== undefined && !G.en[n.of]?.live) return false;
    n.x += n.d * TACKER.v * DT; n.go += TACKER.v * DT;
    if (n.go > TACKER.range) return false;
    if (G.solids.some(s => !s.off && !oneWay(s) && n.x > s.x0 && n.x < s.x1 && n.y > s.y0 && n.y < s.y1)) { emit(G, 'nailstick', n.x, n.y, { d: n.d }); return false; }
    if (p.dead || !hitBox(p, n.x - HALF, n.x + HALF, n.y - TACKER.r, n.y + TACKER.r)) return true;
    hurt(G, n.d); return false;
  });
}
