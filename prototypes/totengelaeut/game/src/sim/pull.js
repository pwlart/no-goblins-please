// Things hung up at a ring (L.PULLS: { id, ring, x0, x1, y0, y1, from, speed, kind }). The box is where one ends; it begins
// `from` higher and is a solid of the level all along. A pull may end as several boxes (`parts`, each with its own x0, x1, y0,
// y1 and from): one G.pulls entry a box, all under the pull's id, 'force' and 'pull' said once, 'settle' when the last rests. While it is up its ring is loaded: nobody climbs there, the head
// bites it with the chain or without it, and the hero pulls the thing loose by hand (chain.js, force()). What is down stays down over a death,
// but hangs again after a reload or a new visit to the area: no checkpoint where that would shut him in.
// G.pulls is there only in a level with such things; a level's data is shared and never changes. kind 'ledge' is one-way and
// carries, any other kind is solid and gives way to him (drop() is handed chain.js's squeeze for that).
import { DT, emit, oneWay, hitBox } from './core.js';

// So long it jerks before it comes loose; units a second it falls, where the level names no speed.
export const LOOSE = { jerk: .15, speed: 6 };
// The pull at a loaded ring. wind: seconds he stands frozen before the thing comes loose. far: so far from his neck the head
// holds on while he walks; beyond it it comes home.
export const FORCE = { wind: .9, far: 14 };

const boxes = L => L.PULLS.flatMap(({ parts, ...o }) => (parts ? parts.map(q => ({ ...o, ...q })) : [o]));
export const rig = L => boxes(L).map(({ id, ring, x0, x1, y0, y1, from, kind = 'ledge' }) => ({ id, ring, x0, x1, y0: y0 + from, y1: y1 + from, kind, st: 'up', t: 0 }));

export const loaded = (G, ring) => !!G.pulls?.some(o => o.st === 'up' && o.ring === ring.id);

// For the picture, changing nothing: null unless the head bites a loaded ring. phase: 'held' | 'wind'. k: 0 to 1, the share of
// the wind-up that is over ('wind'), 0 else. ring: the ring bitten; what hangs there is G.pulls with that ring.
export function pulling(G) {
  const s = G.s, f = s.force;
  if (!f) return null;
  const wind = f.t !== null;
  return { phase: wind ? 'wind' : 'held', k: wind ? Math.min(1, f.t / FORCE.wind) : 0, ring: s.ring };
}

// The boxes still hung up at ring, the first of each pull: what is said, is said once a pull.
const hung = (G, ring) => (G.pulls ?? []).filter((o, i, all) => o.st === 'up' && o.ring === ring.id && all.findIndex(q => q.id === o.id) === i);

// He begins to pull at ring: said once for everything that hangs there, as tear() says 'pull'.
export function heave(G, ring) {
  for (const o of hung(G, ring)) emit(G, 'force', ring.x, ring.y, { id: o.id });
}

export function tear(G, ring) {
  for (const o of hung(G, ring)) emit(G, 'pull', ring.x, ring.y, { id: o.id });
  for (const o of G.pulls ?? []) if (o.st === 'up' && o.ring === ring.id) { o.st = 'fall'; o.t = 0; }
}

// One tick of what has come loose, before the hero moves. give(G, p): puts him on the nearest free place, false if there is none.
export function drop(G, give) {
  G.pulls.forEach((o, i) => {
    if (o.st !== 'fall' || (o.t += DT) < LOOSE.jerk) return;
    const { y0, y1, speed = LOOSE.speed } = boxes(G.L)[i], p = G.p, was = o.y1, aboard = !p.dead && p.on === o && p.vy <= 0 && p.x + p.w > o.x0 && p.x - p.w < o.x1;
    o.y1 = Math.max(y1, o.y1 - speed * DT); o.y0 = o.y1 - (y1 - y0);
    // Who stands on it rides down, unless masonry below holds him: there he gets off.
    if (aboard && !G.solids.some(s => s !== o && !s.off && !oneWay(s) && hitBox({ x: p.x, y: o.y1, w: p.w, h: p.h }, s.x0, s.x1, s.y0, s.y1))) p.y = o.y1;
    // A solid one that has come into him: he gives way, or it waits.
    else if (!p.dead && !oneWay(o) && hitBox(p, o.x0, o.x1, o.y0, o.y1) && !give(G, p)) { o.y1 = was; o.y0 = was - (y1 - y0); return; }
    if (o.y1 === y1) { o.y0 = y0; o.st = 'down'; if (G.pulls.every(q => q.id !== o.id || q.st === 'down')) emit(G, 'settle', (o.x0 + o.x1) / 2, o.y1, { id: o.id }); }
  });
}

// All up again, or only those named: the trainer's way back to the start of a station.
export function rewind(G, ids) {
  G.pulls?.forEach((o, i) => {
    if (ids && !ids.includes(o.id)) return;
    const { y0, y1, from } = boxes(G.L)[i];
    Object.assign(o, { y0: y0 + from, y1: y1 + from, st: 'up', t: 0 });
    // A pull under way at it is over: chain.js sends home a head that bites a loaded ring with none.
    if (G.s.force && G.s.ring.id === o.ring) delete G.s.force;
  });
}
