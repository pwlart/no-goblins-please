// The Polisher as a picture: the model is cut into body and brush, so that the brush can spin, hang on the floor and be
// held before his face. All of it comes from e.act, e.at, e.safe, e.hit and G.form (nothing from events, a load drops them).
// What he looks like says what a head from the front does: open only while the brush lies on the floor and the key turns,
// his eyes out (in a line they light again as the sign that he spins next); one who is safe holds the brush before his
// face and glares.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { Rig, drawBearer, BONE } from './actors.js';
import { LINE } from '../sim/polisher.js';

export const H = 1.9;
// The brush in the model's own unit box (GLB front is +z): its middle and radius. Everything ahead of CUT belongs to it.
const HUB = [0, .445, .32], RAD = .34, CUT = .235;
const PI = Math.PI, FRONT = Q.axis(0, 1, 0, PI / 2), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const tilt = a => Q.axis(0, 0, 1, a), YAW = a => Q.axis(0, 1, 0, a), SPIN = a => Q.axis(1, 0, 0, a);
const WARM = [1, .52, .14], BRASS = [.80, .60, .24];
// Called once, when the file has come (manifest.js): two models that share the mesh and pictures of the whole one.
export function cutPolisher(n, m, ids, R) {
  if (n !== 'polisher' || !R.addPart) return; const p = m.position, ix = m.index, body = [], brush = [];
  for (let t = 0; t < ix.length; t += 3) (p[ix[t] * 3 + 2] + p[ix[t + 1] * 3 + 2] + p[ix[t + 2] * 3 + 2] > CUT * 3 ? brush : body).push(ix[t], ix[t + 1], ix[t + 2]);
  ids['polisher-body'] = R.addPart('polisher-body', ids[n], body); ids['polisher-brush'] = R.addPart('polisher-brush', ids[n], brush);
}

// Where the brush is: hub forward and up from his feet, a: how far its face is turned up.
const HANG = { x: .92, y: .29, a: 1.15 }, READY = { x: .61, y: .86, a: 0 }, REV = { x: .66, y: .98, a: -.05 }, SPINNING = { x: .72, y: .84, a: -.12 }, GUARD = { x: .50, y: 1.20, a: -.10 };
const between = (u, v, k) => ({ x: mix(u.x, v.x, k), y: mix(u.y, v.y, k), a: mix(u.a, v.a, k) });

// What he shows, from the state alone.
export function lookOf(G, e) {
  const line = e.line && G.form.st === 'fight', two = line ? G.en.filter(o => o.line) : [], sign = line && G.form.act === 'sign' && two[G.form.turn] === e;
  if (e.act === 'spin') return 'spin';
  if (e.safe) return sign ? 'guardsign' : 'guard';
  if (e.act === 'wind') return sign ? 'sign' : 'open';
  return e.act === 'rev' ? 'rev' : e.act === 'drop' ? 'drop' : 'idle';
}

