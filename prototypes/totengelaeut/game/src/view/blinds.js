// The picture of the windows that close along the lift (rules: sim/blinds.js, numbers: levels/secrets.js).
// Read from G, nothing here writes to G; only motion is remembered.
// The tower's windows beside the lift (world.js, lancet) get blinds that drop as the lift comes up, by its height and not by
// the clock. Behind the highest one beside the shaft somebody peeps out after a head, forgets himself and falls out; what is
// left is his frame on one hinge and a board (signs.js draws it, here only its chains).
import { V, Q } from '../math.js';
import { BOX, SPH, CYL } from '../render/meshes.js';
import * as D from './actors.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, k01 = k => clamp(k, 0, 1), ease = k => k * k * (3 - 2 * k);
const ID = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a);
// As world.js builds them: columns of three lancets, their feet, width and height of the straight part.
export const WINDOWS = { x: [330.1, 334.1, 338.1], y: [8.2, 12.8, 17.4], w: .95, h: 2.45 };
// The lift's height at which each row closes; a column further in follows a little later.
export const CLOSE_AT = [9.3, 11.3, 13.0];
const LATER = .35, TOP = .5, SLATS = 10, DOWN = .2, Z = 2.535;
export const LAST = { x: 330.1, y: 18.6 }; // the window he peeps from
export const BOARD = { x: 330.1, y: 16.62, z: 2.66, w: 1.98, h: .62 };
const SLAT = [.20, .115, .055], EDGE = [.10, .058, .03], CORD = [.035, .025, .02], BRASS = [.55, .38, .12], DARK = [.012, .009, .008], BONE = [.75, .68, .52];
const PEEK = { pop: .14, hold: 1.0, fall: 1.2 };
const LAMP = [.52, .25, .065], FLAME = [1, .92, .70], WAX = [.70, .66, .56];
const HEAD = 1.9, SHADE = [.040, .030, .046], CAP = [.35, .6, 2.4], TRIM = [2.1, 2.4, 2.8]; // the neighbour: how large his skull is, his shoulders, the two tints of a borrowed cap

