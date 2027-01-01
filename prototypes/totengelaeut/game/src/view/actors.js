// Everything that moves and has a character. Bodies are built every picture from models and a few primitives.
// `Rig` places parts in a character's own space: X is forward, Y is up, Z points at the camera side.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, BELL, TOR } from '../render/renderer.js';
import { TACKER } from '../sim/tacker.js';

export const BONE = [.80, .75, .64], DARK = [.015, .012, .01], RUST = [.42, .26, .17], EYE = [1, .47, .10], WAX = [.80, .70, .50], IRON = [.14, .145, .17], WOOD = [.20, .135, .095], RED = [.50, .035, .028];
const PLATE_TINT = [1.8, 1.6, 1.45], GILT_TINT = [4.6, 2.9, .5], GILT = [.95, .64, .13];
const ID = [0, 0, 0, 1], FRONT = Q.axis(0, 1, 0, Math.PI / 2), PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), tilt = a => Q.axis(0, 0, 1, a), mix = (a, b, k) => a + (b - a) * k;
let A = { ids: {}, size: {}, has: () => false };
export const useAssets = a => { A = a; };

export class Rig {
  constructor(sink, pos, q = ID, s = 1, fill = 0) { this.k = sink; this.p = pos; this.q = q; this.s = s; this.fill = fill; } // fill: own soft light on bone and armour, the shader gives it a direction
  sub(p, q = ID, s = 1) { return new Rig(this.k, this.at(p), Q.mul(this.q, q), this.s * s, this.fill); }
  at(p) { return V.add(this.p, Q.rot(this.q, V.mul(p, this.s))); }
  part(m, p, sc, c, mat, q, bev = .04, em = 0) { const w = this.at(p), s = this.s, r = q ? Q.mul(this.q, q) : this.q; this.k(m, [w[0], w[1], w[2], mat, r[0], r[1], r[2], r[3], sc[0] * s, sc[1] * s, sc[2] * s, m === BOX ? bev * s : bev, c[0], c[1], c[2], em || (mat === 5 ? 0 : this.fill)]); }
  ball(p, d, c, mat, em) { this.part(SPH, p, Array.isArray(d) ? d : [d, d, d], c, mat, null, 0, em); }
  seg(a, b, d0, d1, c, mat, em) { const d = V.sub(b, a), l = V.len(d) || .01; this.part(CYL, V.mul(V.add(a, b), .5), [d0, l, d0], c, mat, Q.fromY(V.mul(d, 1 / l)), d1 / d0, em); }
  // A model with its feet at p, looking forward (+x). sc is a height or three factors.
  model(name, p, sc, q = null, c = [1, 1, 1], em = 0, mat = 10) { this.part(A.ids[name], p, Array.isArray(sc) ? sc : [sc, sc, sc], c, mat, q ? Q.mul(q, FRONT) : FRONT, 0, em); }
  bone(a, b, w) { // the femur model, stretched between two joints
    if (!A.has('femur')) { this.seg(a, b, w * .6, w * .5, BONE, 3); this.ball(a, w, BONE, 3); this.ball(b, w * .95, BONE, 3); return; }
    const d = V.sub(b, a), l = V.len(d) || .01, u = V.mul(d, 1 / l); this.part(A.ids.femur, V.sub(a, V.mul(u, w * .3)), [w * 2.5, l + w * .6, w * 3.4], [1.3, 1.32, 1.34], 10, Q.mul(Q.fromY(u), FRONT), 0);
  }
}
// The stages of the pull by hand (view/trainer.js, createHaul): haul { k of the wind-up, w how much of him is in it, up how
// steeply the ring is over him }. The arm goes up at the thing with its fingers spread (to k .22), the hand closes and
// trembles (.35 to .8), then the fist comes down in front of him, along the line from the thing, its elbow bending (slam, .74
// to 1), and his weight follows until one knee is on the floor (drop). The other hand stays in: at the hip, then on the knee.
const stages = h => ({ w: ease(clamp(h.w, 0, 1)), begin: ease(clamp(h.k / .1, 0, 1)), raise: ease(clamp(h.k / .22, 0, 1)), close: ease(clamp((h.k - .35) / .45, 0, 1)), slam: clamp((h.k - .74) / .26, 0, 1) * (.6 + .4 * clamp((h.k - .74) / .26, 0, 1)), drop: ease(clamp((h.k - .77) / .23, 0, 1)) });
// Two-bone reach in the x/y plane.
function joint(a, b, l1, l2, bend) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, D = Math.min(L, l1 + l2 - .001), k = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)) * bend; return [a[0] + dx / L * k - dy / L * h, a[1] + dy / L * k + dx / L * h, (a[2] + b[2]) / 2]; }

