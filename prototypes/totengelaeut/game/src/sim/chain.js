// The rattling chain (G.keep.chain): the flying skull bites into a ring (with throw held, or as G.grip says), and Klapper climbs,
// swings and leaps on the chain between it and his neck. sim.js calls bite() for the flying skull, chain() for the biting one, and hold() after
// everything that moves by itself, before the hero does. Every movement goes through move(), so masonry always wins.
// At a loaded ring (pull.js) nobody climbs or hangs: there the chain goes tight first, and then the thing comes down (strain()).
// G.s.tie is there only while one is bitten: way the grip's it began under, on whether he was on the floor, reel that he has
// asked for the pull, give what there was to reel in, slack what lies loose, t the seconds it has been tight, or null.
import { DT, GRAV, RUN, JUMP, clamp, sgn, emit, oneWay, hitBox, move } from './core.js';
// The chain's numbers and how it is held: G.grip. CHAIN, the game's own, is what a ring's bite goes by.
import { CHAIN } from './grip.js';
import { loaded, tear, tighten, TIE } from './pull.js';

export { CHAIN };
// A ring may name a wider bite of its own (reach); the clothes pegs widen every one.
const PEG = .3;
const NECK = 1.3, HEAD = 1.5;
// How far he walks at most to get out of the way, how far if he only has to step aside, how deep one tick can push him into fixed
// masonry, the fastest pull onto the skull.
const NEAR = 1.5, ASIDE = 2, SKIN = .15, PULL = 24;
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
  delete s.tie;
  if (now) { s.x = p.x; s.y = p.y + NECK; } else emit(G, 'recall', s.x, s.y);
}

// The nearest ring within `reach(o)` of the head s that the chain from p's neck gets to and whose place for the jaws is free.
function within(G, p, s, reach, more) {
  const near = o => Math.hypot(o.x - s.x, o.y - s.y), peg = G.keep.perks.includes('peg') ? PEG : 0;
  return (G.rings ?? G.L.RINGS).filter(o => near(o) <= reach(o) + peg && Math.hypot(p.x - o.x, p.y + NECK - o.y) <= G.grip.max && !stuck(G, jaws(o, s.r)).length && (!more || more(o))).sort((a, b) => near(a) - near(b))[0];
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
  if (!s.wide || !G.keep.chain) return null;
  const r = within(G, p, s, o => Math.max(o.reach ?? CHAIN.reach, G.grip.reach), o => clear(G, s, o, s.r));
  const d = r ? Math.hypot(r.x - s.x, r.y - s.y) : 0;
  if (!d) return null;
  const v = Math.max(Math.hypot(s.vx, s.vy), DRAW);
  return { vx: (r.x - s.x) / d * v, vy: (r.y - s.y) / d * v };
}

