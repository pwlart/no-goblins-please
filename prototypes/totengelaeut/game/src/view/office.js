// The picture of the turning door and the room behind it (rules: sim/office.js, numbers: levels/secrets.js).
// Read from G, nothing here writes to G; only motion is remembered.
import { Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { aloft, board } from './roofs.js';
import { HINT_SIGNS } from './signs.js';

export const inOffice = p => aloft(p) && p.x > 300;

const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), mod = (v, m) => ((v % m) + m) % m;
const ID = [0, 0, 0, 1], hash = v => mod(Math.sin(v * 127.1) * 43758.5453, 1);
const STONE = [.31, .28, .25], WOOD = [.25, .13, .07], CARD = [.085, .048, .03], DEEP = [.13, .07, .045], BRASS = [1.0, .72, .30], PAPER = [.66, .57, .40], BONE = [.86, .82, .68], GLOW = [1.0, .66, .30];
// The door: pivot, width and height. It stands a little in front of the tower's face, so that what turns into the wall is not lost.
export const DOOR = { x: 328.43, y: 3.02, z: 2.93, w: 1.42, h: 2.46 };
// The board beside it waits for its words (task 4 hangs the lettered one in its place, view/signs.js).
export const BOARDS_OFFICE = { sign_door: { x: 325.9, y: 4.6, z: -.9, w: 2.35, h: .62, floor: 3 }, sign_file: { x: 565.95, y: 50.7, z: -1.66, w: 2.5, h: .44 } };
// The painted wall: drawers, the portrait of nobody, a shelf with the lamp.
const WALL = { x: 566, y: 49.66, z: -1.8, h: 4.9, ratio: 1672 / 941 };
const AIR = { moon: [.20, .17, .15], moonD: [.15, .62, .77], dawn: 0, night: 0, rain: 0, flash: 0, wet: 0, lightning: { x: 0, y: 0, k: 0 }, ring: [0, 0, 0, 0], toll: 0 };

// How far the door stands open, in radians: nought at rest. After the first knock it swings and creaks to rest within the
// seconds the second knock counts, and stays ajar as long as it does; in the turn it goes half round.
export function doorAngle(half, F) {
  const T = half?.turn, R = half?.stone;
  if (T) return -PI * ease(clamp(T.t / F.t));
  if (!R) return 0;
  const left = F.again - R.t, ajar = .24 * clamp(R.t * 2.5) * clamp(left / .5);
  return -(.95 * Math.exp(-R.t * .8) * Math.sin(R.t * 4.6) + ajar * (1 - Math.exp(-R.t * 1.2)));
}

