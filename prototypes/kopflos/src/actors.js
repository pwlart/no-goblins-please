// Characters are built every frame from the same few primitives. `Rig` places parts in a character's own space:
// X is forward, Y is up, Z points at the camera side.
const BONE = [.78, .73, .6], DARK = [.015, .012, .01], RUST = [.5, .3, .2], EYE = [1, .6, .18];
class Rig {
  constructor(sink, pos, q = [0, 0, 0, 1], s = 1) { this.k = sink; this.p = pos; this.q = q; this.s = s; }
  sub(p, q = [0, 0, 0, 1], s = 1) { return new Rig(this.k, this.at(p), Q.mul(this.q, q), this.s * s); }
  at(p) { return V.add(this.p, Q.rot(this.q, V.mul(p, this.s))); }
  part(m, p, sc, c, mat, q, bev = .04, em = 0) { const w = this.at(p), s = this.s, r = q ? Q.mul(this.q, q) : this.q; this.k(m, [w[0], w[1], w[2], mat, r[0], r[1], r[2], r[3], sc[0] * s, sc[1] * s, sc[2] * s, m === BOX ? bev * s : bev, c[0], c[1], c[2], em]); }
  ball(p, d, c, mat, em) { this.part(SPH, p, Array.isArray(d) ? d : [d, d, d], c, mat, null, 0, em); }
  seg(a, b, d0, d1, c, mat, em) { const d = V.sub(b, a), l = V.len(d) || .01; this.part(CYL, V.mul(V.add(a, b), .5), [d0, l, d0], c, mat, Q.fromY(V.mul(d, 1 / l)), d1 / d0, em); }
  bone(a, b, w) { this.seg(a, b, w, w * .8, BONE, 3); this.ball(a, w * 1.5, BONE, 3); this.ball(b, w * 1.45, BONE, 3); }
}
function joint(a, b, l1, l2, bend) { const dx = b[0] - a[0], dy = b[1] - a[1], D = Math.min(Math.hypot(dx, dy), l1 + l2 - .001) || .001, k = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)) * bend, L = Math.hypot(dx, dy) || 1; return [a[0] + dx / L * k - dy / L * h, a[1] + dy / L * k + dx / L * h, (a[2] + b[2]) / 2]; }

function drawSkull(rig, em, jaw = 0) {
  rig.ball([-.02, .05, 0], [.56, .5, .48], BONE, 3); rig.part(BOX, [.13, -.1, 0], [.28, .2, .32], BONE, 3, null, .07);
  rig.part(BOX, [.1, -.23 - jaw * .1, 0], [.3, .09, .3], BONE, 3, Q.axis(0, 0, 1, -jaw * .4), .04);
  for (const z of [-1, 1]) { rig.ball([.19, .02, z * .11], [.14, .17, .15], DARK, 0); rig.ball([.235, .02, z * .115], .085, EYE, 5, em); rig.part(BOX, [.2, .125, z * .11], [.12, .045, .17], BONE, 3, Q.axis(1, 0, 0, z * .3), .02); }
  rig.part(BOX, [.268, -.075, 0], [.03, .07, .05], DARK, 0); for (let i = -2; i < 3; i++) rig.part(BOX, [.262, -.175, i * .05], [.03, .065, .038], [.9, .86, .72], 3, null, .01);
}

