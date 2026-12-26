// The camera of the Ossuary Works. works.js says where the picture should be, the chase adds what has to be seen in each of
// its rounds, and here it gets there. On every tick but a respawn (or a jump he did not make himself) the height of the
// picture changes at most GROW times in a second and its middle moves at most STEP units. Reads the rules, changes nothing.
import { worksShot } from './works.js';
import { DT } from '../sim/core.js';

export const STEP = .3, GROW = 1.4;
const WIDEST = 30, SHELVES = [341, 368], JUMP = 4; // the widest the chase draws it (round 2 more: from gate to gate); the still picture of round 2; no hero moves so far in one picture
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;

// Where the picture would be without the chase: { x, y, z, far }.
function walk(G, asp, slim) {
  const p = G.p, s = G.s, dead = p.dead > 0, ar = G.form.st === 'enter' || G.form.st === 'fight', far = !ar && !dead ? worksShot(G.L, p) : null;
  let z = ar ? 10.6 : G.L.SOLIDS.some(c => c.kind === 'ceil' && p.x > c.x0 - 2 && p.x < c.x1 + 2) ? 7.6 : 7.1;
  if (far) z = Math.max(z, far.z); z *= slim;
  let x = dead ? p.x : p.x + (p.f * 1.35 + clamp(p.vx, -6.2, 6.2) * .20) / slim, y = p.base + (p.y - p.base) * (p.y < p.base ? .9 : .34) + z * .265;
  // A thrown skull draws the picture after it; one that has been stolen is the chase's business.
  if (s.st !== 'home' && s.st !== 'stolen' && !dead) { const dx = s.x - p.x, dy = s.y - p.y - 1; x += clamp(dx * .34, -3.4, 3.4); y += clamp(dy * .22, -1.5, 1.8); z += clamp((Math.abs(dx) - 5) * .35, 0, 2.2); }
  if (s.st === 'bite' && !dead) { x = mix(p.x, s.x, .5) + p.f * .6; y = mix(p.y + .8, s.y, .45); z = Math.max(z, (6 + s.len * .6) * slim); } // both ends of the chain
  if (ar) { const A = G.L.MARKS.arena, m = z * asp * .36; x = clamp(p.x, A.x0 + m, A.x1 - m); }
  if (far) { x = far.x ?? x + p.f * 1.3 / slim; y = far.y; }
  return { x, y, z, far: !!far };
}

// What the chase has to show besides him: { x0, x1, y } (y: the highest point) and whether the picture stands still for it.
export function chaseView(G) {
  const c = G.chase, p = G.p; if (!c || p.dead > 0) return null;
  const n = c.nib, L = G.L.CHASE;
  // Round 1's end: the head rolls off on its rail, and the picture opens up towards the shelves before he gets there.
  if (c.r === 1) return c.st === 'roll' ? { x0: SHELVES[0], x1: SHELVES[1], y: L.spots[0].y + 1, still: true } : { x0: n.x, x1: n.x, y: n.y + 1.3 };
  if (c.r === 2) return c.open && p.x > SHELVES[1] - 4 ? null : { x0: SHELVES[0], x1: SHELVES[1], y: Math.max(...L.spots.map(o => o.y)) + 1, still: true };
  const o = c.ghost ?? n, v = { x0: o.x, x1: o.x, y: o.y + .8 };
  // Close to the press it is part of what he has to see; once chickens walk, so is the chute that takes them.
  if (c.st !== 'hand' && p.x > L.press.x0 - 14) { v.x0 = Math.min(v.x0, L.press.x0); v.x1 = Math.max(v.x1, c.hens.length || c.st === 'gulp' ? L.chute.x : L.press.x1 + 1); }
  return v;
}

