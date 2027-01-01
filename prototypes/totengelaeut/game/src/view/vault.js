// What lies under the bell tower: the shaft the coffin lift takes, the waiting room, the chain hall and the way out.
// Like world.js it only fills the list for R.setStatic; tops and fronts follow the level exactly, what lies behind is free.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { COL } from '../render/kit.js';
import { LIT, WARM, SHAFT, NICHES, STEP, RECESS, holed } from './world.js';

const PI = Math.PI, FRONT = 2.9, FACE = 2.4, TX0 = 327.5, I = [0, 0, 0, 1], ROT = a => Q.axis(0, 0, 1, a), YAW = a => Q.axis(0, 1, 0, a);
const PALE = V.mul(LIT, 1.05), BRICK = [.27, .105, .065], WHITE = [.62, .63, .66], BONE = [1.05, 1, .9];

export function buildVault(k, A, level) {
  const { put, rr, R, tint, tilt } = k, flames = [], lamps = [], ST = COL.stone, DK = V.mul(ST, .55), WALL = V.mul(COL.warm, .66);
  const F = -24; // the floor of the vault
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .06, q, em) => put(BOX, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, mat, q, bev, em);
  const lid = (x0, x1, y, z0, z1, h = .26, c = LIT) => { for (let x = x0; x < x1 - .05;) { let w = rr(1.1, 2); if (x1 - x - w < .8) w = x1 - x; box(x, x + w, y - h, y, z0, z1, tint(c, .10), 1, .03); x += w; } };
  const lamp = (x, y, z, r = 5.5, m = 1) => lamps.push({ x, y, z, r, c: V.mul(WARM, m) });
  const candles = (x, y, z, n = 3, light = true) => { flames.push(...k.candles(x, y, z, n)); if (light) lamp(x + .1, y + .5, z + .55); };
  // A niche: a dim room behind the face, a pale sill, jambs and an arch of single stones.
  function niche({ x0, x1, y0, y1 }) {
    const x = (x0 + x1) / 2, w = x1 - x0;
    box(x0 - .1, x1 + .1, y0 - .1, y1 + .1, -1.6, -1.3, V.mul(COL.warm, .42), 12, .04); box(x0 - .1, x1 + .1, y0 - .5, y0, -1.5, FACE + .2, tint(ST, .1), 1, .06); lid(x0 - .2, x1 + .2, y0 + .02, FACE - .4, FACE + .35, .18, PALE);
    for (const s of [x0 - .12, x1 + .12]) for (let y = y0; y < y1 - .1; y += .6) box(s - .17, s + .17, y + .02, Math.min(y + .6, y1) - .02, FACE - .2, FACE + .14, tint(LIT, .12), 1, .05);
    k.arch(x, w - .5, y1 - .55, .62, FACE + .04, .3, .3, V.mul(LIT, .95), 7); box(x0 - .1, x1 + .1, y1 - .02, y1 + .22, FACE - .2, FACE + .1, tint(ST, .1), 1, .05);
  }

  // ---- the shaft through the tower's foot, and on down to the vault
  const { x0: sx0, x1: sx1 } = SHAFT;
  holed(box, 350, sx0 - STEP, F, -4, -4.5, FACE, [NICHES.mason], WALL); box(TX0, 350, -30, -4, -7, FACE - .1, V.mul(DK, .8), 12, .06); box(350, sx0, -30, F - .02, -4.5, FACE, V.mul(DK, .8), 12, .06);
  box(sx1 + STEP, 400, -14, -4, -7, FACE, WALL, 12, .05); box(sx0 - STEP, sx0, F, -4, -4.5, RECESS, WALL, 12, .05); box(sx1, sx1 + STEP, -14, -4, -7, RECESS, WALL, 12, .05);
  box(353, sx1, -13.6, 22.4, -5.4, -4.2, V.mul(COL.warm, .5), 12, .06);
  for (let y = -10; y < 21; y += 4.6) { box(sx0, sx1, y, y + .3, -4.3, -3.85, V.mul(ST, .9), 1, .05); }
  for (let y = -12; y < 21; y += 6.4) { const x = y % 2 > 0 || Math.round(y) % 4 === 0 ? sx0 + .6 : sx1 - .6; box(x - .3, x + .3, y + 1.9, y + 2.05, -4.2, -3.5, LIT, 1, .02); candles(x, y + 2.05, -3.75, 2, false); lamp(x, y + 2.6, -2.2, 6, .85); }
  for (const x of [sx0 + .16, sx1 - .16]) { box(x - .05, x + .05, F, 23.6, -1.22, -1.08, COL.iron, 4, .01); for (let y = F + 1; y < 23; y += 2.3) box(x - .16, x + .16, y, y + .12, -4.2, -1.1, COL.iron, 4, .01); }
  for (const h of Object.values(NICHES)) niche(h);
  for (const h of Object.values(NICHES)) lamp((h.x0 + h.x1) / 2 + .7, h.y1 - .5, FACE + .3, 4.6, 1.1);
  { // the bath: a tub on lion's feet, somebody in it up to the ribs, foam, a candle and a towel
    const h = NICHES.bath, x = (h.x0 + h.x1) / 2 - .1, y = h.y0, z = .9;
    k.model('coffeeskeleton', x + .3, y + .06, z - .25, 2.05, -.5, -.12, [1.3, 1.25, 1.15], .05);
    box(x - 1.15, x + 1.15, y + .24, y + 1.02, z - .1, z + .75, WHITE, 8, .34); box(x - 1.24, x + 1.24, y + .94, y + 1.1, z - .16, z + .82, V.mul(WHITE, 1.15), 8, .07);
    for (const s of [-.9, .9]) put(SPH, x + s, y + .16, z + .45, .26, .34, .4, [.55, .4, .16], 4, I, 0);
    for (let i = 0; i < 22; i++) { const d = rr(.14, .34); put(SPH, x + rr(-1, .95), y + 1.08 + rr(-.04, .1), z + rr(0, .75), d, d * .8, d, [.82, .85, .9], 8, I, 0, .1); }
    candles(h.x1 - .35, y, FACE - .2, 2, false); box(h.x0 + .2, h.x0 + .24, y + .3, y + 1.9, -1.2, -1.1, COL.iron, 4, .01); box(h.x0 + .24, h.x0 + .75, y + .8, y + 1.85, -1.25, -1.15, [.45, .08, .07], 8, .05);
  }
  { // the candle's bathroom: a mirror, a shelf, a cup (the candle itself and its brush are drawn by the view)
    const h = NICHES.brush, x = h.x0 + 2.25, y = h.y0;
    box(x - .5, x + .5, y + 1.15, y + 2.25, -1.3, -1.2, [.30, .22, .10], 4, .08); box(x - .4, x + .4, y + 1.25, y + 2.15, -1.22, -1.16, [.30, .40, .55], 4, .03, undefined, .12);
    box(x - .6, x + .6, y + .92, y + 1.0, -1.3, -.7, COL.wood, 6, .02); put(CYL, x + .3, y + 1.14, -.95, .2, .28, .2, WHITE, 8, I, 1.3); put(CYL, x - .25, y + 1.08, -.95, .12, .16, .12, [.2, .35, .4], 8, I, 1);
    candles(h.x1 - .3, y, FACE - .2, 2, false);
  }
  { // the bricklayer: the wall that shuts him in is three courses short, and he is on the inside
    const h = NICHES.mason, y = h.y0, w = h.x1 - h.x0, x = (h.x0 + h.x1) / 2;
    k.model('ribcage', x + .1, y + .55, .5, .8, .2, 0, BONE); k.model('skull', x + .12, y + 1.42, .7, .68, -.25, -.08, [1.15, 1.1, 1]); k.model('jaw', x + .12, y + 1.32, .9, .3, -.25, -.1, BONE);
    for (let j = 0; j < 5; j++) for (let i = -(j % 2); i < 5; i++) { if (j > 3 && i > 1) continue; const a = Math.max(h.x0, h.x0 + i * w / 4 + (j % 2) * w / 8), b = Math.min(h.x1, h.x0 + (i + 1) * w / 4 + (j % 2) * w / 8); if (b - a > .2) box(a + .025, b - .025, y + j * .28 + .02, y + (j + 1) * .28 - .02, FACE - .75, FACE - .3 + rr(-.04, .04), tint(BRICK, .2), 1, .04, tilt(.02)); }
    for (let j = 1; j < 4; j++) box(h.x0, h.x1, y + j * .28 - .025, y + j * .28 + .025, FACE - .72, FACE - .36, [.4, .37, .32], 1, .005);
    put(BOX, x + .62, y + 1.52, FACE - .4, .42, .045, .26, [.45, .46, .5], 4, ROT(.25), .01); put(CYL, x + .9, y + 1.6, FACE - .4, .07, .24, .07, COL.wood, 6, ROT(-1.3), 1); k.seg([x + .5, y + .95, .8], [x + .86, y + 1.56, FACE - .42], .08, .065, V.mul(BONE, .7), 3);
    put(CYL, h.x1 - .4, h.y0 + .2, FACE + .05, .42, .4, .42, [.22, .2, .18], 4, I, 1.2);
  }

  // ---- the floor, its front, the back of it, and the pit
  function floor(x0, x1, { front = true } = {}) {
    k.paving(x0, x1, F, -2.3, FRONT); lid(x0, x1, F + .005, FRONT - .42, FRONT + .04, .34, V.mul(LIT, .86));
    if (front) box(x0 + .02, x1 - .02, -34, F - .34, -2.2, FRONT - .12, V.mul(DK, .8), 12, .06);
    for (let x = x0 + rr(1, 3); x < x1 - 1; x += rr(2.5, 6)) { const y = rr(-28, -25); box(x - rr(.3, .7), x + rr(.3, .7), y, y + rr(.3, .55), FRONT - .3, FRONT - .02, tint(DK, .3), 1, .08); }
  }
  floor(353, 357.2); floor(360.8, 467); floor(478, 541);
  lid(357.2, 360.8, F - .52, -2.3, FRONT, .2); box(357.2, 360.8, -34, F - .7, -2.3, FRONT - .12, V.mul(DK, .8), 12, .06); // the pad the coffin comes down on
  box(350, 547, F - .9, F - .03, -11, -2.3, V.mul(ST, .55), 11, .05); // the floor goes back into the dark
  for (let x = 362; x < 545; x += rr(.8, 2.2)) if (x < 468 || x > 479) { const z = rr(-10, -4.2), g = R(); if (g < .35) put(SPH, x, F, z, rr(.4, 1.4), rr(.2, .5), rr(.4, 1), V.mul(ST, .5), 1, tilt(.3), 0); else if (g < .5) k.model('skull', x, F, z, rr(.35, .55), rr(-1.2, 1.2), rr(-.3, .3), [.72, .68, .6]); else if (g < .62) k.model('femur', x, F + .05, z, .8, R() * 3, 1.35, [.7, .66, .58]); }
  for (const [x, z, a] of [[372.5, -7.5, .3], [399, -6.2, -.5], [403.5, -8.5, .2], [437, -6.8, .6], [460, -7.6, -.3], [486, -6.4, .4], [493, -8.8, -.6]]) { if (!k.model('coffin', x, F, z, .9, a, 0, [.95, .85, .75])) box(x - 1.3, x + 1.3, F, F + .8, z - .5, z + .5, COL.wood, 6, .1); if (R() < .6) candles(x + rr(-.6, .6), F + .9, z, 2, false); }

  { // the pit: long iron thorns, seen right to the tips, and what they have caught
    const x0 = 470, x1 = 478, y = -30, n = 17; box(x0, x1, -34, y, -2.3, FRONT - .05, V.mul(COL.earth, .55), 2, .1); box(x0 - .1, x1 + .1, -34, F, -3.4, -2.35, V.mul(DK, .7), 12, .05);
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const h = rr(2.7, 3.6), x = x0 + (i + .5 + (j % 2) * .3 - .15) * (x1 - x0) / n, z = -1.2 + j * 1.25, q = tilt(.05); put(CYL, x, y + h / 2, z, .2, h, .2, [.52, .53, .58], 4, q, 0); put(CYL, x, y + .2, z, .28, .4, .28, COL.iron, 4, q, .7); }
    for (const [x, z] of [[471.6, 1.9], [475.3, -.6], [476.8, 2]]) k.model('skull', x, y + rr(.6, 1.3), z, .55, rr(-.8, .8), rr(-.5, .5), [.9, .85, .75]); k.model('ribcage', 473.4, y + .9, 1.9, .8, .4, .5, [.8, .75, .66]);
    lamps.push({ x: 474, y: y + 1.6, z: 2.6, r: 6.5, c: [1.0, .22, .10] });
  }
  { // the niche in the pit's left wall: a hole that takes a whole man, with a light left in it
    const y0 = -26.8, y1 = -24.6;
    box(466.9, 470, y0 - .1, y1 + .1, -1.9, -1.55, V.mul(COL.warm, .6), 12, .04); box(467, 470, -34, y0 - .05, -2.2, FRONT - .12, V.mul(DK, .85), 12, .06);
    lid(466.9, 470.1, y0 + .01, -1.6, FRONT, .3, PALE); lid(466.9, 470.1, F + .005, FRONT - .5, FRONT + .04, F - y1, V.mul(LIT, .8)); box(467, 470, y1, F - .1, -2.3, FRONT - .5, V.mul(DK, .8), 12, .05);
    for (let x = 467.2; x < 470; x += .52) box(x - .2, x + .2, y1 - .02, y1 + .2, FRONT - .2, FRONT + .08, tint(PALE, .1), 1, .06);
    candles(467.5, y0, -1.1, 3, false); lamp(467.9, y0 + 1.3, .9, 4.2, 1.2);
  }

  // ---- the step and the lowered roof of the chain hall
  { const x0 = 444, x1 = 452, top = -19;
    box(x0 + .05, x1 - .05, F, top - .26, -2.1, 2.1, V.mul(COL.warm, .9), 12, .08); lid(x0, x1, top, -2.3, 2.35, .3, PALE); box(x0 - .04, x1 + .04, F, F + .5, -2.2, 2.3, tint(ST, .1), 12, .08);
    for (const x of [x0 + .25, x1 - .25]) for (let y = F + .5; y < top - .3; y += .72) box(x - .32, x + .32, y + .02, y + .7, 1.9, 2.24, tint(LIT, .12), 1, .06);
    for (const x of [446.6, 449.4]) { box(x - .6, x + .6, F + 1.4, F + 3.3, 2.06, 2.14, [.03, .026, .022], 0, .04); k.arch(x, 1.2, F + 3.3, .7, 2.16, .2, .2, LIT, 5); box(x - .75, x + .75, F + 1.24, F + 1.4, 2, 2.4, LIT, 1, .04); k.model('skull', x, F + 1.4, 2.3, .62, rr(-.4, .4), rr(-.15, .15), [.95, .9, .8]); candles(x + .42, F + 1.4, 2.3, 1, false); }
    lamp(448, -20.4, 3.4, 5, .9); }
  { const x0 = 466, x1 = 482, low = -18.2;
    // Its right end hides the closet (WEIGHTS): the face is open there, and view/weights.js draws what closes it.
    const C = level.WEIGHTS?.closet, cx = C?.x0 ?? x1 - .05, tone = V.mul(COL.warm, .72);
    box(x0 + .05, cx, low + .3, -13.9, -3.2, 2.3, tone, 12, .08); lid(x0, x1, low + .3, -3.3, 2.5, .3, V.mul(LIT, .85));
    for (let x = x0 + .6; x < cx - .1; x += 1.6) { box(x - .2, x + .2, low + .3, low + 1.0, 2.2, 2.5, tint(ST, .1), 1, .06); }
    for (let x = x0 + 1.4; x < x1 - 1; x += rr(1.7, 3.4)) { const n = 3 + R() * 6 | 0; for (let i = 0; i < n; i++) put(TOR, x, low - .05 - i * .17, -2.6, .14, .4, .2, [.14, .14, .16], 4, Q.mul(YAW(i % 2 * PI / 2), Q.axis(1, 0, 0, PI / 2)), .16); } }

  // ---- the arches along the back: piers, vault ribs, candles on every other one
  for (let i = 0, x = 363.5; x < 501; i++, x += 9.2) {
    const z = -3.5; box(x - .5, x + .5, F, -19.3, z - .5, z + .4, V.mul(COL.warm, .9), 12, .07); box(x - .72, x + .72, F, F + .55, z - .6, z + .55, tint(ST, .1), 1, .08); box(x - .68, x + .68, -19.55, -19.2, z - .6, z + .55, LIT, 1, .06); box(x - .34, x + .34, -19.2, -13.8, z - .5, z + .1, V.mul(ST, .7), 12, .05);
    if (x + 9.2 < 501) { k.arch(x + 4.6, 8.2, -19.25, 2.6, z - .1, .52, .7, V.mul(ST, .95), 11); box(x + .5, x + 8.7, -16.1, -13.8, z - 1, z - .45, V.mul(DK, .75), 12, .05); }
    if (i % 2 === 0) { box(x - .42, x + .42, -21.75, -21.55, z + .3, z + .85, LIT, 1, .03); candles(x, -21.55, z + .62, 3, false); lamp(x, -20.9, z + 2, 7, 1); } else { k.model('skull', x, -21.6, z + .55, .62, rr(-.5, .5), 0, [.85, .8, .72]); box(x - .34, x + .34, -21.75, -21.6, z + .3, z + .75, LIT, 1, .03); }
  }
  for (let x = 366; x < 500; x += rr(5.5, 9)) { const z = rr(-2.9, -2.4), n = 4 + R() * 9 | 0; if (x > 405 && x < 420) continue; for (let i = 0; i < n; i++) put(TOR, x + Math.sin(i * .5) * .03, -16.4 - i * .18, z, .14, .4, .2, [.12, .12, .14], 4, Q.mul(YAW(i % 2 * PI / 2), Q.axis(1, 0, 0, PI / 2)), .16); if (R() < .4) k.model('skull', x, -16.4 - n * .18 - .4, z, .45, rr(-.6, .6), rr(-.4, .4), [.8, .75, .66]); }

  // ---- the waiting room: benches, those who wait on them, a ticket post and the number that is being served
  const bench = x => { for (const s of [-1.05, 0, 1.05]) box(x + s - .07, x + s + .07, F, F + .5, -2.0, -1.3, COL.iron, 4, .02); box(x - 1.3, x + 1.3, F + .48, F + .6, -2.05, -1.05, COL.wood, 6, .03); for (const y of [.95, 1.3]) box(x - 1.3, x + 1.3, F + y, F + y + .22, -2.14, -2.02, tint(COL.wood, .2), 6, .03); for (const s of [-1.25, 1.25]) box(x + s - .06, x + s + .06, F + .5, F + 1.55, -2.18, -2.04, COL.iron, 4, .02); };
  for (const [x, who] of [[375.2, [-.6, .55]], [383.6, [-.7, 0, .7]], [392.2, [.5]], [399.2, [-.5, .6]]]) { bench(x); for (const [i, s] of who.entries()) k.model('coffeeskeleton', x + s, F + .12, -1.62, 1.55 - (i % 2) * .09, -.9 + R() * 1.1, rr(-.06, .06), tint([1.2, 1.15, 1.05], .08), .03) || box(x + s - .2, x + s + .2, F + .6, F + 1.6, -1.8, -1.4, BONE, 3, .1); }
  // One who has waited longer than the others.
  k.model('ribcage', 387.9, F + .02, -1.4, .7, .5, 1.1, BONE); k.model('skull', 388.6, F, -1.0, .5, -.6, .25, BONE); for (const [x, a] of [[387.3, .6], [388.3, 2.2], [387.7, 1.3]]) k.model('femur', x, F + .06, -.95, .75, a, 1.5, BONE); put(BOX, 388.35, F + .42, -.95, .22, .3, .02, [.75, .72, .6], 8, ROT(.3), .01);
  { const x = 364.4; box(x - .08, x + .08, F, F + 1.35, -1.7, -1.55, COL.iron, 4, .02); box(x - .34, x + .34, F + 1.3, F + 1.95, -1.85, -1.4, [.42, .06, .05], 4, .12); box(x - .2, x + .2, F + 1.72, F + 1.8, -1.42, -1.37, [.02, .015, .01], 0, .01); box(x - .1, x + .1, F + 1.42, F + 1.76, -1.39, -1.36, [.8, .76, .62], 8, .005); put(CYL, x, F + .05, -1.62, .7, .1, .7, COL.iron, 4, I, .8); }
  if (A.ids.waitsign !== undefined) { const x = 379.4, y = F + 2.55; put(A.ids.waitsign, x, y, -2.2, 1.35, 1.35, 1.35, [1.25, 1.2, 1.1], 10, I, 0, .3); box(x - 1.95, x + 1.95, y - .1, y, -2.35, -2.08, COL.wood, 6, .03); box(x - 1.95, x + 1.95, y + 1.35, y + 1.47, -2.35, -2.08, COL.wood, 6, .03); for (const s of [-1.6, 1.6]) { box(x + s - .02, x + s + .02, y + 1.45, -16.5, -2.24, -2.2, COL.iron, 4, .005); candles(x + s * 1.35, F + 2.2, -2.9, 2, false); } lamp(x, y + 1.9, -.6, 4.5, .9); }
  for (const x of [369.8, 395.8]) { box(x - .25, x + .25, F, F + 1.1, -2.2, -1.75, tint(ST, .1), 12, .06); box(x - .34, x + .34, F + 1.1, F + 1.24, -2.3, -1.65, LIT, 1, .03); candles(x, F + 1.24, -1.95, 3); }

  // ---- the way to the chain: the back of the hall behind the safe, the alcove at the far end
  for (const x of [409.5, 416.5]) { box(x - .2, x + .2, F, F + 1.4, -1.9, -1.55, tint(ST, .1), 12, .06); box(x - .3, x + .3, F + 1.4, F + 1.54, -2, -1.45, LIT, 1, .03); candles(x, F + 1.54, -1.72, 3, false); }
  { // the bricked-up alcove; the low wall in front of it is drawn from the state
    box(530, 541, -24, -20, -2.5, -2.0, [.075, .05, .04], 12, .04); box(531, 541.2, -21, -20, -2.0, 2.1, V.mul(COL.warm, .8), 12, .06); lid(530.9, 541.3, -20, -2.1, 2.3, .24, LIT); box(540, 541.2, F, -21, -2.0, 2.1, V.mul(COL.warm, .7), 12, .06);
    for (let j = 0; j < 9; j++) for (let i = 0; i < 3; i++) { const z = -1.9 + i * .5 + (j % 2) * .25; box(539.78, 540.02, F + j * .333 + .015, F + (j + 1) * .333 - .015, z, z + .47, tint(BRICK, .25), 1, .025); }
    for (let x = 531.6; x < 539.5; x += 2.6) k.seg([x, -21, -1.9], [x + rr(-.3, .3), -21.8, -1.9], .05, .02, COL.bark, 6);
    lamp(537.6, -21.5, 1.2, 4.4, .8); }

  // ---- the way out: a shaft with three galleries, and a door
  { box(505, 524.2, -20.2, 2, -4.6, -4, V.mul(COL.warm, .6), 12, .06); box(505, 524.2, F, -20.2, -4.6, -4, V.mul(COL.warm, .5), 12, .05);
    for (let y = -20; y < -4; y += 5.4) box(505, 524.2, y, y + .26, -4.1, -3.7, V.mul(ST, .9), 1, .05);
    box(524, 545, -20.2, 4, -4, FACE, WALL, 12, .06); box(524, 545, -20.3, -20, FACE - .5, FACE + .2, V.mul(LIT, .8), 1, .05); box(541, 560, -34, -20.2, -4, FACE, V.mul(DK, .9), 12, .06);
    box(505, 524.2, -3.2, 6, -4, FACE - .2, V.mul(DK, .75), 12, .06);
    for (const [x0, x1, y] of [[516, 519.5, -18.6], [509.5, 513, -13.2], [516, 522, -7.8]]) {
      lid(x0, x1, y, -1.6, 1.3, .3, PALE); box(x0 + .12, x1 - .12, y - .52, y - .28, -2.4, .9, tint(ST, .1), 1, .06);
      for (let x = x0 + .5; x < x1; x += (x1 - x0 - 1) / 2) { box(x - .22, x + .22, y - 1.0, y - .5, -4.1, -.2, tint(ST, .12), 1, .08); box(x - .2, x + .2, y - 1.55, y - 1.0, -4.1, -2.2, V.mul(ST, .8), 1, .1); }
      candles(x0 + .45, y, -1.25, 2, false); lamp((x0 + x1) / 2, y + 1.6, .6, 5.2, .8);
    }
    // Those who were never carried further lie in the walls of the shaft, behind little arches.
    for (const [x, y, what] of [[507.6, -17.4, 'coffin'], [522.2, -15.9, 'skulls'], [507.4, -10.6, 'skulls'], [521.6, -11.2, 'coffin'], [508, -5.9, 'coffin']]) {
      box(x - .95, x + .95, y, y + 1.3, -4.02, -3.92, [.028, .022, .02], 0, .04); k.arch(x, 1.9, y + 1.25, .5, -3.9, .26, .24, LIT, 7); box(x - 1.15, x + 1.15, y - .18, y, -4.05, -3.55, LIT, 1, .04);
      for (const s of [-1, 1]) box(x + s * 1.02 - .13, x + s * 1.02 + .13, y, y + 1.3, -4.05, -3.78, tint(ST, .15), 1, .05);
      if (what === 'coffin') { if (!k.model('coffin', x, y, -3.86, .62, PI / 2, 0, [.95, .85, .75])) box(x - .6, x + .6, y, y + .5, -4, -3.7, COL.wood, 6, .1); candles(x + .72, y, -3.68, 1, false); }
      else { for (const [dx, h] of [[-.5, 0], [.05, 0], [.55, 0], [-.22, .34]]) k.model('skull', x + dx, y + h, -3.74, .42, rr(-.5, .5), rr(-.2, .2), [.82, .77, .68]); candles(x - .8, y, -3.66, 1, false); }
    }
    for (const x of [505.5, 523.7]) for (let y = -20; y < -4; y += 1.35) box(x - .45, x + .45, y + .02, y + 1.32, -4.1, -3.45 - (Math.round(y * 2) % 2) * .12, tint(ST, .14), 1, .09);
    for (const [x, n] of [[511.2, 9], [518.6, 14], [522.6, 7]]) for (let i = 0; i < n; i++) put(TOR, x + Math.sin(i * .5) * .03, -3.4 - i * .18, -3, .14, .4, .2, [.12, .12, .14], 4, Q.mul(YAW(i % 2 * PI / 2), Q.axis(1, 0, 0, PI / 2)), .16);
    const x = 520, y = -7.8, z = -1.7; // the door: planks, iron, a light under it, the name of what lies behind
    box(x - 2.3, x + 2.3, y, y + 4.6, -4, z - .35, V.mul(COL.warm, .8), 12, .06); box(x - 1.1, x + 1.1, y, y + 2.4, z - .36, z - .3, [.03, .02, .015], 0, .02);
    for (let i = 0; i < 6; i++) box(x - 1.08 + i * .36, x - 1.08 + (i + 1) * .36 - .03, y + .09, y + 2.42, z - .3, z - .18 + rr(-.015, .015), tint(COL.wood, .22), 6, .025);
    for (const h of [.55, 1.85]) box(x - 1.08, x + 1.08, y + h, y + h + .11, z - .2, z - .13, COL.iron, 4, .01); put(TOR, x + .62, y + 1.15, z - .1, .26, .5, .26, [.5, .4, .2], 4, Q.axis(1, 0, 0, PI / 2), .18);
    box(x - 1.0, x + 1.0, y + .015, y + .075, z - .3, z - .14, [1, .45, .12], 5, .005, undefined, 1.1);
    for (const s of [-1, 1]) { for (let h = 0; h < 2.4; h += .6) box(x + s * 1.3 - .22, x + s * 1.3 + .22, y + h + .01, y + h + .59, z - .4, z + .02, tint(LIT, .12), 1, .06); candles(x + s * 1.9, y, z + .35, 3, false); lamp(x + s * 1.6, y + 1.5, z + 1.4, 4.4, .9); }
    k.arch(x, 2.2, y + 2.4, 1.0, z - .14, .36, .34, LIT, 9);
    if (A.ids.door !== undefined) { put(A.ids.door, x, y + 3.42, z - .08, .95, .95, .95, [1.3, 1.2, 1.05], 10, I, 0, .22); for (const s of [-1.5, 1.5]) box(x + s - .02, x + s + .02, y + 4.3, -3.2, z - .1, z - .06, COL.iron, 4, .005); lamp(x, y + 4.4, z + 1.6, 3.6, .8); }
    // The grave of the one with a shoe stands before the shaft's left wall; behind it the masonry goes up into the dark.
    box(500, 505, -14, 4, -4, FACE - .3, V.mul(COL.warm, .6), 12, .06); }

  // ---- what closes it all off: the ceiling, the rock above, the last dark behind everything
  box(sx1 + STEP, 505, -14, -12, -6, FACE, V.mul(COL.warm, .7), 12, .08); box(sx1, sx1 + STEP, -14, -12, -6, RECESS, V.mul(COL.warm, .7), 12, .08); lid(sx1 + STEP, 505, -13.9, FACE - .4, FACE + .1, .3, V.mul(LIT, .7)); box(400, 505, -12, -3, -7, FACE - .3, V.mul(DK, .7), 12, .06);
  for (let x = 364; x < 504; x += rr(3, 6)) if (x < 465 || x > 483) box(x - .3, x + .3, -14.8, -13.9, FACE - .8, FACE - .1, tint(ST, .15), 1, .08);
  box(340, 560, -40, -5, -14.8, -14.4, [.012, .016, .028], 0, .01);
  if (level.WEIGHTS) { closet(level.WEIGHTS.closet, -18.2, V.mul(COL.warm, .72)); rack(level.WEIGHTS.ledge); } // last, so that the dice above fall as before
  return { flames, lamps };

  // The closet's room and what carries the sill before it (WEIGHTS).
  function closet({ x0, x1, y0, y1 }, low, tone) {
    box(x0, x1 - .05, low + .3, y0 - .06, -3.2, 2.3, tone, 12, .08); box(x0, x1 - .05, y1, -13.9, -3.2, 2.3, tone, 12, .06); // under its floor and over it
    box(x0, x1, y0, y1, -1.7, -1.35, V.mul(COL.warm, .55), 12, .04); lid(x0, x1, y0 + .005, -1.4, 2.35, .14, PALE);
    for (let y = y0; y < y1 - .1; y += .55) box(x0 - .14, x0 + .1, y + .02, Math.min(y + .55, y1) - .02, -1.4, 2.42, tint(LIT, .12), 1, .05); // the left jamb
    for (let x = x0 - .1; x < x1 - .1; x += .72) box(x + .02, Math.min(x + .72, x1) - .02, y1 - .02, y1 + .2, 2.0, 2.46, tint(LIT, .12), 1, .05);
    for (let i = 0; i < 9; i++) box(x0 + .25 + i * .4, x0 + .27 + i * .4, y0, y0 + rr(.4, 1.2), -1.36, -1.33, [.04, .03, .028], 0, .004); // damp
    lamp(x0 + 2.6, y1 - .5, .9, 3.4, .75);
    // The sill: a stone tongue out of the wall, its far end on a chain.
    lid(x1, x1 + 3.6, y0, -1.0, 1.25, .3, PALE); box(x1 - .1, x1 + .9, y0 - .62, y0 - .3, -.9, 1.0, tint(ST, .1), 1, .1);
    for (let y = y0 + .1; y < -13.9; y += .17) put(TOR, x1 + 3.3, y, -.85, .14, .4, .2, [.14, .14, .16], 4, Q.mul(YAW(Math.round(y / .17) % 2 * PI / 2), Q.axis(1, 0, 0, PI / 2)), .16);
    box(x1 + 3.2, x1 + 3.4, y0 - .12, y0 + .02, -1.05, -.75, COL.iron, 4, .02);
  }
  // The coffin rack right of the ring `hall`: iron uprights behind the play plane, coffins on the lower boards, and the
  // top board reaching forward under the one that comes out.
  function rack(L) {
    const a = L.x1 - .25, b = L.x1 + 2.6;
    for (const x of [a, b]) { box(x - .07, x + .07, F, -16.2, -1.72, -1.54, COL.iron, 4, .02); box(x - .2, x + .2, F, F + .14, -1.8, -1.4, COL.iron, 4, .03); k.seg([x, L.y - 1.5, -1.6], [x, L.y - .7, .1], .09, .09, COL.iron, 4); }
    for (const y of [F + 1.15, F + 3.15]) box(a - .15, b + .25, y - .14, y, -1.75, -.62, COL.wood, 6, .03);
    box(a - .15, b + .25, L.y - .71, L.y - .57, -1.75, .42, COL.wood, 6, .03);
    for (const [y, dx] of [[F, .05], [F + 1.15, -.05], [F + 3.15, .1]]) { if (!k.model('coffin', L.x1 + 1.3 + dx, y, -1.2, .9, 0, 0, [.95, .85, .75])) box(a, b, y, y + .55, -1.6, -.75, COL.wood, 6, .1); }
    box(a - .2, b + .3, -16.2, -16.02, -1.8, -1.4, COL.wood, 6, .03); candles(b - .1, -16.02, -1.6, 2, false); lamp(L.x0 + 2.2, -16.4, 1.6, 4.2, .8);
  }
}
