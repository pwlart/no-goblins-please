// The dark below the cemetery, as it looks (sim/levels/below.js). buildBelow fills the static world once: the brick
// places of the stretches, the shafts under their pits and the marks one sees from above. createBelow draws what the
// rules move or take away, every picture: ladder boards, grates, the porter, the ghost stones, the water. world.js draws
// no solid of a stretch. Everything here reads the rules' state and changes nothing of it.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL } from '../render/renderer.js';
import { COL, createKit } from '../render/kit.js';
import { beam } from '../sim/below.js';
import { LIT } from './world.js';
import { paintBoard } from './signs.js';

const PI = Math.PI, I = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const BRICK = [.150, .098, .078], MORTAR = [.118, .100, .090], DARK = [.012, .012, .014], BLACK = [.0025, .0038, .0060], SHOAL = [.016, .034, .046], IRON = [.17, .165, .175], DEEP = [.062, .092, .140], PALE = [.56, .60, .63], COLD = [.30, .62, .90];
const EDGE = .20; // own glow of the worn edge one can stand on: readable where no light reaches
// The solids of a stretch: what lies within its height and reaches into it, and its ladder, whose boards climb out through the pit.
// (By overlap, not by the middle: the trial's right wall has its middle past x1, and world.js would dress it as a house.)
export const belongs = (L, s) => L.BELOW.some(b => s.grows === 'ladder-' + b.id || (s.x0 < b.x1 && s.x1 > b.x0 && s.y0 >= b.y0 && s.y1 <= b.y1));
const moves = s => s.door || s.grows || s.ghost;
// The signs of the trial (texts.js, keys below.*): where they hang, their board's width and size.
export const BOARDS = [['below_porter', 'below.porter', 2.4, 37.15, -17.18, .82], ['below_stones', 'below.stones', 3.2, 32.5, -17.12, .70], ['below_exit', 'below.exit', 2.3, 35.9, -13.75, .80]];

// The face of a sign down here: the cemetery's board, with room between the letters and the frame.
export function paintNotice(g, w, h, lines) {
  const ink = '#cfe0e8', font = s => `bold ${s}px "Palatino Linotype", Palatino, Georgia, serif`;
  paintBoard(g, w, h, [], '#151b1f', ink); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(100);
  const s = Math.min(h * .66 / (lines.length * 1.1), ...lines.map(t => w * .82 / g.measureText(t).width * 100)); g.font = font(s);
  lines.forEach((t, i) => g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * s * 1.1));
}

