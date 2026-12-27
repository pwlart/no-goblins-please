// Dresses the rules' solids: everything that stands still. Tops and fronts follow the level exactly; what lies behind is free.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { COL } from '../render/kit.js';
import { works } from '../sim/levels/works.js'; // indoors: it neither rains nor splashes there
import { buildBelow, belongs } from './below.js';
import { carve } from './deep.js';

const PI = Math.PI, FRONT = 2.9, ROT = a => Q.axis(0, 0, 1, a);
export const LIT = [.29, .28, .255]; // walkable top edges are the palest stone
export const WARM = [1.7, .68, .17];
export const GRATES = [148.8, 161.2, 186]; // holes in the roof of the sunken graves, 2.5 wide; the moon falls through them
const HOLE = 1.25, COLD = [.092, .148, .172];
// The shaft cut down through the tower for the coffin that sinks, and the holes in its walls the ride passes: a bath, a
// candle at its evening toilet, a man and his last wall (furnished in vault.js).
export const SHAFT = { x0: 357, x1: 361 };
// Masonry before the play plane right beside the shaft would hide him on the coffin: the camera looks past him to where he
// is heading. So the first STEP beside it, on both sides, stands back behind him, and the niches start beyond that.
export const STEP = 1.5, RECESS = -.5;
export const NICHES = { bath: { x0: 351.9, x1: 355.2, y0: 12.4, y1: 15.3 }, brush: { x0: 362.8, x1: 366, y0: 3, y1: 5.9 }, mason: { x0: 351.9, x1: 355.2, y0: -8.6, y1: -5.7 } };
// How much of the sky reaches him: the shaft and the vault under the tower are closed, so the rain (seen and heard) goes as
// he sinks below the tower's top and comes back as he rides up. 1 everywhere else. marks: the level's MARKS.
export const openSky = (marks, p) => marks === works.MARKS ? 0 : !marks.vault ? 1 : p.y < -12 || p.y > 40 ? 0 : p.x > 345 ? Math.max(0, Math.min(1, (p.y - 19) / 3)) : 1; // and none of it in a stretch below
// A face of masonry with holes in it: full width between them, two pieces beside each. The holes must not share a height.
export function holed(box, x0, x1, y0, y1, z0, z1, holes, c, mat = 12) {
  let at = y0; for (const h of [...holes].sort((a, b) => a.y0 - b.y0)) { if (h.y0 > at) box(x0, x1, at, h.y0, z0, z1, c, mat, .05); if (h.x0 > x0) box(x0, h.x0, h.y0, h.y1, z0, z1, c, mat, .05); if (x1 > h.x1) box(h.x1, x1, h.y0, h.y1, z0, z1, c, mat, .05); at = h.y1; }
  if (y1 > at) box(x0, x1, at, y1, z0, z1, c, mat, .05);
}

const pitsOf = level => (level.BELOW || []).flatMap(b => b.pit ? [b.pit] : []);

