// The picture of the stone figure that copies him, his cloak on it, the ferry (rules: sim/figure.js, numbers: levels/secrets.js).
// Read from G, nothing here writes to G; only motion is remembered.
// One cloak: it is the hero's own cloth (view.js' Scarf). While cloakOn(G) view.js draws it on him; otherwise view.js draws
// nothing of it and this file does, on the figure, in the stone hand, on the floor or in the air. cloak() says where the
// cloth hangs from, so the same rope goes from neck to neck without a jump.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/meshes.js';
import { cloakOn } from '../sim/figure.js';
import * as D from './actors.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), k01 = k => clamp(k, 0, 1);
const ID = [0, 0, 0, 1], YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a);
const PALE = [.78, .79, .76], SHADE = [.006, .007, .008], ARM = [.56, .56, .53], DUST = [.085, .080, .070], IRON = [.05, .05, .06], WARM = [1, .66, .28];
const SC = 1.12, ON_WALL = -2.03, WALL = -2.32; // the figure's size, the plane it stands on in its field, the field's face
export const DECK = .28, BOAT = 1.55; // the ferry: its height (5 long then) and the deck he stands on, over its keel
// The taking, seconds: the hand is at the hem, it has gripped, the cloth is on the stone neck, the arm is back in the wall.
export const TAKE = { reach: .18, grip: .30, arrive: .80, gone: 1.15 };
const NONE = () => {};

