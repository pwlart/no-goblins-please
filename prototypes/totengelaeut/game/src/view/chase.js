// The Great Chicken Chase as a picture: Nib, the ghost, the rubber chicken and the parade, the skulls on the six shelf
// places, the rail for the rolling head, and what being stamped or robbed does to him. All from G.chase, G.s, G.p and
// G.keep (events are lost on load); nothing here changes the rules. The head itself is drawn by the view at its thief
// (G.s), except on the shelves, where it has to look like the others and is drawn here.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { Rig, drawSkull, BONE, DARK, IRON, WOOD } from './actors.js';
import { jawAt } from '../laugh.js';
import { CHASE } from '../sim/chase.js';
import { DT } from '../sim/core.js';

const PI = Math.PI, YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const facing = (d, k = .5) => YAW(d > 0 ? -k : -PI + k), BRASS = [.62, .45, .17], SKIN = [.21, .27, .13];
export const PERCH = .75, DECK = 1.18; // the head above a shelf place (where the rules hold it), the cushion of the plinth
const SHELF_Z = -.35;

// ---- what the view asks about the head
export const headHidden = G => G.chase?.r === 2 && G.chase.st === 'hide' && G.s.st === 'stolen';
export const headLight = G => headHidden(G) && !(G.chase.known > 0) ? 0 : 1; // its glow would give the place away
// How the head looks while a thief has it, and back on his neck the wrong way round. turn: the yaw it has when all is well.
export function headLook(G, t, turn) {
  const c = G.chase, s = G.s;
  if (s.st === 'home') return s.turned ? { q: Q.mul(YAW(-PI - turn), ROLL(.07 * Math.sin(t * 2.2))) } : null;
  if (s.st !== 'stolen' || !c) return null;
  if (c.r === 1 && c.st === 'roll') return { q: Q.mul(ROLL(-s.x * 3.6), YAW(-.5)), jaw: .25 + .35 * Math.abs(Math.sin(t * 9)) };
  return { q: Q.mul(YAW(-1.15), ROLL(Math.sin(t * 5) * .15)), jaw: .12 + .35 * Math.max(0, Math.sin(t * 11)) };
}

// Under the stamp: everything of his that goes through the sink lies flat about his feet, and springs up at the end.
// While Nib dashes to the next shelf he and the head pass in front of the boards, so both stay in plain sight.
const DASH = 1.3;
export const headZ = G => G.chase?.r === 2 && G.chase.st === 'dash' && G.s.st === 'stolen' ? DASH : 0;
export function flatten(G, px, py) {
  const f = G.p.flat; if (!(f > 0)) return null;
  const k = clamp(f / .18, 0, 1), kx = mix(1, 1.45, k), ky = mix(1, .24, k);
  const at = p => [px + (p[0] - px) * kx, py + (p[1] - py) * ky, p[2]];
  return { at, sink: out => (m, d) => {
    const o = d.slice(), q = [d[4], d[5], d[6], d[7]]; [o[0], o[1]] = at(d);
    for (let i = 0; i < 3; i++) { const a = Q.rot(q, [+(i === 0), +(i === 1), +(i === 2)]); o[8 + i] *= Math.hypot(a[0] * kx, a[1] * ky, a[2]); }
    out(m, o);
  } };
}

// ---- the rubber chicken. p: its feet, d: where it looks, o: { spin, squash, h, z }
function chicken(A, add, [x, y, z], d, o = {}) {
  const h = o.h ?? .78, sq = o.squash ?? 0, mid = h * .36, rig = new Rig(add, [x, y + mid, z], Q.mul(facing(d, .3), ROLL(o.spin ?? 0)), 1, .3);
  if (A.has('chicken')) return rig.model('chicken', [0, -mid * (1 - sq * .12), 0], [h * (1 + sq * .1), h * (1 - sq * .12), h * (1 + sq * .1)], null, [2.6, 2.4, 1.7], .16);
  const Y = [.95, .72, .08], b = rig.sub([0, -mid, 0]); b.ball([-.04 * h, .34 * h, 0], [.55 * h, .42 * h * (1 - sq * .2), .42 * h], Y, 8); b.seg([.12 * h, .42 * h, 0], [.3 * h, .82 * h, 0], .14 * h, .11 * h, Y, 8); b.ball([.32 * h, .86 * h, 0], .22 * h, Y, 8);
  b.part(BOX, [.46 * h, .83 * h, 0], [.16 * h, .07 * h, .1 * h], [.85, .25, .03], 8, null, .01); b.ball([.31 * h, .99 * h, 0], .1 * h, [.7, .03, .02], 8); for (const s of [-1, 1]) b.seg([0, .18 * h, s * .1 * h], [.02 * h, 0, s * .12 * h], .04 * h, .03 * h, [.85, .4, .05], 8);
}

