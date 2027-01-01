// The two rings that bear weight (sim/weights.js): the thin chain and its pulleys, the coffin out of the rack with the
// cloakroom attendant in it, the slab before the closet, its wooden door and whoever sits behind it. Drawn from G.half and
// the keep; only motion is remembered here. What stands still is in view/vault.js.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import * as D from './actors.js';
import { SLIDE, ROUND, PURSE } from '../sim/weights.js';
import { has } from '../sim/secrets.js';

const PI = Math.PI, ID = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a), YAW = a => Q.axis(0, 1, 0, a), PITCH = a => Q.axis(1, 0, 0, a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
const at01 = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));
const BONE = [1.0, .95, .84], HANDLE = [.42, .31, .14], IRON = [.17, .165, .19], STEEL = [.50, .52, .58], WOOD = [.27, .16, .095], DARKWOOD = [.17, .10, .065], GLOVE = [.94, .94, .97], SHOE = [.018, .016, .022];
const STONE = [.34, .31, .29], RELIEF = [.52, .49, .46], RIM = [.68, .65, .60], PAPER = [.80, .77, .66], INK = [.06, .055, .05], TROUSERS = [.16, .23, .46], COAT = [.045, .17, .13], GILT = [.95, .66, .16], GOLD = [1.0, .66, .2];
const DIP = .22; // how far the ring gives under him