export function buildWorld(k, A, level) {
  const { SOLIDS, SPIKES, MARKS, CRUMBLES, LIFTS } = level;
  const { put, rr, R, tint, tilt } = k, flames = [], lamps = []; let hollow = null; const ST = COL.stone, DK = V.mul(ST, .55);
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .06, q, em) => put(BOX, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, mat, q, bev, em);
  const candles = (x, y, z, n = 3, lamp = true) => { const f = k.candles(x, y, z, n); flames.push(...f); if (lamp) lamps.push({ x: x + .1, y: y + .45, z: z + .45, r: 5.5, c: WARM }); };
  const glow = (x0, x1, y0, y1, z, e = 1.6) => box(x0, x1, y0, y1, z - .05, z, [1, .41, .09], 5, .01, undefined, e * .55);

  // ---- ground
  // A row of slabs with a pale worn edge; it carries the walkable height of every built thing.
  const lid = (x0, x1, y, z0, z1, h = .26, c = LIT) => { for (let x = x0; x < x1 - .05;) { let w = rr(1.1, 2); if (x1 - x - w < .8) w = x1 - x; box(x, x + w, y - h, y, z0, z1, tint(c, .10), 1, .03); x += w; } };
  function ground(x0, x1, y, { front = true, deep = 6 } = {}) {
    k.paving(x0, x1, y, -2.2, FRONT); lid(x0, x1, y + .005, FRONT - .42, FRONT + .04, .30, V.mul(LIT, .82));
    box(x0 + .03, x1 - .03, y - deep, y - .35, -2.1, FRONT - .15, DK, 12, .05);
    if (front) { box(x0 + 1.4, x1 - 1.4, y - deep, y - .72, FRONT - .2, 8, V.mul(COL.earth, .5), 2, .3); for (let x = x0 + 1.8; x < x1 - 1.7; x += rr(.9, 2.6)) { if (R() < .6) put(R() < .5 ? SPH : BOX, x, y - .82, rr(3.3, 4), rr(.5, 1.8), rr(.25, .7), rr(.5, .9), V.mul(ST, .30), 1, tilt(.35), .1); if (R() < .8) k.tuft(x + rr(-.3, .3), y - .72, rr(3.2, 4.2), rr(.35, .7), [.05, .075, .03]); } }
  }
  function back(x0, x1, y, far = -16) { // the cemetery behind the path
    box(x0, x1, y - 13, y - .02, -3.1, -2.25, V.mul(ST, .7), 12, .08); box(x0, x1, y - 2, y + .1, far, -2.6, COL.earth, 2, .1); k.kerb(x0, x1, y, -2.4, .34);
    k.grass(x0, x1, y + .1, -7, -2.7, (x1 - x0) * 4.4, .28, .7); k.grass(x0, x1, y + .1, -13, -7, (x1 - x0) * 2, .5, .9); k.grass(x0, x1, y, -2.15, -1.95, (x1 - x0) * 1.1, .14, .3);
  }
  for (const [a, b, y] of [[-24, 137, 0], [199, 326, 3]]) back(a, b, y);
  for (const s of SOLIDS) if (s.kind === 'earth' && !belongs(level, s)) ground(s.x0 === -7 ? -24 : s.x0, s.x1, s.y1);
  const below = y => y < (MARKS.vault?.y ?? -Infinity); // what lies in the vault is dressed by vault.js
  const dug = pitsOf(level);
  for (const p of [...SPIKES, ...dug].sort((a, b) => a.x0 - b.x0)) { if (below(p.y)) continue; // pits are open graves
    // A pit that leads into a stretch gets neither stakes nor lamp (below.js dresses it); it draws the same numbers, so that
    // nothing built after it changes.
    if (dug.includes(p)) { for (let i = 3 * Math.round((p.x1 - p.x0) / .42); i > 0; i--) { rr(.8, 1.02); tilt(.09); } rr(.3, .7); rr(-.8, .8); rr(-.4, .4); box(p.x0, p.x1, p.y - 1, p.y - .02, -2.3, FRONT, V.mul(COL.earth, .6), 2, .1); continue; }
    const w = p.x1 - p.x0; box(p.x0, p.x1, p.y - 1, p.y - .02, -2.3, FRONT, V.mul(COL.earth, .6), 2, .1); const n = Math.round(w / .42);
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const h = rr(.8, 1.02); put(CYL, p.x0 + (i + .5 + (j % 2) * .3 - .15) * w / n, p.y + h / 2, -1.1 + j * 1.2, .16, h, .16, [.42, .43, .46], 4, tilt(.09), 0); }
    k.model('skull', p.x0 + w * rr(.3, .7), p.y, 1.7, .5, rr(-.8, .8), rr(-.4, .4), [.8, .75, .7]); k.model('femur', p.x0 + w * .5, p.y + .05, -1.8, .8, 1, 1.3);
    lamps.push({ x: (p.x0 + p.x1) / 2, y: p.y + 1.4, z: 1.6, r: 4.6, c: [.55, .16, .08] }); // a dull red from below says: not here
  }

  // ---- built things
  function tomb(x0, x1, y0, y1) {
    const w = x1 - x0, n = Math.max(2, Math.round(w / .95)); box(x0 - .02, x1 + .02, y0, y0 + .22, -1.25, 1.2, tint(ST, .1)); box(x0 + .14, x1 - .14, y0 + .2, y1 - .24, -1.1, .98, COL.warm, 12, .05);
    lid(x0, x1, y1, -1.35, 1.28, .27); for (let i = 0; i < n; i++) { const a = x0 + .24 + i * (w - .48) / n, b = a + (w - .48) / n; box(a + .06, b - .06, y0 + .34, y1 - .38, .96, 1.03, V.mul(ST, .55), 1, .05); box(a + .16, b - .16, y0 + .44, y1 - .48, 1.0, 1.06, V.mul(ST, 1.05), 1, .06); }
    if (y1 - y0 > 1.5) k.ivy(x0 + .3, y0, 1.1, .7, (y1 - y0) * .7, 6); k.tuft(x0 - .1, y0, 1.1, .4); k.tuft(x1 + .1, y0, 1.2, .35);
  }
  function lancet(x, y, z, w, h, lit = 1.7) { // a narrow pointed window with light behind it
    // The round head of the light (the CYL) stands clear of the wall's face (z - .05 in both towers), or the two flicker.
    box(x - w / 2, x + w / 2, y, y + h, z - .3, z - .06, [.02, .02, .022], 0, .01); glow(x - w / 2 + .05, x + w / 2 - .05, y + .05, y + h * .98, z - .04, lit);
    put(CYL, x, y + h, z - .095, w * .98, .1, w * .98, [1, .41, .09], 5, Q.axis(1, 0, 0, PI / 2), 1, lit * .55); box(x - .025, x + .025, y, y + h + w * .45, z - .04, z + .03, COL.iron, 4, .01); box(x - w / 2, x + w / 2, y + h * .5, y + h * .5 + .05, z - .04, z + .03, COL.iron, 4, .01);
    k.arch(x, w, y + h, w * .85, z + .02, .15, .22, LIT, 4); for (const s of [-1, 1]) box(x + s * (w / 2 + .075) - .075, x + s * (w / 2 + .075) + .075, y, y + h, z - .1, z + .13, tint(LIT, .1), 1, .03); box(x - w / 2 - .2, x + w / 2 + .2, y - .14, y, z - .1, z + .2, LIT, 1, .03);
  }
  function crypt(x0, x1, y0, y1, big) { // a mausoleum with a flat roof one can stand on; big: the one that is hollow
    const windows = draw => { const a = k.list.length; draw(); if (big) for (const p of k.list.slice(a)) p.front = true; }; // these go with its front, whole
    const w = x1 - x0, n = Math.max(1, Math.round(w / 2.4)), z = .75; box(x0 + .1, x1 - .1, y0, y1 - .5, -4.2, z, COL.warm, 12, .06); box(x0 - .02, x1 + .02, y0, y0 + .5, -4.2, z + .3, tint(ST, .1), 12, .08);
    lid(x0, x1, y1, -4.3, z + .55, .30); box(x0 + .06, x1 - .06, y1 - .62, y1 - .28, -4.2, z + .34, tint(COL.warm, .1), 1, .05); for (let x = x0 + .35; x < x1 - .2; x += .42) box(x - .1, x + .1, y1 - .82, y1 - .6, z, z + .26, LIT, 1, .03); // cornice with little teeth
    for (let i = 0; i <= n; i++) { const x = x0 + .32 + i * (w - .64) / n; box(x - .22, x + .22, y0 + .5, y1 - .8, z - .1, z + .20, tint(ST, .12), 12, .05); box(x - .30, x + .30, y0 + .5, y0 + .85, z - .1, z + .28, ST); box(x - .30, x + .30, y1 - 1.05, y1 - .8, z - .1, z + .28, LIT); }
    for (let i = 0; i < n; i++) { const x = x0 + .32 + (i + .5) * (w - .64) / n; if (n > 1 && i === 1) { windows(() => { box(x - .62, x + .62, y0 + .5, y0 + 3.1, z - .2, z + .02, [.02, .018, .016], 0, .02); k.arch(x, 1.24, y0 + 3.1, 1.1, z + .06, .24, .34, LIT, 5); for (let b = -2; b < 3; b++) box(x + b * .24 - .03, x + b * .24 + .03, y0 + .5, y0 + 3.7, z - .02, z + .04, COL.iron, 4, .01); }); lancet(x, y0 + 5.4, z, .7, 1.1); } else windows(() => lancet(x, y0 + (y1 - y0) * .36, z, n > 1 ? .8 : 1, (y1 - y0) * (n > 1 ? .28 : .24))); }
    k.ivy(x1 - .3, y0 + .3, z + .3, .8, (y1 - y0) * .75, 14); k.ivy(x0 + .4, y1 - 1.7, z + .25, .7, 1.2, 6); lamps.push({ x: (x0 + x1) / 2, y: y0 + 1.7, z: 2.3, r: 6.5, c: V.mul(WARM, .9) });
    if (w > 5) { for (const s of [.16, .84]) k.model('celtic', x0 + w * s, y1, -3.5, 2.1, s - .5, .05 - s * .1); return; }
    // Behind the walkable edge: a gable, so it still looks like a house of the dead.
    for (const s of [-1, 1]) put(BOX, (x0 + x1) / 2 + s * w * .24, y1 + w * .15, -3.6, w * .56, .26, 1.1, tint(COL.warm, .1), 1, ROT(-s * .52)); box(x0 + w * .22, x1 - w * .22, y1 - .1, y1 + w * .20, -3.9, -3.3, V.mul(ST, .8), 12); k.model('celtic', (x0 + x1) / 2, y1 + w * .28, -3.6, 1.2 + w * .1);
  }
  function pier(x0, x1, y0, y1) { box(x0 + .05, x1 - .05, y0, y1 - .22, -1.3, 1.05, ST, 12, .06); lid(x0, x1, y1, -1.45, 1.2, .28); box(x0 - .02, x1 + .02, y0, y0 + .35, -1.4, 1.25, tint(ST, .1)); for (let i = 0; i < (y1 - y0) * 1.2; i++) { const y = y0 + .5 + R() * (y1 - y0 - 1), x = rr(x0 + .3, x1 - .3); box(x - rr(.2, .4), x + rr(.2, .4), y, y + rr(.2, .34), .95, 1.09, tint(COL.warm, .2), 1, .05); } k.ivy(x0 + .2, y0 + .2, 1.1, .7, (y1 - y0) * .8, 9); }
  function shelf(x0, x1, y, foot, c = LIT) { // a one-way slab on corbels, held by a pillar behind the path
    lid(x0, x1, y, -1.15, 1.0, .27, c); box(x0 + .25, x1 - .25, y - .5, y - .26, -1.6, .55, tint(ST, .1), 1, .06); const x = (x0 + x1) / 2, w = Math.min(1.1, (x1 - x0) * .4);
    box(x - w / 2, x + w / 2, foot, y - .45, -2.05, -1.25, V.mul(ST, .8), 12, .06); box(x - w * .75, x + w * .75, y - .85, y - .45, -2.1, -.9, tint(ST, .1)); box(x - w * .7, x + w * .7, foot, foot + .4, -2.2, -1.1, ST); k.ivy(x + w * .3, foot + .4, -1.15, .7, (y - foot) * .55, 8); k.ivy(x0 + .3, y - .7, .8, .5, .3, 3);
  }
  for (const s of SOLIDS) {
    if (s.low || s.hid || belongs(level, s)) continue; // breakable: finds.js draws it from the state; a stretch below is below.js; hid: the secrets'
    const { x0, x1, y0, y1 } = s; if (s.kind === 'tomb') tomb(x0, x1, y0, y1); else if (s.kind === 'crypt' && !s.secret) { const from = k.list.length; crypt(x0, x1, y0, y1, s.hollow); if (s.hollow) hollow = carve(k.list, from, level.DEEP.tomb); } // its front: view/deep.js draws it
    else if (s.kind === 'ledge') { if (!(x0 > MARKS.vault?.x)) shelf(x0, x1, y1, x0 > 230 ? 3 : 0); } else if (s.kind === 'stone' && y0 > -5) pier(x0, x1, y0, y1);
    else if (s.kind === 'stone') { if (x0 < 136) { ground(x0, x1, y1, { front: false, deep: 8 }); box(x0, x1, y1 - 6, y1 - .5, FRONT - .1, 4.4, DK, 12); } else ground(x0, x1, y1, { front: x0 > 219, deep: 7 }); }
  }

  // ---- A: his own grave, the lychgate
  box(-24, -7.1, -.5, 2.6, -1.6, 1.4, ST, 12, .08); lid(-24, -7.05, 2.75, -1.8, 1.6, .3); k.model('celtic', -8.1, 2.7, -.4, 2.4, .2); k.ivy(-7.6, .1, 1.4, .8, 2.2, 14); // the cemetery wall
  if (A.has('klapper')) { put(A.ids.klapper, 2.1, -.05, -1.72, 2.05, 2.2, 2.05, [1.05, 1.03, .98], 10, Q.mul(ROT(.04), Q.axis(0, 1, 0, .10)), 0, .16); box(1.05, 3.15, -.1, .16, -2.1, -1.35, ST); for (const s of [-1, 1]) put(BOX, 2.02 + s * .45, 2.42 - s * .03, -1.72, 1.06, .2, .42, LIT, 1, ROT(-s * .42 + .04), .05); put(BOX, 2.0, 2.28, -1.74, 1.5, .28, .22, ST, 1, ROT(.04), .05); } candles(3.45, .02, -1.6, 3); candles(-1.3, .02, -1.65, 2, false);
  for (let i = 0; i < 16; i++) put(SPH, rr(-1.6, 1.9), .02, rr(-1.95, -1.5), rr(.2, .55), rr(.16, .4), rr(.2, .5), COL.earth, 2, tilt(.3), 0); // freshly dug
  const LG = MARKS.gargoyle?.x; if (MARKS.gargoyle) { if (!k.model('lychgate', LG, 0, -1.75, 5.9, .06, 0, [1.25, 1.2, 1.1])) { for (const s of [-1, 1]) box(LG + s * 1.9 - .35, LG + s * 1.9 + .35, 0, 3.4, -2.2, -1.4, ST, 12); k.arch(LG, 3, 3.2, 1.6, -1.8, .5, .8, ST); }
  candles(LG + 1.95, .55, -1.05, 2); }

  // ---- C: the arcade that carries the tea room, and the blank wall in front of it
  const [sx0, sx1] = [118, 125]; for (const x of [111.7, 114.8, sx0 + .4, 121.5, sx1 - .4]) { box(x - .42, x + .42, 0, x < 118 ? 8 : 7.7, -2.3, -1.45, V.mul(COL.warm, .85), 12, .06); box(x - .6, x + .6, 0, .6, -2.4, -1.3, ST); box(x - .56, x + .56, 5.2, 5.5, -2.4, -1.35, LIT); k.ivy(x, .4, -1.4, .7, 5, 12); }
  for (const [x, w] of [[113.25, 2.3], [116.6, 2.7], [119.95, 2.3], [123.05, 2.3]]) k.arch(x, w, 5.5, 1.8, -1.85, .42, .85, ST); box(111.2, sx0, 7.65, 8.15, -2.3, -1.3, ST, 12); box(111.2, 118, 8.1, 12.8, -2.3, -1.42, [.33, .315, .285], 12, .05); lid(111, 118, 13.05, -2.5, -1.2, .3); k.ivy(111.6, 8.3, -1.3, .8, 4.2, 14); k.ivy(112.6, 12.6, -1.3, 1.1, .5, 6);
  box(sx0, sx1, 7.6, 8.14, -2.6, 1.05, ST, 12, .05); lid(sx0, sx1, 8.4, -2.6, 1.15, .28); box(sx0, sx1, 12.8, 13.5, -2.6, 1.05, ST, 12, .05); lid(sx0 - .1, sx1 + .1, 13.8, -2.7, 1.3, .32); box(sx1 - 1, sx1, 8.3, 12.85, -2.6, 1.05, COL.warm, 12, .05); box(sx0, sx1 - .9, 8.3, 12.85, -3.2, -2.5, [.34, .24, .20], 12, .05); // warm plaster inside
  box(118.9, 123.9, 9.35, 9.45, -2.52, -2.42, COL.wood, 6); for (const x of [119.4, 120.1, 123.4]) { box(x - .2, x + .2, 10.2, 10.85, -2.52, -2.44, [.36, .22, .08], 4, .03); box(x - .13, x + .13, 10.27, 10.78, -2.46, -2.41, [.05, .045, .04], 8, .02); } // portraits of nobody

  // ---- D: the sunken graves
  const D0 = 136, D1 = 199, F = -6, C = -1.5; const holes = [...GRATES.map(x => [x - HOLE, x + HOLE]), [D1, D1]]; let from = D0;
  for (const [a, b] of holes) { box(from, a, C, 1.2, -4.8, FRONT, V.mul(COLD, .9), 12, .03); box(from, a, .4, 1.25, -4.1, -2.6, COL.earth, 2, .1); from = b; if (a === D1) break; box(a, b, C, 1.2, -4.8, -4.1, V.mul(COLD, .9), 12, .03); box(a, b, C, 1.2, 1.0, FRONT, V.mul(COLD, .9), 12, .03);
    for (let i = 1; i < 6; i++) box(a + i * (b - a) / 6 - .04, a + i * (b - a) / 6 + .04, C + .02, C + .10, -4.1, 1.0, COL.iron, 4, .02); for (const z of [-2.8, -1.5, -.2]) box(a, b, C + .06, C + .14, z - .04, z + .04, COL.iron, 4, .02);
    for (const s of [a, b]) { box(s - .16, s + .16, C - .10, C + .2, -4.2, 1.1, V.mul(LIT, .9), 1, .05); k.ivy(s, C - .5, rr(-2.5, -1), .5, .6, 7); } box(a, b, C - .10, C + .2, .92, 1.2, V.mul(LIT, .9), 1, .05); k.grass((a + b) / 2 - 1.8, (a + b) / 2 + .4, F, -1.7, .8, 16, .16, .34); } for (let x = D0; x < D1; x += rr(1, 1.9)) box(x, Math.min(D1, x + rr(.9, 1.8)), C - .04, C + .42, FRONT - .12, FRONT + .08, tint(ST, .2), 1, .07); lid(D0, D1, 1.22, FRONT - .5, FRONT + .1, .3, V.mul(LIT, .7));
  box(D0 - 3, D1 + 1, F - 7, 0, -5.4, -4.5, COLD, 12, .05); box(136, 199, .4, 1.25, -16, -4.1, COL.earth, 2, .1); k.grass(137, 198, 1.2, -9, -4.2, 160, .3, .7); k.grass(137, 198, 1.2, 1.1, 2.4, 80, .3, .6); for (let x = 139; x < 197; x += rr(2, 4)) { if (GRATES.some(g => Math.abs(x - g) < 2)) continue; if (!(R() < .5 && k.model(R() < .6 ? 'grave_a' : 'celtic', x, 1.15, rr(-6, -2), rr(1.3, 2.1), rr(-.4, .4), rr(-.15, .15)))) k.grave(x, 1.2, rr(-6, -2), rr(1, 1.5)); }
  for (let x = 139.5; x < D1; x += 6.2) { // piers and vault ribs
    if (x > 169.6 && x < 196.2) { box(x - .28, x + .28, C - .35, C + .05, -4.6, 1.8, ST, 12, .08); continue; }
    box(x - .5, x + .5, F, C, -4.6, -3.2, V.mul(COLD, 1.25), 12, .07); box(x - .68, x + .68, F, F + .5, -4.7, -3.0, ST); box(x - .64, x + .64, C - .75, C - .4, -4.7, -3.0, LIT); box(x - .32, x + .32, C - .38, C + .05, -4.6, 1.8, ST, 12, .08);
  }
  const niche = (x, y, w, h, z, what) => { box(x - w / 2, x + w / 2, y, y + h, z - .8, z + .03, [.028, .024, .02], 0, .03); box(x - w / 2 - .14, x + w / 2 + .14, y - .16, y, z - .2, z + .28, LIT, 1, .04); k.arch(x, w, y + h * .62, h * .38, z + .06, .2, .26, ST, 5); for (const s of [-1, 1]) box(x + s * (w / 2 + .1) - .1, x + s * (w / 2 + .1) + .1, y, y + h * .64, z - .06, z + .19, ST, 1, .03); what(x, y, z + .2); };
  const inside = [(x, y, z) => k.model('skull', x, y, z, .55, rr(-.5, .5), rr(-.2, .2), [.8, .74, .66]), (x, y, z) => { for (let i = 0; i < 5; i++) k.model('femur', x - .5 + i * .22, y + .02, z - .1, .9, R() * 3, rr(-.2, .2), [.8, .75, .68]); }, (x, y, z) => k.model('ribcage', x, y, z, .8, rr(-.4, .4), 0, [.75, .7, .62])];
  for (let i = 0, x = 142.6; x < 198.5; x += 3.1, i++) if ((x < 169 || x > 197) && Math.abs(x - 166.5) > 1.6) { niche(x, F + 1.2, 1.4, 1.7, -4.45, inside[i % 3]); if (i % 4 === 1) candles(x + .5, F + 1.2, -4.2, 2); }
  for (let x = 137; x < D1; x += rr(1.6, 4)) { const l = rr(.4, 1.5), z = rr(-2.6, 1.9); let p = [x, C, z]; for (let i = 0; i < 4; i++) { const q = [p[0] + rr(-.14, .14), p[1] - l / 4, p[2] + rr(-.1, .1)]; k.seg(p, q, .07 - i * .014, .055 - i * .014, COL.bark, 6); p = q; } } // roots through the roof
  for (const x of [146, 163, 187]) k.model('coffin', x, F, -2.75, .75, .1, 0, [1.2, 1.1, 1]);
  if (MARKS.relief) { // the wall of the frieze
    const { x0, x1, y } = MARKS.relief, z = -2.32; box(x0, x1, y, C, -4.4, z, [.070, .108, .124], 12, .04); // dark field, pale frame: whatever moves in it stands out
    box(x0 - .1, x1 + .1, y, y + .55, z - .1, z + .30, tint(ST, .1), 12, .06); lid(x0 - .1, x1 + .1, y + .66, z - .1, z + .36, .14, V.mul(LIT, 1.2)); box(x0 - .1, x1 + .1, C - .68, C - .55, z - .1, z + .34, V.mul(LIT, 1.2), 1, .04); box(x0 - .1, x1 + .1, C - .55, C, z - .1, z + .28, tint(ST, .1), 1, .06);
    for (let x = x0 + .3; x < x1; x += 6.35) { box(x - .24, x + .24, y + .6, C - .5, z - .1, z + .12, V.mul(LIT, 1.1), 12, .05); box(x - .34, x + .34, C - .9, C - .55, z - .1, z + .24, LIT); }
    k.arch(x0 + .1, 1.6, y + 2.6, 1.1, z + .1, .26, .4, V.mul(LIT, 1.1), 5); for (const s of [-1, 1]) box(x0 + .1 + s * .93 - .13, x0 + .1 + s * .93 + .13, y + .6, y + 2.6, z - .1, z + .3, V.mul(LIT, 1.1), 1, .04); candles(x0 - .35, y + .66, z + .22, 3); candles(x0 + .75, y + .66, z + .22, 2, false); // a gate with candles opens the frieze
    for (let x = x0 + .8; x < x1; x += .55) put(SPH, x, C - .28, z + .28, .16, .16, .1, LIT, 1);
  }
  if (MARKS.gate && MARKS.lever) { // frame of the portcullis, with the drain below it
    const g = MARKS.gate.x; box(g - .75, g + .75, F, C, -2.95, -2.25, COL.warm, 12, .07); box(g - .8, g + .8, C - .30, C + .02, -2.6, 2.7, ST, 1, .06); box(g - .62, g + .62, F - .02, F + .025, -1.7, 2.3, [.05, .05, .055], 4, .01); for (const s of [-1, 1]) box(g + s * .68 - .07, g + s * .68 + .07, F - .05, F + .05, -1.7, 2.35, [.5, .47, .42], 1, .03);
    const l = MARKS.lever; box(l.x - .3, l.x + .3, F, F + .34, -1.25, -.65, tint(ST, .1), 1, .07); put(CYL, l.x, F + .36, -.95, .34, .34, .26, COL.iron, 4, Q.axis(1, 0, 0, PI / 2), 1);
  }

  // ---- E: the way up
  box(198.6, 234.8, -13, 2.95, -3.3, -2.5, V.mul(COL.warm, .72), 12, .06); for (const [i, [x, y]] of [[202, -6], [205.6, -6], [214, -1.5]].entries()) niche(x, y + 1.1, 1.5, 2.1, -2.45, inside[i]); candles(203.8, -6, -1.7, 4); candles(214.6, -1.5, -1.5, 3); k.ivy(200.5, -5.6, -2.3, 1, 5, 20); k.ivy(210, -6, -2.3, 1.6, 6, 24); k.ivy(218.2, -3, -2.3, 1.6, 5, 20);
  for (const l of LIFTS) { if (l.sink) continue; // gallows with pulleys; the sinking coffin hangs from the beam of the bell
    const top = l.ride ? 33 : l.high + 7.6, x = (l.x0 + l.x1) / 2, z = -1.75; if (!l.ride) { for (const s of [-1, 1]) { box(x + s * 2.3 - .16, x + s * 2.3 + .16, l.low - 1, top, z - .18, z + .18, COL.wood, 6, .03); k.seg([x + s * 2.3, top - 1.4, z], [x + s * 1.1, top - .1, z], .16, .16, COL.wood, 6); } box(x - 2.8, x + 2.8, top - .1, top + .26, z - .2, z + .2, COL.wood, 6, .03); } else box(l.x0 - 1, l.x1 + 4, top, top + .5, -.3, .3, COL.wood, 6, .04);
    for (const s of [-1, 1]) { const px = x + s * (l.x1 - l.x0) * .36; box(px - .1, px + .1, top - .06, top + .24, z - .3, .3, COL.wood, 6, .03); put(CYL, px, top - .22, 0, .62, .16, .62, [.30, .25, .2], 4, Q.axis(1, 0, 0, PI / 2), 1); put(TOR, px, top - .22, 0, .6, 1, .6, COL.iron, 4, Q.axis(1, 0, 0, PI / 2), .1); }
  }

  // ---- F: crumbling steps, the broken wall, the yard
  for (const c of CRUMBLES) { const x = (c.x0 + c.x1) / 2; box(x - .45, x + .45, 2.9, c.y1 - rr(1, 1.5), -2, -1.2, V.mul(ST, .8), 12, .08); box(x - .3, x + .22, c.y1 - 1.6, c.y1 - .75, -1.95, -1.3, V.mul(ST, .7), 1, .1, tilt(.2)); for (let i = 0; i < 5; i++) put(BOX, x + rr(-1.2, 1.2), 3.12, rr(-1.8, -1.2), rr(.2, .5), rr(.2, .4), rr(.2, .5), tint(ST, .2), 1, tilt(.6), .06); }
  for (let i = 0; i < 6; i++) box(249.6 + i * .55, 250.2 + i * .55, 3, 8.6 + [.9, 1.6, 2.1, 1.3, .7, .2][i], -2.6, -1.5, tint(V.mul(ST, .75), .1), 12, .08);
  const { x0: ya, x1: yb } = MARKS.arena || {}; if (MARKS.arena) { for (const x of [259.5, 298.5]) { const z = -2.3; box(x - .75, x + .75, 3, 9.6, z - .6, z + .6, COL.warm, 12, .07); box(x - .95, x + .95, 3, 3.6, z - .8, z + .8, ST); lid(x - 1, x + 1, 9.9, z - .9, z + .9, .32); k.model('celtic', x, 9.9, z, 1.7, 0); k.ivy(x + .5, 3.2, -1.6, .8, 5, 14); }
  for (let x = ya + 4.6; x < yb - 2; x += 5.7) { box(x - .4, x + .4, 3, 7, -3.4, -2.6, COL.warm, 12, .07); box(x - .55, x + .55, 3, 3.5, -3.5, -2.45, ST); box(x - .54, x + .54, 6.75, 7.05, -3.5, -2.5, LIT); if (x + 5.7 < yb - 1 && Math.abs(x - 279) >= 4) k.arch(x + 2.85, 4.9, 7, 2.6, -3, .5, .7, ST, 7); k.ivy(x + .2, 3.2, -2.5, .7, 3.4, 9); candles(x + rr(1, 1.4), 3.34, -2.35, 3); }
  box(ya, yb, 2.8, 3.32, -2.75, -2.2, ST, 1, .06); }

  // ---- G: the tower
  const TX0 = 327.5, TY = 22.4, sides = [[TX0, SHAFT.x0], [SHAFT.x1, 400]];
  const out = [[TX0, SHAFT.x0 - STEP], [SHAFT.x1 + STEP, 400]], beside = [[SHAFT.x0 - STEP, SHAFT.x0], [SHAFT.x1, SHAFT.x1 + STEP]];
  holed(box, TX0 + .04, out[0][1], -4, TY - .35, -7, 2.4, [NICHES.bath], V.mul(COL.warm, .82)); holed(box, out[1][0], 400, -4, TY - .35, -7, 2.4, [NICHES.brush], V.mul(COL.warm, .82));
  for (const [a, b] of beside) box(a, b, -4, TY - .35, -7, RECESS, V.mul(COL.warm, .82), 12, .05);
  for (const [a, b] of [[TX0, SHAFT.x0], [SHAFT.x1, 362]]) { k.paving(a, b, TY, -3, FRONT); lid(a, b, TY + .005, FRONT - .42, FRONT + .04, .34); }
  for (const [a, b] of sides) box(a, b, TY - .75, TY - .33, -7.1, FRONT - .1, ST, 12, .06); box(SHAFT.x0, SHAFT.x1, TY - .75, TY - .05, -4.4, -2.1, ST, 12, .06); // a stone beam carries the column over the shaft
  for (let y = 7; y < 19; y += 4.6) { for (const [a, b] of out) box(a, b, y, y + .32, -7.1, 2.62, ST, 1, .06); for (const [a, b] of beside) box(a, b, y, y + .32, -7.1, RECESS + .22, ST, 1, .06); for (let x = TX0 + 2.6; x < 346; x += 4) lancet(x, y + 1.2, 2.45, .95, 1.7, 1.5); } for (const x of [TX0 + .5, TX0 + 4.6, TX0 + 8.6, TX0 + 12.6, TX0 + 16.6]) box(x - .45, x + .45, x === TX0 + .5 ? 6.05 : 2, TY - .7, 2.3, 2.75, ST, 12, .06);
  for (let y = 4.6; y < 21; y += 4.6) lamps.push({ x: TX0 + 1.2, y: y + 2.5, z: 4.2, r: 7, c: V.mul(WARM, .8) });
  k.ivy(TX0 + .5, 6.2, 2.7, 1.2, 6, 40); // under it the door (view/office.js); 40 leaves as before, or all that is strewn after it moves
  for (let x = TX0 + .4; x < 346; x += 1.7) { box(x, x + 1.04, TY, TY + 1.15, -3.2, -2.6, tint(ST, .12), 12, .07); box(x, x + 1.72, TY, TY + .55, -3.2, -2.7, ST, 12, .05); }
  const B = MARKS.bell; if (B) { const column = (x, w) => { box(x - w / 2, x + w / 2, TY, 34, -4.2, -2.4, COL.warm, 12, .09); box(x - w * .7, x + w * .7, TY, TY + 1, -4.4, -2.1, ST, 12); box(x - w * .66, x + w * .66, 32.2, 32.8, -4.4, -2.1, LIT, 1, .07); box(x - w * .3, x + w * .3, TY + 1, 32, -2.5, -2.2, ST, 12, .06); };
  column(B.x - 6.6, 1.7); column(B.x + 6.2, 1.7); k.arch(B.x - .2, 11.1, 33, 6.6, -3.2, .95, 1.6, ST, 11); k.arch(B.x - .2, 10.36, 33, 6.26, -2.7, .4, .5, LIT, 11); for (const s of [-1, 1]) box(B.x - .2 + s * 5.42 - .3, B.x - .2 + s * 5.42 + .3, 32.62, 33.02, -3.05, -2.35, LIT, 1, .05); box(B.x - 8, 362, 40.6, 41.4, -4.6, -1.8, ST, 12); box(361.95, 366, TY - 1, 46, -4.4, 2.6, COL.warm, 12, .08); for (let y = 25; y < 40; y += 5) lancet(363.6, y, 2.65, 1, 2.2, 1.5); for (let y = 24.4; y < 40; y += 5) box(361.9, 366, y, y + .3, -4.4, 2.8, ST);
  box(B.x - 7.2, B.x + 7.2, 31.55, 32.1, -.3, .3, COL.wood, 6, .05); for (const s of [-1, 1]) { box(B.x + s * 6.6 - .3, B.x + s * 6.6 + .3, 31.1, 31.6, -2.6, .5, ST, 1, .08); k.seg([B.x + s * 3.4, 31.6, 0], [B.x + s * 6.5, 29, -2.4], .24, .24, COL.wood, 6); } candles(B.x - 5, TY, -1.9, 4); candles(B.x + 4.6, TY, -1.9, 4); candles(TX0 + 9, TY + 1.15, -2.9, 3); candles(TX0 + 2, TY + 1.15, -2.9, 3);
 }
  // ---- the cemetery behind: large pieces by hand, rows of stones between them
  const big = [ // name, x, z, height, turn, lean
    ['celtic', 2.0, -4.4, 1.6, .2, .05],    ['mausoleum', 5.6, -5.4, 5.4, .32, .03], ['tree', -4.6, -6.6, 9.5, .3, 0], ['angel', 12.6, -4.2, 3.4, -.25, 0], ['chapel', 21.5, -11, 8.5, -.35, 0], ['mausoleum', 42.5, -8, 5.6, -.2, -.04], ['celtic', 47.6, -3.7, 3.3, .2, .08], ['angel', 53, -4.6, 3.9, .3, 0],
    ['tree', 57, -9, 8.6, 0, 0], ['mausoleum', 62, -5.6, 4.8, .2, .02], ['chapel', 73.5, -12, 9.5, .4, 0], ['tree', 86.5, -8, 6.6, 3.4, 0], ['angel', 90.5, -3.9, 3.5, -.3, 0], ['mausoleum', 97, -7.6, 5.4, .3, .04], ['celtic', 109.4, -5, 3.6, 0, -.1], ['chapel', 130, -12, 8.5, -.3, 0], ['tree', 126.7, -6, 8, 2.6, 0],
  ];
  const high = [['tree', 223.4, -5.6, 8, .3, 0], ['mausoleum', 229.5, -6, 5, -.2, .03], ['angel', 237.4, -4, 3.5, .2, 0], ['chapel', 255, -12, 9.5, .35, 0], ['mausoleum', 270.5, -9, 5.6, .2, 0], ['tree', 288.5, -11, 7.6, 2.7, 0], ['angel', 279, -5.2, 5.2, 0, 0], ['celtic', 293, -5.4, 3.6, .1, .06], ['mausoleum', 304.5, -5.4, 5.2, .25, -.03], ['tree', 311.5, -8, 7.4, .2, 0], ['chapel', 318.5, -12, 10, -.3, 0]];
  for (const [list, y] of [[big, .05], [high, 3.05]]) for (const [n, x, z, h, ry, lean] of list) {
    const ok = k.model(n, x, y, z, h, ry, lean, n === 'tree' ? [.52, .53, .56] : [1.12, 1.1, 1.02], n === 'chapel' ? -9 : 0); if (!ok) { if (n === 'tree') k.tree(x, y, z, h / 5, 5, lean); else k.grave(x, y, z, h / 2, .9); }
    if (n === 'chapel') { lamps.push({ x, y: y + 2, z: z + h * .45, r: 7, c: WARM }); }
    if (n === 'mausoleum') { const p = Q.rot(Q.axis(0, 1, 0, ry), [0, 0, h * .33]); candles(x + p[0], y + h * .078, z + p[2] + .15, 4); k.ivy(x - h * .3, y + .2, z + h * .3, 1, h * .6, 12); k.ivy(x + h * .3, y + .1, z + h * .25, .9, h * .4, 8); }
  }
  const free = (x, z, list) => !list.some(b => Math.abs(b[1] - x) < (b[0] === 'mausoleum' || b[0] === 'chapel' ? 2.6 : 1.1) && Math.abs(b[2] - z) < 2.4), hole = x => [...SPIKES, ...pitsOf(level)].some(p => x > p.x0 - .5 && x < p.x1 + .5) || (x > 66 && x < 85) || (x > 111 && x < 126);
  for (const [a, b, y, list] of [[-14, 127, .05, big], [220, 326, 3.05, high]]) {
    for (let x = a; x < b; x += rr(1.7, 3.3)) { const z = rr(-4.1, -3.1); if (!free(x, z, list) || (y > 1 && x > ya && x < yb) || (hole(x) && y < 1 && x > 66)) continue; const s = rr(1.5, 2.3), g = R(); if (!k.model(g < .55 ? 'grave_a' : g < .75 ? 'celtic' : 'none', x, y, z, s * (g < .55 ? 1 : 1.15), rr(-.45, .45), rr(-.14, .14), tint([1.1, 1.08, 1], .1))) k.grave(x, y, z, s * .62); if (R() < .45) k.ivy(x + rr(-.4, .4), y, z + .3, .9, 1, 5); if (R() < .34) candles(x + rr(-.3, .3), y + .27, -2.45, 2 + R() * 2 | 0); }
    for (let x = a; x < b; x += rr(1.8, 3.2)) { const z = rr(-10, -6); if (free(x, z, list)) k.grave(x, y, z, rr(1, 1.7)); }
    for (let x = a; x < b; x += rr(5, 10)) k.fence(x, x + rr(3, 5), y + .1, -5.2);
    for (let x = a; x < b; x += rr(8, 14)) { const z = rr(-15, -11.5); k.model(R() < .6 ? 'mausoleum' : 'celtic', x, y, z, rr(2.4, 3.6), rr(-.5, .5), rr(-.06, .06), [.8, .8, .82]); } // low, so that moon and cathedral stay free; the wood behind is painted
    for (let x = a; x < b; x += rr(14, 22)) k.hill(x, y - 1.0, rr(-16, -14), rr(12, 20), rr(1.2, 2.1), 4);
  }
  // ---- what part 2a adds up here: his own grave at the end of the high gallery, and the second plate on the tea room
  if (MARKS.vault && A.ids.own !== undefined) {
    const x = -5.45, y = 6.2, z = -.75; box(x - .62, x + .62, y, y + .18, z - .35, z + .3, tint(ST, .1), 1, .06); box(x - .5, x + .5, y + .15, y + 1.9, z - .2, z, ST, 1, .14); put(CYL, x, y + 1.9, z - .1, 1, .2, 1, ST, 1, Q.axis(1, 0, 0, PI / 2), 1);
    put(A.ids.own, x, y + .72, z + .02, 1.18, 1.18, 1.18, [1.25, 1.2, 1.1], 10, undefined, 0, .2); put(SPH, x + .25, y + .1, -.2, 1.3, .24, .6, COL.earth, 2, undefined, 0); candles(x + .9, y, -.55, 2, true);
    const px = 121.8, py = 13.8; box(px - 1.15, px + 1.15, py, py + .16, -1.75, -1.25, tint(ST, .1), 1, .05); box(px - 1.05, px + 1.05, py + .12, py + .86, -1.6, -1.45, ST, 1, .08); put(A.ids.plate, px, py + .17, -1.4, .64, .64, .64, [1.25, 1.2, 1.1], 10, undefined, 0, .2); candles(px - 1.4, py, -1.3, 2, false); candles(px + 1.4, py, -1.3, 2, false);
  }
  buildBelow(k, A, level); // the stretches below the cemetery, if it has any
  return { flames, lamps, hollow };
}