// ---- Nib. n: feet at (x, y). head: where the head is, if he carries it.
function nib(G, { A, add, late, P }, x, y, o) {
  const { d, t, run = 0, head = null, past = 0, throwing = false, z = 0 } = o, hop = Math.abs(Math.sin(t * 13)) * .09 * run, lean = -d * (.12 * run + .3 * Math.abs(past));
  const rig = new Rig(add, [x, y + hop, z], facing(d), 1, .35);
  const body = new Rig(add, [x, y + hop, z], Q.mul(ROLL(lean), facing(d)), 1, .35);
  if (A.has('nib')) body.model('nib', [0, 0, 0], 1.2, null, [1.75, 1.65, 1.45], .1);
  else { body.ball([0, .5, 0], [.45, .55, .45], [.20, .13, .08], 8); body.ball([.04, .96, 0], .4, SKIN, 8); for (const s of [-1, 1]) { body.seg([0, .28, s * .12], [.04 + Math.sin(t * 13) * .2 * run * s, 0, s * .14], .11, .09, SKIN, 8); body.part(BOX, [-.02, 1.05, s * .24], [.07, .08, .2], SKIN, 8, Q.axis(1, 0, 0, -s * .5), .02); } }
  const sleeve = [.34, .24, .14], arm = (s, to) => { const sh = body.at([.02, .7, s * .2]), elbow = V.add(V.mul(V.add(sh, to), .5), [-d * .12, -.04, s * .08]); for (const [a, b, c, w] of [[sh, elbow, sleeve, .1], [elbow, to, SKIN, .085]]) { const u = V.sub(b, a), l = V.len(u) || .01; add(CYL, [...V.mul(V.add(a, b), .5), 8, ...Q.fromY(V.mul(u, 1 / l)), w, l, w, .85, ...c, .08]); } add(SPH, [...to, 8, 0, 0, 0, 1, .13, .13, .13, 0, ...SKIN, .1]); };
  if (head) for (const s of [-1, 1]) arm(s, [head[0] + s * .05 - d * .05, head[1] - .2, head[2] + s * .23]); // held up high, both hands
  else if (throwing) arm(1, rig.at([.35, 1.45, .28]));
  if (past) for (let i = 1; i < 6; i++) P.push(x - past * i * .32, y + .55 + Math.sin(i * 2.6) * .25, z + .1, .34 - i * .04, .10 / i, .09 / i, .07 / i, 0);
}

// ---- the ghost, with the head between its hands (the model reaches forward, they meet about (.42, .54) of its height).
function ghost(G, { A, add, late, P, lights }, g, t, k) {
  const d = g.d > 0 ? 1 : -1, h = 1.85 * k, q = facing(d, .55), bob = Math.sin(t * 3.1) * .05 * k;
  const turn = Q.mul(ROLL(-d * (.08 + Math.sin(t * 2.3) * .05) + (1 - k) * t * 9), q), head = [g.x, g.y + .3, 0]; // (it tumbles about the head in the chute)
  const base = V.add(V.sub(head, Q.rot(turn, [.42 * h, .54 * h, 0])), [0, bob, 0]), rig = new Rig(add, base, turn, 1, .2);
  if (A.has('ghost')) rig.model('ghost', [0, 0, 0], h, null, [1.5, 2.2, 2.1], .5);
  else { const C = [.45, .75, .70]; rig.part(CYL, [0, .38 * h, 0], [.62 * h, .72 * h, .55 * h], C, 8, null, .4, .6); rig.ball([0, .78 * h, 0], .42 * h, C, 8, .6); for (const s of [-1, 1]) { rig.seg([.05 * h, .58 * h, s * .2 * h], [.42 * h, .54 * h, s * .14 * h], .09 * h, .07 * h, C, 8, .6); rig.ball([.18 * h, .82 * h, s * .09 * h], .08 * h, DARK, 0); } }
  const mid = V.add(base, [0, .5 * h, 0]); P.push(mid[0] - d * .1, mid[1], -.5, 2.6 * k, .016, .072, .064, 0); lights.push({ x: mid[0], y: mid[1], z: 1.0, r: 4, c: [.25, .95, .82] });
  for (let i = 0; i < 9; i++) { const u = (t * .7 + i / 9) % 1; P.push(mid[0] - d * (.35 + u * 1.5) * k, base[1] + .15 * k + u * .5 + Math.sin(t * 2 + i * 2.1) * .16, -.3 + (i % 3) * .2, (.17 - u * .1) * k, .05 * (1 - u), .28 * (1 - u), .24 * (1 - u), 0); }
}