// The skull. Its origin is the point the rules move; it is a lamp, so all of it goes to the list that throws no shadow.
// wide: the sockets' fire, when it flares.
export function drawSkull(rig, em = 9, jaw = 0, blink = 0, cross = 0, wide = 1) {
  const real = A.has('skull'), k = 1 - blink * .85;
  if (real) { rig.model('skull', [-.03, -.21, 0], [.54, .54, .54], null, [1.22, 1.24, 1.26]); }
  else { rig.ball([-.02, .05, 0], [.56, .5, .48], BONE, 3); rig.part(BOX, [.13, -.1, 0], [.28, .2, .32], BONE, 3, null, .07); for (const z of [-1, 1]) rig.ball([.19, .02, z * .11], [.14, .17, .15], DARK, 0); for (let i = -2; i < 3; i++) rig.part(BOX, [.262, -.175, i * .05], [.03, .065, .038], [.9, .86, .72], 3, null, .01); }
  const j = rig.sub([-.06, -.13, 0], tilt(-jaw * .42));
  if (A.has('jaw')) j.model('jaw', [.135, -.215, 0], [.215, .20, .22], null, [1.02, .98, .92]); else j.part(BOX, [.16, -.11, 0], [.3, .08, .28], BONE, 3, null, .04);
  for (const z of [-1, 1]) { const p = real ? [.172, .002, z * .117] : [.17, .03, z * .105]; rig.ball(p, [.10, .155 * k * wide, .150 * wide], [1, .27, .025], 5, em * .20); rig.ball([p[0] + .028 * wide, p[1], p[2]], [.07, .070 * k * wide, .070 * wide], [1, .55, .13], 5, em * .55); }
  if (cross) for (const z of [-1, 1]) rig.part(BOX, [(real ? .236 : .24), real ? .092 : .12, z * .112], [.055, .045, .21], [.07, .05, .032], 3, Q.axis(1, 0, 0, z * -.55), .014); // brows drawn together: somebody is standing on him
}

