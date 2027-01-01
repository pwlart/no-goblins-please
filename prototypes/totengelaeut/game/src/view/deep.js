// The big tomb that shuts behind him, the water that moves a board, the niche on the roof and (gift.js) the chain moment.
// Everything is drawn from the state: G.half (tomb, rock, tide, niche), G.keep.eggs and G.gift. A loaded save shows the
// finished state at once; only how things move is remembered here.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { createGiftShow } from './gift.js';
import { drawLink, PITCHED } from './finds.js';
import * as D from './actors.js';

const PI = Math.PI, ID = [0, 0, 0, 1], clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const ROLL = a => Q.axis(0, 0, 1, a), YAW = a => Q.axis(0, 1, 0, a), PITCH = a => Q.axis(1, 0, 0, a);
const STONE = [.235, .232, .225], PALE = [.29, .28, .255], WOOD = [.20, .15, .12], IRON = [.12, .13, .16], BRASS = [.85, .6, .22], DUST = [.075, .068, .055], WATER = [.20, .34, .46];
const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// ---- what stands before the big tomb's room
// Takes out of the kit's list, from `from` on, what has to give way to the picture of the inside. whole: as it stood, with
// the doorway cut into its left wall; open: what stays when the front is gone; front: what goes. Pieces marked `front`
// (world.js: windows, the barred niche) go as they are; large boxes are cut along the room's edges, small ones by their middle.
export function carve(list, from, T) {
  const { room, door } = T, out = { whole: [], open: [], front: [] }, mine = list.splice(from);
  const DOOR = { x0: door.x0 - .1, x1: door.x1, y0: -1, y1: door.y1, z0: -.9 }, ROOM = { x0: room.x0, x1: room.x1, y0: -1, y1: room.y1, z0: -1.9 };
  const within = (p, r) => p.d[0] > r.x0 && p.d[0] < r.x1 && p.d[1] < r.y1 && p.d[2] > r.z0;
  for (const p of mine) {
    const d = p.d, box = p.m === BOX && Math.abs(d[4]) + Math.abs(d[5]) + Math.abs(d[6]) < 1e-6;
    if (p.front) { out.whole.push(p); out.front.push(p); continue; }
    if (!box) { // arch stones, ivy, the models: by their middle
      if (within(p, DOOR)) continue;
      if (within(p, { ...ROOM, y1: room.y1 + .2 })) { out.whole.push(p); out.front.push(p); } else list.push(p);
      continue;
    }
    const b = { x0: d[0] - d[8] / 2, x1: d[0] + d[8] / 2, y0: d[1] - d[9] / 2, y1: d[1] + d[9] / 2, z0: d[2] - d[10] / 2, z1: d[2] + d[10] / 2 };
    const meets = r => b.x0 < r.x1 - .05 && b.x1 > r.x0 + .05 && b.y0 < r.y1 - .05 && b.z1 > r.z0 + .05;
    if (!meets(DOOR) && !meets(ROOM)) { list.push(p); continue; }
    const as = c => ({ m: p.m, d: [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2, ...d.slice(3, 8), c.x1 - c.x0, c.y1 - c.y0, c.z1 - c.z0, ...d.slice(11)] });
    for (const solid of meets(DOOR) ? cut(b, DOOR).rest : [b]) {
      const c = cut(solid, ROOM); out.whole.push(as(solid));
      for (const r of c.rest) out.open.push(as(r));
      if (c.inside) out.front.push(as(c.inside));
    }
  }
  return out;
}
// A box against a region open to the front: what is in it, and what is left as boxes, above it first (one joint runs across
// like a course), then beside, then behind. Slivers stay with their neighbour.
function cut(b, r) {
  const rest = [], c = { ...b }, off = (key, at, part) => { if (part[key[0] + '1'] - part[key[0] + '0'] > .05) rest.push(part); c[key] = at; };
  if (!(b.x0 < r.x1 - .05 && b.x1 > r.x0 + .05 && b.y0 < r.y1 - .05 && b.z1 > r.z0 + .05)) return { rest: [b], inside: null };
  if (c.y1 > r.y1) off('y1', r.y1, { ...c, y0: r.y1 });
  if (c.x0 < r.x0) off('x0', r.x0, { ...c, x1: r.x0 });
  if (c.x1 > r.x1) off('x1', r.x1, { ...c, x0: r.x1 });
  if (c.z0 < r.z0) off('z0', r.z0, { ...c, z1: r.z0 });
  return { rest, inside: c };
}

// Seconds of the lodger's visit after the latch: the coffin goes back and opens, he sits up, looks, sinks; it stands up.
const VISIT = { back: .5, up: 1.1, down: 4.3, gone: 4.9, end: 5.6 };
const HALL = { x0: 77.1, x1: 83.5, y0: -1, y1: 3.9 };
const WHEEL = [131.75, 3.0], WHEEL2 = [135.72, 2.3], GUTTER = [129.9, 1.3], TURNED = -.5, BUCKET = 131.75, LUG = .55, SINK = 1.95;