export function createBlinds(A) {
  let shut = null, since = null, peep = -1, fell = false;
  const reset = () => { shut = since = null; peep = -1; fell = false; };
  const lift = G => G.lifts?.find(o => o.ride);
  const found = G => G.keep.eggs.includes('blinds');
  const wanted = (G, i, j) => { const l = lift(G); return !!l && l.y1 >= CLOSE_AT[j] + i * LATER - 1e-6; };

  function update(dt, G) {
    if (!G.L.BLINDS) return;
    if (!shut) { shut = WINDOWS.x.map((x, i) => WINDOWS.y.map((y, j) => (wanted(G, i, j) ? 1 : 0))); since = shut.map(c => c.map(() => 9)); } // a game just loaded stands as it is
    WINDOWS.x.forEach((x, i) => WINDOWS.y.forEach((y, j) => {
      const to = wanted(G, i, j) ? 1 : 0, was = shut[i][j];
      shut[i][j] = was < to ? Math.min(1, was + dt / DOWN) : Math.max(to, was - dt / .5);
      since[i][j] = shut[i][j] === 1 ? (was < 1 ? 0 : since[i][j] + dt) : 9;
    }));
    if (peep < 0) return;
    peep += dt;
    fell ||= peep >= PEEK.hold && found(G);
    if (peep > PEEK.hold + (fell ? PEEK.fall : .22)) { peep = -1; fell = false; }
  }

  function events(G, fx) {
    for (const e of G.ev) if (e.type === 'peep') { peep = 0; fell = false; fx?.puff(LAST.x, LAST.y - .55, 2.6, 6, [.085, .080, .070], { v: 1, up: -.4, size: .10, a: .2, g: 4, life: .5 }); }
    return 0;
  }

  // One blind, k of the way down: louvres from the head of the window, a rail at their edge and a cord with a brass knob.
  function blind(box, late, x, y, k, s, t) {
    const w = WINDOWS.w, h = WINDOWS.h, top = y + h + TOP, deep = k * (h + TOP), sh = (h + TOP) / SLATS, bounce = s < .5 ? Math.sin(s * 30) * Math.exp(-s * 9) * .09 : 0;
    const widthAt = q => q > y + h ? 2 * Math.sqrt(Math.max(.02, .25 - (q - y - h) ** 2)) : w + .04;
    for (let n = 0; n < SLATS && n * sh < deep - .02; n++) {
      const a = top - n * sh, b = Math.max(top - deep, a - sh * .80) + (n * sh + sh >= deep ? bounce : 0), wide = widthAt((a + b) / 2);
      box(x - wide / 2, x + wide / 2, b, a, Z - .025, Z + .025, n % 2 ? SLAT : [SLAT[0] * .8, SLAT[1] * .8, SLAT[2] * .8], 6, .015);
    }
    const low = top - deep + bounce, wide = widthAt(low) + .1;
    box(x - wide / 2, x + wide / 2, low - .07, low + .05, Z - .05, Z + .07, EDGE, 6, .025);
    for (const side of [-1, 1]) box(x + side * .24 - .018, x + side * .24 + .018, low, y + h + TOP * .7, Z + .02, Z + .04, CORD, 0, .005);
    const sway = Math.sin(t * 2.6 + x * 3 + y) * .03 + (s < 1.4 ? Math.sin(s * 9) * .16 * Math.exp(-s * 2.5) : 0);
    box(x + .06 + sway * .5 - .008, x + .06 + sway * .5 + .008, low - .30, low - .06, Z + .07, Z + .085, CORD, 0, .002);
    late(SPH, [x + .06 + sway, low - .33, Z + .08, 4, ...ID, .08, .11, .08, 0, ...BRASS, .5]);
  }

  // What is left of the last one: the shutter's frame on one hinge, two louvres in it, and the board on its two chains.
  function hanging(box, late, t) {
    const x = LAST.x, hx = x - .56, hy = LAST.y + .72, a = -.46 + Math.sin(t * 1.4) * .035, c = Math.cos(a), s = Math.sin(a), q = ROLL(a);
    const bar = (u, v, sx, sy, col = SLAT, turn = 0) => late(BOX, [hx + u * c - v * s, hy + u * s + v * c, Z + .09, 6, ...(turn ? ROLL(a + turn) : q), sx, sy, .08, .02, ...col, 0]);
    bar(.58, 0, 1.22, .13); bar(.58, -1.06, 1.22, .13); bar(.03, -.53, .13, 1.18); bar(1.13, -.53, .13, 1.18);
    bar(.55, -.40, .96, .11, EDGE, -.16); bar(.60, -.80, .80, .11, EDGE, .30);
    late(SPH, [hx, hy, Z + .15, 4, ...ID, .11, .11, .07, 0, ...BRASS, .4]);
    const B = BOARD;
    for (const side of [-1, 1]) box(B.x + side * .7 - .02, B.x + side * .7 + .02, B.y + B.h - .02, WINDOWS.y[2] - .02, B.z - .07, B.z - .04, CORD, 4, .005);
  }

  // His window while he is at it: a casement around the lancet, lit from a lamp inside, its head standing far out over him.
  // (x, y) its middle, k how far it is open (1 wide).
  function casement(late, x, y, k) {
    const at = (u, v, z, sx, sy, sz, c, mat = 6, em = 0, mesh = BOX) => late(mesh, [x + u * k, y + v * k, z, mat, ...ID, sx * k, sy * k, sz, mesh === BOX ? .03 : 0, ...c, em]);
    at(0, 0, 2.55, 2.20, 1.66, .04, DARK, 0);
    at(0, -.10, 2.575, 1.96, 1.30, .02, LAMP, 5, .62);
    at(.76, -.42, 2.66, .10, .34, .10, WAX, 1); at(.76, -.17, 2.66, .10, .18, .06, FLAME, 5, 2.2, SPH); // the lamp: a candle beside him
    for (const side of [-1, 1]) at(side * 1.15, 0, 2.76, .22, 1.66, .30, SLAT);
    at(0, .90, 2.86, 2.66, .24, .50, SLAT); at(0, -.82, 2.90, 2.66, .20, .52, EDGE);
  }
  // Him: a neighbour of the hero's own kind. The same skull with its two lights and its jaw, a nightcap on it, dark shoulders
  // behind, and his hands over the sill. (x, y) the middle of his window; k his size as he pops up; look the way to what
  // flies, the skull turns after it and leans out; jaw 0..1 how far it has dropped.
  function him(late, x, y, k, look, jaw = 0) {
    const n = Math.hypot(look[0], look[1]), lean = clamp((9 - n) / 6, 0, 1);
    const turn = clamp(look[0] * .11, -.85, .85), nod = clamp(look[1] * .075, -.34, .30) - lean * .10;
    const at = [x + clamp(look[0] * .05, -.24, .20) * k, y + (-.06 + clamp(look[1] * .03, -.05, .08)) * k, 2.90 + lean * .22];
    for (const side of [-1, 1]) late(SPH, [x + side * .52 * k, y - .60 * k, 2.64, 0, ...ID, .86 * k, .66 * k, .14, 0, ...SHADE, 0]); // his shoulders, hunched in the dark of the room
    late(BOX, [x, y - .66 * k, 2.63, 0, ...ID, 1.44 * k, .56 * k, .10, .14, ...SHADE, 0]);
    const head = new D.Rig(late, at, Q.mul(Q.axis(0, 1, 0, turn - Math.PI / 2), ROLL(nod)), HEAD * k, .16);
    D.drawSkull(head, 9, jaw);
    const cap = !A.has('nightcap') && A.ids['tenant-cap'];
    if (cap !== false && cap !== undefined) { // the lodger's spare one: its brim (the model's (.015, .77, -.065)) on the crown
      const s = 1.2, p = [.065 * s, .19 - .77 * s, .015 * s], q = Q.axis(0, 1, 0, Math.PI / 2);
      head.part(cap, p, [s, s, s], CAP, 10, q, 0, .06);
      if (A.ids['tenant-trim'] !== undefined) head.part(A.ids['tenant-trim'], p, [s, s, s], TRIM, 10, q, 0, .1);
    } else D.nightcap(head.sub([0, -.025, 0], Q.axis(0, 1, 0, -Math.PI / 2), 1.12), 0); // the one Nib sells, or a cloth one cut like it; turned, its width across his face
    const arms = new D.Rig(late, [x, y, 0], ID, 1, .10);
    for (const side of [-1, 1]) { // bone arms from the shoulders and the hero's own hands, hooked over the sill
      const out = side < 0 ? .80 : .76, wrist = [side * out * k, -.50 * k, 3.14], h = [x + wrist[0], y + wrist[1], wrist[2]], u = V.norm([-side * .10, -1, .30]);
      arms.bone([side * .80 * k, -.36 * k, 2.74], wrist, .15 * k);
      if (A.has('fist')) late(A.ids.fist, [...h, 10, ...Q.mul(Q.fromY(u), Q.axis(0, 1, 0, side > 0 ? Math.PI / 2 : Math.PI)), .50 * k, .58 * k, .50 * k, 0, 1.75, 1.6, 1.4, .05]);
      else late(SPH, [x + wrist[0], y + wrist[1] - .18 * k, 3.18, 3, ...ID, .30 * k, .40 * k, .20, 0, ...BONE, .10]);
    }
  }

  function draw(G, ctx) {
    if (!G.L.BLINDS || !shut) return;
    const { late, P, lights, near, t } = ctx, done = found(G);
    const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .02) => late(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...ID, x1 - x0, y1 - y0, z1 - z0, bev, ...c, 0]);
    WINDOWS.x.forEach((x, i) => WINDOWS.y.forEach((y, j) => {
      const last = i === 0 && j === 2, k = shut[i][j], s = since[i][j];
      if (!near(x, y + 1.5)) return;
      if (last && done && (peep < 0 || fell)) return hanging(box, late, t);
      if (k > 0) blind(box, late, x, y, ease(k), s, t);
      if (s < .35) for (let n = 0; n < 5; n++) P.push(x + (n - 2) * .24 * (1 + s * 2), y - .05 - s * .7, 2.7, .16 + s * .6, .10 * (1 - s / .35), .085 * (1 - s / .35), .065 * (1 - s / .35), .5 * (1 - s / .35));
    }));
    if (peep < 0 || !near(LAST.x, LAST.y)) return;
    const pop = k01(peep / PEEK.pop), T = peep - PEEK.hold, up = mix(.45, 1, 1 - (1 - pop) ** 2) + Math.sin(pop * Math.PI) * .12;
    const look = [G.s.x - LAST.x, G.s.y - LAST.y];
    if (T > 0 && fell) return him(late, LAST.x - T * 1.6, LAST.y + 1.6 * T - 11 * T * T, 1, look, k01(T / .12)); // over the sill and gone, mouth open
    const k = T <= 0 ? up : mix(1, .45, k01(T / .2)); // he thinks better of it
    casement(late, LAST.x, LAST.y, k); him(late, LAST.x, LAST.y, k, look);
    lights.push({ x: LAST.x + .6 * k, y: LAST.y + .3, z: 3.9, r: 2.6 * k, c: [1.1, .62, .24] });
  }

  return { reset, update, events, draw };
}
