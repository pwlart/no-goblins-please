// The picture of the high places (rules: sim/high.js, numbers: levels/secrets.js): what hangs at a ring is a piece of wall,
// torn-off eaves and the stone knight's arm; the bell in its little tower; the golden frame and his likeness; the visor.
// All of it is read from G and nothing here writes to G. What this keeps is only the show (shivers, falling bits, the
// bell's swing, the flash), so a loaded save stands finished at once.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, BELL, TOR, IVY } from '../render/meshes.js';
import { COL } from '../render/kit.js';
import { LIT } from './world.js';
import { drawLink, PITCHED } from './finds.js';
import * as D from './actors.js';

export const HUNG = ['wall', 'perch', 'arm']; // the pulls drawn here; view/trainer.js leaves them alone in the cemetery

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const ID = [0, 0, 0, 1], YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a), FACING = PITCH(PI / 2);
const ST = COL.stone, DK = V.mul(ST, .55), SEAM = V.mul(ST, .34), DUST = [.085, .080, .070], GILT = [.75, .52, .16], BONE = D.BONE;
const noise = i => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); }; // fixed, so every visit looks alike

// The knight: where he stands (feet of the plinth), how high, how flat; the shoulder the arm turns about.
export const KNIGHT = { x: 247.17, y: 10.75, z: -1.55, h: 8.5, deep: .5 };
const KD = KNIGHT.h * KNIGHT.deep;
export const SHOULDER = [KNIGHT.x - .89, KNIGHT.y + 4.91, -1.2];
const ARM_H = 1.45, THICK = 1.4, ARM_END = [-2.446 * ARM_H, .495 * ARM_H * THICK, 0]; // the model's shoulder end, from its bottom centre
// How far the arm has come down, read from where the forearm's solid is: its plate lies on the arm at any height.
export const armAngle = y1 => -Math.atan2(Math.max(0, SHOULDER[1] - (y1 - .39)), 250.3 - SHOULDER[0]);
// The golden frame stands so that its opening begins on the ledge (sill .89 above its foot).
const FRAME = { h: 4.45, sill: .89, half: .97, z: -.48 };
export const BELL_AT = { x: 92.2, beam: 16.98, z: -.85, h: .8 }; // the little tower and its bell
const VISOR = { at: [KNIGHT.x - .17, KNIGHT.y + 5.9, KNIGHT.z + .04 * KD], h: .94, open: -1.05 };
const DOWN = 3; // seconds the hands are up