// o: phase, speed 0..1, air velocity, throw timer, armour, breath time
function drawHero(rig, o) {
  const s = o.speed, ph = o.phase, air = !o.ground, bob = air ? 0 : Math.abs(Math.sin(ph)) * .07 * s + Math.sin(o.t * 2.4) * .012, lean = s * .16;
  const pel = [-.02, .52 + bob, 0], chest = [lean * .45, .9 + bob, 0], neck = [lean * .7, 1.1 + bob, 0];
  for (const z of [-1, 1]) {
    const a = ph + (z > 0 ? 0 : Math.PI); let f = [Math.cos(a) * .36 * s + z * .05 * (1 - s), Math.max(0, Math.sin(a)) * .27 * s + .05, z * .13];
    if (air) f = z > 0 ? [.22, .2 + (o.vy > 0 ? .1 : 0), .13] : [-.22, .1 - (o.vy > 0 ? .08 : 0), -.13];
    const hip = [pel[0], pel[1], z * .1], k = joint(hip, f, .27, .27, 1); rig.bone(hip, k, .085); rig.bone(k, f, .075); rig.part(BOX, [f[0] + .06, f[1] - .01, f[2]], [.24, .08, .12], BONE, 3);
  }
  rig.part(BOX, pel, [.2, .13, .3], BONE, 3, null, .06);
  for (let i = 0; i < 4; i++) rig.part(BOX, [pel[0] + (neck[0] - pel[0]) * (i + .7) / 4.4, pel[1] + .13 * (i + .7), 0], [.09, .085, .09], BONE, 3, null, .03);
  for (let i = 0; i < 4; i++) rig.part(TOR, [chest[0] - .01 * i, chest[1] + .13 - i * .085, 0], [.3 - i * .025, .32, .38 - i * .035], BONE, 3, Q.axis(0, 0, 1, -.25), .085);
  rig.ball([chest[0], chest[1], 0], .1, [.2, .8, 1], 5, 2.2); // the ember that keeps him going
  for (const z of [-1, 1]) {
    const sh = [chest[0], chest[1] + .15, z * .24]; let h = [chest[0] - Math.cos(ph + (z > 0 ? 0 : Math.PI)) * .3 * s + .1, chest[1] - .27 + s * .08, z * .28];
    if (air) h = [.25 * z, chest[1] + .2, z * .34]; if (o.thr > 0 && z > 0) { const k = 1 - o.thr / .28; h = [chest[0] - .35 + k * .9, chest[1] + .42 - k * .35, .24]; } if (o.grope) h = [chest[0] + .45, chest[1] + .12 + Math.sin(o.t * 9 + z) * .06, z * .2];
    const e = joint(sh, h, .23, .23, -1); rig.bone(sh, e, .07); rig.bone(e, h, .06); rig.ball(h, .12, BONE, 3);
  }
  if (o.armour) { rig.part(CYL, [chest[0], chest[1] - .01, 0], [.44, .4, .5], RUST, 4, Q.axis(0, 0, 1, Math.PI - lean), .8); rig.part(BOX, [chest[0] + .2, chest[1] + .02, 0], [.06, .32, .08], [.62, .42, .25], 4); for (const z of [-1, 1]) rig.ball([chest[0], chest[1] + .19, z * .27], [.25, .2, .22], RUST, 4); rig.part(CYL, [pel[0], pel[1] + .06, 0], [.4, .1, .42], [.25, .15, .1], 6, null, 1); }
  return neck;
}