// In front of the lens. Low pieces stay below the hero's feet on the picture; tall ones are narrow enough to pass in under 0.4 s.
export function buildForeground(k, level) {
  const { SPIKES } = level;
  const { rr, R, put } = k, D = [.055, .08, .035], tall = (n, x, y, z, h, ry) => k.model(n, x, y, z, h, ry, rr(-.05, .05), [.75, .75, .75]) || k.grave(x, y, z, h * .5, .9);
  const dry = x => [...SPIKES, ...pitsOf(level)].some(p => x > p.x0 - .4 && x < p.x1 + .4);
  for (const [a, b, y] of [[-16, 126, 0], [221, 326, 3]]) {
    for (let x = a; x < b; x += rr(.55, 1.1)) if (!dry(x)) { const z = rr(4.4, 6.6); k.tuft(x, y - .75 + (z - 4.4) * .28, z, rr(.8, 1.35), D); }
    for (let x = a; x < b; x += rr(3.4, 6)) if (!dry(x) && !dry(x - 1.7) && !dry(x + 1.7) && !(y > 1 && x > 257 && x < 301)) { const z = rr(4.6, 6.2), g = R(), t = y - .9 + (z - 4.5) * .3; if (g < .35) k.model('grave_a', x, t, z, rr(1.2, 1.5), rr(-.6, .6), rr(-.25, .25), [.7, .7, .7]); else if (g < .6) k.model('celtic', x, t, z, rr(1.3, 1.6), rr(-.4, .4), rr(-.3, .3), [.7, .7, .7]); else put(SPH, x, t + .1, z, rr(1.4, 2.6), rr(.9, 1.5), 1.2, [.12, .125, .11], 1, k.tilt(.2), 0); }
  }
  // Tall shapes, away from starts and pits: weeping angels, crosses, a railing.
  for (const [n, x, y, z, h, ry] of [['angel', -1.25, -.75, 4.7, 3.1, .75], ['angel', 24.8, -1.2, 5.4, 3.0, -.6], ['tree', 48.2, -1.6, 5.4, 5.6, .3], ['celtic', 72.8, -1.2, 5.4, 2.9, -.2], ['angel', 88, -1.2, 5.4, 3.0, .7], ['celtic', 98.6, -1.2, 5.4, 2.9, .3], ['angel', 233.4, 1.8, 5.4, 3.0, .6], ['celtic', 240.6, 1.7, 5.4, 2.9, -.2], ['tree', 306.8, 1.5, 5.4, 5.4, .4], ['angel', 316.2, 1.7, 5.4, 3.0, -.6]]) tall(n, x, y, z, h, ry);
  for (const [x, y] of [[33, -.75], [65, -.75], [100, -.75], [228, 2.25], [246, 2.25]]) for (let i = 0; i < 7; i++) { const h = rr(1.2, 1.35); put(CYL, x + i * .42, y + h / 2, 5.2, .07, h, .07, [.06, .06, .07], 4, k.tilt(.1), 1); put(CYL, x + i * .42, y + h + .12, 5.2, .17, .28, .17, [.06, .06, .07], 4, k.tilt(.1), 0); }
  // Branches that hang into the picture from above.
  for (const [x, y, s] of [[-2.5, 5.0, 1], [19, 5.2, -1], [44, 5.1, 1], [61, 5.3, -1], [92, 5.2, 1], [119, 5.0, 1], [234, 8.1, 1], [255, 8.4, -1], [303, 8.4, 1]]) for (let j = 0; j < 4; j++) { let p = [x + j * .5, y + rr(0, .5), rr(4.4, 5.6)], d = [s * rr(.5, .9), rr(-.35, .1), 0]; for (let i = 0; i < 7; i++) { const q = V.add(p, V.mul(d, .42)); k.seg(p, q, .13 - i * .016, .115 - i * .016, [.05, .045, .045], 6); if (i > 1 && R() < .7) k.seg(q, V.add(q, [s * rr(.1, .5), rr(-.5, .3), rr(-.2, .2)]), .05, .015, [.05, .045, .045], 6); p = q; d = V.norm([d[0] + rr(-.2, .3) * s, d[1] + rr(-.4, .3), rr(-.2, .2)]); } }
  // Under ground: broken columns and hanging chains.
  for (let x = 147; x < 160; x += rr(9, 13)) { if (Math.abs(x - 166.5) < 3 || Math.abs(x - 151.4) < 2.4) continue; put(CYL, x, -4, 5.6, .68, 8, .68, [.10, .095, .09], 12, k.tilt(.02), .94); }
  for (let x = 144; x < 207; x += rr(5, 9)) { const z = rr(4.4, 5.4), n = 6 + R() * 6 | 0; if (x > 168 && x < 199) continue; /* nothing hangs before the frieze */ for (let i = 0; i < n; i++) put(TOR, x + Math.sin(i * .4) * .03, -2.4 - i * .19, z, .15, .4, .22, [.08, .08, .09], 4, Q.mul(Q.axis(0, 1, 0, i % 2 * PI / 2), Q.axis(1, 0, 0, PI / 2)), .16); }
  for (let x = 137; x < 208; x += rr(2, 4)) if (!dry(x)) put(SPH, x, -6.35, rr(4.4, 5.8), rr(1.2, 2.4), rr(.7, 1.3), 1.1, [.085, .08, .075], 1, k.tilt(.2), 0);
  // The tower's parapet, only at the lower edge of the picture.
  for (let x = 329; x < 356; x += 1.9) put(BOX, x, 22.1, 5, 1.1, 1.0, .6, [.10, .095, .09], 12, undefined, .08); put(BOX, 342.5, 21.5, 5, 29, .7, .7, [.10, .095, .09], 12, undefined, .08);
}
