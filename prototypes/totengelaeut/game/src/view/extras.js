// The small extras of the quarter: the night shift at its cards, the angel who takes his measurements, his folding rule,
// epitaphs, and a sack of coffins with somebody asleep in it. Picture and text only: it reads the rules' state and
// changes nothing in it.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { Rig } from './actors.js';
import { lettering } from './manifest.js';
import { carveSign } from './signs.js';
import { LIT, WARM } from './world.js';
import { T } from '../texts.js';

const EPI = 1.3; // width of the lettering on a stone
const PI = Math.PI, I = [0, 0, 0, 1], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const ROLL = a => Q.axis(0, 0, 1, a), YAW = a => Q.axis(0, 1, 0, a);
const BOXWOOD = [.36, .235, .095], BRASS = [.5, .36, .12], INK = [.022, .016, .012], IRON = [.11, .12, .15];
const box = (add, x, y, z, w, h, d, c, mat = 1, q = I, bev = .02, em = 0) => add(BOX, [x, y, z, mat, ...q, w, h, d, bev, ...c, em]);
const ball = (add, x, y, z, d, c, mat = 1, em = 0) => add(SPH, [x, y, z, mat, ...I, ...(Array.isArray(d) ? d : [d, d, d]), 0, ...c, em]);
const bar = (add, a, b, d0, d1, c, mat = 4, em = 0) => { const v = V.sub(b, a), l = V.len(v) || .01; add(CYL, [...V.mul(V.add(a, b), .5), mat, ...Q.fromY(V.mul(v, 1 / l)), d0, l, d0, d1 / d0, ...c, em]); };

// ---- the carpenter's folding rule: boxwood laths with brass ends and rivets, inked marks on the face he sees.
// A lath from a to b (in the plane z of a and b), h high and d deep.
function lath(add, a, b, h = .14, d = .09, tone = 1) {
  const v = V.sub(b, a), l = Math.hypot(v[0], v[1]) || .01, q = ROLL(Math.atan2(v[1], v[0])), m = V.mul(V.add(a, b), .5), u = [v[0] / l, v[1] / l], n = [-u[1], u[0]];
  const on = (s, up, dz) => [a[0] + u[0] * s + n[0] * up, a[1] + u[1] * s + n[1] * up, a[2] + (b[2] - a[2]) * s / l + dz];
  box(add, m[0], m[1], m[2], l, h, d, V.mul(BOXWOOD, tone), 6, q, .012);
  const up = n[1] < 0 ? -1 : 1; // the marks hang from the upper edge
  for (let s = .1, i = 1; s < l - .06; s += .085, i++) { const long = i % 5 === 0, len = h * (long ? .62 : .34); box(add, ...on(s, up * (h / 2 - len / 2), d / 2 + .004), long ? .028 : .017, len, .008, long && i % 10 === 0 ? [.3, .025, .015] : INK, 8, q, .001); }
  for (const s of [.035, l - .035]) { box(add, ...on(s, 0, 0), .07, h + .014, d + .014, BRASS, 4, q, .008); ball(add, ...on(s, 0, d / 2 + .012), [.055, .055, .03], [.62, .5, .25], 4); }
}
// It unfolds from the angel's hand into the step (the solid that waits for egg `ruler`). u: 0..1.
export function drawRule(G, o, grows) {
  const { add, near } = o;
  for (const s of G.solids) {
    const id = grows(s); if (!id || s.kind === 'trap' || s.off || !G.keep.eggs.includes(id) || !near(s.x0)) continue;
    const e = G.L.EGGS.find(q => q.id === id) || { x: s.x0 - 2.4, y: s.y1 + 1.4 }, u = Math.min(1, o.ruler * 1.7);
    const pts = [[e.x + .45, e.y - .7, -.85], [e.x + .9, s.y1 - 1.0, -.76], [e.x + 1.35, s.y1 + .1, -.66], [s.x0 - .2, s.y1 - .75, -.56], [s.x0 + .08, s.y1 - .42, .2]], seen = u * pts.length;
    for (let j = 0; j < pts.length - 1 && j < seen; j++) lath(add, pts[j], V.add(pts[j], V.mul(V.sub(pts[j + 1], pts[j]), Math.min(1, seen - j))), .15, .09, j % 2 ? .82 : 1);
    if (u < 1) continue;
    // the step: the rest of the rule, lying folded, three laths thick; the pale edge as on every top that carries him
    const w = s.x1 - s.x0, deep = Math.max(.34, s.y1 - s.y0), h = (deep - .1) / 3;
    box(add, s.x0 + w / 2, s.y1 - .05, -.05, w, .1, 2.06, LIT, 1);
    for (let j = 0; j < 3; j++) {
      const y = s.y1 - .1 - h * (j + .5), off = j === 1 ? .06 : 0;
      for (const [z, tone] of [[-.65, .6], [.0, .7], [.66, .8]]) box(add, s.x0 + w / 2 + off, y, z, w - .02, h - .012, .6, V.mul(BOXWOOD, tone * (j % 2 ? .82 : 1)), 6, I, .012);
      lath(add, [s.x0 + off, y, .99], [s.x1 + off, y, .99], h - .008, .08, j % 2 ? .82 : 1);
    }
  }
}