const GREEN = [.24, .42, .13], HABIT = [.3, .19, .12];
function drawNib(rig, o) {
  const b = Math.abs(Math.sin(o.ph)) * .08, w = Math.sin(o.ph);
  for (const z of [-1, 1]) { const a = o.ph + (z > 0 ? 0 : Math.PI); rig.part(BOX, [Math.cos(a) * .25 * o.sp, .07 + Math.max(0, Math.sin(a)) * .2 * o.sp, z * .13], [.27, .13, .16], GREEN, 8, null, .05); }
  rig.part(CYL, [-.03, .42 + b, 0], [.78, .68, .7], HABIT, 6, Q.axis(0, 0, 1, w * .07), .5); rig.part(TOR, [0, .43 + b, 0], [.56, .6, .52], [.75, .62, .35], 0, null, .06);
  const h = rig.sub([.05, .9 + b, 0], Q.axis(0, 0, 1, w * .09));
  h.ball([0, 0, 0], [.52, .44, .5], GREEN, 8); h.part(CYL, [.32, -.03, 0], [.13, .3, .13], GREEN, 8, Q.axis(0, 0, 1, -1.75), .25);
  for (const z of [-1, 1]) { h.part(CYL, [-.06, .1, z * .42], [.2, .55, .08], GREEN, 8, Q.mul(Q.axis(1, 0, 0, z * (1.15 + w * .15)), Q.axis(0, 0, 1, .2)), .02); h.ball([.2, .06, z * .12], [.12, .17, .15], [1, .92, .5], 5, .8); h.ball([.258, .05, z * .115], .055, DARK, 0); }
  h.part(BOX, [.2, -.13, 0], [.12, .04, .24], [.05, .02, .02], 0); h.part(BOX, [.25, -.1, .06], [.03, .07, .04], [.9, .9, .75], 3);
  h.part(CYL, [-.12, .1, 0], [.62, .34, .6], HABIT, 6, Q.axis(0, 0, 1, .5), .35);
  for (const z of [-1, 1]) rig.seg([0, .62 + b, z * .24], o.carry ? [.06, 1.33 + b, z * .2] : [.36, .62 + b + w * .1, z * .26], .17, .1, o.carry ? HABIT : GREEN, 6);
}
function drawHen(rig, t) { const Y = [.95, .72, .12], s = 1 + Math.sin(t * 22) * .12; rig.ball([0, .15, 0], [.4, .27 * s, .24], Y, 8, .12); rig.seg([.13, .2, 0], [.27, .45, 0], .11, .08, Y, 8, .12); rig.ball([.29, .5, 0], .15, Y, 8, .12); rig.part(CYL, [.4, .5, 0], [.07, .13, .07], [1, .35, .1], 8, Q.axis(0, 0, 1, -1.57), .1); rig.part(BOX, [.28, .59, 0], [.12, .08, .03], [.9, .1, .08], 8); for (const z of [-1, 1]) rig.seg([-.12, .1, z * .06], [-.35, .02, z * .1], .05, .04, [1, .45, .1], 8); }
function drawCandle(rig, t, out) {
  const w = Math.sin(t * 7), W = [.8, .72, .52], q = Q.axis(0, 0, 1, w * .1), b = rig.sub([0, .1, 0], q);
  for (const z of [-1, 1]) rig.seg([z * w * .13, .02, z * .14], [0, .3, z * .12], .1, .09, W, 8);
  b.part(CYL, [0, .5, 0], [.62, .72, .62], W, 8, null, .86, .05); b.ball([0, .86, 0], [.6, .16, .6], W, 8, .12); for (let i = 0; i < 7; i++) { const a = i * .9, l = .16 + (i * 37 % 5) * .07; b.seg([Math.cos(a) * .27, .86, Math.sin(a) * .27], [Math.cos(a) * .31, .86 - l, Math.sin(a) * .31], .1, .12, W, 8, .06); }
  b.seg([0, .9, 0], [.02, 1.06, 0], .04, .03, DARK, 0); if (!out) b.part(SPH, [.02, 1.2 + w * .02, 0], [.17, .36, .17], [1, .55, .13], 5, Q.axis(0, 0, 1, -w * .25), 0, 7);
  for (const z of [-1, 1]) { b.ball([.26, .56, z * .13], [.1, .15, .13], [1, .75, .2], 5, 1.6); b.part(BOX, [.3, .68, z * .13], [.07, .05, .2], [.4, .33, .22], 8, Q.axis(1, 0, 0, z * .45)); b.seg([.05, .55, z * .3], [.36, .5 + w * z * .12, z * .36], .09, .07, W, 8); }
  b.part(BOX, [.3, .37, 0], [.06, .09, .2], DARK, 0);
}
function drawBeetle(rig, t) { const C = [.13, .1, .19]; rig.ball([0, .32, 0], [.95, .6, .75], C, 4); rig.part(BOX, [0, .46, 0], [.7, .32, .03], DARK, 0); rig.ball([.45, .24, 0], [.34, .3, .4], C, 4); for (const z of [-1, 1]) { rig.ball([.59, .3, z * .1], .07, [1, .25, .12], 5, 2.5); rig.seg([.55, .2, z * .08], [.8, .15, z * .02], .08, .02, [.3, .25, .2], 4); for (let i = -1; i < 2; i++) { const a = Math.sin(t * 16 + i * 2 + z); rig.seg([i * .25, .22, z * .3], [i * .32 + a * .1, 0, z * .52], .07, .04, C, 4); } } }
function drawBat(rig, t) { const f = Math.sin(t * 15), C = [.2, .12, .24]; rig.part(BELL, [0, .3, 0], [.5, .55, .5], [.45, .3, .15], 4); rig.ball([.04, .02, 0], .15, [.2, .15, .1], 4); for (const z of [-1, 1]) { rig.ball([.17, .3, z * .08], .075, [1, .25, .1], 5, 2.5); rig.part(CYL, [0, .62, z * .1], [.12, .22, .06], C, 8, null, 0); const a = rig.sub([0, .4, z * .12], Q.axis(1, 0, 0, z * -f * .8)); a.part(BOX, [-.05, 0, z * .32], [.42, .035, .6], C, 8, null, .02); const e = a.sub([0, 0, z * .6], Q.axis(1, 0, 0, z * -f * .6)); e.part(BOX, [-.1, 0, z * .25], [.3, .03, .5], C, 8, Q.axis(0, 1, 0, z * .3), .02); } }
function drawWarden(rig, b, t) {
  const K = [.13, .12, .18], BR = [.5, .31, .13], hurt = 1 - Math.max(0, b.hp) / Sim.HP, br = Math.sin(t * 1.8) * .05, slam = b.st === 'slam', T = b.t, rise = slam ? Math.min(1, T / .55) * (T > .8 ? Math.max(0, 1 - (T - .8) * 14) : 1) : 0, dip = slam && T > .8 ? Math.max(0, 1 - (T - .8) * 1.4) : 0;
  const sh = b.st === 'ring' || b.st === 'bats' ? Math.sin(T * 24) * .22 * Math.min(1, T * 2) : b.hit > 0 ? Math.sin(b.hit * 50) * .16 : 0, die = b.st === 'dying' ? Math.min(1, T / 3) : 0;
  const B = rig.sub([0, 0, 0], Q.axis(0, 0, 1, -dip * .22 + Math.sin(T * 30) * die * .05));
  B.part(CYL, [0, 1.2, 0], [2.7, 2.5, 2.2], K, 6, null, .62); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; B.part(BOX, [Math.cos(a) * 1.2, .35, Math.sin(a) * 1], [.5, .9 + (i * 7 % 4) * .1, .12], K, 6, Q.axis(0, 1, 0, 1.57 - a), .04); }
  B.ball([0, 2.75 + br, 0], [2.3, 1.7, 2], K, 6); B.part(TOR, [0, 2, 0], [1.75, 1.5, 1.5], BR, 4, null, .09);
  for (const z of [-1, 1]) {
    B.ball([0, 3.2 + br, z * 1.05], [1.25, 1.05, 1.1], BR, 4); for (let i = 0; i < 3; i++) B.part(CYL, [i * .3 - .3, 3.8 + br, z * 1.1], [.18, .4, .18], [.5, .5, .55], 4, null, 0);
    const s = [0, 3.1 + br, z * 1.25], h = [.7 + rise * .6 + dip * .9, 1.35 + rise * 3.7 - dip * 1, z * (1.45 - dip * .5)], e = joint(s, h, 1.2, 1.25, -1); B.seg(s, e, .62, .5, K, 6); B.seg(e, h, .5, .62, BR, 4); B.part(BOX, h, [.78, .72, .7], [.24, .23, .3], 4, null, .2);
  }
  const H = B.sub([.25, 3.5 + br, 0], Q.axis(0, 0, 1, sh - rise * .2 + die * .4));
  H.part(BELL, [0, .95, 0], [2.2, 2.2, 2.2], BR, 4, null, 0, .0); H.part(TOR, [0, 2.1, 0], [.45, .45, .45], BR, 4, Q.axis(1, 0, 0, 1.57), .14); H.ball([Math.sin(t * 3) * .2 + sh * 2, -.15, 0], .42, [.3, .2, .12], 4);
  for (const z of [-1, 1]) H.part(BOX, [.63, .82, z * .3], [.18, .15, .38], [1, .35 + hurt * .2, .1], 5, Q.mul(Q.axis(0, 1, 0, -z * .45), Q.axis(1, 0, 0, z * .35)), .03, 3 + hurt * 5 + rise * 5);
  const n = Math.floor(hurt * 9 + die * 6); for (let i = 0; i < n; i++) { const a = (i * 2.4 % 2.6) - 1.3, y = .45 + (i * 5 % 7) * .17, r = .76 - y * .16; H.part(BOX, [Math.cos(a) * r, y, Math.sin(a) * r], [.05, .5, .05], [1, .42, .1], 5, Q.mul(Q.axis(0, 1, 0, -a), Q.axis(1, 0, 0, (i % 3 - 1) * .8)), .01, 5 + Math.sin(t * 9 + i) * 2); }
}
