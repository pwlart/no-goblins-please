// The hearse that does not stop (sim/hearse.js) and Madame Splint (sim/splint.js): what one sees of both, what the camera
// has to take in meanwhile, and the two small signs view.js has no place of its own for (a Tacker who aims from outside the
// picture, the pin on the breastplate). Picture only: it reads the rules' state and changes nothing in it.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/meshes.js';
import { SPLINT } from '../sim/splint.js';
import { TACKER } from '../sim/tacker.js';
import { DT } from '../sim/core.js';
import { Rig, TACK_H, TIP } from './actors.js';

const PI = Math.PI, I = [0, 0, 0, 1], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a), UPRIGHT = PITCH(PI / 2); // a ring that faces the camera
const LACQUER = [.030, .022, .030], SILVER = [.62, .64, .72], BRASS = [.90, .62, .16], IRON = [.13, .135, .16], ROPE = [.55, .46, .30], PALE = [.46, .33, .19], DARKWOOD = [.20, .075, .05];
// A coffin reads as one by its outline, so its lid is turned to the camera. FACE: how far.
const FACE = 1.25;
const LAMP = [1, .72, .26], GLOW = [1, .40, .06], DANGER = [1, .16, .04], DUST = [.030, .029, .030];
// The team stands behind the line he walks on, so that he is never hidden by it: the middle of its depth, the horses' height.
const DEEP = -1.5, HORSE = 2.2, LONG = HORSE * .98;
// The painted hill road (planes/quarter-hill): where its middle runs, over one repeat, v from the top of the picture.
const ROAD = [.684, .676, .641, .611, .572, .558, .575, .624, .664, .686, .682], HILL = { x: 150, y: -14, z: -45, w: 48, par: .62, vy: .84, rep: 9, ratio: 1153 / 2048 };
// How far into the first street of the funeral the gap is through which the hill shows the tiny hearse.
const GAP = 1.8;
const LAMPS = SPLINT.coach + .02; // how far ahead of her place the coach lamps hang
const BLAST = SPLINT.horn / 2, two = t => t < .45 || t > BLAST && t < BLAST + .45 ? 1 : 0; // the two blasts of the horn, shown as two flashes
// A hearse that crosses: BURST seconds before it hurts it breaks out of the fronts. HEAD_ON: it comes at the lens; SKEW:
// broadside, nose a little to the lens, is how it stands across its stretch. TEAM: height of hearse and horses, and how far
// ahead of the hearse the horses go, so that the two together are as long as the stretch and as high as what hurts.
// The team goes just behind his lane, so it never hides him, and flattened in depth for that.
const BURST = .25, HEAD_ON = -PI / 2, SKEW = -.08, TEAM = { high: 3.45, horse: 2.85, lead: 4.15, flat: .6, z0: -1.45, z1: -1.35 };
// The fight's camera holds one height and draws back once for a charge: rest between them, run while she drives or is about
// to, both as widths of road, so that a narrower picture looks from higher up; least: and never from lower. hold: seconds it
// stays back after a charge; gate: from this far before her gate the picture begins to
// draw back, and from this far it has; over: the same for its way across to the far door. EASE: how hard the height is drawn to what is asked, outwards and back, and the most it changes
// in a second, as a logarithm, outwards and back.
const HIGH = { rest: 27, run: 32, least: 15, hold: 1, gate: [32, 16], over: [20, 6] }, EASE = { out: 3.5, back: 2, most: [.28, .18] };