export function buildBelow(k, A, L) {
  const own = createKit(29, A.ids), { put, rr, R, seg, arch } = own; // random numbers of its own: what stands above stays where it was
  // A long box goes in pieces: the renderer bounds each one with a ball, and a wall forty wide would reach up into the yard.
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 12, bev = .05, em = 0, q = I) => { const n = q === I ? Math.max(1, Math.ceil((x1 - x0) / 6)) : 1, w = (x1 - x0) / n; for (let i = 0; i < n; i++) put(BOX, x0 + (i + .5) * w, (y0 + y1) / 2, (z0 + z1) / 2, w, y1 - y0, z1 - z0, c, mat, q, n > 1 ? .002 : bev, em); };
  // The pale worn edge, stone by stone, along what carries him.
  const lip = (x0, x1, y) => { box(x0, x1, y - .14, y - .004, -1.9, .98, V.mul(LIT, .17), 11, .01); for (let x = x0; x < x1 - .05;) { let w = rr(.8, 1.5); if (x1 - x - w < .6) w = x1 - x; box(x + .006, x + w - .006, y - .17, y + .012, .96, 1.36, own.tint(LIT, .10), 1, .035, EDGE); x += w; } };
  for (const b of L.BELOW) {
    const x0 = b.x0 - 7, x1 = b.x1 + 7, solids = L.SOLIDS.filter(s => belongs(L, s)), waters = L.WATERS.filter(w => w.x0 >= b.x0 && w.x1 <= b.x1);
    box(x0, x1, b.y0 - 1.5, b.y1 + 1.2, -2.75, -2.16, V.mul(BRICK, .22), 12, .06); // the wall behind everything: dark, he has to stand out against it
    box(x0, b.x0 + .02, b.y0 - .5, b.y1 + 1.2, -2.2, 1.28, MORTAR); box(b.x1 - .02, x1, b.y0 - .5, b.y1 + 1.2, -2.2, 1.28, MORTAR);
    box(x0, x1, b.y0 - 2.4, b.y0 + .02, -2.2, 1.6, V.mul(COL.earth, .5), 2, .2);
    const deep = s => waters.some(w => Math.abs(w.bed - s.y1) < .01 && s.x0 >= w.x0 - .01 && s.x1 <= w.x1 + .01); // under water: no edge
    for (const s of solids) {
      if (moves(s)) continue;
      const wall = s.y1 >= b.y1 - .01, bed = deep(s);
      box(s.x0, s.x1, s.y0, s.y1 - (wall || bed ? 0 : .12), -2.2, 1.26, bed ? V.mul(MORTAR, .45) : s.y1 - s.y0 < 1 ? BRICK : V.mul(BRICK, .9), 12, .05);
      if (!wall && !bed) lip(s.x0, s.x1, s.y1);
    }
    // Brick vaults: ribs and their piers on the back wall, over every deck a solid makes.
    const vault = (a, e, floor, spring, high, step) => { const n = Math.max(1, Math.round((e - a) / step)), w = (e - a) / n; for (let i = 0; i <= n; i++) { const x = a + i * w; box(x - .2, x + .2, floor, spring, -2.2, -1.94, V.mul(BRICK, .35), 12, .04); box(x - .28, x + .28, spring - .16, spring + .04, -2.22, -1.86, V.mul(LIT, .6), 1, .04); } for (let i = 0; i < n; i++) arch(a + (i + .5) * w, w - .3, spring, high, -2.08, .24, .24, V.mul(BRICK, .42), 5); };
    const lower = solids.filter(s => !moves(s) && s.y1 < b.y1 - 5 && !deep(s) && s.y1 - s.y0 > 2), floor = Math.max(...lower.map(s => s.y1), b.y0 + 4);
    const upper = solids.find(s => !moves(s) && s.kind !== 'ledge' && s.y1 > floor + 2 && s.y1 < b.y1 - 2 && s.x1 - s.x0 > 8);
    if (upper) {
      vault(upper.x0 + .3, upper.x1 - .5, upper.y1, upper.y1 + 1.55, 1.3, 4.7); vault(b.x0 + 1.2, b.x1 - 6, floor, floor + 1.7, 1.05, 4.0);
      box(b.x0, upper.x1 - .2, b.y1 - .12, b.y1 + 1.2, -2.2, .1, V.mul(BRICK, .8), 12, .08); // the roof of the upper deck
      for (let x = upper.x0 + rr(.4, 1.6); x < upper.x1 - .8; x += rr(1.2, 3.4)) { let p = [x, b.y1 - .05, rr(-1.6, -.2)]; for (let i = 0, n = 2 + (R() * 3 | 0); i < n; i++) { const q = [p[0] + rr(-.2, .2), p[1] - rr(.22, .42), p[2] + rr(-.1, .1)]; seg(p, q, .075 - i * .015, .06 - i * .015, COL.bark, 6); p = q; } } // roots
    }
    // Puddles: flat dark discs that catch the eyes' light.
    for (const s of solids) if (!moves(s) && !deep(s) && s.y1 < b.y1 - 1 && s.x1 - s.x0 > 1.6) for (let x = s.x0 + rr(.5, 1.6); x < s.x1 - .7; x += rr(2.8, 5.6)) { const w = rr(.5, 1.1); put(CYL, x, s.y1 - .0015, rr(-.6, .3), w, .012, w * rr(.35, .55), [.006, .010, .017], 11, I, 1, 0); }
    // Water: black down to the bed. Its moving line of light is drawn every picture.
    // What one wades is lighter and shows its floor; what takes him is black.
    for (const w of waters) { box(w.x0, w.x1, w.bed, w.y - .02, -2.15, -.25, w.back ? BLACK : SHOAL, 0, .01, w.back ? 0 : .42); if (!w.back) for (let x = w.x0 + .04, i = 0; x < w.x1 - .2; i++) { const e = Math.min(w.x1 - .04, x + .62 + .3 * Math.sin(i * 7.3)); box(x, e - .05, w.bed - .06, w.bed + .025 + .015 * Math.sin(i * 3.1), -.2, 1.3, V.mul(LIT, .22 + .06 * Math.sin(i * 5.7)), 1, .025, .075); x = e; } }
    // Rubble at the feet of the walls, never where one walks.
    for (let i = 0; i < 26; i++) { const x = rr(b.x0 + 1, b.x1 - 1), f = solids.find(s => !moves(s) && !deep(s) && x > s.x0 + .3 && x < s.x1 - .3 && s.y1 < b.y1 - 3); if (f) { const s = rr(.12, .34); box(x - s, x + s, f.y1, f.y1 + s * .7, -2.1, -2.1 + s * 1.6, own.tint(BRICK, .3), 1, .07, 0, ROLL(rr(-.3, .3))); } }
    // ---- the shaft under its pit, and what one sees of it from above: a drain's brick arch, no spikes, no red
    const p = b.pit; if (p) {
      for (const [a, e] of [[p.x0 - .65, p.x0], [p.x1, p.x1 + .65]]) { for (let y = -.45; y > b.y1 + .1; y -= .62) box(a, e, Math.max(b.y1, y - .6), y - .02, -2.2, .9, own.tint(y < -.4 ? DEEP : BRICK, .2), 12, .05); }
      const cx = (p.x0 + p.x1) / 2;
      for (let i = 0; i < 6; i++) box(cx - .7, cx + .7, -.85 - i * .3, -.55 - i * .3, -2.26, -2.15, V.mul([.035, .12, .27], .35 + i * .13), 5, .01, .75); box(cx - .7, cx + .7, -2.6, -2.35, -2.26, -2.15, [.035, .12, .27], 5, .01, .75); // a cold shine out of the depth
      arch(cx, 1.4, -1.18, .72, -2.08, .26, .3, V.mul(DEEP, 1.9), 6); box(cx - .95, cx + .95, -2.78, -2.58, -2.25, -1.85, V.mul(PALE, .5), 1, .04, .16);
      for (const q of [-.42, 0, .42]) box(cx + q - .03, cx + q + .03, -2.6, -.63 + (q ? 0 : .12), -2.14, -2.09, IRON, 4, .01);
      for (const s of [-1, 1]) box(cx + s * .7 - .14, cx + s * .7 + .14, -2.6, -1.18, -2.2, -1.95, V.mul(DEEP, 1.6), 1, .05);
    }
  }
  for (const [id, , w, x, y, s] of BOARDS) if (A.ids[id] !== undefined) {
    box(x - w * s / 2 - .06, x + w * s / 2 + .06, y - .1, y - .01, -2.16, -1.66, COL.wood, 6, .02);
    for (const q of [-1, 1]) box(x + q * (w * s / 2 - .12) - .015, x + q * (w * s / 2 - .12) + .015, y + s, y + s + .42, -1.84, -1.80, IRON, 4, .004);
  }
  // Everything that lies wholly down there is a storey of its own to the renderer; the shafts and the marks are not.
  for (const e of own.list) k.list.push(e.d[1] < -9 ? { ...e, u: true } : e);
}