export function createOffice(A) {
  let hung = null, spin = 0;

  function reset() { spin = 0; }
  function update(dt, G) { if (G.half?.turn) spin += dt; else spin = 0; }

  function events(G, fx) {
    let jolt = 0;
    for (const e of G.ev) if (e.type === 'turn') {
      const two = e.n === 2;
      fx.puff(e.x - .05, e.y + .1, .6, two ? 12 : 7, [.55, .42, .26], { v: two ? 1.6 : 1, up: .5, size: .16, life: .8, g: 2 });
      fx.puff(e.x + .1, e.y + 2.45, 3.1, two ? 16 : 10, [.50, .42, .32], { v: .7, up: 0, size: .13, life: 1.1, g: 3 }); // dust off the lintel
      fx.sparks(e.x, e.y + .15, two ? 12 : 6, 3, [1.6, 1.1, .4]); jolt = Math.max(jolt, two ? .09 : .05);
    }
    return jolt;
  }

  function door(G, ctx) {
    const F = G.L.OFFICE, D = DOOR; if (!ctx.near(D.x, D.y + 1)) return;
    // The door and its frame are a near wall: into the depth pass with them, or the tower behind is shaded for nothing.
    const wall = ctx.wall || ctx.add, c = { ...ctx, add: (m, d) => (m === BOX ? wall : ctx.add)(m, d), box: (x0, x1, y0, y1, z0, z1, col, mat = 1, bev = .06, turn = ID, em = 0) => wall(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...turn, x1 - x0, y1 - y0, z1 - z0, bev, ...col, em]) };
    const a = doorAngle(G.half, F), q = Q.axis(0, 1, 0, a), cy = D.y + D.h / 2, open = clamp(Math.abs(Math.sin(a)) * 3.2);
    const x0 = D.x - D.w / 2 - .12, x1 = D.x + D.w / 2 + .12;
    // the frame: a thin jamb at the corner of the tower, a broad one, a lintel with a brass strip, and the step
    c.box(327.5, x0 + .02, 3, D.y + D.h + .06, 2.4, 3.0, STONE, 1, .03); c.box(x1 - .02, x1 + .26, 3, D.y + D.h + .06, 2.4, 3.0, STONE, 1, .05);
    c.box(327.5, x1 + .3, D.y + D.h + .04, D.y + D.h + .5, 2.4, 3.1, STONE, 1, .06); c.box(x0, x1, D.y + D.h + .09, D.y + D.h + .15, 3.08, 3.13, BRASS, 4, .01, ID, .35);
    c.box(327.45, x1 + .34, 2.72, 3.0, 2.35, 3.42, STONE, 1, .05);
    // the rail of polished brass it runs on, with a glint that wanders along it
    for (const z of [2.62, 3.3]) c.seg(c.add, [327.5, 3.035, z], [x1 + .26, 3.035, z], .075, .075, BRASS, 4, .38);
    c.add(TOR, [D.x, 3.03, D.z, 4, ...ID, D.w * 1.04, .6, D.w * 1.04, .05, ...BRASS, .42]);
    const glint = mod(c.t * .45, 2.6); if (glint < 1) c.P.push(327.5 + glint * (x1 - 327.3), 3.07, 3.36, .2, 1.1 * Math.sin(glint * PI), .75 * Math.sin(glint * PI), .3 * Math.sin(glint * PI), 0);
    // behind it: black while shut, the light of the office through every gap
    const flick = .82 + .18 * Math.sin(c.t * 23) * Math.sin(c.t * 7.3);
    c.box(x0, x1, D.y, D.y + D.h + .06, 2.4, 2.44, open > .02 ? GLOW : [.02, .012, .008], 5, .001, ID, open > .02 ? (.18 + .55 * open) * flick : .5);
    if (open > .02) {
      c.lights.push({ x: D.x, y: 4.1, z: 3.6, r: 3.8, c: [.45 * open * flick, .28 * open * flick, .12 * open * flick] });
      const gap = D.w / 2 * (1 - Math.abs(Math.cos(a)));
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) c.P.push(D.x + s * (D.w / 2 - gap / 2), D.y + .25 + i * .5, 3.1, .3 + gap * .4, .24 * open * flick, .14 * open * flick, .045 * open * flick, 0);
      c.P.push(D.x - D.w / 2 + .1, 3.12, 3.5, 1.1, .2 * open, .11 * open, .035 * open, 0); // across the step
    }
    // the door itself, no handle, turning about its middle; on both faces, so that half round is shut again
    const part = (mesh, lx, ly, lz, sx, sy, sz, col, mat, em = 0, bev = .02, turn = null) => { const o = Q.rot(q, [lx, 0, lz]); c.add(mesh, [D.x + o[0], cy + ly, D.z + o[2], mat, ...(turn ? Q.mul(q, turn) : q), sx, sy, sz, bev, ...col, em]); };
    part(BOX, 0, 0, 0, D.w, D.h - .04, .13, WOOD, 6, 0, .03);
    const swing = G.half?.stone ? .75 * Math.exp(-G.half.stone.t * .65) * Math.sin(G.half.stone.t * 5.4) : G.half?.turn ? .4 * Math.sin(spin * 9) : 0;
    for (const f of [-1, 1]) {
      const z = f * .075;
      for (const s of [-1, 1]) part(BOX, s * (D.w / 2 - .07), 0, z, .11, D.h - .1, .04, DEEP, 6);
      for (const y of [D.h / 2 - .1, -.36, -D.h / 2 + .1]) part(BOX, 0, y, z, D.w - .24, .09, .04, DEEP, 6);
      part(BOX, 0, -D.h / 2 + .36, z + f * .01, D.w - .34, .26, .03, BRASS, 4, .12); // the plate one pushes with a foot
      // the sign of who works here: a man without his head, and the head beside his neck, which swings when the door is struck
      part(BOX, 0, .36, z + f * .01, .86, 1.0, .03, BRASS, 4, .1, .05);
      const ink = [.10, .055, .02], zz = z + f * .035, px = -.1 * f;
      part(BOX, px, .34, zz, .22, .34, .02, ink, 0); part(BOX, px, .54, zz, .09, .08, .02, ink, 0);
      for (const s of [-1, 1]) { part(BOX, px + s * .065, .05, zz, .075, .3, .02, ink, 0); part(BOX, px + s * .17, .35, zz, .07, .32, .02, ink, 0, 0, .01, Q.axis(0, 0, 1, s * .28)); }
      const hx = px + .26 * f + Math.sin(swing) * .24, hy = .74 - (1 - Math.cos(swing)) * .24;
      part(SPH, hx, hy, zz, .22, .2, .06, ink, 0); part(BOX, hx, hy - .1, zz, .13, .08, .02, ink, 0);
      for (const s of [-1, 1]) part(SPH, hx + s * .045, hy + .005, zz + f * .035, .055, .055, .02, [1.0, .5, .12], 5, 1.4);
    }
    // sparks off the rail while it goes round
    if (G.half?.turn) for (let i = 0; i < 8; i++) { const u = mod(spin * 3 + i * .37, 1), s = i % 2 ? 1 : -1, o = Q.rot(q, [s * D.w / 2, 0, 0]); c.P.push(D.x + o[0] + (hash(i) - .5) * u, 3.06 + u * .35, D.z + o[2] + .2, .07 * (1 - u), 1.3 * (1 - u), .8 * (1 - u), .3 * (1 - u), 0); }
    // a brass lamp over the lintel
    c.seg(c.add, [D.x, 6.05, 2.45], [D.x, 6.12, 3.0], .06, .05, BRASS, 4, .1); c.add(CYL, [D.x, 6.11, 3.02, 4, ...ID, .3, .1, .3, .45, ...BRASS, .2]); c.add(SPH, [D.x, 6.03, 3.02, 5, ...ID, .14, .14, .14, 0, ...GLOW, 2.2]);
    c.lights.push({ x: D.x - .2, y: 5.7, z: 3.9, r: 4.2, c: [.45, .32, .17] });
  }

  // A column of the wall's drawers, for what the painting does not reach (and for the whole wall while it is missing).
  function drawers(c, x0, x1, from = 0) { // from: the lowest row, over the door
    const n = Math.max(1, Math.round((x1 - x0) / .8)), w = (x1 - x0) / n;
    c.box(x0, x1, 50, 54, -2.0, -1.86, DEEP, 6, .02);
    for (let i = 0; i < n; i++) for (let j = from; j < 7; j++) {
      const x = x0 + w * (i + .5), y = 51 + j * .41, out = hash(i * 13 + j * 5 + x0) > .9 ? .14 : 0;
      c.box(x - w * .42, x + w * .42, y, y + .35, -1.92, -1.8 + out, CARD, 6, .02);
      c.box(x - w * .16, x + w * .16, y + .17, y + .27, -1.8 + out, -1.785 + out, [.42, .35, .23], 0, .005); c.add(SPH, [x, y + .08, -1.79 + out, 4, ...ID, .13, .06, .08, 0, ...BRASS, .05]);
      if (out) c.box(x - w * .3, x + w * .3, y + .33, y + .45, -1.82, -1.72, PAPER, 8, .02);
    }
    if (!from) c.box(x0, x1, 50, 50.85, -1.92, -1.8, CARD, 6, .03);
  }

  // The door from within, in the wall he came through: the way out is against it.
  function inner(c) {
    const x0 = 560.12, x1 = 561.5, mx = (x0 + x1) / 2;
    c.box(x0, x1, 50, 52.75, -1.82, -1.7, [.012, .008, .006], 0, .01); c.box(x0 + .1, x1 - .1, 50.04, 52.5, -1.74, -1.62, WOOD, 6, .03);
    for (const [a, b] of [[x0 - .02, x0 + .1], [x1 - .1, x1 + .02]]) c.box(a, b, 50, 52.66, -1.74, -1.52, STONE, 1, .03);
    c.box(x0 - .06, x1 + .06, 52.52, 52.82, -1.74, -1.5, STONE, 1, .04);
    c.box(x0 + .2, x1 - .2, 50.18, 50.44, -1.64, -1.58, BRASS, 4, .02, ID, .12); c.box(mx - .34, mx + .34, 51.1, 51.95, -1.64, -1.59, BRASS, 4, .05, ID, .1);
    c.add(SPH, [mx, 51.72, -1.57, 0, ...ID, .2, .19, .04, 0, .1, .055, .02, 0]); c.box(mx - .12, mx + .12, 51.22, 51.56, -1.6, -1.56, [.1, .055, .02], 0, .02);
    for (const z of [-1.5, -1.2]) c.seg(c.add, [x0 - .05, 50.035, z], [x1 + .1, 50.035, z], .06, .06, BRASS, 4, .38);
    c.P.push(x0 + .12, 51.2, -1.55, .5, .16, .09, .03, 0); // the night's lamps through its gap
  }

  function room(G, c) {
    const lamp = { x: WALL.x + .9, y: 52.0 }, w = WALL.h * WALL.ratio, image = A.plane?.officewall, file = A.plane?.file;
    // nothing but dark around the room: the night's sky has no business in here
    (c.wall || c.add)(BOX, [566, 52, -2.4, 5, ...ID, 60, 34, .1, .001, .016, .011, .009, 1]);
    for (const o of G.solids) {
      if (!o.hid || o.off || o.x0 < 540 || o.y0 < 40) continue;
      const floor = o.y1 <= 50.01, lid = o.y0 >= 53.99;
      if (floor) { // boards to walk on, the masonry of the tower under them
        c.box(o.x0, o.x1, o.y0, o.y1 - .16, -1.75, .8, [.085, .072, .064], 12, .03);
        for (let x = o.x0, i = 0; x < o.x1 - .1; x += 1.3, i++) c.box(x + .015, Math.min(o.x1, x + 1.3) - .015, o.y1 - .16, o.y1, -1.78, .86, i % 2 ? [.26, .15, .08] : [.21, .12, .065], 6, .02);
      } else if (lid) {
        c.box(o.x0, o.x1, o.y0 + .2, o.y1 + .6, -1.75, .7, [.075, .066, .062], 12, .04); c.box(o.x0, o.x1, o.y0, o.y0 + .2, -1.75, .9, DEEP, 6, .03);
        // the tower goes on over the room: a narrow window (4:3) sees up there
        const wall = c.wall || c.add, over = (y0, y1, z1, col, mat) => wall(BOX, [(o.x0 + o.x1) / 2, (y0 + y1) / 2, (z1 - 1.9) / 2, mat, ...ID, o.x1 - o.x0, y1 - y0, z1 + 1.9, .04, ...col, 0]);
        over(o.y1 + .6, o.y1 + 2.0, .6, [.066, .058, .055], 12); over(o.y1 + 2.0, o.y1 + 2.2, .75, DEEP, 6); over(o.y1 + 2.2, o.y1 + 6, .55, [.05, .044, .043], 12);
        for (let x = o.x0 + 2; x < o.x1 - 1; x += 3.4) c.box(x - .17, x + .17, o.y0 - .22, o.y0 + .06, -1.8, .2, WOOD, 6, .04);
      } else { // a side wall: panelled
        const inner = o.x0 < 566 ? o.x1 : o.x0, out = o.x0 < 566 ? -1 : 1;
        c.box(o.x0, o.x1, o.y0, o.y1, -1.75, .7, [.08, .066, .06], 12, .04);
        c.box(inner - .02, inner + out * .14, o.y0, o.y1, -1.75, .8, WOOD, 6, .03);
        for (let y = o.y0 + .15; y < o.y1 - .9; y += 1.3) c.box(inner + out * .2, inner + out * 1.5, y, y + 1.1, .68, .76, DEEP, 6, .06);
      }
    }
    inner(c); drawers(c, 560, 561.5, 5); board(c, A, 'sign_file', BOARDS_OFFICE.sign_file); // under the file
    if (image) { drawers(c, 561.5, WALL.x - w / 2 + .03); drawers(c, WALL.x + w / 2 - .03, 572); }
    else { // without the painting: drawers all along, a gilt frame round nothing, the shelf and its lamp
      drawers(c, 561.5, 564.9); drawers(c, 567.3, 572); c.box(564.9, 567.3, 50, 54, -2.0, -1.88, DEEP, 6, .02);
      c.box(565.35, 566.85, 51.75, 53.7, -1.9, -1.84, [.03, .03, .025], 0, .01);
      for (const [a, b, y0, y1] of [[565.2, 567.0, 53.62, 53.82], [565.2, 567.0, 51.64, 51.84], [565.2, 565.4, 51.64, 53.82], [566.8, 567.0, 51.64, 53.82]]) c.box(a, b, y0, y1, -1.88, -1.76, [.70, .50, .18], 4, .05);
      c.box(565.0, 567.3, 51.2, 51.34, -1.9, -1.45, WOOD, 6, .03);
      c.add(CYL, [lamp.x, 51.55, -1.62, 4, ...ID, .07, .44, .07, 1, ...BRASS, .1]);
      c.add(BOX, [lamp.x - .12, lamp.y - .2, -1.6, 5, ...ID, .5, .17, .24, .08, .28, .95, .42, 1.1]);
    }
    if (!file) { // the file, while its picture is missing: a fat bundle, tied, a bone sticking out
      c.box(565.7, 566.36, 51.34, 52.06, -1.72, -1.6, [.45, .32, .18], 8, .03); c.box(565.74, 566.34, 51.4, 52.14, -1.78, -1.72, PAPER, 8, .02);
      c.box(565.68, 566.38, 51.62, 51.69, -1.6, -1.575, [.04, .03, .03], 8, .008); c.seg(c.add, [566.25, 51.9, -1.7], [566.52, 52.02, -1.66], .06, .06, BONE, 3); c.add(SPH, [566.53, 52.03, -1.66, 3, ...ID, .12, .1, .08, 0, ...BONE, 0]);
    }
    c.add(SPH, [lamp.x - .12, lamp.y - .16, -1.45, 5, ...ID, .1, .1, .1, 0, .45, 1.0, .55, 1.4]);
    c.P.push(lamp.x - .12, lamp.y - .2, -1.3, 2.3, .03, .14, .06, 0);
    c.lights.push({ x: lamp.x - .2, y: lamp.y - .35, z: -.7, r: 4.4, c: [.24, .76, .37] });
    c.lights.push({ x: 563, y: 53.5, z: 2.2, r: 8, c: [.80, .62, .40] });
    c.lights.push({ x: 569.6, y: 53.5, z: 2.2, r: 8, c: [.62, .50, .36] });
    for (let i = 0; i < 26; i++) { const u = hash(i), v = hash(i + 40), x = 561 + mod(u * 10 + c.t * (.05 + v * .06), 10), y = 50.3 + mod(v * 3.4 + Math.sin(c.t * .3 + i) * .4, 3.4), k = .05 + .05 * Math.sin(c.t + i * 2); c.P.push(x, y, -.6 + u, .035, k, k * .85, k * .6, 0); } // dust in the light
  }

  // The painted wall and the file are planes of the renderer's: hung once, shown while he is in here.
  function hang(c) {
    const R = c.R; if (!R?.addPlane) return null;
    if (hung?.R !== R) hung = { R };
    const add = (k, image, o) => { if (hung[k] === undefined && image) hung[k] = R.addPlane({ image, haze: -1, rim: 0, glow: 0, par: 0, on: false, ...o }); };
    add('wall', A.plane?.officewall, { x: WALL.x, y: WALL.y, z: WALL.z, w: WALL.h * WALL.ratio, h: WALL.h, gain: 1.15 });
    add('file', A.plane?.file, { x: 565.9, y: 51.35, z: -1.66, w: .72 * 512 / 642, h: .72, gain: 1.05 });
    return hung;
  }
  function planes(c, on) {
    if (!on && !hung) return;
    const h = hang(c); if (!h) return;
    for (const k of ['wall', 'file']) if (h[k] !== undefined) c.R.setPlane(h[k], { on });
  }

  function draw(G, c) {
    const inside = inOffice(G.p);
    planes(c, inside);
    if (!G.L.OFFICE) return;
    if (inside) return room(G, c);
    door(G, c); if (HINT_SIGNS) board(c, A, 'sign_door', BOARDS_OFFICE.sign_door);
  }

  const air = (G, cam) => (inOffice(G.p) ? { ...AIR, fogY: cam.y - 40 } : null);

  // The room holds the picture still; where it is too narrow for all of it, the picture goes along between the walls.
  function camera(G, asp) {
    const p = G.p; if (!inOffice(p)) return null;
    const z = clamp(13.6 / asp, 7.2, 10), half = z * asp / 2, x = half * 2 >= 13.2 ? 566 : clamp(p.x, 559.4 + half, 572.6 - half);
    return { x, y: 50 + z * .31, z };
  }

  return { reset, update, events, draw, air, camera };
}