// ---- the shelf places: the same skull on each, on a turned stand. known: s since it began to laugh, under 0 while it keeps still.
function perched(G, { A, add, late, P, lights, t }, s, i, real, since, empty) {
  const laughs = real && since >= 0, jaw = laughs ? jawAt(since % 2.1) * 1.1 + .05 : .04, hop = laughs ? Math.abs(Math.sin(since * 10)) * .11 * (jawAt(since % 2.1) > .1 ? 1 : .2) : 0;
  const stand = new Rig(add, [s.x, s.y, SHELF_Z], Q.axis(0, 1, 0, 0), 1, .2);
  stand.part(CYL, [0, .04, 0], [.62, .08, .5], WOOD, 6, null, 1); stand.part(CYL, [0, .24, 0], [.2, .36, .2], WOOD, 6, null, 1.25); stand.part(CYL, [0, .45, 0], [.56, .09, .46], BRASS, 4, null, .9);
  if (empty) return;
  const q = Q.mul(YAW(-1.15 + Math.sin(i * 7.3) * .22), ROLL(laughs ? .18 + Math.sin(since * 9) * .09 : Math.sin(i * 3.1) * .05));
  const rig = new Rig(late, [s.x, s.y + PERCH + hop, SHELF_Z], q, 1, laughs ? .75 : .55);
  drawSkull(rig, laughs ? 11 : 5, jaw, laughs && since % .5 < .13 ? 1 : 0); // it blinks while it laughs, and only it, and only then
  if (!laughs) return void P.push(s.x, s.y + PERCH, SHELF_Z - .2, .95, .075, .07, .055, 0); // a pale bloom behind the bone
  for (const z of [-1, 1]) { const e = rig.at([.24, 0, z * .117]); P.push(e[0], e[1], e[2] + .05, .28, .34, .105, .012, 0); }
  P.push(s.x, s.y + PERCH, SHELF_Z - .2, 1.6, .13, .065, .012, 0); lights.push({ x: s.x, y: s.y + PERCH + .35, z: .7, r: 3.6, c: [2.3, 1.15, .34] });
  for (let k = 0; k < 6; k++) { const u = (since * 1.3 + k / 6) % 1, an = -.3 + k * .72; P.push(s.x + Math.cos(an) * (.35 + u * .6), s.y + PERCH + Math.sin(an) * (.35 + u * .6), .1, .11 * (1 - u) + .02, 1.1 * (1 - u), .62 * (1 - u), .1 * (1 - u), 0); }
}

// ---- hobnails as a find and as grave goods (finds.js): a pair of soles shown from below, shod with bright nail heads.
export function drawHobnails(x, y, z, s, c, q) {
  const at = p => V.add([x, y, z], Q.rot(q, V.mul(p, s))), part = (m, p, w, col, mat, r, bev, em) => c.add(m, [...at(p), mat, ...r, w[0] * s, w[1] * s, w[2] * s, bev * s, ...col, em]);
  for (const d of [-1, 1]) {
    const lean = ROLL(-d * .16), r = Q.mul(q, lean), side = Q.mul(r, Q.axis(1, 0, 0, PI / 2)), on = (u, v, f) => V.add([d * .14, 0, 0], Q.rot(lean, [u, v, f]));
    part(CYL, on(0, .34, 0), [.22, .07, .30], [.40, .21, .09], 6, side, 1, .14); part(CYL, on(0, .11, 0), [.19, .09, .20], [.30, .15, .07], 6, side, 1, .14); part(BOX, on(0, .2, -.01), [.14, .1, .05], [.36, .19, .08], 6, r, .015, .14);
    for (const [u, v] of [[-.065, .42], [.065, .42], [0, .45], [-.075, .33], [.075, .33], [0, .35], [-.05, .25], [.05, .25], [-.05, .11], [.05, .11], [0, .06]]) part(SPH, on(u, v, .05), [.045, .045, .04], [.95, .92, .82], 4, r, 0, .42);
  }
}