export function createBelow(A) {
  let last = null, clock = 0, rise = 0, since = new Map(), lastX = 0, rinsing = false, wave = null; // since: when each egg was first seen to hold
  // Once per rule step (view.events): water thrown up where something goes in.
  function events(G, puff) {
    for (const e of G.ev) {
      if (e.type === 'splash') puff(e.x, e.y, .7, 16, [.16, .26, .36], { v: 1.6, up: 3.2, size: .09, life: .5, g: 13, add: true });
      else if (e.type === 'rinse') { rinsing = true; puff(e.x, e.y + .4, .6, 40, [.10, .17, .25], { v: 3.4, up: 2.6, size: .12, life: .7, g: 11, add: true }); }
    }
  }
  // o: add (casting), late (glowing things, no shadow), P (particles), lights, t, cam
  function draw(G, o) {
    const L = G.L; if (!L.BELOW?.length) return; const { add, late, P, lights, t, cam } = o;
    const have = id => G.keep.eggs.includes(id);
    if (G !== last) { last = G; since = new Map(G.keep.eggs.map(id => [id, -99])); rise = 0; wave = null; rinsing = false; clock = t; lastX = G.p.x; }
    const dt = clamp(t - clock, 0, .1); clock = t;
    const view = s => s.x1 > cam.x - cam.z * 1.35 - 2 && s.x0 < cam.x + cam.z * 1.35 + 2 && s.y1 > cam.y - cam.z * .95 && s.y0 < cam.y + cam.z * .95;
    const box = (sink, x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .05, em = 0, q = I) => sink(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...q, x1 - x0, y1 - y0, z1 - z0, bev, ...c, em]);
    const ball = (sink, p, d, c, mat = 1, em = 0, q = I) => sink(SPH, [...p, mat, ...q, d[0], d[1], d[2], 0, ...c, em]);
    const line = (sink, u, v, d, c, em) => { const w = V.sub(v, u), l = V.len(w) || .01; sink(CYL, [...V.mul(V.add(u, v), .5), 5, ...Q.fromY(V.mul(w, 1 / l)), d, l, d, 1, ...c, em]); };

    for (const b of L.BELOW) {
      if (b.x0 - 8 > cam.x + cam.z * 1.4 || b.x1 + 8 < cam.x - cam.z * 1.4) continue;
      const here = G.below?.id === b.id ? G.below : null, seen = cam.y - cam.z * .9 < b.y1;
      pitWater(b);
      for (const s of G.solids) {
        if (!moves(s) || !belongs(L, s)) continue;
        if (s.ghost) continue; // drawn below, in whatever state
        if (s.grows) board(s);
        else if (s.door === 'porter') gate(b, s);
        else if (!s.off && view(s)) bars(s, s.y0, s.y1);
      }
      if (!seen) continue;
      const waters = L.WATERS.filter(w => w.x0 >= b.x0 && w.x1 <= b.x1);
      for (const w of waters) water(w);
      if (b.ghosts) ghosts(b, here);
      if (b.gaze) porter(b, here);
    }
    // Eyes of what lives below glow through the dark, in pairs and cold.
    for (const e of G.en) if (e.deep && e.live && e.k === 'beetle' && Math.abs(e.x - cam.x) < cam.z * 1.35 + 3 && Math.abs(e.y - cam.y) <= cam.z) {
      const q = Q.axis(0, 1, 0, e.d > 0 ? -.5 : -PI + .5), bob = Math.abs(Math.sin((e.t + e.hx) * 26)) * .02;
      for (const s of [-1, 1]) { const p = V.add([e.x, e.y + bob, 0], Q.rot(q, [.56, .30, s * .13])); ball(late, p, [.085, .085, .085], COLD, 5, 6); P.push(p[0], p[1], p[2] + .06, .20, .03, .11, .20, 0); }
    }
    if (rinsing) { rinsing = false; wave = { t, from: lastX, w: L.WATERS.filter(w => w.back).sort((m, n) => Math.abs(m.back.x - G.p.x) - Math.abs(n.back.x - G.p.x))[0] }; }
    lastX = G.p.x; // where he was one picture ago: that is where the water took him
    // The signs' faces: drawn here because a face that stands still would be drawn for every shadow too.
    for (const [id, , w, x, y, s] of BOARDS) if (A.ids[id] !== undefined && view({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + s })) late(A.ids[id], [x, y, -1.78, 10, ...I, s, s, s, 0, 1.2, 1.16, 1.08, .30]);
    if (wave) rinse(t - wave.t);

    function pitWater(b) { // a thread of rain water runs over the rim; it is all one needs to see that the pit leads on
      const p = b.pit; if (!p || cam.y + cam.z * .9 < -4 || cam.y - cam.z * .9 > 1) return;
      // rain water runs off the rim in a thin, broken thread: beads of it, thrown a little out, thinner as they fall
      for (let i = 0; i < 64; i++) { const u = (t * .85 + i / 64 + Math.sin(i * 9.7) * .006) % 1, y = .02 - u * (.5 + u * 4.3), x = p.x0 + .02 + Math.min(.16, u * .7) + Math.sin(i * 4.3 + t * 7) * .012 * (1 + u * 2), e = (1 - u * .65) * (.75 + .25 * Math.sin(i * 12.9)); P.push(x, y, 1.02, .055 - u * .018, .16 * e, .24 * e, .34 * e, 0); }
      for (let i = 0; i < 6; i++) { const u = (t * 2.3 + i / 6) % 1; P.push(p.x0 + .02 - u * .22 * (i % 3 - 1), .03 + Math.sin(u * PI) * .12, 1.02, .035, .14 * (1 - u), .21 * (1 - u), .30 * (1 - u), 0); } // it splashes at the lip
      const cx = (p.x0 + p.x1) / 2;
      for (let i = 0; i < 5; i++) { const u = (t * .9 + i * .2) % 1; P.push(cx + Math.sin(i * 7.1) * .7, -.7 - u * u * 3.6, -.6 + i * .3, .035, .10 * (1 - u), .26 * (1 - u), .45 * (1 - u), 0); } // drips
      for (let i = 0; i < 9; i++) P.push(cx - .95 + i * .24, -1.55 + Math.sin(t * .5 + i * 2.1) * .3 + (i % 3) * .22, -.4 + (i % 2) * .5, .95, .016, .062, .15, 0); // the cold air that comes up, blue in the dark of the shaft
      if (Math.abs(cam.x - cx) < cam.z * 1.35) lights.push({ x: cx, y: -1.7, z: .2, r: 3.4, c: [.22, .70, 1.6] }); // cool light from below: there is room down there
    }
    function board(s) { // a coffin's board let down on two ropes, one after the other with a clatter
      if (s.off) { since.delete(s.grows); return; } if (!since.has(s.grows)) since.set(s.grows, t); // taken away again (test mode off): the next time it clatters again
      const i = clamp(Math.round((s.y1 + 20.1) / 2.23), 0, 12), past = t - since.get(s.grows) - i * .07, u = clamp(past / .28, 0, 1); if (past < 0) return;
      const fall = u < .75 ? (1 - (u / .75) ** 2) * 1.6 : Math.sin((u - .75) * 4 * PI) * .09, tip = (1 - u) * (i % 2 ? .5 : -.5), y = s.y1 + fall;
      if (u < 1 && u > .7) for (const e of [-1, 1]) P.push((s.x0 + s.x1) / 2 + e * (.3 + (u - .7) * 2), s.y1 - .08, .6, .25 + (u - .7), .06, .052, .045, .5 * (1 - u) / .3);
      if (!view(s)) return; const cx = (s.x0 + s.x1) / 2, w = s.x1 - s.x0, q = ROLL(tip);
      box(add, s.x0, s.x1, y - .30, y - .02, -1.0, .92, [.30, .20, .12], 6, .06, 0, q); box(add, s.x0, s.x1, y - .075, y + .006, -.98, 1.0, [.42, .33, .22], 6, .02, .22, q);
      box(add, cx - w * .28, cx + w * .28, y - .24, y - .13, .92, .96, [.62, .48, .22], 4, .01, .10, q);
      for (const e of [-1, 1]) { box(add, cx + e * w * .40 - .04, cx + e * w * .40 + .04, y - .33, y + .012, -1.02, 1.02, IRON, 4, .01, 0, q); line(late, [cx + e * w * .40, y, -.9], [s.x1 + .02, y + 1.15, -1.3], .03, [.16, .13, .09], .5); }
    }
    function bars(s, y0, y1, H = s.y1 - s.y0) { // a grate across the way: iron bars in a row towards the eye, two rails, counted from its foot (H: its full height)
      if (y1 - y0 < .05) return; const x = (s.x0 + s.x1) / 2;
      for (let z = -1.75; z < 1.2; z += .56) { box(add, x - .065, x + .065, y0, y1, z - .065, z + .065, IRON, 4, .03, .12); box(add, x - .09, x + .09, y0, y0 + .14, z - .09, z + .09, [.3, .29, .3], 4, .03, .12); }
      for (const h of [.3, .72]) if (y0 + H * h < y1) box(add, x - .09, x + .09, y0 + H * h - .06, y0 + H * h + .06, -1.9, 1.22, IRON, 4, .02, .10);
    }
    function gate(b, s) {
      if (!s.off) since.delete(s.door); else if (!since.has(s.door)) since.set(s.door, t);
      const u = gone(b), up = u * u * (3 - 2 * u), top = b.gaze.y - .72;
      if (!view(s)) return;
      const vault = b.gaze.y + 1.0, y = top + up * 2.05, hi = Math.min(s.y1 + up * 2.05, vault);
      bars(s, s.y0 + (vault - s.y0) * up, Math.min(y, vault), top - s.y0); if (hi > y) box(add, s.x0 - .1, s.x1 + .1, y - .04, hi, -1.9, .2, [.19, .18, .165], 12, .08, .06);
    }
    function gone(b) { const at = since.get(b.gaze.id); return at === undefined ? 0 : clamp((t - at - .45) / .9, 0, 1); } // how far the porter is on his way up
    // The porter: a stone face in a doorman's cap, high on his grate. Asleep with his mouth open; who looks at him long
    // enough sees him open his eyes, and he goes up into the vault with his grate.
    function porter(b, here) {
      const open = have('porter'), look = open ? 1 : clamp((here?.gaze ?? 0) / .5, 0, 1), up = gone(b), lift = up * up * (3 - 2 * up) * 2.05;
      if (up >= 1) return;
      const c = [b.gaze.x + .16, b.gaze.y + .04 + lift, .55]; if (!view({ x0: c[0] - 1, x1: c[0] + 1, y0: c[1] - 1, y1: c[1] + 1 })) return;
      const snore = .5 + .5 * Math.sin(t * 1.9), at = (x, y, z) => [c[0] + x, c[1] + y, c[2] + z];
      // He goes up in one piece: the deck above him hides what enters it, and what would stick out on top of it is cut off.
      const roof = L.SOLIDS.find(q => !moves(q) && q.x0 < b.gaze.x && q.x1 > b.gaze.x && q.y0 > b.gaze.y && q.y0 < b.gaze.y + 2), cut = (roof ? roof.y1 : b.gaze.y + 1.5) - .03;
      const under = sink => (m, d) => { const lo = d[1] - d[9] / 2; if (lo >= cut) return; if (d[1] + d[9] / 2 > cut) { d = [...d]; d[1] = (lo + cut) / 2; d[9] = cut - lo; } sink(m, d); }, a = under(add), g = under(late);
      const S = [.31, .30, .27], S2 = [.40, .385, .34], LIP = [.17, .15, .14];
      box(a, c[0] - .74, c[0] + .74, c[1] - .82, c[1] + .74, c[2] - .5, c[2] - .1, [.17, .165, .155], 12, .2, .05);
      ball(a, at(0, -.06, -.02), [1.16, 1.34, .66], S, 1, .10);
      for (const s of [-1, 1]) ball(a, at(s * .62, -.02, -.08), [.2, .34, .22], S, 1, .08); // ears
      // cap: crown, band, peak, a brass button
      a(CYL, [...at(0, .58, 0), 8, ...ROLL(-.06), 1.22, .34, .78, 1.08, .055, .085, .17, .25]); a(CYL, [...at(0, .42, .03), 8, ...ROLL(-.06), 1.20, .10, .80, 1, .46, .34, .10, .22]);
      box(a, c[0] - .56, c[0] + .56, c[1] + .30, c[1] + .37, c[2] + .05, c[2] + .55, [.02, .025, .045], 4, .03, .1, ROLL(-.06)); ball(a, at(0, .58, .42), [.13, .13, .08], [.95, .68, .2], 4, .5);
      // brows and eyes
      for (const s of [-1, 1]) {
        const e = at(s * .25, .08, .29);
        box(a, e[0] - .21, e[0] + .21, e[1] + .10 + look * .05, e[1] + .19 + look * .05, c[2] + .24, c[2] + .40, S2, 1, .04, .14, ROLL(s * (.14 - look * .26)));
        ball(a, e, [.34, .26, .10], [.07, .062, .055], 0);
        if (look < .06) { ball(a, [e[0], e[1] + .012, e[2] + .035], [.33, .22, .11], S2, 1, .12); for (const q of [-1, 1]) line(g, [e[0], e[1] - .075, e[2] + .11], [e[0] + q * .15, e[1] - .025, e[2] + .09], .030, [.05, .035, .03], 1); } // closed: a lid and its lash line, smiling down
        else {
          const h = .19 * look, to = V.norm(V.sub([G.p.x, G.p.y + 1.3, 1.4], e));
          ball(g, [e[0], e[1], e[2] + .05], [.25, h, .08], [.55, .85, 1], 5, 1.5 * look + .3); ball(g, [e[0] + to[0] * .065, e[1] + to[1] * .05 * look, e[2] + .10], [.085, Math.min(.085, h), .04], [.01, .015, .02], 0);
          ball(a, [e[0], e[1] + .04 + h * .55, e[2] + .03], [.34, .10, .14], S2, 1, .12); if (e[1] < b.gaze.y + 1) P.push(e[0], e[1], e[2] + .16, .30, .03 * look, .08 * look, .13 * look, 0);
        }
      }
      ball(a, at(0, -.15, .36), [.24, .40, .28], S2, 1, .12); // nose
      for (const s of [-1, 1]) { ball(a, at(s * .23, -.36, .32), [.50, .17, .18], [.52, .50, .45], 1, .12, ROLL(-s * .34)); ball(a, at(s * .46, -.48, .28), [.2, .13, .13], [.52, .50, .45], 1, .12, ROLL(-s * .8)); }
      ball(a, at(0, -.53, .26), [.30, open || look > .5 ? .05 : .09 + .11 * snore, .14], [.02, .012, .012], 0); ball(a, at(0, -.68 - (open ? 0 : snore * .015), .2), [.42, .13, .2], LIP, 1, .12);
      // "z z z" while he sleeps: three letters that grow as they drift up and away
      if (!open && look < .06) for (let i = 0; i < 3; i++) {
        const u = (t * .30 + i / 3) % 1, s = .055 + u * .10, x = c[0] + .72 + u * .75 + Math.sin(u * 6) * .06, y = c[1] + .1 + u * .95, z = c[2] + .5, f = Math.min(1, u * 5) * Math.min(1, (1 - u) * 3.5);
        for (const [p, q] of [[[-1, 1], [1, 1]], [[1, 1], [-1, -1]], [[-1, -1], [1, -1]]]) line(late, [x + p[0] * s, y + p[1] * s, z], [x + q[0] * s, y + q[1] * s, z], .018 + u * .010, [.52, .58, .68], .75 * f);
      }
    }
    // Ghost stones. Nothing but the outlines of three sunken gravestones, until a head lies in the pool and shines from
    // below: then they stand on the water, pale. Flicker and sinking follow the grace that runs out, not a clock.
    function ghosts(b, here) {
      const gh = b.ghosts, glow = here?.glow ?? 0, up = glow > 0;
      rise = up ? Math.min(1, rise + dt * 7) : Math.max(0, rise - dt * 3.5);
      const fading = up && glow < .899, on = !fading || Math.floor(glow * 16) % 2 === 0, sink = fading ? (1 - glow / .9) * .11 : 0;
      const w = L.WATERS.find(q => q.x0 === gh.x0), y = w ? w.y : gh.y, bed = w ? w.bed : y - 2.5;
      let i = 0;
      for (const s of G.solids) {
        if (!s.ghost || s.x0 < b.x0 || s.x1 > b.x1) continue; i++; if (!view({ x0: s.x0, x1: s.x1, y0: bed, y1: s.y1 + .2 })) continue;
        const cx = (s.x0 + s.x1) / 2, hw = (s.x1 - s.x0) / 2, top = s.y1 - sink - .2 * (1 - rise); // solid at once; the picture comes up a hand's breadth in a seventh of a second
        if (up) {
          // a headstone with a flat crown to stand on: pale above the water, its foot seen dim and blue under the surface
          const e = on ? 1 : .25, wet = [.07, .16, .22], INK = [.05, .08, .11];
          box(late, s.x0, s.x1, top - .15, top, -.85, 1.05, V.mul(PALE, .55), 1, .05, .10 * e + .03);
          if (top - .15 > y) box(late, s.x0 + .07, s.x1 - .07, y, top - .13, .5, 1.0, V.mul(PALE, .45), 1, .04, .10 * e + .03);
          box(late, s.x0 + .07, s.x1 - .07, y - .66, y, .5, .98, wet, 1, .05, .22 * e + .03);
          const at = ([dx, dy], z = 1.08) => [cx + dx, top + dy, z], crown = [[-hw + .06, -.30], [-hw + .02, -.14], [-hw + .10, -.04], [-hw + .24, -.008], [hw - .24, -.008], [hw - .10, -.04], [hw - .02, -.14], [hw - .06, -.30]];
          for (let j = 0; j + 1 < crown.length; j++) line(late, at(crown[j]), at(crown[j + 1]), .034, [.80, .94, 1], 1.6 * e); // the hard bright edge, the shape of a headstone
          for (const q of [-1, 1]) { line(late, at([q * (hw - .06), -.30]), at([q * (hw - .08), -.55]), .024, [.45, .70, .90], 1.0 * e); line(late, at([q * (hw - .08), -.55]), at([q * (hw - .09), -.92]), .020, [.22, .46, .62], .7 * e); }
          box(late, cx - .055, cx + .055, top - .66, top - .14, 1.0, 1.04, INK, 0, .012); box(late, cx - .19, cx + .19, top - .33, top - .23, 1.0, 1.045, INK, 0, .012); // the cross cut into it
          for (let j = 0; j < 3; j++) P.push(s.x0 + .2 + j * .4, y - .02, 1.12, .42, .014 * e, .045 * e, .07 * e, 0);
        } else {
          // sunk: a gravestone's outline below the surface, wavering
          const k = y - .24 - rise * .1, pts = [[-hw + .1, -1.25], [-hw + .1, -.34], [-hw + .2, -.14], [-.26, -.01], [0, .03], [.26, -.01], [hw - .2, -.14], [hw - .1, -.34], [hw - .1, -1.25]];
          const at = ([dx, dy]) => [cx + dx + Math.sin(t * 1.6 + dy * 5 + i * 2) * .045, k + dy + Math.sin(t * 2.3 + dx * 4 + i) * .016, 1.0];
          for (let j = 0; j + 1 < pts.length; j++) { const f = 1 - Math.max(0, -pts[j][1] - .4) * .75; line(late, at(pts[j]), at(pts[j + 1]), .034, [.22, .46, .58], .95 * f); }
          line(late, at([0, -.24]), at([0, -.72]), .030, [.20, .42, .54], .6); line(late, at([-.18, -.38]), at([.18, -.38]), .030, [.20, .42, .54], .6);
        }
      }
      // The pool glows from below where the head lies.
      const head = G.s; if (up && head.st !== 'home' && head.x > gh.x0 - .5 && head.x < gh.x1 + .5 && head.y < y) {
        const e = .5 + .5 * clamp(glow / .9, 0, 1);
        for (let j = -3; j <= 3; j++) P.push(clamp(head.x + j * .9, gh.x0 + .3, gh.x1 - .3), y - .55, .75, 1.15 - Math.abs(j) * .12, .006 * e, .030 * e, .044 * e, 0);
        P.push(head.x, head.y, 1.15, .75, .05, .14, .18, 0);
        lights.push({ x: head.x, y: y - .25, z: 1.7, r: 6.5, c: [.20 * e, .62 * e, .80 * e] });
      }
    }
    function water(w) { // black, and on it a thin moving line of light
      if (!view({ x0: w.x0, x1: w.x1, y0: w.y - .5, y1: w.y + .5 })) return;
      const a = Math.max(w.x0, cam.x - cam.z * 1.3 - 1), e = Math.min(w.x1, cam.x + cam.z * 1.3 + 1), h = x => w.y - .012 + Math.sin(x * 2.6 + t * 1.9) * .022 + Math.sin(x * 5.3 - t * 2.9) * .012;
      for (let x = w.x0 + Math.floor((a - w.x0) / .3) * .3; x < e - .02; x += .3) {
        const x1 = Math.min(w.x1, x + .3), g = .5 + .5 * Math.sin(x * 1.45 - t * 1.25) * Math.sin(x * .62 + t * .8);
        line(late, [x, h(x), 1.16], [x1, h(x1), 1.16], .020 + .012 * g, [.22, .46, .66], .45 + 1.25 * g * g);
        if (g > .72) line(late, [x + .05, h(x) - .20, 1.0], [x1 - .04, h(x1) - .21, 1.0], .014, [.12, .26, .40], (g - .72) * 2.2); // a second glint lower down: it moves
      }
    }
    // Black water took him. The jump to the bank happens between two pictures, so a black wave stands over the whole way
    // at once, holds a moment and runs back into the pool; he is free of it well before he can steer (RINSE, .9 s).
    function rinse(age) {
      const w = wave.w; if (!w || age > .55) { wave = null; return; }
      const to = w.back.x, dir = Math.sign(to - (w.x0 + w.x1) / 2) || 1, k = clamp((age - .16) / .39, 0, 1), draw = k * k * (3 - 2 * k);
      const head = to + dir * 1.0 - dir * draw * (Math.abs(to - wave.from) + 2.2), tail = wave.from - dir * 1.0, len = Math.max(0, (head - tail) * dir), foot = w.back.y - .9;
      if (len < .1) return;
      const n = Math.ceil(len / .3), crest = d => (2.15 - clamp((d - 1.9) * .22, 0, .9) + .09 * Math.sin(d * 3.3 - age * 17)) * (1 - .55 * k);
      let last = null; // the lip curls over at its head, from the tip back onto the crest and along it
      for (let j = 0; j <= 6; j++) { const a = -.7 + j * (Math.PI / 2 + .7) / 6, q = [head + dir * .42 * Math.cos(a), w.back.y + crest(0) - .36 + .36 * Math.sin(a), 1.62]; if (last) line(late, last, q, .035 + .007 * j, [.45, .72, .95], 1.5); last = q; }
      for (let i = 0; i <= n; i++) {
        const d = i * len / n, x = head - dir * d, high = w.back.y + crest(d), e = 1 - .7 * d / Math.max(len, 4);
        ball(late, [x, (foot + high) / 2, 1.5], [1.1, high - foot, .14], BLACK, 0);
        if (i) { const q = [x, high, 1.62]; line(late, last, q, .06 * e, [.45, .72, .95], 1.5 * e); last = q; }
        if (i % 3 === 0) P.push(x, high + .03 + .05 * Math.sin(i * 5 + age * 20), 1.65, .11, .07 * e, .13 * e, .21 * e, 0); // spray
      }
    }
  }
  return { events, draw };
}