export function drawPolisher(G, e, x, y, { A, add, late, P, lights, t }) {
  const look = lookOf(G, e), d = e.d > 0 ? 1 : -1, open = look === 'open' || look === 'sign', guard = look === 'guard' || look === 'guardsign', spin = look === 'spin', sign = look === 'rev' || look === 'sign' || look === 'guardsign';
  // the brush moves from where it was into its new place
  const b = open ? between(e.act === 'wind' ? SPINNING : READY, HANG, ease(clamp(e.at / .28, 0, 1)))
    : guard ? between(e.at + e.hit < .52 ? SPINNING : HANG, GUARD, ease(clamp(1 - (e.hit - .2) / .3, 0, 1))) : // the wound (hit .5) lifts it, a later clank (.2) leaves it up
     spin ? between(REV, SPINNING, clamp(e.at / .2, 0, 1)) : look === 'rev' ? between(READY, REV, ease(clamp(e.at / .25, 0, 1))) : READY;
  const wob = e.hit > 0 ? Math.sin(t * 55) * .05 * clamp(e.hit * 4, 0, 1) : 0, shiver = sign || spin ? Math.sin(t * 47) * .018 : 0;
  const toCam = spin || sign && !guard ? .80 : .55, yaw = YAW(d > 0 ? -toCam : -PI + toCam), rig = new Rig(add, [x + wob, y, 0], yaw, 1, .25);
  const lean = open ? .14 * ease(clamp(e.at / .3, 0, 1)) : spin ? .09 : guard ? -.05 : look === 'drop' ? Math.sin(t * 2.3 + e.hx) * .07 : Math.sin(t * 1.7 + e.hx) * .015;
  const body = rig.sub([0, open ? 0 : Math.abs(Math.sin(t * 5 + e.hx)) * (e.vx ? .06 : 0), 0], tilt(-lean));
  const cut = A.has('polisher-body') && A.has('polisher-brush'), dim = guard ? [2.7, 2.2, 2] : [2.3, 2.1, 1.9];
  if (cut) body.part(A.ids['polisher-body'], [0, 0, 0], [H, H, H], dim, 10, FRONT, 0, .14);
  else if (A.has('polisher')) body.model('polisher', [0, 0, 0], H, null, dim, .14);
  else drawBearer(body, H * .9, t, 0);

  // ---- the eyes: out in the pause, red over the brush when he is safe
  const eye = (z, s, c, em) => body.ball([.135, 1.425, z], [s, s * .8, s], c, 5, em);
  if (guard) for (const z of [-1, 1]) { eye(z * .1, .12, [1, .10, .04], 7); body.part(BOX, [.17, 1.52, z * .11], [.04, .045, .19], [.05, .03, .02], 3, Q.axis(1, 0, 0, -z * .6), .012); const w = body.at([.2, 1.42, z * .1]); P.push(w[0], w[1], w[2] + .25, .26, .55, .04, .02, 0); }
  else if (!open || sign) for (const z of [-1, 1]) { eye(z * .1, sign || spin ? .095 : .07, [1, .50, .10], sign || spin ? 6 : 2); if (sign || spin) { const w = body.at([.2, 1.425, z * .1]); P.push(w[0], w[1], w[2] + .2, .17, .40, .17, .03, 0); } }
  else for (const z of [-1, 1]) body.part(BOX, [.15, 1.43, z * .1], [.03, .026, .12], [.06, .045, .035], 3, null, .01); // shut

  // ---- the key on his back: it turns only in the pause
  const turning = look === 'open' || look === 'sign', ang = turning ? t * 6.5 : .25, at = [-.88, .74, 0], q = SPIN(ang), K = .55;
  if (A.has('windkey')) body.part(A.ids.windkey, V.sub(at, Q.rot(q, [0, K / 2, 0])), [K, K, K], [2.5, 1.9, .85], 10, q, 0, turning ? .55 + .3 * Math.sin(t * 9) : .12);
  else { for (const s of [-1, 1]) body.part(TOR, V.add(at, Q.rot(q, [-.16, s * .14, 0])), [.24, .5, .24], BRASS, 4, Q.mul(q, Q.axis(1, 0, 0, PI / 2)), .14, turning ? .4 : 0); body.seg(V.add(at, [-.08, 0, 0]), V.add(at, [.3, 0, 0]), .08, .08, BRASS, 4); }
  if (turning) {
    const w = body.at(at), u = (t * 6.5 / PI) % 1; P.push(w[0], w[1], w[2] + .2, .50 + .08 * Math.sin(t * 9), .34, .19, .04, 0);
    for (let i = 0; i < 3; i++) { const an = ang + i * 2.09, s = body.at([at[0] - .24, at[1] + Math.cos(an) * .34, Math.sin(an) * .34]); P.push(s[0], s[1], s[2] + .05, .07, .9 * (1 - u * .5), .6 * (1 - u * .5), .12, 0); }
  }

  // ---- the brush, its handle and its warm outline
  const turn = spin ? t * 24 : look === 'sign' || look === 'guardsign' ? t * 5 : look === 'rev' ? e.at * e.at * 20 : 0, hub = [b.x, b.y + shiver + (look === 'sign' || look === 'guardsign' ? Math.abs(Math.sin(t * 9)) * (guard ? .08 : .12) : 0), 0], R = RAD * H; // the sign: it twitches up
  const hand = V.add(Q.rot(tilt(-lean), [.34, .82, .06]), [0, 0, 0]), rod = guard ? [.95, .5, .18] : [.34, .22, .12];
  rig.seg(hand, V.add(hub, Q.rot(tilt(b.a), [-.12, 0, 0])), .085, .075, rod, 6);
  const bq = Q.mul(tilt(b.a), SPIN(turn));
  if (cut) { const bm = Q.mul(bq, FRONT); rig.part(A.ids['polisher-brush'], V.sub(hub, Q.rot(bm, V.mul(HUB, H))), [H, H, H], [1.5, 1.32, 1.15], 10, bm, 0, .16); }
  else if (!A.has('polisher')) rig.part(CYL, hub, [R * 2, .16, R * 2], [.10, .085, .07], 4, Q.mul(bq, tilt(-PI / 2)), 1);
  const hot = spin ? 2.2 : sign ? 1.2 + Math.sin(t * 22) * .45 : guard ? .8 : open ? .25 : .5, rim = Q.mul(tilt(b.a), tilt(-PI / 2));
  if (cut || !A.has('polisher')) rig.part(TOR, V.add(hub, Q.rot(tilt(b.a), [.02, 0, 0])), [R * 2.02, .55, R * 2.02], WARM, 5, rim, .045, hot);
  if (spin || sign && !open) { // streaks on its face, so that the turning is seen
    for (let i = 0; i < 4; i++) { const an = turn + i * PI / 2, r = R * (i % 2 ? .66 : .84), p = V.add(hub, Q.rot(tilt(b.a), [.2, Math.sin(an) * r, Math.cos(an) * r])); rig.part(BOX, p, [.02, .032, spin ? .42 : .2], [1, .66, .25], 5, Q.mul(tilt(b.a), SPIN(PI / 2 - an)), .006, spin ? .9 : .6); }
  }
  const glow = (p, s, r, g, bl, al = 0) => { const w = rig.at(p); P.push(w[0], w[1], w[2] + .12, s, r, g, bl, al); };
  if (spin) { // sparks fly off where the rim meets the floor
    for (let i = 0; i < 9; i++) { const u = (t * 2.7 + i / 9) % 1, f = 1 - u; glow([b.x + .15 + u * (.7 + (i % 3) * .25), b.y - R + .08 + Math.sin(u * PI) * (.25 + (i % 4) * .09), ((i % 5) - 2) * .09], .075 * f + .02, 1.3 * f, .72 * f, .12 * f); }
    glow(hub, R * 2.3, .09, .045, .012); const w = rig.at(hub); lights.push({ x: w[0], y: w[1], z: w[2] + .7, r: 2.8, c: [1.2, .55, .14] });
  } else if (sign) for (let i = 0; i < 4; i++) { const u = (t * 2 + i / 4) % 1; glow([b.x + .1 + u * .45, b.y - R * .7 + u * .25, (i - 1.5) * .12], .05, .9 * (1 - u), .5 * (1 - u), .08 * (1 - u)); }
  else if (open) for (let i = 0; i < 3; i++) { const u = (t * .8 + i / 3) % 1; glow([b.x - .2 + i * .22, b.y + .2 + u * .7, .1], .14 + u * .24, .045 * (1 - u), .048 * (1 - u), .052 * (1 - u), .12 * (1 - u)); } // it smokes: too hot to lift
}

