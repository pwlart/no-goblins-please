// The two flats and the laundry cellar under the roofs of the quarter (sim/levels/flats.js, sim/flats.js). buildFlats fills
// the static list with the rooms; the house fronts before them (quarter.js takes them off the houses) are drawn picture by
// picture, so that they go while he is inside. createFlats draws them, the residents, the shelf, door, stairs, steam, water
// and the lamps of the rooms, and reads the game without writing to it.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/meshes.js';
import { Rig, drawSkull, drawCoffin } from './actors.js';
import { LIT, WARM } from './world.js';
import { SHELF } from '../sim/flats.js';

const PI = Math.PI, I = [0, 0, 0, 1], YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a), RAD = PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BRICK = [.30, .16, .11], COLD = [.16, .19, .26], TIMBER = [.11, .08, .06], WOOD = [.24, .165, .11], PALEWOOD = [.40, .29, .17], IRON = [.13, .14, .17], BLACK = [.012, .016, .024];
const OCHRE = [.40, .27, .16], PAPER = [.54, .40, .24], SAGE = [.24, .31, .28], PALE = [.56, .57, .52], VELVET = [.30, .045, .04], LINEN = [.62, .60, .55], SKIN = [1.6, 1.5, 1.45];
const COPPER = [.55, .24, .10], WOOL = [[.55, .53, .48], [.42, .14, .10], [.22, .30, .44], [.50, .38, .16]], BLUE = [.34, .55, 1.1];
const FLOOR = 5, CEIL = 10, ROOF = 12.45, BED = -3; // floor and ceiling of the flats, underside of the roof's edge, the cellar floor
const TUB = [[208, 211.2], [216, 219.2]], WATER = -3.5, DEEP = -5.4, LOW = 1; // as sim/levels/flats.js WATERS and the low ceiling

// A piece of washing pegged at (x, y), w wide and h long, into the list `at` writes to: a sheet with its folds, a shirt
// with its sleeves, or long drawers.
export function garment(at, kind, x, y, z, w, h, c, em = 0) {
  const piece = (dx, dy, pw, ph, shade = 1, dz = 0, roll = 0) => at(x + dx, y - dy - ph / 2, z + dz, pw, ph, .045, V.mul(c, shade), 8, ROLL(roll), .03, em);
  if (kind === 'shirt') {
    piece(0, 0, w * .52, h); for (const s of [-1, 1]) piece(s * w * .37, h * .02, w * .2, h * .6, .9, -.01, s * .55);
    at(x, y - .07, z + .035, w * .17, .13, .02, V.mul(c, .25), 8, I, .03);
  } else if (kind === 'drawers') {
    piece(0, 0, w * .6, h * .42); for (const s of [-1, 1]) piece(s * w * .17, h * .38, w * .24, h * .62, .92, 0, s * .07);
  } else {
    piece(0, 0, w, h * .9); piece(-w * .235, h * .76, w * .52, h * .26, 1, .003, .11); piece(w * .235, h * .76, w * .52, h * .26, .96, -.003, -.08); for (const q of [-.2, .24]) piece(q * w, .07, w * .035, h * .78, .84, .012, q * .12);
    piece(0, -.01, w + .06, .09, 1.1, .02);
  }
  for (const s of [-1, 1]) at(x + s * w * (kind === 'sheet' ? .4 : .2), y - .01, z + .06, .07, .19, .05, PALEWOOD, 6, I, .01);
}
const KINDS = ['sheet', 'shirt', 'sheet', 'drawers'];

// ---- where he is. A house is open while he is under its roof, the cellar while he is down in it or on the way between.
export function insideFlats(L, p) {
  const N = L.NETS; if (!N?.length || !p) return null;
  const out = {}; let any = false;
  for (const n of N) if (p.x > n.room.x0 - 1.2 && p.x < n.behind.x1 + .9 && p.y > -.5 && p.y < 12.5) out[n.id] = any = true;
  if (p.x > 200.6 && p.x < 235.6 && p.y < FLOOR - .1 && p.y > -7) out.cellar = any = true;
  return any ? out : null;
}
// The collector's room with the head on his shelf: all five places and the man who calls them, wherever he stands.
export function flatsShot(G, asp, zoom) {
  if (G.flat?.st !== 'shelf' || G.p.dead) return null;
  const S = G.L.NETS.find(n => n.id === G.flat.id).shelf.x, lo = Math.min(G.p.x - .6, S[0] - .6), hi = Math.max(G.p.x + .6, S.at(-1) + .6);
  return { x: (lo + hi) / 2, z: Math.max(zoom, (hi - lo) / asp) };
}