// ---- the sack of coffins behind the workshop, and the pallbearer who sleeps in it.
// The sack is one mesh: a profile turned round, flattened front to back, with creases that deepen towards the tied
// neck; the last stretch of the profile is the floppy lip and the dark inside. [half width, height, crease depth]
const PROFILE = [[0, .02, 0], [.82, 0, .02], [1.06, .14, .05], [1.13, .36, .06], [1.04, .6, .07], [.9, .8, .09], [.73, .98, .13], [.64, 1.1, .17], [.65, 1.18, .17], [.76, 1.27, .13], [.87, 1.31, .12], [.89, 1.27, .12], [.8, 1.26, .1], [.62, 1.14, .09], [.56, .98, .05], [0, .98, 0]];
const OUTSIDE = 11; // profile points up to the lip; the rest lies inside
export function sackMesh(n = 72) {
  const P = [], N = [], U = [], I = [], m = PROFILE.length, at = [0], W = n + 1;
  for (let j = 1; j < m; j++) at.push(at[j - 1] + Math.hypot(PROFILE[j][0] - PROFILE[j - 1][0], PROFILE[j][1] - PROFILE[j - 1][1]));
  const V_ = j => j <= OUTSIDE ? 1 - at[j] / at[OUTSIDE] * .76 : .24 * (1 - (at[j] - at[OUTSIDE]) / (at[m - 1] - at[OUTSIDE]));
  for (let j = 0; j < m; j++) {
    const [r, y, a] = PROFILE[j], lip = clamp((y - 1.05) / .25, 0, 1);
    for (let i = 0; i <= n; i++) {
      const th = i % n / n * PI * 2, crease = .62 * Math.sin(7 * th + 1.3 + y * 1.4) + .38 * Math.sin(12 * th - y * 2.3 + .6);
      const sag = 1 + .07 * Math.max(0, Math.cos(2 * th)) * clamp(1 - y / .7, 0, 1), k = (1 + 1.45 * a * crease) * sag, deep = .5 + .1 * clamp((y - .7) / .4, 0, 1);
      P.push(Math.cos(th) * r * k - .09 * y, Math.max(0, y + lip * (.075 * Math.sin(3 * th + .5) + .045 * Math.sin(5 * th + 2))), Math.sin(th) * r * k * deep);
      U.push(i / n, V_(j));
    }
  }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = j * W + i, b = a + 1, c = a + W; I.push(a, c, b, b, c, c + 1); }
  const sub = (a, b) => [P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]];
  for (let j = 0; j < m; j++) for (let i = 0; i <= n; i++) {
    const up = sub(Math.min(m - 1, j + 1) * W + i, Math.max(0, j - 1) * W + i), round = sub(j * W + (i + 1) % n, j * W + (i + n - 1) % n);
    let v = V.cross(up, round); if (V.len(v) < 1e-6) v = [0, j ? 1 : -1, 0];
    N.push(...V.mul(v, 1 / V.len(v)));
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), uv: new Float32Array(U), index: new Uint32Array(I), missing: false };
}
// Dull hemp: coarse threads, stains, a stitched seam, a patch. The top quarter of the picture is the inside, in shadow.
function hemp(g, W, H) {
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#6b604a'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${R() < .55 ? '38,32,22' : '136,126,100'},${.05 + R() * .08})`; g.beginPath(); g.ellipse(R() * W, R() * H, 8 + R() * R() * 60, 6 + R() * 26, R() * 3, 0, 7); g.fill(); }
  for (let y = 2; y < H; y += 7) { g.fillStyle = `rgba(30,24,14,${.22 + R() * .18})`; g.fillRect(0, y, W, 2.5); }
  for (let x = 2; x < W; x += 7) { g.fillStyle = `rgba(160,148,116,${.08 + R() * .14})`; g.fillRect(x, 0, 2.5, H); }
  g.strokeStyle = '#2a2216'; g.lineWidth = 4; const stitch = (x0, y0, x1, y1, n) => { for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n, d = i % 2 ? 9 : -9; g.beginPath(); g.moveTo(x - 11, y - d * .6); g.lineTo(x + 11, y + d * .6); g.stroke(); } };
  g.beginPath(); g.moveTo(W * .335, H * .4); g.lineTo(W * .345, H); g.stroke(); stitch(W * .335, H * .42, W * .345, H * .98, 14);
  g.fillStyle = '#5a3f2c'; g.fillRect(W * .17, H * .6, W * .085, H * .17); stitch(W * .17, H * .6, W * .255, H * .6, 6); stitch(W * .17, H * .77, W * .255, H * .77, 6);
  g.fillStyle = 'rgba(14,11,7,.82)'; g.fillRect(0, 0, W, H * .24);
}
// Its mesh: made once, with the lettering and before the first frame (see loadExtras).
function loadSack(R, A) {
  if (A.ids.sack !== undefined) return;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; hemp(c.getContext('2d'), c.width, c.height);
  A.ids.sack = R.addModel('sack', { ...sackMesh(), bitmaps: { base: c } });
}
// Everything here that needs a mesh of its own, in the language of the day. The view calls it with its own lettering,
// before an area is built and never inside a picture: the lists of a picture are only as long as the meshes then known.
export function loadExtras(R, A) {
  loadSack(R, A);
  for (const k of ['q_epi1', 'q_epi2', 'q_epi3', 'q_epi4']) A.ids[k] = carveSign(R, k, EPI, T(k), 640);
  // the angel's slate: empty, then the figure with its arrows, then the figure's measure and what it fits into
  for (let n = 0; n < 3; n++) A.ids['q_slate' + n] = lettering(R, 'q_slate' + n, .9, (g, W, H) => slate(g, W, H, n, T('q_measure')), 384);
}
// It never moves, so it is part of the scenery (quarter.js builds it with the rest); only his snoring is drawn
// picture by picture. It stands well behind the way and stays darker than the hero.
const SACK = [102, 0, -2.25];
export function buildSack(k, A) {
  const add = (m, d) => k.list.push({ m, d });
  const [x, y, z] = SACK, ROPE = [.36, .28, .14], COAT = [.022, .026, .042], LEG = [.04, .036, .036], HAT = [.009, .009, .012];
  const coffin = (cx, cy, cz, sc, a, c) => { if (A.ids.coffin !== undefined) add(A.ids.coffin, [cx, cy, cz, 10, ...ROLL(a), sc, sc, sc, 0, ...c, .04]); };
  // coffins that stick out of its mouth
  coffin(x - .66, y + 1.34, z - .1, .5, 1.98, [1.05, .78, .55]); coffin(x - .2, y + 1.5, z - .24, .56, 1.6, [1.25, .96, .7]);
  if (A.ids.sack !== undefined) add(A.ids.sack, [x, y, z, 10, ...I, 1, 1, 1, 0, 1.6, 1.58, 1.48, .08]);
  // the rope round its neck, tied in a soft bow that hangs down
  add(TOR, [x - .1, y + 1.13, z, 8, ...ROLL(.04), 1.31, .8, .83, .05, ...ROPE, .06]);
  const knot = [x - .5, y + 1.1, z + .38];
  ball(add, ...knot, [.13, .11, .1], ROPE, 8, .06);
  for (const s of [-1, 1]) { add(TOR, [knot[0] + s * .11, knot[1] - .03, knot[2] + .02, 8, ...Q.mul(ROLL(s * -.4), Q.axis(1, 0, 0, PI / 2)), .2, .2, .12, .14, ...ROPE, .06]); const mid = [knot[0] + s * .07, knot[1] - .22, knot[2] + .1]; bar(add, knot, mid, .045, .042, ROPE, 8, .06); bar(add, mid, [mid[0] + s * .02, mid[1] - .2, mid[2] + .01], .042, .06, ROPE, 8, .06); }
  // the sleeper: sunk in to the hips, chin on his chest, hat over his eyes, hands folded, legs over the rim
  const at = (dx, dy, dz) => [x + dx, y + dy, z + dz], limb = (a, b, d0, d1, c) => { bar(add, a, b, d0, d1, c, 8, .03); ball(add, ...a, d0, c, 8, .03); ball(add, ...b, d1, c, 8, .03); };
  const model = (n, p, q, h, c, em = .03) => { if (A.ids[n] !== undefined && A.has(n)) add(A.ids[n], [...p, 10, ...q, ...h, 0, ...c, em]); };
  limb(at(.36, 1.08, 0), at(.48, 1.62, -.06), .42, .46, COAT);
  ball(add, ...at(.47, 1.66, -.05), [.66, .34, .4], COAT, 8, .03);
  const head = at(.38, 1.71, .2), q = Q.mul(ROLL(.16), Q.axis(1, 0, 0, .28));
  model('skull', head, Q.mul(q, YAW(-PI / 2 + .25)), [.5, .5, .5], [1.2, 1.18, 1.1], .09);
  model('jaw', at(.37, 1.66, .34), Q.mul(q, YAW(-PI / 2 + .25)), [.18, .16, .18], [1.1, 1.08, 1], .08);
  const crown = Q.mul(ROLL(.22), Q.axis(1, 0, 0, .5)), hat = at(.38, 2.09, .33);
  add(CYL, [...hat, 9, ...crown, .66, .045, .62, 1, ...HAT, 0]);
  add(CYL, [...V.add(hat, Q.rot(crown, [0, .2, 0])), 9, ...crown, .38, .36, .38, 1.08, ...HAT, 0]);
  add(CYL, [...V.add(hat, Q.rot(crown, [0, .07, 0])), 8, ...crown, .41, .08, .41, 1.01, .11, .018, .014, .02]);
  for (const s of [-1, 1]) { const shoulder = at(.45 + s * .27, 1.64, .02), elbow = at(.42 + s * .36, 1.36, .22), wrist = at(.41 + s * .09, 1.43, .42); limb(shoulder, elbow, .17, .13, COAT); limb(elbow, wrist, .13, .1, COAT); }
  for (const s of [-1, 1]) model('fist', at(.41 + s * .055, 1.44 + (s > 0 ? .035 : 0), .44), Q.mul(ROLL(s * PI / 2), YAW(s * PI / 2)), [.17, .18, .17], [1.15, 1.05, .9]);
  for (const s of [-1, 1]) {
    const hip = at(.4 + s * .14, 1.14, .05), knee = at(.42 + s * .26, 1.37, .55), foot = at(.45 + s * .34, .82 + s * .06, .72);
    limb(hip, knee, .24, .18, LEG); limb(knee, foot, .17, .11, LEG);
    model('boot', [foot[0] + .02, foot[1] - .17, foot[2] + .05], Q.mul(ROLL(s * .2), YAW(-PI / 2 + s * .3)), [.34, .28, .33], [.75, .68, .62]);
  }
}