// o: haul (the pull by hand, above), phase, speed 0..1, ground, vy, thr (throw timer), armour (2: gilded, gild 0..1 how far up the gold has run), t, away (seconds without a head, 0 with it), idle, land 0..1, push,
// kick (0..1 through a low throw, else unset), bare (the boot is out: the foot it left is the near-side one, z > 0),
// iron (the boot he has is the iron one).
// On the chain: hang { trail: -1..1 how far the legs stay behind the swing, climb: phase of the hand over hand or null,
// rise: the last pull up past the skull }, fling (flying off the chain), stand (on his own skull), give 0..1 (handing over).
// The kicking foot: through the rolling head at once, high after it, and back. [when, x, y, toes up]
const KICK = [[0, .20, .38, .35], [.3, .40, .60, 1.05], [.55, .39, .55, .8], [1, .01, .13, 0]];
const kicked = k => { const i = Math.max(1, KICK.findIndex(q => q[0] >= k)), a = KICK[i - 1], b = KICK[i], u = ease(clamp((k - a[0]) / (b[0] - a[0]), 0, 1)); return a.map((v, j) => v + (b[j] - v) * u); };
function bareFoot(b) {
  b.ball([-.04, -.085, 0], [.11, .09, .11], BONE, 3); b.ball([-.02, -.02, 0], .085, BONE, 3); // heel and ankle
  for (const z of [-1, 0, 1]) { b.seg([-.02, -.06, z * .025], [.09, -.10, z * .06], .05, .035, BONE, 3); b.seg([.10, -.105, z * .062], [.18, -.11, z * .08], .036, .026, BONE, 3); }
}
export function drawHero(rig, o) {
  const haul = o.haul?.w > 0 ? o.haul : null, H = haul && stages(haul), hang = o.hang || null, s = hang || o.stand ? 0 : o.speed, ph = o.phase, air = !o.ground && !hang, away = o.away > 0, calm = 1 - s, give = o.give > 0 ? Math.sin(Math.min(1, o.give) * PI) : 0;
  const punt = o.kick >= 0 && o.kick < 1 ? o.kick : -1, one = o.bare && !air && !hang && !o.stand, hop = one ? Math.abs(Math.sin(ph)) * .17 * s : 0; // without the boot he hops on the other leg
  let bob = hop + (air || hang || one ? 0 : Math.abs(Math.sin(ph)) * .085 * s) + Math.sin(o.t * 2.4) * .010 * calm - (hang ? 0 : o.land * .15) + (o.ha || 0) * .05 - give * .03 - (o.reach ? (o.reach.drop || 0) * o.reach.k : 0), lean = s * .20 - (o.ha || 0) * .14 + (o.reach ? o.reach.lean * o.reach.k : 0) + (air ? .08 : 0) + (away && !hang ? .05 : 0) - (punt >= 0 ? Math.sin(punt * PI) * .22 : 0) + give * .34 - (o.fling ? .14 : 0), sway = one ? Math.sin(o.t * 5) * .06 : Math.sin(ph) * .10 * s;
  if (H) { bob = mix(bob, mix(-.02 * H.raise - .05 * H.close, -.25, H.drop), H.w); lean = mix(lean, mix(-.07 * H.raise - .13 * H.close, .32, H.drop), H.w); }
  const pel = [H ? mix(-.03, mix(-.03 - .05 * H.close, -.02, H.drop), H.w) : -.03, .50 + bob, 0], chest = [pel[0] + lean * .75, .78 + bob, 0], neck = [pel[0] + lean * 1.35, .99 + bob, 0], joints = H && { hip: pel };
  let prop = null; // the far knee, which the other hand comes to rest on
  for (const z of [-1, 1]) {
    const a = ph + (z > 0 ? 0 : PI), c = Math.cos(a), h = Math.max(0, Math.sin(a)); let f = [c * .42 * s + z * .075 * calm + .01, h * (o.high || .30) * s + .13 + hop, z * .125], pitch = s * (c < 0 ? c * .55 - h * .5 : c * .30);
    if (!air && !hang && !o.stand && !o.bare && o.idle > 3 && z > 0) { const k = Math.max(0, Math.sin(o.t * 9)) * .5; pitch += k * .5; } // waiting makes him tap his foot
    if (hang) { // legs dangle, trail behind the swing, or tread while he climbs
      if (hang.climb !== null) { const u = Math.sin(hang.climb + (z > 0 ? 0 : PI)); f = [.05 + u * .08, .28 + u * .13, z * .12]; pitch = -.2 + u * .3; }
      else if (hang.rise) { f = [-.05 + z * .04, .10, z * .10]; pitch = -.6; }
      else { f = [hang.trail * .30 + z * .09 - .02, .17 + Math.abs(hang.trail) * .11 + (z < 0 ? .07 : 0), z * .12]; pitch = -.45 + hang.trail * (z > 0 ? .55 : .3); }
    }
    else if (o.stand) { f = [z * .09 + .01, .13, z * .09]; pitch = 0; }
    else if (o.fling) { f = z > 0 ? [.31, .35, .12] : [-.31, .23, -.12]; pitch = z > 0 ? .4 : -.9; }
    else if (air) { const up = clamp(o.vy / 10, -1, 1); f = z > 0 ? [.26, .33 + up * .08, .125] : [-.24 - up * .06, .19 - up * .06, -.125]; pitch = z > 0 ? .25 : -.75; }
    else if (one) { if (z > 0) { f = [-.27 - s * .05, .37 + hop + Math.sin(o.t * 5) * .012, .15]; pitch = -1.05; } else { f = [Math.cos(ph) * .13 * s + .04, .13 + hop, -.05]; pitch = -Math.sin(ph) * .22 * s; } }
    if (o.reach) f = V.mix(f, [z * .23 + .01, .13, z * .13], o.reach.wide);
    if (punt >= 0 && z > 0) { const q = kicked(punt); f = [q[1], q[2], .15]; pitch = q[3]; }
    if (H) { // braced, the near leg back; then that knee on the floor and the far foot planted ahead
      const brace = [mix(z * .075 + .01, z > 0 ? -.2 : .25, H.raise), .13, z * .135], low = z > 0 ? [pel[0] - .17, .09, .14] : [.24, .13, -.135];
      f = V.mix(f, V.mix(brace, low, H.drop), H.w); pitch = mix(pitch, mix(z > 0 ? -.25 * H.raise : .1 * H.raise, z > 0 ? -1.1 : 0, H.drop), H.w);
    }
    const hip = [pel[0], pel[1], z * .095]; let n = joint(hip, f, .235, .215, 1); if (H && z > 0) joints.knee = n = V.mix(n, [pel[0] + .06, .065, .12], H.drop * H.w); if (H && z < 0) prop = n; rig.bone(hip, n, .098); rig.bone(n, [f[0] - .02, f[1] + .02, f[2]], .088);
    const b = rig.sub(f, tilt(pitch)); if (o.bare && z > 0) bareFoot(b); else if (o.iron && A.has('ironboot')) b.model('ironboot', [.05, -.13, 0], [.29, .235, .28], null, [1.55, 1.45, 1.35]); else if (A.has('boot')) b.model('boot', [.05, -.13, 0], [.27, .225, .27], null, [1.5, 1.4, 1.35]); else { b.part(BOX, [.05, -.07, 0], [.28, .13, .16], [.24, .14, .08], 6, null, .05); b.part(CYL, [-.02, .03, 0], [.17, .18, .17], [.24, .14, .08], 6, null, 1.15); }
  }
  const T = rig.sub(pel, Q.mul(tilt(-lean * .9), Q.axis(0, 1, 0, sway))), top = V.sub(chest, pel);
  T.part(BOX, [0, -.01, 0], [.17, .11, .24], BONE, 3, null, .05);
  if (!o.armour || !A.has('breastplate')) { if (A.has('ribcage')) T.model('ribcage', [.02, .03, 0], [.40, .46, .40], null, [1.05, 1.02, .96]); else for (let i = 0; i < 4; i++) T.part(TOR, [.03, .42 - i * .085, 0], [.3 - i * .025, .32, .38 - i * .035], BONE, 3, tilt(-.25), .085); T.ball([.03, .27, 0], .09, [1, .5, .15], 5, 1.6); } // the ember that keeps him going
  // gold: how far up it has run over the armour; 0 without. All of it on, the plate itself is gold.
  const gold = o.armour > 1 ? o.gild ?? 1 : 0, full = gold >= 1;
  if (o.armour) { if (A.has('breastplate')) T.model('breastplate', [.02, -.085, 0], [.49, .53, .49], null, full ? GILT_TINT : PLATE_TINT, full ? .9 : 0); else { T.part(CYL, [.03, .26, 0], [.44, .4, .5], full ? GILT : RUST, 4, tilt(PI), .8, full ? .5 : 0); for (const z of [-1, 1]) T.ball([.03, .46, z * .27], [.25, .2, .22], full ? GILT : RUST, 4, full ? .5 : 0); T.part(CYL, [0, .05, 0], [.4, .1, .42], [.25, .15, .1], 6, null, 1); } }
  if (gold > 0 && !full && A.has('breastplate')) T.model('breastplate', [.02, -.09, 0], [.515, .53 * gold, .515], null, GILT_TINT, 1.1); // it rises from the hem
  if (gold > .12) T.part(CYL, [.01, .045, 0], [.33, .055, .37], GILT, 4, null, 1, .55); // the belt
  if (full) { // now and then the plate catches the light
    const g = Math.max(0, Math.sin(o.t * 2.1)) ** 24; if (g > .05) for (const [turn, len] of [[0, 1], [PI / 2, .7]]) T.part(BOX, [.2, .34, .14], [.3 * g * len, .014, .014], [1, .92, .6], 5, tilt(.5 + turn), .005, 5 * g);
  }
  T.seg([.02, .40, 0], [.03, .56, 0], .085, .07, BONE, 3); // the neck, all that shows when the head is out
  for (const z of [-1, 1]) {
    const sh = [chest[0] + sway * z * .6, chest[1] + .10 + (o.ha || 0) * .085, z * .225]; let c = Math.cos(ph + (z > 0 ? 0 : PI)), h = [chest[0] - c * .34 * s + .06 + s * .06, chest[1] - .235 * calm - .02 * s + Math.abs(c) * .05 * s, z * .27], turn = 0;
    if (hang) { // the near hand has the chain, above where the head was; climbing takes both, one after the other
      if (hang.climb !== null) h = [.03 + z * .02, 1.19 + Math.sin(hang.climb + (z > 0 ? 0 : PI)) * .12, z * .09]; else if (hang.rise) h = [chest[0] + .08, chest[1] - .23, z * .24]; else h = z > 0 ? [.02, 1.28, .08] : [chest[0] - .06 + hang.trail * .24, chest[1] - .27, -.29];
    } else if (o.fling) h = [chest[0] - .30, chest[1] + .17 + z * .07, z * .30];
    else if (o.stand) h = [chest[0] + z * .34, chest[1] + .11 + Math.sin(o.t * 6 + z * 1.7) * .08, z * .30];
    else if (air) h = [chest[0] + z * .17 + .06, chest[1] + .24 + clamp(o.vy / 22, -.15, .12), z * .32];
    if (give > 0) h = [chest[0] + .30 + give * .08, chest[1] - .03, z * .10];
    else if (away && !hang && !o.fling && !o.stand) { const q = o.t * 7 + z * 1.3, feel = o.away > .5 && s < .3; h = feel ? (Math.sin(o.t * .8) > .1 ? [chest[0] + .30 + Math.sin(q) * .07, chest[1] + .10 + Math.cos(q * .7) * .10, z * .24] : [neck[0] + .03 + Math.sin(q) * .05, neck[1] + .07 + Math.cos(q) * .035, z * .12]) : [chest[0] + .36, chest[1] + .06 + Math.sin(q * 1.4) * .08, z * .22]; }
    if (o.thr > 0 && z > 0 && punt < 0 && !hang) { const k = 1 - o.thr / .28; h = k < .25 ? [chest[0] - .30, chest[1] + .30, .26] : [chest[0] - .30 + (k - .25) * 1.05, chest[1] + .30 + Math.sin((k - .25) * 4.2) * .16 - k * .16, .22]; }
    if (o.push) h = [chest[0] + .33, chest[1] + .04, z * .16];
    if (H) { // the near arm pulls: up at the thing, trembling as the hand closes, down to the floor; the far one stays in
      let g;
      if (z > 0) {
        const a = mix(-1.45, haul.up + .1 * H.close, H.raise), r = .30 + (.25 - .10 * H.close) * H.raise, u = H.close * (1 - H.slam);
        // down by way of a point before his chest: the elbow bends and the fist stays clear of the body
        const high = [sh[0] + Math.cos(a) * r + Math.sin(o.t * 57) * .018 * u, sh[1] + Math.sin(a) * r + Math.sin(o.t * 43) * .014 * u, .24], by = [chest[0] + .29, chest[1] - .08, .24];
        g = V.mix(V.mix(high, by, H.slam), V.mix(by, [chest[0] + .31, .12, .24], H.slam), H.slam);
      } else g = V.mix([pel[0] + .06, pel[1] + .1, -.26], [prop[0] + .02, prop[1] + .06, -.2], H.drop);
      h = V.mix(h, g, H.w * H.begin);
    }
    if (o.reach) h = V.mix(h, V.add(chest, o.reach.at[z > 0 ? 0 : 1]), o.reach.k); // told where his hands go (gift.js)
    if (gold > .8) { rig.ball([sh[0] - .005, sh[1] + .022, sh[2] * 1.02], [.17, .1, .17], GILT, 4, .25); rig.ball([sh[0], sh[1] - .015, sh[2] * 1.08], [.15, .06, .14], GILT, 4, .15); } // gold has shoulders
    const long = o.reach || H ? Math.max(1, Math.hypot(h[0] - sh[0], h[1] - sh[1]) / .38) : 1, e = joint(sh, h, .195 * long, .185 * long, -1); // a pose may stretch him (gift.js)
    rig.bone(sh, e, .080); rig.bone(e, h, .072); const u = V.norm(V.sub(h, e));
    const open = H && z > 0 ? H.w * clamp(H.raise * 1.6 - .6, 0, 1) * (1 - H.close) : 0, big = H && z > 0 ? 1 + .45 * H.w * H.begin : 1;
    if (H) Object.assign(joints, z > 0 ? { shoulder: sh, hand: h } : { brace: h });
    if (open > .12) { // the open hand: a palm, four fingers fanned and the thumb, curling as it closes
      const at = Math.atan2(u[1], u[0]); rig.ball(h, .11, BONE, 3);
      for (let i = 0; i < 5; i++) { const thumb = i === 4, a = at + (thumb ? 1.7 : (i - 1.5) * .56 * open) - .7 * H.close, l = (thumb ? .05 : .06) + (thumb ? .06 : .12) * open, d = [Math.cos(a), Math.sin(a), 0], base = V.add(h, [d[0] * .035, d[1] * .035, (i - 2) * .014]); rig.seg(base, V.add(base, V.mul(d, l)), .042, .026, BONE, 3); }
    } else if (A.has('fist')) rig.part(A.ids.fist, V.sub(h, V.mul(u, .03)), [.18 * big, .19 * big, .18 * big], [1.75, 1.6, 1.4], 10, Q.mul(Q.fromY(u), Q.axis(0, 1, 0, z > 0 ? PI / 2 : -PI / 2)), 0); else rig.ball(h, .13 * big, BONE, 3);
  }
  return { neck, chest, top, joints };
}

