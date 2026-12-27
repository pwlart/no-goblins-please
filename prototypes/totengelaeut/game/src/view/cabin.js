// The picture of the boarded cabin with the armour (rules: sim/cabin.js, numbers: levels/secrets.js).
// Read from G, nothing here writes to G; only motion is remembered.
import { Q } from '../math.js';
import { BOX, SPH, CYL } from '../render/renderer.js';
import { board } from './roofs.js';

const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mod = (v, m) => ((v % m) + m) % m;
const ID = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a), FACE = Q.axis(0, 1, 0, -PI / 2), hash = v => mod(Math.sin(v * 127.1) * 43758.5453, 1);
const PLANK = [[.28, .17, .09], [.21, .125, .07], [.33, .21, .11]], DARK = [.14, .09, .05], IRON = [.12, .10, .10], SHINGLE = [[.16, .11, .09], [.12, .085, .075]], GLOW = [1.0, .62, .24], GILT = [.95, .64, .13], GILT_TINT = [4.6, 2.9, .5];
// The painting of the inside, and where the armour stands.
const PIC = { x: 213.5, y: 4.1, z: -1.5, h: 2.75, ratio: 768 / 1152 }, STAND = { x: 214.75, y: 4.2, z: -.55 };
const SPLINTERS = 1.6; // seconds they fly
// The plate over the armour (its words: task 4), seen once the boards are gone.
export const BOARDS_CABIN = { sign_cabin: { x: 214.55, y: 5.55, z: -.9, w: 1.7, h: .42 } };

