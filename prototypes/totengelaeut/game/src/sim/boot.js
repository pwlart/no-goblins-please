// The boot. A low throw is a kick, and every fifth one takes the boot along: it flies, lies and comes home through any
// wall, like the skull. On its way out it stuns the first small one it meets. It reads the masonry and touches nothing else.
// G.kicks counts every low throw of the run; a death does not reset it, or one who dies often would never see the gag.
import { DT, GRAV, SKULL_GRAV, emit, move } from './core.js';

export const BOOT = { every: 5, v: [9, 8], stun: 1.2 };
// lie: seconds on the ground until it comes by itself. out: the longest it flies before that. r, h: its body.
const LIE = 1.2, OUT = 3, R = .18, H = .3, SMALL = ['beetle', 'bat', 'candle', 'tacker'];

export const bootOn = G => { G.boot = { st: 'on', x: G.p.x, y: G.p.y, vx: 0, vy: 0, t: 0, spent: false }; };

// With every low throw. With the boot away, the kick is a bare one.
export function kick(G) {
  const p = G.p, go = ++G.kicks % BOOT.every === 0 && G.boot.st === 'on';
  if (go) Object.assign(G.boot, { st: 'fly', x: p.x + p.f * .1, y: p.y + .1, vx: p.f * BOOT.v[0] + p.vx * .35, vy: BOOT.v[1], t: 0, spent: false });
  emit(G, 'kick', p.x + p.f * .2, p.y + .45, { boot: go });
}

function stun(G) {
  const b = G.boot, e = G.en.find(e => e.live && SMALL.includes(e.k) && !e.ride && Math.abs(e.x - b.x) < e.w + R + .1 && b.y + H > e.y - .1 && b.y < e.y + e.h + .1);
  if (!e) return;
  e.stun = BOOT.stun; b.spent = true; b.vx *= -.35; b.vy = 4;
  // An escort would be snapped back into step afterwards: it goes its own way from here.
  if (e.escort !== undefined && !e.st) { e.st = 1; e.d = Math.sign(G.p.x - e.x) || e.d; }
  emit(G, 'stun', e.x, e.y + e.h, { k: e.k });
}

// A stunned one keeps its place (a walker still falls) and does not age. Touching it hurts as before.
export function dazed(G, e) {
  e.stun -= DT; e.vx = 0;
  if (e.k !== 'bat') { e.vy -= GRAV * DT; move(G, e, DT); }
}

export function boot(G) {
  const p = G.p, b = G.boot;
  if (b.st === 'on') return;
  b.t += DT;
  if (b.st === 'back') {
    const dx = p.x - b.x, dy = p.y + .1 - b.y, d = Math.hypot(dx, dy), v = Math.min(24, 8 + b.t * 50);
    if (d <= Math.max(.5, v * DT)) { bootOn(G); return emit(G, 'shod', p.x, p.y); }
    b.vx = dx / d * v; b.vy = dy / d * v; b.x += b.vx * DT; b.y += b.vy * DT;
    return;
  }
  // A lid that has just risen into it takes it up, as it does the head; move() would take it for a side wall.
  for (const l of G.lifts) if (b.x + R > l.x0 && b.x - R < l.x1 && b.y < l.y1 && b.y > l.y1 - .2) b.y = l.y1;
  const o = { x: b.x, y: b.y, vx: b.vx, vy: b.vy - SKULL_GRAV * DT, w: R, h: H }, vx = o.vx, vy = o.vy, wall = move(G, o, DT);
  Object.assign(b, { x: o.x, y: o.y, vx: wall ? -vx * .4 : o.vx, vy: o.vy });
  if (o.ground) {
    b.vx *= 1 - 6 * DT;
    if (vy < -4) b.vy = -vy * .35; else if (b.st === 'fly') { b.st = 'lie'; b.t = 0; }
  }
  if (b.st === 'fly' && !b.spent) stun(G);
  // With the head recalled it comes along; else after a while, or from the bottom of a pit.
  if (G.s.st === 'back' || b.t > (b.st === 'lie' ? LIE : OUT) || b.y < p.y - 9) { b.st = 'back'; b.t = 0; }
}
