// The Undertakers' Quarter as a place. Like world.js it fills the list for R.setStatic from the level's own lists, so that
// what one sees is what one stands on: every top he can stand on carries a pale edge, everything behind is darker, and a
// platform that is moved takes its picture along. Also here: where the camera has to stand back (shot) and where the painted
// shop fronts and the washing in front of the lens hang (boards).
import { drawRule, buildSack } from './extras.js';
import { buildFlats, garment } from './flats.js';
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/meshes.js';
import { COL } from '../render/kit.js';
import { LIT, WARM } from './world.js';

// The solids a rule may take away or move: view.js draws them picture by picture, everything else stands still.
export const MOVING = ['trap', 'bridge'];
// The egg a solid waits for before it is there (the angel's ruler), or null.
export const grows = s => s.grows || (s.kind !== 'trap' && s.door) || null;
export const SLATE = [.095, .118, .17];
const LEAD = [.075, .08, .09]; // the sheet of metal before a hatch

const PI = Math.PI, I = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a);
const BRICK = [.31, .155, .11], TIMBER = [.085, .062, .048], PLASTER = [[.40, .35, .28], [.29, .28, .34], [.38, .26, .19], [.25, .31, .27], [.43, .39, .32], [.33, .20, .19]];
const PANE = [1, .43, .095], NIGHT = [.022, .036, .062], IRON = [.11, .12, .15], THORN = [.40, .42, .50], WOOD = [.175, .122, .088], PALEWOOD = [.30, .215, .13], CLOTH = [[.52, .50, .46], [.36, .12, .10], [.22, .28, .40], [.44, .39, .27]];

// ---- what the level says
// A floor with a street behind it: a long block, or a wide one on the ground (the workshop's street, the road at the end).
export const isStreet = s => s.kind === 'house' && s.y0 <= -10 && (s.x1 - s.x0 >= 40 || s.x1 - s.x0 >= 12 && (Math.abs(s.y1) < .2 || s.y1 <= -7));
const isBuilding = s => s.kind === 'house' && s.y0 <= -10;
const within = (a, x, m = 0) => x > a.x0 - m && x < a.x1 + m;
// The highest block that carries at x, or `low` if the street is open there.
const roofAt = (L, x, low = -14) => L.SOLIDS.reduce((y, s) => s.kind === 'house' && within(s, x) ? Math.max(y, s.y1) : y, low);
const floorUnder = (L, x, below) => [...L.SOLIDS, ...L.SPIKES.map(p => ({ x0: p.x0, x1: p.x1, y1: p.y }))].reduce((y, s) => within(s, x) && s.y1 < below - .2 && s.kind !== 'void' && s.kind !== 'ledge' ? Math.max(y, s.y1) : y, -14);
// Hoops that hang close together share one line.
export function lines(L) {
  const out = [];
  for (const r of L.RINGS.filter(r => r.reach).sort((a, b) => a.x - b.x)) { const g = out.at(-1), q = g?.at(-1); if (q && r.x - q.x <= 11 && Math.abs(r.y - q.y) < 3) g.push(r); else out.push([r]); }
  return out;
}

// ---- the camera: where hoops hang over a street it stands back, far enough for the thorns below and the hoop above, before
// he has come to the edge. { z: height of the picture, y: its middle, x0, x1 } or null.
const SHOTS = new Map();
export function shot(L, x) {
  let list = SHOTS.get(L);
  if (!list) {
    list = lines(L).map(g => {
      const a = g[0].x, b = g.at(-1).x, nets = (L.NETS || []).map(n => ({ x0: n.x0, x1: n.x1, y: n.y - 1.9 })), pits = [...L.SPIKES, ...nets].filter(p => p.x1 > a - 4 && p.x0 < b + 4), top = Math.max(...g.map(r => r.y)) + 1.25;
      const bottom = pits.length ? Math.min(...pits.map(p => p.y)) - .6 : Math.max(floorUnder(L, a, top - 2), floorUnder(L, b, top - 2)) - 1.4;
      const z = Math.max(8, Math.min(15, top - bottom + .5)); // the drop street needs all of it to show its thorns from the eaves
      return { x0: Math.min(a - 10, ...pits.map(p => p.x0 - 8)), x1: Math.max(b + 3, ...pits.map(p => p.x1 + 1)), z, y: Math.max((top + bottom) / 2, top - z / 2), mid: (a + b) / 2 };
    });
    SHOTS.set(L, list);
  }
  let best = null; for (const s of list) if (x > s.x0 && x < s.x1 && (!best || Math.abs(x - s.mid) < Math.abs(x - best.mid))) best = s;
  return best;
}

// ---- painted boards at a place: shop fronts across every street, and washing before the lens where the way is flat and
// no hoop is near. { n, x (centre), y (bottom), z, w, h, rep, ... } for R.addPlane.
const RATIO = 1153 / 2048;
export function boards(L) {
  const out = [];
  for (const s of L.SOLIDS.filter(isStreet)) {
    const a = s.x0 - 1, b = s.x1 + 1, rep = Math.max(1, Math.round((b - a) / 19)), w = rep > 1 ? (b - a) / rep : (b - a) / .8; // a single picture fades at its sides (shaders.js)
    out.push({ n: 'quarter-shops', x: (a + b) / 2, y: s.y1 - .55, z: -9.6, w, h: w * RATIO, rep, haze: .2, gain: .62, glow: 1.35, rim: .5 });
  }
  const busy = [...L.RINGS.map(r => r.x), ...L.EGGS.map(e => e.x), ...(L.CRUMBLES || []).map(c => c.x0), ...(L.MARKS.exit ? [L.MARKS.exit.x] : [])];
  for (const s of L.SOLIDS.filter(isBuilding)) {
    if (s.x1 - s.x0 < 14) continue;
    for (let x = s.x0 + (s.x0 < 0 ? 24 : 8); x < s.x1 - 5; x += 31) {
      if (busy.some(q => Math.abs(q - x) < 11) || L.SOLIDS.some(o => o !== s && o.kind !== 'house' && o.kind !== 'void' && o.x1 > x - 7 && o.x0 < x + 7 && o.y0 > s.y1)) continue;
      const w = 7.4; out.push({ n: 'quarter-laundry', x, y: s.y1 + WASH - .4 * w * RATIO, z: 4.4, w, h: w * RATIO, rep: 1, haze: 0, gain: .4, glow: 0, rim: .8 });
    }
  }
  return out;
}
// How high above the floor the washing before the lens ends: over his head as the camera sees it.
export const WASH = 3.4;

