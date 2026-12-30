// The picture of above the clouds: sky, chimneys, tiles, baskets (rules: sim/roofs.js, numbers: levels/secrets.js).
// Read from G, nothing here writes to G; only motion is remembered.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { TILE } from '../sim/roofs.js';
import { HINT_SIGNS } from './signs.js';

export const aloft = p => p.y > 40; // the office and the roofs lie over the cemetery's x
export const onRoofs = p => p.y > 40 && p.x < 300;

const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k, mod = (v, m) => ((v % m) + m) % m;
const ID = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a), hash = v => mod(Math.sin(v * 127.1) * 43758.5453, 1);
const CLAY = [[.50, .19, .09], [.40, .14, .08], [.57, .25, .11]], SLATE = [[.12, .06, .065], [.09, .05, .06]], BRICK = [.36, .15, .11], CAP = [.56, .50, .43], LATH = [.12, .075, .045], ROPE = [.55, .42, .23], WOOD = [.30, .19, .09];
// The shroud: warm linen, its hem, the thread in its creases, a mended patch and the cross stitched into it.
const LINEN = [.88, .73, .48], HEM = [.52, .34, .15], CREASE = [.52, .37, .18], PATCH = [.66, .47, .24], THREAD = [.24, .12, .05];
const FREEZE = .35; // how long the rules hold him after the catch (sim/roofs.js)
const HANG = 2.55, ROWS = 8, BAY = 9; // its knots that far under the walk; rows across the cloth; about how far from knot to knot
// The morning up there: a low warm sun from the left, no weather, no night. eyes: how much of the skull's light still shows.
const MORNING = { moon: [1.30, .98, .72], moonD: [-.55, .55, .62], moonAt: [.55, .08, -1], dawn: .42, night: 0, rain: 0, flash: 0, wet: 0, lightning: { x: 0, y: 0, k: 0 }, ring: [0, 0, 0, 0], toll: 0, eyes: .4 };
// The sea of clouds, two painted layers that drift against each other. par: how far a layer goes with him. at: where its
// line lies against the eye (the far one's horizon, the near one's tower tops); line: that line's height in the picture,
// from the bottom. sink: how far the layer drops away as he climbs.
const SKY = [
  { pic: 'clouds-far', z: -60, h: 58, ratio: 1932 / 724, rep: 3, par: .94, drift: .30, at: -1.2, line: .61, sink: .06 },
  { pic: 'clouds-near', z: -28, h: 19, ratio: 1872 / 724, rep: 4, par: .62, drift: -.75, at: -5.8, line: .82, sink: .22 },
];
// A third bank among the houses, just behind the walk: they stand in it. line: below the chimney he went from last.
const BANK = { z: -.95, h: 4.2, rep: 6, line: -5.35, par: .12, drift: .22 };
const LIFTED = .65; // seconds the cloud takes to clear after the basket
// The houses under the walk: dull and cool, so that what one stands on stays the warmest and clearest thing.
const WALLS = [[.20, .13, .14], [.17, .15, .17], [.23, .17, .13]], PANE = [.035, .028, .035], HAZE = [.22, .22, .32], AN = .62, RUN = 2.2, MID = .6 + RUN * .407; // MID: the middle of a slope under its walk
// A board that waits for its words (task 4 hangs the lettered one in its place, view/signs.js).
export const BOARDS_ALOFT = { sign_basket: { x: 160.1, y: 2.25, z: -.8, w: 2.5, h: .62, floor: 1.2 }, sign_tiles: { x: 108.3, y: 60.75, z: -.85, w: 2.6, h: .62, floor: 60 } };
// b: x of the middle, y of the lower edge, the size, and the floor its posts stand on (none: it is nailed to a wall). The
// words are a model of the same name (lettering, view/signs.js); until task 4 makes it, the board is bare.
export function board(c, A, name, b) {
  if (!c.near(b.x, b.y)) return;
  if (b.floor !== undefined) for (const s of [-.34, .34]) c.box(b.x + s * b.w - .04, b.x + s * b.w + .04, b.floor, b.y + .06, b.z - .12, b.z - .04, WOOD, 6, .01);
  c.box(b.x - b.w / 2, b.x + b.w / 2, b.y, b.y + b.h, b.z - .08, b.z, [.46, .31, .15], 6, .03);
  if (A.ids[name] !== undefined) c.late(A.ids[name], [b.x, b.y, b.z + .012, 10, 0, 0, 0, 1, b.h, b.h, b.h, 0, 1.15, 1.08, .95, .42]);
  else for (const s of [-.45, .45]) c.box(b.x + s * b.w - .035, b.x + s * b.w + .035, b.y + b.h - .125, b.y + b.h - .055, b.z, b.z + .03, [.5, .45, .35], 4, .02);
}

