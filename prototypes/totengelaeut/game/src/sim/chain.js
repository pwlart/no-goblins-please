// The rattling chain (G.keep.chain): the flying skull bites into a ring (with throw held, or as G.grip says), and Klapper climbs,
// swings and leaps on the chain between it and his neck. sim.js calls bite() for the flying skull, chain() for the biting one, and hold() after
// everything that moves by itself, before the hero does. Every movement goes through move(), so masonry always wins.
// A loaded ring (pull.js) the head bites also without the chain. Nobody climbs or hangs there: he pulls the thing down by hand
// (force()). G.s.force is there only while one is bitten: asked that he has asked for the pull, t the seconds of the wind-up,
// or null, way the grip's it began under.
import { DT, GRAV, RUN, JUMP, clamp, sgn, emit, oneWay, hitBox, move } from './core.js';
// The chain's numbers and how it is held: G.grip. CHAIN, the game's own, is what a ring's bite goes by.
import { CHAIN } from './grip.js';
import { loaded, tear, heave, FORCE } from './pull.js';

export { CHAIN };
// A ring may name a wider bite of its own (reach); the clothes pegs widen every one.
const PEG = .3;
const NECK = 1.3, HEAD = 1.5;
// How far he walks at most to get out of the way, how far if he only has to step aside, how deep one tick can push him into fixed
// masonry, the fastest pull onto the skull.
const NEAR = 1.5, ASIDE = 2, SKIN = .15, PULL = 24;
// The freeze of a wind-up, renewed every tick of it: it lasts through the next one and no longer.
const WIND = DT * 1.5;
// A drawn head flies at its own speed, at least this.
const DRAW = 12;

const far = G => Math.hypot(G.p.x - G.s.x, G.p.y + NECK - G.s.y);
const stuck = (G, b, e = 0) => G.solids.filter(s => !s.off && !oneWay(s) && hitBox(b, s.x0 + e, s.x1 - e, s.y0 + e, s.y1 - e));
const jaws = ({ x, y }, r) => ({ x, y: y - r, w: r, h: 2 * r });

// The one end of biting, hanging and standing on the skull: it flies home, or is there at once (now). What swing he has he keeps.
export function letGo(G, now) {
  const p = G.p, s = G.s;
  if (s.st !== 'bite') return;
  p.fling = p.hang || !!p.fling; p.slip = p.hang && !now ? G.grip.slip : 0; p.hang = p.onSkull = false;
  // Smart aim comes back to the ring he leaves only if there is no other (sim.js forgets it on the floor).
  if (G.grip.smart) s.last = s.ring.id;
  if (p.on && p.on.kind === 'skull') { p.on = null; p.ground = false; }
  Object.assign(s, { st: now ? 'home' : 'back', idle: 0, vx: 0, vy: 0, ring: null, len: 0, free: false, rise: 0, top: 0, held: false, next: now ? null : false });
  delete s.force;
  if (now) { s.x = p.x; s.y = p.y + NECK; } else emit(G, 'recall', s.x, s.y);
}

// The nearest ring of use within `reach(o)` of the head s that the chain from p's neck gets to and whose place for the jaws is
// free. Without the chain only a loaded one is of use: this is what bite, magnet and flight go by.
function within(G, p, s, reach, more) {
  const near = o => Math.hypot(o.x - s.x, o.y - s.y), peg = G.keep.perks.includes('peg') ? PEG : 0;
  return (G.rings ?? G.L.RINGS).filter(o => (G.keep.chain || loaded(G, o)) && near(o) <= reach(o) + peg && Math.hypot(p.x - o.x, p.y + NECK - o.y) <= G.grip.max && !stuck(G, jaws(o, s.r)).length && (!more || more(o))).sort((a, b) => near(a) - near(b))[0];
}
// The ring the head bites where it is.
export const biting = (G, p, s) => within(G, p, s, o => o.reach ?? CHAIN.reach);

// Is the head's straight way from a to b free? A ledge stops it only from above, as move() has it.
function clear(G, a, b, r) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / .05) || 1, at = i => ({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n });
  for (let i = 1; i <= n; i++) {
    const q = at(i), was = at(i - 1).y - r;
    if (stuck(G, jaws(q, r), .001).length || G.solids.some(o => !o.off && oneWay(o) && was >= o.y1 - .02 && q.y - r < o.y1 && q.x + r > o.x0 && q.x - r < o.x1)) return false;
  }
  return true;
}