// The scarf: two torn tails that hang from the neck and follow it. One rope each, widened to a strip that ripples.
export class Scarf {
  constructor(R) { this.R = R; this.n = 15; this.m = 4; this.tails = [{ len: 1.32, w: .30, f: 0, g: .035 }, { len: .98, w: .23, f: 2.1, g: .030 }].map(t => ({ ...t, id: R.addCloth(this.n, this.m), p: null })); }
  drop() { for (const t of this.tails) t.p = null; }
  step(neck, face, dt, t, wind, lift = 0, floor = -1e9) { // floor: nothing of it sinks below (the frieze, view/figure.js)
    for (const T of this.tails) {
      const n = this.n, l = T.len / n; if (!T.p || Math.hypot(T.p[0][0] - neck[0], T.p[0][1] - neck[1]) > 2.5) { T.p = Array.from({ length: n + 1 }, (_, i) => [neck[0] - face * i * l * .8, neck[1] - i * l * .5, neck[2]]); T.o = T.p.map(q => q.slice()); }
      const h = Math.min(dt, 1 / 40), P = T.p, O = T.o; P[0] = O[0] = [neck[0] - face * .03, neck[1] + (T.f ? -.05 : 0), neck[2] + (T.f ? -.09 : .05)];
      for (let i = 1; i <= n; i++) { const q = P[i], o = O[i], gust = 1 + .5 * Math.sin(t * 2.3 + T.f) * Math.sin(t * 1.1 + i * .2), a = [-wind * 7.5 * gust - face * 1.2, lift - 5.2 + Math.sin(t * 8.5 - i * .75 + T.f) * 5.5 * (.25 + i / n), Math.cos(t * 6.1 - i * .6 + T.f) * 2.6 + .4]; for (let c = 0; c < 3; c++) { const v = (q[c] - o[c]) * .965; o[c] = q[c]; q[c] += v + a[c] * h * h; } }
      for (let k = 0; k < 5; k++) for (let i = 1; i <= n; i++) { const a = P[i - 1], b = P[i], d = V.sub(b, a), L = V.len(d) || 1e-4, e = (L - l) / L; if (i > 1) for (let c = 0; c < 3; c++) { a[c] += d[c] * e * .45; b[c] -= d[c] * e * .55; } else for (let c = 0; c < 3; c++) b[c] -= d[c] * e; }
      for (let i = 1; i <= n; i++) if (P[i][1] < floor) P[i][1] = floor;
    }
  }
  // shape(u, v, tail), k: k of the way from the hanging cloth to another form of the same cloth (in folds on the floor).
  // shape.whole(tail): how far that form keeps a tail clear of the frayed end and the holes the material has towards it.
  draw(add, t, shape = null, k = 0) {
    for (const T of this.tails) {
      if (!T.p) continue; const { n, m } = this, d = new Float32Array((n + 1) * (m + 1) * 8), at = [];
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
        const a = T.p[Math.max(0, i - 1)], b = T.p[Math.min(n, i + 1)], u = V.norm(V.sub(b, a)); let w = V.norm([-u[1], u[0], 0]); if (w[1] < 0) w = V.mul(w, -1);
        const v = j / m - .5, k = i / n, twist = Math.sin(t * 3.1 - k * 4 + T.f) * .5 * k, W = T.w * (.42 + .58 * Math.min(1, k * 2.6)) * (1 - .18 * k), rip = Math.sin(t * 9 - i * .85 + v * 3.4 + T.f) * .055 * Math.min(1, k * 2.5);
        at.push([T.p[i][0] + w[0] * v * W + u[1] * rip * .4, T.p[i][1] + w[1] * v * W * Math.cos(twist) - u[0] * rip * .4, T.p[i][2] + v * W * Math.sin(twist) + rip]);
      }
      if (k > 0) for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const o = j * (n + 1) + i; at[o] = V.mix(at[o], shape(i / n, j / m - .5, T.f ? 1 : 0), k); }
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const g = (a, b) => at[clamp(b, 0, m) * (n + 1) + clamp(a, 0, n)], N = V.norm(V.cross(V.sub(g(i, j + 1), g(i, j - 1)), V.sub(g(i + 1, j), g(i - 1, j)))), s = N[2] + N[1] * k < 0 ? -1 : 1; const along = shape ? i / n * (1 - k * (shape.whole?.(T.f ? 1 : 0) ?? 0)) : i / n; d.set([...g(i, j), N[0] * s, N[1] * s, N[2] * s, along, j / m], (j * (n + 1) + i) * 8); }
      this.R.setCloth(T.id, d); add(T.id, [0, 0, 0, 13, 0, 0, 0, 1, 1, 1, 1, 0, .46, T.g * .62, .017, .015]);
    }
  }
}
export const collar = (rig, neck) => { rig.part(TOR, [neck[0] - .01, neck[1] - .055, 0], [.21, .50, .25], RED, 8, tilt(-.12), .17); rig.part(TOR, [neck[0] - .02, neck[1] - .11, 0], [.25, .45, .30], V.mul(RED, .7), 8, tilt(.10), .15); };