export function createHigh(A) {
  let shiv = {}, bits = [], knell = null, flashT = -1, openT = -1;
  const reset = () => { shiv = {}; bits = []; knell = null; flashT = openT = -1; };

  function update(dt, G) {
    for (const id in shiv) if ((shiv[id] += dt) > .55) delete shiv[id];
    for (const b of bits) { b.t += dt; b.vy -= 22 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; }
    bits = bits.filter(b => b.t < 1.6);
    if (knell) { knell.t += dt; if (knell.t > DOWN + .2) knell = null; }
    if (flashT >= 0 && (flashT += dt) > .8) flashT = -1;
    if (openT >= 0 && openT < 9) openT += dt;
    if (G.L.HIGH && openT < 0 && G.keep.eggs.includes('visor')) openT = 9; // a loaded save: open, the blink long over
  }

  function events(G, fx) {
    if (!G.L.HIGH) return 0;
    for (const e of G.ev) {
      if (e.type === 'clink') { shiv[e.id] = 0; fx?.sparks(e.x, e.y, 7, 2.4); }
      else if (e.type === 'knell') { knell = { t: 0, n: G.ev.some(o => o.type === 'egg' && o.id === 'knell') ? 9 : 5, at: null }; fx?.sparks(e.x, e.y - .4, 10, 3); }
      else if (e.type === 'flash') flashT = 0;
      else if (e.type === 'egg' && e.id === 'visor') { openT = 0; fx?.puff(VISOR.at[0] + .5, VISOR.at[1] + .5, -.4, 14, DUST, { v: 1.3, size: .2, a: .5 }); }
      else if (e.type === 'pull' && HUNG.includes(e.id)) shed(G, e.id);
    }
    return 0; // the jolt and the dust of a pull are view/trainer.js's, as at every ring
  }

  // What tears off when a thing is pulled: loose stones from under it, seen only while they fall.
  function shed(G, id) {
    for (const o of G.pulls) if (o.id === id) for (let i = 0; i < 9; i++) {
      const k = bits.length;
      bits.push({ x: mix(o.x0, o.x1, noise(k + 1)), y: (id === 'arm' ? o.y1 : o.y1 + (o.y1 - o.y0)) - .5 - noise(k + 2) * .7, z: -.6 + noise(k + 3) * .5, vx: (noise(k + 4) - .5) * 3, vy: noise(k + 5) * 2.5, a: noise(k) * 6, va: (noise(k + 6) - .5) * 12, s: .1 + noise(k + 7) * .2, t: 0 });
    }
  }

  // The ring of a thing that was only touched shivers with it (finds.js draws the ring).
  function jolt(G, t) {
    const id = Object.keys(shiv)[0], o = id && G.pulls?.find(o => o.id === id), ring = o && G.L.RINGS.find(r => r.id === o.ring); if (!ring) return null;
    const e = 1 - shiv[id] / .55; return { ring, dx: Math.sin(t * 74) * .075 * e, dy: Math.cos(t * 59) * .03 * e, clink: true };
  }

  // ---- drawing helpers
  const links = (c, a, b) => {
    const d = V.sub(b, a), l = V.len(d); if (l < .05) return; const n = Math.max(1, Math.round(l / PITCHED)), u = V.mul(d, 1 / l);
    // A link is some hundred triangles: those outside the picture are left out.
    const top = c.cam.y + c.cam.z * .65 + .4, side = c.cam.z * .55 * (globalThis.innerWidth / globalThis.innerHeight || 16 / 9) + .6;
    for (let i = 0; i < n; i++) { const p = V.add(a, V.mul(d, (i + .5) / n)); if (p[1] < top && Math.abs(p[0] - c.cam.x) < side) drawLink(c.add, A, p, u, i); }
  };
  const block = (c, x0, x1, y0, y1, z0, z1, col = ST, mat = 12, roll = 0, bev = .05) => c.add(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...(roll ? ROLL(roll) : ID), x1 - x0, y1 - y0, z1 - z0, bev, ...col, 0]);
  // What one stands on: the solid's own width, top and thickness, a row of pale slabs with a dark line under their edge.
  function deck(c, x0, x1, y1, z0 = -.9, z1 = .8, col = LIT) {
    c.box(x0 + .03, x1 - .03, y1 - .3, y1 - .1, z0, z1 - .1, V.mul(ST, .8), 12, .03);
    const n = Math.max(1, Math.round((x1 - x0) / .8)), w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) c.box(x0 + i * w, x0 + (i + 1) * w - (i < n - 1 ? .025 : 0), y1 - .12, y1, z0, z1, V.mul(col, .94 + .12 * noise(i + x0)), 1, .025);
    c.box(x0 + .02, x1 - .02, y1 - .15, y1 - .12, z0, z1 - .04, SEAM, 1, .005);
  }
  // A course of broken blocks under a deck, from x = a to b.
  function course(c, a, b, y1, y0, z0, z1, seed, col = ST) {
    for (let x = a, i = 0; x < b - .08; i++) { let w = .34 + .36 * noise(seed + i); if (b - x - w < .22) w = b - x; const d = noise(seed + i + 40) * .09; block(c, x + .015, x + w - .015, y0 - d, y1 - .012, z0, z1 - noise(seed + i + 20) * .16, V.mul(col, .82 + .34 * noise(seed + i + 60)), 12, (noise(seed + i + 80) - .5) * .09); x += w; }
  }
  const leaf = (c, x, y, z, s, k) => c.add(IVY, [x, y, z, 9, ...Q.mul(YAW(k * 2), ROLL((noise(k) - .5) * 1.2)), s, s, s * 1.1, 0, ...V.mul(COL.leaf, .8 + .5 * noise(k + 3)), 0]);
  function strand(c, x, y, z, len, k) { // a root or a tendril that came along
    let p = [x, y, z]; for (let i = 0; i < 4; i++) { const q = [p[0] + (noise(k + i) - .5) * .16, p[1] - len / 4, z]; c.seg(c.add, p, q, .05 - i * .008, .042 - i * .008, COL.bark, 6); p = q; }
    leaf(c, p[0], p[1] + .05, z + .05, .24, k); leaf(c, x + .04, y - len * .45, z + .05, .3, k + 5);
  }
  // Sand and grit out of what strains at its chain.
  function grit(c, x0, x1, y) {
    for (let n = 0; n < 30; n++) {
      const k = n % 3, f = (c.t * 2.1 + (n / 3 | 0) / 10 + k * .29) % 1, x = mix(x0, x1, [.12, .48, .85][k]) + .05 * Math.sin(n * 7), h = y - 1.5 * f * f, w = .034 - .018 * f;
      c.late(SPH, [x, h, .1, 3, 0, 0, 0, 1, w, w * (1.6 + 4 * f), w, 0, .42, .36, .27, .5]);
    }
  }
  function glint(c, x, y, z, k) { // a short star of light; k 0..1 through it
    const s = Math.sin(Math.min(1, k) * PI); if (s < .02) return;
    for (const [a, l] of [[.5, 1.1], [.5 + PI / 2, .7]]) c.late(BOX, [x, y, z, 5, ...ROLL(a + k), l * s, .028 * s, .02, .008, 1, .92, .65, 4 * s]);
    c.P.push(x, y, z + .05, .9 * s, .5 * s, .4 * s, .2 * s, 0);
  }

  // ---- what hangs at a ring
  // One pull: its parts, the ring, and how it is held. While it is up, chains from above carry it and a short taut one ties
  // it to the ring; torn loose it hangs from the ring alone.
  function hung(G, c, id, body) {
    const parts = G.pulls.filter(o => o.id === id); if (!parts.length) return;
    const ring = G.L.RINGS.find(r => r.id === parts[0].ring), up = parts[0].st === 'up';
    const held = up && c.jolt?.ring === ring, dx = held ? c.jolt.dx : 0, dy = held ? c.jolt.dy : 0, r = { x: ring.x + dx, y: ring.y + dy };
    body(parts.map(o => ({ x0: o.x0 + dx, x1: o.x1 + dx, y0: o.y0 + dy, y1: o.y1 + dy })), r, up, parts[0].st);
    if (held && !c.jolt.clink) for (const o of parts) grit(c, o.x0 + dx, o.x1 + dx, o.y0 + dy - (id === 'arm' ? .25 : .5));
    if (up && shiv[id] !== undefined) glint(c, r.x + .26, r.y + .24, .3, shiv[id] / .45);
  }
  const carried = (c, x, y, z = -.45) => links(c, [x, y, z], [x, y + 6.5, z]); // from somewhere above the picture

  // A. A piece of the mausoleum's wall, its underside broken off ragged.
  function wall(c, [o], r, up) {
    const { x0, y1 } = o;
    deck(c, o.x0, o.x1, y1);
    course(c, x0 + .03, o.x1 - .03, y1 - .3, y1 - .66, -.95, -.12, 11);
    course(c, x0 + .12, o.x1 - .34, y1 - .66, y1 - 1.0, -.95, -.14, 23);
    if (up) {
      course(c, x0 + .34, o.x1 - .62, y1 - 1.0, y1 - 1.33, -.9, -.16, 37, V.mul(ST, .95));
      course(c, x0 + .74, x0 + 1.32, y1 - 1.33, y1 - 1.62, -.85, -.2, 51, V.mul(ST, .9));
      block(c, o.x1 - .6, o.x1 - .24, y1 - 1.3, y1 - 1.04, -.8, -.25, ST, 12, -.45);
      // Still clinging by its mortar, on both sides of the ring: this is what reaches down into the picture.
      for (const [x, y, w, h, a] of [[.42, 1.52, .46, .36, .16], [.3, 1.86, .34, .3, -.3], [1.62, 1.5, .5, .34, -.12], [1.7, 1.84, .4, .32, .22], [1.58, 2.12, .28, .24, -.4]]) block(c, x0 + x - w / 2, x0 + x + w / 2, y1 - y - h / 2, y1 - y + h / 2, -.6, -.2, V.mul(ST, 1.02), 12, a, .06);
      strand(c, x0 + .34, y1 - 2.0, -.16, .7, 33); strand(c, x0 + 1.68, y1 - 2.2, -.16, .75, 39);
      strand(c, x0 + .3, y1 - .95, -.1, 1.35, 3); strand(c, x0 + 1.55, y1 - 1.25, -.12, .9, 17); strand(c, o.x1 - .12, y1 - .6, -.1, 1.1, 29);
      for (const x of [o.x0 + .16, o.x1 - .16]) carried(c, x, y1 - .05);
      links(c, [r.x, r.y + .28, -.06], [r.x, y1 - .7, -.06]);
    } else {
      course(c, x0 + .55, o.x1 - .7, y1 - 1.0, y1 - 1.22, -.9, -.2, 41, V.mul(ST, .9));
      for (const [s, x] of [[-1, o.x0 + .16], [1, o.x1 - .16]]) links(c, [r.x + s * .14, r.y - .05, .0], [x, y1, .84]);
    }
    leaf(c, x0 + .18, y1 - .42, -.04, .34, 8); leaf(c, o.x1 - .14, y1 - .36, -.04, .28, 9);
  }

  // B. Torn-off eaves: a cornice with its little teeth, broken rafters, a few slates still on their nails.
  function eaves(c, o, seed) {
    const { x0, x1, y1 } = o;
    deck(c, x0, x1, y1, -.9, .8);
    block(c, x0 + .05, x1 - .05, y1 - .5, y1 - .3, -.95, .34, COL.warm);
    for (let x = x0 + .2; x < x1 - .12; x += .3) c.box(x - .075, x + .075, y1 - .66, y1 - .48, .1, .42, V.mul(LIT, .9), 1, .02);
    for (let x = x0 + .3, i = 0; x < x1 - .15; x += .52, i++) { const l = .32 + .22 * noise(seed + i); block(c, x - .08, x + .08, y1 - .52 - l, y1 - .46, -.75, -.4, V.mul(COL.wood, .9), 6, (noise(seed + i + 9) - .5) * .7, .02); }
    for (const [x, s] of [[x0 + .01, 1], [x1 - .14, -1]]) block(c, x, x + .13, y1 - .62, y1 - .26, -.7, .5, COL.warm, 12, s * .2);
  }
  function perch(c, [a, b], r, up) {
    eaves(c, a, 5); eaves(c, b, 71);
    if (up) {
      const { x0, y1 } = a;
      block(c, x0 + .45, x0 + 2.0, y1 - .86, y1 - .6, -.8, -.2, V.mul(COL.wood, 1.15), 6, -.07, .03);
      course(c, x0 + .86, x0 + 1.55, y1 - .82, y1 - 1.08, -.85, -.18, 63, COL.warm);
      for (let i = 0; i < 7; i++) { const x = x0 + .18 + i * .2 + (i > 4 ? .75 : 0), y = y1 - .9 - .34 * noise(i + 90); block(c, x - .13, x + .13, y - .17, y + .17, -.42 - .02 * i, -.36 - .02 * i, V.mul([.13, .11, .12], .8 + .5 * noise(i + 4)), 1, (noise(i + 12) - .5) * 1.1, .02); }
      block(c, x0 - .3, x0 + .95, y1 - .92, y1 - .8, -.3, -.12, COL.iron, 4, .42, .03); // the gutter board, swinging
      for (const [x, l, a] of [[.42, 1.25, -.2], [1.92, 1.45, .16]]) block(c, x0 + x - .09, x0 + x + .09, y1 - .8 - l, y1 - .7, -.6, -.36, V.mul(COL.wood, 1.2), 6, a, .03); // snapped rafters
      for (const [x, y, a] of [[.3, 1.72, .5], [.62, 1.98, -.3], [1.78, 1.82, -.45], [2.08, 2.12, .2]]) block(c, x0 + x - .14, x0 + x + .14, y1 - y - .19, y1 - y + .19, -.34, -.28, [.17, .14, .15], 1, a, .02);
      strand(c, x0 + 2.2, y1 - .65, -.1, 1.5, 43); strand(c, x0 + .12, y1 - .6, -.1, 1.4, 47);
      for (const x of [a.x0 + .16, a.x1 - .16]) carried(c, x, a.y1 - .05);
      links(c, [b.x1 - .16, b.y1, -.45], [b.x1 - .16, b.y1 + 5, -.45]); links(c, [b.x0 + .14, b.y0, -.35], [b.x0 + .14, a.y1, -.35]);
      links(c, [r.x, r.y + .28, -.06], [r.x, a.y1 - .98, -.06]);
    } else {
      for (const [s, x] of [[-1, a.x0 + .16], [1, a.x1 - .16]]) links(c, [r.x + s * .14, r.y - .05, .0], [x, a.y1, .84]);
      links(c, [r.x + .2, r.y - .1, .0], [b.x1 - .18, b.y1, .84]);
    }
  }

  // C. The plates that carry him on the knight's arm: stone slabs exactly on the solids, strapped round the arm behind them.
  function plates(c, parts, phi) {
    for (const o of parts) {
      deck(c, o.x0, o.x1, o.y1, -.85, .7);
      c.box(o.x0 + .04, o.x1 - .04, o.y1 - .04, o.y1, .69, .72, [.42, .45, .50], 1, .005, ID, .36); // the lit edge he lands on
      const x = (o.x0 + o.x1) / 2, axis = SHOULDER[1] + (x - SHOULDER[0]) * Math.tan(phi), low = Math.min(axis - .5, o.y1 - .45), strap = [.13, .10, .085];
      for (const s of [-1, 1]) {
        const sx = x + s * .42; c.box(sx - .055, sx + .055, low, o.y1 - .08, -.5, -.36, strap, 4, .02);
        c.add(SPH, [sx, o.y1 - .21, .72, 4, 0, 0, 0, 1, .09, .09, .06, 0, .34, .28, .18, 0]);
      }
      c.box(x - .47, x + .47, low - .07, low + .04, -.5, -.36, strap, 4, .02);
      c.box(o.x0 + .1, o.x1 - .1, o.y0 - .05, o.y0 + .02, -.8, .5, DK, 12, .03);
    }
  }
  function arm(c, parts, r, up) {
    const [fore] = parts, phi = armAngle(fore.y1), q = ROLL(phi), u = [Math.cos(phi), Math.sin(phi), 0];
    const root = V.sub(SHOULDER, Q.rot(q, ARM_END)), along = s => [SHOULDER[0] + u[0] * s, SHOULDER[1] + u[1] * s, SHOULDER[2]];
    // Down, the arm lies in the shade of its own plates and the pillar: it gets a paler stone, a cool light of its own out of the
    // upper left (a model's emission), and a small cool lamp under the two plates he comes to first.
    const low = clamp(-phi / .7, 0, 1);
    if (low > 0) for (const o of parts.slice(0, 2)) { const x = (o.x0 + o.x1) / 2; c.lights.push({ x, y: SHOULDER[1] + (x - SHOULDER[0]) * Math.tan(phi) - .15, z: -.1, r: 1.7, c: [.16 * low, .26 * low, .48 * low] }); }
    if (A.has('knightarm')) c.add(A.ids.knightarm, [...root, 10, ...q, ARM_H, ARM_H * THICK, ARM_H * .9, 0, mix(1.0, .98, low), mix(1.14, 1.34, low), mix(1.45, 1.9, low), mix(.06, .24, low)]);
    else { // stand-in: a stone arm with three flat places and a long blade
      c.seg(c.add, SHOULDER, along(3.9), .95, .7, V.mul(COL.warm, 1.05), 12);
      for (const s of [.7, 2.05, 3.2]) c.add(BOX, [...V.add(along(s), Q.rot(q, [0, .42, 0])), 12, ...q, .8, .2, .8, .05, ...COL.warm, 0]);
      c.add(BOX, [...along(4.25), 4, ...q, .22, .95, .5, .04, ...COL.iron, 0]); c.add(BOX, [...along(5.7), 4, ...q, 2.7, .34, .14, .05, .34, .34, .36, 0]);
    }
    // Seen from the side the model's arm is a smooth shaft: the cop at the elbow and the bands of the vambrace make it an arm.
    const band = [mix(.17, .24, low), mix(.15, .24, low), mix(.12, .25, low)];
    for (const [at, d, len] of [[2.5, .74, .16], [4.85, .76, .14], [5.35, .72, .14]]) c.seg(c.add, along(at - len / 2), along(at + len / 2), d, d, band, 1);
    c.add(SPH, [...along(3.85), 1, ...q, .95, .95, .8, 0, ...band, 0]);
    plates(c, parts, phi);
    const ring = [r.x, r.y, -.2];
    if (up) for (const s of [5.0, 6.4]) { const p = along(s); links(c, [ring[0] + (s > 5.5 ? .14 : -.14), ring[1] + .28, -.2], [p[0], p[1] - .12, -1.0]); c.add(TOR, [p[0], p[1], -1.2, 4, ...Q.mul(YAW(PI / 2), PITCH(PI / 2)), .5, .7, .5, .1, .5, .46, .4, 0]); }
    else { links(c, [r.x - .14, r.y - .05, .0], [fore.x1 - .12, fore.y1, .74]); const p = along(6.3); links(c, [r.x + .14, r.y - .05, -.2], [p[0], p[1] + .1, -1.0]); }
  }

  // ---- the knight himself: there from the first visit, on a plinth of his own behind the pillar
  function knight(G, c) {
    const { x, y, z, h } = KNIGHT;
    c.box(x - 2.05, x + 2.05, y - .42, y, z - 1.0, z + .72, V.mul(LIT, .72), 1, .06); c.box(x - 1.85, x + 1.85, y - .7, y - .4, z - .95, z + .6, V.mul(ST, .8), 12, .05);
    c.box(x - 1.45, x + 1.45, -6, y - .68, z - .9, z + .3, V.mul(ST, .62), 12, .08);
    for (const yy of [8.6, 4.2, 0]) c.box(x - 1.6, x + 1.6, yy, yy + .34, z - .95, z + .42, V.mul(ST, .75), 1, .06);
    c.box(x - .95, x + .95, 4.9, 8.0, z + .24, z + .34, V.mul(ST, .34), 12, .05);
    if (A.has('knight')) c.add(A.ids.knight, [x, y, z, 10, ...ID, h, h, KD, 0, .88, 1.08, 1.5, .02]);
    else {
      const S = V.mul(COL.warm, .95), ball = (dx, dy, w, hh, d) => c.add(SPH, [x + dx, y + dy, z, 1, 0, 0, 0, 1, w, hh, d, 0, ...S, 0]), limb = (a, b, w) => c.seg(c.add, [x + a[0], y + a[1], z], [x + b[0], y + b[1], z], w, w * .85, S, 12);
      c.box(x - 1.6, x + 1.6, y, y + .6, z - .8, z + .8, S, 12, .08);
      for (const s of [-1, 1]) limb([s * .75, .6], [s * .5, 2.9], .85);
      ball(0, 3.9, 3.0, 2.8, 1.9); ball(0, 5.0, 2.3, 1.4, 1.5); ball(-.1, 6.5, 1.55, 1.8, 1.4); ball(-.1, 7.75, .45, 1.0, .45); ball(-.95, 4.9, .9, .9, .9);
      limb([.9, 5.0], [1.95, 3.9], .65); limb([1.95, 3.9], [1.15, 3.35], .55);
    }
    visor(c, G);
  }

  function visor(c, G) {
    const [x, y, z] = VISOR.at, { h } = VISOR, open = G.keep.eggs.includes('visor'), k = open ? ease(clamp((openT < 0 ? 9 : openT) / .3, 0, 1)) : 0;
    const full = A.has('visor'), yaw = YAW(PI / 4), fwd = [Math.SQRT1_2, 0, Math.SQRT1_2], side = [Math.SQRT1_2, 0, -Math.SQRT1_2];
    const spot = (f, s, dy) => [x + fwd[0] * f + side[0] * s, y + dy, z + fwd[2] * f + side[2] * s];
    if (open) { // the dark in the helmet, and what looks out of it
      c.add(BOX, [...spot(.56, 0, .48), 5, ...yaw, 1.0, .5, .34, .16, .004, .004, .006, 0]);
      const t = openT < 0 ? 9 : openT, shut = t > 1.25 && t < 1.42, a = clamp((t - .45) / .5, 0, 1);
      if (a > 0) for (const s of [-.21, .21]) {
        const p = spot(.76, s, .5);
        c.late(SPH, [...p, 5, ...yaw, .12, shut ? .012 : .055 * a, .05, 0, 1, .70, .28, 1.9 * a]);
        if (!shut) c.P.push(p[0], p[1], p[2] + .1, .3, .12 * a, .075 * a, .025 * a, 0);
        c.add(BOX, [p[0], p[1] + .06, p[2] + .02, 1, ...Q.mul(yaw, ROLL(s > 0 ? -.2 : .2)), .19, .05, .06, .015, ...V.mul(COL.warm, .5), 0]); // tired lids
      }
    }
    const pivot = [0, .5 * h, -.06 * h], tip = PITCH(VISOR.open * k), q = Q.mul(yaw, tip), at = V.add([x, y, z], Q.rot(yaw, V.sub(pivot, Q.rot(tip, pivot))));
    if (full) c.add(A.ids.visor, [...at, 10, ...q, h, h, h * .9, 0, 1.05, 1.28, 1.7, .02]);
    else if (open) c.add(BOX, [...V.add(at, Q.rot(q, [0, .5 * h, .75])), 4, ...q, 1.2, .5, .12, .05, .3, .28, .25, 0]);
  }

  // ---- ledges of their own: the two higher places, each on a slim pier behind the path
  function ledge(c, s, fat) {
    const { x0, x1, y1 } = s, x = (x0 + x1) / 2, w = Math.min(1.1, (x1 - x0) * .4);
    deck(c, x0, x1, y1, -1.5, 1.0);
    if (fat) { course(c, x0 + .12, x1 - .12, y1 - .3, y1 - .62, -1.5, .5, 101); course(c, x0 + .45, x1 - .45, y1 - .62, y1 - .95, -1.6, .2, 131, V.mul(ST, .85)); }
    else { c.box(x0 + .22, x1 - .22, y1 - .55, y1 - .3, -1.5, .5, ST, 1, .06); course(c, x0 + .5, x1 - .5, y1 - .55, y1 - .9, -1.55, .1, 111, V.mul(ST, .85)); }
    c.box(x - w * .75, x + w * .75, y1 - 1.3, y1 - .85, -2.1, -.7, ST, 1, .06);
    c.box(x - w / 2, x + w / 2, 0, y1 - 1.25, -2.05, -1.25, V.mul(ST, .8), 12, .06);
    leaf(c, x0 + .3, y1 - .55, .55, .4, 21); leaf(c, x1 - .5, y1 - .75, .2, .34, 22);
  }

  // ---- the little tower with the bell, and what answers it
  function belfry(G, c) {
    const { x, beam, z, h } = BELL_AT, foot = G.L.SOLIDS.find(s => s.hid && s.x0 < x && s.x1 > x)?.y1; if (foot === undefined) return;
    if (A.has('belfry')) c.add(A.ids.belfry, [x, foot, z, 10, ...ID, 3, 3, 2.1, 0, 1.2, 1.18, 1.15, 0]);
    else {
      for (const sx of [-.72, .72]) for (const sz of [-.4, .4]) c.box(x + sx - .11, x + sx + .11, foot, foot + 2.1, z + sz - .11, z + sz + .11, COL.warm, 12, .04);
      c.add(CYL, [x, foot + 2.55, z, 1, ...ID, 1.95, .9, 1.3, .04, ...DK, 0]); c.box(x - .7, x + .7, beam, beam + .14, z - .08, z + .08, COL.wood, 6, .03);
    }
    const t = knell?.t ?? -1, sw = (t >= 0 ? Math.sin(t * 7.5) * .62 * Math.exp(-t * 1.3) : 0) + Math.sin(c.t * .9) * .02, q = ROLL(sw), at = V.add([x, beam, z + .05], Q.rot(q, [0, -h * .93, 0])), hot = t >= 0 ? Math.exp(-t * 1.6) : 0;
    if (!c.model('bell', ...at, h, q, [1.9, 1.65, 1.35], .08 + .5 * hot)) c.add(BELL, [...V.add([x, beam, z + .05], Q.rot(q, [0, -h * .55, 0])), 4, ...q, h * .8, h * .85, h * .8, 0, .5, .34, .16, hot]);
    c.lights.push({ x: x - .3, y: beam - 1, z: .9, r: 3.2, c: [.55 + 2 * hot, .4 + 1.5 * hot, .2 + .6 * hot] });
    if (t < 0) return;
    for (let i = 0; i < 3; i++) { // rings of light
      const u = t - i * .22; if (u < 0 || u > .9) continue; const d = .7 + u * 3.4, a = (1 - u / .9) ** 2;
      // Soft glows close enough to run into one another: a torus this wide shows its corners.
      const n = Math.ceil(d * 26);
      for (let k = 0; k < n; k++) { const w = k / n * Math.PI * 2; c.P.push(x + Math.cos(w) * d / 2, beam - .4 + Math.sin(w) * d / 2, z + .5, .17, .34 * a, .26 * a, .12 * a, 0); }
    }
    c.P.push(x, beam - .4, z + .4, 2.2 * hot, .3 * hot, .2 * hot, .08 * hot, 0);
  }

  // Hands out of graves along the lower edge of what one sees. Where they stand side by side is settled when the bell has just
  // been struck; the edge itself is asked every frame, since the camera comes after him and would leave them hanging in the sky.
  function hands(c) {
    if (!knell) return;
    const cam = c.cam, dist = cam.z / (2 * Math.tan(.28)), reach = z => cam.z / 2 * (dist - z) / dist;
    knell.at ||= Array.from({ length: knell.n }, (_, i) => {
      const z = -2.2 - 2.6 * noise(i + 200), u = ((i + .5) / knell.n - .5) * 2 + (noise(i + 210) - .5) * .5 / knell.n * 4;
      return { x: cam.x + u * reach(z) * 1.6, z, d: .04 + .3 * noise(i + 220), s: .9 + .3 * noise(i + 230), k: i };
    });
    for (const g of knell.at) {
      const t = knell.t - g.d, up = ease(clamp(t / .22, 0, 1)) * (1 - ease(clamp((t - 2.15) / .5, 0, 1))), graves = ease(clamp((t + .08) / .2, 0, 1)) * (1 - ease(clamp((t - 2.4) / .35, 0, 1)));
      if (graves <= 0) continue;
      const base = cam.y - reach(g.z) - .2 - .9 * (1 - graves), wave = Math.sin(t * 13 + g.k * 2) * .42 * clamp((t - .22) * 5, 0, 1);
      c.add(SPH, [g.x, base, g.z, 2, ...ID, 1.5 * g.s, .7 * g.s, .9, 0, ...V.mul(COL.earth, .9), 0]);
      if (!c.model(g.k % 2 ? 'celtic' : 'grave_a', g.x + (g.k % 2 ? .42 : -.42), base, g.z - .35, .95 * g.s, YAW((noise(g.k) - .5) * .5), [1.1, 1.1, 1.15])) c.box(g.x + .25, g.x + .7, base, base + .8 * g.s, g.z - .45, g.z - .25, V.mul(ST, .8), 1, .12);
      const elbow = [g.x - wave * .12, base + .1 + .62 * up * g.s, g.z], wrist = [elbow[0] + Math.sin(wave) * .5 * g.s, elbow[1] + Math.cos(wave) * .5 * g.s * up, g.z], q = ROLL(-wave);
      c.seg(c.add, [g.x, base - .2, g.z], elbow, .17 * g.s, .13 * g.s, V.mul(BONE, 1.1), 3, .1); c.seg(c.add, elbow, wrist, .12 * g.s, .10 * g.s, V.mul(BONE, 1.1), 3, .1);
      c.add(SPH, [...elbow, 3, ...ID, .19 * g.s, .19 * g.s, .19 * g.s, 0, ...BONE, .1]);
      const fist = .66 * g.s;
      if (!c.model('fist', ...wrist, fist, Q.mul(q, YAW(PI / 2)), [1.9, 1.75, 1.5], .16)) for (let f = -2; f < 3; f++) c.seg(c.add, wrist, V.add(wrist, Q.rot(ROLL(-wave - f * .34), [0, fist * (f ? .55 : .62), 0])), .085, .05, BONE, 3, .14);
      c.P.push(wrist[0], wrist[1] + .2, g.z + .2, .9 * up, .02, .065, .05, 0);
    }
  }

  // ---- the golden frame, the curtain, the likeness
  // Every part of him goes into the picture flat and brown: the axis of each piece that points at us is pressed thin.
  const sepia = (c, plane) => (m, d) => {
    const o = d.slice(), q = [d[4], d[5], d[6], d[7]], deep = [0, 1, 2].map(i => Math.abs(Q.rot(q, [+(i === 0), +(i === 1), +(i === 2)])[2])), axis = deep.indexOf(Math.max(...deep));
    o[2] = plane + (d[2] - plane) * .16; o[8 + axis] *= .2;
    const lum = clamp(d[12] * .3 + d[13] * .55 + d[14] * .15, 0, 1.5);
    if (d[3] === 10) { o[12] = .95 * lum; o[13] = .70 * lum; o[14] = .42 * lum; o[15] = .07; }
    else { const k = d[3] === 5 ? 1 : .09 + .62 * Math.min(1, lum); o[3] = d[3] === 5 ? 5 : 1; if (m > 6) o[11] = 0; o[12] = k; o[13] = k * .70; o[14] = k * .42; o[15] = d[3] === 5 ? .7 : .1; }
    c.add(m, o);
  };
  function likeness(c, x, y, pose) {
    const [f, how, armour, away, hx, hy, stride] = pose || [1, 0, 1, 0, 0, 0, 0], z = FRAME.z - .1, s = 1.32, turn = f < 0 ? -PI + .5 : -.5, sink = sepia(c, z);
    const rig = new D.Rig(sink, [x - f * .08, y + .2, z], YAW(turn), s, .42);
    const o = D.drawHero(rig, { speed: how === 1 ? 1 : 0, phase: stride * 2.75, ground: how !== 2, vy: how === 2 ? 4 : 0, thr: 0, armour, gild: armour > 1 ? 1 : 0, t: 1, away: away ? 1 : 0, idle: 0, land: 0, ha: 0, kick: -1, bare: false, iron: false, hang: null, fling: false, stand: false, give: 0 });
    D.collar(rig, o.neck);
    const head = away ? [x + clamp(hx * s, -.4, .4), y + .2 + clamp(hy * s, .35, 1.85), z + .05] : rig.at([o.neck[0] + .055, o.neck[1] + .275, 0]);
    D.drawSkull(new D.Rig(sink, head, Q.mul(YAW(turn), ROLL(-.04)), s, .4), 7, 0, 0, 0);
  }
  function frame(G, c) {
    const { x, y, h: open } = G.L.HIGH.frame, foot = y - FRAME.sill, z = FRAME.z, top = y + open, taken = G.keep.eggs.includes('still'), still = G.half?.still;
    if (A.has('goldframe')) c.add(A.ids.goldframe, [x, foot, z, 10, ...ID, FRAME.h, FRAME.h, FRAME.h * .8, 0, 1.45, 1.28, .95, .1]);
    else {
      for (const s of [-1, 1]) c.box(x + s * 1.14 - .17, x + s * 1.14 + .17, y - .3, top + .2, z - .15, z + .15, GILT, 4, .07);
      c.box(x - 1.31, x + 1.31, top, top + .34, z - .16, z + .16, GILT, 4, .08); c.box(x - 1.31, x + 1.31, y - .34, y, z - .16, z + .16, GILT, 4, .08);
      c.add(SPH, [x, top + .5, z, 3, ...ID, .42, .4, .3, 0, ...BONE, 0]); for (const s of [-1, 1]) c.add(SPH, [x + s * .09, top + .52, z + .15, 0, ...ID, .1, .11, .05, 0, .01, .01, .01, 0]);
    }
    c.lights.push({ x, y: top + .5, z: .6, r: 2.2, c: [.6, .46, .22] });
    if (taken) {
      c.box(x - FRAME.half, x + FRAME.half, y, top, z - .24, z - .2, [.006, .004, .002], 5, .005);
      c.add(SPH, [x, y + 1.35, z - .19, 5, ...ID, 1.55, 2.2, .03, 0, .034, .021, .010, 1]);
      likeness(c, x, y, G.keep.pose);
    }
    if (still !== undefined) { // the curtain comes down over the opening
      const k = clamp(still / .2, 0, 1), drop = (1 - k * k) * Math.max(3.4, c.cam.y + c.cam.z * .55 + .2 - y), sway = k < 1 ? 0 : Math.sin(still * 26) * .025 * Math.max(0, 1 - (still - .2) * 3), ch = 2.95, cy = y - .04 + drop;
      if (A.has('curtain')) c.add(A.ids.curtain, [x + sway, cy, -.26, 8, ...ROLL(sway * .4), ch, ch, ch * .8, 0, .34, .006, .016, .1]);
      else {
        for (let i = 0; i < 9; i++) c.add(CYL, [x - .92 + i * .23 + sway, cy + 1.35, -.26 + .05 * (i % 2), 8, ...ID, .28, 2.7, .2, .95, .36 + .06 * (i % 2), .012, .018, .08]);
        c.seg(c.add, [x - 1.1, cy + 2.72, -.22], [x + 1.1, cy + 2.72, -.22], .1, .1, [.6, .45, .15], 4);
      }
    }
    if (flashT >= 0) {
      const a = (1 - flashT / .8) ** 2;
      c.lights.push({ x, y: y + 1.4, z: 1.2, r: 6, c: [3.6 * a, 3.3 * a, 2.6 * a] });
      c.P.push(x, y + 1.35, .25, 3.6, .55 * a, .5 * a, .4 * a, 0); c.P.push(x, y + 1.35, .3, 1.6, 1.1 * a, 1.05 * a, .9 * a, 0);
      glint(c, x, y + 1.35, .4, flashT / .6);
    }
  }

  // Nothing of this picture throws a shadow of the skull's light (what goes into `late` does not): every piece would be drawn six
  // times more for it, seen or not, and the plates of the lowered arm would leave the arm behind them black.
  const unshadowed = c => ({
    ...c, add: c.late,
    box: (x0, x1, y0, y1, z0, z1, col, mat = 1, bev = .06, q = ID, em = 0) => c.late(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...q, x1 - x0, y1 - y0, z1 - z0, bev, ...col, em]),
    model: (n, x, y, z, h, q, col, em) => c.model(n, x, y, z, h, q, col, em, c.late),
  });
  function draw(G, view) {
    if (!G.L.HIGH || !G.pulls) return;
    const c = unshadowed(view), cam = c.cam, at = (x, r = 0) => Math.abs(x - cam.x) < cam.z * 1.35 + 3 + r;
    if (at(86) && c.near(86, 12.5)) hung(G, c, 'wall', (p, r, up) => wall(c, p, r, up));
    if (at(116.5) && c.near(116.5, 12.5)) hung(G, c, 'perch', (p, r, up) => perch(c, p, r, up));
    if (at(248, 4)) { knight(G, c); hung(G, c, 'arm', (p, r, up) => arm(c, p, r, up)); }
    const bell = G.L.SOLIDS.find(s => s.hid && s.x0 < BELL_AT.x && s.x1 > BELL_AT.x), hall = G.L.SOLIDS.find(s => s.hid && s.x0 < G.L.HIGH.frame.x && s.x1 > G.L.HIGH.frame.x);
    if (bell && at(BELL_AT.x, 1)) { ledge(c, bell, false); if (c.near(BELL_AT.x, 17)) belfry(G, c); }
    if (hall && at((hall.x0 + hall.x1) / 2, 2)) { ledge(c, hall, true); if (c.near(G.L.HIGH.frame.x, hall.y1 + 1.5)) frame(G, c); }
    hands(c);
    for (const b of bits) if (c.near(b.x, b.y)) c.add(BOX, [b.x, b.y, b.z, 12, ...ROLL(b.a), b.s * 1.3, b.s, b.s, .04, ...ST, 0]);
  }

  return { reset, update, events, draw, jolt };
}
