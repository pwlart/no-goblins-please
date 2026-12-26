// The Ossuary Works as a place: the factory in which the dead are sorted, polished and built into a cathedral. buildWorks
// fills the static list from the level's own lists, so that what one sees is what one stands on: every top he can stand on
// carries a pale edge, and what lies behind him is dark or warm, so that white bone reads. drawWorks draws what a rule moves
// (belts, wheels with their biting rings, teeth, gates, hatch, stamp). The picture never changes the state of the rules.
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { Q } from '../math.js';
import { T } from '../texts.js';
import { turned } from '../sim/wheel.js';
import { lettering } from './manifest.js';
import { paintBoard } from './signs.js';

const PI = Math.PI, I = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a), PITCH = Q.axis(1, 0, 0, PI / 2), FLAT = Q.axis(1, 0, 0, -PI / 2), SIDE = ROLL(PI / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k);
const EDGE = [.44, .40, .32], IRON = [.10, .11, .14], STEEL = [.30, .29, .29], DARK = [.035, .032, .042], BRICK = [.25, .12, .065], SOOT = [.15, .08, .058], STONE = [.17, .145, .135];
const BONE = [.74, .66, .50], BRASS = [.66, .46, .14], WOOD = [.27, .17, .085], RED = [.55, .06, .035], HOT = [1, .40, .07], AMBER = [1, .60, .18], HAZARD = [.80, .55, .06];
const LAMP = [2.3, 1.35, .60];

// Indoors: no weather (world.js openSky keeps rain and splashes out), dry floors, no flash of lightning, a tired skylight.
export const WORKS_AIR = { wet: .22, flash: 0, lightning: { x: 0, y: 34, k: 0 }, moon: [.36, .40, .56] };
// The painted planes (view/backdrop.js; `only`: never in an area that does not name them): ribbed arches and furnaces far
// off, racks of sorted bones before them. vy near 1: they go up and down with the camera. The hooks in front of the lens
// hang over the dock alone (to x 72) and only into the top of the picture: elsewhere they covered him, where he is high in
// the picture (over the pit) or where rings and chickens are.
export const WORKS_PLANES = [
  { n: 'works-far', only: true, x: 36, y: -8, z: -40, w: 54, par: .85, vy: .92, haze: .10, gain: .95, glow: 2.0, rep: 4 },
  { n: 'works-racks', only: true, x: 96, y: -6.2, z: -22, w: 30, par: .6, vy: .9, haze: .24, gain: .52, glow: 1.3, rep: 9 },
  { n: 'works-fore', only: true, x: 24, y: 2.25, z: 4, w: 12, par: 0, vy: 1, haze: 0, gain: .75, glow: 0, rim: .6, rep: 8 },
];

// Where the camera stands back: the Great Rosette. Both wheels are as tall as the picture; the picture's middle goes with
// the wheel he is at, also sideways (the first look from checkpoint 4 has wheel 1, cut at the top, bottom and right), but he stays in it.
// { z: height of the picture, x, y: its middle } or null.
export function worksShot(L, p) {
  if (p.x > 73 && p.x < 107 && p.y > -3) return { z: 10.2, y: p.y * .2 + .35 }; // over the pit: down to the stakes
  if (p.x < 144.5 || p.x > 214) return null;
  const [a, b] = L.WHEELS, z = 15.5, k = ease(clamp((p.x - 173) / 7, 0, 1)), cx = a.x + (b.x - a.x) * k, cy = a.y + (b.y - a.y) * k;
  return { z, x: clamp(cx, p.x - 8.5, p.x + 8.5), y: clamp(cy - 1.2, p.y - z * .2, p.y + z * .36) };
}

// ---- signs: [name, width of the board, [German lines], [English lines]]
const SIGNS = [
  ['w_dock', 3.5, ['Wareneingang.', 'Bitte nicht aufstehen.'], ['Incoming goods.', 'Please do not get up.']],
  ['w_hatch', 3.4, ['Ausschuss.', 'Bitte mit Gefühl.'], ['Rejects.', 'With feeling, please.']],
  ['w_shine', 3.6, ['Abteilung Glanz.', 'Der Chef dreht durch.'], ['Dept. of Shine.', 'The boss is spinning.']],
  ['w_wheel', 3.9, ['Fahrgäste halten sich', 'an sich selbst fest.'], ['Passengers must hold on', 'to themselves.']],
  ['w_relic', 3.4, ['Heilige Dritte Hand.', 'Aushilfe.'], ['Saint Third Hand.', 'Temporary staff.']],
  ['w_line', 4.0, ['Qualitätskontrolle.', 'Zwei Meinungen, eine Bürste.'], ['Quality control.', 'Two opinions, one brush.']],
  ['w_plinth', 4.0, ['Gummihuhn. Nicht anfassen.', 'Goblins lesen mit.'], ['Rubber chicken. Do not touch.', 'Goblins can read this.']],
  ['w_press', 4.2, ['Knochenpresse. Kopien nur', 'in Dreifachausfertigung.'], ['Bone press. Copies', 'in triplicate only.']],
  ['w_reject', 3.9, ['Ausgang für Abgelehnte.', 'Derzeit abgelehnt.'], ['Exit for rejects.', 'Currently rejected.']],
];
export function worksSigns(R, A) {
  for (const [n, w, de, en] of SIGNS) A.ids[n] = lettering(R, n, w, (g, W, H) => paintBoard(g, W, H, T([de, en]), '#2a170b', '#ffe3a8'), 768);
}