// The magnet: a head thrown wide (s.wide: upwards or in the air) that would nearly hit a ring turns straight at it. Returns its
// velocity for this tick, or null. It heads for the ring without fail, so it bites within a few ticks or the ring is out of reach.
export function draw(G, p, s) {
  if (!s.wide) return null;
  const r = within(G, p, s, o => Math.max(o.reach ?? CHAIN.reach, G.grip.reach), o => clear(G, s, o, s.r));
  const d = r ? Math.hypot(r.x - s.x, r.y - s.y) : 0;
  if (!d) return null;
  const v = Math.max(Math.hypot(s.vx, s.vy), DRAW);
  return { vx: (r.x - s.x) / d * v, vy: (r.y - s.y) / d * v };
}

// A ring within reach of the flying head. With the chain way 1 wants throw held since the throw; without it the head takes
// any loaded ring it passes, unless the throw is a bare one (s.bare, sim.js).
export function bite(G, inp) {
  const p = G.p, s = G.s;
  if (G.keep.chain) {
    if (!inp.throw && !G.grip.sticky) s.held = false;
    if (!s.held) return false;
  } else if (s.bare) return false;
  const r = biting(G, p, s);
  if (!r) return false;
  // Up is still held from the throw: climbing waits for a fresh press (but not atOnce).
  Object.assign(s, { st: 'bite', ring: r, x: r.x, y: r.y, vx: 0, vy: 0, fresh: !inp.u || G.grip.atOnce, free: false, rise: 0, top: 0 });
  // A loaded ring does not carry him: no swing to leap from, and his flight goes on as it was.
  const heavy = loaded(G, r); if (heavy) p.slip = 0;
  s.len = clamp(far(G), G.grip.min, G.grip.max); p.hang = !heavy && !p.ground; p.onSkull = false; p.fling = heavy && !!p.fling; p.buf = 0;
  if (heavy) s.force = { asked: false, t: null, way: G.grip.way };
  emit(G, 'bite', r.x, r.y, { id: r.id });
  return true;
}

// The skull as a foothold, .35 to each side: only for one who has climbed onto it, until he falls below it.
export const foothold = G => G.s.st === 'bite' && G.s.free ? { x0: G.s.x - .05, x1: G.s.x + .05, y0: G.s.y, y1: G.s.y + G.s.r, kind: 'skull' } : undefined;

// Puts a body that something has moved into on the nearest free place, measured along a way of straight legs through which it fits
// without passing other masonry. The legs turn only at the edges of what is near. False if there is none close enough.
// Then he is crushed; by a gate also without the chain, since gates stand only in areas one needs it for.
export function squeeze(G, b) {
  const hit = stuck(G, b); if (!hit.length) return true;
  const near = stuck(G, { x: b.x, y: b.y - ASIDE, w: b.w + ASIDE, h: b.h + 2 * ASIDE }), lids = [...G.lifts, ...G.shutters], moving = [...lids, ...G.yard, G.gate, ...(G.pulls ?? [])];
  // Lifts and gates he may slip past, and what moved into him he may leave on any side; fixed masonry he was pushed into a little must not let him through.
  const walls = near.filter(s => !lids.includes(s) && !(hit.includes(s) && moving.includes(s))), skin = s => hit.includes(s) ? Math.min(SKIN, (s.x1 - s.x0) / 4, (s.y1 - s.y0) / 4) : 0;
  const line = a => [...new Set(a)].sort((m, n) => m - n), xs = line([b.x, ...near.flatMap(s => [s.x0 - b.w - .001, s.x1 + b.w + .001])]), ys = line([b.y, ...near.flatMap(s => [s.y0 - b.h - .001, s.y1])]);
  const fits = (p, q) => { const way = { x: (p.x + q.x) / 2, y: Math.min(p.y, q.y), w: Math.abs(p.x - q.x) / 2 + b.w, h: Math.abs(p.y - q.y) + b.h }; return !walls.some(s => { const e = skin(s); return hitBox(way, s.x0 + e, s.x1 - e, s.y0 + e, s.y1 - e); }); };
  const open = [{ i: xs.indexOf(b.x), j: ys.indexOf(b.y), x: b.x, y: b.y, d: 0 }], done = new Set(); let to;
  while (open.length && !to) {
    const p = open.splice(open.reduce((m, o, k) => o.d < open[m].d ? k : m, 0), 1)[0], key = p.i * 1000 + p.j;
    if (done.has(key)) continue; done.add(key);
    if (!stuck(G, { x: p.x, y: p.y, w: b.w, h: b.h }).length) { to = p; break; }
    for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const i = p.i + u, j = p.j + v, q = { i, j, x: xs[i], y: ys[j], d: 0 }; if (q.x === undefined || q.y === undefined) continue;
      q.d = p.d + Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      if (q.d <= (q.y === b.y ? ASIDE : NEAR) && fits(p, q)) open.push(q);
    }
  }
  if (!to) return false;
  if (to.x !== b.x) b.vx = 0;
  if (to.y < b.y) b.vy = Math.min(b.vy, 0);
  b.x = to.x; b.y = to.y;
  // The chain gives as well, or it would snatch him back in the same tick.
  if (b === G.p && G.s.st === 'bite') G.s.len = clamp(Math.max(G.s.len, far(G)), G.grip.min, G.grip.max);
  return true;
}