// ---- what the picture remembers of him
export function createExtras(A) {
  let t = 0, G0 = null, look = 0, tape = 9, noted = 0, seen = false, spot = 0;
  function update(G, dt) {
    if (G !== G0) { G0 = G; look = 0; tape = 9; noted = 0; seen = false; }
    if (G.L.id !== 'quarter') return;
    t += dt; tape += dt; const p = G.p;
    look = clamp(look + (!p.dead && p.y < -1 && p.x > 594 && p.x < 608 ? dt * 1.6 : -dt * .8), 0, 1.6);
    const here = !p.dead && p.x > 427 && p.x < 434.5 && Math.abs(p.y - 8) < 1.5;
    if (here && !seen) { tape = 0; spot = p.x; } if (tape < 1.6 && Math.abs(p.x - spot) > 1.5) tape = 1.6; // he walks off: the tape is wound in
    seen = here || seen && p.x > 424 && p.x < 437;
    if (tape > .5 && tape < 9) noted = Math.max(noted, 1); if (tape > 1.5 && tape < 9) noted = 2;
  }
  function draw(G, o) {
    if (G.L.id !== 'quarter') return;
    const { near } = o;
    if (near(431)) angel(G, o);
    if (near(601)) night(G, o);
    if (near(102)) sack(o);
    for (const [k, x, y, s, lean] of STONES) if (near(x)) stone(o, A.ids[k], x, y, s, lean);
  }
  // Stones with something on them, behind the way.
  const STONES = [['q_epi1', 271.5, 8, 1.22, .04], ['q_epi2', 405.5, 8, 1.18, -.05], ['q_epi3', 463, 8, 1.26, .03], ['q_epi4', 726.5, -8, 1.22, -.04]];
  function stone({ add }, id, x, y, s, lean) {
    const q = ROLL(lean), at = (dx, dy, z) => [x + dx * Math.cos(lean) - dy * Math.sin(lean), y + dx * Math.sin(lean) + dy * Math.cos(lean), z];
    const c = [.2, .195, .19], z = -1.75, w = EPI * s;
    box(add, x, y + .08, z, w + .3, .16, .5, V.mul(c, .8), 1, I, .05);
    box(add, ...at(0, .14 + s / 2, z), w + .12, s + .08, .2, c, 1, q, .05);
    add(CYL, [...at(0, .18 + s, z), 1, ...Q.mul(q, Q.axis(1, 0, 0, PI / 2)), w + .12, .2, .5, 1, ...c, 0]); // the rounded head
    add(id, [...at(0, .14, z + .075), 10, ...q, s, s, s, 0, 1.05, 1.02, .98, .06]);
  }
  // The angel measures whoever passes: a yellow tape from his hand to the top of the skull, and a slate at his feet.
  function angel(G, o) {
    const { add } = o, e = G.L.EGGS.find(q => q.id === 'ruler'); if (!e) return;
    const x = e.x + .1, y = 8, p = G.p;
    add(A.ids['q_slate' + noted], [x + 1.02, y + .02, -.62, 10, ...ROLL(-.07), 1.05, 1.05, 1.05, 0, 1.1, 1.1, 1.1, .1]);
    if (tape > 1.9) return;
    const out = clamp(tape / .35, 0, 1) * clamp((1.9 - tape) / .3, 0, 1), from = [x - .35, y + 2.25, -.5], hx = clamp(p.x, spot - 1.5, spot + 1.5), crown = [hx, p.y + 1.62, -.25];
    const to = V.add(from, V.mul(V.sub(crown, from), out)), n = 14, pt = k => { const v = V.add(from, V.mul(V.sub(to, from), k)); v[1] -= Math.sin(k * PI) * .3 * out; return v; };
    for (let i = 0; i < n; i++) { bar(add, pt(i / n), pt((i + 1) / n), .06, .06, [.95, .72, .1], 8, .45); if (i % 2) ball(add, ...V.add(pt(i / n), [0, 0, .04]), .045, INK, 8); }
    if (out > .95) { // its end: a brass hook held level over his head, and a second tape that drops to his heels
      box(add, hx, p.y + 1.63, -.2, .46, .04, .06, BRASS, 4, I, .01, .5);
      const fall = clamp((tape - .45) / .4, 0, 1), h = 1.6 * fall, bx = hx - p.f * .42;
      if (fall) { box(add, bx, p.y + 1.62 - h / 2, -.35, .07, h, .02, [.95, .72, .1], 8, I, .004, .4); for (let yy = .1; yy < h; yy += .2) box(add, bx, p.y + 1.62 - yy, -.33, .07, .022, .01, INK, 8, I, .001); }
      ball(add, hx, p.y + 1.63, -.15, .07, [1, .75, .3], 5, 2);
    }
  }
  // Three ghosts at cards. They have their eyes on the table until somebody drops in; then one after another looks up.
  function night(G, o) {
    const { add, late, P, lights } = o, e = G.L.EGGS.find(q => q.id === 'break'); if (!e) return;
    const y = -3.2, tx = e.x + 3.4, p = G.p, PALE = [.19, .31, .42], HEM = [.1, .17, .25];
    [[-1.12, -1.72, .75, 0], [.06, -2.12, 0, .28], [1.16, -1.72, -.75, .55]].forEach(([dx, z, turn, wait], i) => {
      const k = clamp(look - wait, 0, 1), up = k * k * (3 - 2 * k), x = tx + dx, bob = Math.sin(t * 1.3 + i * 2.1) * .035;
      bar(add, [x, y + .12 + bob, z], [x, y + 1.08 + bob, z], .66, .34, PALE, 8, .3);
      for (let j = 0; j < 5; j++) ball(add, x + (j - 2) * .14, y + .13 + bob + Math.sin(t * 3 + j * 1.9 + i) * .04, z + .12 - Math.abs(j - 2) * .05, [.17, .22, .17], HEM, 8, .28);
      ball(add, x, y + 1.06 + bob, z, [.56, .3, .34], PALE, 8, .3);
      // the head: down over the cards, or round to him
      const yaw = -PI / 2 + mix(turn * .75, clamp((p.x - x) * .3, -1.1, 1.1), up), q = Q.mul(YAW(yaw), ROLL(mix(-.62, .06, up) + Math.sin(t * .9 + i * 2) * .03 * (1 - up)));
      const head = new Rig(add, [x, y + 1.36 + bob + up * .07, z + .08], q, .95, 0);
      if (A.has('skull')) head.model('skull', [-.03, -.21, 0], [.54, .54, .54], null, [.72, 1.02, 1.3], .34); else head.ball([0, 0, 0], .46, PALE, 8, .3);
      if (A.has('jaw')) head.model('jaw', [.07, -.33, 0], [.21, .19, .21], null, [.65, .92, 1.18], .3);
      for (const s of [-1, 1]) { const eye = head.at([.19, .0, s * .11]); ball(late, ...eye, .065 + up * .03, [.45, .85, 1], 5, .5 + up * 3); if (up > .4) P.push(eye[0], eye[1], eye[2] + .08, .17, .03 * up, .09 * up, .13 * up, 0); }
      // arms to the table and a fan of cards in the hands; one of them lays a card now and then
      const play = Math.max(0, Math.sin(t * 1.1 + i * 2.6)) ** 6 * (1 - up), hx = x + turn * .22, hand = [hx, y + 1.02 + play * .16, z + .46];
      for (const s of [-1, 1]) { bar(add, [x + s * .24, y + 1.04 + bob, z], [hand[0] + s * .12, hand[1] - .03, hand[2]], .13, .07, PALE, 8, .28); ball(add, hand[0] + s * .11, hand[1], hand[2], .09, [.55, .72, .85], 3, .2); }
      for (let c = -1; c <= 1; c++) { const cx = hand[0] + c * .075, cy = hand[1] + .09 - Math.abs(c) * .012; box(add, cx, cy, hand[2] + .03 + c * .004, .11, .18, .012, [.72, .68, .55], 8, ROLL(-c * .26), .006, .12); ball(add, cx, cy + .02, hand[2] + .043 + c * .004, [.035, .045, .01], c ? INK : [.45, .03, .02], 8); }
    });
    // on the table: the discards, the stock, the stake
    for (const [dx, dz, a] of [[-.16, .16, .5], [.02, .2, -.3], [.2, .12, .15], [-.04, .05, 1.2]]) box(add, tx + dx, y + .856 + a * .002, -1.5 + dz, .17, .008, .24, [.7, .66, .54], 8, YAW(a), .003, .08);
    box(add, tx + .42, y + .875, -1.32, .16, .05, .23, [.35, .06, .05], 8, YAW(-.2), .008);
    for (let i = 0; i < 6; i++) add(CYL, [tx - .45 + (i % 2) * .09, y + .86 + (i >> 1) * .022, -1.3, 4, ...I, .085, .022, .085, 1, ...BRASS, .25]);
    // the kettle on its little stove
    const kx = e.x + 1.15, kz = -1.95;
    add(CYL, [kx, y + .3, kz, 4, ...I, .62, .6, .62, .86, ...IRON, 0]); for (const s of [-1, 1]) box(add, kx + s * .2, y + .04, kz + .2, .08, .1, .08, IRON, 4);
    box(add, kx, y + .24, kz + .31, .26, .2, .03, [1, .38, .06], 5, I, .02, .7 + .12 * Math.sin(t * 9)); for (const s of [-.07, .05]) box(add, kx + s, y + .24, kz + .33, .025, .22, .02, IRON, 4);
    add(CYL, [kx, y + .62, kz, 4, ...I, .66, .05, .66, 1, ...IRON, 0]);
    ball(add, kx, y + .83, kz, [.52, .42, .52], [.5, .2, .09], 4, .12); add(CYL, [kx, y + 1.04, kz, 4, ...I, .24, .06, .24, .8, ...BRASS, .2]); ball(add, kx, y + 1.11, kz, .09, INK, 4);
    bar(add, [kx + .2, y + .8, kz], [kx + .47, y + 1.04, kz], .12, .055, [.5, .2, .09], 4, .12); add(TOR, [kx - .03, y + 1.08, kz, 4, ...Q.axis(1, 0, 0, PI / 2), .42, .42, .42, .1, ...IRON, 0]);
    for (let i = 0; i < 5; i++) { const k = (t * .45 + i / 5) % 1, a = Math.sin(k * PI) * .22; P.push(kx + .5 + k * .12 + Math.sin(k * 7 + i) * .07, y + 1.07 + k * .8, kz + .1, .08 + k * .2, a * .75, a * .85, a, a * .5); }
    lights.push({ x: kx, y: y + .5, z: -1.2, r: 2.2, c: V.mul(WARM, .35) }, { x: tx, y: y + 1.7, z: -.7, r: 3, c: [.14, .3, .46] });
  }
  // Over the sack: he snores.
  function sack({ add, lights }) {
    const [x, y, z] = SACK;
    for (let i = 0; i < 3; i++) {
      const k = (t * .32 + i / 3) % 1, s = .13 + k * .2, zx = x + .9 + k * .55 + Math.sin(k * 6) * .08, zy = y + 2.3 + k * .9, c = [.65, .8, 1], em = 1.3 * (1 - k * k), w = s * .2, front = .6;
      if (k > .92) continue;
      box(add, zx, zy + s / 2, front, s, w, .02, c, 5, I, .004, em); box(add, zx, zy - s / 2, front, s, w, .02, c, 5, I, .004, em); box(add, zx, zy, front, s * 1.3, w, .02, c, 5, ROLL(PI / 4), .004, em);
    }
    lights.push({ x: x + 1.2, y: y + 2.6, z: z + 1.6, r: 3.6, c: V.mul(WARM, .22) });
  }
  return { update, draw };
}