// Rounds 1 and 3, while the one with his head is not in the picture: the side he is on and his height in it (0 the top
// edge, 1 the bottom one), for the marker at the edge. { side: -1 | 1, y } or null.
export function thiefMark(cam, G, asp) {
  const c = G.chase; if (!cam || !c || G.phase !== 'play' || G.p.dead) return null;
  const o = c.r === 1 && c.st === 'run' ? c.nib : c.r === 3 ? c.ghost : null;
  if (!o || Math.abs(o.x - cam.x) <= cam.z * asp * .5 + (c.r === 3 ? .9 : .35)) return null; // not while part of him still shows
  return { side: o.x < cam.x ? -1 : 1, y: clamp(.5 - (o.y + .7 - cam.y) / cam.z, .2, .78) };
}
// The marker's height on the page. The touch buttons reach 168 px up from the bottom edge: with them it stays above.
export const markTop = (y, touch) => { const at = `${(y * 100).toFixed(1)}%`; return touch ? `min(${at}, calc(100% - 190px))` : at; };

// cam: the camera of the last picture ({ x, y, z, px, py }) or null. asp: width to height. Returns the new one.
export function worksCamera(cam, G, asp, dt) {
  const p = G.p, s = G.s, dead = p.dead > 0, slim = asp < 1.2 ? Math.min(2.1, 1.2 / asp) : 1;
  if (cam && (cam.px === undefined || Math.abs(p.x - cam.px) > JUMP || Math.abs(p.y - cam.py) > JUMP)) cam = null;
  const t = walk(G, asp, slim), see = chaseView(G);
  if (see) {
    const lo = Math.min(see.x0, p.x - .5) - 1, hi = Math.max(see.x1, p.x + .5) + 1, wide = Math.min(see.still ? WIDEST + 8 : WIDEST, hi - lo);
    t.z = Math.max(see.still ? 9 : 8.4 * slim, wide / asp);
    const half = t.z * asp * .5;
    // Still: the middle of what there is to see. Else it looks up to 4 ahead to the one with his head.
    t.x = see.still ? (lo + hi) / 2 : p.x + clamp((see.x0 + see.x1) / 2 - p.x, -4, 4);
    t.x = hi - lo <= half * 2 ? clamp(t.x, hi - half, lo + half) : (lo + hi) / 2; // too far apart: as far that way as he stays in
    t.x = clamp(t.x, p.x - half + 1.5, p.x + half - 1.5);
    t.y = see.still ? G.L.CHASE.spots[2].y + t.z * .22 : p.base + (p.y - p.base) * .34 + t.z * .25;
    t.y = Math.max(t.y, see.y + .4 - t.z * .5);
  }
  let { x, y, z } = t;
  if (cam) {
    const k = r => 1 - Math.exp(-dt * r);
    z = cam.z + (z - cam.z) * k(see ? z > cam.z ? 4 : 2.5 : 1.8);
    x = cam.x + (x - cam.x) * k(4.2); y = cam.y + (y - cam.y) * k(4);
    z = clamp(z, cam.z / GROW ** dt, cam.z * GROW ** dt); // before what follows: the clamps need the height really used
  }
  // He never leaves the picture, and in the chase what belongs to the round comes back into it.
  if (!dead) {
    const half = Math.max(.6, z * asp * .5 - 1.1);
    if (see) { const a = see.x1 + .6 - z * asp * .5, b = see.x0 - .6 + z * asp * .5; if (a <= b) x = clamp(x, a, b); }
    x = clamp(x, p.x - half, p.x + half);
    const top = p.y + z * (p.ground ? .40 : .46), head = !t.far ? p.y + 1.75 : s.st === 'home' ? p.y + 3.2 : Math.max(p.y + 3.2, s.y + .5);
    y = clamp(y, Math.min(top, head - z * .5), top);
  }
  if (cam) {
    const far = STEP * dt / DT, d = Math.hypot(x - cam.x, y - cam.y);
    if (d > far) { x = cam.x + (x - cam.x) * far / d; y = cam.y + (y - cam.y) * far / d; }
  }
  // He goes before the smoothness: a long fall is faster than STEP (20 against 18 units a second), so his middle stays
  // a unit inside whatever the limit says.
  if (cam && !dead) { const w = Math.max(0, z * asp * .5 - 1), h = z * .5 - 1; x = clamp(x, p.x - w, p.x + w); y = clamp(y, p.y + .8 - h, p.y + .8 + h); }
  return { x, y, z, vx: 0, px: p.x, py: p.y };
}