// Something may have moved into the hero or into the biting skull: he gives way, it lets go. False if he has nowhere to go.
export function hold(G) {
  const s = G.s, chain = G.keep.chain;
  // The test mode may have taken the chain back: then only a loaded ring, which wants none, keeps the head.
  if (s.st === 'bite' && (!chain && !loaded(G, s.ring) || stuck(G, jaws(s, s.r), .02).length)) letGo(G);
  return !chain || squeeze(G, G.p);
}

// A throw pressed anew while the skull comes home from a ring, and still held when it arrives (sticky: held or not), counts then.
export function again(G, inp, press) {
  const s = G.s, held = G.grip.sticky || inp.throw;
  if (typeof s.next !== 'boolean') return false;
  if (s.st === 'back') { s.next = G.grip.sticky ? !!(s.next || press) : inp.throw && (s.next || press); return false; }
  if (s.st === 'home' && s.next && held && G.p.freeze) return false;
  const go = s.st === 'home' && s.next && held; s.next = null;
  return go;
}

// Left and right push along the arc, but never beyond a swing as high as the ring. want: -1, 0, 1.
export function pump(G, want) {
  const p = G.p, s = G.s, d = far(G) || 1, nx = (p.x - s.x) / d, ny = (p.y + NECK - s.y) / d, along = p.vy * nx - p.vx * ny;
  if (!want) { const k = 1 - G.grip.drag * DT; p.vx *= k; p.vy *= k; return; }
  if (ny > 0 || (along * want > 0 && along * along / 2 > -GRAV * ny * d)) return;
  p.vx -= ny * want * G.grip.pump * DT; p.vy += nx * want * G.grip.pump * DT;
}

// Off the chain with a kick upwards.
export function leap(G) {
  const p = G.p;
  letGo(G); p.vy = Math.max(p.vy, 0) + JUMP * G.grip.leap; p.buf = p.slip = 0; p.fling = true;
  emit(G, 'leap', p.x, p.y);
}

// One tick of the biting skull, after the hero has moved.
export function chain(G, inp, press) {
  const p = G.p, s = G.s, C = G.grip;
  const play = G.phase === 'play';
  // Not while he is being pulled onto the skull (the press waits until he stands), nor when he has just touched the ground.
  if (p.hang && p.buf > 0 && play && !p.ground && !(s.rise > 0)) return leap(G);
  // At a loaded ring the button means something else: in way 1 let go, sticky a second press, it asks for the pull.
  if (loaded(G, s.ring)) return force(G, C.sticky ? press : !inp.throw);
  delete s.force;
  // By the throw button: the button let go of, or sticky a second press.
  if (C.sticky ? press : !inp.throw) return letGo(G);
  if (!inp.u) s.fresh = true;
  if (s.rise > 0) return rise(G);
  const up = play && inp.u && s.fresh, down = play && inp.d && !inp.u, step = C.climb * DT, was = s.len;
  if (s.free) {
    // On the skull or above it the chain runs out freely; once his neck is below the ring it holds at that length.
    s.len = clamp(far(G), C.min, C.max);
    const off = p.onSkull && down;
    if (!off && p.y + NECK > s.y && far(G) <= C.max) return;
    s.free = p.onSkull = false; p.hang = !p.ground;
    if (off) { p.ground = false; p.on = null; p.hang = true; p.coyote = 0; }
  }
  let d = far(G), taut = false;
  if (up) s.len = Math.max(C.min, Math.min(s.len, d) - step);
  if (down) s.len = Math.min(C.max, s.len + step);
  if (d > s.len) {
    const nx = (p.x - s.x) / d, ny = (p.y + NECK - s.y) / d, flat = Math.sqrt(Math.max(0, s.len ** 2 - (p.y + NECK - s.y) ** 2)), dx = s.x + sgn(nx) * flat - p.x;
    const b = { x: p.x, y: p.y, w: p.w, h: p.h, vx: 0, vy: 0 };
    if (p.ground && flat > 0 && Math.abs(dx) < RUN * DT * 1.5) {
      // On his feet he is held back or dragged along the floor, not lifted.
      b.vx = dx / DT; b.vy = 0; move(G, b, DT); p.x = b.x; if (p.vx * nx > 0) p.vx = 0;
    } else {
      b.vx = (s.x + nx * s.len - p.x) / DT; b.vy = (s.y + ny * s.len - NECK - p.y) / DT;
      const wall = move(G, b, DT), out = p.vx * nx + p.vy * ny;
      p.x = b.x; p.y = b.y; p.ground = b.ground; p.on = b.on; taut = true;
      if (out > 0) { p.vx -= out * nx; p.vy -= out * ny; }
      if (wall && wall * p.vx > 0) p.vx = 0;
      if (out > 4) emit(G, 'rattle', p.x, p.y + NECK, { v: out });
    }
    // Held back by masonry the chain gives, or it would hurl him through it later.
    d = far(G); if (d > s.len + .001) s.len = Math.min(C.max, d);
    if (d > C.max + .5) return letGo(G);
  }
  p.hang = !p.ground && (p.hang || taut); if (p.hang) p.coyote = 0;
  if (p.hang && Math.floor(was * 2) !== Math.floor(s.len * 2)) emit(G, 'rattle', p.x, p.y + NECK, { v: 1 });
  s.top = up && p.hang && s.len <= C.min ? s.top + DT : 0;
  if (s.top > C.up - C.rise && open(G)) { s.rise = C.rise; s.top = 0; }
}