export function buildQuarter(k, A, L, fg, live = false) {
  const { put, rr, R, tint, seg } = k, flames = [], lamps = [], glows = [], roofs = [];
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .05, q = I, em = 0) => put(BOX, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, mat, q, bev, em);
  const at = (x, y, z, w, h, d, c, mat = 1, q = I, bev = .05, em = 0) => put(BOX, x, y, z, w, h, d, c, mat, q, bev, em);
  const sign = (n, x, y, z, s, em = .16) => { if (A.ids[n] !== undefined) put(A.ids[n], x, y, z, s, s, s, [1.1, 1.05, .98], 10, I, 0, em); };
  const flame = (x, y, z) => flames.push([x, y, z]);
  const glow = (x, y, z, r, c) => glows.push({ x, y, z, r, c });
  const candles = (x, y, z, n = 3) => flames.push(...k.candles(x, y, z, n));
  // A lantern: iron cage, a lit core, and its light.
  function lantern(x, y, z, r = 7, m = .8) {
    at(x, y + .2, z, .34, .06, .34, IRON, 4, I, .02); at(x, y - .24, z, .28, .05, .28, IRON, 4, I, .02); put(CYL, x, y + .3, z, .34, .16, .34, IRON, 4, I, .1);
    at(x, y - .02, z, .2, .36, .2, PANE, 5, I, .03, .9); for (const q of [-.13, .13]) at(x + q, y - .02, z + .12, .035, .42, .035, IRON, 4, I, .005);
    flame(x, y - .03, z + .14); if (r) glow(x, y, z + .55, r, V.mul(WARM, m));
  }
  // A standing lamp on the pavement behind him.
  function post(x, y, z = -1.9, h = 3, r = 8) { seg([x, y, z], [x, y + h, z], .15, .1, IRON, 4); at(x, y + .1, z, .34, .2, .34, IRON, 4, I, .06); seg([x, y + h, z], [x + .55, y + h + .08, z], .07, .05, IRON, 4); lantern(x + .55, y + h - .34, z, r); }

  // A window in a front at depth z: frame, pane lit or dark, glazing bars, sill; arched, round or shuttered now and then.
  function window_(x, y, w, h, z, lit, q = I, dim = 1, frame = TIMBER, head = 0) {
    const f = V.mul(frame, dim), warm = R() < .8 ? PANE : [.95, .66, .28];
    if (head === 2) { put(TOR, x, y, z + .06, w * 1.15, w * 1.15, w * 1.15, f, 6, PITCH(PI / 2), .22); at(x, y, z + .02, w * .72, w * .72, .03, lit ? V.mul(warm, .8) : NIGHT, lit ? 5 : 4, ROLL(PI / 4), .12, lit ? .38 * dim : 0); at(x, y, z + .07, .05, w, .03, f, 6, I, .005); at(x, y, z + .07, w, .05, .03, f, 6, I, .005); return; }
    at(x, y, z - .02, w + .16, h + .16, .12, f, 6, q);
    if (lit) { at(x, y, z + .05, w, h, .03, V.mul(warm, rr(.5, 1)), 5, q, .01, rr(.12, .42) * dim); if (R() < .6) { const s = R() < .5 ? -1 : 1, c = R() < .5 ? [.20, .055, .045] : [.14, .11, .08]; at(x + s * w * .34, y + h * .04, z + .065, w * .3, h * .94, .02, c, 8, ROLL(s * .09), .06); at(x, y + h * .42, z + .068, w, h * .16, .02, c, 8, q, .05); } }
    else at(x, y, z + .05, w, h, .03, NIGHT, 4, q, .01);
    at(x, y, z + .08, .05, h, .03, f, 6, q, .005); for (const k of h > 1.05 ? [-.17, .2] : [.1]) at(x, y + h * k, z + .08, w, .05, .03, f, 6, q, .005);
    if (head === 1) { put(CYL, x, y + h / 2, z - .03, w + .18, .1, w * .8, f, 6, PITCH(PI / 2), 1); if (lit) put(CYL, x, y + h / 2, z + .03, w, .06, w * .62, V.mul(warm, .8), 5, PITCH(PI / 2), 1, .3 * dim); }
    at(x, y - h / 2 - .12, z + .06, w + .3, .09, .2, V.mul(COL.stone, .8 * dim), 1, q, .02);
    if (!head && R() < .35) for (const s of [-1, 1]) at(x + s * (w * .5 + .25), y + rr(-.03, .03), z + .03, .24, h + .04, .05, V.mul(R() < .5 ? WOOD : [.11, .17, .15], dim), 6, ROLL(rr(-.05, .05)), .02);
    else if (R() < .14) { at(x, y - h / 2 - .02, z + .2, w * .9, .14, .18, V.mul(WOOD, dim), 6, I, .02); for (let i = 0; i < 4; i++) put(SPH, x + rr(-.4, .4) * w, y - h / 2 + .1, z + .22, .13, .13, .13, V.mul(i % 2 ? [.45, .08, .08] : [.08, .16, .08], dim), 9, I, 0); }
  }
  // A house front from `low` up to `top`. Each house is its own: timbered plaster, brick with stone corners, or cut stone;
  // its own windows, its own band under the eaves, now and then an oriel, a hanging board or a drain pipe.
  function front(x0, x1, top, low, z, { lit = .42, dim = 1, depth = .5, plain = false } = {}) {
    let last = -1;
    for (let x = x0; x < x1 - .05;) {
      let w = rr(3.2, 6); if (x1 - x - w < 2.4) w = x1 - x;
      let style = Math.floor(R() * 3); if (style === last) style = (style + 1) % 3; last = style;
      const tone = V.mul(style === 1 ? BRICK : style === 2 ? [.30, .29, .27] : PLASTER[Math.floor(R() * PLASTER.length)], rr(.82, 1.08) * dim), lean = style ? 0 : rr(-.035, .035), q = ROLL(lean), a = x, b = x + w, t = V.mul(TIMBER, dim), pale = V.mul(COL.stone, .95 * dim);
      const floor = rr(2.05, 2.5), ww = rr(.5, .72), wh = rr(.75, 1.2), head = style === 2 ? 1 : style === 1 && R() < .5 ? 1 : 0, frame = style ? pale : TIMBER, first = top - rr(1.4, 1.95);
      box(a, b, low, top, z - depth, z, tone, style ? 12 : 1, .03);
      if (style === 0) at(a + .09, (top + low) / 2, z + .03, .17, top - low, .08, t, 6, I, .02); // the corner post between two houses
      else for (let y = top - .5, i = 0; y > low + .2 && i < 14; y -= .42, i++) at(a + (i % 2 ? .18 : .26), y, z + .03, i % 2 ? .3 : .46, .3, .08, V.mul(pale, rr(.8, 1)), 1, I, .04);
      at((a + b) / 2, top - rr(.3, .55), z + .06, w - .06, rr(.12, .2), .14, style ? pale : t, style ? 1 : 6, q, .04);
      const cols = Math.max(1, Math.floor((w - .7) / (ww + .72))), step = (w - .5) / cols, oriel = !plain && w > 3.6 && R() < .34 ? Math.floor(R() * cols) : -1;
      for (let y = first, n = 0; y > low + .7 && n < 6; y -= floor, n++) {
        if (style === 0) at((a + b) / 2, y - floor * .42, z + .04, w - .1, .14, .09, t, 6, ROLL(lean * .5), .02); else if (n % 2 === 0) at((a + b) / 2, y - floor * .46, z + .03, w - .1, .1, .09, pale, 1, I, .02);
        for (let i = 0; i < cols; i++) {
          const cx = a + .25 + (i + .5) * step + rr(-.06, .06);
          if (i === oriel && n === 0 && y - 1.4 > low) { // the oriel: it stands out of the wall under its own little roof
            at(cx, y, z + .2, ww + .7, wh + .55, .42, V.mul(tone, 1.15), style ? 12 : 1, I, .06); window_(cx, y, ww + .12, wh, z + .43, R() < lit + .25, I, dim, frame);
            for (const s of [-1, 1]) at(cx + s * (ww + .7) * .25, y + wh / 2 + .46, z + .28, (ww + .7) * .6, .1, .6, V.mul(SLATE, 1.2 * dim), 1, ROLL(-s * .38), .02); at(cx, y - wh / 2 - .36, z + .2, ww + .84, .12, .5, t, 6, I, .02); for (const s of [-1, 1]) seg([cx + s * .3, y - wh / 2 - .4, z + .36], [cx + s * .3, y - wh / 2 - .75, z], .08, .08, t, 6); continue; }
          if (style === 0 && R() < .17) { for (const s of [-1, 1]) at(cx, y - .02, z + .03, .11, floor * .82, .06, t, 6, ROLL(s * .6), .02); continue; }
          window_(cx, y + rr(-.04, .04), ww, wh, z, R() < lit, q, dim, frame, n === 0 && style === 2 && R() < .2 ? 2 : head);
        }
      }
      if (!plain && R() < .4 && top - low > 3) { seg([b - .24, top - .5, z + .14], [b - .26 + lean, low, z + .14], .11, .11, IRON, 4); for (let y = top - 1.2; y > low + .5; y -= 1.6) at(b - .25, y, z + .14, .2, .07, .16, IRON, 4, I, .02); }
      if (!plain && R() < .3 && first - 1.2 > low) { const y = first - floor * .5, hx = a + .6; seg([hx - .45, y, z], [hx - .45, y, z + .5], .06, .06, IRON, 4); seg([hx - .45, y, z + .46], [hx + .3, y, z + .46], .05, .05, IRON, 4); at(hx, y - .36, z + .46, .56, .5, .07, V.mul(PALEWOOD, dim), 6, ROLL(rr(-.08, .08)), .06); put(TOR, hx, y - .36, z + .52, .26, .26, .26, V.mul([.6, .5, .3], dim), 4, PITCH(PI / 2), .22); }
      x = b;
    }
  }
  // The edge of a roof below the pale one: two rows of slates leaning out over the front that stands at `face`. A wall
  // further back takes its own: at the roofs' depth they would hang in the air before him.
  function eave(x0, x1, y, face = 1.02) {
    for (const [dy, z, w0] of [[-.34, face + .18, .42], [-.62, face + .06, .54]]) for (let x = x0 + .02; x < x1 - .1;) { const w = Math.min(w0 * rr(.8, 1.15), x1 - x); at(x + w / 2, y + dy + rr(-.025, .025), z, w - .035, .42, .09, tint(SLATE, .22), 1, Q.mul(PITCH(-.3), ROLL(rr(-.03, .03))), .025); x += w; }
    box(x0, x1, y - .9, y - .78, face - .12, face + .14, TIMBER, 6, .02);
  }
  // A chimney behind the way, with its pots; never a flat top that looks like a step.
  function chimney(x, y, z, h) {
    at(x, y + h / 2 - .1, z, .62, h + .2, .5, tint(BRICK, .2), 12, ROLL(rr(-.05, .05))); at(x, y + h + .06, z, .76, .12, .62, V.mul(COL.stone, .6), 1, I, .03);
    for (const q of [-.16, .17]) pot(x + q, y + h + .1, z, .38 * rr(.7, 1.2));
  }
  function pot(x, y, z, h) { put(CYL, x, y + h / 2, z, .19, h, .19, [.19, .09, .06], 1, I, .85); put(CYL, x, y + h, z, .23, .07, .23, [.14, .07, .05], 1, I, 1); }
  // A house further back, with a gable and a leaning chimney: it gives depth, it is darker, and it has no flat top.
  function far(x, w, base, top, z, dim) {
    const tone = V.mul(PLASTER[Math.floor(R() * PLASTER.length)], dim), side = w * Math.SQRT1_2;
    box(x - w / 2, x + w / 2, base, top, z - 1.6, z, tone, R() < .4 ? 12 : 1, .05);
    at(x, top, z - .85, side, side, 1.5, V.mul(tone, 1.15), 1, ROLL(PI / 4), .02); // the gable, lighter than the wall
    for (const s of [-1, 1]) { at(x + s * w * .25, top + w * .25 + .06, z - .7, side + .42, .2, 2.0, tint(V.mul(SLATE, .9), .2), 1, ROLL(-s * PI / 4), .04); at(x + s * w * .25, top + w * .25 - .08, z - .02, side + .1, .11, .1, V.mul(PALEWOOD, dim), 6, ROLL(-s * PI / 4), .02); } // slates, and the board along the verge
    at(x, top + w * .27, z, .09, w * .4, .08, V.mul(PALEWOOD, dim * .8), 6, I, .02); at(x, top + .04, z, w * .96, .12, .1, V.mul(PALEWOOD, dim * .8), 6, I, .02);
    window_(x + (w > 3.4 ? rr(-.5, -.35) : -.3), top + w * .15, .34, .46, z + .02, R() < .5, I, dim); if (w > 3.4) window_(x + rr(.35, .5), top + w * .15, .34, .46, z + .02, R() < .5, I, dim);
    for (let y = top - 1.2; y > base + 1 && y > top - 5; y -= 2.1) for (let c = x - w / 2 + .95; c < x + w / 2 - .5; c += 1.5) if (R() < .75) window_(c + rr(-.1, .1), y, .52, .78, z + .02, R() < .34, ROLL(rr(-.04, .04)), dim);
    if (R() < .65) chimney(x + rr(-.3, .3) * w, top + w * .2, z - 1.0, rr(.9, 1.5));
  }
  // A heap of stone below a floor: what is under the street.
  function footing(x0, x1, y0, y1, z1) { // with its courses and, now and then, the barred window of a cellar
    box(x0 + .02, x1 - .02, y0, y1, -2.2, z1, V.mul(COL.stone, .34), 12, .05);
    for (let y = y1 - 1.1; y > Math.max(y0, y1 - 5); y -= 1.3) box(x0 + .02, x1 - .02, y - .08, y, z1 - .1, z1 + .06, V.mul(COL.stone, .5), 1, .03);
    for (let x = x0 + rr(1.5, 4); x < x1 - 1.2; x += rr(4.5, 8)) { const y = y1 - .62, lit = R() < .3; at(x, y, z1 + .04, .86, .46, .06, V.mul(COL.stone, .7), 1, I, .04); at(x, y, z1 + .08, .7, .3, .02, lit ? V.mul(PANE, .5) : NIGHT, lit ? 5 : 4, I, .01, lit ? .2 : 0); for (const q of [-.2, 0, .2]) at(x + q, y, z1 + .1, .035, .34, .02, IRON, 4, I, .005); }
  }

  const faces = Object.fromEntries([...(L.NETS || []).map(n => n.id), 'cellar'].map(id => [id, []]));
  const ceil = L.SOLIDS.filter(s => s.kind === 'ceil'), indoor = x => ceil.some(c => within(c, x, 1.5));
  const chains = lines(L), crumbles = L.CRUMBLES || [], streets = L.SOLIDS.filter(isStreet);
  const busy = [...L.CHECK.map(c => c.x + .9), ...L.EGGS.map(e => e.x), ...L.GOODS.map(g => g.x), ...L.GRAVES.map(g => g.x), ...(L.WARES || []).map(w => w.x), ...L.RINGS.map(r => r.x)];
  const free = (x, m) => !busy.some(q => Math.abs(q - x) < m) && !L.SOLIDS.some(s => s.kind !== 'house' && s.kind !== 'void' && within(s, x, m)) && !crumbles.some(c => within(c, x, m));

  // ---- the solids
  for (const s of L.SOLIDS) {
    const { x0, x1, y0, y1, kind } = s, w = x1 - x0, mid = (x0 + x1) / 2;
    if (MOVING.includes(kind)) continue;
    if (s.flat) { // the flats draw their own (flats.js): only the pale edge is laid here, as everywhere
      if (grows(s) && live) continue;
      const n = k.list.length; if (kind === 'ledge') ledge(s); else piece(s); k.list.length = n; // taken back: it only keeps the run of chance, so that the rest of the quarter looks as before
      box(x0, x1, y1 - .07, y1, .3, .46, LIT, 1, .02); continue;
    }
    if (kind === 'void') { box(x0, x1, y0, y1, -2.4, 1, V.mul(COL.stone, .22), 12); continue; } // the walls at both ends of the world
    if (grows(s) && live) continue; // view.js unfolds it once it is there
    const thick = kind === 'ceil' ? .2 : kind === 'bench' ? .14 : kind === 'board' ? .1 : .16, deep = kind === 'bench' || kind === 'board' || kind === 'ledge' ? [-1.1, 1.0] : kind === 'crate' ? [-1.5, 1.2] : kind === 'chimney' ? [-1.2, .9] : [-2.2, 1.3];
    // Every top one can stand on has the palest edge there; what lies behind the edge is darker.
    if (kind === 'house' && x1 - x0 < 8 && y1 < L.CHECK.at(-1).y - .1) { box(x0, x1, y1 - thick, y1, .84, 1.3, LIT, 1, .03); grave(s); continue; }
    const floor_ = kind === 'house' || kind === 'ceil';
    box(x0, x1, y1 - thick, y1, floor_ ? .84 : deep[0], deep[1], LIT, 1, .03);
    if (floor_) { for (let x = x0 + rr(.7, 1.6); x < x1 - .4; x += rr(1.1, 2.2)) at(x, y1 - thick / 2, deep[1] - .005, .035, thick + .004, .02, V.mul(COL.stone, .3), 1, I, .002); if (kind === 'house') surface(s, y1 - .008); }
    if (isBuilding(s)) { const n = k.list.length; building(s); if (s.hollow) takeFront(s, k.list.splice(n)); }
    else if (kind === 'ledge') ledge(s);
    else if (kind === 'crate') crate(s);
    else if (kind === 'chimney') { box(x0 + .06, x1 - .06, y0, y1 - thick, -1.1, .8, BRICK, 12, .04); at(mid, y0 + .1, -.1, w + .1, .2, 2.1, V.mul(COL.stone, .5), 1); } // it carries him: no pots, and no pretty chimney near it
    else if (kind === 'ceil') ceiling(s);
    else if (kind === 'bench') bench(s);
    else if (kind === 'board') board(s);
    else piece(s);
  }
  // The front of a house with flats in it: all but what stands on its roof, cut at y 1, where the cellar begins.
  function takeFront(s, pieces) {
    const id = L.NETS.find(n => within(s, n.room.x0 + 1)).id;
    for (const q of pieces) {
      const d = q.d, lo = d[1] - d[9] / 2, hi = d[1] + d[9] / 2;
      if (lo >= s.y1 - .35) k.list.push(q); // chimneys: they stay
      else if (q.m === BOX && lo < 1 && hi > 1 && !d[6] && !d[4]) for (const [a, b, to] of [[lo, 1, 'cellar'], [1, hi, id]]) { const e = d.slice(); e[1] = (a + b) / 2; e[9] = b - a; faces[to].push({ m: q.m, d: e }); }
      else if (hi > -8) faces[d[1] < 1 ? 'cellar' : id].push(q);
    }
  }
  function surface({ x0, x1, y0, hollow }, y) { // cobbles in the streets, boards indoors, slate on the roofs
    const holes = hollow ? L.SOLIDS.filter(h => h.flat && h.kind === 'ledge' && h.y1 > y && h.y1 - y < .1) : []; // lead before a flat's hatch, not slates: no slate may stand before the step under it
    for (let a = x0; a < x1 - .05;) {
      const mid = a + .5, b = Math.min(x1, a + 4), in_ = indoor(mid);
      if (in_ || y0 > -10 || y < -2 && y > -5) for (let z = -2.2; z < .8; z += .43) box(a, b, y - .12, y, z, z + .41, tint(V.mul(WOOD, .95), .2), 6, .015);
      else if (streets.some(s => within(s, mid))) box(a, b, y - .3, y, -2.2, .86, V.mul(COL.slab, .8), 11, .02);
      else for (let z = -2.2; z < .8; z += .5) for (let x = a; x < b - .05;) { const w = Math.min(rr(.55, .9), b - x); const top = y - rr(0, .02), c = tint(V.mul(SLATE, 1.05), .22), p = x + .012, q = x + w - .012, h = z > .2 && holes.find(h => h.x0 < q && h.x1 > p); for (const [l, r] of h ? [[p, h.x0], [h.x1, q]] : [[p, q]]) if (!h || r - l > .03) box(l, r, y - .12, top, z, z + .48, c, 1, .025); if (h) box(Math.max(p, h.x0), Math.min(q, h.x1), y - .12, top, z, z + .48, LEAD, 4, .025); x += w; }
      a = b;
    }
  }
  function building(s) {
    const { x0, x1, y1 } = s, street = isStreet(s), pits = L.SPIKES.filter(p => p.x1 > x0 - .5 && p.x0 < x1 + .5);
    const low = Math.max(-14, Math.min(y1 - (street ? 3.2 : 6.5), ...pits.map(p => p.y)) - .2), head = y1 - (street ? .5 : .84);
    if (street) { for (let x = x0; x < x1 - .05;) { const w = Math.min(rr(.9, 1.7), x1 - x); at(x + w / 2, y1 - .33, 1.12, w - .04, .36, .34, tint(V.mul(COL.stone, .8), .18), 1, I, .07); x += w; } }
    else eave(x0, x1, y1);
    const room = L.SOLIDS.some(o => o !== s && o.y0 > y1 && o.x0 < (x0 + x1) / 2 && o.x1 > (x0 + x1) / 2);
    if (street || room) footing(x0, x1, -14, y1 - .5, 1.02);
    else {
      box(x0 + .02, x1 - .02, low, y1 - .14, -2.2, .4, V.mul(COL.stone, .3), 12, .03); // its body
      front(x0, x1, head, low, 1.02); if (low > -13.9) footing(x0, x1, -14, low, 1.05);
    }
    if (!street) for (let x = x0 + rr(1.2, 3.5); x < x1 - .8; x += rr(5.5, 9)) if (free(x, 1.4) && !indoor(x) && !L.CHECK.some(c => c.name === 'washing' && x > c.x + 1.6 && x < c.x + 5.6)) { const n = k.list.length; chimney(x, y1 - .1, -1.85, rr(.9, 1.7)); if (L.SOLIDS.some(c => c.kind === 'chimney' && within(c, x, 7))) k.list.length = n; } // drawn and taken out again, so the rest of the street falls out as before
  }
  function ledge(s) { // a plank balcony on brackets, against whatever stands behind it
    const { x0, x1, y1 } = s, y = y1 - .16, base = Math.min(floorUnder(L, x0 - .2, y1 - .5), floorUnder(L, x1 + .2, y1 - .5));
    box(x0 + .03, x1 - .03, y1 - .3, y, -1.05, .95, WOOD, 6, .04);
    for (let x = x0 + .2; x < x1 - .1; x += .55) at(x, y1 - .23, .98, .07, .14, .06, IRON, 4, I, .01);
    for (const x of [x0 + .18, x1 - .18]) { seg([x, y1 - 1.1, -1.5], [x, y1 - .28, .3], .13, .13, V.mul(TIMBER, 1.2), 6); at(x, y1 - .75, -1.55, .2, 1.3, .2, TIMBER, 6); }
    // high up it hangs on a narrow gable of its own, so that nothing floats
    if (y1 - base > 3.2) { const cx = (x0 + x1) / 2, wd = x1 - x0 + .5; front(cx - wd / 2, cx + wd / 2, y1 - .45, base, -1.62, { lit: .45, dim: .72 }); at(cx, y1 - .36, -1.75, wd + .2, .18, .6, V.mul(SLATE, 1.1), 1, I, .04); }
  }
  function crate({ x0, x1, y0, y1 }) { // coffin crates, stacked
    const n = Math.max(1, Math.round((y1 - y0) / 1.05)), h = (y1 - y0 - .16) / n;
    for (let j = 0; j < n; j++) { const a = x0 + .05 + rr(0, .1), b = x1 - .05 - rr(0, .1), c = y0 + j * h, t = tint(PALEWOOD, .16); box(a, b, c + .03, c + h, -1.35, 1.02, V.mul(t, .72), 6, .04);
      for (const x of [a + .09, b - .09]) box(x - .08, x + .08, c + .03, c + h, 1.0, 1.1, t, 6, .02); for (const q of [c + .12, c + h - .09]) box(a, b, q - .07, q + .07, 1.0, 1.09, t, 6, .02);
      at((a + b) / 2, c + h / 2, 1.05, Math.hypot(b - a - .3, h - .3), .11, .05, t, 6, ROLL((j % 2 ? -1 : 1) * Math.atan2(h - .3, b - a - .3)), .02);
      for (const x of [a + .09, b - .09]) for (const q of [c + .12, c + h - .09]) at(x, q, 1.12, .06, .06, .04, IRON, 4, I, .02); }
  }
  function ceiling({ x0, x1, y0, y1 }) { // the workshop's beam ceiling, and the workshop under it
    box(x0, x1, y0, y0 + .22, -3.4, 1.15, V.mul(WOOD, .8), 6, .02); box(x0, x1, y0 + .2, y1 - .2, -2.2, .9, V.mul(WOOD, .4), 6, .05);
    for (let x = x0 + .25; x < x1; x += 3.9) box(x, x + .3, y0 - .26, y0 + .04, -3.3, 1.2, V.mul(TIMBER, 1.25), 6, .04);
    workshop(x0, x1, floorUnder(L, x0 + 1, y0), y0);
  }
  function workshop(x0, x1, y, top) {
    roofs.push({ x0, x1, y0: y, y1: top + 2 });
    box(x0 - .3, x1 + .3, y - .2, top + .2, -4.4, -3.82, V.mul(WOOD, .35), 6, .02);
    for (let x = x0; x < x1 - .05;) { const w = Math.min(rr(.34, .56), x1 - x); box(x + .012, x + w - .012, y, top, -3.8, -3.4 + rr(-.03, .02), tint(V.mul(WOOD, .78), .24), 6, .02); x += w; }
    for (const h of [1.0, 3.7]) box(x0, x1, y + h, y + h + .14, -3.45, -3.3, TIMBER, 6, .03);
    for (let x = x0; x <= x1 + .01; x += (x1 - x0) / 5) box(x - .17, x + .17, y, top, -3.45, -3.12, V.mul(TIMBER, 1.15), 6, .04); // posts
    const bay = (x1 - x0) / 5;
    for (let i = 0; i < 5; i++) {
      const a = x0 + i * bay, c = a + bay / 2;
      if (i % 2 === 0) { // coffins stored on shelves, row over row
        for (const h of [1.45, 2.85, 4.25]) { box(a + .5, a + bay - .5, y + h, y + h + .1, -3.4, -2.35, V.mul(WOOD, .95), 6, .02); for (let x = a + 1.45; x < a + bay - 1; x += 2.05) { const s = rr(.46, .54); if (!k.model('coffin', x + rr(-.1, .1), y + h + .1, -2.85, s, rr(-.07, .07), 0, [1.35, 1.08, .86])) at(x, y + h + .1 + s / 2, -2.85, 3.4 * s, s, .8, tint(PALEWOOD, .3), 6, I, .12); } }
      } else { // a window to the moon, and the tools beneath it
        at(c - 2.4, y + 4.6, -3.36, 2.1, 1.5, .1, TIMBER, 6); at(c - 2.4, y + 4.6, -3.3, 1.9, 1.3, .04, [.13, .25, .52], 5, I, .01, .34); for (const q of [-.48, 0, .48]) at(c - 2.4 + q, y + 4.6, -3.25, .06, 1.34, .05, TIMBER, 6, I, .01); at(c - 2.4, y + 4.62, -3.25, 1.94, .06, .05, TIMBER, 6, I, .01);
        at(c + 1.7, y + 2.5, -3.32, 3.6, 2.0, .1, V.mul(PALEWOOD, .55), 6); // the tool board
        for (let j = 0; j < 4; j++) { const x = c + .45 + j * .84; put(CYL, x, y + 3.3, -3.22, .08, .1, .08, IRON, 4, PITCH(PI / 2), 1); if (j % 2) { at(x, y + 2.55, -3.2, .1, 1.0, .05, PALEWOOD, 6, ROLL(rr(-.1, .1))); at(x, y + 3.05, -3.18, .46, .2, .12, IRON, 4, ROLL(rr(-.1, .1))); } else { at(x, y + 2.35, -3.2, .34, 1.05, .03, [.33, .35, .40], 4, ROLL(rr(.04, .2)), .01); at(x - .05, y + 3.02, -3.19, .3, .3, .07, WOOD, 6, ROLL(.5), .09); } }
        at(c + 1.7, y + 1.62, -3.24, 3.2, .09, .05, [.62, .48, .10], 8, I, .01); for (let j = 0; j < 17; j++) at(c + .2 + j * .19, y + 1.64, -3.2, .025, j % 4 ? .05 : .09, .02, TIMBER, 8, I, .002);
        if (!k.model('workbench', c + 1.2, y, -2.55, 1.15, 0, 0, [1.05, .95, .85])) { box(c + .2, c + 2.3, y + .72, y + .86, -3.0, -2.2, PALEWOOD, 6); for (const q of [.3, 2.2]) box(c + q - .07, c + q + .07, y, y + .72, -2.7, -2.55, WOOD, 6); }
        for (let j = 0; j < 3; j++) { const x = c - 3.3 + j * .95, len = 1.9 + j * .25, sc = len / 3.4; if (A.ids.coffin !== undefined) put(A.ids.coffin, x, y + len / 2, -3.3, sc, sc * .8, sc * .7, [.60, .47, .38], 10, Q.mul(ROLL(PI / 2 + rr(-.03, .03)), PITCH(PI / 2))); else at(x, y + len / 2, -3.1, .8, len, .35, tint(PALEWOOD, .3), 6, ROLL(rr(-.03, .03)), .1); }
      }
      lantern(a + bay * .5 + .6, top - 1.25, -1.5, i % 2 ? 8.5 : 0, 1); seg([a + bay * .5 + .6, top, -1.5], [a + bay * .5 + .6, top - .95, -1.5], .035, .035, IRON, 4);
    }
    for (let i = 0; i < 5; i += 2) { const x = x0 + (i + .5) * bay; lantern(x - 3.4, y + 2.55, -2.25, 7.5, 1.15); candles(x + 3.3, y + 1.55, -2.75, 2); }
    // Measuring stools before the benches: low, so that he is never behind one.
    for (const b of L.SOLIDS.filter(s => s.kind === 'bench' && within({ x0, x1 }, s.x0))) { const x = b.x0 - 1.5; at(x, y + .34, .92, .5, .07, .42, PALEWOOD, 6, I, .03); for (const [dx, dz] of [[-.18, -.14], [.18, -.14], [0, .15]]) seg([x + dx * 1.35, y, .92 + dz * 1.3], [x + dx, y + .32, .92 + dz], .06, .06, WOOD, 6); at(x + .03, y + .39, .95, .42, .025, .06, [.75, .58, .08], 8, ROLL(.03), .005); at(x + .24, y + .26, 1.13, .045, .26, .015, [.75, .58, .08], 8, ROLL(-.08), .003); }
    // The front of the house: the lintels at both ends and the sign that leads in.
    for (const [x, d] of [[x0, -1], [x1, 1]]) { box(x - .2, x + .2, y, top, -3.4, -2.3, V.mul(COL.stone, .6), 12, .05); box(x - .32, x + .32, top - .34, top, -3.3, -1.4, V.mul(TIMBER, 1.2), 6, .04); front(d < 0 ? x - 2.8 : x, d < 0 ? x : x + 2.8, top + 1.5, y, -3.55, { lit: .5, dim: .66 }); }
    seg([x0 - 2.3, y, -1.7], [x0 - 2.3, y + 3.3, -1.7], .16, .14, TIMBER, 6); seg([x0 - 2.3, y + 3.2, -1.7], [x0 + .1, y + 3.2, -1.7], .1, .1, TIMBER, 6);
    for (const q of [-1.95, -.25]) seg([x0 + q, y + 3.2, -1.62], [x0 + q, y + 3.0, -1.62], .03, .03, IRON, 4); sign('q_workshop', x0 - 1.1, y + 2.18, -1.62, .82);
  }
  function bench({ x0, x1, y1 }) { // a work bench: thick top on four legs, a shelf of offcuts, a vice
    const y = floorUnder(L, (x0 + x1) / 2, y1);
    box(x0 + .02, x1 - .02, y1 - .36, y1 - .14, -1.05, .95, PALEWOOD, 6, .04);
    for (const x of [x0 + .14, x1 - .14]) for (const z of [-.95, .84]) box(x - .09, x + .09, y, y1 - .36, z - .09, z + .09, WOOD, 6, .03);
    box(x0 + .14, x1 - .14, y + .2, y + .28, -.95, -.6, WOOD, 6, .02); for (let x = x0 + .4; x < x1 - .3; x += .55) at(x, y + .34, -.78, rr(.3, .5), .12, .2, tint(PALEWOOD, .3), 6, ROLL(rr(-.12, .12)), .02);
    at(x1 - .3, y1 - .55, .98, .3, .34, .14, IRON, 4, I, .03); seg([x1 - .3, y1 - .6, 1.04], [x1 - .3, y1 - .6, 1.22], .06, .06, IRON, 4); seg([x1 - .46, y1 - .6, 1.2], [x1 - .14, y1 - .6, 1.2], .035, .035, PALEWOOD, 6);
  }
  function board({ x0, x1, y0, y1 }) { // planks for coffin lids, stood on a trestle
    const y = floorUnder(L, (x0 + x1) / 2, y0);
    for (let x = x0, i = 0; x < x1 - .05; x += .2, i++) box(x + .01, Math.min(x1, x + .2) - .01, y0 + (i % 2) * .05, y1 - .1, -.9, .9 - i * .06, tint(PALEWOOD, .2), 6, .03);
    for (const h of [y0 + .25, y1 - .4]) box(x0 - .02, x1 + .02, h, h + .1, .88, .98, IRON, 4, .02);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; at(cx, cy, .96, .07, .72, .03, [.62, .47, .2], 4, I, .01); at(cx, cy + .14, .96, .34, .07, .03, [.62, .47, .2], 4, I, .01);
    for (const z of [-.8, .75]) for (const s of [-1, 1]) seg([(x0 + x1) / 2 + s * .52, y, z], [(x0 + x1) / 2 + s * .16, y0 + .06, z], .1, .1, WOOD, 6);
  }
  function piece(s) { // the small blocks of house: partitions, the floor over the cellar, the flap, the grave
    const { x0, x1, y0, y1 } = s, mid = (x0 + x1) / 2, w = x1 - x0;
    if (y1 <= .1 && y0 > -1) { for (let x = x0; x < x1 - .05;) { const d = Math.min(rr(.5, 1.1), x1 - x); box(x + .015, x + d - .015, y0, y1 - .14, -2.2, 1.12, tint(V.mul(WOOD, .9), .2), 6, .03); x += d; } for (let x = x0 + .5; x < x1; x += 2.4) box(x - .09, x + .09, y0 - .14, y0, -2.3, 1.0, TIMBER, 6, .03); return; }
    if (y0 > .2 && y1 < 2.5 && w <= 1.2) { // the delivery flap: a hanging door in a frame, iron strapped
      for (let x = x0 + .03; x < x1 - .05; x += .235) box(x, Math.min(x1 - .03, x + .215), y0 + .03, y1 - .16, -.9, .95, tint(PALEWOOD, .18), 6, .02);
      for (const h of [y0 + .2, y1 - .42]) { box(x0, x1, h, h + .09, .94, 1.02, IRON, 4, .02); for (const x of [x0 + .1, x1 - .1]) put(SPH, x, h + .045, 1.03, .08, .08, .08, [.30, .28, .24], 4, I, 0); }
      put(TOR, mid + .12, y0 + .66, 1.04, .3, .3, .3, [.45, .36, .18], 4, PITCH(PI / 2), .16); at(mid, y0 + .02, .96, w - .06, .06, .1, [.9, .55, .18], 5, I, .01, .35);
      for (const x of [x0 - .06, x1 + .06]) box(x - .1, x + .1, y1 - .1, y1 + 1.2, -1.5, -1.2, TIMBER, 6, .03); return;
    }
    // masonry: the partition of the workshop and the pier behind the flap
    box(x0 + .02, x1 - .02, y0, y1 - .14, -2.2, 1.05, V.mul(BRICK, .85), 12, .04);
    box(x0 - .08, x1 + .08, y0, y0 + .16, -2.25, 1.12, TIMBER, 6, .03); box(x0 - .08, x1 + .08, y1 - .34, y1 - .16, -2.25, 1.12, TIMBER, 6, .03);
  }
  function grave({ x0, x1, y1 }) { // the open grave at the end of the road
    const top = L.CHECK.at(-1).y, mid = (x0 + x1) / 2;
    box(x0, x1, -14, y1 - .14, -2.2, 1.25, V.mul(COL.earth, .55), 2, .05);
    box(x0 - .2, x1 + .2, y1, top - .05, -3.2, -2.25, V.mul(COL.earth, .7), 2, .1);
    for (let x = x0 + .3; x < x1; x += rr(.4, .8)) put(SPH, x, top + rr(-.1, .25), -2.7, rr(.7, 1.3), rr(.5, .9), 1.1, tint(COL.earth, .3), 2, I, 0);
    for (const s of [x0 + .14, x1 - .14]) box(s - .08, s + .08, y1, top - .04, -2.1, 1.1, PALEWOOD, 6, .02);
    seg([x1 + .5, top, -2.3], [x1 + 1.0, top + 1.5, -2.3], .07, .07, PALEWOOD, 6); at(x1 + .46, top + .06, -2.3, .42, .5, .08, IRON, 4, ROLL(-.3), .12);
    if (!k.model('celtic', mid, top + .1, -3.0, 2.3, .15, .06, [.95, .97, 1])) at(mid, top + 1.1, -3, .5, 2.2, .3, COL.stone, 1, ROLL(.06));
    for (const q of [-.55, .55]) seg([mid - 1.9 + q, top, -1.9], [mid - 1.9 + q, top + 1.1, -1.9], .08, .08, TIMBER, 6); sign('q_grave', mid - 1.9, top + .72, -1.84, .74);
    candles(x0 + .7, y1, -1.5, 3); glow(mid, top + .9, .3, 5.5, V.mul(WARM, .45));
  }

  // ---- the streets: paving behind the way, lamps, and what undertakers leave standing about. The shop fronts across it are
  // painted (boards).
  for (const s of streets) {
    const { x0, x1, y1 } = s;
    box(x0, x1, y1 - .4, y1 - .03, -9.8, -2.2, V.mul(COL.slab, .75), 11, .02);
    for (let x = x0; x < x1 - .1;) { const w = Math.min(rr(.7, 1.6), x1 - x); at(x + w / 2, y1 + .04, -2.5, w - .05, rr(.14, .24), .5, tint(V.mul(COL.stone, .75), .2), 1, ROLL(rr(-.03, .03)), .08); x += w; }
    for (let x = x0 + rr(2, 5); x < x1 - 1; x += rr(3.4, 6.5)) {
      if (indoor(x) || !free(x, 1.3)) continue;
      const kind = R(), z = rr(-5.6, -3.8);
      if (kind < .3) { const len = rr(1.9, 2.4), sc = len / 3.4; if (A.ids.coffin !== undefined) for (let j = 0; j < 1 + (R() < .6); j++) put(A.ids.coffin, x + j * .85, y1 + len / 2 - .03, z, sc, sc * .8, sc * .7, [1.05, .84, .68], 10, Q.mul(ROLL(PI / 2 + rr(-.16, .16)), PITCH(PI / 2))); else at(x, y1 + len / 2, z, .8, len, .4, V.mul(PALEWOOD, .6), 6, ROLL(rr(-.15, .15)), .1); }
      else if (kind < .55) { for (let j = 0; j < 2; j++) k.grave(x + j * rr(.9, 1.3), y1, z - j * .5, rr(.75, 1)); }
      else if (kind < .75) { for (let j = 0; j < 3; j++) { const sz = rr(.55, .8), cx = x + rr(-.15, .15), cy = y1 + j * .5 + .27, q = ROLL(rr(-.05, .05)); at(cx, cy, z, sz * 1.6, .46, sz, tint(PALEWOOD, .2), 6, q, .06); for (const d of [-.55, .55]) at(cx + d * sz, cy, z + sz / 2 + .01, .07, .47, .02, TIMBER, 6, q, .005); at(cx, cy, z + sz / 2 + .005, sz * 1.5, .05, .02, TIMBER, 6, q, .005); } }
      else post(x, y1, -3.2, rr(2.6, 3.2), 0);
    }
    for (let x = x0 + 9; x < x1 - 3; x += 19) if (!indoor(x) && free(x, 1.6)) post(x, y1);
  }

  // ---- behind the roofs: further houses, darker, with gables
  for (let x = -3; x < 735;) {
    const w = rr(3, 5.6), cx = x + w / 2; x += w + rr(.2, 2.2);
    if (indoor(cx) || streets.some(s => within(s, cx, w / 2)) || crumbles.some(c => within(c, cx, 5))) continue;
    const near = Math.max(roofAt(L, cx - w, -99), roofAt(L, cx, -99), roofAt(L, cx + w, -99)); const here = roofAt(L, cx, -99); if (near < 1 || here > -.6 && here < 1) continue; // at ground level a gable would stand on the pavement
    const peak = R() < .22 && !L.RINGS.some(r => Math.abs(r.x - cx) < 5), top = near + (peak ? rr(-.4, .8) : -rr(1.0, 3.0)) - w * .25;
    far(cx, w, near - 17, top, rr(-6.6, -5.0), rr(.62, .85));
  }

  // ---- the pits: thorns of iron on a dark floor, the back of the street behind them, a dull red from below
  for (const p of L.SPIKES) {
    const { x0, x1, y } = p, sides = [roofAt(L, x0 - .3, y + 3), roofAt(L, x1 + .3, y + 3)], wall = Math.max(y + 1.2, Math.min(...sides) - 2.1);
    box(x0, x1, -14, y - .1, -2.2, 1.0, V.mul(COL.stone, .24), 12);
    box(x0, x1, y - .12, y - .02, -4.2, 1.15, V.mul(COL.slab, .9), 11, .02);
    front(x0 - .3, x1 + .3, wall, y - .1, -2.9, { lit: .5, dim: .6 }); eave(x0 - .3, x1 + .3, wall + .3, -2.9);
    for (let x = x0 + .25; x < x1 - .1; x += .42) for (const z of [-.9, -.05, .75]) { const h = rr(.6, .85), q = ROLL(rr(-.09, .09)); put(CYL, x + z * .1, y + h / 2, z, .2, h, .2, THORN, 4, q, 0); }
    at((x0 + x1) / 2, y + .17, -.1, x1 - x0, .07, .07, IRON, 4, I, .01);
    for (let x = x0 + Math.min(1.5, (x1 - x0) / 2); x < x1; x += 7.5) glow(x, y + 1.2, 1.3, 5.6, [1.15, .26, .11]);
  }

  // ---- washing lines that carry the hoops
  for (const g of chains) {
    const a = g[0].x - 3.1, b = g.at(-1).x + 3.1, H = Math.max(...g.map(r => r.y)) + 1.15, z = -.14;
    for (const [x, d] of [[a, 1], [b, -1]]) {
      const base = Math.max(floorUnder(L, x, H - 1), H - 16), h = H - base;
      if (!(h < 3.4 && k.model('laundrypole', x, base, -1.45, h + .3, 0, 0, [1.15, 1.05, .95]))) { seg([x, base, -1.55], [x + d * .06, H + .3, -1.45], .24, .15, PALEWOOD, 6); at(x, H - .25, -1.45, .8, .1, .12, PALEWOOD, 6, ROLL(d * .07), .02); seg([x, base + Math.min(1.6, h * .4), -1.55], [x - d * .7, base, -1.7], .1, .1, WOOD, 6); }
      seg([x, H, -1.45], [x + d * .35, H, z], .07, .07, WOOD, 6);
    }
    const pts = [a + .35, ...g.map(r => r.x), b - .35], cord = [.42, .38, .30];
    for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], n = 4; for (let j = 0; j < n; j++) { const f = j / n, e = (j + 1) / n, sag = t => H - Math.sin(t * PI) * Math.min(.3, (q - p) * .04); seg([p + (q - p) * f, sag(f), z], [p + (q - p) * e, sag(e), z], .055, .055, cord, 8); } }
    for (const r of g) seg([r.x, H, z], [r.x, r.y + .12, z], .05, .05, cord, 8);
    // washing on the line, well away from the hoops and behind him
    for (let x = a + .9; x < b - .7; x += rr(.9, 1.7)) {
      if (g.some(r => Math.abs(r.x - x) < 1.55)) continue;
      const c = V.mul(CLOTH[Math.floor(R() * CLOTH.length)], rr(.7, 1)), kind = R(), ww = rr(.55, .95), hh = rr(.55, 1.05), y = H - .22, q = ROLL(rr(-.08, .08));
      if (kind < .4) { const n = 4; for (let j = 0; j < n; j++) { const h = hh * (1 + Math.sin(j * 2.1 + x) * .12); at(x + ((j + .5) / n - .5) * ww, y - h / 2, -.42 + (j % 2) * .035, ww / n + .015, h, .035, V.mul(c, j % 2 ? .82 : 1), 8, q, .05); } for (const s of [-1, 1]) at(x + s * ww * .34, y + .02, -.38, .06, .16, .08, PALEWOOD, 6, q, .01); }
      else if (kind < .75) { at(x, y - .34, -.42, .46, .62, .04, c, 8, q, .08); for (const s of [-1, 1]) at(x + s * .33, y - .24, -.42, .34, .17, .04, c, 8, ROLL(s * -.75), .06); }
      else for (const s of [-.14, .14]) { at(x + s, y - .28, -.42, .16, .46, .04, c, 8, q, .06); at(x + s + .07, y - .52, -.42, .26, .15, .04, c, 8, q, .06); }
    }
  }
  // The arm over the road, for the hoop a hearse is jumped from.
  for (const r of L.RINGS.filter(r => !r.reach)) {
    const y = floorUnder(L, r.x, r.y - 2), x = r.x + 3.4, H = r.y + 1.3;
    seg([x, y, -1.8], [x, H + .5, -1.8], .3, .2, TIMBER, 6); at(x, y + .2, -1.8, .7, .4, .7, V.mul(COL.stone, .5), 1, I, .1);
    seg([x, H, -1.8], [r.x, H, -.14], .14, .1, TIMBER, 6); seg([x, H - 1.5, -1.8], [x - 1.5, H, -1.2], .1, .1, TIMBER, 6); seg([r.x, H, -.14], [r.x, r.y + .12, -.14], .06, .06, [.42, .38, .30], 8);
    lantern(x - .5, H - .5, -1.6, 0); seg([x - .5, H, -1.6], [x - .5, H - .3, -1.6], .03, .03, IRON, 4);
  }

  // ---- a wall behind the awnings, up to the gutter
  if (crumbles.length) {
    const a = crumbles[0].x0 - 2.2, b = crumbles.at(-1).x1 + 3.4, y = roofAt(L, a, 0), top = Math.max(...crumbles.map(c => c.y1)) + 2.6;
    front(a, b, top, y, -2.3, { lit: .55, dim: .8, depth: .7 }); eave(a - .2, b + .2, top + .5, -2.3);
    for (const c of crumbles) for (const x of [c.x0 + .12, c.x1 - .12]) { at(x, c.y1 - .5, -2.2, .16, 1.1, .2, IRON, 4, I, .02); put(TOR, x, c.y1 - .12, -2.1, .24, .24, .24, IRON, 4, PITCH(PI / 2), .2); }
  }
  buildSack(k, A); // behind the workshop (extras.js)
  // ---- the gaps that lead through flats: three lit windows, and washing strung across where a fall is caught. No thorns,
  // no red: those are for the gaps that kill.
  let seed = 11; const own = (a, b) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647); // the washing's own run of chance
  k.aside(() => { for (const g of L.NETS || []) {
    const { x0, x1 } = g, w = x1 - x0, low = L.SOLIDS.some(s => s.flat && within(s, x0 + 2) && s.y1 === 1.2) ? 1.2 : -7;
    box(x0, x1, -14, low, -3.6, -2.4, V.mul(COL.stone, .24), 12);
    front(x0 - .3, x1 + .3, 10.1, low, -2.9, { lit: 0, dim: .78, plain: true }); eave(x0 - .3, x1 + .3, 10.4, -2.9);
    for (const f of [.16, .42, .68]) litWindow(x0 + w * f, 8.55, -2.8);
    for (const [y, z, shade] of [[g.y + .5, -1.6, .72], [g.y, -.55, 1]]) {
      seg([x0, y + .12, z], [(x0 + x1) / 2, y - .08, z], .045, .045, [.55, .48, .36], 8); seg([(x0 + x1) / 2, y - .08, z], [x1, y + .12, z], .045, .045, [.55, .48, .36], 8);
      for (const x of [x0 + .1, x1 - .1]) { at(x, y + .12, z, .2, .34, .2, IRON, 4, I, .03); seg([x, y - .5, -2.8], [x, y + .1, z], .07, .07, WOOD, 6); }
      for (let x = x0 + .35, i = 0; x < x1 - 1.2; i++) {
        const kind = ['sheet', 'sheet', 'shirt', 'sheet', 'drawers'][i % 5], sw = Math.min(kind === 'sheet' ? own(1.2, 1.8) : 1.1, x1 - .3 - x), c = V.mul(i % 4 === 2 ? CLOTH[1 + (i % 3)] : [.70, .67, .60], own(.85, 1.05) * shade), dip = .2 * Math.sin(PI * (x + sw / 2 - x0) / w) - .1;
        garment(at, kind, x + sw / 2, y - dip + .03, z, sw, own(.85, 1.3), c, .06);
        x += sw + own(.14, .42);
      }
    }
  } });
  // a window with somebody at home: bright, curtained, its box of flowers, and its light on what is about
  function litWindow(x, y, z) {
    at(x, y, z, 1.34, 1.62, .14, PALEWOOD, 6, I, .03); at(x, y, z + .09, 1.06, 1.34, .03, [1, .6, .2], 5, I, .01, .85);
    at(x, y, z + .12, .07, 1.34, .03, TIMBER, 6, I, .005); at(x, y + .22, z + .12, 1.06, .07, .03, TIMBER, 6, I, .005);
    for (const s of [-1, 1]) { at(x + s * .42, y + .12, z + .14, .24, 1.1, .03, [.55, .10, .06], 8, ROLL(s * .09), .04, .12); at(x + s * .86, y, z + .08, .34, 1.62, .07, [.12, .24, .18], 6, I, .02); }
    at(x, y + .9, z + .1, 1.6, .18, .34, V.mul(COL.stone, .9), 1, I, .04); at(x, y - .9, z + .18, 1.6, .14, .44, V.mul(COL.stone, .9), 1, I, .03);
    for (let i = 0; i < 6; i++) put(SPH, x - .55 + i * .22, y - .76, z + .32, .17, .16, .17, i % 2 ? [.55, .09, .07] : [.14, .24, .09], 8, I, 0);
    glow(x, y - .5, z + 1.3, 4.6, V.mul(WARM, .85));
  }

  // the rooms behind the two fronts, and the cellar (flats.js)
  let flats = null; if (L.NETS?.length) k.aside(() => { flats = buildFlats(L, k, A); });
  if (flats) { flames.push(...flats.flames); glows.push(...flats.glows); roofs.push(...flats.roofs); faces.cellar.push(...flats.front); }
  const fronts = Object.entries(faces).filter(([, pieces]) => pieces.length).map(([id, pieces]) => ({ id, pieces, x0: Math.min(...pieces.map(p => p.d[0])) - 1, x1: Math.max(...pieces.map(p => p.d[0])) + 1 }));
  // ---- places with something of their own
  for (const e of L.EGGS) {
    if (e.id === 'cellar') cellar(e);
    if (e.id === 'ruler') angel(e);
    if (e.id === 'angel') niche(e);
    if (e.id === 'break') breakroom(e);
    if (e.id === 'hatch') { seg([e.x + .2, e.y + 2.2, -1.3], [e.x + .2, e.y + .9, -1.3], .05, .05, IRON, 4); at(e.x + .2, e.y + .55, -1.3, .5, .7, .4, IRON, 4, I, .12); put(TOR, e.x + .2, e.y + 2.2, -1.3, .5, .5, .5, IRON, 4, PITCH(PI / 2), .2); }
  }
  function cellar(e) { // the stock under the floor
    const room = L.SOLIDS.find(s => isBuilding(s) && within(s, e.x) && Math.abs(s.y1 - e.y) < .1); if (!room) return;
    const { x0, x1, y1: y } = room, top = roofAt(L, e.x) - .5;
    roofs.push({ x0, x1, y0: y, y1: top });
    box(x0, x1, y, top + .5, -3.4, -2.2, V.mul(BRICK, .7), 12, .03); for (const x of [x0, x1]) box(x - .3, x + .3, y, top, -2.5, -1.4, V.mul(COL.stone, .5), 12, .05);
    for (const h of [.95, 2.2]) for (let a = x0 + 5.2; a < x1 - 2; a += 3.3) { box(a - 1.4, a + 1.4, y + h, y + h + .09, -2.5, -1.7, WOOD, 6, .02); const sc = rr(.48, .56); if (!k.model('coffin', a, y + h + .09, -2.1, sc, rr(-.08, .08), 0, [.66, .53, .44])) at(a, y + h + .35, -2.1, 3 * sc, sc, .7, V.mul(PALEWOOD, .7), 6, I, .12); }
    for (let x = x0 + .6; x < x1; x += 4.4) box(x, x + .22, y, top, -2.5, -2.25, TIMBER, 6, .03);
    seg([x0 + 3.4, y, -2.1], [x0 + 3.4, y + 1.7, -2.1], .08, .08, TIMBER, 6); sign('q_cellar', x0 + 3.4, y + 1.55, -2.05, .78);
    candles(x0 + 1.4, y, -1.3, 3); at(x1 - 2.2, y + .2, -1.9, .9, .4, .6, WOOD, 6); candles(x1 - 2.2, y + .4, -1.9, 3);
    glow(x0 + 2.4, y + 1.6, .3, 7, V.mul(WARM, .6)); glow(x1 - 3, y + 1.5, .2, 6, V.mul(WARM, .45));
  }
  function angel(e) { // the measuring angel on its plinth
    const y = roofAt(L, e.x), x = e.x + .1;
    box(x - .55, x + .55, y, y + .2, -1.6, -.45, V.mul(COL.stone, .7), 1, .05); box(x - .38, x + .38, y + .2, y + 1.3, -1.45, -.6, V.mul(COL.warm, .75), 12, .05); box(x - .5, x + .5, y + 1.3, y + 1.45, -1.55, -.5, V.mul(COL.stone, .8), 1, .04);
    if (!k.model('rulerangel', x, y + 1.42, -1.0, 2.2, 0, 0, [1.08, 1.05, 1])) { k.model('angel', x, y + 1.42, -1.0, 2.1, -.3, 0, [1, 1, 1.05]); for (let i = 0; i < 4; i++) at(x + .35 + i * .2, y + 2.6 + (i % 2) * .2, -.7, .3, .07, .04, [.8, .6, .08], 8, ROLL(i % 2 ? -.75 : .75), .01); }
    sign('q_angel', x, y + .42, -.57, .7); candles(x - .8, y, -.8, 2); glow(x - .3, y + 2.6, .6, 4.5, V.mul(WARM, .4));
  }
  function niche(e) { // a wall niche over its ledge
    const y = roofAt(L, e.x), top = e.y + 2.5, a = e.x - 2.1, b = e.x + 1.6;
    front(a, b, e.y - .4, y, -1.75, { lit: .3, dim: .7 }); box(a, b, e.y - .4, top, -2.3, -2.0, V.mul(COL.warm, .42), 12, .04);
    box(a, e.x - .9, e.y, top, -2.0, -1.6, V.mul(COL.warm, .62), 12, .05); box(e.x + .9, b, e.y, top, -2.0, -1.6, V.mul(COL.warm, .62), 12, .05);
    k.arch(e.x, 1.7, e.y + 1.0, .75, -1.6, .26, .4, V.mul(COL.stone, 1), 6); box(a - .15, b + .15, top, top + .22, -2.4, -1.4, V.mul(COL.stone, .7), 1, .05); at((a + b) / 2, top + .34, -1.9, b - a + .4, .2, 1.1, V.mul(SLATE, 1.1), 1, I, .05);
    candles(e.x - .55, e.y, -1.55, 2); candles(e.x + .6, e.y, -1.55, 2); glow(e.x, e.y + 1.1, -.4, 4, V.mul(WARM, .45));
  }
  function breakroom(e) { // the night shift, under the bridge
    const room = L.SOLIDS.find(s => isBuilding(s) && within(s, e.x) && Math.abs(s.y1 - e.y) < .1); if (!room) return;
    const { x0, x1, y1: y } = room, over = L.SOLIDS.find(s => s.kind === 'bridge' && within(s, e.x)), top = over ? over.y0 : y + 4.4;
    roofs.push({ x0, x1, y0: y, y1: top });
    for (let x = x0; x < x1 - .05;) { const w = Math.min(rr(.4, .7), x1 - x); box(x + .012, x + w - .012, y, top, -3.2, -2.6, tint(V.mul(WOOD, .85), .24), 6, .02); x += w; }
    box(x0, x1, y + 1.0, y + 1.14, -2.65, -2.5, TIMBER, 6, .03); for (const x of [x0 + .15, (x0 + x1) / 2 + 1.6, x1 - .15]) box(x - .15, x + .15, y, top, -2.65, -2.3, TIMBER, 6, .04);
    const t = e.x + 3.4;
    put(CYL, t, y + .8, -1.5, 1.5, .1, 1.0, PALEWOOD, 6, I, 1); seg([t, y, -1.5], [t, y + .76, -1.5], .18, .14, WOOD, 6); for (const q of [-.4, .05, .45]) put(CYL, t + q, y + .92, -1.35 - Math.abs(q) * .3, .14, .14, .14, [.62, .58, .5], 8, I, 1.3);
    sign('q_break', e.x - .9, y + 2.2, -2.5, .86); put(CYL, t, y + 2.9, -2.52, .7, .08, .7, [.62, .58, .5], 8, PITCH(PI / 2), 1); at(t, y + 3.0, -2.46, .04, .24, .02, TIMBER, 6); at(t + .1, y + 2.9, -2.46, .2, .04, .02, TIMBER, 6);
    seg([t - 1.6, top, -1.2], [t - 1.6, y + 2.9, -1.2], .03, .03, IRON, 4); lantern(t - 1.6, y + 2.6, -1.2, 7.5, .65);
  }
  // The widow's washing: her sign, a tub, and a dripping shirt.
  { const c = L.CHECK.find(c => c.name === 'washing'); if (c) { const x = c.x + 3.6, y = c.y;
    for (const q of [-1.15, 1.15]) seg([x + q, y, -1.8], [x + q, y + 2.1, -1.8], .1, .08, PALEWOOD, 6); seg([x - 1.15, y + 2.05, -1.8], [x + 1.15, y + 2.05, -1.8], .06, .06, PALEWOOD, 6); for (const q of [-.7, .7]) seg([x + q, y + 2.05, -1.75], [x + q, y + 1.86, -1.75], .025, .025, [.42, .38, .3], 8);
    sign('q_washing', x, y + 1.06, -1.74, .8);
    put(CYL, x + 2.2, y + .3, -1.4, 1.0, .6, 1.0, WOOD, 6, I, 1.15); for (const h of [.14, .46]) put(TOR, x + 2.2, y + h, -1.4, 1.02, 1.02, 1.02, IRON, 4, I, .07); put(CYL, x + 2.2, y + .59, -1.4, .92, .04, .92, [.10, .17, .26], 4, I, 1); at(x + 2.45, y + .72, -1.3, .42, .3, .2, CLOTH[0], 8, ROLL(.5), .12);
    candles(x - 1.6, y, -1.5, 2); glow(x, y + 1.5, -.2, 4.5, V.mul(WARM, .42)); } }
  // The signpost on the way to the stall.
  if (L.WARES?.length) { const x = L.WARES[0].x - 70, y = roofAt(L, x);
    seg([x, y, -1.3], [x + .03, y + 2.7, -1.3], .18, .13, TIMBER, 6); put(SPH, x + .03, y + 2.78, -1.3, .24, .24, .24, TIMBER, 6, I, 0); at(x, y + .1, -1.3, .6, .2, .5, V.mul(COL.stone, .6), 1, I, .08);
    sign('q_toStall', x + .5, y + 1.96, -1.18, .56); sign('q_toShop', x - .5, y + 1.26, -1.16, .52); post(x - 1.7, y, -2.0, 2.8); }
  // Gates of the yard: the piers and the arch they drop from.
  for (const d of L.DOORS?.yard || []) { const x = (d.x0 + d.x1) / 2; box(x - .7, x + .7, d.y0, d.y0 + 7.2, -3.0, -2.25, V.mul(COL.warm, .6), 12, .08); box(x - .85, x + .85, d.y0 + 7.0, d.y0 + 7.5, -3.1, -2.0, V.mul(COL.stone, .8), 1, .08); lantern(x, d.y0 + 2.6, -2.05, 0); }

  // ---- the road of the last fight: ruts, and the two worn lines the coaches stop at
  { const road = streets.find(s => L.RINGS.some(r => !r.reach && within(s, r.x))); if (road) {
    const y = road.y1; for (const z of [-.75, .55]) box(road.x0 + 1, road.x1 - 1, y - .01, y + .004, z - .12, z + .12, V.mul(COL.slab, .45), 2, .001);
    for (const x of L.MARKS.splint?.lines || [693, 699]) { for (let z = -2.15; z < 1.2; z += .46) at(x + rr(-.03, .03), y + .006, z + .2, rr(.2, .3), .016, rr(.3, .42), tint([.34, .30, .21], .2), 1, ROLL(0), .004); at(x, y - .3, 1.36, .24, .34, .04, [.34, .30, .21], 1, I, .02); }
  } }

  // ---- the way in: the door he came through, in a house that goes up out of the picture
  { const c = L.CHECK[0], x = c.x - 1.6, y = c.y;
    front(-4, x + 4.9, y + 9.5, y, -2.2, { lit: .4, dim: .85, plain: true });
    for (const q of [-.95, .95]) box(x + q - .22, x + q + .22, y, y + 2.45, -2.2, -1.45, V.mul(COL.warm, .9), 12, .05); k.arch(x, 1.7, y + 2.3, .85, -1.62, .3, .5, V.mul(COL.stone, 1.1), 7);
    box(x - .75, x + .75, y, y + 2.45, -1.82, -1.66, [.028, .02, .016], 6, .02); put(CYL, x, y + 2.4, -1.74, 1.5, .08, 1.5, [.028, .02, .016], 6, PITCH(PI / 2), 1); box(x - 1.3, x + 1.3, y, y + .12, -1.9, -1.2, V.mul(COL.stone, .8), 1, .03);
    lantern(x + 1.55, y + 2.4, -1.35, 6, .42); }

  // A lamp beside every checkpoint, and a lit doorway where the way out is.
  for (const c of L.CHECK) lamps.push({ x: c.x + 1.4, y: c.y + 2.6, z: 1.6, r: 8, c: V.mul(WARM, .8) });
  const out = L.MARKS.exit;
  if (out) {
    for (const q of [-1, 1]) { box(out.x + q * 1.1 - .18, out.x + q * 1.1 + .18, out.y, out.y + 2.7, -1.3, -.7, COL.warm, 12); flame(out.x + q * 1.1, out.y + 3.1, -.9); }
    box(out.x - 1.4, out.x + 1.4, out.y + 2.7, out.y + 3, -1.3, -.7, V.mul(COL.stone, .9), 1); box(out.x - .92, out.x + .92, out.y, out.y + 2.7, -1.5, -1.38, [.42, .22, .07], 5, .02, I, .1); box(out.x - .2, out.x + .2, out.y, out.y + 2.66, -1.39, -1.34, [.9, .52, .18], 5, .01, I, .42);
    for (const q of [-1, 1]) { const a = out.x + q * .23, b = out.x + q * .92; // two leaves, left ajar
      for (let j = 0; j < 3; j++) box(Math.min(a, b) + j * .23 + .008, Math.min(a, b) + (j + 1) * .23 - .008, out.y + .02, out.y + 2.66, -1.3, -1.18, tint(WOOD, .12), 6, .02);
      for (const h of [.45, 2.15]) box(Math.min(a, b), Math.max(a, b), out.y + h, out.y + h + .1, -1.19, -1.13, IRON, 4, .01);
      put(TOR, out.x + q * .38, out.y + 1.3, -1.12, .13, .13, .13, IRON, 4, I, .22); }
    lamps.push({ x: out.x, y: out.y + 2, z: .6, r: 7, c: WARM });
  }
  return { flames, lamps, roofs: [...L.ROOFS || [], ...roofs], glows, fronts };
}

