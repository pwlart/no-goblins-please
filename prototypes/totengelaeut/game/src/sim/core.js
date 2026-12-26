// What every rule shares: the numbers, small helpers and the one way a body moves. Same law as sim.js: no DOM, no clock,
// no Math.random.
export const DT = 1 / 60, GRAV = 38, RUN = 6.2, JUMP = 13.6, SKULL_GRAV = 26;
export const THROWS = { up: [7.5, 14.5], flat: [13.5, 4.2], low: [11, -2] };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sgn = v => (v < 0 ? -1 : 1);
export const emit = (G, type, x, y, o) => G.ev.push({ type, x, y, ...o });

// Mulberry32 with its state in G, so that a copied or parallel game stays deterministic.
export function rnd(G) {
  G.r = (G.r + 0x6D2B79F5) | 0;
  let z = Math.imul(G.r ^ G.r >>> 15, 1 | G.r); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z;
  return ((z ^ z >>> 14) >>> 0) / 4294967296;
}

export const oneWay = s => s.kind === 'ledge' || s.kind === 'crumble' || s.kind === 'skull';
export const hitBox = (a, x0, x1, y0, y1) => a.x + a.w > x0 && a.x - a.w < x1 && a.y + a.h > y0 && a.y < y1;
// Moves a body (feet at y) and stops it at solids. Returns what it touched.
export function move(G, b, dt, extra) {
  let wall = 0; const oy = b.y, solids = extra ? [...G.solids, extra] : G.solids;
  b.x += b.vx * dt;
  for (const s of solids) if (!s.off && !oneWay(s) && hitBox(b, s.x0, s.x1, s.y0, s.y1 - .02)) {
    b.x = b.vx > 0 ? s.x0 - b.w - .001 : s.x1 + b.w + .001; wall = sgn(b.vx);
  }
  const rising = b.vy > 0; // to the end: of two undersides the lower one counts
  b.y += b.vy * dt; b.ground = false; b.on = null;
  for (const s of solids) {
    if (s.off || !hitBox(b, s.x0, s.x1, s.y0, s.y1)) continue;
    // Rising feet that graze the rim go over it, or he would end up below the whole block.
    if (rising && oy >= s.y1 - .02) continue;
    if (oneWay(s) && (rising || oy < s.y1 - .02)) continue;
    if (!rising && oy >= s.y1 - .6) { b.y = s.y1; b.ground = true; b.on = s; } else if (rising) b.y = s.y0 - b.h - .001;
    b.vy = 0;
  }
  return wall;
}

export const floorAt = (G, x, y) => { let f = -99; for (const s of G.solids) if (!s.off && s.kind !== 'void' && x > s.x0 && x < s.x1 && s.y1 <= y + .3 && s.y1 > f) f = s.y1; return f; };