// The rail on which the head rolls off to the shelves in round 1, and the mouth of the pipe it goes into. Only the
// picture leaves the straight way the rules roll the head: over a crate the rail humps, and before the pipe it bends
// back, so that Klapper walks in front of the mouth and not through it.
const RAIL_Z = -.34, PIPE_Z = -1.15, smooth = k => { const u = clamp(k, 0, 1); return u * u * (3 - 2 * u); };
const railY = L => L.pipe.y - .28, bend = (L, x) => smooth((x - (L.pipe.x - 3.2)) / 2.4); // 0 straight .. 1 behind
function hump(G, x) {
  const y = railY(G.L.CHASE); let up = 0;
  for (const s of G.L.SOLIDS) if (s.kind === 'crate' && s.y0 < y && s.y1 > y - .3) up = Math.max(up, (s.y1 + .17 - y) * smooth(Math.min(x - s.x0 + 1.6, s.x1 + 1.6 - x) / 1.5));
  return up;
}
// Where the head is drawn: rolling, it is lifted only as far as the rail as drawn needs (no pop at a catch beside the crate); dashing, it passes in front. p: where the rules have it.
export function headPic(G, p) {
  if (G.chase?.r === 1 && G.chase.st === 'roll' && G.s.st === 'stolen') { p[1] += Math.max(0, hump(G, p[0]) - Math.max(0, p[1] - G.L.CHASE.pipe.y)); p[2] = PIPE_Z * bend(G.L.CHASE, p[0]) || 0; }
  else p[2] = headZ(G);
  return p;
}
// Where a post can stand: on floor at the walkway's height that neither moves nor carries a crate; one more at each end
// of such a stretch, so that the rail is held on both sides of the dip and of the belt.
export function railPosts(G) {
  const L = G.L.CHASE, x0 = L.enter[1] + .5, x1 = L.pipe.x - .3, firm = G.L.SOLIDS.filter(s => s.kind === 'house' && s.y1 === L.hen.y && s.x1 > x0 && s.x0 < x1);
  const free = x => x >= x0 && x <= x1 && firm.some(s => x > s.x0 + .1 && x < s.x1 - .1) && !G.L.SOLIDS.some(s => s.kind === 'crate' && x > s.x0 - .2 && x < s.x1 + .2);
  const ends = firm.flatMap(s => [s.x0 + .3, s.x1 - .3]).filter(free), posts = [...ends];
  for (let x = x0 + .2; x < x1; x += 3) if (free(x) && ends.every(e => Math.abs(e - x) > 1.2)) posts.push(x);
  return posts.sort((u, v) => u - v);
}
function rail(G, { add, near }) {
  const L = G.L.CHASE, y = railY(L), x0 = L.enter[1] + .5, x1 = L.pipe.x, z = x => mix(RAIL_Z, PIPE_Z, bend(L, x)), at = x => [x, y + hump(G, x), z(x)];
  const bar = new Rig(add, [0, 0, 0]), curved = x => hump(G, x) > 0 || hump(G, x + .3) > 0 || x > x1 - 3.5 && x < x1 - .7;
  for (let x = x0, n; x < x1; x = n) {
    n = Math.min(x1, x + (curved(x) ? .3 : 1.5)); if (!near(x)) continue;
    for (const dz of [-.13, .13]) bar.seg(V.add(at(x), [0, 0, dz]), V.add(at(n), [0, 0, dz]), .07, .07, BRASS, 4, .05);
  }
  for (const x of railPosts(G)) {
    if (!near(x)) continue; const [, top, pz] = at(x);
    add(BOX, [x, top - .06, pz, 4, 0, 0, 0, 1, .12, .07, .38, .015, ...IRON, 0]); add(CYL, [x, (top - .06 + L.hen.y) / 2, pz, 4, 0, 0, 0, 1, .09, top - .06 - L.hen.y, .09, 1, ...IRON, 0]);
  }
  if (!near(x1)) return;
  const py = L.pipe.y - .02; add(CYL, [x1 + .8, py, PIPE_Z, 4, ...ROLL(PI / 2), .92, 1.5, .92, 1, .30, .23, .14, 0]); add(CYL, [x1 + 1.55, (py + L.hen.y) / 2, PIPE_Z, 4, 0, 0, 0, 1, .7, py - L.hen.y, .7, 1, .30, .23, .14, 0]);
  for (const x of [x1 + .06, x1 + .7, x1 + 1.5]) add(TOR, [x, py, PIPE_Z, 4, ...ROLL(PI / 2), 1.02, .9, 1.02, x === x1 + .06 ? .11 : .06, ...BRASS, .08]);
  add(CYL, [x1 + .04, py, PIPE_Z, 0, ...ROLL(PI / 2), .74, .02, .74, 1, .004, .003, .002, 0]);
}