// One tick at a loaded ring, after the hero has moved. Nothing holds him: the head holds on and he walks as he likes, up to
// FORCE.far. ask: the gesture for the pull. Asked, on the floor, he stands frozen FORCE.wind long and the thing comes loose,
// and only then does the head come home. Off the floor the wind-up is lost, the asking is not.
function force(G, ask) {
  const p = G.p, s = G.s, f = s.force;
  // Off the floor, or out of play, a wind-up is over at once: never frozen in the air. A blow's longer freeze is its own.
  const stands = p.ground && G.phase === 'play';
  if (f && f.t !== null && !stands) { f.t = null; if (p.freeze <= WIND) p.freeze = 0; }
  // Another way in the middle of it, what was down hung up again under the biting head (pull.js, rewind), or too far off.
  if (!f || f.way !== G.grip.way || far(G) > FORCE.far) return letGo(G);
  p.hang = false; s.top = 0;
  if (ask) f.asked = true;
  if (!f.asked || !stands) return;
  p.buf = 0; // Space meanwhile is nothing, also in the tick of the pull
  if (f.t === null) { f.t = 0; p.vx = 0; heave(G, s.ring); }
  else if ((f.t += DT) >= FORCE.wind - 1e-9) { tear(G, s.ring); return letGo(G); }
  p.freeze = Math.max(p.freeze, WIND);
}

// Is the straight way from where he hangs to the top of the skull free, and the room above it?
function open(G) {
  const p = G.p, s = G.s, dx = s.x - p.x, dy = s.y + s.r - p.y, n = Math.ceil(Math.hypot(dx, dy) / .05) || 1;
  for (let i = 1; i <= n; i++) if (stuck(G, { x: p.x + dx * i / n, y: p.y + dy * i / n, w: p.w, h: HEAD }).length) return false;
  return true;
}

// The last pull, up past the skull until he stands on it. If something gets in the way he hangs on where he is.
function rise(G) {
  const p = G.p, s = G.s, top = s.y + s.r, left = Math.max(DT, s.rise), b = { x: p.x, y: p.y, w: p.w, h: p.h, vx: (s.x - p.x) / left, vy: (top - p.y) / left }, x = b.x + b.vx * DT, y = b.y + b.vy * DT, fast = Math.hypot(b.vx, b.vy) > PULL;
  if (p.buf > 0) p.buf = .12;
  if (!fast) move(G, b, DT); p.x = b.x; p.y = b.y; p.vx = p.vy = 0; s.rise -= DT;
  if (fast || Math.hypot(b.x - x, b.y - y) > .01) { s.rise = 0; s.fresh = false; s.len = clamp(far(G), G.grip.min, G.grip.max); return; }
  if (s.rise > 1e-6) return;
  s.rise = 0;
  p.y = p.base = top; s.free = p.onSkull = p.ground = true; p.hang = false; p.on = foothold(G);
  emit(G, 'stand', p.x, p.y);
}