// ---- what a rule moves or adds, drawn picture by picture: the hatch and the bridge, the awnings that give way, and the
// angel's ruler. o: { add, t, near(x), at(crumble) its own time, smoothed, ruler: seconds since it began to unfold }.
export function drawQuarter(G, o) {
  const { add, near, t } = o;
  const at = (x, y, z, w, h, d, c, mat = 1, q = I, bev = .03, em = 0) => add(BOX, [x, y, z, mat, ...q, w, h, d, bev, ...c, em]);
  const box = (x0, x1, y0, y1, z0, z1, c, mat, bev) => at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, mat, I, bev);
  const bar = (a, b, d, c, mat = 4) => { const v = V.sub(b, a), l = V.len(v) || .01; add(CYL, [...V.mul(V.add(a, b), .5), mat, ...Q.fromY(V.mul(v, 1 / l)), d, l, d, 1, ...c, 0]); };
  for (const c of G.solids) {
    if (!MOVING.includes(c.kind) || !near(c.x0) && !near(c.x1)) continue;
    const bridge = c.kind === 'bridge';
    if (c.off) { if (!bridge) box(c.x0, c.x0 + .14, c.y1 - (c.x1 - c.x0), c.y1 - .1, -1.0, .95, PALEWOOD, 6); continue; } // the lid hangs
    const n = Math.round((c.x1 - c.x0) / .5), w = (c.x1 - c.x0) / n, deep = bridge ? .55 : c.y1 - c.y0 - .14;
    box(c.x0, c.x1, c.y1 - .1, c.y1, -1.2, 1.05, LIT, 1);
    for (let i = 0; i < n; i++) { const v = Math.sin(i * 7.1); box(c.x0 + i * w + .015, c.x0 + (i + 1) * w - .015, c.y1 - .1 - deep, c.y1 - .1, -1.15, .95 + v * .04, V.mul(PALEWOOD, .7 + v * .12), 6); }
    for (const h of bridge ? [c.y1 - .24, c.y1 - .1 - deep] : [c.y1 - .28]) box(c.x0, c.x1, h, h + .1, .95, 1.06, IRON, 4);
    if (!bridge) { add(TOR, [(c.x0 + c.x1) / 2, c.y1 - .32, 1.08, 4, ...PITCH(PI / 2), .24, .24, .24, .18, .45, .36, .18, 0]); continue; }
    // the bridge: a beam under it, posts and a rope rail behind him, chains at both ends
    box(c.x0, c.x1, c.y0, c.y1 - .1 - deep, -.9, -.3, TIMBER, 6);
    const posts = Math.round((c.x1 - c.x0) / 2.8);
    for (let i = 0; i <= posts; i++) { const x = c.x0 + .15 + i * (c.x1 - c.x0 - .3) / posts; bar([x, c.y1 - .2, -1.3], [x, c.y1 + .95, -1.3], .11, WOOD, 6); if (i < posts) { const e = x + (c.x1 - c.x0 - .3) / posts; bar([x, c.y1 + .9, -1.3], [(x + e) / 2, c.y1 + .68, -1.3], .045, [.4, .36, .28], 8); bar([(x + e) / 2, c.y1 + .68, -1.3], [e, c.y1 + .9, -1.3], .045, [.4, .36, .28], 8); } }
    for (const [x, d] of [[c.x0 + .2, -1], [c.x1 - .2, 1]]) bar([x, c.y1, -1.35], [x + d * .8, c.y1 + 3.2, -1.9], .07, IRON);
  }
  // Awnings: cloth on two iron arms from the wall. They sag, give way, and are wound up again.
  for (const [i, c] of G.crumbles.entries()) if (near(c.x0)) {
    const n = 5, w = (c.x1 - c.x0) / n, time = o.at(c);
    const sag = c.st === 'shake' ? Math.min(1, time / .45) * .24 : 0, fall = c.st === 'fall' ? Math.min(1, time * 3.2) : 0, back = c.st === 'idle' && time < .35 && time > 0 && G.t > 3 ? 1 - time / .35 : 0, hang = Math.max(fall, back);
    for (const x of [c.x0 + .08, c.x1 - .08]) { bar([x, c.y1 - .14, -2.2], [x, c.y1 - .14 - fall * .9, 1.02 - fall * .5], .09, IRON); bar([x, c.y1 - 1.1, -2.2], [x, c.y1 - .2, -.5], .07, IRON); }
    for (let j = 0; j < n; j++) {
      const x = c.x0 + w * (j + .5), belly = Math.sin((j + .5) / n * PI), y = c.y1 - .05 - sag * belly + (sag ? Math.sin(t * 46 + j * 2.3) * .025 : 0), col = V.mul(j % 2 ? [.46, .41, .32] : [.36, .075, .06], 1 - hang * .66);
      const tip = hang * (1.35 + Math.sin(j * 5.1 + i) * .15), q = PITCH(tip + .02), half = 1.36 * (1 - hang * (.42 + .1 * Math.sin(j * 3.3 + i))), mz = -1.62 + Math.cos(tip) * half, my = y - Math.sin(tip) * half; // limp cloth bunches up
      at(x, my, mz, w * (1 - hang * .14) - .012, .08, half * 2, col, 8, q);
      const fz = -1.62 + Math.cos(tip) * half * 2, fy = y - Math.sin(tip) * half * 2;
      at(x, fy - .13, fz + .03, w - .02, .2, .035, col, 8, ROLL(sag ? Math.sin(t * 30 + j) * .08 : 0));
      add(CYL, [x, fy - .23, fz + .03, 8, ...PITCH(PI / 2), w - .03, .03, .2, 1, ...col, 0]);
      if (!hang) at(x, y + .03, fz, w - .005, .07, .09, LIT, 1); // the pale edge, as on every top that carries him
    }
    bar([c.x0, c.y1 - .1, -1.62], [c.x1, c.y1 - .1, -1.62], .11, WOOD, 6);
  }
  drawRule(G, o, s => (s.flat ? null : grows(s))); // the angel's folding rule (extras.js)
}