export function drawChase(G, v) {
  const L = G.L.CHASE; if (!L) return;
  const { A, add, late, P, lights, t, a, near } = v, c = G.chase, p = G.p, own = id => G.keep.eggs.includes(id), lag = (1 - a) * DT;
  rail(G, v);

  // the six shelf places: five decoys and him, or five and an empty one while he is carried about
  L.spots.forEach((s, i) => {
    const his = c?.r === 2 && i === c.spot; if (!near(s.x)) return;
    perched(G, v, s, i, his, his && c.known > 0 ? CHASE.known - c.known : -1, his && c.st !== 'hide');
  });

  // the chicken: on its cushion, under his arm, in the air, and three by three on the belt
  if (!own('hen')) { if (near(L.hen.x)) chicken(A, add, [L.hen.x, L.hen.y + DECK, SHELF_Z], -1, { h: .85, squash: Math.max(0, Math.sin(t * 2)) * .25 }); }
  else if (!c?.hen && !p.dead && !v.hide && !(p.build > 0)) {
    const flat = flatten(G, v.px, v.py), f = p.f > 0 ? 1 : -1, sink = flat ? flat.sink(add) : add;
    chicken(A, sink, [v.px - f * .16, v.py + .52, .36], f, { h: .52, spin: f * (.22 + (p.ground ? Math.sin(t * 11) * .05 * Math.min(1, Math.abs(p.vx) / 4) : .2)) });
  }
  const h = c?.hen;
  if (h) {
    const n = c.nib, hug = c.r === 1 && h.held > 0 && Math.abs(h.x - n.x) < .6, flying = !h.ground, d = Math.abs(h.vx) > .3 ? Math.sign(h.vx) : p.f;
    if (hug) chicken(A, add, [n.x + n.d * .34, n.y + .42, .34], -n.d, { h: .66, squash: .5 + .4 * Math.sin(t * 17), spin: .25 });
    else if (near(h.x)) {
      const x = h.x - (h.vx || 0) * lag, y = h.y - (h.vy || 0) * lag;
      chicken(A, add, [x, y, .15], d, flying ? { spin: -d * h.t * 11 } : { squash: Math.max(0, .9 - (h.t % .5) * 3) });
      if (flying) for (let i = 1; i < 5; i++) P.push(x - h.vx * i * .02, y + .28 - h.vy * i * .02, .15, .24 - i * .04, .18 / i, .13 / i, .02 / i, 0);
    }
  }
  for (const [i, o] of (c?.hens ?? []).entries()) if (near(o.x)) { const s = Math.sin(o.t * 13); chicken(A, add, [o.x - CHASE.press.belt * lag, o.y + Math.max(0, s) * .1, (i % 3 - 1) * .2], 1, { squash: Math.max(0, -s), spin: Math.sin(o.t * 6.5) * .13 }); }

  if (c) {
    const n = c.nib, away = c.r === 2 && c.st !== 'dash'; // hidden, or gone with the ghost
    if (!away && near(n.x)) {
      const x = n.x - (n.vx || 0) * lag, y = n.y - (n.vy || 0) * lag, dash = c.r === 2, carries = c.r === 1 ? c.st !== 'roll' : dash || c.st === 'hand' && !!n.has, k = c.press;
      const d = dash ? Math.sign(L.spots[c.spot].x - n.x) || 1 : n.d > 0 ? 1 : -1, z = dash ? DASH : -.5 * clamp(1.4 - Math.abs(x - p.x), 0, 1); // on the same spot he steps behind Klapper: that one stays in sight
      nib(G, v, x, y, { d, t: n.t, z, run: dash || Math.abs(n.vx || 0) > .5 ? 1 : 0, past: c.r === 1 && c.past ? c.past : 0, throwing: !!(k?.on && k.nib && k.t < .4), head: carries && G.s.st === 'stolen' ? [x, G.s.y - (dash ? 0 : (n.vy || 0) * lag), headZ(G)] : null });
      // caught, not yet for good: he sees stars
      if (c.r === 1 && c.st === 'run' && n.n > 0 && n.inv > .4) for (let i = 0; i < 3; i++) { const an = t * 6 + i * 2.09, q = [x + Math.cos(an) * .45, y + .95 + Math.sin(an * 2) * .05, Math.sin(an) * .45]; late(SPH, [...q, 5, 0, 0, 0, 1, .1, .1, .1, 0, 1, .82, .25, 4]); P.push(...q, .2, .16, .12, .025, 0); }
    }
    const g = c.ghost;
    if (g && near(g.x)) ghost(G, v, g, t, c.st === 'gulp' ? clamp(1 - (c.t / CHASE.gulp) ** 2, .12, 1) : 1);
  }
}