// A ring within reach of the flying head; way 1 wants throw held since the throw.
export function bite(G, inp) {
  const p = G.p, s = G.s;
  if (!G.keep.chain) return false;
  if (!inp.throw && !G.grip.sticky) s.held = false;
  if (!s.held) return false;
  const r = biting(G, p, s);
  if (!r) return false;
  // Up is still held from the throw: climbing waits for a fresh press (but not atOnce).
  Object.assign(s, { st: 'bite', ring: r, x: r.x, y: r.y, vx: 0, vy: 0, fresh: !inp.u || G.grip.atOnce, free: false, rise: 0, top: 0 });
  // A loaded ring does not carry him: no swing to leap from, and his flight goes on as it was.
  const heavy = loaded(G, r); if (heavy) p.slip = 0;
  s.len = clamp(far(G), G.grip.min, G.grip.max); p.hang = !heavy && !p.ground; p.onSkull = false; p.fling = heavy && !!p.fling; p.buf = 0;
  if (heavy) slacken(G);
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
  if (!G.keep.chain) { letGo(G); return true; } // the test mode may have taken the chain back
  if (G.s.st === 'bite' && stuck(G, jaws(G.s, G.s.r), .02).length) letGo(G);
  return squeeze(G, G.p);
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
  // At a loaded ring the button and his feet mean something else.
  if (loaded(G, s.ring)) return strain(G, inp, press);
  delete s.tie;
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

// A loaded ring's chain as it hangs from the bite on: on the floor a little longer than the way, in the air all of it.
function slacken(G) {
  const p = G.p, s = G.s, d = far(G);
  s.len = p.ground ? Math.min(G.grip.max, d + TIE.slack) : G.grip.max;
  s.tie = { way: G.grip.way, on: p.ground, reel: false, give: 0, slack: Math.max(0, s.len - d), t: null, x: p.x };
}

// One tick at a loaded ring, after the hero has moved. Two things make the chain go tight: the throw button (way 1 let go,
// sticky a second press), which reels it in, and walking away until it holds him. Tight for TIE.hold without a break it
// tears the thing loose, and only then does the head come home. In the air nothing is reeled in and nothing tears.
function strain(G, inp, press) {
  const p = G.p, s = G.s, C = G.grip;
  if (!s.tie) slacken(G); // what has been hung up again under a biting head
  // Another way in the middle of it, or the thing put back: no pull. It hangs slack anew, or comes home where the button
  // of the new way is up already.
  if (s.tie.way !== C.way) { if (!C.sticky && !inp.throw) return letGo(G); slacken(G); }
  const t = s.tie;
  // Space from the floor while it tightens: off.
  if ((t.give || t.t !== null) && G.ev.some(e => e.type === 'jump')) return letGo(G);
  if (C.sticky ? press : !inp.throw) t.reel = true;
  if (!p.ground) { t.on = false; t.t = null; s.len = C.max; }
  else if (!t.on) { t.on = true; s.len = Math.min(C.max, far(G) + TIE.slack); if (t.give) t.give = 0; }
  // Down pays out as on any ring, until he has asked for the pull.
  else if (!t.reel && G.phase === 'play' && inp.d && !inp.u) s.len = Math.min(C.max, s.len + C.climb * DT);
  let d = far(G);
  if (t.on && t.reel) {
    // First it gives up what he has walked in since: from the press to the pull it is never long.
    if (!t.give) { s.len = Math.min(s.len, d + TIE.slack); t.give = Math.max(s.len - d, 1e-6); }
    if (s.len > d) s.len = Math.max(d, s.len - TIE.reel * DT);
  }
  if (d > s.len) {
    // In the air at the end of the chain the head slips off. Nothing is pulled.
    if (!p.ground) return letGo(G);
    // On the floor he is held back, never lifted off it: a ring higher above him than the chain is long gets more chain.
    const up = Math.abs(p.y + NECK - s.y), side = sgn(p.x - s.x);
    s.len = Math.max(s.len, Math.min(C.max, up));
    const dx = s.x + side * Math.sqrt(Math.max(0, s.len ** 2 - up ** 2)) - p.x, b = { x: p.x, y: p.y, w: p.w, h: p.h, vx: clamp(dx, -RUN * DT * 1.5, RUN * DT * 1.5) / DT, vy: 0 };
    move(G, b, DT); p.x = b.x; if (p.vx * side > 0) p.vx = 0;
    // Held back by masonry the chain gives.
    d = far(G); if (d > s.len + .001) s.len = Math.min(C.max, d);
    if (d > C.max + .5) return letGo(G);
  }
  p.hang = false; s.top = 0; t.slack = Math.max(0, s.len - d);
  // Tight: reeled in or walked to its end, and he is not on his way back to the ring. At a wall he is not, whatever he presses.
  const want = (inp.r ? 1 : 0) - (inp.l ? 1 : 0), back = want * (s.x - p.x) > .05 && want * (p.x - t.x) > 1e-4;
  t.x = p.x;
  if (!(t.on && s.len - d <= .01 && !back && (t.reel || want))) t.t = null;
  else if (t.t === null) { t.t = 0; tighten(G, s.ring); }
  else if ((t.t += DT) >= TIE.hold - 1e-9) { tear(G, s.ring); return letGo(G); }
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