// ---- the static part
export function buildWorks(k, A, L) {
  const { put, rr, tint } = k, lamps = [], glows = [], roofs = [];
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .05, q = I, em = 0) => put(BOX, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, mat, q, bev, em);
  const rod = (x, y0, y1, z, d, c = IRON, mat = 4) => put(CYL, x, (y0 + y1) / 2, z, d, y1 - y0, d, c, mat, I, 1);
  const beam = (x0, x1, y, z, d, c = IRON, mat = 4) => put(CYL, (x0 + x1) / 2, y, z, d, x1 - x0, d, c, mat, SIDE, 1);
  const skull = (x, y, z, h, dim = .8, ry = rr(-.4, .4)) => k.model('skull', x, y, z, h, ry, rr(-.1, .1), [dim, dim * .95, dim * .86]);
  const chain = (x, y0, y1, z) => { for (let y = y0 + .1, i = 0; y < y1; y += .2, i++) put(TOR, x, y, z, .16, .4, .24, STEEL, 4, i % 2 ? PITCH : SIDE, .14); };
  const spikes = L.SPIKES, floorUnder = (x, below) => L.SOLIDS.reduce((y, s) => s.kind !== 'void' && s.kind !== 'ledge' && s.kind !== 'shutgate' && x > s.x0 && x < s.x1 && s.y1 < below - .2 ? Math.max(y, s.y1) : y, -5);

  // A hanging lamp behind him: chain, iron shade, bulb, and its light.
  function lamp(x, y, top = y + 3.4, z = -1.5, c = LAMP, r = 8.5) {
    rod(x, y + .3, top, z, .05); put(CYL, x, y + .2, z, .72, .28, .72, IRON, 4, I, .25); put(CYL, x, y + .06, z, .76, .05, .76, BRASS, 4, I, 1);
    put(SPH, x, y + .02, z, .3, .24, .3, AMBER, 5, I, 0, 2.4); lamps.push({ x, y: y - .15, z: z + .9, r, c });
  }
  // A painted board on two iron legs behind the walkable edge.
  function sign(n, x, y, h = .8, z = -1.7, up = 1.75) {
    if (A.ids[n] === undefined) return; const w = SIGNS.find(s => s[0] === n)[1] * h;
    for (const s of [-.36, .36]) rod(x + s * w, y, y + up + .1, z - .08, .07);
    box(x - w / 2 - .07, x + w / 2 + .07, y + up - .07, y + up + h + .07, z - .12, z - .03, [.16, .10, .05], 6, .03);
    put(A.ids[n], x, y + up, z, h, h, h, [1.15, 1.08, .95], 10, I, 0, .42);
  }

  // ---- floors: a pale edge, a riveted iron girder, brickwork with bone pilasters and the glow of the furnaces below
  function floor(x0, x1, y1, y0) {
    for (let x = x0; x < x1 - .05;) { let w = rr(1.3, 1.9); if (x1 - x - w < .8) w = x1 - x; box(x + .012, x + w - .012, y1 - .15, y1, -2.3, 1.16, tint(EDGE, .09), 1, .03); x += w; }
    box(x0, x1, y1 - .52, y1 - .15, -2.2, 1.04, IRON, 4, .04);
    for (let x = x0 + .35; x < x1 - .2; x += .8) put(SPH, x, y1 - .33, 1.05, .1, .1, .07, BRASS, 4, I, 0);
    const low = Math.max(y0, y1 - 11); box(x0, x1, low, y1 - .52, -2.1, .9, SOOT, 12, .06);
    if (x1 - x0 < 2.4) return;
    const n = Math.max(1, Math.round((x1 - x0) / 4.2)), step = (x1 - x0) / n;
    for (let i = 0; i <= n; i++) { // pilasters of long bones
      const x = clamp(x0 + i * step, x0 + .22, x1 - .22), h = Math.min(3.2, y1 - .52 - low);
      for (const s of [-.1, .1]) rod(x + s, y1 - .52 - h, y1 - .62, .98, .16, BONE, 3);
      for (const s of [-.11, .11]) put(SPH, x + s, y1 - .64, .99, .24, .22, .22, BONE, 3, I, 0);
      box(x - .3, x + .3, y1 - .66 - h, y1 - .5 - h, .8, 1.06, IRON, 4, .03);
    }
    for (let i = 0; i < n; i += 2) { // a furnace grate
      const x = x0 + (i + .5) * step, w = Math.min(1.5, step * .45); if (y1 - low < 1.9) continue;
      box(x - w / 2 - .1, x + w / 2 + .1, y1 - 1.62, y1 - .68, .9, .94, IRON, 4, .03);
      box(x - w / 2, x + w / 2, y1 - 1.52, y1 - .78, .9, .95, [.85, .20, .03], 5, .03, I, .36); // dim: rings, teeth and arrows are what shines
      for (let b = -2; b <= 2; b++) rod(x + b * w / 5, y1 - 1.55, y1 - .75, .97, .06);
    }
  }
  // Behind the walkable ground: a wall of warm brick to chest height, an iron rail and a steam pipe over it, iron columns
  // with a skull for a capital. Above it the hall stays open.
  function wall(x0, x1, y) {
    const z = -3.2; box(x0, x1, y - .6, y + 2.15, z - .5, z, BRICK, 12, .05); box(x0, x1, y + 2.15, y + 2.34, z - .55, z + .1, STEEL, 4, .04);
    box(x0, x1, y, y + .3, z, z + .14, STONE, 1, .04); beam(x0, x1, y + 2.62, z - .1, .2, [.30, .17, .09]);
    for (let x = x0 + 1.5; x < x1 - .5; x += 3) put(CYL, x, y + 2.62, z - .1, .3, .12, .3, BRASS, 4, SIDE, 1);
    for (let x = x0 + 4; x < x1 - 1; x += 9) {
      box(x - .2, x + .2, y, y + 8, z, z + .3, IRON, 4, .05); box(x - .36, x + .36, y, y + .5, z, z + .46, STONE, 1, .06); box(x - .34, x + .34, y + 3.55, y + 3.75, z, z + .46, STEEL, 4, .03);
      skull(x, y + 3.75, z + .25, .55, .62, 0);
      for (const s of [-1, 1]) k.seg([x + s * .15, y + 4.4, z + .1], [x + s * 1.7, y + 6.1, z + .1], .14, .14, IRON, 4);
    }
    // bins of sorted bones, dim so that the live bone in front stays the brightest
    for (let x = x0 + 8.5; x < x1 - 2; x += 18) {
      box(x - .8, x + .8, y, y + .62, -2.75, -2.15, WOOD, 6, .04); for (const q of [-.55, 0, .55]) box(x + q - .03, x + q + .03, y, y + .66, -2.16, -2.12, IRON, 4, .01);
      for (let i = 0; i < 5; i++) skull(x - .6 + i * .3, y + .52 + (i % 2) * .1, -2.4, .36, .5);
    }
  }

  // ---- what one stands on
  for (const s of L.SOLIDS) {
    const { x0, x1, y0, y1, kind } = s;
    if (kind === 'house') { if (y1 < -4) { floor(x0, x1, y1, y0); box(x0, x1, y1, -.5, -2.6, -2.1, SOOT, 12, .05); } else floor(x0, x1, y1, y0); }
    else if (kind === 'belt') belt(s);
    else if (kind === 'crate') crate(x0, x1, y0, y1);
    else if (kind === 'ledge') ledge(x0, x1, y1);
    else if (kind === 'ceil' || kind === 'stone') box(x0, x1, y0, y1, -1.4, 1.0, STONE, 12);
  }
  function crate(x0, x1, y0, y1) { // bone crates: planks, iron corners, a cross brace and a stamped skull
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0;
    box(x0 + .02, x1 - .02, y0, y1 - .02, -1.3, .86, WOOD, 6, .04);
    for (const q of [y0 + .1, y1 - .1]) box(x0, x1, q - .09, q + .09, .82, .94, [.34, .23, .12], 6, .02);
    for (const q of [x0 + .1, x1 - .1]) box(q - .1, q + .1, y0, y1, .8, .96, IRON, 4, .02);
    put(BOX, x, y, .88, Math.hypot(w - .3, h - .3), .12, .06, [.34, .23, .12], 6, ROLL(Math.atan2(h - .3, w - .3)), .01);
    box(x0, x1, y1 - .06, y1, .84, 1.0, EDGE, 1, .015); skull(x, y - .25, .95, .5, .66, 0);
    if (floorUnder(x, y0 + .3) < y0 - .3) for (const q of [x0 + .1, x1 - .1]) chain(q, y1, y1 + 3.4, .2);
  }
  function ledge(x0, x1, y1) {
    box(x0, x1, y1 - .28, y1 - .06, -1.1, .98, WOOD, 6, .04); box(x0 - .03, x1 + .03, y1 - .12, y1, -1.12, 1.02, EDGE, 1, .02);
    box(x0, x1, y1 - .34, y1 - .27, .86, 1.0, IRON, 4, .01); box(x0, x1, y1 - .2, y1 - .13, 1.0, 1.04, BRASS, 4, .008, I, .2);
    const foot = floorUnder((x0 + x1) / 2, y1 - .3), from = foot > y1 - 6 ? foot : y1 - 2.4;
    for (const x of [x0 + .18, x1 - .18]) { rod(x, from, y1 - .2, -1.25, .14); k.seg([x, y1 - 1.0, -1.2], [x, y1 - .3, -.35], .09, .09, IRON, 4); if (foot <= y1 - 6) chain(x, y1, y1 + 4, -1.0); }
  }
  function belt({ x0, x1, y1 }) { // the frame: the band's two runs and what carries it; rollers and arrows are drawWorks'
    box(x0, x1, y1 - .15, y1 - .01, -1.3, 1.0, [.05, .046, .052], 8, .04); box(x0, x1, y1 - .52, y1 - .15, -1.2, .9, DARK, 4, .03);
    box(x0 + .25, x1 - .25, y1 - .83, y1 - .77, -1.1, .9, [.05, .046, .052], 8, .01);
    for (const x of [x0 + .09, x1 - .09]) box(x - .09, x + .09, y1 - .86, y1 + .0, .9, 1.06, BRASS, 4, .05);
    const foot = floorUnder((x0 + x1) / 2, y1 - .5); // a belt lying on its house needs neither posts nor chains
    if (foot > y1 - 1.5) for (let x = x0 + 1; foot < y1 - .85 && x < x1 - .5; x += 2.6) box(x - .07, x + .07, foot, y1 - .8, .5, .75, IRON, 4, .02);
    else for (const x of [x0 + .1, x1 - .1]) chain(x, y1, y1 + 5.5, -1.15); // it floats on chains over the pit
  }
  // the cellar under the hatch: the only roofed place
  roofs.push({ x0: 44, x1: 49.5, y0: -4.2, y1: -.5 }); lamps.push({ x: 48, y: -2.4, z: .8, r: 4.5, c: [1.4, .75, .3] });
  for (let i = 0; i < 9; i++) skull(rr(44.4, 49), -4.2, rr(-1.9, -1.2), rr(.35, .5), .6, rr(-1.2, 1.2));

  // ---- pits: long bones sharpened to stakes, red from below
  for (const p of spikes) {
    const w = p.x1 - p.x0; box(p.x0, p.x1, p.y - 8, p.y, -2.6, .9, [.07, .035, .03], 12, .08);
    for (let j = 0; j < 2; j++) for (let x = p.x0 + .35 + j * .28; x < p.x1 - .2; x += .56) { const h = rr(1.05, 1.6); put(CYL, x + rr(-.08, .08), p.y + h / 2, -.9 + j * 1.3, .24, h, .24, tint(BONE, .12), 3, k.tilt(.12), 0); }
    for (let x = p.x0 + rr(1, 3); x < p.x1 - 1; x += rr(3, 6)) skull(x, p.y, rr(-.6, .6), rr(.4, .55), .7, rr(-1.3, 1.3));
    for (let x = p.x0 + Math.min(4, w / 2); x < p.x1 - 1; x += 9) { glows.push({ x, y: p.y + 1.3, z: 1.4, r: 5.5, c: [1.3, .30, .08] }); box(x - 1.6, x + 1.6, p.y - .02, p.y + .03, -2.2, -1.5, HOT, 5, .01, I, .5); }
  }

  // ---- the walls behind the ground, and the lamps over it
  for (const [a, b, y] of [[-4, 74, 0], [105.8, 139, 3], [216.5, 478, 14]]) wall(a, b, y);
  for (const [x, y] of [[0, 0], [12, 0], [23, 0], [35, 0], [55, 0], [67, 0]]) lamp(x, y + 3.5);
  for (const [x, y] of [[78, 0], [88.6, 1.5], [99.2, 3]]) lamp(x, y + 3.6, y + 8, -1.4);
  for (const [x, y] of [[112, 3], [124, 3], [136, 3]]) lamp(x, y + 3.5);
  for (const x of [220, 233, 249, 260.5, 280, 290, 305, 316, 327, 380, 392, 408, 420, 433, 455, 470]) lamp(x, 17.55);
  // ---- beat 1: what comes in
  k.model('chute', -2.4, 0, -1.6, 2.7, 0, 0, [.9, .85, .8]);
  for (const [x, y, z, ry] of [[9.4, 0, -2.3, .15], [9.7, .55, -2.35, -.1], [13.8, 0, -2.4, 1.2], [68.5, 0, -2.4, .2]]) k.model('coffin', x, y, z, .6, ry, 0, [.85, .75, .65]);
  sign('w_dock', 6, 0); sign('w_hatch', 51.6, 0); sign('w_shine', 58, 0);
  // the hopper's mouth over the hatch: a pipe with a striped lip
  rod(48, 2.9, 9, -1.4, .9); put(CYL, 48, 2.8, -1.4, 1.5, .5, 1.5, IRON, 4, I, .6); put(TOR, 48, 2.55, -1.4, 1.55, .7, 1.55, HAZARD, 8, I, .1);

  // ---- beat 2: the Great Rosette. A cathedral wall with two rose windows, a wheel of bone before each.
  box(146, 216.5, -14, 40, -6.8, -5.9, [.13, .095, .085], 12, .1);
  for (const x of [146.4, 183, 216.2]) {
    box(x - .7, x + .7, -5, 30, -5.9, -4.9, STONE, 12, .12); for (const q of [-.42, .42]) rod(x + q, -5, 30, -4.85, .34, [.24, .2, .17], 1);
    for (const y of [3, 14, 25]) { box(x - .9, x + .9, y - .2, y + .25, -5.9, -4.6, [.30, .25, .2], 1, .08); skull(x, y + .25, -4.7, .9, .7, 0); }
  }
  const GLASS = [[.62, .055, .075], [.62, .27, .035], [.20, .065, .42]];
  for (const w of L.WHEELS) {
    const { x, y } = w, R = 11.3, on = (a, r) => [x + Math.cos(a) * r, y + Math.sin(a) * r];
    put(CYL, x, y, -5.75, 2 * R + .8, .22, 2 * R + .8, [.012, .008, .016], 8, PITCH, 1);
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8, b = a + PI / 16, c = GLASS[i % 2 ? 0 : 2], [px, py] = on(a, 7.3), [qx, qy] = on(b, 9.55), [ix, iy] = on(a, 3.1);
      put(SPH, px, py, -5.62, 5.4, 2.1, .16, c, 5, ROLL(a), 0, .34); put(SPH, ...on(a, 6.2), -5.55, 2.4, .9, .16, c, 5, ROLL(a), 0, .55); // lancet lights
      put(SPH, qx, qy, -5.6, 1.5, 1.5, .18, GLASS[1], 5, I, 0, .5); put(SPH, ix, iy, -5.6, 2.3, .95, .18, GLASS[i % 2 ? 1 : 0], 5, ROLL(a), 0, .46);
      const [sx, sy] = on(b, (1.4 + 8.4) / 2); put(BOX, sx, sy, -5.45, 7, .2, .24, [.25, .2, .17], 1, ROLL(b), .06); // tracery
    }
    for (const [r, t] of [[1.5, .12], [4.7, .05], [8.5, .025], [10.7, .03]]) put(TOR, x, y, -5.4, 2 * r, 3, 2 * r, [.33, .27, .22], 1, PITCH, t);
    for (let i = 0; i < 40; i++) { const a = i * PI / 20, [bx, by] = on(a, R + .25); put(BOX, bx, by, -5.3, 1.0, 1.68, .7, tint(i % 2 ? STONE : [.27, .22, .18], .1), 12, ROLL(a), .1); } // the ring of voussoirs
    for (let i = 0; i < 12; i++) { const [bx, by] = on(i * PI / 6 + PI / 12, R + .25); skull(bx, by - .45, -4.75, .9, .72, 0); }
    k.arch(x, 27.5, y + 1, 17.5, -5.5, 1.0, .9, [.24, .2, .17], 12);
    put(CYL, x, y, -3.6, 1.3, 4.4, 1.3, IRON, 4, PITCH, 1); // the axle
    lamps.push({ x, y: y - 6.5, z: 1.6, r: 13, c: [1.9, 1.15, .55] }, { x: x + 4 * w.dir, y: y + 6.5, z: 1.2, r: 11, c: [1.0, .65, .55] });
  }
  // what holds the teeth: a beam back to the wall
  for (const t of L.TEETH) { const x = (t.x0 + t.x1) / 2, y = (t.y0 + t.y1) / 2; put(CYL, x, y, -3.3, .5, 4.6, .5, IRON, 4, PITCH, 1); put(CYL, x, y, -5.7, 1.3, .4, 1.3, STEEL, 4, PITCH, 1); }
  sign('w_wheel', 146.9, 9.2, .8, -1.5);
  // the reliquary: a gilt case with a third hand in it
  { const x = 206.1, y = 30.2, z = -.75;
    box(x - .6, x + .6, y, y + .22, z - .3, z + .2, BRASS, 4, .04); box(x - .5, x + .5, y + .2, y + 1.15, z - .35, z - .2, [.35, .05, .06], 8, .03);
    for (const q of [-.55, .55]) rod(x + q, y, y + 1.2, z + .1, .09, BRASS); put(CYL, x, y + 1.42, z, 1.4, .5, .6, BRASS, 4, I, 0);
    rod(x, y + .25, y + .62, z, .14, BONE, 3); for (let i = 0; i < 4; i++) k.seg([x + (i - 1.5) * .09, y + .6, z], [x + (i - 1.5) * .17, y + .98 - Math.abs(i - 1.5) * .05, z], .08, .06, BONE, 3);
    k.seg([x + .12, y + .5, z], [x + .38, y + .72, z], .08, .06, BONE, 3); lamps.push({ x, y: y + 1.6, z: 1, r: 4, c: [1.8, 1.25, .5] }); }
  sign('w_relic', 205.2, 30.2, .78, -1.3, 2.15);

  // ---- beat 3 and 4: gates and doors stand in frames, so that one sees where they are while they are open
  for (const s of [...L.SOLIDS.filter(s => s.kind === 'shutgate'), ...(L.DOORS.yard ?? [])]) {
    const { x0, x1, y0, y1 } = s, top = s.kind === 'stone' ? y1 - 2.4 : y0 + 4.75; // the yard's grid (view.js) is 7.6 high
    for (const x of [x0 - .1, x1 + .1]) { box(x - .2, x + .2, y0, top, -2.3, -1.85, IRON, 4, .05); box(x - .3, x + .3, y0, y0 + .45, -2.4, -1.75, STONE, 1, .05); for (let y = y0 + .9; y < top; y += .9) put(SPH, x, y, -1.83, .14, .14, .1, BRASS, 4, I, 0); }
    box(x0 - .45, x1 + .45, top, top + .55, -2.4, 1.25, IRON, 4, .08); box(x0 - .45, x1 + .45, top + .06, top + .2, 1.2, 1.28, HAZARD, 8, .01); skull((x0 + x1) / 2, top + .5, -.2, .75, .85, 0);
  }
  // Quality Control: the gantry the Polishers come down from, two cold lamps on it
  box(226, 256, 20.1, 20.45, -1.4, -.7, IRON, 4, .05); for (let x = 227; x < 256; x += 1.2) k.seg([x, 20.45, -1.05], [x + .6, 21.2, -1.05], .1, .1, IRON, 4); box(226, 256, 21.2, 21.35, -1.3, -.8, IRON, 4, .04);
  for (const x of [229, 253]) rod(x, 14, 20.2, -2.6, .3);
  sign('w_line', 219.6, 14);
  // the plinth of the chicken in its spotlight
  const hen = L.CHASE?.hen;
  if (hen) {
    const { x, y } = hen;
    if (!k.model('plinth', x, y, -.35, 1.2, 0, 0, [1.25, 1.15, 1.05])) { box(x - .42, x + .42, y, y + 1.05, -.75, .05, STONE, 1, .08); box(x - .34, x + .34, y + 1.05, y + 1.18, -.68, -.02, RED, 8, .08); }
    box(x - 1.3, x + 1.3, y, y + .012, -1.8, 1.0, [.40, .04, .04], 8, .004); box(x - 1.45, x + 1.45, y, y + .008, -1.95, 1.1, BRASS, 4, .004); // carpet
    rod(x, 19.1, 24, -.35, .08); put(CYL, x, 18.8, -.35, 1.2, .65, 1.2, IRON, 4, I, .3); put(SPH, x, 18.48, -.35, .5, .2, .5, [1, .92, .68], 5, I, 0, 2.6);
    lamps.push({ x, y: y + 2.5, z: .3, r: 4.6, c: [4.2, 3.4, 2.2] });
    for (const s of [-1, 1]) { rod(x + s * 1.6, y, y + 1.0, -.9, .09, BRASS); put(SPH, x + s * 1.6, y + 1.05, -.9, .18, .18, .18, BRASS, 4, I, 0); k.seg([x + s * 1.6, y + .95, -.9], [x, y + .62, -1.0], .07, .07, RED, 8); }
    sign('w_plinth', 263.6, y);
  }
  // ---- the shelves: racks of skulls behind, dim, and the boards he climbs as furniture before them
  box(339.5, 369, 14, 20.5, -3.05, -2.65, [.13, .075, .045], 6, .05);
  const bare = k.list.length;
  for (let x = 341.57; x < 369; x += 4.14) for (let j = 0; j < 3; j++) { const y = 14 + j * 2.12; if (k.model('shelf', x, y, -2.3, 2.1, 0, 0, [.60, .52, .42])) continue; box(x - 2, x + 2, y, y + .1, -2.6, -2, WOOD, 6, .02); for (let q = 0; q < 7; q++) skull(x - 1.6 + q * .53, y + .1, -2.2, .42, .5); }
  for (let i = bare; i < k.list.length; i++) k.list[i].u = true; // it stands at the back wall and throws no shadow worth its triangles
  for (let x = 339.5; x < 369.5; x += 8.28) { box(x - .14, x + .14, 14, 20.7, -2.1, -1.8, [.30, .18, .08], 6, .04); put(SPH, x, 20.8, -1.95, .34, .34, .34, BRASS, 4, I, 0); }
  box(339.5, 369, 20.35, 20.62, -2.2, -1.8, [.30, .18, .08], 6, .04);
  for (const o of L.CHASE?.spots ?? []) if (o.y < 14.5) { box(o.x - .55, o.x + .55, o.y, o.y + .03, -.6, .8, WOOD, 6, .01); }
  for (const x of [346, 353.5, 361]) lamp(x, 18.6, 24, -.9, [2.0, 1.25, .62], 6.5);
  // ---- the press room
  const press = L.CHASE?.press;
  if (press) {
    const x = (press.x0 + press.x1) / 2, y = press.y;
    if (!k.model('press', x, y, -1.55, 3.6, 0, 0, [1.15, 1.08, 1])) { for (const s of [-1, 1]) box(x + s * 3 - .4, x + s * 3 + .4, y, y + 4.4, -1.9, -1.2, IRON, 4); box(x - 3.4, x + 3.4, y + 3.3, y + 4.4, -1.9, -1.2, IRON, 4); }
    box(press.x0, press.x1, y - .01, y + .012, -1.2, 1.1, STEEL, 4, .004);
    for (let q = press.x0 + .2; q < press.x1 - .1; q += .5) put(BOX, q + .05, y - .33, 1.09, .2, .42, .04, HAZARD, 8, ROLL(-.6), .01);
    lamps.push({ x, y: y + 2.2, z: 1.4, r: 5.5, c: [1.9, 1.1, .5] }); sign('w_press', 440.9, y);
  }
  // ---- the chute, the hatch for later, the door at the end of the shift
  const chute = L.CHASE?.chute, exit = L.MARKS.exit;
  if (chute) {
    const { x, y } = chute;
    if (!k.model('chute', x, y, -1.4, 2.6, 0, 0, [1.15, 1.05, .95])) { put(CYL, x, y + 1.7, -1.4, 1.2, 1.6, 1.2, IRON, 4, I, 1.8); for (const s of [-.6, .6]) rod(x + s, y, y + 1.2, -1.4, .14); }
    lamps.push({ x, y: y + 3.2, z: .2, r: 5.5, c: [1.8, 1.0, .45] });
    // Reserved: a shut hatch in the floor at the chute's foot. Picture and sign only.
    if (A.ids.hatch2d !== undefined) put(A.ids.hatch2d, x + 1.4, y - .04, 1, 2, 2, 2, [1.35, 1.15, .95], 10, FLAT, 0); // the upright model, laid down
    else { put(CYL, x + 1.4, y, 0, 2, .08, 2, IRON, 4, I, 1); put(TOR, x + 1.4, y + .06, 0, 1.7, .5, 1.7, BRASS, 4, I, .08); }
    put(TOR, x + 1.4, y + .005, 0, 2.15, .16, 2.15, HAZARD, 8, I, .06); sign('w_reject', 463.2, y, .8, -1.7, 2.7); // over the hopper, clear of the lantern
  }
  if (exit) {
    const { x, y } = exit, z = -1.55;
    box(x - 1.45, x + 1.45, y, y + 3.1, z - .5, z - .25, [.9, .42, .10], 5, .03, I, .65); // the evening outside
    for (const s of [-1, 1]) { const a = x + s * .7 - .53, b = x + s * .7 + .53; box(a, b, y, y + 3.0, z - .22, z, [.12, .068, .034], 6, .04); for (const q of [.45, 1.5, 2.55]) box(a, b, y + q - .07, y + q + .07, z - .02, z + .05, IRON, 4, .01); put(TOR, x + s * .36, y + 1.45, z + .08, .26, .4, .26, BRASS, 4, PITCH, .14); }
    for (const s of [-1, 1]) { box(x + s * 1.5 - .25, x + s * 1.5 + .25, y, y + 3.1, z - .35, z + .25, STONE, 12, .08); skull(x + s * 1.5, y + 3.1, z + .1, .7, .85, -s * .3); }
    k.arch(x, 2.5, y + 3.05, 1.5, z, .4, .55, STONE, 6);
    // a time clock beside it
    box(x - 2.75, x - 2.15, y + 1.0, y + 1.9, z - .3, z, WOOD, 6, .06); put(CYL, x - 2.45, y + 1.62, z + .02, .4, .05, .4, [.75, .72, .6], 8, PITCH, 1); box(x - 2.465, x - 2.435, y + 1.62, y + 1.76, z + .04, z + .07, DARK, 4, .003); box(x - 2.45, x - 2.34, y + 1.605, y + 1.635, z + .04, z + .07, DARK, 4, .003);
    lamps.push({ x, y: y + .5, z: -.5, r: 4.5, c: [2.4, 1.1, .35] });
  }
  // the outer walls
  for (const s of L.SOLIDS) if (s.kind === 'void') { box(s.x0 - (s.x0 < 0 ? 8 : 0), s.x1 + (s.x0 > 0 ? 8 : 0), -14, 40, -3, .8, SOOT, 12, .1); box(s.x0 < 0 ? s.x1 - .2 : s.x0, s.x0 < 0 ? s.x1 : s.x0 + .2, -14, 40, .7, .95, IRON, 4, .04); }
  return { flames: [], lamps, roofs, glows };
}

