// Building blocks for the look of the world: everything here only fills a list for R.setStatic.
// Kopflos' helpers (wall, slabs, grave, tree) plus grass tufts, ivy, fences and models. Deterministic for one seed.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR, TUFT, IVY } from './meshes.js';

const I = [0, 0, 0, 1];
export const COL = { stone: [.235, .232, .225], warm: [.29, .262, .23], earth: [.15, .14, .12], wood: [.20, .15, .12], bark: [.105, .088, .085], iron: [.12, .13, .16], slab: [.118, .110, .100], leaf: [.055, .095, .035] };

export function createKit(seed = 5, ids = {}) {
  let sd = seed; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, rr = (a, b) => a + (b - a) * R();
  const list = [];
  // One instance: mesh, centre, size, colour, material, rotation, bevel (or cylinder taper, or tube width), emission.
  const put = (m, x, y, z, sx, sy, sz, c, mat, q = I, bev = .06, em = 0) => { list.push({ m, d: [x, y, z, mat, ...q, sx, sy, sz, bev, ...c, em] }); };
  const seg = (a, b, d0, d1, c, mat) => { const d = V.sub(b, a), l = V.len(d) || .01; put(CYL, ...V.mul(V.add(a, b), .5), d0, l, d0, c, mat, Q.fromY(V.mul(d, 1 / l)), d1 / d0); };
  const tint = (c, k) => { const v = 1 - k + 2 * k * R(); return [c[0] * v, c[1] * v, c[2] * v * rr(.95, 1.08)]; };
  const tilt = k => Q.mul(Q.axis(0, 0, 1, rr(-k, k)), Q.axis(0, 1, 0, rr(-k, k)));
  // A loaded model, standing on (x, y, z), h high. ry turns it; 0 shows its front. Returns false when it was not loaded.
  const model = (name, x, y, z, h, ry = 0, lean = 0, c = [1, 1, 1], em = 0) => { if (ids[name] === undefined) return false; put(ids[name], x, y, z, h, h, h, c, 10, Q.mul(Q.axis(0, 0, 1, lean), Q.axis(0, 1, 0, ry)), 0, em); return true; };

  function wall(x0, x1, y0, y1, z, rh, col, dep = .6) { // single blocks in front of a dark core
    put(BOX, (x0 + x1) / 2, (y0 + y1) / 2, z - dep * .9, x1 - x0, y1 - y0, dep, V.mul(col, .25), 1);
    const n = Math.max(1, Math.round((y1 - y0) / rh)), h = (y1 - y0) / n;
    for (let j = 0; j < n; j++) for (let x = x0; x < x1 - .05;) { let w = rh * rr(1.3, 2.5); if (x1 - x - w < rh * .7) w = x1 - x; put(BOX, x + w / 2, y0 + (j + .5) * h, z - dep / 2 + rr(-.07, .05), w - .05, h - .05, dep, tint(col, .22), 1, tilt(.012), .07); x += w; }
  }
  // A paved floor from z0 (back) to z1 (front): one slab carries the paving and its puddles, loose stones make the front edge.
  function paving(x0, x1, y, z0, z1, col = COL.slab) {
    put(BOX, (x0 + x1) / 2, y - .2, (z0 + z1) / 2, x1 - x0, .4, z1 - z0 - .06, col, 11, I, .05); // the front row of slabs comes from lid()
  }
  function kerb(x0, x1, y, z, h = .5) { for (let x = x0; x < x1 - .1;) { const w = Math.min(rr(.7, 1.9), x1 - x), k = h * rr(.75, 1.25); put(BOX, x + w / 2, y + k / 2 - .06, z + rr(-.08, .08), w - .06, k, rr(.5, .75), tint(COL.stone, .2), 1, tilt(.05), .11); x += w; } }
  const tuft = (x, y, z, h, c) => put(TUFT, x, y - .03, z, h * rr(.7, 1.1), h, h * rr(.7, 1.1), c || [rr(.06, .11), rr(.10, .17), rr(.04, .07)], 7, Q.axis(0, 1, 0, rr(0, 6.28)));
  function grass(x0, x1, y, z0, z1, n, h0 = .25, h1 = .6) { for (let i = 0; i < n; i++) tuft(rr(x0, x1), y, rr(z0, z1), rr(h0, h1)); }
  function ivy(x, y, z, w, h, n = 6, ry = 0) { for (let i = 0; i < n; i++) { const k = i / n, s = rr(.5, .85); put(IVY, x + rr(-.5, .5) * w * (1 - k * .5), y + k * h + rr(0, .2), z + rr(-.05, .1), s, s, s * 1.1, tint(COL.leaf, .3), 9, Q.mul(Q.axis(0, 1, 0, ry), Q.axis(0, 0, 1, rr(-.6, .6))), 0); } }
  function tree(x, y, z, s, depth = 5, lean = 0) { // every limb bends in a few steps, so nothing is straight
    (function limb(p, d, l, w, n) {
      const steps = n > 3 ? 4 : n > 1 ? 3 : 2; let bend = [rr(-.35, .35), rr(-.1, .22), rr(-.2, .2)];
      for (let i = 0; i < steps; i++) { const e = V.add(p, V.mul(d, l / steps)), w1 = w * (1 - .42 / steps); seg(p, e, w, w1, COL.bark, n > 1 ? 6 : 0); p = e; w = w1; d = V.norm(V.add(d, V.mul(bend, .55))); if (n > 1 && n < 5 && R() < .4) limb(p, V.norm([d[0] + rr(-1, 1), d[1] + rr(-.4, .5), d[2] + rr(-.5, .5)]), l * .5, w * .45, n - 2); }
      if (!n) return; for (let i = 0, k = n > 3 ? 3 : 2; i < k; i++) limb(p, V.norm([d[0] + rr(-1, 1), d[1] + rr(-.25, .45), d[2] + rr(-.45, .45)]), l * rr(.62, .85), w * rr(.6, .78), n - 1);
    })([x, y - .3, z], V.norm([lean + rr(-.15, .15), 1, 0]), 1.9 * s, .52 * s, depth);
    for (let i = 0; i < 5; i++) { const a = rr(0, 6.28); seg([x, y + .5 * s, z], [x + Math.cos(a) * .7 * s, y - .15, z + Math.sin(a) * .5 * s], .34 * s, .1 * s, COL.bark, 6); }
  }
  function grave(x, y, z, s, kind = R()) {
    const q = tilt(.15), c = tint(COL.stone, .2), up = Q.rot(q, [0, 1, 0]), at = h => V.add([x, y, z], V.mul(up, h)), flat = Q.mul(q, Q.axis(1, 0, 0, Math.PI / 2));
    if (kind < .55) { put(BOX, ...at(.5 * s), .8 * s, 1.1 * s, .24, c, 1, q); put(CYL, ...at(1.05 * s), .8 * s, .23, .8 * s, c, 1, flat, 1); }
    else { put(BOX, ...at(.75 * s), .24 * s, 1.7 * s, .22 * s, c, 1, q); put(BOX, ...at(1.12 * s), .95 * s, .24 * s, .22 * s, c, 1, q); if (kind > .75) put(TOR, ...at(1.12 * s), .72 * s, .72 * s, .72 * s, c, 1, flat, .09); }
    put(BOX, x, y + .08, z, 1.1 * s, .22, .55 * s, c, 1);
  }
  function fence(x0, x1, y, z) {
    for (let x = x0; x < x1; x += .4) { const h = rr(1.25, 1.4), q = tilt(.05); put(CYL, x, y + h / 2, z, .055, h, .055, COL.iron, 4, q, 1); put(CYL, x, y + h + .1, z, .13, .24, .13, COL.iron, 4, q, 0); }
    for (const h of [.35, 1.08]) put(BOX, (x0 + x1) / 2, y + h, z, x1 - x0, .06, .05, COL.iron, 4, I, .01);
  }
  function candles(x, y, z, n = 3) { const out = []; for (let i = 0; i < n; i++) { const h = rr(.12, .34), a = x + (i - (n - 1) / 2) * .16 + rr(-.03, .03), b = z + rr(-.07, .07); put(CYL, a, y + h / 2, b, .12, h, .12, [.75, .62, .42], 15, I, .92, 1); put(CYL, a, y + .02, b, .2, .05, .2, [.75, .62, .42], 8, I, .8, .1); out.push([a, y + h + .07, b]); } return out; } // flame positions
  function hill(x, y, z, w, h, d) { put(SPH, x, y, z, w, h * 2, d, COL.earth, 2, I, 0); }
  // Pointed arch of single stones: opening w wide, springing at height y, h high; th is the stones' thickness.
  function arch(cx, w, y, h, z, th, dep, c, n = 6) {
    const r = (w * w / 4 + h * h) / w, a1 = Math.asin(Math.min(1, h / r)); // two circles, each with its centre on the springing line
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = a1 * (i + .5) / n, R1 = r + th / 2, x = cx + s * (w / 2 - r + Math.cos(a) * R1); put(BOX, x, y + Math.sin(a) * R1, z + rr(-.03, .03), th, a1 / n * R1 * 1.03, dep, tint(c, .16), 1, Q.axis(0, 0, 1, s * a), .05); }
    put(BOX, cx, y + h + th * .55, z + .04, th * .8, th * 1.3, dep + .08, tint(c, .1), 1, I, .06);
  }
  // Height of such a hill's surface at x, z; the ellipsoid is centred at y.
  const hillAt = (o, x, z) => { const a = (x - o[0]) / (o[3] / 2), b = (z - o[2]) / (o[5] / 2), k = 1 - a * a - b * b; return k > 0 ? o[1] + o[4] * Math.sqrt(k) : -99; };
  // What f adds takes its own turn at chance: everything added after it looks as it would without.
  const aside = f => { const was = sd; f(); sd = was; };

  return { aside, list, R, rr, put, seg, tint, tilt, model, wall, paving, kerb, tuft, grass, ivy, tree, grave, fence, candles, hill, hillAt, arch };
}