// ---- the rooms, once
export function buildFlats(L, k, A) {
  const { put, rr, R, tint, seg } = k, flames = [], glows = [], [one, two] = L.NETS;
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .05, em = 0, q = I) => put(BOX, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, mat, q, bev, em);
  const at = (x, y, z, w, h, d, c, mat = 1, q = I, bev = .05, em = 0) => put(BOX, x, y, z, w, h, d, c, mat, q, bev, em);
  const candles = (x, y, z, n = 2) => flames.push(...k.candles(x, y, z, n));
  // the edge of every top that carries him: the palest line in the room
  const lip = (x0, x1, y, z = .42) => box(x0, x1, y - .13, y, z - .1, z, LIT, 1, .02, .11);
  function boards(x0, x1, y, z0 = -2.62) { for (let z = z0; z < .25; z += .42) box(x0, x1, y - .14, y, z, z + .4, tint(V.mul(WOOD, 1.05), .18), 6, .015); lip(x0, x1, y); }
  function masonry(x0, x1, y0, y1, z0, z1, c = BRICK) { // a wall or a floor cut open: courses of brick
    box(x0, x1, y0, y1, z0, z1 - .06, V.mul(c, .45), 12, .03);
    for (let y = y0, j = 0; y < y1 - .1; y += .42, j++) for (let x = x0, i = 0; x < x1 - .05; i++) { const w = Math.min(i ? .9 : j % 2 ? .45 : .9, x1 - x); box(x + .02, x + w - .02, y + .02, Math.min(y1, y + .42) - .02, z1 - .1, z1, tint(V.mul(c, .75), .25), 12, .025); x += w; }
  }
  // a wall of a room: paper in strips over a wainscot, a picture rail
  function wall(x0, x1, paper) {
    for (let x = x0, i = 0; x < x1 - .05; x += .55, i++) box(x, Math.min(x1, x + .55), FLOOR, CEIL, -2.9, -2.6 + (i % 2) * .012, V.mul(paper, i % 2 ? .86 : 1), 1, .01);
    for (let x = x0 + .05; x < x1 - .3; x += .42) box(x, x + .38, FLOOR, FLOOR + .95, -2.62, -2.54, tint(WOOD, .15), 6, .02);
    box(x0, x1, FLOOR + .95, FLOOR + 1.07, -2.62, -2.48, PALEWOOD, 6, .02); box(x0, x1, CEIL - .55, CEIL - .45, -2.62, -2.5, TIMBER, 6, .02);
  }
  // the window he came in by: night in it, its sashes standing open
  function window_(x, y, curtain) {
    box(x - .75, x + .75, y - .95, y + .95, -2.62, -2.52, PALEWOOD, 6); box(x - .62, x + .62, y - .82, y + .82, -2.54, -2.5, [.07, .15, .32], 5, .01, .3); box(x - .03, x + .03, y - .82, y + .82, -2.5, -2.47, PALEWOOD, 6, .005); box(x - .62, x + .62, y - .03, y + .03, -2.5, -2.47, PALEWOOD, 6, .005);
    for (const s of [-1, 1]) { at(x + s * .9, y, -2.3, .34, 1.7, .07, PALEWOOD, 6, YAW(s), .02); at(x + s * .62, y + .02, -2.44, .3, 1.75, .07, curtain, 8, ROLL(s * .07), .03); }
    box(x - .9, x + .9, y - 1.07, y - .93, -2.62, -2.3, PALEWOOD, 6, .02); box(x - .95, x + .95, y + .9, y + 1.02, -2.56, -2.4, TIMBER, 6, .02);
  }
  // The husband in his frame, in sepia: his own model pressed flat where it is loaded (else drawn), in the pale striped cap
  // and gown he haunts in, and the black ribbon of mourning across one corner of the frame.
  function portrait(x, y) {
    const flat = (dx, dy, z, w, h, c, q = I, em = .08) => put(SPH, x + dx, y + dy, z, w, h, .06, c, 8, q, 0, em), bar = (dx, dy, z, w, h, c, q = I, bev = .02, em = .08) => at(x + dx, y + dy, z, w, h, .02, c, 8, q, bev, em);
    const WHITE = [.66, .58, .44], STRIPE = [.30, .22, .14], BONE = [.70, .58, .39], HOLE = [.05, .03, .02], RIBBON = [.010, .008, .008];
    at(x, y, -2.53, 1.34, 1.66, .08, [.26, .17, .08], 4, I, .05, .04); bar(0, 0, -2.48, 1.08, 1.4, [.17, .11, .06], I, .02, .1); // dull gilt, and the brown ground
    if (A.ids.husband !== undefined) put(A.ids.husband, x, y - .67, -2.43, 1.32, 1.32, .12, [1.75, 1.34, .9], 10, I, 0, .2);
    else {
      bar(0, -.4, -2.46, .72, .6, WHITE, I, .14); for (const q of [-.24, -.08, .08, .24]) bar(q, -.41, -2.44, .06, .56, STRIPE);
      flat(0, .1, -2.42, .52, .52, BONE); bar(0, -.15, -2.41, .3, .18, BONE, I, .07);
      for (const q of [-.11, .11]) flat(q, .09, -2.38, .15, .17, HOLE, I, 0);
      bar(0, -.02, -2.37, .06, .06, HOLE, ROLL(PI / 4), .005, 0); bar(0, -.15, -2.385, .22, .016, HOLE, I, .002, 0);
      bar(0, .34, -2.37, .56, .12, WHITE, ROLL(-.05), .04); bar(.05, .48, -2.39, .38, .22, WHITE, ROLL(-.4), .08); bar(.04, .48, -2.375, .34, .05, STRIPE, ROLL(-.4)); flat(.3, .46, -2.37, .12, .12, WHITE);
    }
    at(x - .49, y + .65, -2.40, .72, .16, .03, RIBBON, 5, ROLL(PI / 4), .01, .2); for (const [dx, dy, a] of [[-.6, .34, .16], [-.46, .37, -.2]]) at(x + dx, y + dy, -2.385, .09, .34, .02, RIBBON, 5, ROLL(a), .01, .2);
  }
  function lamp(x, y, z = -2.35) { // a bracket with a glass and its flame
    seg([x, y - .3, -2.6], [x, y - .16, z], .05, .05, IRON, 4); put(CYL, x, y - .14, z, .26, .07, .26, [.45, .32, .14], 4, I, .8); at(x, y + .06, z, .16, .26, .16, [1, .6, .22], 5, I, .07, 1.1); put(CYL, x, y + .24, z, .2, .06, .2, [.45, .32, .14], 4, I, .6);
    glows.push({ x, y: y + .1, z: z + .2, r: 2.2, c: V.mul(WARM, .35) });
  }
  function roof(x0, x1) { // the loft over a room, cut open: the ceiling's joists and the dark under the slates
    box(x0, x1, CEIL, ROOF - .1, -2.6, -.4, V.mul(TIMBER, .5), 6, .02); box(x0, x1, CEIL, CEIL + .24, -2.6, .42, V.mul(TIMBER, 1.5), 6, .02); box(x0, x1, CEIL, CEIL + .07, .36, .46, V.mul(PALEWOOD, .9), 6, .01, .06);
    for (let x = x0 + .5; x < x1 - .4; x += 2.1) { box(x, x + .22, CEIL + .2, ROOF - .1, -.5, .2, V.mul(TIMBER, 1.6), 6, .03); at(x + 1.1, (CEIL + ROOF) / 2 + .1, -.2, 2.4, .16, .2, V.mul(TIMBER, 1.3), 6, ROLL((x % 4.2 < 2.1 ? 1 : -1) * .72), .02); }
  }
  // the well behind a shut door: bare brick, and the night through the hatch
  function well(x0, x1, hatch) {
    box(x0, x1, FLOOR - .15, ROOF - .1, -3.0, -2.86, V.mul(BRICK, .3), 12, .01);
    for (let y = FLOOR; y < ROOF - .2; y += .5) for (let x = x0; x < x1 - .05;) { const w = Math.min(rr(.6, 1.1), x1 - x); box(x + .015, x + w - .015, y + .015, y + .485, -2.9, -2.55, tint(V.mul(BRICK, y < CEIL ? .8 : .5), .2), 12, .03); x += w; }
    box(hatch, hatch + 1.6, CEIL, ROOF, -2.55, -.45, [.06, .12, .24], 5, .01, .35);
    for (const x of [hatch - .1, hatch + 1.7]) box(x - .12, x + .12, CEIL, ROOF, -.6, .42, V.mul(TIMBER, 1.7), 6, .03);
  }
  // Behind every room, shaft and the cellar stands dark stone: no joint and no hole in what is before it shows the sky.
  for (const h of L.SOLIDS) if (h.hollow) box(h.x0, h.x1, -14, h.y1 - .5, -3.3, -3.05, V.mul(BRICK, .22), 12, .01);
  // ---- the collector's flat: outer wall, floor, the room, the well with the shaft down
  masonry(180, 180.8, 1, CEIL, -2.6, .42); box(180.72, 180.84, FLOOR, CEIL, .3, .44, PALEWOOD, 6, .01);
  boards(180.8, 201.6, FLOOR); box(180.8, 201.6, FLOOR - .5, FLOOR - .14, -2.6, .3, V.mul(TIMBER, 1.2), 6, .03); masonry(180.8, 201.6, 1, FLOOR - .5, -2.6, .3, V.mul(BRICK, .7));
  wall(180.8, 197.2, OCHRE); window_(182.5, 7.3, VELVET);
  // the lighter patch he counts before (createFlats draws him there), so that his coat stands against it
  box(190.9, 193.6, FLOOR + 1.07, FLOOR + 2.75, -2.58, -2.46, PAPER, 8, .1); for (const x of [190.9, 193.6]) box(x - .08, x + .08, FLOOR + 1.0, FLOOR + 2.85, -2.56, -2.4, TIMBER, 6, .02);
  lamp(190.7, 7.3); lamp(184.6, 7.9); lamp(195.6, 7.9);
  // the hundred: four shelves of twenty-four over the five that stand out
  for (let i = 0; i < 4; i++) {
    const x = 182.8 + i * 3.93, y = 7.72;
    if (!k.model('shelf', x, y, -2.33, 2.0, 0, 0, [.78, .68, .54], .05)) { for (let j = 0; j < 4; j++) box(x - 1.9, x + 1.9, y + j * .64, y + j * .64 + .08, -2.6, -2.1, WOOD, 6, .02); for (let j = 0; j < 3; j++) for (let q = 0; q < 8; q++) put(SPH, x - 1.68 + q * .48, y + .3 + j * .64, -2.3, .3, .34, .3, [.45, .41, .33], 3, I, 0); }
  }
  // the five places: a board each on two irons, red velvet behind it so that bone stands out, a brass number
  for (const x of one.shelf.x) {
    const y = one.shelf.y - .22;
    box(x - .5, x + .5, y - .1, y, -.85, .1, PALEWOOD, 6, .02, .1); box(x - .5, x + .5, y - .035, y, .08, .12, LIT, 1, .005, .14);
    box(x - .46, x + .46, y, y + .8, -.92, -.8, VELVET, 8, .06, .06); box(x - .5, x + .5, y + .8, y + .88, -.94, -.76, PALEWOOD, 6, .02);
    for (const s of [-.36, .36]) { seg([x + s, y - .08, -.2], [x + s, y - .55, -.85], .06, .06, IRON, 4); seg([x + s, y + .84, -.86], [x + s, 7.75, -1.9], .025, .025, IRON, 4); }
    at(x, y - .2, -.02, .3, .15, .03, [.75, .55, .2], 4, I, .02, .12);
  }
  // his desk with the ledger, a rug
  box(194.6, 196.0, 5.82, 5.94, -2.2, -1.3, PALEWOOD, 6, .03); for (const x of [194.7, 195.9]) box(x - .06, x + .06, FLOOR, 5.82, -1.8, -1.6, WOOD, 6, .02);
  at(195.2, 5.99, -1.7, .7, .08, .45, LINEN, 8, ROLL(.03), .03); candles(194.85, 5.94, -1.6, 1); box(183.6, 188.4, 5.0, 5.015, -1.6, -.3, V.mul(VELVET, .8), 8, .005);
  box(196.9, 197.2, FLOOR, CEIL, -2.6, -.9, V.mul(BRICK, .7), 12, .03);
  well(197.2, 205.2, 198); roof(180.8, 198); roof(199.6, 205.2);
  masonry(205.2, 206, 1.2, CEIL, -2.6, .42); masonry(205.2, 206, CEIL, ROOF - .1, -2.6, .42);
  box(201.6, 205.2, 1, 4.86, -2.95, -2.6, V.mul(COLD, .75), 12, .03); box(201.5, 201.7, 1, 4.86, -2.6, .42, V.mul(TIMBER, 1.6), 6, .02);
  // ---- the widow's flat
  masonry(226.5, 227.3, FLOOR, CEIL, -2.6, .42);
  boards(234.6, 251.2, FLOOR); boards(227.3, 231, FLOOR); box(227.3, 231, FLOOR - .5, FLOOR - .14, -2.6, .3, TIMBER, 6, .03); masonry(226.5, 231, 1, FLOOR - .5, -2.6, .3, V.mul(BRICK, .7));
  box(234.6, 251.2, FLOOR - .5, FLOOR - .14, -2.6, .3, V.mul(TIMBER, 1.2), 6, .03); masonry(234.6, 251.2, 1, FLOOR - .5, -2.6, .3, V.mul(BRICK, .7));
  wall(227.3, 242.6, SAGE); window_(229.3, 7.3, [.20, .24, .34]);
  seg([234.8, 8.05, -2.45], [238.3, 8.0, -2.45], .025, .025, [.5, .45, .35], 8); for (const [kind, x, w, h] of [['sheet', 235.65, 1.6, 1.95], ['shirt', 237.2, 1.15, 1.2], ['drawers', 238.05, .75, 1.3]]) garment(at, kind, x, 8.02, -2.46, w, h, [.60, .65, .72]); lamp(227.9, 8.0); lamp(240.0, 8.7);
  // him in his good years, the stove with its pipe, the table with two cups, her line across the room
  portrait(239.25, 8.3);
  box(227.6, 228.7, FLOOR + .2, FLOOR + 1.05, -2.3, -1.6, IRON, 4, .1); for (const x of [227.72, 228.58]) box(x - .07, x + .07, FLOOR, FLOOR + .2, -2, -1.85, IRON, 4, .02); seg([228.15, 6.05, -2.2], [228.15, CEIL, -2.3], .2, .2, V.mul(IRON, 1.4), 4); at(228.15, 5.6, -1.58, .4, .2, .03, [1, .42, .08], 5, I, .03, .9);
  put(CYL, 233.2, 5.78, -1.7, 1.3, .09, 1.0, PALEWOOD, 6, I, 1); seg([233.2, FLOOR, -1.7], [233.2, 5.75, -1.7], .16, .12, WOOD, 6); for (const q of [-.28, .24]) put(CYL, 233.2 + q, 5.92, -1.5, .15, .17, .15, [.72, .70, .64], 8, I, 1); candles(233.25, 5.83, -1.8, 1);
  seg([229.9, 9.25, -2.0], [235.0, 9.2, -2.0], .025, .025, [.5, .45, .35], 8);
  for (const [x, kind, w, h, c] of [[230.5, 'shirt', 1.0, .85, 1], [231.85, 'drawers', .9, 1.0, 0], [233.4, 'sheet', 1.15, .95, 0]]) garment(at, kind, x, 9.22, -2.0, w, h, WOOL[c]);
  well(242.6, 251.2, 243.4); roof(227.3, 243.4); roof(245, 251.2); masonry(226.5, 227.3, CEIL, ROOF - .1, -2.6, .42); masonry(251.2, 252, 1, ROOF - .1, -2.6, .42);
  box(242.4, 242.7, FLOOR, CEIL, -2.6, -.9, V.mul(BRICK, .7), 12, .03);
  // ---- the laundry cellar
  for (let y = DEEP; y < LOW - .05; y += .5) for (let x = 201.6; x < 234.55;) { const w = Math.min(rr(.7, 1.3), 234.6 - x); box(x + .015, x + w - .015, y + .015, Math.min(LOW, y + .5) - .015, -2.95, -2.6, tint(COLD, .2), 12, .03); x += w; }
  masonry(201, 201.6, DEEP, 1, -2.6, .42, COLD); masonry(234.6, 235.2, DEEP, 1, -2.6, .42, COLD); masonry(205.2, 206, LOW, 1.2, -2.6, .42, COLD);
  box(206, 226.5, LOW, 1.2, -2.6, .3, V.mul(TIMBER, 1.3), 6, .02); box(206, 226.5, LOW, LOW + .08, .3, .42, V.mul(PALEWOOD, .8), 6, .01, .05); for (let x = 207; x < 226; x += 2.6) box(x, x + .24, LOW - .24, LOW + .02, -2.6, .3, V.mul(TIMBER, 1.5), 6, .03);
  for (const [a, b] of [[201.6, 208], [211.2, 216], [219.2, 234.6]]) { // the floor between the tubs: stone flags
    for (let x = a; x < b - .05;) { const w = Math.min(rr(.9, 1.6), b - x); box(x + .012, x + w - .012, BED - .16, BED, -2.6, .34, tint(V.mul(COLD, 1.5), .15), 1, .03); x += w; }
    lip(a, b, BED); masonry(a, b, DEEP, BED - .16, -2.6, .3, V.mul(COLD, .7));
  }
  for (const [a, b] of TUB) { // a great tub let into the floor: staves behind the water, iron hoops round the rim
    const cx = (a + b) / 2;
    box(a, b, DEEP, WATER - .14, -2.2, -.3, BLACK, 0, .01);
    for (let x = a + .02; x < b - .1; x += .34) box(x, Math.min(b - .02, x + .32), DEEP, BED + .34 + (Math.round(x * 3) % 2) * .05, -2.5, -2.3, tint(V.mul(PALEWOOD, .8), .2), 6, .03);
    for (const h of [BED + .22, BED - .25]) box(a, b, h - .05, h + .05, -2.3, -2.24, V.mul(IRON, 2), 4, .02);
    for (const x of [a + .08, b - .08]) { box(x - .08, x + .08, DEEP, BED + .02, .3, .44, PALEWOOD, 6, .03); box(x - .09, x + .09, BED - .06, BED + .04, -2.3, .44, V.mul(IRON, 2.2), 4, .02); }
    for (const q of [-.3, .3]) at(cx + 1 + q, BED + .6, -2.18, .09, 1.3, .1, PALEWOOD, 6, I, .02); at(cx + 1, BED + 1.17, -2.18, .7, .22, .12, PALEWOOD, 6, I, .06); // the washboard: its legs, its rest,
    at(cx + 1, BED + .66, -2.2, .52, .8, .05, [.30, .34, .42], 4, I, .01); for (let j = 0; j < 9; j++) at(cx + 1, BED + .33 + j * .083, -2.15, .5, .034, .07, [.62, .68, .80], 4, I, .015); // and the ribbed tin
    for (let j = 0; j < 7; j++) put(SPH, a + .25 + R() * .5 + (j % 2) * (b - a - 1), WATER + .04, rr(-1.6, -.5), rr(.16, .34), .1, rr(.16, .34), [.55, .62, .72], 8, I, 0);
  }
  // the boiler with its pipe, the mangle, baskets, lines of washing
  box(223.3, 225.1, BED, BED + .62, -2.4, -1.15, V.mul(BRICK, .9), 12, .03); at(224.2, BED + .27, -1.13, .62, .36, .03, [1, .42, .08], 5, I, .05, 1.2); for (const q of [-.2, 0, .2]) at(224.2 + q, BED + .27, -1.09, .05, .4, .03, IRON, 4, I, .01, 0);
  put(CYL, 224.2, BED + 1.17, -1.8, 1.45, 1.1, 1.2, COPPER, 4, I, 1); for (const y of [.8, 1.5]) put(CYL, 224.2, BED + y, -1.8, 1.5, .08, 1.25, IRON, 4, I, 1); put(CYL, 224.2, BED + 1.78, -1.8, 1.62, .13, 1.34, V.mul(COPPER, 1.3), 4, I, .92); put(SPH, 224.2, BED + 1.93, -1.8, .24, .2, .24, IRON, 4, I, 0);
  seg([224.2, -1.1, -2.0], [224.2, LOW, -2.3], .2, .2, V.mul(COPPER, .7), 4); seg([224.2, .5, -2.3], [212, .6, -2.45], .14, .14, V.mul(COPPER, .6), 4);
  for (const x of [228.2, 229.7]) box(x - .08, x + .08, BED, -1.7, -1.9, -1.7, WOOD, 6, .02); for (const y of [-2.1, -1.75]) put(CYL, 228.95, y, -1.8, .3, 1.5, .3, PALEWOOD, 6, ROLL(PI / 2), 1); put(TOR, 229.85, -1.9, -1.7, .6, .6, .6, IRON, 4, PITCH(PI / 2), .14);
  for (const x of [204, 213.6]) { put(CYL, x, BED + .3, -1.7, .9, .6, .8, V.mul(PALEWOOD, .85), 6, I, 1.15); for (let j = 0; j < 3; j++) put(SPH, x - .2 + j * .2, BED + .62, -1.7, .45, .28, .4, WOOL[j === 1 ? 2 : 0], 8, I, 0); }
  for (const [a, b] of [[203, 209.5], [213.5, 219.5], [220.8, 223]]) { seg([a, .5, -2.1], [b, .45, -2.1], .025, .025, [.5, .45, .35], 8); for (let x = a + .8, i = 0; x < b - .4; x += rr(1.35, 1.65), i++) { const kind = KINDS[(i + Math.round(a)) % 4]; garment(at, kind, x, .46, -2.1, kind === 'sheet' ? rr(.9, 1.15) : .95, rr(.85, 1.25), WOOL[R() < .6 ? 0 : 1 + (i % 3)]); } }
  for (const x of [209.9, 218, 226]) { seg([x, LOW, -.6], [x, .25, -.6], .03, .03, IRON, 4); at(x, .1, -.6, .22, .28, .22, [.45, .68, 1], 5, I, .08, .8); put(CYL, x, .28, -.6, .34, .08, .34, IRON, 4, I, .5); }
  // the steps up the two shafts
  for (const s of L.SOLIDS) if (s.flat && s.kind === 'ledge' && !s.grows && s.y1 <= FLOOR && s.x0 > 230 && s.x1 < 235) {
    box(s.x0 + .03, s.x1 - .03, s.y1 - .28, s.y1 - .13, -1.2, .34, PALEWOOD, 6, .03); lip(s.x0, s.x1, s.y1);
    seg([s.x0 < 232 ? s.x0 + .1 : s.x1 - .1, s.y1 - .95, -1.4], [(s.x0 + s.x1) / 2, s.y1 - .26, -.2], .1, .1, TIMBER, 6);
  }
  box(231, 234.6, FLOOR - .5, FLOOR - .14, -2.95, -2.6, TIMBER, 6, .02);
  // what of the cellar faces the gap: a wall that goes while he is down there (the houses' share comes with their fronts)
  const n = k.list.length;
  for (let y = -7, j = 0; y < 1.18; y += .55, j++) for (let x = 206; x < 226.45;) { const w = Math.min(x === 206 && j % 2 ? .7 : rr(1.1, 1.9), 226.5 - x); box(x + .015, x + w - .015, y + .015, Math.min(1.18, y + .55) - .015, .62, 1.0, tint(V.mul([.235, .232, .225], .34), .2), 12, .04); x += w; }
  const front = k.list.splice(n);
  return {
    flames, glows, front,
    roofs: [{ x0: 201.6, x1: 234.6, y0: DEEP, y1: LOW }], // the rooms' own come and go with their fronts (createFlats)
  };
}