export function createCabin(A) {
  let hung = null, was, flew = -1, bits = [];

  function reset() { was = undefined; flew = -1; bits = []; }

  // Splinters only when the boards go while one looks on; a save that has them broken shows them broken.
  function update(dt, G) {
    const w = G.L.CABIN && G.solids.find(o => o.egg === 'boards'), off = !!w?.off;
    if (was === false && off) {
      flew = 0;
      for (let i = 0; i < 30; i++) { const u = hash(i * 3.7), v = hash(i * 1.9 + 4), outer = i < 16; bits.push({ x: outer ? w.x0 + .15 : w.x0 - .2 - u * 3, y: w.y0 + v * (w.y1 - w.y0), z: outer ? (u - .5) * 1.8 : .72, vx: (outer ? 3.5 : -1) * (.3 + u), vy: 1 + v * 3, vz: (hash(i * 7.3) - .35) * 2.4, a: u * 6, spin: (hash(i * 5.1) - .5) * 18, len: .18 + .55 * hash(i * 2.3), c: i % 3, t: 0 }); }
    }
    was = off;
    if (flew >= 0 && (flew += dt) > SPLINTERS) { flew = -1; bits = []; }
    for (const b of bits) { b.t += dt; b.vy -= 18 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.spin * dt; }
  }

  function events(G, fx) {
    let jolt = 0;
    for (const e of G.ev) if (e.type === 'egg' && e.id === 'boards') { fx.puff(STAND.x, STAND.y + .9, .2, 18, [.9, .66, .2], { v: 1.6, up: 1, size: .09, life: 1, g: 1, add: true }); jolt = .05; }
    return jolt;
  }

  function armour(G, c) {
    const { x, y, z } = STAND, here = !G.keep.eggs.includes('boards');
    c.box(x - .28, x + .28, y, y + .07, z - .22, z + .22, DARK, 6, .02); c.seg(c.add, [x, y + .05, z], [x, y + 1.32, z], .09, .08, PLANK[0], 6); c.seg(c.add, [x - .3, y + 1.12, z], [x + .3, y + 1.12, z], .07, .07, PLANK[0], 6);
    if (!here) return;
    if (!c.model('breastplate', x, y + .52, z + .04, .78, FACE, GILT_TINT, .8)) { c.add(CYL, [x, y + .92, z, 4, ...ID, .58, .66, .36, .78, ...GILT, .5]); for (const s of [-1, 1]) c.add(SPH, [x + s * .31, y + 1.2, z, 4, ...ID, .28, .22, .3, 0, ...GILT, .5]); c.box(x - .2, x + .2, y + .5, y + .6, z - .2, z + .2, DARK, 6, .02); }
    // the cap of his office on top of the post
    c.add(CYL, [x, y + 1.45, z, 4, ...ID, .34, .2, .34, .84, ...GILT, .45]); c.add(BOX, [x, y + 1.37, z + .14, 4, ...ID, .34, .045, .24, .015, ...GILT, .5]);
    const g = Math.max(0, Math.sin(c.t * 2.1)) ** 24; if (g > .05) for (const [turn, len] of [[0, 1], [PI / 2, .7]]) c.add(BOX, [x + .1, y + 1.05, z + .3, 5, ...ROLL(.4 + turn), .42 * g * len, .018, .018, .005, 1, .92, .6, 5 * g]);
    c.P.push(x, y + .95, z + .35, 1.3, .16, .10, .025, 0);
    c.lights.push({ x: x - .1, y: y + 1.3, z: .9, r: 2.6, c: [.62, .46, .18] });
  }

  function shell(G, c) {
    // on posts over the stone below
    for (const x of [212.25, 215.45]) c.box(x - .14, x + .14, -1.5, 4.02, -1.5, -1.2, DARK, 6, .03);
    for (const [a, b] of [[[212.3, 1.5], [213.9, 4]], [[215.4, 1.5], [213.8, 4]]]) c.seg(c.add, [...a, -1.3], [...b, -1.3], .16, .16, DARK, 6);
    for (const o of G.solids) {
      if (!o.hid || o.off || o.x0 < 212 || o.x1 > 215.8 || o.y0 < 3.9 || o.y1 > 7.3) continue;
      const w = o.x1 - o.x0, h = o.y1 - o.y0;
      if (o.egg === 'boards') { // the boarded side: slats with the light between them
        const n = 6, s = h / n;
        for (let i = 0; i < n; i++) c.box(o.x0, o.x1, o.y0 + s * i + .03, o.y0 + s * (i + 1) - .09, -1.55, .8 + .05 * hash(i), PLANK[i % 3], 6, .03);
        for (let i = 0; i <= n; i++) c.box(o.x0 + .08, o.x0 + .14, o.y0 + s * i - .09, o.y0 + s * i + .03, -1.4, .66, GLOW, 5, .002, ID, 1.5);
      } else if (w > 1 && o.y0 < 5) { // the floor
        for (let x = o.x0, i = 0; x < o.x1 - .05; x += .55, i++) c.box(x + .012, Math.min(o.x1, x + .55) - .012, o.y0, o.y1, -1.6, .82, PLANK[i % 3], 6, .02);
      } else if (w > 1) { // the roof: a beam and shingles that slope towards him
        c.box(o.x0, o.x1, o.y0, o.y0 + .14, -1.7, .86, DARK, 6, .03);
        for (let j = 0; j < 3; j++) for (let x = o.x0 - .15 + (j % 2) * .2, i = 0; x < o.x1 + .05; x += .42, i++) c.box(x + .01, x + .41, o.y0 + .12 + j * .2, o.y0 + .36 + j * .2, .72 - j * .5, .98 - j * .5, SHINGLE[(i + j) % 2], 6, .03);
        c.box(o.x0 - .15, o.x1 + .1, o.y1 + .26, o.y1 + .38, -.9, -.2, DARK, 6, .04);
      } else for (let z = -1.6, i = 0; z < .8; z += .4, i++) c.box(o.x0, o.x1, o.y0, o.y1, z + .01, Math.min(.8, z + .39), PLANK[i % 3], 6, .02); // the far side
    }
    // the back wall, behind the painting and around it
    for (let x = 212.4, i = 0; x < 215.45; x += .4, i++) c.box(x + .008, Math.min(215.5, x + .4) - .008, 4.2, 6.8, -1.72, -1.56 - .012 * (i % 2), PLANK[i % 2], 6, .015);
    if (!A.plane?.cabin) { // until the painting is there: the winding wheel and the stool
      for (let i = 0; i < 8; i++) c.add(BOX, [212.95, 5.35, -1.45, 4, ...ROLL(i * PI / 8), 1.0, .07, .07, .02, ...IRON, 0]);
      c.add(SPH, [212.95, 5.35, -1.42, 4, ...ID, .24, .24, .1, 0, ...IRON, 0]);
      for (let y = 5.85; y < 6.8; y += .16) c.add(SPH, [213.3, y, -1.45, 4, ...ID, .09, .17, .06, 0, ...IRON, 0]);
      c.add(CYL, [214.1, 4.68, -1.3, 6, ...ID, .42, .1, .42, 1, ...PLANK[2], 0]); for (const s of [-1, 1]) c.seg(c.add, [214.1 + s * .08, 4.64, -1.3], [214.1 + s * .19, 4.2, -1.3], .055, .055, DARK, 6);
      c.add(SPH, [213.4, 6.35, -1.4, 5, ...ID, .2, .28, .14, 0, ...GLOW, 2.0]);
    }
  }

  // Over its front, while they hold: planks nailed on with gaps, the light inside behind them.
  function front(c) {
    for (let x = 212.42, i = 0; x < 215.4; x += .46, i++) { const v = hash(i * 5.7), y0 = 4.08 + v * .12, y1 = 6.92 - hash(i * 3.1) * .14; c.box(x, x + .32 + .06 * v, y0, y1, .83, .93, PLANK[i % 3], 6, .025); for (const y of [y0 + .2, y1 - .2]) c.add(SPH, [x + .17, y, .945, 4, ...ID, .06, .06, .04, 0, ...IRON, 0]); }
    c.add(BOX, [213.95, 5.55, .99, 6, ...ROLL(.56), 3.7, .26, .09, .03, ...PLANK[1], 0]); c.add(BOX, [213.95, 5.45, 1.06, 6, ...ROLL(-.5), 3.55, .24, .08, .03, ...PLANK[0], 0]);
  }

  // What is left of them: stubs on their nails.
  function stubs(c) {
    for (let i = 0; i < 7; i++) { const x = 212.55 + i * .46, v = hash(i * 9.1); c.add(BOX, [x, i % 2 ? 6.84 - v * .12 : 4.18 + v * .08, .86, 6, ...ROLL((v - .5) * .5), .3, .22 + v * .25, .09, .02, ...PLANK[i % 3], 0]); }
    for (let i = 0; i < 9; i++) { const u = hash(i * 4.4); c.add(BOX, [216.3 + u * 3.2, 3.04, -.6 + hash(i) * 1.2, 6, ...ROLL((u - .5) * .3), .2 + u * .4, .05, .09, .01, ...PLANK[i % 3], 0]); }
  }

  function picture(c, near) {
    const R = c.R; if (!R?.addPlane) return;
    if (hung?.R !== R) hung = { R };
    if (hung.id === undefined) { if (!near || !A.plane?.cabin) return; hung.id = R.addPlane({ image: A.plane.cabin, x: PIC.x, y: PIC.y, z: PIC.z, w: PIC.h * PIC.ratio, h: PIC.h, par: 0, haze: -1, rim: 0, glow: .25, gain: 1.15, on: false }); }
    R.setPlane(hung.id, { on: near });
  }

  function draw(G, c) {
    const near = !!G.L.CABIN && c.near(214, 5) && c.cam.y + c.cam.z * .7 > 3.2; // from the catacombs below nothing of it shows
    picture(c, near);
    if (!near) return;
    const w = G.solids.find(o => o.egg === 'boards'), shut = w && !w.off;
    shell(G, c);
    armour(G, c);
    board(c, A, 'sign_cabin', BOARDS_CABIN.sign_cabin);
    const flick = .9 + .1 * Math.sin(c.t * 13) * Math.sin(c.t * 5.1);
    c.lights.push({ x: 213.35, y: 6.2, z: -.45, r: 4.2, c: [1.25 * flick, .72 * flick, .28 * flick] });
    if (shut) {
      front(c);
      for (let i = 0; i < 6; i++) c.P.push(212.8 + i * .5, 5.1 + hash(i) * 1.1, 1.1, .7, .10 * flick, .055 * flick, .015 * flick, 0);
      c.lights.push({ x: 216.4, y: 5.4, z: .9, r: 3.2, c: [.85 * flick, .48 * flick, .18 * flick] });
      // the rain that blows out between the boards
      for (let i = 0; i < 34; i++) {
        const u = mod(c.t * (1.5 + .6 * hash(i)) + i * .137, 1), y = 4.2 + .43 * (1 + i % 5) + (hash(i * 3) - .5) * .08, x = 215.8 + u * (1.1 + hash(i * 7)), fall = u * u * (1.3 + hash(i * 5)), a = (1 - u) * .9;
        for (let k = 0; k < 3; k++) c.P.push(x - k * .055, y - fall + k * .02, .2 + hash(i * 11) * .7, .045, .42 * a, .52 * a, .72 * a, 0);
      }
    } else if (flew < 0 || flew > .1) stubs(c);
    for (const b of bits) { const f = clamp((SPLINTERS - b.t) * 3); c.add(BOX, [b.x, b.y, b.z, 6, ...ROLL(b.a), b.len * f, .09 * f, .07 * f, .015, ...PLANK[b.c], .05]); }
  }

  return { reset, update, events, draw };
}