export function createWeights(A) {
  let time = 0, dip = 0, dipAt = null, side = 1, seat = 0, coins = null, since = null, jolt = 0;
  const reset = () => { dip = 0; dipAt = null; coins = since = null; jolt = 0; };
  const borne = G => G.p.on?.kind === 'skull' && G.s.st === 'bite' && (G.s.ring?.id === 'hall' || G.s.ring?.id === 'bats') ? G.s.ring.id : null;

  function update(dt, G) {
    time += dt; const id = borne(G); if (id) dipAt = id;
    dip += ((id ? DIP : 0) - dip) * Math.min(1, dt * 9);
    if (coins && (coins.t += dt) > 2) coins = null;
    // Seconds since the door fell, for the picture: with the egg in the keep from an earlier visit it has long fallen.
    const v = G.half?.weights?.privy; since = v ? (v.quiet ? 99 : v.t) : G.keep.eggs.includes('closet') ? 99 : null;
    jolt = Math.max(0, jolt - dt);
  }

  // Where he sits up: beside where the other one comes to rest, on the side that has room.
  function sit(G, L) {
    const x = G.p.x + G.p.vx * .12; side = x < (L.x0 + L.x1) / 2 ? 1 : -1; seat = clamp(x + side * 1.45, L.x0 + .4, L.x1 - .3);
  }

  function events(G, fx) {
    let shake = 0; const L = G.L.WEIGHTS; if (!L) return 0;
    for (const e of G.ev) {
      if (e.type === 'weighed') { const hall = e.id === 'hall'; fx?.puff(hall ? L.ledge.x1 - .2 : L.closet.x0 + 2, hall ? L.ledge.y - .5 : L.closet.y0 + .3, hall ? .4 : 2.4, 12, [.35, .31, .28], { v: 1.4, size: .2, a: .3 }); shake = .06; }
      else if (e.type === 'valet') {
        if (e.st === 'lid') { sit(G, L.ledge); fx?.puff(seat, L.ledge.y, .3, 8, [.4, .36, .3], { v: .8, up: .8, size: .14 }); }
        else if (e.st === 'brush') fx?.say('cloakroom', 4.6);
        else if (e.st === 'armour') fx?.sparks(G.p.x, G.p.y + .9, 18, 3.5);
        else if (e.st === 'shut') { fx?.puff(seat, L.ledge.y, .4, 6, [.4, .36, .3], { v: 1, size: .14 }); shake = .05; }
      } else if (e.type === 'privy') {
        if (e.st === 'cough') { jolt = .5; fx?.puff(L.closet.x0 + 1.6, L.closet.y0 + 1.7, .7, 8, [.42, .38, .32], { v: 1.1, size: .12, a: .25 }); }
        else if (e.st === 'busy') { jolt = .7; fx?.say('closetBusy', 1.8); fx?.puff(L.closet.door, L.closet.y0 + 1.5, .6, 8, [.42, .38, .32], { v: 1.6, size: .12 }); shake = .08; }
        else if (e.st === 'fall') { jolt = 0; shake = .2; fx?.puff(L.closet.door - .9, L.closet.y0 + .05, 2.6, 10, [.42, .38, .32], { v: 1.6, size: .18, a: .3 }); }
        else if (e.st === 'purse') { coins = { t: 0 }; fx?.say('hushMoney', 4.8); }
      }
    }
    return shake;
  }

  // A thin chain along points, its links run on by `run` units; it trembles by `jig` while somebody only hangs from it.
  function thread(add, pts, run, jig) {
    const STEP = .13; let carry = ((run % STEP) + STEP) % STEP, odd = Math.round((run - carry) / STEP) & 1;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], d = V.sub(pts[i], a), l = V.len(d), u = V.mul(d, 1 / l), q = Q.fromY(u);
      for (; carry < l; carry += STEP, odd ^= 1) {
        const p = V.add(a, V.mul(u, carry)), sag = jig * Math.sin(time * 43 + carry * 7) * Math.sin(PI * carry / l);
        add(TOR, [p[0] - u[1] * sag, p[1] + u[0] * sag, p[2], 4, ...Q.mul(q, Q.mul(Q.axis(0, 1, 0, odd ? PI / 2 : .25), PITCH(PI / 2))), .085, .19, .16, .2, ...STEEL, .16]);
      }
      carry -= l;
    }
  }
  // A wheel on a strap from the ceiling.
  function pulley(add, x, y, turn) {
    add(BOX, [x, (y - 14) / 2 + .02, -.52, 4, ...ID, .09, -14 - y, .07, .01, ...IRON, 0]); add(BOX, [x, -14.04, -.5, 4, ...ID, .42, .1, .3, .02, ...IRON, 0]);
    add(TOR, [x, y - .24, -.36, 4, ...PITCH(PI / 2), .56, .5, .56, .17, .42, .30, .18, .08]);
    for (let i = 0; i < 4; i++) add(BOX, [x, y - .24, -.37, 4, ...ROLL(turn + i * PI / 4), .46, .035, .03, .008, ...IRON, 0]);
    add(SPH, [x, y - .24, -.32, 4, ...ID, .1, .1, .1, 0, .7, .55, .3, .15]);
  }
  function lines(G, c, id, k) {
    const hung = G.s.st === 'bite' && G.s.ring?.id === id && G.p.hang && !G.p.ground, r = G.L.RINGS.find(r => r.id === id), low = dipAt === id ? dip : 0, run = ease(k) * 2.2;
    const L = G.L.WEIGHTS, x0 = mix(L.ledge.x0 + 2, L.ledge.x0, ease(k));
    const pts = id === 'hall' ? [[r.x + .16, r.y + .22 - low, -.14], [r.x + .75, -15.25, -.36], [L.ledge.x0 - .05, -15.25, -.36], [x0 + .12, L.ledge.y - .06, -.3]]
      : [[r.x - .16, r.y + .22 - low, -.14], [r.x - .75, -15.25, -.36], [L.closet.x1 + .5, -15.25, -.36], [L.closet.x1 - .1, -14.45, 2.2]];
    thread(c.add, pts, -run - low, hung ? .06 : 0);
    pulley(c.add, pts[1][0], -15.22, run * 4); pulley(c.add, pts[2][0], -15.22, run * 4);
    if (id === 'bats') c.add(TOR, [pts[3][0], pts[3][1], 2.33, 4, ...PITCH(PI / 2), .3, .3, .3, .2, ...IRON, 0]);
    else c.add(TOR, [pts[3][0], pts[3][1] + .03, -.3, 4, ...PITCH(PI / 2), .16, .2, .16, .2, ...GILT, .2]);
  }

  // ---- the coffin of the rack and the attendant in it
  function coffin(G, c, open) {
    const L = G.L.WEIGHTS.ledge, k = clamp((G.half?.weights?.hall ?? 0) / SLIDE, 0, 1), x0 = mix(L.x0 + 2, L.x0, ease(k)), y = L.y, add = c.add;
    const box = (ax, bx, ay, by, z0, z1, col, mat = 6, bev = .05, q = ID, em = 0) => add(BOX, [(ax + bx) / 2, (ay + by) / 2, (z0 + z1) / 2, mat, ...q, bx - ax, by - ay, z1 - z0, bev, ...col, em]);
    box(x0, x0 + 2.8, y - .56, y - .16, -.42, .42, WOOD, 6, .1); box(x0 + .04, x0 + 2.76, y - .62, y - .54, -.45, .45, DARKWOOD);
    box(x0 + .55, x0 + 1.15, y - .55, y - .16, -.5, .5, WOOD, 6, .14); // the shoulders
    for (const x of [.3, 1.45, 2.55]) { box(x0 + x - .045, x0 + x + .045, y - .6, y - .16, .4, .52, IRON, 4, .01); add(SPH, [x0 + x, y - .38, .535, 4, ...ID, .07, .07, .05, 0, ...STEEL, .1]); }
    for (const x of [.88, 2.05]) { box(x0 + x - .2, x0 + x + .2, y - .42, y - .37, .5, .55, HANDLE, 4, .02); for (const d of [-.17, .17]) box(x0 + x + d - .025, x0 + x + d + .025, y - .42, y - .3, .44, .53, HANDLE, 4, .01); }
    box(x0 + .08, x0 + 2.72, y - .18, y - .14, -.34, .34, [.03, .018, .016], 0, .005); // the gap under the lid: dark inside
    // The lid in two halves, hinged at the back; the one beside him lifts.
    for (const half of [-1, 1]) {
      const a = x0 + (half < 0 ? 0 : 1.42), b = a + 1.38, up = half === side ? open : 0, q = PITCH(-up * 1.75), hinge = [(a + b) / 2, y - .1, -.4];
      const part = (dx, dy, dz, sx, sy, sz, col, mat = 6, bev = .03) => add(BOX, [...V.add(hinge, Q.rot(q, [dx, dy, dz])), mat, ...q, sx, sy, sz, bev, ...col, 0]);
      part(0, .03, .42, b - a, .11, .9, DARKWOOD, 6, .04); part(0, .075, .42, b - a - .22, .055, .56, [.34, .21, .12]); part(half * .2, .105, .42, .42, .01, .08, STEEL, 4, .004); part(half * .1, .105, .42, .08, .01, .34, STEEL, 4, .004);
    }
    // Two gloved fingers over the rim, from inside.
    if (open < .05) for (const dx of [.22, .42]) {
      const tap = dx > .3 ? Math.max(0, Math.sin(time * 2.1)) ** 16 * .05 : 0, x = x0 + dx;
      add(SPH, [x, y - .16 + tap, .47, 8, ...ID, .14, .11, .14, 0, ...GLOVE, .32]); add(CYL, [x, y - .25 + tap, .53, 8, ...PITCH(.3), .11, .18, .11, 1, ...GLOVE, .32]); add(SPH, [x, y - .34 + tap, .55, 8, ...ID, .12, .11, .1, 0, ...GLOVE, .32]);
    }
    return x0;
  }

  // Arm bones from a shoulder to a hand, the elbow dropped.
  function arm(rig, sh, hand, l = .42) {
    const d = V.sub(hand, sh), D2 = Math.max(.01, V.len(d)), mid = V.add(sh, V.mul(d, .5)), h = Math.sqrt(Math.max(0, l * l - D2 * D2 / 4)), el = [mid[0] + d[1] / D2 * h * (d[0] < 0 ? -1 : 1), mid[1] - Math.abs(d[0]) / D2 * h, mid[2]];
    rig.bone(sh, el, .075); rig.bone(el, hand, .065); return el;
  }

  function attendant(G, c, open, sit) {
    if (sit <= .01) return;
    const L = G.L.WEIGHTS.ledge, C = G.half?.weights?.cloak, t = C?.t ?? 99, p = G.p, f = -side;
    // World coordinates throughout; f: which way he faces.
    const rig = new D.Rig(c.add, [0, 0, 0], ID, 1, .3), x = seat, y = L.y - .5 + .5 * sit, z = -.14, lean = f * .1 * sit;
    const chest = [x + lean, y + .5 * sit, z], head = [x + lean * 1.7, y + .98 * sit, z + .04], yaw = YAW(f > 0 ? -.75 : -PI + .75);
    rig.ball([x, y + .05, z], [.34, .2, .3], BONE, 3);
    if (A.has('ribcage')) rig.part(A.ids.ribcage, [x + lean * .4, y + .08 * sit, z], [.52, .62 * sit, .52], BONE, 10, Q.mul(yaw, YAW(PI / 2)), 0, .1);
    // His uniform: an open coat, a collar, two rows of buttons.
    for (const s of [-1, 1]) { rig.part(BOX, [chest[0] - f * .03 + s * .17, chest[1] - .15 * sit, z + .06], [.15, .52 * sit, .3], COAT, 8, ROLL(s * .09 - lean), .05); for (let i = 0; i < 3; i++) rig.ball([chest[0] + s * .11, chest[1] - .02 - i * .13 * sit, z + .23], .05, GILT, 4, .5); }
    rig.part(BOX, [chest[0], chest[1] + .13 * sit, z + .02], [.46, .1, .32], COAT, 8, ROLL(-lean), .03);
    const nod = t > ROUND.brush && t < ROUND.down ? Math.sin(t * 2.4) * .06 : 0, hq = Q.mul(yaw, ROLL(-.12 + nod));
    if (A.has('skull')) { rig.part(A.ids.skull, [head[0], head[1] - .21, head[2]], [.52, .52, .52], BONE, 10, Q.mul(hq, YAW(PI / 2)), 0, .14); } else rig.ball(head, .4, BONE, 3);
    for (const s of [-1, 1]) rig.ball(V.add(head, Q.rot(hq, [.2, -.02, s * .095])), .065, [1, .5, .12], 5, 3.5);
    // The peaked cap: a tall crown, a wider flat top, a gilt band and a black peak.
    const top = V.add(head, Q.rot(hq, [-.01, .28, 0]));
    rig.part(CYL, top, [.38, .2, .38], COAT, 8, hq, 1.06, .12); rig.part(CYL, V.add(top, [0, .12, 0]), [.47, .06, .47], COAT, 8, hq, .94, .12); rig.part(CYL, V.add(top, [0, -.085, 0]), [.41, .06, .41], GILT, 4, hq, 1, .6);
    rig.part(BOX, V.add(top, Q.rot(hq, [.24, -.12, 0])), [.22, .035, .32], SHOE, 4, hq, .01);
    // The brush hand goes to his cloak; the other holds the rim.
    const brushing = t >= ROUND.brush - .3 && t < ROUND.down && C && !C.away, s0 = [chest[0] + f * .12, chest[1] + .08, z + .2];
    let hand = [x + f * .38, y + .34 * sit, z + .34];
    if (brushing) {
      const stroke = Math.sin((t - ROUND.brush) * 8.2), want = [p.x - f * .36, p.y + .66 + stroke * .24, -.04], d = V.sub(want, s0), l = V.len(d), most = .95, k = at01(t, ROUND.brush - .3, ROUND.brush);
      hand = V.mix(hand, l > most ? V.add(s0, V.mul(d, most / l)) : want, k);
      if (Math.cos((t - ROUND.brush) * 8.2) < -.5) for (let i = 0; i < 3; i++) c.P.push(hand[0] + f * (.14 + i * .06), hand[1] - .06 - i * .07 - ((time * 3 + i) % 1) * .1, .3, .11, .12, .10, .08, 0);
    }
    arm(rig, s0, hand, .5); rig.ball(hand, .15, GLOVE, 8, .35);
    { const b = V.add(hand, [f * .08, .01, .2]); rig.part(BOX, b, [.13, .42, .16], [.62, .36, .15], 6, null, .05, .3); for (let i = -2; i <= 2; i++) rig.part(BOX, V.add(b, [f * .12, i * .078, 0]), [.13, .045, .13], [.92, .84, .62], 3, null, .008, .3); }
    const s1 = [chest[0] - f * .1, chest[1] + .06, z - .18], rest = [x - f * .1, L.y + .02, .3];
    arm(rig, s1, rest, .45);
    // The idle glove lies flat on the rim, the fingers over the edge.
    { c.add(SPH, [rest[0], rest[1] + .03, rest[2] + .2, 8, ...ID, .2, .1, .16, 0, ...GLOVE, .32]); for (let i = -1; i <= 1; i++) c.add(SPH, [rest[0] + i * .062, rest[1] - .035, rest[2] + .29, 8, ...ID, .052, .13, .06, 0, ...GLOVE, .32]); }
  }

  // ---- the closet
  const CLIP = -14.08;
  // The slab: a wall of stones with a coffin's outline raised on it. It draws up into the masonry over the room.
  function slab(G, c, rise) {
    const C = G.L.WEIGHTS.closet, up = rise * 3.4, add = c.add;
    const box = (ax, bx, ay, by, z0, z1, col, mat = 1, bev = .05, em = 0) => { const lo = ay + up, hi = Math.min(by + up, CLIP); if (hi - lo > .02) add(BOX, [(ax + bx) / 2, (lo + hi) / 2, (z0 + z1) / 2, mat, ...ID, bx - ax, hi - lo, z1 - z0, Math.min(bev, (hi - lo) / 3), ...col, em]); };
    const edge = (a, b, w, col) => { for (let i = 0; i < 8; i++) { const x = mix(a[0], b[0], (i + .5) / 8), y = mix(a[1], b[1], (i + .5) / 8) + up, d = [b[0] - a[0], b[1] - a[1]]; if (y < CLIP - .06) add(BOX, [x, y, 2.36, 1, ...ROLL(Math.atan2(d[1], d[0])), Math.hypot(...d) / 8 + .03, w, .14, .03, ...col, .05]); } };
    if (up > 3.3) return;
    const foot = C.y0 + .2, mid = (C.x0 + C.x1) / 2 - .05;
    box(C.x0, C.x1, foot, C.y1 + .02, 1.95, 2.22, STONE, 12, .04);
    for (let j = 0; j < 6; j++) for (let x = C.x0 - (j % 2) * .45; x < C.x1; x += .9) box(Math.max(C.x0, x) + .02, Math.min(C.x1, x + .9) - .02, foot + j * .54 + .02, Math.min(C.y1, foot + (j + 1) * .54) - .02, 2.18, 2.27, V.mul(STONE, .86 + ((j * 5 + x * 3 | 0) % 3) * .09), 1, .04);
    // The coffin, upright: narrow at the foot, widest at the shoulders.
    const Y = [C.y0 + .24, C.y0 + 2.2, C.y1 - .12], W = [.62, 1.12, .66], half = y => y < Y[1] ? mix(W[0], W[1], (y - Y[0]) / (Y[1] - Y[0])) : mix(W[1], W[2], (y - Y[1]) / (Y[2] - Y[1]));
    for (let i = 0; i < 14; i++) { const a = mix(Y[0], Y[2], i / 14), b = mix(Y[0], Y[2], (i + 1) / 14), w = half((a + b) / 2); box(mid - w, mid + w, a - .005, b + .005, 2.22, 2.34, RELIEF, 1, .02); }
    for (const s of [-1, 1]) { edge([mid + s * W[0], Y[0]], [mid + s * W[1], Y[1]], .1, RIM); edge([mid + s * W[1], Y[1]], [mid + s * W[2], Y[2]], .1, RIM); }
    edge([mid - W[0], Y[0] + .04], [mid + W[0], Y[0] + .04], .1, RIM); edge([mid - W[2], Y[2] - .02], [mid + W[2], Y[2] - .02], .1, RIM);
    box(mid - .08, mid + .08, C.y0 + 1.4, C.y0 + 2.85, 2.33, 2.4, RIM, 1, .02, .06); box(mid - .42, mid + .42, C.y0 + 2.2, C.y0 + 2.36, 2.33, 2.41, RIM, 1, .02, .06); // the cross
    box(C.x0 + .02, C.x1 - .02, foot - .02, foot + .08, 1.93, 2.3, DARKWOOD, 4, .02); // the iron shoe of the slab
  }
  // Polished shoes with white spats, one at each place; toes towards him.
  function shoes(c, at, glint) {
    for (const [x, y, z] of at) {
      c.add(SPH, [x, y + .09, z, 4, ...ROLL(-.08), .44, .19, .3, 0, ...SHOE, 0]); c.add(SPH, [x - .14, y + .12, z - .02, 4, ...ID, .24, .24, .26, 0, ...SHOE, 0]);
      c.add(SPH, [x + .08, y + .16, z + .12, 5, ...ID, .07, .035, .04, 0, .9, .92, 1, 1.6]); c.add(SPH, [x - .12, y + .2, z, 8, ...ID, .2, .09, .22, 0, ...PAPER, .1]);
      if (glint) c.P.push(x + .1, y + .17, z + .2, .16 * glint, .2 * glint, .2 * glint, .24 * glint, 0);
    }
  }

  // Behind the door: on his seat, the paper up. t: seconds since the door fell; null: it stands.
  function sitter(G, c, t) {
    const C = G.L.WEIGHTS.closet, y = C.y0, x = C.x0 + .7, z = -.45, add = c.add, rig = new D.Rig(add, [0, 0, 0], ID, 1, .34);
    add(BOX, [x - .06, y + .27, z - .1, 6, ...ID, .95, .54, .85, .06, ...WOOD, 0]); add(TOR, [x + .02, y + .56, z, 6, ...ID, .6, .35, .55, .2, .5, .34, .2, .05]);
    // How far the paper is down (he stares), the head turned, the purse held out.
    const down = t === null || t >= 99 ? 0 : at01(t, .45, .9) - at01(t, 4.6, 5.4), out = t === null || t >= 99 ? 0 : at01(t, PURSE - .6, PURSE) - at01(t, PURSE + 1.7, PURSE + 2.4);
    const cough = jolt > 0 ? Math.abs(Math.sin(time * 24)) * .06 * Math.min(1, jolt * 3) : 0, hip = [x, y + .66, z], chest = [x + .06, y + 1.02 + cough, z], head = [x + .14 + down * .06, y + 1.53 + cough * 1.5, z + .06];
    rig.ball(hip, [.4, .24, .34], BONE, 3);
    if (A.has('ribcage')) rig.part(A.ids.ribcage, [x + .03, y + .7 + cough, z], [.56, .66, .56], BONE, 10, YAW(.35), 0, .1);
    const hq = Q.mul(YAW(mix(-.45, -1.05, down)), ROLL(-.18 + down * .14));
    if (A.has('skull')) rig.part(A.ids.skull, [head[0], head[1] - .2, head[2]], [.5, .5, .5], BONE, 10, Q.mul(hq, YAW(PI / 2)), 0, .14); else rig.ball(head, .4, BONE, 3);
    for (const s of [-1, 1]) rig.ball(V.add(head, Q.rot(hq, [.2, -.02, s * .09])), .06 + down * .035, [1, .55, .16], 5, 2 + 4 * down);
    // Legs apart, the far one behind, so that both pairs of knees, trouser legs and shoes are seen.
    for (const s of [-1, 1]) {
      const fx = s < 0 ? .56 : .98, knee = [x + fx - .06, y + .7, z + s * .18], ankle = [x + fx, y + .2, z + s * .2];
      rig.bone([x + .1, y + .66, z + s * .15], knee, .1); rig.ball(knee, .15, BONE, 3); rig.bone(knee, ankle, .085);
      // The trouser leg slid down about the ankle, and on it what was under it: white, with red hearts.
      const cloth = (dy, w, h, col, em, lean = 0) => add(CYL, [ankle[0], y + dy, ankle[2], 8, ...ROLL(lean), w, h, w, 1, ...col, em]);
      cloth(.15, .36, .24, TROUSERS, .45); cloth(.28, .43, .07, TROUSERS, .6, .1 * s);
      cloth(.39, .38, .15, [.9, .88, .86], .3, -.08 * s);
      for (const [dx, dy] of [[-.1, .42], [.03, .37], [.13, .43]]) add(SPH, [ankle[0] + dx, y + dy, ankle[2] + .2, 0, ...ID, .07, .065, .04, 0, .8, .03, .06, .8]);
      shoes({ add, P: c.P }, [[ankle[0] + .06, y - .02, ankle[2] + .04]], 0);
    }
    // The paper, two pages with a fold, held before him or sunk into his lap.
    const py = y + mix(1.22, .78, down), px = x + mix(.56, .62, down), pq = Q.mul(YAW(-.3), PITCH(-down * .7));
    const page = (dx, dy, dz, sx, sy, col, em = .1) => add(BOX, [...V.add([px, py + cough, z + .42], Q.rot(pq, [dx, dy, dz])), 8, ...pq, sx, sy, .025, .006, ...col, em]);
    for (const s of [-1, 1]) {
      page(s * .25, 0, -Math.abs(s) * .0, .48, .68, PAPER, .16);
      page(s * .25, .25, .02, .4, .075, INK, 0); for (let i = 0; i < 5; i++) page(s * .25 - (i % 2) * .03, .12 - i * .085, .02, .38 - (i % 2) * .08, .022, INK, 0);
      if (s > 0) page(.25, -.2, .022, .17, .15, [.28, .26, .23], 0);
    }
    const hands = [[px - .5, py - .08 + cough, z + .36], [px + .5, py - .08 + cough, z + .36]];
    const reach = [x + 1.12, y + 1.05, z + .55];
    arm(rig, [chest[0] - .24, chest[1] + .12, z + .14], hands[0]); rig.ball(hands[0], .12, BONE, 3);
    const h1 = V.mix(hands[1], reach, out); arm(rig, [chest[0] + .24, chest[1] + .12, z + .14], h1, .5); rig.ball(h1, .12, BONE, 3);
    if (out > .05) { // the purse: a fat little sack, tied, with a coin peeping out
      const p = [h1[0] + .1, h1[1] - .16, h1[2] + .05]; add(SPH, [...p, 8, ...ID, .42 * out, .38 * out, .36 * out, 0, .42, .24, .09, .25]); add(CYL, [p[0], p[1] + .2 * out, p[2], 8, ...ID, .14 * out, .14 * out, .14 * out, 1.5, .42, .24, .09, .25]);
      add(TOR, [p[0], p[1] + .17 * out, p[2], 4, ...ID, .2 * out, .24 * out, .2 * out, .2, ...GILT, .5]); c.P.push(p[0], p[1] + .28 * out, p[2] + .2, .3 * out, .3 * out, .2 * out, .05 * out, 0);
    }
  }

  // The wooden door with its heart. t: seconds since it began to fall: forward out of the room and down to the floor.
  function door(G, c, t) {
    const C = G.L.WEIGHTS.closet, x0 = C.x0 + .12, x1 = C.door - .02, w = x1 - x0, mx = (x0 + x1) / 2, H = 2.36, add = c.add;
    let hinge = [mx, C.y0, .55], a = 0, roll = 0;
    if (t !== null) {
      const tip = clamp(t / .45, 0, 1) ** 2; a = tip * PI / 2;
      const drop = clamp((t - .45) / .55, 0, 1); hinge = [mx + drop * .35, mix(C.y0, -23.9, drop * drop), mix(.55, 2.2, drop)]; roll = drop * -.12;
      if (t >= 1) a = PI / 2; else a = tip * PI / 2 + drop * .08 * Math.sin(drop * 9);
    } else if (jolt > 0) a = Math.sin(time * 38) * .09 * jolt, roll = Math.sin(time * 31) * .025 * jolt;
    const q = Q.mul(ROLL(roll), PITCH(a)), at = (dx, dy, dz) => V.add(hinge, Q.rot(q, [dx, dy, dz]));
    const part = (dx, dy, dz, sx, sy, sz, col, mat = 6, turn = q, bev = .025, em = 0) => add(BOX, [...at(dx, dy, dz), mat, ...turn, sx, sy, sz, bev, ...col, em]);
    const n = 5; for (let i = 0; i < n; i++) part(-w / 2 + (i + .5) * w / n, H / 2, 0, w / n - .025, H - (i % 2) * .03, .11, V.mul([.40, .24, .12], .85 + (i * 7 % 3) * .11), 6);
    for (const y of [.3, H - .3]) part(0, y, .08, w - .1, .15, .06, DARKWOOD);
    part(0, H / 2 - .18, .075, .13, 1.3, .05, DARKWOOD, 6, Q.mul(q, ROLL(.95)));
    for (const s of [-1, 1]) add(SPH, [...at(s * .085, 1.34, .075), 0, ...q, .2, .2, .05, 0, .012, .008, .006, 0]); // the heart cut into it
    part(0, 1.25, .072, .16, .16, .02, [.012, .008, .006], 0, Q.mul(q, ROLL(PI / 4)), .004);
    for (const y of [.3, H - .3]) part(-w / 2 + .2, y, .12, .36, .07, .03, IRON, 4);
    add(SPH, [...at(w / 2 - .2, 1.05, .13), 4, ...ID, .13, .13, .13, 0, ...GILT, .3]);
    const sign = A.ids.sign_privy;
    if (sign !== undefined) { part(0, H - .63, .08, 1.34, .42, .05, DARKWOOD); c.late(sign, [...at(0, H - .81, .13), 10, ...q, .36, .36, .36, 0, 1.2, 1.12, .96, .5]); }
  }

  function closet(G, c) {
    const C = G.L.WEIGHTS.closet, k = clamp((G.half?.weights?.bats ?? 0) / SLIDE, 0, 1), rise = ease(k);
    if (rise > 0 || since !== null) {
      sitter(G, c, since);
      door(G, c, since === null ? null : since);
      // His candle on a bracket.
      const x = C.x1 - .95, y = C.y0 + 2.45; c.add(BOX, [x, y - .05, -1.2, 4, ...ID, .3, .08, .3, .02, ...IRON, 0]); c.add(CYL, [x, y + .16, -1.16, 15, ...ID, .13, .34, .13, .92, .75, .68, .5, 1]); const b = c.flame(x, y + .34, -1.16, .2, 1);
      c.lights.push({ x: x - .7, y: y + .1, z: .7, r: 4.2, c: [1.5 * b, .85 * b, .35 * b] });
    }
    if (rise < 1) slab(G, c, rise);
    if (rise < .08) { shoes(c, [[C.x0 + 1.25, C.y0 - .02, 2.34], [C.x0 + 1.77, C.y0 - .02, 2.38]], Math.max(0, Math.sin(time * 1.7)) ** 8 * .9 + .25); c.lights.push({ x: C.x0 + 2.4, y: C.y0 + .5, z: 3.6, r: 2.6, c: [.55, .5, .55] }); }
  }

  function draw(G, c) {
    const L = G.L.WEIGHTS; if (!L) return;
    const h = G.half?.weights, hall = c.near((L.ledge.x0 + L.ledge.x1) / 2, -18), bats = c.near(L.closet.x1, -16.5) || c.near(L.closet.x0, -21);
    if (hall || c.near(432, -17)) {
      const C = h?.cloak, t = C?.t ?? null, open = t === null ? 0 : at01(t, 0, .45) * (1 - at01(t, ROUND.done - .45, ROUND.done)), sits = t === null ? 0 : at01(t, .3, ROUND.up + .15) * (1 - at01(t, ROUND.down + .5, ROUND.done - .5));
      if (t !== null && !seat) sit(G, L.ledge);
      lines(G, c, 'hall', clamp((h?.hall ?? 0) / SLIDE, 0, 1));
      coffin(G, c, open); attendant(G, c, open, sits);
    }
    if (bats || c.near(488, -17)) {
      lines(G, c, 'bats', clamp((h?.bats ?? 0) / SLIDE, 0, 1));
      closet(G, c);
      // The wet edge of the sill catches the light.
      const x1 = L.closet.x1, y = L.closet.y0;
      c.add(BOX, [x1 + 1.8, y - .045, 1.262, 4, ...ID, 3.55, .05, .02, .008, .55, .68, .85, .55]);
      for (let i = 0; i < 4; i++) { const g = Math.max(0, Math.sin(time * 1.3 + i * 2.2)) ** 10; if (g > .03) c.P.push(x1 + .4 + i * .93, y - .03, 1.35, .28 * g, .22 * g, .3 * g, .42 * g, 0); }
      const fall = (time * .45) % 1; c.add(SPH, [x1 + 2.7, y - .34 - fall * fall * 5.5, 1.2, 0, ...ID, .045, .1, .045, 0, .55, .72, .95, .8]);
    }
    // Coins from the purse to him.
    if (coins) for (let i = 0; i < 10; i++) {
      const u = clamp((coins.t - i * .07) / .6, 0, 1); if (u <= 0 || u >= 1) continue;
      const from = [L.closet.x0 + 1.95, L.closet.y0 + 1.0, .15], to = [G.p.x, G.p.y + .9, .1], x = mix(from[0], to[0], u), y = mix(from[1], to[1], u) + Math.sin(PI * u) * (.7 + (i % 3) * .18);
      if (A.ids.coin !== undefined) c.add(A.ids.coin, [x, y - .15, .2, 10, ...YAW(time * 14 + i), .34, .34, .34, 0, ...GOLD, .5]); else c.add(CYL, [x, y, .2, 4, ...PITCH(PI / 2), .28, .07, .28, 1, ...GOLD, .5]);
      c.P.push(x, y, .35, .22, .16, .1, .02, 0);
    }
  }

  // Up at the closet, on its sill or on the head at its ring the pit below would draw the eye down: it stays up here.
  function camera(G) {
    const L = G.L.WEIGHTS, p = G.p; if (!L) return null;
    const C = L.closet; if (p.dead) return null;
    // Climbing to that ring (the chain shortened, not merely swinging), before anything has been borne: the look goes over to
    // the wall with the slab and the shoes, so that they are seen before they move.
    if (G.s.st === 'bite' && G.s.ring?.id === 'bats' && !G.half?.weights?.bats && !has(G, 'closet') && G.s.len < 3 && p.y < C.y0 - 1.5) return { x: clamp(p.x - 4.4, 481.6, 484.6), y: C.y0 - .7, z: 10.6 };
    if (p.y < C.y0 - 1.5 || p.y > C.y1 || p.x < C.x0 - .5 || p.x > 490) return null;
    const out = clamp((p.x - C.x1) / 4, 0, 1); // closer the further in he is
    return { x: clamp(p.x - 1.2, 480.9, 483.6), y: C.y0 + 1.1 + .2 * out, z: 8.8 + 2.4 * out };
  }

  return { reset, update, events, draw, camera, dip: G => (borne(G) && dipAt === borne(G) ? dip : 0), sag: id => (dipAt === id ? dip : 0) };
}