// ---- what moves
export function createFlats(A) {
  let G = null, last = null, t = 0, fade = {}, seated = 0, lidWas = false, roofed = null, left = null; // left: the place his head lay at last
  const shown = id => fade[id] || 0;
  function update(dt, game) {
    const fresh = game !== last; last = G = game; t += dt;
    if (fresh) left = null;
    if (G.flat?.st === 'shelf') left = G.flat.own;
    if (!G.L.NETS?.length) { fade = {}; return; }
    const open = insideFlats(G.L, G.p) || {};
    for (const id of [...G.L.NETS.map(n => n.id), 'cellar']) { const to = open[id] ? 1 : 0, f = fade[id]; fade[id] = fresh || f === undefined ? to : clamp(f + Math.sign(to - f) * Math.min(Math.abs(to - f), dt / .3), 0, 1); }
    // the widow sits down where she is seen to: short, and only when the lid shuts before one's eyes
    const lid = !!G.keep.eggs.includes(G.L.NETS[1]?.id);
    if (fresh) seated = 9; else if (lid && !lidWas) seated = 0; else seated += dt;
    lidWas = lid;
  }

  // o: add, wall (drawn in the depth pass too), late, P, lights, pools, cam, fronts (from the builder)
  function draw(game, o) {
    G = game;
    const L = G?.L; if (!L?.NETS?.length) return;
    const { add, late, P, lights, pools, cam, fronts = [] } = o, wallList = o.wall || add, [one, two] = L.NETS, half = cam.z * 1.35 + 3;
    const sees = (x0, x1) => x1 > cam.x - half && x0 < cam.x + half;
    if (o.R) { // no rain into an opened house (as view/deep.js does for its hall)
      const open = [one, two].filter(n => shown(n.id) > .5), key = open.map(n => n.id).join();
      if (roofed?.from !== o.roofs || roofed.key !== key) { roofed = { from: o.roofs, key }; o.R.setRoofs([...o.roofs, ...open.map(n => ({ x0: n.room.x0 - .8, x1: n.behind.x1 + .8, y0: 1, y1: 12.3 }))]); }
    }
    for (const f of fronts) {
      const u = shown(f.id); if (u >= 1 || !sees(f.x0, f.x1)) continue;
      for (const { m, d } of f.pieces) {
        if (u <= 0) { wallList(m, d); continue; }
        const e = d.slice(); if (d[3] === 5) { if (u >= .5) continue; e[15] *= 1 - u; } else e[15] = -5 - u; late(m, e);
      }
    }
    const box = (sink, x, y, z, w, h, d, c, mat = 1, q = I, bev = .03, em = 0) => sink(BOX, [x, y, z, mat, ...q, w, h, d, bev, ...c, em]);
    const ball = (sink, p, d, c, mat, em = 0) => sink(SPH, [...p, mat, ...I, d[0], d[1], d[2], 0, ...c, em]);
    const lamp = (x, y, z, r, c, u) => lights.push({ x, y, z, r, c: V.mul(c, u) });
    const has = id => G.keep.eggs.includes(id), solids = id => G.solids.filter(s => s.flat && (s.door === id || s.grows === id));
    // a resident: one mesh, a metre high from its feet, its front to +z; yaw in degrees, lean: about the feet
    function person(name, x, y, z, h, yaw, lean = 0, squash = 1) {
      const q = Q.mul(ROLL(lean), YAW(yaw * RAD));
      if (A.has?.(name)) { add(A.ids[name], [x, y, z, 10, ...q, h, h * squash, h, 0, ...SKIN, .12]); return; }
      box(add, ...V.add([x, y, z], Q.rot(q, [0, h * .4, 0])), h * .36, h * .8 * squash, h * .26, [.13, .12, .16], 8, q, .12, .05);
      ball(add, V.add([x, y, z], Q.rot(q, [0, h * .9 * squash, 0])), [h * .2, h * .22, h * .2], [.8, .75, .64], 3);
    }
    function door(n) {
      const s = solids(n.id).find(s => s.door); if (!s) return;
      const x = (s.x0 + s.x1) / 2, top = s.y0 + 4.1, h = top - s.y0;
      // the frame stays: two posts, a lintel, and the wall over it
      for (const q of [s.x0 - .1, s.x1 + .1]) box(add, q, s.y0 + h / 2, .12, .16, h, .2, V.mul(PALEWOOD, .8), 6, I, .02, .02);
      box(add, x, top + .11, .12, s.x1 - s.x0 + .52, .24, .26, V.mul(PALEWOOD, .9), 6, I, .02, .05);
      box(add, x, (top + .2 + s.y1) / 2, -.7, s.x1 - s.x0 + .3, s.y1 - top - .2, 1.4, V.mul(BRICK, .5), 12);
      // shut: across the way, turned far enough to show its face; open: swung back beyond the frame
      const q = YAW(s.off ? .2 : -.8), c = s.off ? [s.x1 + .82, s.y0, -.6] : [x, s.y0, -.05], at = (u, y, v, w, hh, d, col, mat, em = 0) => box(add, ...V.add(c, Q.rot(q, [u, y, v])), w, hh, d, col, mat, q, .02, em);
      for (let j = 0; j < 3; j++) at((j - 1) * .41, h / 2, 0, .395, h - .06, .12, V.mul(WOOD, j % 2 ? 1.3 : 1.7), 6, .05);
      for (const y of [.55, h * .52, h - .55]) { at(0, y, .08, 1.24, .15, .05, V.mul(IRON, 1.6), 4); for (const u of [-.48, -.16, .16, .48]) ball(add, V.add(c, Q.rot(q, [u, y, .12])), [.07, .07, .07], [.6, .5, .3], 4, .1); }
      add(TOR, [...V.add(c, Q.rot(q, [.32, 1.55, .15])), 4, ...Q.mul(q, PITCH(PI / 2)), .34, .34, .34, .16, .75, .55, .22, .2]);
    }
    function stairs(n) {
      for (const s of solids(n.id)) if (s.grows && !s.off) {
        const x = (s.x0 + s.x1) / 2, w = s.x1 - s.x0;
        box(add, x, s.y1 - .2, -.45, w - .06, .14, 1.55, PALEWOOD, 6, I, .03); box(add, x, s.y1 - .06, .37, w, .12, .1, LIT, 1, I, .02, .12);
        for (const q of [-.55, .55]) box(add, x + q, s.y1 - .55, -.9, .1, .8, .1, TIMBER, 6, ROLL(q * .9));
      }
    }
    // The hatch behind his way: a dark hole flush with the slates, its trapdoor lying open beside it, the two rails of the
    // ladder standing out of it, and a little warmth from far below (towards the near rim one looks deepest).
    for (const n of L.NETS) {
      const x = n === one ? 198.8 : 244.2, side = n === one ? 1 : -1; if (!sees(x - 2.5, x + 2.5)) continue; // the lid lies clear of the grave at the second
      const wood = k => V.mul(PALEWOOD, k), frame = V.mul(TIMBER, 1.5), iron = V.mul(IRON, 1.7), at = (u, h, z, w, hh, d, c, mat = 6, em = 0) => box(add, x + u, 12.6 + h, z, w, hh, d, c, mat, I, Math.min(.012, hh / 4), em);
      at(0, .004, -1.28, 1.42, .024, 1.56, BLACK, 5); // self-lit by nothing: no moon on it, it is a hole
      for (const [z, d, em] of [[-.62, .22, .9], [-.84, .22, .45], [-1.06, .22, .18]]) at(0, .018, z, 1.36, .008, d, [.55, .24, .06], 5, em);
      for (const z of [-2.1, -.48]) at(0, .03, z, 1.64, .07, .1, frame);
      for (const u of [-.77, .77]) at(u, .03, -1.29, .1, .07, 1.72, frame);
      for (const u of [-.23, .23]) { at(u, .43, -1.4, .07, .86, .07, wood(.65)); at(u, .87, -1.51, .07, .07, .28, wood(.65)); } // the rails, hooked back at the top
      for (const [h, k] of [[.12, .25], [.36, .45], [.6, .65]]) at(0, h, -1.4, .4, .045, .05, wood(k));
      for (let j = 0; j < 4; j++) at(side * (1.04 + j * .36), .045, -1.28, .345, .08, 1.6, wood(j % 2 ? .5 : .66)); // the trapdoor, its underside up
      for (const z of [-.72, -1.84]) { at(side * 1.52, .092, z, 1.3, .016, .12, iron, 4); at(side * .85, .08, z, .12, .05, .14, iron, 4); } // strap hinges across it and over the gap
      add(TOR, [x + side * 2.0, 12.71, -1.28, 4, ...I, .24, .24, .24, .16, .6, .44, .2, .06]);
      P.push(x, 12.7, -1.1, .85, .07, .03, .006, 0);
    }
    // ---- the collector's flat
    const u = shown(one.id);
    if (u > 0 && sees(180, 206)) {
      lamp(190.7, 7.4, -1.9, 4.6, [2.3, 1.15, .42], u); lamp(184.6, 8.0, -1.2, 6.5, [2.0, 1.0, .40], u); lamp(195.6, 8.0, -1.2, 6, [1.9, .95, .38], u); lamp(187.5, 8.6, 1.2, 7, [.95, .62, .36], u); lamp(200.8, 9.2, -.6, 6, [1.1, .62, .30], u);
      door(one); stairs(one);
      // the collector: he counts in small bobs, and throws his head back at a mistake
      const f = G.flat?.st === 'shelf' ? G.flat : null, wrong = f && f.wait > 0, bob = wrong ? 0 : Math.abs(Math.sin(t * 3.1)) * .045;
      const lean = wrong ? .17 * Math.min(1, (SHELF.wait - f.wait) / .15, f.wait / .2) : Math.sin(t * 1.55) * .022, cx = 192.25, cy = FLOOR + bob, cz = -1.25;
      person('collector', cx, cy, cz, 2.35, -28, lean);
      // his glass catches the lamp: a point of light in it, or it reads as a mirror
      const hold = Q.mul(ROLL(lean), YAW(-28 * RAD)), glass = (u, v) => V.add([cx, cy, cz], Q.rot(hold, [.42 + u, 1.87 + v, .3])), glint = .55 + .45 * Math.sin(t * 1.9);
      for (const [u, v, len] of [[-.07, .05, .19], [.0, -.01, .11]]) box(late, ...glass(u, v), .026, len, .012, [.75, .86, 1], 5, ROLL(-.75), .006, .45 + .25 * glint);
      P.push(...glass(-.02, .12), .2, .16 * glint, .2 * glint, .26 * glint, 0);
      // the five places. While the head is his, all five lie there and only one has eyes that burn, and only now and then.
      // Won, the place the head left stays empty; after a load any place will do, and it stays the one.
      const S = one.shelf, gone = has(one.id), empty = f ? -1 : gone ? left ?? 2 : SHELF.order[0];
      S.x.forEach((x, i) => {
        if (i === empty) return;
        const on = !!f && i === f.own && f.on, rig = new Rig(late, [x, S.y, -.3], YAW(-1.15), 1, .4);
        drawSkull(rig, on ? 9 : 0, 0);
        if (on) for (const z of [-1, 1]) P.push(...rig.at([.24, 0, z * .117]), .34, .5, .15, .018, 0);
      });
      if (gone) { // the place he keeps: a board that says where it went, set back so that the head flies home before it
        if (A.ids.q_onloan !== undefined) add(A.ids.q_onloan, [S.x[empty], 5.94, -.45, 10, ...I, .66, .66, .66, 0, 1.3, 1.25, 1.15, .3]);
        for (const q of [-.55, .55]) box(add, S.x[empty] + q, 6.8, -.45, .025, .44, .025, IRON, 4);
      }
    }
    // ---- the widow's flat
    const w = shown(two.id);
    if (w > 0 && sees(226, 252)) {
      lamp(236.55, 7.2, -.4, 4.6, [1.5, .85, .40], w); lamp(228.6, 8.1, -1.2, 6.5, [1.9, 1.0, .42], w); lamp(240.0, 8.7, -1.0, 6, [1.9, 1.0, .42], w); lamp(235.0, 8.6, 1.2, 7, [.85, .62, .44], w); lamp(246.8, 9.2, -.6, 6, [1.1, .62, .30], w);
      door(two); stairs(two);
      const f = G.flat?.id === two.id && G.flat.st !== 'line' ? G.flat : null, gone = has(two.id), cx = two.run.coffin, cz = -.75, top = FLOOR + .6;
      // the coffin: open while her husband is out of it, its lid leaning behind
      if (f) {
        box(add, cx, FLOOR + .06, cz, 1.9, .12, .86, WOOD, 6);
        for (const q of [-.4, .4]) box(add, cx, FLOOR + .3, cz + q, 1.9, .42, .09, V.mul(WOOD, 1.25), 6);
        for (const q of [-.92, .92]) box(add, cx + q, FLOOR + .3, cz, .09, .42, .86, V.mul(WOOD, 1.25), 6);
        box(add, cx, FLOOR + .2, cz, 1.72, .14, .7, VELVET, 8, I, .06, .06);
        for (let j = 0; j < 3; j++) box(add, cx + .3, FLOOR + .62 + j * .27, -1.62 - j * .012, 1.9, .26, .09, V.mul(WOOD, 1 + (j % 2) * .25), 6);
      } else drawCoffin(new Rig(add, [cx, top, cz]), 2.0, .6, .9);
      if (gone) { // her cushion on the lid, and she on it
        box(add, cx, top + .08, cz + .12, 1.05, .18, .72, VELVET, 8, I, .09, .1); for (const q of [-.55, .55]) ball(add, [cx + q, top + .06, cz + .46], [.12, .12, .12], [.8, .6, .2], 8, .1);
        const k = clamp(seated / .28, 0, 1);
        person('widowsit', cx, top + .12, cz + .3, 1.4, 32, 0, .72 + .28 * k + Math.sin(k * PI) * .06 + Math.sin(t * 1.3) * .006);
      } else person('widow', 236.45, FLOOR, -1.25, 1.75 + Math.sin(t * 1.6) * .012, 32, f && f.st !== 'run' ? .09 : Math.sin(t * .9) * .015);
      if (f) husband(f, cx);
    }
    function husband(f, coffin) {
      const rising = clamp((f.rise || 0) / .6, 0, 1), run = f.st !== 'stun' && !rising, step = run ? Math.sin(t * (f.st === 'bed' ? 17 : 10)) : 0;
      const into = f.st === 'bed' ? clamp(1 - Math.abs(f.x - coffin) / 1.5, 0, 1) : 0; // on his second knock he tips into it
      const y = FLOOR - rising * 1.25 + Math.abs(step) * .12 + into * .35, lean = f.st === 'stun' ? Math.sin(t * 19) * .13 : -f.d * (.13 + into * 1.1) + step * .07;
      person('husband', f.x, y, -.1, 1.65, f.d > 0 ? 56 : -56, lean);
      if (f.st === 'stun') for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.09, p = [f.x + Math.cos(a) * .42, FLOOR + 1.86 + Math.sin(a * 2) * .05, -.1 + Math.sin(a) * .3]; ball(late, p, [.11, .11, .11], [1, .8, .25], 5, 3); P.push(...p, .18, .2, .14, .03, 0); }
    }
    // ---- the cellar
    const c = shown('cellar');
    if (c > 0 && sees(201, 235)) {
      for (const x of [209.9, 218]) lamp(x, -.6, -.2, 6.5, V.mul(BLUE, 1.7), c);
      lamp(226, -.4, -.2, 6, V.mul(BLUE, 1.35), c); lamp(203.6, .2, .2, 6, V.mul(BLUE, 1.2), c); lamp(232.8, .6, .4, 6.5, [1.1, .7, .38], c);
      for (const [a, b] of TUB) {
        pools?.push([a, b, WATER, DEEP, 1, 0]);
        for (let i = 0; i < 16; i++) { const q = (t * (.16 + i % 5 * .03) + i * .137) % 1, x = a + .3 + ((i * 1.31) % (b - a - .6)) + Math.sin(t * .8 + i) * .16, s = Math.sin(q * PI) * c; P.push(x, WATER + q * 2.3, -.9 + (i % 3) * .5, .24 + q * .42, .075 * s, .10 * s, .15 * s, .09 * s); }
      }
      const fire = .8 + .2 * Math.sin(t * 13) * Math.sin(t * 7); box(add, 224.2, BED + .2, -1.19, .7, .22, .03, [1, .4, .08], 5, I, .03, .9 * fire);
      for (let i = 0; i < 6; i++) { const q = (t * .3 + i / 6) % 1; P.push(224.2 + Math.sin(i * 7) * .5, -1.5 + q * 1.6, -1.2, .2 + q * .35, .09 * (1 - q), .1 * (1 - q), .13 * (1 - q), .1 * (1 - q)); }
    }
  }
  return { update, draw };
}