// ---- what a rule moves, picture by picture. o: { A, add, late, P, lights, near(x) }
const BELTS = new WeakMap(), GATES = new WeakMap(), STAMPS = new WeakMap();
export function drawWorks(G, o) {
  const { A, add, P, lights, near } = o, now = G.t;
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .04, q = I, em = 0) => add(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...q, x1 - x0, y1 - y0, z1 - z0, bev, ...c, em]);
  const put = (m, x, y, z, sx, sy, sz, c, mat, q = I, bev = .05, em = 0) => add(m, [x, y, z, mat, ...q, sx, sy, sz, bev, ...c, em]);
  const spot = (x, y, z, size, c, k = 1) => P.push(x, y, z, size, c[0] * k, c[1] * k, c[2] * k, 0);
  const since = (map, key, init) => { let s = map.get(key); const fresh = !s || now < s.t || now - s.t > .5; if (!s) map.set(key, s = { ...init }); const dt = fresh ? 0 : now - s.t; s.t = now; return [s, dt, fresh]; };

  for (const s of G.solids) {
    if (s.kind === 'belt') { if (near(s.x0) || near(s.x1) || near((s.x0 + s.x1) / 2)) drawBelt(s); }
    else if (s.kind === 'shutgate') { if (near(s.x0)) drawGate(s); }
    else if (s.kind === 'trap') { if (near(s.x0)) drawHatch(s); }
  }
  // The band runs as far as the rule carries: rollers turn, the arrows of ribs on its front point where it goes and travel
  // with it. At rest (the line at Quality Control between two charges) it shows plain studs and no direction.
  function drawBelt(s) {
    const [b, dt] = since(BELTS, s, { o: (s.belt ?? 0) * now }), v = s.belt ?? 0; b.o += v * dt;
    const { x0, x1, y1 } = s, a = x0 + .42, e = x1 - .42, d = Math.sign(v), mod = (q, m) => ((q % m) + m) % m;
    for (let x = x0 + .2 + mod(b.o, .62); x < x1 - .14; x += .62) box(x - .06, x + .06, y1 - .03, y1 + .006, -1.25, 1.02, STEEL, 4, .008); // cleats of the band
    for (let x = a + mod(b.o, 1.15); x < e; x += 1.15) {
      const y = y1 - .335;
      if (d) for (const q of [-1, 1]) put(BOX, x, y + q * .085, .96, .34, .085, .06, [1, .66, .14], 8, ROLL(-q * d * .68), .02, .62);
      else put(SPH, x, y, .94, .13, .13, .08, STEEL, 4, I, 0);
    }
    const n = Math.max(1, Math.round((x1 - x0 - .9) / 1.55));
    for (let i = 0; i <= n; i++) {
      const x = x0 + .45 + i * (x1 - x0 - .9) / n, q = ROLL(-b.o / .2);
      put(CYL, x, y1 - .63, -.1, .36, 2.0, .36, IRON, 4, PITCH, 1); put(TOR, x, y1 - .63, .93, .34, .7, .34, STEEL, 4, PITCH, .09);
      put(BOX, x, y1 - .63, .93, .3, .055, .05, BRASS, 4, q, .01, .12); put(BOX, x, y1 - .63, .93, .055, .3, .05, BRASS, 4, q, .01, .12);
    }
  }
  // A grid drops behind or before him; open, its lower end hangs under the lintel with a green lamp over it.
  function drawGate(s) {
    const want = s.off ? 0 : 1, [g, dt, fresh] = since(GATES, s, { c: want });
    g.c = fresh ? want : clamp(g.c + (want ? 5 : -1.6) * dt, 0, 1);
    const x = (s.x0 + s.x1) / 2, low = s.y0 + (1 - ease(g.c)) * 3.75, top = s.y0 + 9.8;
    for (const q of [-.28, .28]) for (let z = -1.55; z <= 1.2; z += .68) {
      put(CYL, x + q, (low + .25 + top) / 2, z, .13, top - low - .25, .13, STEEL, 4, I, 1); put(CYL, x + q, low + .14, z, .22, .3, .22, STEEL, 4, Q.axis(1, 0, 0, PI), 0);
    }
    for (let y = low + .55; y < s.y0 + 4.7; y += 1.15) box(x - .4, x + .4, y, y + .14, -1.62, 1.22, IRON, 4, .02);
    const c = s.off ? [.2, 1, .35] : [1, .14, .05];
    put(SPH, x, s.y0 + 5.02, 1.3, .24, .24, .16, c, 5, I, 0, 1.6); spot(x, s.y0 + 5.02, 1.45, .8, c, .18);
    lights.push({ x, y: s.y0 + 4.4, z: 1.7, r: 3.6, c: [c[0] * 1.3, c[1] * 1.3, c[2] * 1.3] });
  }
  // The rejects hatch: an iron lid with stripes; once it has been knocked open it hangs from its hinge.
  function drawHatch(s) {
    const { x0, x1, y0, y1 } = s, w = x1 - x0, an = s.off ? -1.42 : 0, c = Math.cos(an), n = Math.sin(an);
    const at = (u, v) => [x0 + u * c - v * n, y1 + u * n + v * c], part = (u, v, z, sx, sy, sz, col, mat, q = 0) => { const [x, y] = at(u, v); put(BOX, x, y, z, sx, sy, sz, col, mat, ROLL(an + q), .02); };
    part(w / 2, -(y1 - y0) / 2, -.1, w, y1 - y0, 2.1, [.19, .17, .17], 4);
    for (let u = .22; u < w - .1; u += .44) part(u, -(y1 - y0) / 2, .97, .17, (y1 - y0) * .95, .04, HAZARD, 8, -.6);
    part(w / 2, -.04, -.1, w, .08, 2.14, EDGE, 1); for (const u of [.16, w - .16]) part(u, -.02, .6, .14, .14, .5, BRASS, 4);
  }

  // The wheels of bone, turned as the rule turns them; half a second before they move they shudder and their hoops glow.
  const warn = new Map();
  for (const w of G.L.WHEELS ?? []) {
    const { q, left } = turned(w, G.t), soon = left > 0 && left < .5 ? 1 - left / .5 : 0, a = -(w.dir ?? 1) * q * PI / 2 + Math.sin(now * 72) * .007 * soon, h = w.r / .43;
    warn.set(w, { soon, moving: left === 0 });
    if (!near(w.x - w.r) && !near(w.x) && !near(w.x + w.r)) continue;
    const x = w.x + Math.sin(a) * h / 2, y = w.y - Math.cos(a) * h / 2, z = -1.75;
    if (A.has('bonewheel')) add(A.ids.bonewheel, [x, y, z, 10, ...ROLL(a), h, h, h * .34, 0, 1.3, 1.22, 1.08, .1]);
    else {
      put(TOR, w.x, w.y, z, 2 * w.r + 1.4, 3, 2 * w.r + 1.4, BONE, 3, PITCH, .09);
      for (let i = 0; i < 8; i++) { const b = a + i * PI / 4; put(CYL, w.x + Math.cos(b) * w.r / 2, w.y + Math.sin(b) * w.r / 2, z, .55, w.r, .55, BONE, 3, ROLL(b + PI / 2), 1); }
      put(SPH, w.x, w.y, z + .3, 3, 3, 1, BONE, 3, I, 0);
    }
    lights.push({ x: w.x, y: w.y - w.r + 2, z: 1.8, r: 7, c: [1.0, .7, .4] });
  }
  for (const r of G.rings ?? []) if (r.wheel && near(r.x)) {
    const { soon, moving } = warn.get(r.wheel), pulse = soon ? .5 + .5 * Math.sin(soon * PI * 5 - PI / 2) : 0, hot = soon ? .45 + .55 * pulse : moving ? .28 : 0, gold = [1.9, 1.3, .5];
    put(CYL, r.x, r.y, -.75, .2, 1.3, .2, BRASS, 4, PITCH, 1); put(CYL, r.x, r.y, -1.35, .7, .2, .7, IRON, 4, PITCH, 1); // the pin that carries it
    if (A.has('ring')) add(A.ids.ring, [r.x, r.y - .5, -.06, 10, ...I, 1.5, 1.5, 1.5, 0, ...gold, .7 + hot]);
    else put(TOR, r.x, r.y, -.06, .72, .9, .72, BRASS, 4, PITCH, .16, .6 + hot);
    put(TOR, r.x, r.y, -.2, 1.16, .3, 1.16, AMBER, 5, PITCH, .045, .75 + hot); // its warm outline, always: found at a glance
    spot(r.x, r.y, -.3, 1.7, [.22, .13, .035], 1);
    if (hot) { spot(r.x, r.y, .2, 1.1 + pulse * .7, [.9, .42, .06], hot * .55); put(TOR, r.x, r.y, -.12, 1.1, .35, 1.1, HOT, 5, PITCH, .05, hot * 1.5); }
  }

  // The furnaces under the pits breathe up through them.
  for (const s of G.L.SPIKES) for (let x = s.x0 + 1.5, i = 0; x < s.x1 - 1; x += 3.4, i++) if (near(x)) spot(x, s.y + 1.1 + .25 * Math.sin(now * 1.7 + i * 2.1), -1.6, 4.2, [.20, .045, .008], .8 + .2 * Math.sin(now * 3.1 + i));

  // Teeth: they stand still and glow by themselves, warm behind the bone so that each fang has its outline.
  for (const t of G.L.TEETH ?? []) {
    const { x0, x1, y0, y1 } = t; if (!near(x0)) continue;
    const beat = .75 + .25 * Math.sin(now * 3.2 + x0), x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0;
    box(x0, x1, y0, y1, -.95, -.6, HOT, 5, .1, I, .9 * beat); box(x0 + .03, x1 - .03, y0 + .03, y1 - .03, -.8, -.4, IRON, 4, .1);
    put(SPH, x, y, -.4, w * .86, h * .86, .3, [.16, .012, .006], 8, I, 0, .5 * beat); // the throat
    const fang = (fx, fy, q, len) => { const ux = -Math.sin(q), uy = Math.cos(q); put(CYL, fx + ux * len * .1, fy + uy * len * .1, -.55, .52, len * 1.32, .3, HOT, 5, ROLL(q), 0, .85 * beat); put(CYL, fx, fy, -.34, .34, len, .34, BONE, 3, ROLL(q), 0, .28); };
    for (let i = 0, n = Math.round(w / .45); i < n; i++) { const fx = x0 + (i + .5) * w / n; fang(fx, y1 - .1, 0, .52); fang(fx, y0 + .1, PI, .52); }
    for (let i = 1, n = Math.round(h / .5); i < n - 1; i++) { const fy = y0 + (i + .5) * h / n; /* (the corners are the rows') */ fang(x0 + .1, fy, PI / 2, .52); fang(x1 - .1, fy, -PI / 2, .52); }
    // a skull with coals for eyes in the middle of the fangs
    if (A.has('skull')) add(A.ids.skull, [x, y - h * .33, -.42, 10, ...I, h * .66, h * .66, h * .66, 0, 1.1, .98, .84, .1]); else put(SPH, x, y, -.3, h * .5, h * .56, .4, BONE, 3, I, 0);
    for (const q of [-1, 1]) spot(x + q * h * .115, y - h * .02, .08, .34, [1, .2, .03], .75 * beat);
    lights.push({ x, y, z: .9, r: 3.6, c: [1.8 * beat, .42 * beat, .1] });
  }

  // The stamp of the bone press: it hangs raised; the rules' .7 s of warning it shudders, then falls, rests and climbs back.
  // Without a chase it stands still.
  const press = G.L.CHASE?.press;
  if (press && near(press.x0)) {
    const k = G.chase?.press, x = (press.x0 + press.x1) / 2, UP = press.y + 1.8, DOWN = press.y;
    let [m] = since(STAMPS, G.solids, { on: false, hit: -9 });
    if (m.on && !k?.on && k) m.hit = now; m.on = !!k?.on;
    let y = UP, q = 0;
    if (k?.on) { q = Math.sin(now * 90) * .035 * Math.min(1, k.t * 3); y = k.t < .55 ? UP + Math.min(.15, k.t * .4) : UP + (DOWN - UP) * clamp((k.t - .55) / .15, 0, 1) ** 2; }
    else if (k && now >= m.hit && now - m.hit < 1.1) y = DOWN + (UP - DOWN) * ease(clamp((now - m.hit - .3) / .8, 0, 1));
    const z = -.9 * clamp((y - press.y) / (UP - press.y), 0, 1); // raised it hangs behind him, falling it comes over him
    if (A.has('stamp')) add(A.ids.stamp, [x + q, y, z, 10, ...I, 2, 2, 2, 0, 1.25, 1.15, 1.02, .08]);
    else { box(x - 1.25 + q, x + 1.25 + q, y, y + 1.1, z - .6, z + .6, IRON, 4, .1); put(CYL, x + q, y + 1.5, z, .5, .8, .5, STEEL, 4, I, 1); }
    put(CYL, x + q, (y + 1.85 + press.y + 3.9) / 2, z - .1, .42, Math.max(.05, press.y + 3.9 - y - 1.85), .42, STEEL, 4, I, 1);
    box(x - 1.25 + q, x + 1.25 + q, y, y + .12, z - .66, z + .66, BRASS, 4, .02);
    if (k?.on) { const f = Math.sin(now * 28) > 0 ? 1 : .25; put(SPH, x, press.y + 3.5, -.6, .34, .34, .3, [1, .1, .04], 5, I, 0, 2 * f); lights.push({ x, y: press.y + 2.8, z: 1.2, r: 5, c: [2.6 * f, .3 * f, .1 * f] }); }
  }

  // Dust turning in the spotlight over the chicken.
  const hen = G.L.CHASE?.hen;
  if (hen && near(hen.x)) for (let i = 0; i < 26; i++) { const f = (i * .618 + now * .03) % 1, w = .22 + (1 - f) * .85; spot(hen.x + Math.sin(i * 12.9 + now * .4) * w, hen.y + 1.3 + f * 3.1, -.3 + Math.cos(i * 7.1) * .3, i % 3 ? .06 : .5, i % 3 ? [.55, .45, .25] : [.045, .036, .02]); }
}