// Squash and stretch: the height for a push k (1 flat, -1 long); what goes up comes from the sides, the volume stays.
const give = (k, most) => 1 - most * Math.max(-1, Math.min(1, k));
// The same for anything already placed: parts drawn through it are stretched by k along the direction dir about c.
export const stretch = (sink, c, dir, k) => Math.abs(k) < .004 ? sink : (m, d) => {
  const o = d.slice(), r = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], s = V.dot(r, dir), side = 1 / Math.sqrt(1 + k), q = [d[4], d[5], d[6], d[7]];
  for (let i = 0; i < 3; i++) { o[i] = c[i] + (r[i] - dir[i] * s) * side + dir[i] * s * (1 + k); const a = V.dot(Q.rot(q, [+(i === 0), +(i === 1), +(i === 2)]), dir) ** 2; o[8 + i] = d[8 + i] * (side + (1 + k - side) * a); }
  sink(m, o);
};

// ---- the others. Each has the model, and a plain body for the day the file is missing.
// burn: how brightly the flame shines through the wax, flickering with it.
export function drawCandle(rig, t, burn = 1) {
  const w = Math.sin(t * 7), hop = Math.abs(w) * .06, b = rig.sub([0, hop, 0], tilt(w * .10)), tall = give(1 - 1.7 * Math.abs(w), .075), wide = 1 / Math.sqrt(tall); // soft wax: flat as a foot comes down, long as it leaves the ground
  if (A.has('candle')) { b.model('candle', [0, 0, 0], [1.22 * wide, 1.21 * tall, 1.22 * wide], Q.axis(0, 1, 0, w * .22), [1.05, 1, .92], burn, 14); return b.at([-.02, 1.24 * tall, 0]); }
  for (const z of [-1, 1]) rig.seg([z * w * .13, .02, z * .14], [0, .3, z * .12], .1, .09, WAX, 8);
  b.part(CYL, [0, .6, 0], [.62, .72, .62], WAX, 8, null, .86, .05); b.ball([0, .96, 0], [.6, .16, .6], WAX, 8, .12); b.seg([0, 1, 0], [.02, 1.16, 0], .04, .03, DARK, 0);
  for (const z of [-1, 1]) { b.ball([.26, .66, z * .13], [.1, .15, .13], DARK, 0); b.seg([.05, .65, z * .3], [.36, .6 + w * z * .12, z * .36], .09, .07, WAX, 8); } b.part(BOX, [.3, .47, 0], [.06, .09, .2], DARK, 0); return b.at([.02, 1.24, 0]);
}
export function drawBeetle(rig, t, fast = 1) {
  const j = Math.sin(t * 26) * .025 * fast, tall = give(Math.sin(t * 13) * fast, .05), wide = 1 / Math.sqrt(tall);
  if (A.has('beetle')) { rig.model('beetle', [0, Math.abs(j), 0], [.74 * wide, .74 * tall, .74 * wide], Q.mul(tilt(j * 1.6), Q.axis(1, 0, 0, Math.sin(t * 13) * .06 * fast)), [1.7, 1.6, 1.8]); for (const z of [-1, 1]) rig.ball([.52, .27, z * .12], .055, [1, .2, .08], 5, 5); return; }
  const C = [.13, .1, .19]; rig.ball([0, .32, 0], [.95, .6, .75], C, 4); rig.ball([.45, .24, 0], [.34, .3, .4], C, 4); for (const z of [-1, 1]) { rig.ball([.59, .3, z * .1], .07, [1, .25, .12], 5, 3); for (let i = -1; i < 2; i++) { const a = Math.sin(t * 16 + i * 2 + z); rig.seg([i * .25, .22, z * .3], [i * .32 + a * .1, 0, z * .52], .07, .04, C, 4); } }
}
export function drawBat(rig, t) {
  const f = Math.sin(t * 15);
  if (A.has('bat')) { const b = rig.sub([0, .1 + f * .05, 0], tilt(Math.sin(t * 5) * .12)); b.model('bat', [0, -.2, 0], [1.12 * (.82 + .2 * f), 1.05 - .1 * f, 1.05], null, [1.7, 1.45, 1.35]); for (const z of [-1, 1]) b.ball([.24, .20, z * .1], .06, [1, .3, .1], 5, 6); return; }
  rig.part(BELL, [0, .3, 0], [.5, .55, .5], [.45, .3, .15], 4); for (const z of [-1, 1]) { rig.ball([.17, .3, z * .08], .075, [1, .25, .1], 5, 3); const a = rig.sub([0, .4, z * .12], Q.axis(1, 0, 0, z * -f * .8)); a.part(BOX, [-.05, 0, z * .32], [.42, .035, .6], [.2, .12, .24], 8, null, .02); }
}
// A bearer of h height. The model holds one arm up; mir puts that arm on the other side.
export function drawBearer(rig, h, t, walk = 1, c = [2.1, 1.95, 1.9]) {
  const w = Math.sin(t) * walk, b = rig.sub([0, Math.abs(Math.cos(t)) * .05 * walk * h, 0], Q.mul(tilt(w * .035), Q.axis(1, 0, 0, w * .05)));
  if (A.has('pallbearer')) { b.model('pallbearer', [0, 0, 0], h, null, c); return; }
  const K = [.045, .042, .05]; b.part(CYL, [0, h * .4, 0], [h * .32, h * .7, h * .26], K, 8, null, .5); b.ball([h * .03, h * .8, 0], h * .15, BONE, 3); b.part(CYL, [0, h * .92, 0], [h * .15, h * .16, h * .15], K, 8, null, 1.05); b.part(CYL, [0, h * .85, 0], [h * .27, .03, h * .27], K, 8, null, 1); b.seg([0, h * .68, .1], [.05, h, .14], .08, .06, K, 8);
}
// A coffin with its lid at height 0, l long and h high.
export function drawCoffin(rig, l, h, d, c = [1.7, 1.55, 1.45]) {
  if (A.has('coffin')) { const z = A.size.coffin; rig.part(A.ids.coffin, [0, -h, 0], [l / z[0], h, d / z[2]], c, 10, null, 0); return; }
  rig.part(BOX, [0, -h / 2, 0], [l, h, d], WOOD, 6, null, .06); for (const e of [-.3, .3]) rig.part(BOX, [e * l, -h / 2, 0], [.1, h + .03, d + .03], IRON, 4, null, .01);
}
export function drawGargoyle(rig, h, t, near, sneeze) { // near 0..1: breathes in; sneeze: seconds since it happened
  const out = sneeze < .5 ? Math.exp(-sneeze * 9) : 0, inh = near * (sneeze > 1.2 ? 1 : 0) * (.75 + .25 * Math.sin(t * 9)), b = rig.sub([0, 0, 0], tilt(inh * .10 - out * .24));
  if (A.has('gargoyle')) b.model('gargoyle', [out * .16, 0, 0], [h * (1 + inh * .05), h * (1 + inh * .07 - out * .10), h * (1 + inh * .05)], null, [1.05, 1.05, 1.1]);
  else { const S = [.23, .24, .28]; b.part(CYL, [0, h * .15, 0], [h * .55, h * .3, h * .5], S, 1, null, 1.3); b.ball([0, h * .5, 0], [h * .5, h * .5, h * .4], S, 1); b.ball([h * .2, h * .78, 0], [h * .42, h * .34, h * .34], S, 1); b.ball([h * .42, h * .76, 0], h * .15, S, 1); for (const z of [-1, 1]) { b.part(CYL, [h * .08, h * 1, z * h * .12], [h * .07, h * .2, h * .07], S, 1, null, 0); b.part(BOX, [-h * .22, h * .75, z * h * .2], [h * .35, h * .5, .05], S, 1, Q.axis(0, 1, 0, z * .5)); } }
  return b.at([h * .5, h * .74, 0]);
}
// The figure in the frieze: the hero's own body, carved. The sink flattens it against the wall at z and turns all to stone.
export const stoneSink = (add, z, c = [.36, .355, .37], mat = 1) => (m, d) => { if (d[3] === 5) return; const o = d.slice(); o[2] = z + d[2] * (mat ? .55 : .1); o[3] = mat; o[12] = c[0]; o[13] = c[1]; o[14] = c[2]; o[15] = 0; if (m > 6) o[11] = 0; add(m, o); };
// ---- the quarter's own: the Tacker, his nails, and the cap one can buy.
// TACK_H: how tall he stands. TIP: where the muzzle of his gun sits in the model, forward and up as parts of that height.
export const TACK_H = 1.75, TIP = [.41, .63];
const WOOD_GUN = [.26, .15, .07], HOT = [1, .52, .12];
// e: act, at (seconds in it), stun, d; he is turned less than others, so that the gun is seen from the side and one reads
// where he aims. The tip of the gun glows through the whole warning (TACKER.wind), hotter and hotter, with embers running
// out along the way the nail will take; afterwards the gun sinks and smokes. o: t, late, P, lights.
export function drawTacker(sink, e, x, y, o) {
  const { t, late, P, lights } = o, h = TACK_H, d = e.d > 0 ? 1 : -1, dazed = e.stun > 0, act = dazed ? 'stun' : e.act;
  const rig = new Rig(sink, [x, y, 0], Q.axis(0, 1, 0, d > 0 ? -.24 : -PI + .24));
  const k = act === 'wind' ? clamp(e.at / TACKER.wind, 0, 1) : 0, down = act === 'rest' ? clamp(e.at / .3, 0, 1) * clamp((TACKER.rest - e.at) / .4, 0, 1) : 0, kick = act === 'rest' && e.at < .18 ? 1 - e.at / .18 : 0;
  const a = dazed ? -.20 + Math.sin(t * 5) * .06 : k * .07 + kick * .13 - down * .13, p = [Math.sin(t * 57) * .018 * k - kick * .17, 0, 0], q = tilt(a), tall = h * (1 + (act === 'watch' ? Math.sin(t * 2.2 + x) * .012 : 0));
  if (A.has('tacker')) rig.model('tacker', p, tall, q, [2.3, 2.5, 2.9], .35);
  else { const b = rig.sub(p, q); drawBearer(b, h * .92, t, 0); b.part(BOX, [TIP[0] * h - .3, TIP[1] * h, .05], [.5, .2, .17], WOOD_GUN, 6); b.part(CYL, [TIP[0] * h - .04, TIP[1] * h, .05], [.1, .16, .1], IRON, 4, tilt(-PI / 2), 1); }
  const tip = rig.at(V.add(p, Q.rot(q, [TIP[0] * h, TIP[1] * h, -.07 * h]))), glow = (v, s, r, g, b, al = 0) => P.push(v[0], v[1], v[2] + .1, s, r, g, b, al);
  if (act === 'wind') {
    const flick = .85 + .15 * Math.sin(t * 40), last = k > .8 ? 1 : 0, s = .07 + k * .11 + last * .04;
    late(SPH, [...tip, 5, ...ID, s, s, s, 0, 1, .45 + k * .45, .08 + k * .45, 3 + k * 8]);
    glow(tip, (.28 + k * .55) * flick, (.5 + k * .9) * flick, (.17 + k * .34) * flick, .03 + k * .08); glow(tip, .14 + k * .16, k * 1.1, k * .8, k * .4);
    for (let i = 0; i < 3; i++) { const u = (t * 2.6 + i / 3) % 1, f = (1 - u) * (.35 + k * .65); glow([tip[0] + d * (.18 + u * 1.3), tip[1], tip[2]], .09 - u * .04, .9 * f, .34 * f, .05 * f); }
    lights.push({ x: tip[0] + d * .15, y: tip[1], z: tip[2] + .5, r: 2.2 + k * 1.8, c: V.mul(HOT, .8 + k * 2.4) });
  } else if (act === 'watch') { late(SPH, [...tip, 5, ...ID, .05, .05, .05, 0, 1, .4, .06, 2.4]); glow(tip, .2, .2, .07, .012); }
  else if (act === 'rest') {
    if (e.at < .1) { glow(tip, 1, 1.5, .8, .25); lights.push({ x: tip[0] + d * .3, y: tip[1], z: .6, r: 4, c: V.mul(HOT, 3) }); }
    else for (let i = 0; i < 4; i++) { const u = (e.at * .9 + i * .25) % 1, f = clamp(1 - e.at / TACKER.rest, 0, 1); glow([tip[0] + Math.sin(i * 2.1 + t) * .06 * u, tip[1] + .05 + u * .6, tip[2]], .08 + u * .22, .09 * f, .09 * f, .10 * f, .22 * f * (1 - u)); }
  }
}
// A nail: its middle at p, the point towards the local x of q, len long. A dark shank with a bright head, so that it is
// seen against the night.
export function drawNail(add, p, q, len = .5, em = .22) {
  const rod = (v, sc, bev, c, e) => add(BOX, [...V.add(p, Q.rot(q, v)), 4, ...q, ...sc, bev, ...c, e]);
  rod([-.02, 0, 0], [len, len * .075, len * .075], len * .02, [.62, .64, .68], em); rod([-len / 2 - .025, 0, 0], [len * .06, len * .22, len * .22], len * .03, [.80, .78, .72], em + .1); rod([len / 2, 0, 0], [len * .14, len * .045, len * .045], len * .014, [.9, .9, .92], em + .2);
}
// The nightcap on the skull's crown, its tail hanging behind; rig is the skull's own (drawSkull).
export function nightcap(rig, t, sway = 0) {
  const h = .47, q = tilt(.24 + sway + Math.sin(t * 2.3) * .03);
  if (A.has('nightcap')) return rig.part(A.ids.nightcap, [-.03 + .10 * h, .17, 0], [h, h, h], [1.45, 1.3, 1.25], 10, Q.mul(q, Q.axis(0, 1, 0, PI)), 0, .07);
  const b = rig.sub([-.04, .2, 0], q); b.part(CYL, [0, .14, 0], [.4, .3, .4], [.32, .06, .08], 8, null, 0, 0); b.part(TOR, [0, .0, 0], [.42, .5, .42], [.75, .72, .66], 8, null, .12); b.ball([0, .31, 0], .1, [.75, .72, .66], 8);
}