// He comes apart.
export function fallPolisher(x, y, dir, toss, rr) { // dir: the way the blow throws him; he faces the other way
  toss('polisher-brush', [x - dir * .6, y + 1.1, .5], [dir * 4.5, 6, 1.2], H, { life: 2.6, spin: 6 }); toss('polisher-body', [x, y + .2, 0], [dir * 2.5, 5.5, .6], H, { life: 2.2, spin: 4 }); toss('windkey', [x + dir * .6, y + .3, .2], [-dir * 2, 8, 1.5], .55, { life: 2.6, spin: 11 });
  for (let i = 0; i < 4; i++) toss('femur', [x, y + rr(-.3, .5), .1], [dir * rr(1, 5), rr(3, 8), rr(-1.5, 2)], .3);
}

// The hooks that lower the two of the Buffing Line and are drawn up again.
export function drawHooks(G, { A, add, late, P, t }) {
  const F = G.L.FORM, f = G.form; if (F?.who !== 'buffing' || !(f.st === 'enter' || f.st === 'fight' && f.t < 1.3)) return;
  const two = G.en.filter(e => e.line), rail = F.y + 12.4;
  for (const [i, x] of F.at.entries()) {
    const up = f.st === 'fight' ? ease(clamp(f.t / 1.3, 0, 1)) * 9 : 0, foot = (f.st === 'enter' ? (two[i]?.y ?? F.y) : F.y) + 1.25 + up, sway = f.st === 'enter' ? Math.sin(t * 3 + i) * .03 : Math.sin(t * 7 + i) * .08, h = 2.4, d = two[i]?.d ?? (i ? -1 : 1);
    const hx = x - d * .12;
    if (A.has('hook')) add(A.ids.hook, [hx, foot, -.12, 10, ...tilt(sway), h, h, h, 0, 2.4, 2.1, 1.8, .2]);
    else add(TOR, [hx, foot + .3, -.12, 4, ...Q.axis(1, 0, 0, PI / 2), .6, 1, .6, .12, .5, .47, .42, .1]);
    for (let yy = foot + h - .1, k = 0; yy < rail; yy += .24, k++) add(TOR, [hx - Math.sin(sway) * (yy - foot), yy, -.12, 4, ...Q.mul(YAW(k % 2 ? PI / 2 : 0), Q.axis(1, 0, 0, PI / 2)), .14, .5, .26, .16, .42, .38, .32, .08]);
    add(BOX, [hx, rail, -.12, 4, 0, 0, 0, 1, 1.4, .18, .4, .04, .2, .19, .2, 0]); P.push(hx, foot + .1, .3, .35, .10, .06, .02, 0);
  }
  void late;
}