export function createDeep(A) {
  const gift = createGiftShow(A);
  let time = 0, fade = null, door = 0, level = 0, lift = 0, visit = null, roofed = null;
  // While the room lies open, no rain falls in it and its floor is dry.
  function roof(c, open) { if (!c.R || roofed && roofed.from === c.roofs && roofed.open === open) return; roofed = { from: c.roofs, open }; c.R.setRoofs(open ? [...c.roofs, HALL] : c.roofs); }

  const has = (G, id) => G.keep.eggs.includes(id);
  const isShut = G => !has(G, 'tenant') && !!G.half?.tomb?.shut, isLevel = G => !has(G, 'tenant') && !!G.half?.tomb?.lid;
  const isInside = G => { const T = G.L.DEEP.tomb, p = G.p; return p.x > T.door.x0 + .2 && p.x < T.room.x1 && p.y > -.6 && p.y < T.room.y1 && !p.dead; };

  function reset() { fade = null; visit = null; gift.reset(); }

  function update(dt, G) {
    time += dt; gift.update(dt, G); if (!G.L.DEEP) return;
    const inside = isInside(G) ? 1 : 0, shut = isShut(G) ? 1 : 0, flat = isLevel(G) ? 1 : 0, up = flat && G.half.tomb.mercy ? 1 : 0;
    if (fade === null) { fade = inside; door = shut; level = flat; lift = up; return; }
    const go = (v, to, secs) => to > v ? Math.min(to, v + dt / secs) : Math.max(to, v - dt / secs);
    fade = go(fade, inside, .3); door = go(door, shut, shut ? .22 : .8); level = go(level, flat, flat ? .55 : .6); lift = go(lift, up, .7);
    if (visit !== null && (visit += dt) >= VISIT.end) visit = null;
  }

  // Called once a step with the step's events; the answer is how hard the picture jolts.
  function events(G, fx) {
    let jolt = gift.events(G, fx) || 0; if (!G.L.DEEP) return jolt;
    const { puff, sparks } = fx, T = G.L.DEEP.tomb;
    for (const e of G.ev) switch (e.type) {
      case 'shut': jolt = Math.max(jolt, .24); puff((T.door.x0 + T.door.x1) / 2, .15, .5, 18, DUST, { v: 2.6, size: .45, a: .25 }); puff(T.door.x1, 2.4, .5, 8, DUST, { v: .8, up: -.5, size: .3, g: 2 }); break;
      case 'tip': puff(82.4, .9, .5, 8, DUST, { v: 1.2, size: .3 }); break;
      case 'mercy': sparks(82.2, 1.55, 8, 2.5, [2.2, 1.7, .8]); break;
      case 'latch': sparks(e.x - .4, .3, 16, 4, [2.4, 1.7, .6]); jolt = Math.max(jolt, .08); break;
      case 'free': puff((T.door.x0 + T.door.x1) / 2, 2.3, .5, 10, DUST, { v: .9, up: -.6, size: .3, g: 2 }); if (!e.self && has(G, 'tenant')) visit = 0; break;
      case 'gutter': puff(131.1, 1.55, -.2, e.n > 1 ? 14 : 7, WATER, { v: 1.6, up: .6, size: .07, g: 9, a: .8 }); if (e.n > 1) jolt = Math.max(jolt, .04); break;
      case 'board': puff(e.x - .5, e.y - .2, .5, 14, DUST, { v: 1.4, size: .35 }); jolt = Math.max(jolt, .1); break;
      case 'niche': sparks(e.x, e.y + 1, 18, 3, [1.6, 1.9, 2.4]); break;
    }
    return jolt;
  }

  function draw(G, c) {
    gift.draw(G, c); if (!G.L.DEEP) return;
    roof(c, c.near(80.5, 2) && fade > .5);
    if (c.near(80.5, 2)) tomb(G, c);
    if (c.near(129.5, .5) || c.near(134.5, .5)) water(G, c);
    if (c.near(G.L.DEEP.niche.x, G.L.DEEP.niche.y + 1)) niche(G, c);
  }

  // Small makers, each for one list.
  const boxed = sink => (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .03, q = ID, em = 0) => sink(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...q, x1 - x0, y1 - y0, z1 - z0, bev, ...c, em]);
  const put = (sink, mesh, p, s, c, mat, q = ID, bev = 0, em = 0) => sink(mesh, [...p, mat, ...q, ...s, bev, ...c, em]);
  const rod = (sink, a, b, w, c, mat = 4, em = 0) => { const d = V.sub(b, a), l = V.len(d) || .01; sink(CYL, [...V.mul(V.add(a, b), .5), mat, ...Q.fromY(V.mul(d, 1 / l)), w, l, w, 1, ...c, em]); };
  const star = (sink, p, s, k, tone = [1, .86, .52]) => { for (const [turn, len] of [[0, 1], [PI / 2, .7]]) put(sink, BOX, p, [s * len * k, .018 * k, .018 * k], tone, 5, ROLL(.25 + k * .5 + turn), .006 * k, 4 * k); };

  // ---- the big tomb
  // What stands still in and around the room goes to the walls: drawn in the depth pass, the scenery behind costs nothing.
  // Without it (a test's trial picture) into the late list.
  const wallOf = c => c.wall || c.late;
  function front(c) { // the masonry world.js cut out: whole while he is out, open with its front fading while he is in
    const H = c.hollow; if (!H) return;
    const show = list => { for (const p of list) wallOf(c)(p.m, p.d); };
    if (fade <= 0) return show(H.whole);
    show(H.open);
    if (fade >= 1) return;
    for (const p of H.front) { const d = p.d.slice(); if (d[3] === 5) d[15] *= 1 - fade; else d[15] = -5 - fade; if (d[3] !== 5 || fade < .5) c.late(p.m, d); }
  }

  function doorway(G, c) { // in the left wall: a dark opening, a lintel, a worn step, and the slab that falls
    const { x0, x1, y1 } = G.L.DEEP.tomb.door, box = boxed(c.late);
    box(x0 + .02, x1, 0, y1, -.95, -.86, [.008, .007, .008], 0, .01);
    box(x0 - .14, x1 + .16, y1, y1 + .3, -.5, 1.16, PALE, 1, .06); box(x0 + .02, x1 + .04, y1 - .08, y1, -.5, 1.02, STONE);
    box(x0 - .58, x1, -.04, .09, .1, 1.02, [.36, .34, .3], 1, .05); box(x0 - .34, x0 + .14, .075, .1, .5, 1.04, [.2, .19, .17], 1, .01); // the step, and where it is trodden
    for (const y of [.55, 1.75]) box(x1 - .03, x1 + .07, y, y + .14, .9, 1.04, IRON, 4, .02); // the hinges that are left
    if (door <= 0) return;
    const k = isShut(G) ? door * door : ease(door), y = mix(y1, 0, k), h = y1 - y;
    for (let i = 0; i < 3; i++) box(x0 + .03 + i * .185, x0 + .205 + i * .185, y, y1, .55, .92 + (i % 2) * .02, V.mul(WOOD, 1.5 - (i % 2) * .2), 6, .02);
    box(x0 + .04, x1 - .02, y, y1, -.85, .56, V.mul(WOOD, .9), 6, .02);
    for (const at of [.3, 1.5]) if (at + .12 < h) box(x0 + .01, x1 + .02, y + at, y + at + .12, .9, .98, IRON, 4, .02);
  }

  function interior(G, c, k) { // k: how much of the inside can be seen; its lights grow with it
    const { room } = G.L.DEEP.tomb, box = boxed(wallOf(c)), x0 = room.x0, x1 = room.x1;
    box(x0, x1, 0, room.y1, -1.92, -1.86, [.03, .022, .02], 0, .01); // mortar
    for (let row = 0; row < 15; row++) for (let x = x0 - (row % 2) * .27, i = 0; x < x1 - .02; x += .54, i++) {
      const a = Math.max(x0, x) + .012, b = Math.min(x1, x + .54) - .012, t = .75 + .5 * hash(row * 31 + i);
      if (b - a > .08) box(a, b, row * .24 + .012, row * .24 + .228, -1.9, -1.8 + .03 * hash(i * 7 + row), [.165 * t, .09 * t, .066 * t], 1, .03);
    }
    box(x0, x1, room.y1 - .1, room.y1 + .03, -1.86, .7, V.mul(STONE, .7), 1, .04); // the beam the front is cut at
    box(x0 - .02, x0 + .09, 0, room.y1, .62, .76, V.mul(PALE, .9), 1, .02); box(x1 - .09, x1 + .02, 0, room.y1, .62, .76, V.mul(PALE, .9), 1, .02); // the cut edges, pale
    box(x0, x1, room.y1 - .02, room.y1 + .06, .6, .77, V.mul(PALE, .9), 1, .02);
    // A dark arched recess behind the coffin's place.
    box(81.15, 83.1, .02, 2.75, -1.82, -1.76, [.014, .012, .016], 0, .01);
    for (let i = 0; i <= 8; i++) { const a = PI * i / 8, p = [82.125 - Math.cos(a) * 1.04, 2.68 + Math.sin(a) * .44, -1.72]; put(wallOf(c), BOX, p, [.3, .2, .14], V.mul(PALE, .85), 1, ROLL(PI / 2 - a), .04); }
    for (const x of [81.1, 83.15]) box(x - .1, x + .1, .02, 2.7, -1.82, -1.7, V.mul(PALE, .75), 1, .04);
    // The cobweb in the upper left corner.
    const corner = [x0 + .03, room.y1 - .12, -1.6], web = [.34, .35, .37], at = (a, r) => [corner[0] + Math.cos(a) * r, corner[1] - Math.sin(a) * r, corner[2]];
    for (let i = 0; i < 6; i++) rod(c.late, corner, at(i * PI / 10, 1.05 + .15 * hash(i)), .012, web, 0, .1);
    for (const r of [.32, .6, .9]) for (let i = 0; i < 5; i++) rod(c.late, at(i * PI / 10, r * (1 + .08 * hash(i + r))), at((i + 1) * PI / 10, r * (1 + .08 * hash(i + 1 + r))), .008, web, 0, .1);
    // The shelf with its urns.
    box(78.15, 80.05, 2.12, 2.22, -1.82, -1.38, V.mul(WOOD, 1.4), 6, .02); for (const x of [78.35, 79.85]) box(x - .06, x + .06, 1.86, 2.12, -1.82, -1.55, V.mul(WOOD, 1.1), 6, .02);
    for (const [x, s, tone] of [[78.48, 1, [.27, .13, .07]], [79.12, .78, [.2, .22, .2]], [79.66, .92, [.3, .24, .15]]]) {
      put(c.late, SPH, [x, 2.22 + .2 * s, -1.58], [.38 * s, .42 * s, .36 * s], tone, 8); put(c.late, CYL, [x, 2.22 + .44 * s, -1.58], [.18 * s, .14 * s, .18 * s], tone, 8, ID, 1.15); put(c.late, SPH, [x, 2.22 + .54 * s, -1.58], [.22 * s, .09 * s, .22 * s], V.mul(tone, 1.3), 8); put(c.late, TOR, [x, 2.22 + .26 * s, -1.58], [.4 * s, .3, .4 * s], V.mul(tone, 1.6), 4, ID, .05);
    }
    // One candle on a tall iron stand.
    const cx = 80.55; box(cx - .2, cx + .2, 0, .06, -1.3, -.9, IRON, 4, .02); box(cx - .025, cx + .025, .05, 1.2, -1.13, -1.07, IRON, 4, .01); box(cx - .16, cx + .16, 1.18, 1.23, -1.25, -.95, IRON, 4, .02);
    put(c.late, CYL, [cx, 1.39, -1.1], [.13, .32, .13], [.75, .68, .5], 15, ID, .92, k); c.flame(cx, 1.55, -1.1, .2, k);
    c.lights.push({ x: cx - .1, y: 2.1, z: -.1, r: 5, c: V.mul([1.85, .98, .42], k), keep: true }); // one light for the whole room: each costs every pixel
    // The brass lever on its plate, at the far end of the gap below the coffin.
    const pulled = has(G, 'tenant'), pivot = [83.0, .13, .24], tip = V.add(pivot, pulled ? [-.52, .02, 0] : [-.14, .46, 0]);
    box(82.6, 83.34, 0, .09, -.08, .5, V.mul(BRASS, .55), 4, .02); for (const x of [82.7, 83.24]) put(c.late, SPH, [x, .1, .44], [.07, .05, .07], BRASS, 4, ID, 0, .2);
    put(c.late, CYL, pivot, [.18, .2, .18], V.mul(BRASS, .8), 4, PITCH(PI / 2), 1, .12); rod(c.late, pivot, tip, .075, BRASS, 4, level > .5 && !pulled ? .8 : .3); put(c.late, SPH, tip, [.17, .17, .17], [1, .7, .25], 4, ID, 0, level > .5 && !pulled ? 1.1 : .45); // glows of itself in the gap
    if (!pulled && level > .5) {
      const g = Math.pow(Math.max(0, Math.sin(time * 2.6)), 10); if (g > .03) star(c.late, [tip[0], tip[1] + .03, tip[2] + .14], .55, g * k);
      c.P.push(tip[0], tip[1], tip[2] + .12, .34, .09 * k, .055 * k, .015 * k, 0);
    }
  }

  // The coffin: centre, how it leans (PI/2 on end), how far the lid stands open (0..1, hinged at its right or upper end).
  function coffin(c, at, roll, open, shade = 1, thrown = false, face = 0) { // thrown: the lid goes over backwards, out of the way of him who sits up; face: PI/2 turns the lid to the front
    const q = Q.mul(ROLL(roll), PITCH(face)), P = (x, y, z) => V.add(at, Q.rot(q, [x, y, z])), part = (p, s, tone, mat = 6, turn = q, bev = .03, em = 0) => put(c.late, BOX, p, s, V.mul(tone, shade), mat, turn, bev, em);
    const wood = [.27, .17, .11], dark = [.19, .115, .075], nail = [.4, .42, .48];
    part(P(0, -.09, 0), [2.14, .5, .84], wood, 6, q, .07);
    for (const s of [-1, 1]) part(P(s * 1.05, -.11, 0), [.12, .42, .7], dark, 6, q, .05);
    part(P(0, -.32, .01), [2.2, .08, .88], dark);
    part(P(.5, -.09, 0), [.62, .5, 1.02], wood, 6, q, .12); // the shoulders, wider
    for (const x of [-.66, .66]) { part(P(x, -.09, 0), [.09, .54, .88], IRON, 4, q, .01); for (const y of [.08, -.24]) put(c.late, SPH, P(x, y, .45), [.06, .06, .04], nail, 4); }
    part(P(0, -.06, .435), [.07, .3, .02], nail, 4, q, .005); part(P(0, -.02, .436), [.22, .07, .02], nail, 4, q, .005);
    for (const x of [-.34, .34]) put(c.late, TOR, P(x, -.14, .46), [.18, .5, .18], nail, 4, Q.mul(q, PITCH(PI / 2)), .16);
    const lq = Q.mul(q, thrown ? PITCH(-open * 2.9) : ROLL(-open * .2)), hinge = thrown ? P(1.1, .16, -.46) : P(1.1, .16, 0), L = (x, y, z) => V.add(hinge, Q.rot(lq, [x, y, thrown ? z + .46 : z]));
    part(L(-1.1, .07, 0), [2.24, .13, .92], dark, 6, lq, .05); part(L(-1.1, .17, 0), [1.86, .1, .56], wood, 6, lq, .05);
    for (const x of [-1.76, -.44]) part(L(x, .08, 0), [.09, .15, .94], IRON, 4, lq, .01);
    part(L(-.6, .07, 0), [.66, .12, 1.08], dark, 6, lq, .1); part(L(-.9, .23, 0), [.9, .03, .1], nail, 4, lq, .008); part(L(-.66, .232, 0), [.1, .03, .4], nail, 4, lq, .008); // and the cross on the lid
  }

  function lodger(c, x, y, k, yaw) { // k: how far he has sat up
    const h = 1.8 * (.3 + .7 * k), sink = c.late, q = YAW(yaw), at = [x, y, -.78, 10, ...q, 1.8, h, 1.8, 0];
    if (A.ids['tenant-cap'] !== undefined) { sink(A.ids['tenant-body'], [...at, .8, 1.5, 2.6, .22]); sink(A.ids['tenant-cap'], [...at, .3, .6, 3.0, .34]); if (A.ids['tenant-trim'] !== undefined) sink(A.ids['tenant-trim'], [...at, 2.1, 2.6, 3.4, .5]); } /* a cold, pale man in warm stone */
    else if (A.has('tenant')) sink(A.ids.tenant, [...at, .8, 1.5, 2.6, .22]);
    else { // the stand-in: a skeleton in a nightcap
      if (A.has('coffeeskeleton')) sink(A.ids.coffeeskeleton, [x, y - .5 * k, -.78, 10, ...q, h, h, h, 0, 1.4, 1.35, 1.25, .1]); else put(sink, SPH, [x, y + h * .4, -.78], [.6, h * .7, .4], [.6, .57, .5], 3);
      D.nightcap(new D.Rig(sink, [x, y + h * .62 - .5 * k, -.6], q, 1.15, .2), time);
    }
  }

  function tomb(G, c) {
    const found = has(G, 'tenant'), k = ease(clamp(fade ?? 0, 0, 1));
    front(c); doorway(G, c);
    if (k <= 0) return;
    interior(G, c, k);
    const stowed = [82.95, 1.11, -.42], flat = [82.3, 1.18, 0], parked = [82.75, 1.12, -1.15], back = [82.2, 1.02, -.95];
    let at, roll, open = 0;
    if (visit !== null) {
      const v = visit, to = ease(clamp(v / VISIT.back, 0, 1)), up = ease(clamp((v - VISIT.back) / (VISIT.up - VISIT.back), 0, 1)), down = ease(clamp((v - VISIT.down) / (VISIT.gone - VISIT.down), 0, 1)), stand = ease(clamp((v - VISIT.gone) / (VISIT.end - VISIT.gone), 0, 1));
      at = V.mix(V.mix(flat, back, to), parked, stand); roll = stand * PI / 2; open = to * (1 - stand);
      const out = up * (1 - down);
      if (out > 0) {
        const hop = Math.sin(clamp((v - VISIT.back) / .8, 0, 1) * PI) * .12;
        lodger(c, 82.15, 1.2 + hop + Math.sin(time * 1.7) * .012, out, G.p.x < 82.15 ? -.85 : .25);
                c.P.push(82.15, 1.05, -.45, 1.4, .02 * out * k, .06 * out * k, .15 * out * k, 0); // cold, from below; a glow, not a light: each light costs every pixel
      }
    } else if (found) { at = parked; roll = PI / 2; }
    else {
      const e = isLevel(G) ? level * level + Math.sin(clamp((level - .7) / .3, 0, 1) * PI) * .05 : ease(level); // falls, and bounces once
      at = V.mix(stowed, flat, e); at[1] += Math.sin(clamp(e, 0, 1) * PI) * .4; roll = (1 - e) * PI / 2; open = ease(lift);
      if (level > .5) { // what holds it at the far end, so that the gap under the rest stays open
        const box = boxed(c.late); box(83.1, 83.4, 0, .74, -.45, .45, V.mul(PALE, .8), 1, .04); box(83.04, 83.44, .73, .84, -.5, .5, PALE, 1, .03);
        box(81.3, 81.4, 0, .84, -.5, -.4, IRON, 4, .02); box(81.22, 81.48, 0, .05, -.55, -.35, IRON, 4, .02); // a thin leg at the back: the gap stays open
      }
    }
    coffin(c, at, roll, open, found && visit === null ? .8 : 1, visit !== null, visit === null ? found ? PI / 2 : 0 : ease(clamp((visit - VISIT.gone) / (VISIT.end - VISIT.gone), 0, 1)) * PI / 2);
    if (open > 0 && visit === null) { // the lid has lifted: light falls out
      const glow = ease(lift), box = boxed(c.late);
      box(81.35, 82.9, 1.36, 1.39 + .07 * glow, -.3, .43, [1, .56, .16], 5, .01, ID, 1.25 * glow * k);
      c.P.push(82.1, 1.6, .5, 1.1, .11 * glow * k, .07 * glow * k, .025 * glow * k, 0); // a glow, not a light
      for (let i = 0; i < 9; i++) { const u = (time * .35 + hash(i)) % 1; c.P.push(81.35 + 1.3 * hash(i + 3) - u * .25, 1.45 + u * .9, .5, .05, .7 * (1 - u) * glow, .5 * (1 - u) * glow, .18 * (1 - u) * glow, 0); }
    }
  }

  // ---- the water
  function water(G, c) {
    const done = has(G, 'board'), tide = G.half?.tide, k = done ? 1 : tide?.k ?? 0, box = boxed(c.late), add = boxed(c.add);
    const rock = !done && !tide && G.half?.rock, age = rock ? Math.max(0, G.t - rock.at) : 0;
    const a = done ? TURNED : tide ? mix(.04, TURNED, ease(clamp(tide.t / .45, 0, 1))) : .04 - (rock ? .42 * Math.sin(age * 8.5) * Math.exp(-age / 1.5) : 0);
    const axle = [GUTTER[0], GUTTER[1], -.35], turned = (x, y) => [axle[0] + x * Math.cos(a) - y * Math.sin(a), axle[1] + x * Math.sin(a) + y * Math.cos(a)];
    // The post that carries the axle and the rain pipe.
    rod(c.add, [GUTTER[0], -1.5, -.85], [GUTTER[0], 1.3, -.85], .16, IRON); rod(c.add, [GUTTER[0], 1.3, -.95], [GUTTER[0], 1.3, -.2], .12, IRON);
    add(GUTTER[0] - .3, GUTTER[0] + .3, -1.5, -1.38, -1.1, -.55, STONE, 1, .04);
    rod(c.add, [128.72, -1.5, -.75], [128.72, 2.55, -.75], .17, [.16, .2, .2]); for (const y of [-.4, 1.0, 2.2]) put(c.add, TOR, [128.72, y, -.75], [.24, .6, .24], IRON, 4, ID, .1);
    rod(c.add, [128.72, 2.55, -.75], [129.3, 2.36, -.4], .15, [.16, .2, .2]); put(c.add, CYL, [129.34, 2.3, -.37], [.2, .12, .2], IRON, 4, ROLL(.5), 1.2);
    // The gutter, turning on its axle: the beast's mouth at the far end.
    const q = ROLL(a);
    if (A.has('gutter')) { const h = .8, o = turned(.144, -.08); c.add(A.ids.gutter, [o[0], o[1], axle[2], 10, ...q, h, h, h, 0, 1.45, 1.4, 1.3, .06]); }
    else {
      for (const [y, z, sy, sz] of [[-.02, 0, .08, .42], [.11, .2, .24, .07], [.11, -.2, .24, .07]]) { const o = turned(.1, y); put(c.add, BOX, [o[0], o[1], axle[2] + z], [2.4, sy, sz], IRON, 4, q, .02); }
      const o = turned(1.35, .08); if (A.has('gargoyle')) c.add(A.ids.gargoyle, [o[0], o[1] - .25, axle[2], 10, ...Q.mul(q, YAW(PI / 2)), .6, .6, .6, 0, 1.1, 1.1, 1.15, .05]); else put(c.add, SPH, [o[0], o[1], axle[2]], [.45, .4, .4], STONE, 1);
    }
    put(c.add, SPH, [axle[0], axle[1], -.05], [.2, .2, .14], BRASS, 4, ID, 0, .2);
    // The bucket on its chain: it sinks as it fills.
    const lug = LUG - SINK * k, bz = -.45, foot = lug - .855;
    if (A.has('bucket')) c.add(A.ids.bucket, [BUCKET, foot, bz, 10, ...ID, .9, .9, .9, 0, 1.6, 1.52, 1.4, .08]);
    else { put(c.add, CYL, [BUCKET, foot + .34, bz], [.56, .68, .56], STONE, 1, ID, 1.2); put(c.add, TOR, [BUCKET, foot + .62, bz], [.66, .7, .66], IRON, 4, ID, .08); put(c.add, TOR, [BUCKET, foot + .82, bz], [.3, .5, .3], IRON, 4, PITCH(PI / 2), .12); }
    // The frame: a post behind the bucket with an arm to the first wheel, the second on the edge of the wall.
    rod(c.add, [WHEEL[0], -3, -1.35], [WHEEL[0], WHEEL[1] + .25, -1.35], .2, V.mul(WOOD, 1.3), 6); add(WHEEL[0] - .09, WHEEL[0] + .09, WHEEL[1] + .08, WHEEL[1] + .26, -1.4, -.3, V.mul(WOOD, 1.3), 6);
    rod(c.add, [WHEEL[0], 2.2, -1.3], [WHEEL[0], WHEEL[1] + .1, -.7], .09, IRON); rod(c.add, [136.12, 1.2, -.6], [WHEEL2[0] + .1, WHEEL2[1], -.6], .11, IRON);
    const turn = SINK * k / .2;
    for (const [x, y] of [WHEEL, WHEEL2]) { put(c.add, TOR, [x - .001, y - .2, bz - .08], [.46, .6, .46], [.3, .3, .34], 4, PITCH(PI / 2), .12); for (const s of [0, PI / 2]) put(c.add, BOX, [x, y - .2, bz - .08], [.36, .045, .05], IRON, 4, ROLL(turn + s), .01); }
    const path = [[BUCKET, lug, bz], [BUCKET, WHEEL[1] - .2, bz], [WHEEL[0] + .02, WHEEL[1], bz], [WHEEL2[0], WHEEL2[1], bz], [WHEEL2[0] + .2, WHEEL2[1] - .22, bz], [135.92, -.9, bz]];
    let left = 0, i = 0;
    for (let s = 1; s < path.length; s++) {
      const d = V.sub(path[s], path[s - 1]), l = V.len(d), u = V.mul(d, 1 / l);
      for (; left < l; left += PITCHED) drawLink(c.add, A, V.add(path[s - 1], V.mul(u, left)), u, i++);
      left -= l;
    }
    // Water: a drip from the pipe all along, a stream from the mouth while the bucket fills, a drip from the mouth after.
    const mouth = turned(1.32, .28), drop = (x, y0, y1, z, period, phase) => { const u = ((time + phase) % period) / period; if (u < .55) { const f = u / .55; put(c.late, SPH, [x, y0 - (y0 - y1) * f * f, z], [.055, .11, .055], [.45, .65, .85], 0, ID, 0, .7); } };
    drop(129.38, 2.2, turned(-.5, .05)[1], -.37, 1.1, 0);
    if (tide && k < 1 && tide.t > .2) {
      const end = [BUCKET - .08, foot + .72, bz], n = 9; let prev = [mouth[0], mouth[1], axle[2]];
      for (let j = 1; j <= n; j++) {
        const u = j / n, p = [mix(mouth[0], end[0], u) + Math.sin(time * 23 - j * 1.6) * .018 * u, mouth[1] + (end[1] - mouth[1]) * u * u, mix(axle[2], end[2], u)];
        rod(c.late, prev, p, .085 + .025 * Math.sin(time * 31 - j * 2.1), [.34, .55, .75], 0, .55); prev = p;
      }
      for (let j = 0; j < 7; j++) { const u = (time * 2.4 + hash(j)) % 1; c.P.push(end[0] + (hash(j + 9) - .5) * .7 * u, end[1] + Math.sin(u * PI) * .3, end[2] + .3, .07, .16 * (1 - u), .24 * (1 - u), .34 * (1 - u), 0); }
    } else if (done) drop(mouth[0] + .02, mouth[1] - .05, foot + .75, -.4, 1.7, .6);
    if (rock && age < 1.2) for (let j = 0; j < 4; j++) { const u = age * 1.4 - j * .12; if (u > 0 && u < 1) put(c.late, SPH, [mouth[0] + .1 * j + u * .3, mouth[1] - u * u * 2.4, axle[2]], [.06, .09, .06], [.4, .6, .8], 0, ID, 0, .6); }
    if (k > .05) put(c.late, CYL, [BUCKET, foot + .2 + .46 * Math.min(1, k * 1.2), bz], [.56, .03, .56], [.24, .42, .58], 0, ID, 1, .5);
    // The board: a real plank with an iron edge, exactly where the solid is. A shut mouth in the wall holds it.
    const B = G.L.DEEP.board, x1 = B.x + .7, x0 = x1 - (k ? B.out * k : .07);
    for (const [y0, y1] of [[B.y - .33, B.y - .3], [B.y, B.y + .07]]) box(x1 - .13, x1 + .02, y0 - .05, y1 + .02, -.8, .86, V.mul(PALE, .9), 1, .03);
    for (let j = 0; j < 3; j++) add(x0 + .07, x1, B.y - .27, B.y - .01, -.72 + j * .49, -.25 + j * .49, V.mul(WOOD, 1.9 - (j % 2) * .25), 6, .02);
    add(x0, x0 + .09, B.y - .32, B.y + .005, -.76, .8, [.3, .31, .36], 4, .02); add(x0, x1, B.y - .03, B.y, .74, .8, [.3, .31, .36], 4, .008);
    if (k) for (let x = x0 + .25; x < x1 - .1; x += .34) put(c.add, SPH, [x, B.y - .14, .76], [.07, .07, .05], [.4, .42, .48], 4);
    c.lights.push({ x: 130.6, y: 2.2, z: 1.3, r: tide ? 6 : 4.2, c: V.mul([.34, .46, .62], tide ? 3.4 : 1), keep: !!tide }); // his lamp is away while it runs
    if (tide) c.lights.push({ x: 134, y: .9, z: 1.6, r: 4.6, c: [1.1, 1.15, 1.2], keep: true }); // and the board has to be seen coming
  }

  // ---- the niche on the roof
  function niche(G, c) {
    const n = G.L.DEEP.niche, x = n.x, y = n.y, box = boxed(c.add), worn = !G.half?.niche;
    box(x - .62, x + .62, y, y + 2.15, -1.62, -1.45, [.03, .032, .04], 1, .03);
    for (const s of [-1, 1]) { box(x + s * .72 - .13, x + s * .72 + .13, y, y + 1.9, -1.6, -.75, STONE, 12, .05); box(x + s * .72 - .18, x + s * .72 + .18, y, y + .2, -1.65, -.68, PALE, 1, .04); box(x + s * .72 - .18, x + s * .72 + .18, y + 1.86, y + 2.02, -1.65, -.68, PALE, 1, .04); }
    for (const s of [-1, 1]) put(c.add, BOX, [x + s * .43, y + 2.25, -1.15], [1.02, .2, .98], PALE, 1, ROLL(-s * .5), .05);
    box(x - .12, x + .12, y + 2.38, y + 2.68, -1.3, -1.0, PALE, 1, .06);
    // The stand: a pole, two sloping shoulders and a knob (a plain crossbar would read as a grave).
    box(x - .04, x + .04, y, y + 1.56, -1.3, -1.22, WOOD, 6, .01); box(x - .3, x + .3, y, y + .08, -1.4, -.9, WOOD, 6, .02); put(c.add, SPH, [x, y + 1.62, -1.26], [.17, .19, .17], V.mul(WOOD, 1.5), 6);
    for (const s of [-1, 1]) rod(c.add, [x, y + 1.38, -1.26], [x + s * .32, y + 1.22, -1.24], .08, WOOD, 6);
    if (!worn) { put(c.add, SPH, [x, y + 1.14, -1.24], [.5, .62, .3], V.mul(WOOD, 1.25), 6); put(c.add, TOR, [x, y + .9, -1.24], [.44, .5, .28], IRON, 4, ID, .06); } // the wooden chest the plate sat on
    if (worn) {
      const steel = [.46, .5, .6], bright = [.6, .65, .76], z = -1.02;
      for (const s of [-1, 1]) {
        rod(c.add, [x + s * .15, y + .1, z], [x + s * .14, y + .74, z], .2, steel); box(x + s * .16 - .13, x + s * .16 + .13, y + .08, y + .22, z - .12, z + .26, steel, 4, .05); put(c.add, SPH, [x + s * .145, y + .46, z + .09], [.2, .18, .14], bright, 4);
        rod(c.add, [x + s * .4, y + 1.3, z], [x + s * .47, y + .84, z + .06], .15, steel); put(c.add, SPH, [x + s * .38, y + 1.36, z], [.36, .28, .32], bright, 4); put(c.add, SPH, [x + s * .48, y + .76, z + .08], [.18, .2, .18], bright, 4);
      }
      put(c.add, CYL, [x, y + .77, z], [.54, .24, .36], steel, 4, ID, .8); // the skirt
      if (A.has('breastplate')) c.add(A.ids.breastplate, [x, y + .8, z + .02, 10, ...ID, .8, .72, .8, 0, 1.3, 1.4, 1.65, .14]); else put(c.add, CYL, [x, y + 1.14, z], [.56, .56, .42], steel, 4, ID, 1.3);
      put(c.add, SPH, [x, y + 1.68, z], [.42, .44, .4], bright, 4); put(c.add, CYL, [x, y + 1.55, z], [.36, .16, .36], steel, 4, ID, .8);
      box(x - .16, x + .16, y + 1.66, y + 1.71, z + .15, z + .23, [.004, .004, .006], 0, .004); box(x - .018, x + .018, y + 1.52, y + 1.66, z + .17, z + .22, [.004, .004, .006], 0, .004); // the slit
      put(c.add, BOX, [x - .05, y + 1.9, z - .02], [.3, .16, .08], [.55, .08, .06], 8, ROLL(.3), .06, .08); // the plume
      const g = Math.pow(Math.max(0, Math.sin(time * 1.9 + 2)), 30); if (g > .04) star(c.late, [x - .38, y + 1.44, -.66], .34, g, [.75, .85, 1]);
    }
    c.lights.push({ x: x - .2, y: y + 1.9, z: .4, r: 3, c: [.42, .5, .68] });
  }

  return { reset, update, events, draw, indoors: () => clamp(fade ?? 0, 0, 1), hush: gift.hush };
}