export function createFigure(A) {
  let neck = null, at = null, fold = 0, from = null, fromFold = 0, hf = 1, hem = null, march = 0, froz = 0, out = null, rode = null;
  const reset = () => { neck = at = from = hem = out = rode = null; fold = fromFold = march = froz = 0; hf = 1; };

  // How high the deck has lifted him (view.js raises his picture by this): up with the boat as it comes, down as he leaves.
  const lift = G => G.half?.ferry ? DECK * ease(k01(G.half.ferry.t / .7)) : out ? DECK * (1 - k01(out.t / .22)) : 0;

  // How the figure stands this picture: place, turn, pose.
  function stance(G, c) {
    const ride = G.phase === 'ferry' ? G.half.ferry : null, worn = c.st === 'taken' && c.t >= TAKE.arrive, hit = c.st === 'duck' || c.st === 'slipped';
    const f = ride ? Math.sign(ride.to - ride.from) : c.f, side = f > 0 ? -.25 : -PI + .25, fz = c.froz > 0 && !ride, hop = c.dance ? Math.abs(Math.sin(c.dance * 9)) * .07 : 0, peek = YAW(f > 0 ? -1.25 : -PI + 1.25);
    const s = { x: c.x, y: c.y + .72 + hop, z: ON_WALL, q: YAW(side), side, f, fz, squash: 1, worn, ride, lamp: 0, head: [.05, .27], headQ: null, jaw: fz ? .5 : .1,
      o: { speed: Math.min(1, Math.abs(c.vx) / 5.5), phase: c.run * 2.75, ground: c.ground, vy: c.vy, thr: c.thr, armour: 1, t: 0, away: 0, idle: 0, land: 0 } };
    if (!ride && out?.fig) { const k = ease(k01(out.t / .45)); s.x = mix(out.fig[0], s.x, k); s.y = mix(out.fig[1], s.y, k) + Math.sin(PI * k) * .7; s.z = mix(out.fig[2], s.z, k); } // and hops back up
    if (fz) s.headQ = Q.mul(peek, ROLL(.22)); // mid-step, one eye
    if (ride) { // it rows: both hands on the oar, bending into the stroke
      const u = Math.sin(ride.t * 4.2), k = ease(k01(ride.t / .7)); s.y = c.y + lift(G); s.z = mix(ON_WALL, -.5, k); s.x = mix(c.x, G.p.x - f * 1.2, k); // in the stern
      s.o = { ...s.o, speed: 0, ground: true, thr: 0, reach: { k: 1, wide: .02, lean: .10 + .13 * u, at: [[.34 + .14 * u, -.10, .10], [.24 + .14 * u, -.26, -.06]] } };
    } else if (hit) { // under the head: hands over its skull; afterwards it peeps out, sheepish
      const k = c.st === 'duck' ? ease(k01(c.t / .18)) : 1, after = c.st === 'slipped' ? k01((c.t - .7) / .4) : 0;
      s.squash = 1 - (.30 - .12 * after) * k; s.o = { ...s.o, speed: 0, ground: true, thr: 0, land: k, reach: { k, wide: .07, lean: .24, at: [[.16, .36 - after * .22, .20], [.16, .36 - after * .22, -.20]] } };
      s.head = [mix(.05, .17, k), mix(.27, .10, k)]; s.headQ = after > .5 ? Q.mul(peek, ROLL(-.16)) : Q.mul(s.q, ROLL(-.6 * k)); s.jaw = after > .5 ? .05 : .7;
    } else if (worn) { // it struts: chest out, fists on its hips, knees high, chin up, the whole row of teeth
      const u = Math.sin(march * 4.4); s.y = c.y + .72 + Math.abs(Math.sin(march * 2.2)) * .10; s.q = Q.mul(YAW(side), ROLL(.15 + u * .03));
      s.o = { ...s.o, speed: .85, phase: march * 2.2, ground: true, thr: 0, high: .72, reach: { k: 1, wide: 0, lean: -.13, at: [[-.04, -.20, .33], [-.04, -.20, -.33]] } };
      s.head = [0, .30]; s.headQ = Q.mul(YAW(f > 0 ? -.75 : -PI + .75), ROLL(.30 + u * .05)); s.jaw = .34;
      if (G.half.stand > .5) { s.lamp = ease(k01((G.half.stand - .5) / .8)); s.o.reach.at = [[.42, .10, .22], s.o.reach.at[1]]; } // and lights itself
    } else if (G.half.stand > .5 && !fz) { // whoever stands: it comes with a lantern held out
      s.lamp = ease(k01((G.half.stand - .5) / .8));
      s.o = { ...s.o, reach: { k: s.lamp, wide: 0, lean: .05, at: [[.42, .10, .20], [-.02, -.24, -.27]] } };
    }
    return s;
  }
  function neckOf(G, c) {
    const s = stance(G, c), rig = new D.Rig(NONE, [s.x, s.y, 0], s.q, SC), o = D.drawHero(rig, s.o), w = rig.at([o.neck[0] - .06, o.neck[1] - .06, 0]);
    return [w[0], s.y + (w[1] - s.y) * s.squash, s.z + .24];
  }
  const floorSpot = (G, c) => [c.cx, G.L.MARKS.relief.y + .12, -.25];

  // The stone hand on its way: where it is at T seconds of the taking.
  function handAt(G, c, T, live) {
    const r = G.L.MARKS.relief, grip = hem || live, socket = [grip[0] + .5, r.y + 2.35];
    if (T < TAKE.reach) { const k = 1 - (1 - T / TAKE.reach) ** 3; return { p: V.mix([socket[0], socket[1], WALL + .2], live, k), socket }; }
    if (T < TAKE.grip) return { p: grip, socket };
    const to = neckOf(G, c);
    if (T < TAKE.arrive) { const k = ease((T - TAKE.grip) / (TAKE.arrive - TAKE.grip)), up = Math.sin(PI * k), p = V.mix(grip, to, k); return { p: [p[0], p[1] + up * 1.15, p[2] + up * .45], socket }; }
    return { p: V.mix(to, [socket[0], socket[1], WALL - .3], ease(k01((T - TAKE.arrive) / (TAKE.gone - TAKE.arrive)))), socket };
  }
  const hemOf = (n, f) => [n[0] - f * .95, n[1] - .36, .08];

  // view.js, every picture, before the rope moves. n: the hero's neck, face: where he looks. Answers where the cloth hangs
  // from instead (with its own face, wind, lift and floor), or null while it hangs on him as ever.
  function cloak(G, n, face, dt) {
    neck = n;
    if (cloakOn(G)) { // the last bit of the way back to his neck is a swoop, not a jump
      fold = 0; from = null;
      if (!at || G.p.dead) { at = null; return null; }
      const d = V.sub(n, at), l = V.len(d); if (l < .2 || l > 4) { at = null; return null; }
      at = V.add(at, V.mul(d, Math.min(1, dt * 18))); return { at, face };
    }
    const c = G.half.cloak, r = G.L.MARKS.relief; let wind, lift, floor, f = face; fold = 0;
    if (c.st === 'taken') {
      const live = hemOf(n, hf);
      if (c.t < TAKE.reach) { at = n; hem = null; } // still on him: the hand is on its way
      else {
        hem ||= live;
        if (c.t < TAKE.grip) at = V.mix(n, hem, k01((c.t - TAKE.reach) / (TAKE.grip - TAKE.reach)));
        else if (c.t < TAKE.arrive) at = handAt(G, c, c.t, live).p;
        else { at = neckOf(G, c); f = c.f; wind = .9 + Math.sin(march * 4.4) * 1.3; lift = 2.2 + Math.sin(march * 4.4 + 1) * 3.2; } // it swings it
      }
    } else if (c.st === 'duck') { // over its head and down
      const k = ease(k01(c.t / .3)); at = V.mix(neckOf(G, c), floorSpot(G, c), k); fold = k; f = c.f; floor = r.y + .04; wind = .2;
    } else if (c.st === 'slipped') { at = floorSpot(G, c); fold = 1; floor = r.y + .04; wind = 0; }
    else { // flung: an arc after him, the wind in it
      const k = k01(c.t / G.L.FIGURE.fling), start = from || [c.cx, c.cy > r.y + .6 ? c.cy : r.y + .12, c.cy > r.y + .6 ? ON_WALL + .24 : -.25], up = Math.sin(PI * k), p = V.mix(start, n, ease(k));
      at = [p[0], p[1] + up * 1.5, p[2] + up * .5]; fold = fromFold * (1 - k01(c.t / .2)); wind = .3; lift = up * 9;
    }
    return { at, face: f, wind, lift, floor };
  }

  // The same cloth let fall: a small heap in three soft folds, the collar at one end (draw), the ragged hem run out at the
  // other, lifting in the draught now and then. The long tail makes the heap, a crest along it and both rims on the floor
  // (rows: back rim, back, crest, the fold turned over in front, front rim); the short one is the hem.
  const RISE = [0, .74, 1, .42, 0], DEPTH = [-.40, -.28, -.08, .20, .30];
  const bump = (u, at, w) => Math.exp(-(((u - at) / w) ** 2));
  const heap = (cx, y, t) => {
    const shape = (u, v, tail) => {
      const j = Math.round((v + .5) * 4);
      if (tail) {
        const lift = Math.max(0, Math.sin(t * 1.3)) ** 10 * Math.max(0, u - .45) * .55, run = Math.max(0, 1 - u * 1.9);
        return [cx + .04 + u * .76, y + .035 + run * .24 + (.5 - v) * .20 + Math.sin(u * 8) * .02 + Math.sin(v * 13) * .025 * u + lift, .34 + v * (.16 + .24 * u)];
      }
      const high = .09 + .33 * bump(u, .24, .17) + .27 * bump(u, .60, .14) + .15 * bump(u, .92, .11);
      return [cx - .54 + u * 1.12 + (2 - j) * .09 * Math.sin(PI * u) + (j === 3 ? .06 * Math.sin(u * 7 + 1) : 0), y + .025 + high * RISE[j] + (j === 3 ? .055 * Math.sin(u * 12.5) * Math.sin(PI * u) : 0), DEPTH[j] + .05 * Math.sin(u * 9.5 + j)];
    };
    shape.whole = tail => (tail ? 0 : .92);
    return shape;
  };

  function update(dt, G) {
    if (out && (out.t += dt) > .8) out = null;
    const c = G.half?.cloak; if (c?.st === 'taken') march += dt * clamp(Math.abs(c.vx) * .55, 1, 1.8); else march = 0;
  }

  function events(G, fx) {
    const c = G.half?.cloak;
    for (const e of G.ev) {
      if (e.type === 'cloak') {
        if (e.st === 'taken') { hf = G.p.f; hem = null; fx?.puff(G.p.x - hf * .95 + .5, G.L.MARKS.relief.y + 2.2, -2.15, 8, DUST, { v: 1.3, up: -.5, size: .09, a: .2, g: 4, life: .45 }); } // grit out of the wall
        else if (e.st === 'flung') { from = at && at.slice(); fromFold = fold; }
        else if (e.st === 'slipped') fx?.puff(e.x, G.L.MARKS.relief.y + .1, -.1, 7, DUST, { v: .9, up: .3, size: .24 });
        else if (e.st === 'back') { fx?.puff(e.x, G.p.y + 1.1, .3, 5, DUST, { v: 1.4, size: .09, a: .2, life: .5 }); if (c && fold) at ||= floorSpot(G, c); }
      } else if (e.type === 'boarded') { out = null; fx?.puff(e.x - 1, G.L.MARKS.relief.y + .5, -1.9, 16, DUST, { v: 1.8, size: .22, a: .28 }); }
      else if (e.type === 'landed' && rode) { out = { ...rode, t: 0 }; rode = null; fx?.puff(e.x, G.L.MARKS.relief.y + .2, .4, 10, DUST, { v: 1.8, up: .4, size: .3 }); }
    }
    if (c?.froz > 0 && !froz) fx?.puff(c.x, c.y + 1.3, -1.7, 6, DUST, { v: .7, up: -.6, size: .07, a: .2, g: 5, life: .45 }); // grit from its joints
    froz = c?.froz || 0;
    return 0;
  }

  // The arm out of the wall: a hole with a stone rim, two thick joints and a hand with three fingers and a thumb.
  function arm(add, socket, H, grip) {
    const rod = (a, b, d0, d1) => { const d = V.sub(b, a), l = V.len(d) || .01; add(CYL, [...V.mul(V.add(a, b), .5), 1, ...Q.fromY(V.mul(d, 1 / l)), d0, l, d0, d1 / d0, ...ARM, 0]); };
    const ball = (p, d) => add(SPH, [...p, 1, ...ID, d, d, d, 0, ...ARM, 0]), box = (p, sx, sy, sz, c, q = ID, mat = 1) => add(BOX, [...p, mat, ...q, sx, sy, sz, .06, ...c, 0]);
    const [x, y] = socket; box([x, y, WALL + .02], .66, .66, .06, [.008, .009, .01], ID, 0);
    for (const s of [-1, 1]) { box([x + s * .4, y, WALL + .08], .16, .96, .16, ARM); box([x, y + s * .4, WALL + .09], .66, .16, .16, ARM); }
    const S = [x, y, WALL], E = [mix(S[0], H[0], .5), mix(S[1], H[1], .5) + .6, mix(S[2], H[2], .5)], u = V.norm(V.sub(H, E)), W = V.sub(H, V.mul(u, .24));
    rod(S, E, .44, .34); ball(E, .42); rod(E, W, .34, .25); ball(W, .30);
    box(V.sub(H, V.mul(u, .08)), .46, .30, .40, ARM, Q.fromY(u));
    for (const z of [-.15, 0, .15]) { const a = [H[0] + u[0] * .08, H[1] + u[1] * .08, H[2] + z], b = V.add(a, V.add(V.mul(u, grip ? .13 : .31), [0, 0, z * (grip ? 0 : .8)])), tip = V.add(b, grip ? [-u[1] * .20 - u[0] * .08, u[0] * .20 - u[1] * .08, 0] : V.mul(u, .20)); rod(a, b, .15, .12); ball(b, .14); rod(b, tip, .12, .08); }
    const th = V.add(H, [u[1] * .25, -u[0] * .25, .12]); rod(W, th, .19, .14); rod(th, V.add(H, V.mul(u, grip ? .16 : .11)), .15, .09);
  }

  function lantern(add, P, lights, p, k, t) {
    const x = p[0] + Math.sin(t * 3.1) * .025, y = p[1] - .26, z = p[2], d = (m, at, sx, sy, sz, c, mat = 4, em = 0) => add(m, [...at, mat, ...ID, sx, sy, sz, m === BOX ? .02 : 1, ...c, em]);
    d(CYL, [x, y + .19, z], .035, .14, .035, IRON); d(BOX, [x, y + .11, z], .24, .06, .2, IRON); d(BOX, [x, y - .15, z], .22, .05, .18, IRON); d(SPH, [x, y - .02, z], .19, .24, .16, WARM, 5, 2.4 * k);
    for (const s of [-1, 1]) d(BOX, [x + s * .1, y - .02, z + .07], .025, .24, .025, IRON);
    P.push(x, y - .02, z + .2, .6 * k, .26 * k, .14 * k, .04 * k, 0); lights.push({ x: x + .25, y, z: z + .8, r: 2.8, c: [.85 * k, .5 * k, .2 * k] });
  }

  function boat(ctx, x, floor, z, dir, t) {
    const { add, P, lights } = ctx, rig = new D.Rig(add, [x, floor, z]);
    if (A.has('ferry')) rig.model('ferry', [0, 0, 0], BOAT, YAW(dir > 0 ? -PI / 2 : PI / 2), [1.25, 1.22, 1.14], .06);
    else { // stone hull, two low rails, the curl of the bow, an iron pole with an amber light
      const q = dir > 0 ? rig : new D.Rig(add, [x, floor, z], YAW(PI)), C = [.34, .34, .32];
      q.part(BOX, [-.1, .12, 0], [4.3, .24, 1.1], C, 1, null, .09); for (const s of [-1, 1]) q.part(BOX, [-.1, .34, s * .58], [4.3, .22, .14], C, 1, null, .05);
      q.part(CYL, [2.25, .46, 0], [.66, .34, .66], C, 1, Q.axis(1, 0, 0, PI / 2), 1); q.part(CYL, [1.66, .85, 0], [.09, 1.3, .09], IRON, 4, null, 1); q.part(SPH, [1.66, 1.42, 0], [.24, .26, .24], WARM, 5, null, 0, 2.6);
    }
    rig.part(BOX, [-dir * .1, DECK - .06, 0], [3.9, .12, .94], [.24, .24, .23], 1, null, .03); // the deck, or he stands deep in it
    const lx = x + dir * 1.66, ly = floor + 1.38;
    lights.push({ x: lx, y: ly, z: z + .7, r: 3.6, c: [2.0, 1.2, .48] }); P.push(lx, ly, z + .15, .6, .26, .14, .04, 0);
    for (let i = 0; i < 7; i++) { const k = (t * .9 + i / 7) % 1; P.push(x - dir * (2.2 - i % 3 * .25 + k * .9), floor + .05 + k * .3, z + .75 - (i % 2) * .5, .22 + k * .3, .05 * (1 - k), .048 * (1 - k), .042 * (1 - k), .5 * (1 - k)); }
  }

  function draw(G, ctx) {
    const r = G.L.MARKS.relief; if (!r) return;
    const c = G.half?.cloak, { add, P, lights, near, t, scarf } = ctx, ride = G.phase === 'ferry' ? G.half.ferry : null;
    if (ride) { const dir = Math.sign(ride.to - ride.from), z = mix(-2.9, 0, ease(k01(ride.t / .7))), x = G.p.x + dir * .3; rode = { x, z, dir }; boat(ctx, x, r.y, z, dir, t); }
    else if (out && near(out.x, r.y + 1)) boat(ctx, out.x + out.dir * out.t * 1.4, r.y, mix(out.z, -3.2, ease(k01(out.t / .75))), out.dir, t);
    if (!c) return;
    const worn = c.st === 'taken' && c.t >= TAKE.arrive;
    if (near(c.x, r.y + 1.5) && (ride || worn || c.x > r.x0 + .5 && c.x < r.x1 - .5)) {
      const s = stance(G, c);
      const body = (z, dx, dy, colour, mat) => {
        const stone = D.stoneSink(add, z, colour, mat), sink = s.squash === 1 ? stone : (m, d) => { const o = d.slice(); o[1] = s.y + dy + (d[1] - s.y - dy) * s.squash; stone(m, o); };
        const rig = new D.Rig(sink, [s.x + dx, s.y + dy, 0], s.q, SC), o = D.drawHero(rig, s.o);
        D.drawSkull(new D.Rig(sink, rig.at([o.neck[0] + s.head[0], o.neck[1] + s.head[1], 0]), s.headQ || rig.q, SC), 0, s.jaw);
        if (!worn && (c.st === 'wait' || c.st === 'back' || c.st === 'taken')) for (let i = 0; i < 6; i++) rig.part(BOX, [o.neck[0] - .12 - i * .13, o.neck[1] - .05 - i * .02 + Math.sin(i + c.run * 3) * .03, 0], [.15, .2 - i * .015, .06], D.BONE, 1); // its own, carved
        return { rig, o };
      };
      const { rig, o } = body(s.z, 0, 0, PALE, 1);
      if (s.ride && rode) rode.fig = [s.x, s.y, s.z];
      if (!s.ride) body(WALL - .04, .20, -.13, SHADE, 0);
      if (worn) D.collar(new D.Rig((m, d) => { const q = d.slice(); q[2] = s.z + .17 + d[2] * .7; add(m, q); }, rig.p, rig.q, SC), o.neck);
      if (s.ride && s.ride.t > .5) { // the oar, from its fists down past the rim
        const h = rig.at([o.chest[0] + .34 + .14 * Math.sin(s.ride.t * 4.2), o.chest[1] - .18, .05]), a = [h[0] + s.f * .20, h[1] + .52, s.z + .3], b = [h[0] - s.f * (.80 + .5 * Math.sin(s.ride.t * 4.2 + 1.2)), r.y - .02, .86], d = V.sub(b, a), l = V.len(d), u = V.mul(d, 1 / l);
        add(CYL, [...V.mul(V.add(a, b), .5), 6, ...Q.fromY(u), .10, l, .10, 1, .25, .17, .09, 0]); add(BOX, [...V.add(b, V.mul(u, -.12)), 6, ...Q.fromY(u), .26, .46, .06, .02, .25, .17, .09, 0]);
      }
      if (s.lamp > .02) { const h = rig.at([o.chest[0] + .42, o.chest[1] + .10, .20]); lantern(add, P, lights, [h[0], h[1], s.z + .36], s.lamp, t); }
      lights.push({ x: s.x + c.side * .9, y: c.y + 3.1, z: -.7, r: 3.6, c: [1.5, 1.75, 1.7] });
      if (worn) lights.push({ x: s.x - s.f * .5, y: s.y + 1.3, z: s.z + .9, r: 2.2, c: [1.5, .8, .55] }); // the red of it, in the grey
    }
    if (cloakOn(G) || !scarf) return;
    if (c.st === 'taken' && c.t < TAKE.gone && neck) { const h = handAt(G, c, c.t, hemOf(neck, hf)); arm(add, h.socket, h.p, c.t >= TAKE.reach && c.t < TAKE.arrive); }
    scarf.draw(add, t, fold ? heap(c.cx, r.y, t) : null, fold);
    if (c.st === 'slipped' || c.st === 'duck' && fold > .6) { // its collar, lying at one end; a pale sheen shows the folds
      const k = k01((fold - .6) / .4);
      // the collar as on his neck (actors.js), fallen flat
      const collar = (x, y, z, q, sx, sy, sz, p, dim) => add(TOR, [c.cx + x, r.y + y + (1 - k) * .5, z, 8, ...q, sx * k, sy * k, sz * k, p, ...D.RED.map(v => v * dim), 0]);
      collar(-.45, .12, .10, Q.mul(ROLL(.22), Q.axis(1, 0, 0, .30)), .28, .50, .32, .17, 1);
      collar(-.43, .07, .12, Q.mul(ROLL(-.06), Q.axis(1, 0, 0, .22)), .31, .45, .36, .15, .7);
      lights.push({ x: c.cx + .1, y: r.y + 1.0, z: .9, r: 1.9, c: [.55, .60, .66] });
    }
  }

  return { reset, update, events, draw, cloak, lift };
}