// What the angel chalks up.
function slate(g, W, H, n, number) {
  g.fillStyle = '#5b3d22'; g.fillRect(0, 0, W, H); g.fillStyle = '#12161a'; g.fillRect(W * .06, H * .05, W * .88, H * .9);
  g.strokeStyle = g.fillStyle = 'rgba(232,232,220,.95)'; g.lineWidth = W * .018; g.lineCap = g.lineJoin = 'round';
  const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * W, y * H)); g.stroke(); };
  if (!n) { g.lineWidth = W * .04; g.strokeStyle = 'rgba(200,200,190,.12)'; line([.2, .3], [.5, .26], [.75, .34]); line([.25, .65], [.7, .58]); return; }
  g.beginPath(); g.arc(W * .34, H * .22, W * .11, 0, 7); g.stroke(); // him
  line([.34, .31], [.34, .52]); line([.2, .42], [.34, .35], [.48, .42]); line([.24, .66], [.34, .52], [.44, .66]);
  line([.66, .12], [.66, .66]); for (const [y, d] of [[.12, 1], [.66, -1]]) line([.6, y + d * .06], [.66, y], [.72, y + d * .06]);
  if (n < 2) return;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${H * .17}px "Palatino Linotype", Palatino, Georgia, serif`; g.fillText(number, W / 2, H * .82, W * .8);
  g.lineWidth = W * .012; line([.77, .3], [.85, .22], [.9, .3], [.87, .58], [.8, .58], [.77, .3]); // what it goes into
}