export function createSplint(A) {
  let t = 0, G0 = null, ang = null, slump = 0, hit = 9, rattle = 9, crossT = 9, crossI = 0, warned = 9, shown = new Set(), shut = [0, 0], pinT = 9, hitAt = null, next = false, last = null, seen = false, since = 9, vz = 0, lastZ = 0;

  function reset(G) { G0 = G; ang = null; slump = 0; hit = rattle = crossT = warned = pinT = 9; shown = new Set(); shut = [0, 0]; next = false; last = null; seen = false; since = 9; }
  // Where the team is, seen along the street: the horses' noses stop at the doors, and at the edge of the grave.
  const nose = (b, m, x = b.x) => b.st === 'done' ? Math.min(x + SPLINT.horses, m.edge) : b.d > 0 ? Math.min(x + SPLINT.horses, Math.max(x + 3, m.x1 - .2)) : Math.max(x - SPLINT.horses, Math.min(x - 3, m.x0 + .2));
  const team = (b, m) => { const n = nose(b, m); return [Math.min(b.x - SPLINT.coach, n), Math.max(b.x + SPLINT.coach, n)]; };

  // ---- once a picture
  function update(G, dt) {
    if (G !== G0) reset(G);
    t += dt; hit += dt; rattle += dt; crossT += dt; pinT += dt;
    warned = G.cross && G.cross.t < G.L.CROSSINGS[G.cross.i].warn ? 0 : warned + dt;
    const b = G.boss, m = G.L.MARKS.splint; if (!b) return;
    const goal = (b.act === 'swing' ? -b.d : b.d) > 0 ? 0 : PI;
    ang = ang === null || b.st === 'done' ? goal : ang + clamp(goal - ang, -dt * PI / .6, dt * PI / .6);
    // She lies there for as long as her head can be hit there: down at once, and up as fast.
    slump = clamp(slump + (b.act === 'slump' ? dt / .08 : -dt / .15), 0, 1);
    // The fall into the grave is looked at by whoever saw the fight; a new life finds her lying there.
    if (b.st === 'fight') seen = true; if (G.p.dead) seen = false;
    // The turn between two phases is held as it is.
    since = G.p.dead ? 9 : b.st === 'fight' && (b.act === 'horn' || b.act === 'charge' || b.act === 'swing') ? 0 : b.act === 'turn' ? since : since + dt;
    const [l, r] = team(b, m);
    for (const [i, d] of (G.L.DOORS.splint || []).entries()) { const c = G.solids.find(s => s.lock && s.x0 === d.x0), down = !!c && !c.off; shut[i] = clamp(shut[i] + (down ? dt * 3 : -dt * 1.8), 0, 1); }
  }

  // ---- what the rules report; returns how hard the picture shakes
  function event(G, e, fx) {
    if (G !== G0) reset(G);
    const { x, y } = e;
    switch (e.type) {
      case 'hooves': crossI = e.i; return .05;
      case 'cross': crossT = 0; crossI = e.i; fx.puff(x, y + 1.2, -6, 26, DUST, { v: 6, size: 1.0, life: 1.1 }); for (let i = 0; i < 4; i++) fx.puff(x - 3 + i * 2, y + .4, .2, 7, DUST, { v: 3, size: .6 }); fx.toss('stone', x, y + 2, 12); fx.toss('wax', x, y + 1.5, 6);
        if (!shown.has('hearse')) { shown.add('hearse'); fx.say('hearse', 3.6, true); } return .45;
      case 'phase': if (e.n > 1) for (const c of e.cargo || []) { fx.puff(c.x, y + .6, 0, 10, DUST, { v: 2.6, size: .5 }); fx.toss('stone', c.x, y + .7, 5); fx.toss('coffin', c.x, y + .8, 1); } rattle = 0; fx.say('splint' + e.n, 3); return .1;
      case 'charge': return .08;
      case 'brake': fx.puff(x - e.d * 1.6, y + .1, -.4, 10, DUST, { v: 2.4, size: .5 }); fx.sparks(x - e.d * 1.5, y + .15, 8, 3); return .14;
      case 'ready': rattle = 0; next = !!e.raised; return 0;
      case 'cargo': last = !!e.raised; fx.sparks(x + .4, y + (e.raised ? 1.3 : .15), 12, 3.5); fx.puff(x, y + (e.raised ? 1.2 : .2), 0, 6, DUST, { v: 1.4, size: .35 }); return .06;
      case 'slump': fx.sparks(x + .6, y + .4, 26, 6, [2.6, 1.0, .25]); fx.puff(x, y + 1.4, .2, 8, DUST, { v: 1.8, size: .4 }); return .25;
      case 'block': if (e.by === 'hat') fx.sparks(x, y, 20, 6, [1.8, 1.9, 2.2]); return 0;
      case 'bosshit': hit = 0; hitAt = [x, y]; fx.sparks(x, y, 26, 7, [2.6, 1.8, .5]); fx.puff(x, y, .2, 7, DUST, { v: 2, size: .35 }); return .22;
      case 'egg': if (e.id === 'pin') { pinT = 0; hitAt = [x, y]; } return 0;
      case 'buried': fx.puff(x, y + .2, -.2, 34, DUST, { v: 5, size: 1.0, life: 1.4 }); fx.toss('stone', x, y + .5, 10); fx.toss('wax', x, y + .8, 5); return .5;
      default: return 0;
    }
  }

  // ---- the camera: what has to be in the picture, or null. x: its middle; z: its height, at least (never under what the
  // usual view asks for, zoom); y: between which the middle of its height may be, for her fight; must: boxes [x0, x1, y0, y1],
  // the first matters most, which keep() holds in the picture however far the glide of the camera is behind.
  function frame(G, asp, zoom = 0, now = 0) {
    const p = G.p, s = G.s, b = G.boss, m = G.L.MARKS.splint, out = s.st !== 'home';
    let lo = p.x - .9, hi = p.x + .9; const take = (a, c = a) => { lo = Math.min(lo, a); hi = Math.max(hi, c); };
    // Before her first horn of a life she waits behind the far door, and its two flashes of her lamps are the warning: what
    // holds them and his side of that door, its ends and the width of the view.
    const lamp = b && m ? b.x + b.d * LAMPS : 0, door = b && m && (lamp > m.x1 || lamp < m.x0) ? [Math.min(m.x0 - .6, lamp - 1.2), Math.max(m.x1 + .6, lamp + 1.2)] : null;
    const mouth = door ? (door[0] + door[1]) / 2 : 0, broad = door ? (door[1] - door[0] + 1.8) / asp : 0;
    // He comes up to her gate: the picture draws back, and over towards the lamps, before the horn sounds. A life that begins
    // at her gate begins with that view.
    if (door && b.st === 'wait' && !p.dead && p.x > m.x0 - HIGH.gate[0] && p.x < m.x1 && p.y > m.y - 4 && p.y < m.y + 8) {
      const by = ([from, to]) => clamp((p.x - m.x0 + from) / (from - to), 0, 1), full = Math.max(zoom, HIGH.least, broad), half = (now || full) * asp / 2;
      const usual = p.x + p.f * 1.35 + clamp(p.vx, -6.2, 6.2) * .2, over = Math.min(mouth, p.x + half - 2 + p.vx / 4.2); // him still in it; / 4.2: the view's lag behind a runner
      return { x: mix(usual, over, by(HIGH.over)), z: mix(zoom, full, by(HIGH.gate)), glide: true };
    }
    if (b && m && (b.st === 'fight' || seen && b.st === 'done' && b.act === 'fall' && b.t < 2.6 && p.x > m.x0 - 1)) {
      let c = null, l = lo, r = hi;
      if (b.st === 'fight') {
        const seat = clamp(b.x + b.d * SPLINT.seat, m.x0, m.x1 - 1); [l, r] = team(b, m); take(seat - 1, seat + 1); // she waits behind the far door
        c = b.cargo.filter(c => c.x + SPLINT.half > p.x - .5).sort((a, c) => a.x - c.x)[0] || null;
        if (b.phase === 2) take(b.x - SPLINT.tail - .6);
        if (c) take(c.x - SPLINT.half - .4, c.x + SPLINT.half + .4);
      } else take(Math.min(b.x, m.grave) - 2, Math.min(b.x, m.grave) + 2);
      if (out) { const at = clamp(s.x, m.x0 - 1, m.x1 + 1); take(at - .7, at + .7); }
      lo = Math.max(lo, Math.min(p.x - .9, m.x0 - 3)); hi = Math.min(hi, Math.max(p.x + .9, b.st === 'done' ? m.grave + 2.5 : m.x1 + 5.2));
      // Upwards from the road: the driver and her plate, him, and his head wherever it is. The height does not follow the
      // team about: between charges it shows as much of it as fits, for a charge all of the road, standing still.
      const bottom = m.y - .5, top = Math.max(m.y + 4.6, p.y + 2.2, out ? s.y + .7 : -1e9), wide = b.st === 'fight' && since < HIGH.hold;
      const warns = door && b.st === 'fight' && b.act === 'horn';
      const z = Math.max(HIGH.least, zoom, (wide ? HIGH.run : HIGH.rest) / asp, (hi - lo + 1.8) / asp, (top - bottom) / .92, warns ? broad : 0), half = z * asp / 2, a = Math.min(m.x0 - 2.5, lo - .9) + half, e = Math.max(m.x1 + 3, hi + .9) - half;
      const mid = wide ? (m.x0 + m.x1 + .5) / 2 : (Math.min(lo, l) + Math.max(hi, r)) / 2, h = now || z, y = clamp(m.y + h * .33, top - h * .46, bottom + h * .46); // the road stays where it is in the picture
      const must = [[p.x - .45, p.x + .45, p.y, p.y + 1.75]];
      if (out) must.push([s.x - .35, s.x + .35, s.y - .35, s.y + .35]);
      if (b.act === 'charge' && b.st === 'fight') { const n = nose(b, m), back = clamp(b.x - b.d * SPLINT.coach, m.x0 - 2, m.x1 + 2); must.push([Math.min(back, n), Math.max(back, n), m.y, m.y + SPLINT.box[1]]); }
      if (c) { const k = c.raised ? SPLINT.raised : SPLINT.low; must.push([c.x - SPLINT.half, c.x + SPLINT.half, m.y + k.y0, m.y + k.y1]); }
      return { x: clamp(warns ? mouth : a < e ? clamp(mid, a, e) : (a + e) / 2, hi + .5 - half, lo - .5 + half), z, y: [y, y], must, glide: true };
    }
    // The Funeral Detail's yard: him, his head and whoever of the Detail is nearest to him, whole.
    const ar = G.L.id !== 'cemetery' && (G.form.st === 'enter' || G.form.st === 'fight'); if (!ar) return null;
    let foe = null; for (const e of G.en) if (e.form && e.live && (!foe || Math.abs(e.x - p.x) < Math.abs(foe.x - p.x))) foe = e;
    if (!foe) return null;
    const w = foe.k === 'pall' ? 2.1 : .9, L = G.L.MARKS.arena; take(foe.x - w, foe.x + w);
    if (out) { const at = clamp(s.x, L.x0 - 1, L.x1 + 1); take(at - .5, at + .5); }
    const z = Math.max(7.1, zoom, (hi - lo + 2.4) / asp), half = z * asp / 2, a = L.x0 - 1.5 + half, c = L.x1 + 1.5 - half;
    return { x: clamp(a < c ? clamp((lo + hi) / 2, a, c) : (a + c) / 2, hi + .6 - half, lo - .6 + half), z };
  }

  // The height of the fight's picture from z towards `to`: it starts and ends softly and never changes by more than a third
  // in a second. A height set by anyone else, a new life's, is taken as it is, at rest.
  function glide(z, to, dt) {
    if (z !== lastZ) vz = 0;
    const w = to > z ? EASE.out : EASE.back;
    for (let n = Math.ceil(dt * 60) || 1, h = dt / n; n--;) { vz = clamp(vz + (w * w * Math.log(to / z) - 2 * w * vz) * h, -EASE.most[1], EASE.most[0]); z *= Math.exp(vz * h); }
    return lastZ = z;
  }

  // After the glide: what must be seen is pushed into the picture, cam { x, y, z }. Where not all of it fits yet, the box that
  // matters more wins; the glide brings the rest.
  function keep(cam, must, asp) {
    const w = cam.z * asp / 2 - .3, h = cam.z * .47, held = (v, a, b, r) => b - a > 2 * r ? (a + b) / 2 : clamp(v, b - r, a + r);
    for (let i = must.length - 1; i >= 0; i--) { const [x0, x1, y0, y1] = must[i]; cam.x = held(cam.x, x0, x1, w); cam.y = held(cam.y, y0, y1, h); }
  }

  // ---- drawing. o: { add, late, P, lights, t, a: between two steps, cam, asp }
  function draw(G, o) {
    aims(G, o);
    if (G.L.CROSSINGS?.length) crossings(G, o);
    if (G.boss && Math.abs(o.cam.x - G.boss.x) < 60) { doors(G, o); madame(G, o); }
    pinFlight(G, o);
  }
  const tools = o => {
    const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .03, q = I, em = 0) => o.add(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...q, x1 - x0, y1 - y0, z1 - z0, bev, ...c, em]);
    const bar = (u, v, d, c, mat = 4, em = 0) => { const w = V.sub(v, u), l = V.len(w) || .01; o.add(CYL, [...V.mul(V.add(u, v), .5), mat, ...Q.fromY(V.mul(w, 1 / l)), d, l, d, 1, ...c, em]); };
    const ball = (p, d, c, mat = 5, em = 3) => o.late(SPH, [...p, mat, ...I, d, d, d, 0, ...c, em]);
    const glow = (p, s, c, k = 1) => o.P.push(p[0], p[1], p[2], s, c[0] * k, c[1] * k, c[2] * k, 0);
    const ring = (p, d, thick, c, mat = 8, em = 0, q = UPRIGHT) => o.add(TOR, [...p, mat, ...q, d, d * thick, d, thick, ...c, em]);
    const model = (n, p, h, q = I, c = [1, 1, 1], em = 0, sink = o.add) => A.has(n) && (sink(A.ids[n], [...p, 10, ...q, h, h, h, 0, ...c, em]), true);
    // len x wid: the outline one sees, around (x, y); q turns it in the picture; cross: the fittings on the lid
    const coffin = (x, y, z, len, wid, thick, c, em = 0, q = I, cross = null) => {
      const turn = Q.mul(q, PITCH(FACE)), at = (u, v, w) => V.add([x, y, z], Q.rot(q, [u, v, w]));
      if (A.has('coffin')) { const n = A.size.coffin; o.add(A.ids.coffin, [...at(0, -.07 * wid, 0), 10, ...turn, len / n[0], thick, wid / n[2], 0, ...c, em]); }
      else o.add(BOX, [x, y, z, 6, ...q, len, wid, thick, .08, ...PALE, em]);
      if (!cross) return;
      const f = thick * .95 + .03;
      o.add(BOX, [...at(-len * .12, wid * .04, f), 4, ...q, len * .34, wid * .09, .03, .01, ...cross, .22]); o.add(BOX, [...at(-len * .2, wid * .04, f), 4, ...q, wid * .09, wid * .44, .03, .01, ...cross, .22]);
    };
    return { box, bar, ball, glow, ring, model, coffin };
  };

  // A Tacker who winds up outside the picture: the light of his gun burns at that edge, at his height, and grows.
  function aims(G, o) {
    const { glow, ball, bar } = tools(o), { cam, asp } = o, half = cam.z * asp / 2;
    for (const e of G.en) {
      if (e.k !== 'tacker' || !e.live || e.stun > 0 || e.act !== 'wind' || Math.abs(e.x - cam.x) < half - .3) continue;
      const k = clamp(e.at / TACKER.wind, 0, 1), d = e.x > cam.x ? 1 : -1, s = cam.z / 7.1, p = [cam.x + d * (half - .22 * s), clamp(e.y + TIP[1] * TACK_H, cam.y - cam.z * .42, cam.y + cam.z * .42), .3], f = .85 + .15 * Math.sin(t * 40);
      glow(p, (.7 + 1.7 * k) * s * f, GLOW, .35 + .55 * k); glow(p, (.3 + .5 * k) * s, LAMP, .6 + .6 * k); ball(p, (.09 + .15 * k) * s, [1, .75, .3], 5, 6 + 8 * k);
      for (const q of [-1, 0, 1]) bar([p[0] - d * .22 * s, p[1] + q * .14 * s, .3], [p[0] - d * (.55 + .7 * k) * s, p[1] + q * .34 * s, .3], .035 * s, GLOW, 5, 3 * k); // rays pointing back into the street
      o.lights.push({ x: p[0] - d * .5, y: p[1], z: .9, r: 2.5 + 3 * k, c: V.mul(GLOW, 1 + 3 * k), keep: true });
    }
  }

  // ---- the two crossings: the tiny hearse on the hill, the signs, lamps and paving of the stretch, and the burst.
  function crossings(G, o) {
    const { box, bar, ball, glow, ring, model } = tools(o), { cam, asp } = o;
    if (G.L.id !== 'quarter') return;
    const k = G.cross, list = G.L.CROSSINGS;
    // Far off: it comes down the road on the hill, until the warning is out.
    const first = list[0], from = G.L.AREAS[2], on = G.p.x >= from && G.p.x < from + GAP + 22 && (G.crossed[0] < 2 || k?.i === 0 && k.t < .9);
    if (on) onHill(o, from + GAP, k?.i === 0 ? 1 : clamp((G.p.x - from) / (first.x - from), 0, 1) * .8);
    if (k && k.t < list[k.i].warn) atEdge(o, list[k.i], k.t);
    for (const [i, c] of list.entries()) {
      if (c.x1 < cam.x - cam.z * asp * .75 - 3 || c.x0 > cam.x + cam.z * asp * .75 + 3) continue;
      const warn = k?.i === i && k.t < c.warn ? k.t : -1, hot = warn >= 0 || k?.i === i ? 1 : crossI === i ? clamp(1 - warned * 2.5, 0, 1) : 0, u = warn >= 0 ? warn / c.warn : hot, mid = (c.x0 + c.x1) / 2;
      const shake = hot * (.35 + .65 * u), beat = hot * (.5 + .5 * Math.sin(t * 9 + 4 * u * u * c.warn + (k?.i === i ? 8 * Math.max(0, k.t - c.warn) : 0))); // the pace is 9 + 8u
      for (const [j, x] of [[-1, c.x0], [1, c.x1]]) { // at each end a post with an arm over the street, a coffin board and a lamp
        const top = c.y + 3.5, z = -1.35, arm = x - j * 1.25, sway = shake * Math.sin(t * 13 + j * 1.7) * .65, lamp = shake * Math.sin(t * 9.5 + j * 4) * .8;
        bar([x, c.y, z], [x, top + .12, z], .12, IRON); bar([x, top, z], [arm - j * .35, top, z], .07, IRON); bar([x, top - .65, z], [x - j * .6, top - .02, z], .045, IRON);
        const hang = (px, len, a) => [px + Math.sin(a) * len, top - Math.cos(a) * len, z], at = hang(arm, .75, sway), q = ROLL(sway);
        for (const s of [-.3, .3]) bar([arm + s, top, z], [at[0] + s * Math.cos(sway), at[1] + .35 + s * Math.sin(sway), z], .025, SILVER);
        sign(o, at, q, 1, hot, beat);
        const l = hang(x - j * .55, .55, lamp); bar([x - j * .55, top, z], l, .022, IRON); o.add(CYL, [l[0], l[1] - .14, l[2], 4, ...ROLL(lamp), .3, .08, .3, .5, ...IRON, 0]); ball([l[0], l[1] - .3, l[2]], .2, mix3(LAMP, DANGER, hot), 5, 2.5 + 4 * beat);
        glow([l[0], l[1] - .3, l[2] + .15], .55 + .5 * beat, mix3(LAMP, DANGER, hot), .14 + .3 * beat);
      }
      if (!hot) continue;
      // The paving of the stretch lights up, edge to edge, and its grit jumps.
      const lit = .9 + 2.6 * beat, red = [1, .2 + .12 * beat, .03];
      for (const z of [1.12, -1.05]) box(c.x0, c.x1, c.y - .03, c.y + .045, z - .07, z + .07, red, 5, .01, I, lit * hot);
      for (let x = c.x0 + .5; x < c.x1; x += 1) o.add(BOX, [x, c.y + .012, .05, 5, ...YAW(.6), .14, .02, 1.9, .005, ...red, (.5 + 1.6 * beat) * hot]);
      box(c.x0, c.x1, c.y - .55, c.y - .45, 1.22, 1.3, red, 5, .02, I, lit * .8 * hot);
      for (let x = c.x0 + 1; x < c.x1; x += 2) { glow([x, c.y + .15, .5], 1.5, DANGER, (.05 + .08 * beat) * hot); }
      for (let n = 0; n < 40; n++) { const v = (t * (1.3 + n % 5 * .2) + n * .37) % 1; glow([c.x0 + (n * 2.17) % (c.x1 - c.x0), c.y + .05 + Math.sin(v * PI) * (.1 + n % 4 * .1) * u, -.8 + (n % 7) * .3], .06, [.5, .42, .34], hot * .6); }
      o.lights.push({ x: mid - 2, y: c.y + .7, z: .9, r: 4.5, c: V.mul(DANGER, (1.2 + 2 * beat) * hot), keep: true }, { x: mid + 2, y: c.y + .7, z: .9, r: 4.5, c: V.mul(DANGER, (1.2 + 2 * beat) * hot), keep: true });
    }
    hearseAcross(o, k, k ? list[k.i] : list[crossI]);
  }
  // The coffin board of a crossing: silver rim, black board, the outline of a coffin and its cross, lit while the warning runs.
  function sign(o, at, q, size, hot, beat) {
    const { bar } = tools(o);
    o.add(BOX, [...at, 6, ...q, .92 * size, .72 * size, .09, .05, ...LACQUER, 0]); o.add(BOX, [at[0], at[1], at[2] - .012, 4, ...q, size, .8 * size, .05, .04, ...SILVER, hot * beat * 1.2]);
    const paint = mix3([.55, .52, .45], DANGER, hot), pt = (u, v, f = .065) => V.add(at, Q.rot(q, [u * size, v * size, f])), side = [[.10, .30], [.21, .14], [.10, -.30]], lit = .25 + 2.2 * beat;
    for (const m of [-1, 1]) for (let n = 0; n < 2; n++) bar(pt(m * side[n][0], side[n][1]), pt(m * side[n + 1][0], side[n + 1][1]), .045 * size, paint, 5, lit);
    for (const n of [0, 2]) bar(pt(-side[n][0], side[n][1]), pt(side[n][0], side[n][1]), .045 * size, paint, 5, lit);
    bar(pt(0, .16), pt(0, -.14), .035 * size, paint, 5, lit); bar(pt(-.09, .08), pt(.09, .08), .035 * size, paint, 5, lit);
  }
  // While the signs of the stretch are outside the picture, the warning stands at that edge of it, from its first tick on.
  function atEdge(o, c, at) {
    const { bar, ball, glow } = tools(o), { cam, asp } = o, half = cam.z * asp / 2, d = c.x0 + 1.8 > cam.x + half ? 1 : c.x1 - 1.8 < cam.x - half ? -1 : 0;
    if (!d) return;
    const s = cam.z / 7.1, beat = .5 + .5 * Math.sin(t * (9 + 8 * at / c.warn)), p = [cam.x + d * (half - .75 * s), clamp(c.y + 2.3, cam.y - cam.z * .36, cam.y + cam.z * .36), .5];
    sign(o, p, ROLL(Math.sin(t * 13) * .14), 1.05 * s, 1, beat);
    glow([p[0], p[1], p[2] - .2], (1.5 + .5 * beat) * s, DANGER, .22 + .3 * beat);
    const l = [p[0], p[1] - .72 * s, p[2]]; ball(l, .17 * s, DANGER, 5, 3 + 7 * beat); glow([l[0], l[1], l[2] + .2], (.5 + .5 * beat) * s, LAMP, .3 + .4 * beat);
    for (const q of [-1, 0, 1]) bar([p[0] - d * .66 * s, p[1] + q * .24 * s, p[2]], [p[0] - d * (1.0 + .25 * beat) * s, p[1] + q * .46 * s, p[2]], .045 * s, DANGER, 5, 2 + 3 * beat);
    o.lights.push({ x: p[0] - d * s, y: p[1], z: 1.0, r: 3.5, c: V.mul(DANGER, 1.5 + 2 * beat), keep: true });
  }
  // It bears down from behind the shop fronts, growing; a moment before it hurts it bursts through and swings broadside into
  // the street; it crosses for as long as the stretch is deadly, and after that nothing is left of it but dust.
  function hearseAcross(o, k, c) {
    const { box, ball, glow, model } = tools(o), mid = (c.x0 + c.x1) / 2;
    const near = c.warn - BURST, coming = !!k && k.t < near, breaking = !!k && k.t >= near && k.t < c.warn, on = k ? k.t >= c.warn : crossT <= c.live + DT * .5;
    if (!on && !breaking && !coming) { if (crossT < c.live + .45) dust(o, c, crossT / c.live); return; }
    if (coming && k.t < .5) return;
    const u = coming ? clamp((k.t - .5) / (near - .5), 0, 1) : 1, v = breaking ? ease(clamp((k.t - near) / BURST, 0, 1)) : coming ? 0 : 1, w = on ? clamp(crossT / c.live, 0, 1) : 0;
    const home = c.x0 + 2.75; // where the middle of the hearse stands, so that the team behind and ahead of it fills the stretch
    const h = coming ? .7 + 2.4 * u * u : mix(3.1, TEAM.high, v), hh = h * mix(.8, TEAM.horse / TEAM.high, v), a = mix(HEAD_ON, SKEW, v);
    const x = mix(mid, home - .3, v) + .6 * w, z = coming ? -9.1 + 1.6 * u * u : mix(-7.5, TEAM.z0, v) + (TEAM.z1 - TEAM.z0) * w;
    const y = c.y + Math.abs(Math.sin(t * 17)) * .08 + (coming ? (1 - u) * 1.3 : 0), dim = coming ? [.55 + .6 * u, .55 + .6 * u, .7 + .5 * u] : [1.05, 1.02, 1.15];
    // Across the street it is placed and sized from the lens, so that in the picture it fills the very stretch that hurts.
    const dist = o.cam.z / (2 * Math.tan(.28)), eye = [o.cam.x, o.cam.y + .07 * o.cam.z, dist], grow = pz => mix(1, 1 - pz / dist, v);
    const pin = q => { const f = grow(q[2]); return [eye[0] + (q[0] - eye[0]) * f, eye[1] + (q[1] - eye[1]) * f, q[2]]; };
    const yaw = YAW(a), at = (lx, ly, lz) => pin(V.add([x, y, z], Q.rot(yaw, [lx, ly, lz]))), size = grow(z);
    const body = (n, p, sc, q, flat = 1) => A.has(n) && (o.add(A.ids[n], [...p, 10, ...q, sc * flat, sc, sc, 0, ...dim, .03]), true);
    body('hearse', at(0, 0, 0), h * size, Q.mul(yaw, YAW(PI / 2)), mix(1, TEAM.flat, v)) || box(x - h * .75, x + h * .75, y, y + h, z - h * .35, z + h * .35, LACQUER, 6, .1);
    const lead = mix(h * .6, TEAM.lead, v); // head on, the horses are just ahead of it
    for (const q of [-1, 1]) {
      const gait = Math.sin(t * 17 + q * 1.6), side = q * mix(h * .34, .3, v);
      body('horse', at(lead - (q < 0 ? .3 : 0), Math.max(0, gait) * .08 * h, side), hh * size, Q.mul(yaw, Q.mul(YAW(PI / 2), PITCH(-q * gait * .04))));
      const head = at(lead + hh * .42, hh * .78, side + .18); ball(head, hh * .03, DANGER, 5, 7); plume(o, at(lead + hh * .34, hh * .9, side), hh * .2);
      const l = at(h * .72, h * .56, q * h * mix(.34, .2, v)); ball(l, h * .06, LAMP, 5, 5 + 4 * u); glow([l[0], l[1], l[2] + .25], h * (.3 + .2 * u), LAMP, on ? .3 : .35 + .4 * u);
    }
    for (const q of [-.55, 0, .55]) plume(o, at(q * h, h * .93, 0), h * .09 * (q ? 1 : 1.3));
    if (!coming) for (let n = 0; n < 10; n++) { const s = (t * 3 + n / 10) % 1; glow(at(-h * .7 - s * 1.4, .2 + s * .9, (n % 3 - 1) * .5), .5 + s, [.12, .1, .09], (1 - s) * .8); }
    if (breaking) for (let n = 0; n < 16; n++) glow([c.x0 + n * (c.x1 - c.x0) / 15, c.y + .3 + (n * .71) % 2.8, -3.4 + v * (n % 4) * .6], .6 + v, [.13, .11, .095], 1 - v * .5);
    o.lights.push({ x: at(h * .75, 0, 0)[0], y: y + h * .5, z: z + 1.6, r: 3 + h * 1.4, c: V.mul(LAMP, on ? .35 : .5 + 1.2 * u), keep: true });
  }
  // Black funeral plumes, on the roof and the horses' heads.
  function plume(o, at, size) { for (let n = 0; n < 3; n++) o.add(SPH, [at[0] + Math.sin(t * 11 + at[0] * 3) * size * .25 * n, at[1] + size * (.35 + .5 * n), at[2], 8, ...ROLL(Math.sin(t * 9 + n) * .25), size * (.75 - .17 * n), size * .85, size * .5, 0, .012, .008, .016, 0]); }
  function dust(o, c, v) {
    const { glow } = tools(o);
    for (let n = 0; n < 34; n++) { const s = n / 34, px = c.x0 + s * (c.x1 - c.x0), drift = v * (2 + n % 5); glow([px + Math.sin(n * 7) * drift * .3, c.y + .2 + (n * .71) % 2.6, -1.5 + drift * .9], .6 + (n % 3) * .3, [.12, .1, .09], clamp(1.6 - v, 0, 1)); }
  }
  const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  // The hearse far off on the painted road: placed where the gap between the streets shows the hill. u 0..1: how far it got.
  function onHill(o, gap, u) {
    const { ball, glow, model } = tools(o), { cam } = o;
    const eye = [cam.x, cam.y + cam.z * .07], dist = cam.z / (2 * Math.tan(.28)), far = -HILL.z, edge = eye[0] + (gap - eye[0]) * dist / (dist + 9.6), left = cam.x - cam.z * o.asp / 2;
    const X = Math.min(edge - .35, Math.max(left + .9, edge - 1.3 + .8 * u)); if (X < left + .5) return;
    const wx = eye[0] + (X - eye[0]) * (dist + far) / dist, px = HILL.x + HILL.par * eye[0], i = Math.round((wx - px) / HILL.w) + (HILL.rep - 1) / 2, cx = px + (i - (HILL.rep - 1) / 2) * HILL.w;
    let s = clamp((wx - cx) / HILL.w + .5, 0, 1); if (i % 2) s = 1 - s;
    const j = Math.min(9, s * 10 | 0), h = HILL.w * HILL.ratio, v = mix(ROAD[j], ROAD[j + 1], s * 10 - j), y = HILL.y + (eye[1] - 2.2) * HILL.vy + (1 - v) * h + Math.abs(Math.sin(t * 9)) * .08, z = HILL.z + .6;
    model('hearse', [wx, y, z], 2.7, YAW(.12), [1.2, 1.2, 1.5], 0, o.late); for (const q of [1.9, 2.9]) model('horse', [wx + q, y, z + (q > 2 ? .2 : -.3)], 2.2, YAW(0), [1.1, 1.1, 1.4], 0, o.late);
    const f = .75 + .25 * Math.sin(t * 7);
    for (const q of [1.0, -1.7]) { ball([wx + q, y + 2.0, z + .9], .42, LAMP, 5, 9); glow([wx + q, y + 2.0, z + 1.4], 3.0 * f, LAMP, .55); }
    glow([wx, y + 1.4, z + 1.2], 7.5, GLOW, .10);
    for (let n = 1; n < 5; n++) glow([wx - 2 - n * 1.3, y + .4 + n * .12, z], 1.2 + n * .4, [.09, .085, .09], .8 - n * .15); // its dust
  }

  // ---- the two doors of her arena: iron that drops from above, between two stone piers.
  function doors(G, o) {
    const { box, bar } = tools(o);
    for (const [i, d] of (G.L.DOORS.splint || []).entries()) {
      const x = (d.x0 + d.x1) / 2, H = 6.4; box(x - .62, x + .62, d.y0, d.y0 + H + .6, -3.3, -2.55, [.30, .27, .25], 12, .08); box(x - .8, x + .8, d.y0 + H + .5, d.y0 + H + 1.0, -3.4, -2.4, [.34, .32, .30], 1, .08);
      const k = ease(shut[i]), y = d.y0 + (1 - k) * (H + .3), [l, r] = G.boss && G.boss.st !== 'done' ? team(G.boss, G.L.MARKS.splint) : [0, 0], through = r > d.x0 - .1 && l < d.x1 + .1;
      if (k < .01) continue;
      for (let j = through ? 4 : 0; j < 7; j++) for (const q of [-.3, .3]) { const z = -2.3 + j * .52; bar([x + q, y + .25, z], [x + q, y + H, z], .1, [.24, .25, .30]); o.add(CYL, [x + q, y + .14, z, 4, ...PITCH(PI), .2, .3, .2, 0, .52, .50, .50, 0]); }
      for (let h = .7; h < H; h += 1.15) for (const z of through ? [.84] : [-2.3, .84]) box(x - .42, x + .42, y + h, y + h + .13, z - .06, z + .06, [.34, .33, .36], 4, .02);
      for (let h = .7; h < H; h += 2.3) for (const q of [-.3, .3]) box(x + q - .06, x + q + .06, y + h, y + h + .1, through ? -.3 : -2.3, .84, [.28, .28, .33], 4, .02);
    }
  }

  // ---- Madame Splint: the coach, its two horses, she on the box, and whatever of her act shows.
  function madame(G, o) {
    const { box, bar, ball, glow, ring, model } = tools(o), b = G.boss, m = G.L.MARKS.splint, y = m.y, a = o.a, S = SPLINT, p = G.p;
    const fight = b.st === 'fight', done = b.st === 'done', charge = b.act === 'charge' && fight;
    const x = charge ? b.x - b.d * S.speed * DT * (1 - a) : done && b.x < m.grave ? b.x - S.speed * DT * (1 - a) : b.x;
    const sink = done ? clamp((x - (m.edge - 1.2)) / (m.grave - m.edge + 1.2), 0, 1) : 0, rest = done && b.x >= m.grave;
    const th = ang ?? (b.d > 0 ? 0 : PI), turn = YAW(th), jolt = charge ? Math.abs(Math.sin(x * 2.1)) * .09 : b.act === 'turn' && fight ? Math.sin(t * 40) * .03 : 0;
    const shy = fight && (b.act === 'turn' || b.act === 'horn' && b.t < .5) ? Math.sin(clamp(b.t / (b.act === 'turn' ? S.turn : .5), 0, 1) * PI) : 0;
    // Down into the grave: nose first, and it comes to lie with its roof as the step.
    const cz = mix(DEEP, -.1, ease(sink)), cy = y + jolt - 3.0 * sink * sink, tip = -Math.sin(sink * PI) * .28;
    const coach = new Rig(o.add, [x, cy, cz], Q.mul(turn, ROLL(tip)));
    const world = (lx, ly, lz = 0) => coach.at([lx, ly, lz]), front = Math.cos(th) >= 0 ? 1 : -1; // front: which local side looks at him
    if (A.has('hearse')) coach.model('hearse', [0, 0, 0], S.high, null, [1.9, 1.75, 1.85], .03);
    else { coach.part(BOX, [0, 1.5, 0], [4, 1.5, 1.9], LACQUER, 6, null, .2); for (const q of [-1.4, 1.4]) for (const s of [-1, 1]) coach.part(TOR, [q, .55, s * 1.0], [1.1, .9, 1.1], IRON, 4, UPRIGHT, .14); coach.part(BOX, [1.6, 2.4, 0], [.8, .35, 1.2], DARKWOOD, 6); }
    // behind the open windows: dark glass, and a coffin that lies there
    const { coffin } = tools(o);
    for (const s of [-1, 1]) coach.part(BOX, [-.42, 1.62, s * .66], [2.3, .82, .04], [.018, .03, .055], 4, null, .01, .05);
    for (const s of [front]) { const w = world(-.5, 1.47, s * .76); coffin(w[0], w[1], w[2], 1.55, .46, .1, [1.5, 1.1, .85], .16, ROLL(tip * front), SILVER);
      coach.part(BOX, [.22, 1.82, s * .72], [.34, .035, .02], SILVER, 4, ROLL(.7), 0, .35); coach.part(BOX, [.36, 1.68, s * .72], [.2, .025, .02], SILVER, 4, ROLL(.7), 0, .3); } // a glint on the glass
    // the horses: at the doors they are reined in short; at the grave they stop and step aside
    const n = nose(b, m, x), len = Math.abs(n - x), hx = len - LONG / 2, aside = done ? ease(clamp((x + S.horses - m.edge) / 2.5, 0, 1)) : 0;
    const horses = done ? new Rig(o.add, [n - LONG / 2, y, mix(DEEP, -2.6, aside)], I) : coach, at0 = done ? 0 : hx;
    for (const s of [-1, 1]) {
      const stride = charge ? x * 2.3 + s * 1.3 : 0, rear = shy * .3 + (charge ? Math.sin(stride) * .09 : Math.sin(t * 1.4 + s) * .012), lift = shy * .12 + (charge ? Math.max(0, Math.sin(stride)) * .22 : 0);
      const lz = s * .5, lx = at0 - (s === front ? .28 : 0);
      if (A.has('horse')) horses.model('horse', [lx, lift, lz], HORSE, ROLL(rear), [1.9, 1.75, 1.8], .03);
      else { horses.part(SPH, [lx, 1.15 + lift, lz], [1.4, .75, .6], [.05, .04, .045], 8); horses.ball([lx + .75, 1.75 + lift, lz], [.55, .4, .35], [.05, .04, .045], 8); for (const q of [-.45, .45]) horses.seg([lx + q, 1.0 + lift, lz], [lx + q * 1.1, lift, lz], .16, .12, [.05, .04, .045], 8); }
      if (!done) { coach.seg([1.95, .95, s * .45], [lx + .2, 1.15 + lift, lz], .06, .06, LACQUER, 6); coach.seg([2.0, 2.0, s * .2], [lx + LONG * .34, 1.75 + lift, lz], .025, .025, ROPE, 8); }
      const eyeAt = horses.at([lx + LONG * .43, 1.66 + lift + rear * .8, lz + front * .18]); ball(eyeAt, .07, DANGER, 5, 5); glow([eyeAt[0], eyeAt[1], eyeAt[2] + .1], .3, DANGER, .16);
      if (charge) { const u = (x * .7 + s * .5) % 1; glow(horses.at([lx - .9 - Math.abs(u), .25, lz]), .8 + Math.abs(u), [.10, .09, .085], .8); if (Math.sin(stride) < -.85) glow(horses.at([lx + .3, .06, lz + .3]), .28, LAMP, .9); }
    }
    // the coach lamps: the horn is two flashes of them
    const flash = fight && b.act === 'horn' ? two(b.t) : 0, lamps = [];
    for (const s of [-1, 1]) {
      const l = [LAMPS, 1.5, s * 1.06]; coach.part(CYL, [l[0], l[1] + .24, l[2]], [.34, .14, .34], BRASS, 4, null, .2); coach.part(CYL, [l[0], l[1] - .2, l[2]], [.2, .08, .2], BRASS, 4, null, 1.6);
      const w = world(...l); lamps.push(w); ball(w, .26 + flash * .2, LAMP, 5, 3 + flash * 9);
      if (s === front) { glow([w[0], w[1], w[2] + .25], flash ? 1.6 : .75, LAMP, flash ? .65 : .2); if (flash) { glow([w[0], w[1], w[2] + .3], 3.4, GLOW, .09); for (let i = 0; i < 8; i++) { const an = i * PI / 4; bar([w[0] + Math.cos(an) * .42, w[1] + Math.sin(an) * .42, w[2] + .2], [w[0] + Math.cos(an) * 1.0, w[1] + Math.sin(an) * 1.0, w[2] + .2], .06, [1, .85, .45], 5, 2.5); } } o.lights.push({ x: w[0] + b.d * .4, y: w[1], z: w[2] + 1.0, r: flash ? 6.5 : 4, c: V.mul(LAMP, flash ? 2.0 : .9), keep: true }); }
    }
    for (const s of [-1, 1]) { const w = world(-S.coach + .15, 1.9, s * 1.02); ball(w, .15, DANGER, 5, fight && b.act === 'charge' ? 5 : 2); glow([w[0], w[1], w[2] + .2], .45, DANGER, .12); }
    // a horn that is heard from outside the picture is seen at its edge
    if (flash) { const half = o.cam.z * o.asp / 2, w = lamps[0]; if (Math.abs(w[0] - o.cam.x) > half - .3) { const d = w[0] > o.cam.x ? 1 : -1, e = [o.cam.x + d * (half - .3), clamp(w[1], o.cam.y - o.cam.z * .4, o.cam.y + o.cam.z * .4), .3]; glow(e, 2.0 * o.cam.z / 9, LAMP, .8); glow(e, 4.5 * o.cam.z / 9, GLOW, .15); ball(e, .25, LAMP, 5, 10); } }
    // the wall of the parked coach: its tail door stands open into the street
    if (fight && b.phase === 2 && b.x === m.stops[1] && b.act !== 'horn' && b.act !== 'charge') {
      const k = b.act === 'turn' ? ease(clamp(b.t / .7, 0, 1)) : 1, x0 = x - 2.3, top = y + .15 + 2.45 * k, trim = [.36, .37, .44];
      if (b.act === 'slump') { // the brake let go of the tailboard: it hangs out flat on two chains, and she lies on it
        box(x0 - 1.25, x0 + .5, y + .98, y + 1.12, -.2, .62, DARKWOOD, 6, .03); bar([x0 - 1.25, y + 1.05, .64], [x0 + .5, y + 1.05, .64], .06, trim, 4, .1);
        for (const px of [x0 - 1.15, x0 - .45]) for (let n = 0; n < 6; n++) ring([mix(px, x0 + .45, n / 6), mix(y + 1.12, y + 2.35, n / 6), .66], .08, .2, trim, 4, .2, n % 2 ? UPRIGHT : Q.mul(YAW(PI / 2.4), UPRIGHT));
        rack(G, o, x); }
      else { // he stops with his middle at x0: the door stands just beyond him, never in front of him
      const dx = x0 + .42;
      box(dx, dx + .5, y + .12, top, -.55, .42, LACQUER, 6, .05);
      for (const px of [dx, dx + .5]) bar([px, y + .1, .44], [px, top, .44], .08, trim, 4, .1); bar([dx, top, .44], [dx + .5, top, .44], .12, trim, 4, .15); bar([dx, y + .12, .44], [dx + .5, y + .12, .44], .1, trim, 4, .1);
      for (const h of [.7, 1.9]) box(dx + .03, dx + .47, y + h * k, y + h * k + .08, .42, .47, trim, 4, .01, I, .1);
      box(dx + .21, dx + .29, y + 1.02 * k, y + 1.68 * k, .42, .46, BRASS, 4, .01, I, .35); box(dx + .1, dx + .4, y + 1.42 * k, y + 1.5 * k, .42, .46, BRASS, 4, .01, I, .35);
      for (const h of [.35, 2.3]) ball([dx + .25, y + h * k, .5], .09, BRASS, 4, .6);
      rack(G, o, x);
      }
    }
    for (const c of b.cargo) coffinOnRoad(o, y, c, c.x + (c.raised ? S.raised.v : S.low.v) * DT * (fight ? 1 - a : 0));
    // the ring is the way out while she drives, or is about to
    const out = G.L.RINGS.find(r => r.id === m.ring);
    if (out && fight && (b.act === 'horn' || b.act === 'charge' || b.act === 'swing')) {
      const f = .5 + .5 * Math.sin(t * 9); glow([out.x, out.y, .15], 1.3 + .4 * f, LAMP, .28 + .2 * f);
      for (let n = 0; n < 3; n++) { const u = (t * 1.4 + n / 3) % 1; for (const s of [-1, 1]) bar([out.x + s * .3, out.y - 1.65 + u * .7, 0], [out.x, out.y - 1.35 + u * .7, 0], .07, LAMP, 5, 4 * Math.sin(u * PI)); } // chevrons up to it
      o.lights.push({ x: out.x, y: out.y - .3, z: .8, r: 3.5, c: V.mul(LAMP, 1.2 + f) });
    }
    if (rest) { wreck(G, o, x, y); return; }
    driver(G, o, coach, x, y, th, front, sink);
  }

  // What hangs ready at the tail in the second act: the bolt over the lamp at the floor (a low one), the lid on its ropes
  // (a raised one), and the brake.
  function rack(G, o, x) {
    const { box, bar, ball, glow, ring, coffin } = tools(o), b = G.boss, m = G.L.MARKS.splint, y = m.y, S = SPLINT;
    const ready = b.act === 'ready', high = ready && next, low = ready && !high, u = ready ? b.t / S.sign : 0;
    // the bolt: a square iron latch on a chain at the tail, out beyond the brake; before a low one it drops to the floor, and
    // the lamp that stands there lights
    const bx = x - 3.55, drop = low ? Math.min(1, (b.t / (S.sign * .28)) ** 2) : b.act === 'park' && last === false && b.t < S.sign * .5 ? 1 : 0, by = y + mix(1.22, .13, drop), steel = low ? [.80, .60, .30] : [.45, .47, .56], em = low ? .22 : .05;
    const bare = b.act === 'slump';
    if (!bare) {
    bar([x - 2.25, y + 1.75, .5], [bx, y + 1.75, .5], .08, [.24, .25, .30]); bar([x - 2.25, y + 1.25, .5], [x - 2.8, y + 1.75, .5], .05, [.24, .25, .30]);
    for (let n = 0, h = y + 1.71; h > by + .34 && n < 14; n++, h -= .12) ring([bx, h, .55], .13, .2, [.66, .58, .40], 4, low ? .2 : .08, n % 2 ? UPRIGHT : Q.mul(YAW(PI / 2.4), UPRIGHT));
    box(bx - .48, bx + .48, by - .1, by + .1, .45, .65, steel, 4, .015, I, em); box(bx + .34, bx + .48, by - .15, by + .15, .43, .67, steel, 4, .01, I, em); box(bx - .06, bx + .06, by + .1, by + .27, .5, .6, steel, 4, .01, I, em); ring([bx, by + .34, .55], .2, .2, steel, 4, em);
    if (low && b.t > S.sign * .28) for (const q of [-1, 1]) for (let i = 0; i < 3; i++) bar([bx + q * .62, y + .06 + i * .1, .6], [bx + q * (.98 + .1 * i), y + .08 + i * .3, .6], .045, [1, .85, .5], 5, 2.5 * (1 - u * .5)); // it rings on the stones
    const lx = x - 4.55, on = low ? 1 : 0;
    box(lx - .2, lx + .2, y, y + .09, .3, .7, IRON, 4); box(lx - .18, lx + .18, y + .52, y + .62, .32, .68, IRON, 4); for (const q of [-.16, .16]) bar([lx + q, y + .08, .66], [lx + q, y + .53, .66], .035, IRON);
    ball([lx, y + .3, .5], .28, on ? [1, .72, .26] : [.45, .24, .07], 5, on ? 3 : .8); ring([lx, y + .72, .5], .22, .16, IRON, 4);
    if (on) { glow([lx, y + .32, .75], .9, LAMP, .35); o.lights.push({ x: lx, y: y + .6, z: 1.1, r: 2.8, c: V.mul(LAMP, 1.1), keep: true }); }
    }
    // the lid on two ropes over where a raised one comes out: it lifts, and the ropes shiver
    const lift = high ? ease(clamp(u * 1.6, 0, 1)) : 0, q = high ? Math.sin(t * 55) * .05 : 0, lx2 = x - 3.0, ly = y + 2.25 + .7 * lift, tilt = ROLL(.04 + .42 * lift);
    if (!b.cargo.some(c => c.raised) && !low && !bare) {
      const rope = high ? [1, .80, .45] : ROPE, mat = high ? 5 : 8, em = high ? 1.3 : .12, th = high ? .065 : .045;
      for (const s of [-.62, .62]) { const end = V.add([lx2, ly, .3], Q.rot(tilt, [s, .26, 0])), top = [lx2 + s * .5, y + 4.5, .1], mid = [mix(top[0], end[0], .5) + q, mix(top[1], end[1], .5), .2]; bar(top, mid, th, rope, mat, em); bar(mid, end, th, rope, mat, em); }
      coffin(lx2, ly, .3, 1.8, .62, .14, high ? [2.2, 1.5, 1.0] : [1.1, .85, .7], high ? .45 : .02, tilt, high ? SILVER : null);
      if (high) { glow([lx2, ly, .6], 1.5, GLOW, .2); o.lights.push({ x: lx2, y: ly - .3, z: 1.2, r: 3.5, c: V.mul(GLOW, 1.8), keep: true }); for (const d of [-1, 1]) for (let i = 0; i < 3; i++) bar([lx2 + d * (1.15 + .05 * i), ly + d * .5 - .25 + i * .25, .45], [lx2 + d * (1.55 + .08 * i), ly + d * .65 - .35 + i * .38, .45], .045, [1, .7, .3], 5, 2.2); }
    }
    // the brake: a lever low over the road; it glows while a raised coffin is out
    const hot = b.act === 'open', thrown = b.act === 'slump' ? ease(clamp(b.t / .18, 0, 1)) : 0, f = .5 + .5 * Math.sin(t * 8);
    const pivot = [x - 2.05, y + .08, .5], end = [x - 2.05 - mix(.78, .98, thrown), y + mix(.58, .12, thrown), .5], col = hot ? [1, .30 + .25 * f, .05] : [.42, .10, .07];
    box(x - 2.3, x - 1.9, y, y + .14, .34, .66, IRON, 4); bar(pivot, end, .14, hot ? col : IRON, hot ? 5 : 4, hot ? 2.5 + 2 * f : 0); ball(end, .36, col, hot ? 5 : 4, hot ? 5 + 4 * f : .15);
    if (hot) { glow([end[0], end[1], .75], 1.2 + .4 * f, DANGER, .55); glow([end[0], end[1], .8], .5, LAMP, .5); o.lights.push({ x: end[0] - .2, y: end[1] + .1, z: 1.0, r: 4, c: V.mul(GLOW, 2.5 + 1.5 * f), keep: true }); for (let i = 0; i < 2; i++) { const s = x - 3.85 - i * .5 + f * .15; for (const d of [-1, 1]) bar([s - .22, y + .38 + d * .24, .55], [s, y + .38, .55], .055, GLOW, 5, 1.2 + 1.2 * f); } } // chevrons: from here, and low
  }

  // A coffin she sends: a low one scrapes along the road on iron runners, a raised one swings on ropes at chest height.
  function coffinOnRoad(o, y, c, x) {
    const { box, bar, glow, coffin, ring } = tools(o), S = SPLINT, k = c.raised ? S.raised : S.low, sway = c.raised ? Math.sin(t * 7 + x) * .035 : Math.sin(t * 43) * .012;
    const mid = y + (k.y0 + k.y1) / 2 + (c.raised ? Math.sin(t * 7 + x) * .03 : .04);
    coffin(x, mid, -.05, S.half * 2, (k.y1 - k.y0) * .9, .45, c.raised ? [2.6, 1.05, .75] : [2.7, 2.2, 1.6], c.raised ? .12 : .08, ROLL(sway), SILVER);
    if (c.raised) {
      for (const q of [-.72, .72]) { bar([x + q, y + k.y1 - .08, .3], [x + q * .7 + .5, y + 7.5, -.5], .055, [.75, .62, .38], 8, .35); ring([x + q, y + k.y1 - .1, .34], .24, .2, SILVER, 4, .3); }
      for (let n = 1; n < 4; n++) glow([x + 1.0 + n * .45, y + 1.2 + Math.sin(n * 3 + t * 9) * .12, -.1], .5 - n * .08, [.20, .07, .03], 1);
      o.add(SPH, [x, y + .012, -.1, 5, ...I, 1.8, .02, .9, 0, .002, .002, .004, 0]); // its shadow: there is room under it
    } else {
      for (const z of [-.45, .2]) box(x - .98, x + .98, y, y + .07, z - .04, z + .04, IRON, 4, .02);
      for (let n = 0; n < 6; n++) { const u = (t * 5 + n / 6) % 1; glow([x + .9 + u * .9, y + .05 + Math.sin(u * PI) * .22 * (n % 3 + 1) / 2, .25 - n % 2 * .7], .09, LAMP, 1 - u); }
      for (let n = 1; n < 4; n++) glow([x + 1.0 + n * .5, y + .2 + n * .08, -.1], .5 + n * .2, [.11, .09, .075], .8 - n * .18);
    }
    glow([x - .9, y + (k.y0 + k.y1) / 2, .45], .7, c.raised ? DANGER : LAMP, .10);
    o.lights.push({ x: x - .7, y: y + k.y1 + .15, z: 1.0, r: 2.8, c: V.mul(c.raised ? GLOW : LAMP, 1.1) });
  }

  // She: on the box, with her horn; slumped over the tail once the brake is kicked; the plate at her hat in the third act.
  function driver(G, o, coach, x, y, th, front, sink) {
    const { bar, ball, glow, ring } = tools(o), b = G.boss, S = SPLINT, fight = b.st === 'fight';
    const flinch = hit < .45 ? Math.sin(hit * 40) * (1 - hit / .45) : 0, k = ease(slump), up = Math.sin(k * PI) * .5;
    const at = [mix(S.seat - .12, -2.12, k), mix(1.86, 1.42, k) + up + flinch * .04, mix(.15, .55, k) * front];
    const lean = flinch * .22 + mix(fight && b.act === 'horn' ? .07 : b.act === 'charge' && fight ? -.12 : Math.sin(t * 1.7) * .02, 1.42, k);
    const rig = coach.sub(at, Q.mul(ROLL(lean), YAW(front * -.3 * (1 - k) + (k > .5 ? PI * .0 : 0))));
    const face = k > .5 ? coach.sub(at, Q.mul(ROLL(lean), YAW(PI))) : rig; // over the tail she looks back, at him
    if (A.has('splint')) face.model('splint', [0, 0, 0], 1.85, null, [2.1, 1.9, 1.9], .12);
    else { face.part(BOX, [0, .2, 0], [.8, .4, .7], DARKWOOD, 6); face.part(CYL, [0, .75, 0], [.6, .8, .6], [.07, .03, .08], 8, null, .5); face.ball([0, 1.3, 0], .42, [.8, .75, .64], 3, .1); face.part(CYL, [0, 1.65, 0], [.4, .42, .4], LACQUER, 8, null, 0); }
    const head = face.at([.08, 1.32, 0]), lit = b.act === 'stand' && fight || b.act === 'slump';
    if (lit) { const f = .5 + .5 * Math.sin(t * 7); glow([head[0], head[1], head[2] + .35], 1.25, LAMP, .09 + .07 * f); o.lights.push({ x: head[0] - .2, y: head[1] + .3, z: head[2] + 1.0, r: 2.8, c: V.mul(LAMP, 1.5), keep: true }); }
    else o.lights.push({ x: head[0] + b.d * .5, y: head[1], z: head[2] + 1.1, r: 2.6, c: [.9, .7, .5] });
    if (fight && b.act === 'horn') { // the horn to her mouth, and what comes out of it
      const blast = two(b.t), m0 = rig.at([.3, 1.25, .25 * front]), m1 = rig.at([1.0 + blast * .08, (b.phase === 3 ? 2.15 : 1.45) + Math.sin(t * 40) * .02 * blast, .3 * front]), dir = V.norm(V.sub(m1, m0));
      bar(m0, m1, .1, BRASS, 4, .5); o.add(CYL, [...V.add(m1, V.mul(dir, .16)), 4, ...Q.fromY(dir), .12, .34, .12, 4.6, ...BRASS, .5 + blast]);
      if (blast) { const s = b.t < BLAST ? b.t : b.t - BLAST; for (let n = 0; n < 3; n++) { const u = (s * 2.6 + n / 3) % 1; ring(V.add(m1, V.mul(dir, .5 + u * 1.7)), .3 + u * 1.5, .07 * (1 - u) + .02, [1, .8, .35], 5, 3 * (1 - u), Q.fromY(dir)); } }
    }
    if (b.phase === 3 && sink < .5) { // the plate at her hat: it takes what comes from the front
      const fall = b.act === 'turn' ? 1 - ease(clamp((b.t - .3) / .6, 0, 1)) : 0, c = coach.at([S.seat + .66, 3.42 + fall * 1.4, .1 * front]), q = Q.mul(coach.q, Q.mul(YAW(-front * .75), ROLL(-PI / 2 + .1)));
      o.add(CYL, [...c, 1, ...q, .95, .1, .95, 1, .20, .22, .28, .04]); o.add(TOR, [...c, 4, ...q, .98, .12, .98, .1, ...BRASS, .2]); o.add(SPH, [...V.add(c, Q.rot(q, [0, .1, 0])), 4, ...q, .26, .16, .26, 0, ...BRASS, .4]);
      for (let i = 0; i < 6; i++) o.add(SPH, [...V.add(c, Q.rot(q, [Math.cos(i * PI / 3) * .34, .07, Math.sin(i * PI / 3) * .34])), 4, ...q, .09, .07, .09, 0, ...SILVER, .3]);
      bar(rig.at([.05, 1.75, 0]), c, .07, IRON); const g = (t * .7) % 1; if (g < .25) glow([c[0] + .1, c[1] + .35 - g * 2.6, c[2] + .3], .5, [1, 1, 1], Math.sin(g * 4 * PI) * .8);
    }
    if (hit < .9 || b.act === 'slump') for (let i = 0; i < 3; i++) { const an = t * 6 + i * 2.09, s = [head[0] + Math.cos(an) * .55, head[1] + .55 + Math.sin(an * 2) * .06, head[2] + Math.sin(an) * .5]; for (let j = 0; j < 4; j++) { const w = j * PI / 4 + t * 2.5 + i, c = Math.cos(w) * (j % 2 ? .09 : .18), d = Math.sin(w) * (j % 2 ? .09 : .18); bar([s[0] - c, s[1] - d, s[2]], [s[0] + c, s[1] + d, s[2]], .045, [1, .8, .2], 5, 2.6); } }
    if (hit < .25 && hitAt) glow([hitAt[0], hitAt[1], .4], 2.4 * (1 - hit * 3), [1, .9, .7], .9);
  }

  // She lies in the grave: the roof of the coach is the step, a wheel stands out of the earth, her hat lies on the lid.
  function wreck(G, o, x, y) {
    const { box, bar, ball, glow, ring, model } = tools(o), top = y - .4;
    box(x - 2.0, x + 2.0, top - .06, top + .015, -1.0, .9, LACQUER, 6, .02);
    for (const z of [-1.0, .92]) bar([x - 2.0, top + .02, z], [x + 2.0, top + .02, z], .07, SILVER, 4, .15);
    for (const q of [-2.0, 2.0]) bar([x + q, top + .02, -1.0], [x + q, top + .02, .92], .07, SILVER, 4, .15);
    box(x - .5, x + .5, top, top + .03, -.12, .02, BRASS, 4, .005, I, .2); box(x - .08, x + .08, top, top + .03, -.45, .35, BRASS, 4, .005, I, .2);
    const q = ROLL(.45); ring([x + 1.55, y + .25, -1.75], 1.35, .11, [.16, .12, .09], 6); for (let i = 0; i < 4; i++) { const d = Q.rot(Q.mul(q, ROLL(i * PI / 4)), [.62, 0, 0]); bar([x + 1.55 - d[0], y + .25 - d[1], -1.75], [x + 1.55 + d[0], y + .25 + d[1], -1.75], .08, SILVER, 4, .1); }
    o.add(CYL, [x - 1.25, top + .09, -.75, 8, ...ROLL(.22), .7, .05, .7, 1, ...LACQUER, 0]); o.add(CYL, [x - 1.31, top + .36, -.75, 8, ...ROLL(.22), .42, .5, .42, 1.08, ...LACQUER, 0]); o.add(TOR, [x - 1.27, top + .18, -.75, 8, ...ROLL(.22), .47, .35, .47, .12, .5, .06, .08, .2]);
    model('coffin', [x - 2.4, y - .1, -1.7], .3, Q.mul(ROLL(-.5), YAW(.4)), [1.7, 1.4, 1.1]);
    const f = .8 + .2 * Math.sin(t * 9); ball([x + .9, top + .2, -.8], .2, LAMP, 5, 4 * f); glow([x + .9, top + .22, -.6], .9, LAMP, .3 * f); o.lights.push({ x: x + .9, y: top + .8, z: .2, r: 4, c: V.mul(LAMP, 1.2 * f) });
    for (let i = 0; i < 3; i++) { const u = (t * .25 + i / 3) % 1; glow([x - .6 + i * .8 + Math.sin(u * 6) * .2, y + u * 1.4, -1.2], .5 + u, [.05, .05, .055], 1 - u); }
  }

  // The pin she pays with for a fight without a scratch: it flies to his breastplate, where it stays.
  function pinFlight(G, o) {
    if (pinT > 1.1 || !hitAt) return;
    const { ball, glow } = tools(o), k = ease(clamp(pinT / 1.0, 0, 1)), to = [G.p.x + G.p.f * .15, G.p.y + 1.0], at = [mix(hitAt[0], to[0], k), mix(hitAt[1], to[1], k) + Math.sin(k * PI) * 1.8, .45];
    ball(at, .2, BRASS, 5, 3); glow(at, .9, LAMP, .6); for (let i = 1; i < 6; i++) { const k2 = ease(clamp(pinT / 1.0 - i * .035, 0, 1)); glow([mix(hitAt[0], to[0], k2), mix(hitAt[1], to[1], k2) + Math.sin(k2 * PI) * 1.8, .45], .3 - i * .04, LAMP, .5); }
  }
  // On the breastplate: a small silver star on a black ribbon, a mourning pin. rig: the hero's own, neck: where drawHero put it.
  function pin(G, rig, neck, f = G.p.f) { // f: the side he is turned to, which in a pull is not the one he walked
    if (!G.keep.eggs.includes('pin') || !G.p.armour) return;
    const x = neck[0] + .2, y = neck[1] - .28, z = f < 0 ? -.19 : .19; // always on the side we see
    rig.part(BOX, [x - .005, y + .1, z], [.035, .15, .11], [.012, .01, .016], 8, null, .005);
    for (const a of [0, PI / 4]) rig.part(BOX, [x + .012, y, z], [.035, .12, .12], [.72, .84, 1], 4, PITCH(a), .016, .6);
  }

  return { update, event, draw, frame, glide, keep, pin };
}
