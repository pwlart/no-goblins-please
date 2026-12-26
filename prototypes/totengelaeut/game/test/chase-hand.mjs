// A scripted player for the chase (from the plan's chaser.mjs and the few functions of play.mjs it needs): generators of keys,
// every press that matters up to hand.late ticks late.
import { floorAt } from '../src/sim/core.js';

export const sgn = v => (v < 0 ? -1 : 1), K = o => ({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...o }), side = (d, o) => K({ l: d < 0, r: d > 0, ...o });
let mul = 1; export const rand = () => { mul = Math.imul(mul ^ mul >>> 15, 1 | mul) + 0x6D2B79F5 | 0; return ((mul ^ mul >>> 14) >>> 0) / 4294967296; };
export const seed = n => { mul = n * 7919 + 1; }, hand = { late: 0 }, late = () => Math.round(rand() * hand.late);

// Masonry ahead or a gap: time to jump.
export const hop = (G, d = G.p.f) => { const p = G.p, x = p.x + d * .9; return p.ground && (floorAt(G, p.x + d * .8, p.y) < p.y - 1.2 || G.solids.some(s => !s.off && !['ledge', 'ceil', 'void'].includes(s.kind) && x > s.x0 && x < s.x1 && s.y1 > p.y + .2 && s.y1 < p.y + 2.5 && s.y0 < p.y + 1)); };

// Walks: keys for direction d, the jump pressed anew at what is in the way and held long enough to clear it.
export function legs() { let hold = 0; return (G, d, o) => { if (hop(G, d)) hold = 24; return side(d, { jump: hold-- > 0 && (G.p.ground ? !G.p.jHeld : true), ...o }); }; }

// From in front of the plinth to the head back on. Returns nothing when done, else what went wrong.
export function* chaser(G) {
  let wait = 0, way = 1; const walk = legs(), go = (d, o) => walk(G, d, o);
  for (let n = 0; n < 60 * 240; n++) {
    const c = G.chase, p = G.p; if (G.keep.eggs.includes('chase')) { while (G.s.st !== 'home') yield K(); return; }
    if (!c) { yield go(1); continue; }
    const x = wait-- <= 0 && !p.tHeld;
    if (c.r === 1) {
      if (c.st === 'roll') { yield go(1); continue; }
      const dx = c.nib.x - p.x; if (!c.hen && Math.abs(dx) < 8.5 && c.nib.inv <= 0 && x && p.f === sgn(dx)) { wait = 20 + late(); yield go(sgn(dx), { throw: true }); continue; }
      yield go(Math.abs(dx) < .5 ? 0 : sgn(dx));
    } else if (c.r === 2) {
      if (c.st !== 'hide') { yield c.st === 'end' ? go(p.x < 342 || c.open ? 1 : 0) : K(); continue; }
      const at = G.L.CHASE.spots[c.spot];
      if (c.known > 0) { for (let i = 4 + late(); i > 0; i--) yield K(); const spot = c.spot; yield* reach(G, at, () => G.chase !== c || c.st !== 'hide' || c.spot !== spot); continue; }
      // He does not know where: throws while he walks to and fro on the floor.
      if (p.x > 363) way = -1; if (p.x < 346) way = 1; const now = !c.hen && x; if (now) wait = late(); yield go(way, { throw: now });
    } else {
      const P = G.L.CHASE.press; if (c.st !== 'run') { yield K(); continue; }
      const post = P.x0 - 5; if (Math.abs(p.x - post) > .8) { yield go(sgn(post - p.x)); continue; }
      if (p.f < 0) { yield side(1); continue; }
      if (!c.hen && !c.press.on && x) { wait = late(); yield K({ throw: true }); continue; }
      yield side(G.p.on?.belt && p.x > post ? -1 : 0);
    }
  }
  return `chase too long, round ${G.chase?.r} ${G.chase?.st}`;
}
// Up to a place on a shelf, from board to board.
const UP = { '345.5,17.9': [{ x0: 349, x1: 352, y: 16.1 }, { x0: 344, x1: 347.5, y: 17.9 }], '350.5,16.1': [{ x0: 349, x1: 352, y: 16.1 }], '356,17.9': [{ x0: 359, x1: 362, y: 16.1 }, { x0: 354.5, x1: 357.5, y: 17.9 }], '360.5,16.1': [{ x0: 359, x1: 362, y: 16.1 }] };
export function* reach(G, at, over = () => false) {
  const all = UP[`${at.x},${at.y}`] ?? []; let list = [...all]; for (let i = 0; list.length && i < 400 && !over();) {
    if (G.p.ground && G.p.y < 15) list = [...all];
    const f = list[0], p = G.p; if (p.ground && Math.abs(p.y - f.y) < .05 && p.x > f.x0 - .3 && p.x < f.x1 + .3) { list.shift(); continue; } if (p.ground && list[1] && Math.abs(p.y - list[1].y) < .05) { list.shift(); continue; }
    const to = Math.max(f.x0 + .5, Math.min(f.x1 - .5, p.x)), away = to - p.x; yield side(Math.abs(away) < .1 ? 0 : sgn(away), { jump: Math.abs(away) < 2.4 && (p.ground ? !p.jHeld : p.vy > 0) }); i++; }
  for (let i = 0; i < 300 && !over(); i++) { const dx = at.x - G.p.x; yield side(Math.abs(dx) < .4 ? 0 : sgn(dx)); }
}