export function createRoofs(A) {
  const opened = new Map(); // how far each sheet hangs open, by its x0
  let hung = null, shards = [], veil = null, caught = null, flight = null, seen = null, cloths = null, fell = null, spans = null, spansOf = null, blocks = null, blocksOf = null, line = null, gone = new Map(), strain = new Map();

  function reset() { shards = []; veil = caught = flight = seen = fell = null; line = null; gone = new Map(); strain = new Map(); opened.clear(); }

  function update(dt, G) {
    for (const s of shards) { s.t += dt; s.vy -= 20 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; }
    if (shards.length) shards = shards.filter(s => s.t < s.life);
    if (veil && (veil.t -= dt) <= 0) veil = null;
    if (caught && (caught.t += dt) > 1.6) caught = null;
    if (flight) { flight.t += Math.max(0, G.t - flight.last) * flight.rate; flight.last = G.t; if (G.t >= flight.end - 1e-4 || !onRoofs(G.p)) flight = null; } // by the game's clock, as the rules free him by it
    const r = G.half?.roof; if (r && G.p.y < r.y - 2) fell = G.p.x;
    if (r && onRoofs(G.p)) for (const sp of stretches(G.solids)) { const o = opened.get(sp.x0), to = hangs(sp, r.y) ? 1 : 0; opened.set(sp.x0, o === undefined ? to : clamp(o + (to ? dt : -dt) / .4)); }
    const to = (r?.y ?? 60) + BANK.line; line = line === null || Math.abs(to - line) > 14 ? to : line + (to - line) * Math.min(1, dt * 2.5);
    for (const [k, v] of strain) if (v - dt * 3.5 > 0) strain.set(k, v - dt * 3.5); else strain.delete(k); // a tile he has left settles
  }

  function events(G, fx, inp) {
    let jolt = 0;
    for (const e of G.ev) {
      if (e.type === 'crunch') fx.puff(e.x, e.y - .3, .8, 12, [.40, .26, .16], { v: 1.6, up: .1, size: .13, life: .6, g: 7 });
      else if (e.type === 'tile') {
        for (let i = 0; i < 18; i++) { const u = hash(e.x + i * 3.1), v = hash(e.x * 1.7 + i); shards.push({ x: e.x + (u - .5) * 1.6, y: e.y - .15, z: (v - .5) * 1.2, vx: (u - .5) * 3.4, vy: 1 + v * 2.6, vz: (hash(i * 9.7) - .4) * 2.2, spin: (hash(i * 5.3) - .5) * 16, s: .14 + hash(i * 2.2) * .22, t: 0, life: 1.1 + u * .4, c: i % 3 }); }
        fx.puff(e.x, e.y - .1, .5, 14, [.46, .30, .20], { v: 1.8, up: .5, size: .16, life: .8, g: 2 }); jolt = .06;
      } else if (e.type === 'basket') veil = { t: LIFTED, of: LIFTED, down: e.y < 40, white: false };
      else if (e.type === 'shroud') bounce(G, fell ?? e.x, e.y - TILE.deep, e.x);
    }
    if (flight && inp && (inp.l || inp.r || inp.jump || inp.throw)) hurry(G);
    return jolt;
  }

  let hero = null; // him, as the last picture saw him
  // How far each sheet hangs open (by its x0): the one of a higher storey drops open when he gets up near it, so none
  // of them ever hangs over his head like something to walk on.
  const hangs = (sp, level) => sp.y <= level + 2.2;

  // Where the shroud hangs: under every stretch from one chimney to the next, by the order the way was laid in.
  function stretches(solids) {
    if (spansOf === solids) return spans;
    spansOf = solids; spans = []; let last = null;
    for (const o of solids) {
      if (!o.hid || o.tile || o.y0 < 40 || o.x0 > 300 || o.kind === 'void') continue;
      if (last) { const x0 = Math.min(last.x1, o.x1), x1 = Math.max(last.x0, o.x0); if (x1 - x0 > 2) spans.push({ x0, x1, y: Math.min(last.y1, o.y1) }); }
      last = o;
    }
    return spans;
  }

  // One house for every unbroken stretch of the walk: where the walk goes on, so does its roof; a gap stays a gap.
  function town(solids) {
    if (blocksOf === solids) return blocks;
    blocksOf = solids; blocks = []; let b = null, last = null;
    for (const o of solids) {
      if (!o.hid || o.y0 < 40 || o.x0 > 300 || o.kind === 'void') continue;
      const climb = !o.tile && o.kind === 'ledge', on = !climb && last && (Math.abs(o.x0 - last.x1) < .05 || Math.abs(o.x1 - last.x0) < .05) && Math.abs(o.y1 - last.y1) <= 1.5;
      if (!on) blocks.push(b = { x0: o.x0, x1: o.x1, segs: [], climb, under: o.y0 });
      const g = b.segs[b.segs.length - 1];
      if (g && g.y === o.y1) { g.x0 = Math.min(g.x0, o.x0); g.x1 = Math.max(g.x1, o.x1); } else b.segs.push({ x0: o.x0, x1: o.x1, y: o.y1 });
      b.x0 = Math.min(b.x0, o.x0); b.x1 = Math.max(b.x1, o.x1); last = climb ? null : o;
    }
    // Where a house lies below, the higher one rises out of its roof; otherwise it goes down into the clouds.
    for (const h of blocks) {
      h.low = Math.min(...h.segs.map(g => g.y)); const mx = (h.x0 + h.x1) / 2;
      const under = blocks.find(u => u !== h && !u.climb && mx > u.x0 && mx < u.x1 && u.low < h.low - (h.climb ? 1 : 4) && u.low > h.low - 12.5);
      h.foot = under ? under.low - 2.2 : Math.min(h.low - 10, 48); // never an end in the open sky
    }
    return blocks;
  }

  function house(c, h, i) {
    const tone = WALLS[i % 3], wall = c.wall || c.add, back = h.low > 66.5 ? .06 : 0; // the upper houses stand a hair behind: no two faces in one plane
    const box = (x0, x1, y0, y1, z0, z1, col, mat = 12, em = 0) => wall(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 - back, mat, ...ID, x1 - x0, y1 - y0, z1 - z0, .03, ...col, em]);
    if (!c.near(clamp(c.cam.x, h.x0, h.x1), clamp(c.cam.y, h.foot, h.low))) return;
    const mx = (h.x0 + h.x1) / 2, half = c.cam.z * 1.25 + 2;
    if (h.climb) return box(mx - (h.x1 - h.x0) * .2, mx + (h.x1 - h.x0) * .2, h.foot, h.under, -1.7, -1.05, V.mul(tone, 1.2)); // the flue that carries a ledge
    h.segs.forEach(g => {
      const w = g.x1 - g.x0, eaves = g.y - RUN, thin = w < 2.5 ? w * .22 : .12; // a single stone stands on a shaft, not on a house
      if (!(c.cam.y - c.cam.z * .7 > g.y)) slope(c, g.x0, g.x1, g.y);
      // High up, a house is only a storey deep; under it a slim shaft, pale with distance, goes down into the sea of clouds.
      const base = h.low > 66.5 && eaves - h.foot > 4 ? eaves - 2.5 : h.foot;
      box(Math.max(g.x0 + thin, c.cam.x - half), Math.min(g.x1 - thin, c.cam.x + half), base, eaves, -2.5, -1.75, tone);
      if (base > h.foot) { const sw = Math.min(w * .3, 1), sx = (g.x0 + g.x1) / 2; if (Math.abs(sx - c.cam.x) < half) box(sx - sw / 2, sx + sw / 2, h.foot, base, -3.3, -2.6, HAZE, 12, .1); }
      c.box(g.x0 - .04, g.x1 + .04, eaves - .12, eaves + .06, -1.8, -1.02, [.085, .05, .035], 6, .02);
      if (w >= 2.5) for (let x = g.x0 + 1.3, n = 0; x < g.x1 - .9; x += 2.7, n++) {
        if (Math.abs(x - c.cam.x) > half) continue;
        const lit = hash(x * 3.7) > .72;
        box(x - .28, x + .28, eaves - 1.95, eaves - 1.15, -1.76, -1.72, lit ? [1.0, .55, .2] : PANE, lit ? 5 : 0, lit ? .55 : 0);
        box(x - .38, x + .38, eaves - 2.07, eaves - 1.95, -1.76, -1.64, V.mul(CAP, .45), 1);
      }
      for (const x of [g.x0, g.x1]) if (Math.abs(x - c.cam.x) < half) { const q = PITCH(-AN); c.add(BOX, [x, g.y - MID, -2.02, 6, ...q, .13, RUN + .14, .26, .02, .11, .065, .045, 0]); } // verge boards close the ends
    });
  }

  function sky(G, c, up) {
    const R = c.R; if (!R?.addPlane) return;
    if (hung?.R !== R) hung = { R, ids: [] };
    const cam = c.cam, eye = cam.y + cam.z * .07;
    SKY.forEach((l, i) => {
      const image = A.plane?.[l.pic];
      if (hung.ids[i] === undefined) { if (!up || !image) return; hung.ids[i] = R.addPlane({ image, z: l.z, w: l.h * l.ratio, h: l.h, rep: l.rep, haze: -1, rim: 0, glow: 0, gain: 1, on: false }); }
      if (!up) return R.setPlane(hung.ids[i], { on: false });
      const w = l.h * l.ratio, x = cam.x + mod(cam.x * (l.par - 1) + c.t * l.drift + w, 2 * w) - w;
      R.setPlane(hung.ids[i], { on: true, x, y: eye + l.at - l.h * l.line - (cam.y - 66) * l.sink });
    });
    const image = A.plane?.['clouds-near'];
    [0, 1].forEach(i => {
      const k = SKY.length + i, w = BANK.h * SKY[1].ratio;
      if (hung.ids[k] === undefined) { if (!up || !image) return; hung.ids[k] = R.addPlane({ image, z: BANK.z - i * .01, w, h: BANK.h, rep: BANK.rep, haze: -1, rim: 0, glow: 0, gain: i ? .78 : .9, on: false }); }
      if (!up) return R.setPlane(hung.ids[k], { on: false });
      const x = cam.x + mod(cam.x * (BANK.par - 1) + c.t * BANK.drift * (i ? -1 : 1) + i * w * .37 + w, 2 * w) - w;
      R.setPlane(hung.ids[k], { on: true, x, y: (line ?? 60 + BANK.line) - BANK.h * .42 - i * 2.3 });
    });
    if (!up) return;
    // Until the paintings are there: a morning in bands, and pale heaps in two rows that drift the same two ways.
    if (!A.plane?.['clouds-far']) [[.95, .62, .42], [.98, .74, .52], [.80, .66, .62], [.58, .56, .68], [.42, .48, .68], [.32, .40, .64]].forEach((col, i) => c.wall(BOX, [cam.x, eye - 6 + i * 6 + (i === 5 ? 9 : 0), -45, 5, ...ID, 130, i === 0 ? 14 : i === 5 ? 24 : 6.05, .1, .001, ...col, 1]));
    SKY.forEach((l, i) => {
      if (A.plane?.[l.pic]) return;
      const step = i ? 7 : 9, z = i ? -18 : -30, base = eye - (i ? 8.6 : 5.2) - (cam.y - 66) * l.sink, col = i ? [.80, .60, .55] : [.56, .48, .60], off = mod(cam.x * (l.par - 1) + c.t * l.drift, step);
      for (let k = -7; k <= 7; k++) { const x = cam.x + k * step + off - step / 2, n = Math.round((x - off) / step), u = hash(n * 7 + i), heap = i ? 4.6 : 6; c.wall(SPH, [x, base + u * 1.3, z, 5, ...ID, step * 1.5, heap * (.6 + u * .7), 3, 0, ...col, 1]); c.wall(SPH, [x + step * .45, base - 1.4 + u, z + .5, 5, ...ID, step * 1.3, heap * .6, 3, 0, col[0] * .86, col[1] * .86, col[2] * .9, 1]); }
      if (i) c.wall(BOX, [cam.x, base - 8, z, 5, ...ID, 110, 15, .1, .01, col[0] * .84, col[1] * .84, col[2] * .9, 1]);
    });
  }

  // Brick and stone where a chimney model is missing, and under the models' feet.
  const bricks = (c, x0, x1, y0, y1, z0, z1, tone = BRICK) => c.box(x0, x1, y0, y1, z0, z1, tone, 12, .04);
  const slab = (c, x0, x1, y0, y1, z0, z1) => c.box(x0, x1, y0, y1, z0, z1, CAP, 1, .05);
  const model = (c, name, x, y, z, sx, sy, sz, q = ID) => A.ids[name] !== undefined && (c.add(A.ids[name], [x, y, z, 10, ...q, sx, sy, sz, 0, 1.25, 1.18, 1.10, .05]), true);

  function chimney(c, o, i) {
    const w = o.x1 - o.x0, mx = (o.x0 + o.x1) / 2, T = o.y1, high = o.y1 - o.y0;
    if (high < .6) { // a ledge of the climb: its stone on a corbel; the flue under it belongs to the houses
      slab(c, o.x0, o.x1, o.y0, T, -.95, .6); slab(c, mx - w * .34, mx + w * .34, T - .62, o.y0 - .02, -1.7, -.75); return;
    }
    if (high < 3) { // the low stacks of the way back: the stout one, pressed to exactly their height
      const n = Math.max(1, Math.round(w / 2.6)), s = w / n;
      for (let k = 0; k < n; k++) if (!model(c, 'chimney_stout', o.x0 + s * (k + .5), o.y0, -.2, s / 1.5, high, 1.15)) { bricks(c, o.x0 + s * k + .1, o.x0 + s * (k + 1) - .1, o.y0, T - .3, -.95, .5); slab(c, o.x0 + s * k, o.x0 + s * (k + 1), T - .3, T, -1.05, .65); }
      bricks(c, mx - w * .3, mx + w * .3, T - RUN - .1, o.y0 + .05, -1.7, -1.0, V.mul(BRICK, .62)); return; // down through its roof
    }
    const name = w > 3.5 ? 'chimney_stout' : i % 2 ? 'chimney_pots' : 'chimney_crooked';
    if (A.ids[name] !== undefined) {
      let foot;
      if (name === 'chimney_stout') { const n = Math.max(1, Math.round(w / 3.4)), s = w / n; foot = T - 2.7; for (let k = 0; k < n; k++) model(c, name, o.x0 + s * (k + .5), foot, -.2, s / 1.5, 2.7, 1.15); }
      else if (name === 'chimney_crooked') { const sx = w / .74; foot = T - 3.2; model(c, name, o.x0 + .32 * sx, foot, -.15, sx, 3.2, 1.7); c.add(BOX, [mx + w * .06, T - 1.75, -.35, 12, ...ROLL(-.16), w * .56, 2.9, .7, .03, ...V.mul(BRICK, .62), 0]); } // the model is hollow at its right: brick behind
      else { const sy = 3.6; foot = T - .88 * sy; model(c, name, mx, foot, -.78, w / .55, sy, 2.1); slab(c, o.x0, o.x1, T - .26, T, -.5, .62); }
      bricks(c, o.x0 + .22, o.x1 - .22, o.y0 - 4, foot + .06, -1.72, -1.02, V.mul(BRICK, .7)); // behind the bank of cloud
    } else {
      bricks(c, o.x0 + .15, o.x1 - .15, T - 2.6, T - .3, -.95, .45); bricks(c, o.x0 + .22, o.x1 - .22, T - 11, T - 2.6, -1.72, -1.02, V.mul(BRICK, .7)); slab(c, o.x0, o.x1, T - .34, T, -1.15, .65);
      if (name === 'chimney_pots') for (const q of [-.36, .36]) c.add(CYL, [mx + q * w, T + .26, -.85, 8, ...ID, .34, .52, .34, .86, .45, .18, .10, 0]);
    }
  }

  // The roof under the walk, behind it: a slope that looks towards him, with its rows of slates and its ridge.
  function slope(c, x0, x1, T) {
    const half = c.cam.z * 1.25 + 2, a = Math.max(x0, c.cam.x - half), b = Math.min(x1, c.cam.x + half); if (b - a < .1) return;
    const w = b - a, mx = (a + b) / 2, cs = Math.cos(AN), sn = Math.sin(AN), y = T - MID, z = -2.05, q = PITCH(-AN);
    c.add(BOX, [mx, y, z, 0, ...q, w + .03, RUN, .14, .02, ...SLATE[1], 0]);
    for (let j = 0; j < 4; j++) { const s = -RUN / 2 + (j + .5) * RUN / 4; c.add(BOX, [mx, y + cs * s + sn * .09, z - sn * s + cs * .09, 0, ...q, w, RUN / 4 - .09, .07, .03, ...SLATE[j % 2], 0]); }
    for (let x = Math.ceil(a / .85) * .85; x < b; x += .85) c.add(BOX, [x, y + sn * .14, z + cs * .14, 0, ...q, .045, RUN - .05, .02, .001, ...V.mul(SLATE[1], .55), 0]); // the joints run down it
    c.add(CYL, [mx, y + cs * (RUN / 2 + .04), z - sn * (RUN / 2 + .04), 1, ...ROLL(PI / 2), .22, w + .04, .22, 1, ...CLAY[1], 0]); // the ridge
  }

  // A tile as the rules have it: whole and still; under him with his head on it sinks, splits, trembles and sheds; then gone.
  function tile(G, c, o, r) {
    if (o.off) { gone.set(o.x0, true); strain.delete(o.x0); return; }
    const w = o.x1 - o.x0, T = o.y1, on = r?.h > 0 && G.p.on === o && G.s.st === 'home';
    if (on) strain.set(o.x0, clamp(.4 + .6 * r.h / TILE.bear));
    const k = on ? strain.get(o.x0) : (strain.get(o.x0) ?? 0) * .6;
    if (gone.get(o.x0) === true) { gone.set(o.x0, c.t); for (let i = 0; i < 9; i++) c.P.push(o.x0 + w * hash(i + o.x0), T - .1, .5, .16, .30, .22, .16, .5); }
    const born = gone.get(o.x0), pop = born === undefined ? 1 : clamp((c.t - born) / .18), sag = (1 - pop) * .3; if (pop >= 1) gone.delete(o.x0);
    const sink = k ? .04 + .08 * k : 0, jx = on ? Math.sin(c.t * 71) * .055 * k : 0, jy = on ? Math.sin(c.t * 53 + 1) * .03 * k : 0;
    c.box(o.x0 + .03, o.x1 - .03, T - .34 - sag - sink, T - .20 - sag - sink, -.82, .46, LATH, 6, .02);
    const n = Math.max(3, Math.round(w / .42)), s = w / n, at = [];
    for (let j = 0; j < n; j++) {
      const v = hash(o.x0 * 7 + j), mid = 1 - Math.abs((j + .5) / n * 2 - 1), drop = sink + k * (.02 + .13 * mid) + k * .05 * v + sag, lean = k * (v - .5) * .6, x = o.x0 + s * (j + .5) + jx;
      at.push(drop);
      const clay = V.add(V.mul(CLAY[Math.floor(v * 3)], 1 - .5 * k), V.mul([.78, .54, .34], .5 * k)); // strained clay shows pale
      c.add(CYL, [x, T - .155 - drop + jy, -.12, 1, ...Q.mul(ROLL(lean), PITCH(PI / 2)), s * (1.02 - .1 * k), 1.34, .31, .93, ...clay, 0]);
      c.add(CYL, [x, T - .155 - drop + jy, .56, 0, ...Q.mul(ROLL(lean), PITCH(PI / 2)), s * .66, .03, .18, 1, .10, .04, .03, 0]); // the hollow at its front end
    }
    if (!k) return;
    const ink = [.004, .002, .002], wide = .085 + .055 * k;
    for (let j = 1; j < n; j++) { // black splits between the pieces, jagged from top to bottom
      const x = o.x0 + s * j + jx, d = hash(j + o.x0) > .5 ? 1 : -1, top = T - Math.min(at[j - 1], at[j]) + jy + .02, a = [x - d * .06, top, .66], b = [x + d * .11, top - .13, .66], e = [x - d * .08, top - .22, .66], f = [x + d * .03, top - .38, .66];
      c.seg(c.add, a, b, wide, wide, ink, 0); c.seg(c.add, b, e, wide * .85, wide * .85, ink, 0); c.seg(c.add, e, f, wide * .8, wide * .4, ink, 0);
    }
    if (!on) return;
    // chips and dust off its lower edge, more of both the nearer it is to breaking
    const chips = Math.round(7 + 11 * k), low = T - .36 - sink;
    for (let j = 0; j < chips; j++) {
      const u = mod(c.t * 2.3 + j * .381 + o.x0, 1), x = o.x0 + w * mod(j * .618 + o.x0, 1) + (hash(j * 3.1) - .5) * u * .5, size = (.11 + .09 * hash(j * 1.7)) * (.7 + .5 * k);
      c.add(BOX, [x, low - u * u * 2.3 - u * .2, .7 + hash(j) * .3, 1, ...Q.mul(ROLL(u * 9 + j), PITCH(u * 5)), size * 1.4, size, size * .5, .01, ...V.mul(CLAY[j % 3], .7), 0]);
    }
    for (let j = 0; j < 14; j++) { const u = mod(c.t * 1.9 + j * .0714 + o.x0, 1), a = (.3 + .45 * k) * (1 - u * u); c.P.push(o.x0 + w * mod(j * .618 + .3, 1), low - .06 - u * u * 1.7, .8, .1 + u * .24 * (.6 + k), .40 * a, .26 * a, .17 * a, a); }
  }

  // The sheet over one stretch: from knot to knot it sags, its back edge a little, its front edge deep. u along one bay.
  function sheet(sp, x) {
    const n = Math.max(1, Math.round((sp.x1 - sp.x0) / BAY)), w = (sp.x1 - sp.x0) / n, i = clamp(Math.floor((x - sp.x0) / w), 0, n - 1), u = clamp((x - sp.x0) / w - i), s = Math.sin(PI * u);
    return { n, w, i, u, s, a: sp.x0 + i * w, top: sp.y - HANG, key: sp.x0 };
  }
  const edges = h => { const k = h.s ** .75, o = opened.get(h.key) ?? 1; return [h.top + .08 * o - .30 * k * o, h.top - (.10 + 1.40 * k) * o]; };
  // Folds run from the two knots it hangs from, and lie in long soft swags along its belly. Positive towards the eye.
  function folds(h, x, y, v) {
    let f = 0;
    for (const kx of [h.a, h.a + h.w]) {
      const dx = Math.abs(x - kx), dy = Math.max(0, h.top + .1 - y), r = Math.hypot(dx, dy);
      f += .21 * Math.sin(Math.atan2(dy, dx + .15) * 10 + .6) * Math.exp(-r / 3.0) * clamp(r / .5);
    }
    return f + h.s * (.15 * Math.sin(v * 9.4 + Math.sin(x * .8) * .9));
  }
  // How deep it gives under feet at cx, row by row: most in the middle, the front lip stays up round his shins.
  const lip = v => (v < .55 ? .75 - .90 * ease(v / .55) : -.15 + .50 * ease((v - .55) / .45));
  function pocket(sp, t) {
    const p = hero?.p, r = hero?.r;
    let cx = null, feet = 0, k = 1;
    if (flight && flight.t < flight.sink) { cx = flight.x; feet = flight.y - (flight.y - flight.low) * Math.sin(flight.t / flight.sink * PI / 2); }
    else if (caught && caught.t > 0 && caught.t < 1.1) { cx = caught.x; feet = caught.low; k = Math.exp(-caught.t * 4.2) * Math.cos(caught.t * 13); } // it flings him and swings out
    else if (r && !p.ground && p.y < r.y - 1.5) { cx = p.x; feet = p.y; }
    if (cx === null || cx < sp.x0 - .3 || cx > sp.x1 + .3) return null;
    const [back, front] = edges(sheet(sp, cx)), deep = Array.from({ length: ROWS + 1 }, (_, j) => clamp(mix(back, front, j / ROWS) - feet - lip(j / ROWS), 0, 3) * k);
    return { cx, deep };
  }
  // A point of the cloth at x, v across it (0 the back edge, 1 the front one).
  function cloth(sp, x, v, give) {
    const h = sheet(sp, x), [back, front] = edges(h), y = mix(back, front, v) - .12 * Math.sin(PI * v) * h.s, open = clamp(h.s * 2.2);
    const fold = folds(h, x, y, v) * open; let z = mix(-.15, -.75 + 1.2 * v, open) + fold, sunk = 0;
    if (give) {
      const g = Math.exp(-(((x - give.cx) / 1.1) ** 2)), j = v * ROWS, a = Math.min(ROWS - 1, Math.floor(j));
      sunk = mix(give.deep[a], give.deep[a + 1], j - a) * g * clamp(Math.min(x - h.a, h.a + h.w - x) / .9);
    }
    return [x, y - sunk, z, fold];
  }

  // The shroud: one great linen cloth stretched from house to house under the gaps, to catch whoever drops.
  // At rest a sheet is built once, its cloth and all that is stitched to it; only one that gives or drops open is built anew.
  function shroud(c, sp, i) {
    if ((opened.get(sp.x0) ?? 1) <= 0) return;
    const top = sp.y - HANG, cam = c.cam, half = cam.z * 1.35 + 3;
    if (sp.x1 < cam.x - half || sp.x0 > cam.x + half || !c.near(clamp(cam.x, sp.x0, sp.x1), top)) return;
    const R = c.R, key = `${sp.x0} ${sp.y}`;
    if (cloths?.R !== R) cloths = { R, ids: new Map(), sewn: new Map() };
    const give = pocket(sp, c.t), rest = !give && (opened.get(sp.x0) ?? 1) >= 1, hung = cloths.ids.has(key);
    let sewn = rest ? cloths.sewn.get(key) : undefined;
    if (!sewn) {
      sewn = stitch(c, sp, i, give); if (rest) cloths.sewn.set(key, sewn); else cloths.sewn.delete(key);
      if (R?.addCloth) { if (!hung) cloths.ids.set(key, R.addCloth(Math.ceil((sp.x1 - sp.x0) / .25), ROWS)); weave(R, cloths.ids.get(key), sp, give); }
    }
    if (R?.addCloth && hung) c.add(cloths.ids.get(key), [sp.x0, top, 0, 8, ...ID, 1, 1, 1, 0, ...LINEN, .09]); // the picture's lists know a new cloth from the next one on
    const inView = x => Math.abs(x - cam.x) < half + 1;
    for (const [x, mesh, d] of sewn) if (inView(x)) c.add(mesh, d);
    const { n, w } = sheet(sp, sp.x0); // the two ends of each knot stir
    for (let b = 0; b <= n; b++) {
      const x = sp.x0 + w * b, kx = x + (b === 0 ? .12 : b === n ? -.12 : 0); if (!inView(x)) continue;
      for (const [a, l] of [[-.42, .46], [.30, .60]]) c.add(BOX, [kx + Math.sin(a) * l * .5, top - .06 - Math.cos(a) * l * .5, .24, 8, ...ROLL(a + Math.sin(c.t * 1.7 + x) * .06), .15, l, .05, .02, ...LINEN, .12]);
    }
  }
  // The cloth itself, hung by its corners.
  function weave(R, id, sp, give) {
    const nu = Math.ceil((sp.x1 - sp.x0) / .25), top = sp.y - HANG, at = [], d = new Float32Array((nu + 1) * (ROWS + 1) * 8);
    for (let j = 0; j <= ROWS; j++) for (let n = 0; n <= nu; n++) at.push(cloth(sp, mix(sp.x0, sp.x1, n / nu), j / ROWS, give));
    const g = (n, j) => { const q = at[clamp(j, 0, ROWS) * (nu + 1) + clamp(n, 0, nu)]; return [q[0], q[1], q[2] + 1.8 * q[3]]; }; // the folds shade deeper than they stand out
    for (let j = 0; j <= ROWS; j++) for (let n = 0; n <= nu; n++) {
      const q = at[j * (nu + 1) + n], N = V.norm(V.cross(V.sub(g(n, j + 1), g(n, j - 1)), V.sub(g(n + 1, j), g(n - 1, j))));
      d.set([q[0] - sp.x0, q[1] - top, q[2], ...N, n / nu, j / ROWS], (j * (nu + 1) + n) * 8);
    }
    R.setCloth(id, d);
  }
  // All that sits on a sheet and does not stir: [x to cull it by, mesh, instance].
  function stitch(c, sp, i, give) {
    const top = sp.y - HANG, list = [], P = (x, v, z = 0) => { const q = cloth(sp, x, v, give); return [q[0], q[1], q[2] + z]; };
    let at = 0; const put = (mesh, d) => list.push([at, mesh, d]);
    // The hem along both edges, the front one thick.
    const steps = Math.ceil((sp.x1 - sp.x0) / .45);
    for (let n = 0; n < steps; n++) {
      const a = mix(sp.x0, sp.x1, n / steps), b = mix(sp.x0, sp.x1, (n + 1) / steps); at = (a + b) / 2;
      c.seg(put, P(a, 1, .03), P(b, 1, .03), .11, .11, HEM, 8, .12); c.seg(put, P(a, 0, .03), P(b, 0, .03), .07, .07, HEM, 8, .12);
    }
    const h0 = sheet(sp, sp.x0);
    for (let b = 0; b <= h0.n; b++) {
      const x = sp.x0 + h0.w * b, end = b === 0 ? 1 : b === h0.n ? -1 : 0, kx = x + end * .12, y = top + .02;
      // Creases from the knot out into the cloth.
      for (const side of [-1, 1]) if (b + side >= 0 && b + side <= h0.n) for (const [to, len] of [[.30, 2.3], [.62, 1.9], [.86, 1.25]]) {
        let was = null;
        for (let n = 0; n <= 5; n++) {
          const k = n / 5, xx = x + side * (.15 + k * len), q = P(xx, mix(.5, to, Math.sqrt(k)), .035);
          if (was) { at = xx; c.seg(put, was, q, .065 * (1 - k * .75), .055 * (1 - k * .75), CREASE, 8, .10); }
          was = q;
        }
      }
      // Gathered into a big knot; pegged to the chimney, or roped back to the house behind.
      at = x;
      if (end) put(BOX, [x - end * .2, y + .07, -.08, 6, ...ID, .44, .18, .24, .03, ...WOOD, 0]);
      else c.seg(put, [kx, y, -.2], [kx, y + 1.0, -2.3], .07, .07, ROPE, 8);
      put(SPH, [kx, y, .02, 8, ...ID, .40, .32, .40, 0, ...LINEN, .16]); put(SPH, [kx + .14, y + .12, .08, 8, ...ID, .24, .22, .24, 0, ...LINEN, .16]);
    }
    // Once mended, and once a cross stitched into it.
    for (let b = 0; b < h0.n; b++) {
      const patch = (b + i) % 2 === 0, x = sp.x0 + h0.w * (b + (patch ? .63 : .42)), v = .56;
      const q = P(x, v, .05), l = P(x - .3, v), r = P(x + .3, v), o = P(x, v - .18), w = P(x, v + .18);
      const turn = Q.mul(ROLL(Math.atan2(r[1] - l[1], .6)), PITCH(Math.atan2(o[1] - w[1], w[2] - o[2]) - PI / 2));
      const on = (u, s, sx, sy, col, em = .1) => put(BOX, [...V.add(q, Q.rot(turn, [u, s, 0])), 8, ...turn, sx, sy, .05, .012, ...col, em]);
      at = x;
      if (patch) { on(0, 0, .74, .48, PATCH); for (let n = -2; n <= 2; n++) for (const s of [-.24, .24]) on(n * .15, s, .03, .12, THREAD, 0); for (const u of [-.37, .37]) for (const s of [-.12, .08]) on(u, s, .12, .03, THREAD, 0); }
      else { on(0, 0, .11, .50, THREAD, 0); on(0, .08, .34, .11, THREAD, 0); }
    }
    return list;
  }

  // The catch, as it is seen. The rules put him straight back on his chimney and hold him FREEZE long (sim/roofs.js); the
  // picture lets him sink on into the cloth, which flings him up there, and the eye goes with him. Whoever presses nothing
  // sees it out, under .6 s; for a key that moves, throws or jumps it is over when the key can act. Where he is drawn: fly().
  function bounce(G, x, y, backX) {
    const sp = stretches(G.solids).find(o => x > o.x0 - .3 && x < o.x1 + .3), sink = .18, up = Math.min(.40, .34 + Math.abs(backX - x) * .004), low = y - .45;
    flight = { t: 0, x, y, low, sink, up, born: G.t, last: G.t, end: G.t + sink + up, rate: 1, from: seen, far: Math.abs(backX - x) };
    caught = sp ? { x, low, t: -sink } : null; fell = null;
  }
  // The rest of the ride in the time that is left, without a jump: .07 s from now, but not before he is free.
  function hurry(G) {
    const end = Math.max(flight.born + FREEZE, G.t + .07);
    if (end >= flight.end - 1e-4) return;
    flight.rate = (flight.sink + flight.up - flight.t) / (end - flight.last); flight.end = end;
    if (caught && caught.t < 0) caught.t = -Math.max(0, flight.sink - flight.t) / flight.rate;
  }
  const along = () => (flight.t < flight.sink ? 0 : clamp((flight.t - flight.sink) / flight.up));
  // x, y: where his feet would be drawn. Answers where they are while the cloth has him, else null.
  function fly(x, y) {
    if (!flight) return null;
    if (flight.t < flight.sink) return { x: flight.x, y: flight.y - (flight.y - flight.low) * Math.sin(flight.t / flight.sink * PI / 2), vy: -6 };
    const k = along();
    return { x: mix(flight.x, x, ease(k)), y: mix(flight.low, y, 1 - (1 - k) ** 3) + Math.sin(PI * k) * 1.1, vy: 14 * (1 - k) - 6 * k };
  }

  // A basket on its rope. y: where feet stand in it. sway: how it swings about its ring.
  function basket(c, x, y, sway) {
    const base = y - .36, ring = [x, base + 2.14, 0], bx = x + Math.sin(sway) * 1.9;
    if (A.ids.basket !== undefined) c.add(A.ids.basket, [bx, base, 0, 10, ...ROLL(sway), 2.2, 2.2, 2.2, 0, 1.75, 1.6, 1.35, .10]);
    else {
      c.add(CYL, [bx, base + .42, 0, 6, ...ROLL(sway), 1.3, .76, 1.3, 1.22, .42, .27, .12, .04]); c.add(TOR, [bx, base + .82, 0, 6, ...ROLL(sway), 1.66, 1, 1.66, .06, .55, .38, .18, .05]);
      for (const [a, z] of [[-.74, .1], [.74, .1], [0, -.74]]) c.seg(c.add, [bx + a, base + .82, z], ring, .05, .05, ROPE, 8);
      c.add(TOR, [...ring, 4, ...PITCH(PI / 2), .28, 1, .28, .2, .2, .18, .16, 0]);
    }
    c.seg(c.add, ring, [x + Math.sin(sway) * .3, Math.max(ring[1] + 1, c.cam.y + c.cam.z), 0], .075, .075, ROPE, 8);
  }

  function baskets(G, c) {
    const h = G.half?.basket, r = G.half?.roof, p = G.p;
    for (const b of G.L.ROOFTOPS.baskets) {
      if (!c.near(b.x, b.y)) continue;
      const his = p.ground && Math.abs(p.x - b.x) < .8 && Math.abs(p.y - b.y) < .2, pull = his && h && !h.sent ? clamp(h.t / TILE.wait) : 0, set = veil && his ? veil.t / veil.of : 0;
      basket(c, b.x, b.y, Math.sin(c.t * 1.2 + b.x) * .012 + pull * pull * Math.sin(c.t * 23) * .035 + set * Math.sin(c.t * 9) * .05);
      if (pull > .2) for (let i = 0; i < 2; i++) c.P.push(b.x + (hash(i + Math.floor(c.t * 20)) - .5) * 1.4, b.y + .05, .8, .12, .10, .09, .07, .35);
    }
    if (r?.low > 0) { const k = ease(clamp(r.low / TILE.down)); basket(c, p.x, p.y + (1 - k) * 7, Math.sin(c.t * 2) * .03 * (1 - k)); } // holding down: one is let down to him
  }

  // The cut through cloud: the basket goes up into it or down. Never a hard jump.
  function cloud(G, c) {
    const h = G.half?.basket, pre = h && !h.sent ? clamp((h.t - .42) / (TILE.wait - .42)) : 0, post = veil ? veil.t / veil.of : 0, k = Math.max(pre, ease(post));
    if (k < .01) return;
    const cam = c.cam, dist = cam.z / (2 * Math.tan(.28)), z = 5, H = (dist - z) * Math.tan(.28), mid = cam.y + .25;
    const warm = cam.y > 40 ? 1 : pre > post ? pre : 0, col = [.36 + .76 * warm, .39 + .52 * warm, .52 + .28 * warm];
    const dir = pre > post ? 1 - pre : (veil.down ? 1 : -1) * (1 - post), op = k * .93;
    for (let layer = 0; layer < 2; layer++) for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) {
      const u = hash(i * 9 + j * 31 + layer * 77), x = cam.x + (i - 4 + layer * .5) * H * .62 + (u - .5) * H * .3 + Math.sin(c.t * 1.7 + u * 9) * .2, y = mid + (j - 1.5 + layer * .4) * H * .66 + dir * H * (layer ? 1.6 : 1.1), v = .9 + .16 * u;
      c.P.push(x, y, z + layer * .3, H * (.62 + u * .3), col[0] * v * op, col[1] * v * op, col[2] * v * op, op);
    }
  }

  function draw(G, c) {
    const up = onRoofs(G.p);
    sky(G, c, up);
    if (!G.L.ROOFTOPS) return;
    baskets(G, c);
    if (HINT_SIGNS) board(c, A, 'sign_basket', BOARDS_ALOFT.sign_basket);
    if (up) {
      const r = G.half?.roof; let narrow = 0;
      town(G.solids).forEach((h, i) => house(c, h, i));
      for (const o of G.solids) {
        if (!o.hid || o.y0 < 40 || o.x0 > 300 || o.kind === 'void') continue;
        const i = !o.tile && o.y1 - o.y0 >= 3 && o.x1 - o.x0 <= 3.5 ? narrow++ : 0;
        if (!c.near(clamp(c.cam.x, o.x0, o.x1), o.y1)) continue;
        if (o.tile) tile(G, c, o, r); else chimney(c, o, i);
      }
      hero = { p: G.p, r: G.half?.roof };
      stretches(G.solids).forEach((sp, i) => shroud(c, sp, i));
      seen = { x: c.cam.x, y: c.cam.y, z: c.cam.z };
      if (HINT_SIGNS) board(c, A, 'sign_tiles', BOARDS_ALOFT.sign_tiles);
      for (const s of shards) { const f = Math.min(1, (s.life - s.t) * 3); c.add(BOX, [s.x, s.y, s.z, 1, ...Q.mul(ROLL(s.spin * s.t), PITCH(s.spin * s.t * .6)), s.s * 1.3 * f, s.s * .8 * f, s.s * .22 * f, .012, ...CLAY[s.c], 0]); }
    }
    cloud(G, c);
  }

  // The morning's light and sky, in place of the night's.
  const air = (G, cam) => (onRoofs(G.p) ? { ...MORNING, fogY: cam.y - 40 } : null);

  // Both in the picture up to twelve apart, and ahead of the head; further, the picture goes on with the head as long as he
  // stands (free: view.js then lets him out of it).
  function camera(G, asp) {
    const p = G.p, s = G.s; if (!onRoofs(p) || p.dead) return null;
    const away = s.st !== 'home', far = s.x - p.x, d = away ? clamp(far, -12, 12) : 0, z = Math.max(10.5, (Math.abs(d) + 4.6) / asp);
    const lead = away ? clamp(s.vx * .22, -2.2, 2.2) : p.f * 1.5 + clamp(p.vx, -6, 6) * .25, free = away && Math.abs(far) > 12 && Math.abs(p.vx) < 1;
    const to = { x: free ? s.x + lead : p.x + d * .5 + lead, y: free ? s.y - .3 + z * .06 : p.base + (p.y - p.base) * (p.y < p.base ? .9 : .35) + z * .06 + (away ? clamp((s.y - p.y - 1) * .15, -.5, 1) : 0), z, free };
    if (!flight?.from) return to;
    const k = ease(along()), f = flight.from; // from where he was caught to where he lands, further off the longer the way
    return { x: mix(f.x, to.x, k), y: mix(f.y, to.y, k), z: mix(f.z, z, k) + Math.sin(PI * k) * Math.min(3.5, flight.far * .14), free: true, flight: true };
  }

  return { reset, update, events, draw, air, camera, fly };
}
