// The chain trainer's picture: walls and roof lips, a sign and a lantern post at each start, a lantern at each goal, what
// hangs at a ring (any level with G.pulls), the third way's glowing ring, the setting line, the ghost, and where the camera
// has to stand for all that. Everything comes from the level's lists. trainer: the shell's side (trainer.js), or null.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { COL } from '../render/kit.js';
import { target, path } from '../sim/sim.js';
import { pulling, loaded, LOOSE } from '../sim/pull.js';
import { isGerman } from '../texts.js';
import { lettering } from './manifest.js';
import { LIT } from './world.js';
import { chainPoints, drawLink, PITCHED } from './finds.js';
import * as D from './actors.js';
import { HUNG } from './high.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a), ID = [0, 0, 0, 1], FACING = Q.axis(1, 0, 0, PI / 2); // FACING: a ring turned to the camera
const INK = '#f4dca6', HEAD = '#ffe9b4', BOARD = '#2b1a0e', SERIF = '"Palatino Linotype", Palatino, Georgia, serif';
const PALE = [.14, .34, .95], PALE_EYE = [.55, .75, 1.3], HOLD = [.95, .14, .07], AIM = [1, .84, .40], DUST = [.085, .080, .070];
const SIGN = { y0: .4, h: 2.05, w: 3.6, z: -1.6, title: .40, text: .31, line: 1.17 }; // world units
const CARRY = 9; // so far up run the chains that carry what hangs, where no roof is nearer: out of the picture
// The camera changing over to the ghost or back: how fast at first (1: as ever) and after how many seconds it is as ever.
const SWING = { soft: { from: .1, sec: 1.4 }, quick: { from: 3, sec: .6 } };
const CLEAR = { left: .06, right: .67, zoom: 12.5 }; // beside the settings: the part of the picture that is free, how far back at most

// Where the board of a station hangs: left of its start, the side he does not go, and clear of the masonry over there.
export function signSpot(L, d) {
  const { y0, h, w, z } = SIGN, at = d.start.x, y1 = y0 + h;
  let x0 = at - .6 - w; // .6: it stands further back than he does, and so seems nearer to him than it is
  for (const s of L.SOLIDS) if (s.kind !== 'ceil' && s.x1 <= at && s.x1 > at - 6 && s.y1 > y0 && s.y0 < y1) x0 = Math.max(x0, s.x1 + .05);
  return { x0, x1: clamp(at - .6, x0 + 2.35, at - .1), y0, y1, z };
}
// Where the lantern of a station's goal stands: under its ring, or on what one has to reach.
export function goalSpot(L, d) {
  const done = d.done;
  if (done.hang) return { x: L.RINGS.find(r => r.id === done.hang).x + 1.2, y: d.start.y, z: -1.75, h: 2.2 };
  const up = done.y > d.start.y;
  return { x: up ? (done.x0 + done.x1) / 2 : done.x0 + 1.6, y: done.y, z: up ? -1.0 : -1.75, h: up ? .75 : 2.2 }; // on a block it is a low one: it stays in the picture
}

// A line in as few rows as fit; two rows as even as they can be.
export function wrap(text, fits) {
  if (fits(text)) return [text];
  const w = text.split(' '); if (w.length < 2) return [text];
  let best = null, first = 1;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(' '), b = w.slice(i).join(' ');
    if (!fits(a)) break; first = i;
    if (fits(b) && (!best || Math.max(a.length, b.length) < best.n)) best = { n: Math.max(a.length, b.length), rows: [a, b] };
  }
  return best ? best.rows : [w.slice(0, first).join(' '), ...wrap(w.slice(first).join(' '), fits)];
}
// The board: a title and the two lines, broken where they are too long. unit: pixels of the picture to one of the world.
export function paintSign(g, W, H, [title, ...lines]) {
  const unit = H / SIGN.h, room = W - unit * .26, font = (size, bold) => `${bold ? 'bold ' : ''}${size}px ${SERIF}`;
  g.fillStyle = BOARD; g.fillRect(0, 0, W, H); g.strokeStyle = INK; g.lineWidth = unit * .025; g.strokeRect(unit * .06, unit * .06, W - unit * .12, H - unit * .12);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let k = 1, rows, high;
  for (;;) {
    g.font = font(SIGN.text * unit * k); rows = lines.flatMap(t => wrap(t, s => g.measureText(s).width <= room));
    high = (SIGN.title + rows.length * SIGN.text) * SIGN.line * unit * k + unit * .09;
    if (k < .6 || high <= H - unit * .2 && rows.every(s => g.measureText(s).width <= room)) break;
    k *= .95;
  }
  let y = (H - high) / 2;
  const row = (t, size, bold, ink) => { const px = size * unit * k; g.font = font(px, bold); const wide = g.measureText(t).width; if (wide > room) g.font = font(px * room / wide, bold); g.fillStyle = ink; g.fillText(t, W / 2, y + px * SIGN.line / 2); y += px * SIGN.line; };
  row(title, SIGN.title, true, HEAD);
  g.fillStyle = INK; g.fillRect(W * .2, y + unit * .015, W * .6, unit * .012); y += unit * .09; // room for the tall arrows under the rule
  for (const t of rows) row(t, SIGN.text, false, INK);
}

// ---- the pull as one sees it, in every level with things hung up: read from pulling(G), the rules know nothing of it.
// How far the wind-up has got to the hand closing: 0 until k .35, 1 from .8 on.
export const surge = k => clamp((k - .35) / .45, 0, 1);
// While the hand closes, the ring bitten and what hangs there tremble, more and more, and as it comes loose it is jerked
// down once: picture only, the box of the rules stays. Null otherwise. { ring, dx, dy, e: surge(), 0 in the jerk }
export function quake(G, t) {
  if (!G.pulls) return null;
  const q = pulling(G);
  if (q) { const e = q.phase === 'wind' ? surge(q.k) : 0; return e ? { ring: q.ring, dx: (.02 + .09 * e) * Math.sin(t * 71), dy: (.01 + .045 * e) * Math.sin(t * 53), e } : null; }
  const o = G.pulls.find(o => o.st === 'fall' && o.t < LOOSE.jerk), ring = o && (G.rings ?? G.L.RINGS).find(r => r.id === o.ring);
  return ring ? { ring, dx: 0, dy: -.2 * Math.sin(Math.PI * o.t / LOOSE.jerk), e: 0 } : null;
}
// The gesture of the pull by hand, as far as drawHero() is concerned: { at: 'wind' | 'down' | 'off', k of the wind-up, w how
// much of him is in it, face the side the ring is on, up how steeply it is over him }. The thing comes loose in the very
// tick the head flies home, so from there this carries on by itself: down on one knee until the thing rests, then up again
// within RISE. Walking wins over it at any time, and a wind-up broken off is let go of as fast.
const RISE = .22, GIVE = .14; // seconds to stand up, and to give way
export function createHaul() {
  let h = null, kept = null; // kept: { face, f }, the ring's side and his own at the time
  const end = sec => Object.assign(h, { at: 'off', sec });
  function update(G, dt) {
    const p = G.p;
    if (!G.pulls || p.dead > 0 || p.build > 0) return h = null;
    const q = pulling(G);
    if (q?.phase === 'wind' && p.ground) {
      const dx = q.ring.x - p.x, face = Math.abs(dx) > .2 ? Math.sign(dx) : p.f;
      kept = { face, f: p.f };
      return h = { at: 'wind', k: q.k, w: 1, face, up: clamp(Math.atan2(q.ring.y - p.y - .9, Math.abs(dx)), .6, Math.PI / 2), id: G.pulls.find(o => o.st === 'up' && o.ring === q.ring.id)?.id, t: 0 };
    }
    if (!h) return null;
    const mine = G.pulls.filter(o => o.id === h.id), torn = mine.some(o => o.st !== 'up');
    if (h.at === 'wind') { if (torn) Object.assign(h, { at: 'down', k: 1 }); else end(GIVE); }
    if (h.at === 'down') {
      h.t += dt;
      if (Math.abs(p.vx) > .3 || !p.ground || p.thr > 0 || G.s.st === 'fly' || !torn || h.t > 4) end(GIVE); // t: should it never come to rest
      else if (mine.every(o => o.st === 'down')) end(RISE);
    }
    if (h.at === 'off') h.w -= dt / h.sec;
    return h.w > 0 ? h : h = null;
  }
  // The side he is turned to: his own, p.f, but from the gesture on the ring's, until he next walks, jumps, throws or turns
  // (the rules know nothing of it, so he is not spun round as he stands up).
  function side(G) {
    const p = G.p;
    if (kept && h?.at !== 'wind' && (Math.abs(p.vx) > .3 || p.f !== kept.f || p.thr > 0 || !p.ground || p.dead > 0 || G.s.st === 'fly')) kept = null;
    return kept ? kept.face : p.f;
  }
  return { update, side, clear: () => { h = kept = null; } };
}
// How he is turned: to the side f, in the gesture to the ring's and more side-on, so that its outline is read.
export const facing = (h, f) => { const q = .5 - .25 * (h ? h.w : 0); return (h && h.at !== 'off' ? h.face : f) > 0 ? -q : q - Math.PI; };
const GRIT = [.30, .25, .19]; // what trickles off the thing while the hand closes

export function createDrillView(R, A, { trainer = null, letter = lettering } = {}) {
  // ---- what is worked out once a level
  const known = new Map();
  const of = L => {
    let o = known.get(L);
    if (!o) {
      o = { rings: new Map(L.RINGS.map(r => [r.id, r])), walls: L.SOLIDS.filter(s => s.kind === 'void'), lids: L.SOLIDS.filter(s => s.kind === 'ceil'),
        stations: L.DRILLS.map(d => ({ d, sign: signSpot(L, d), goal: goalSpot(L, d), said: '', id: 0 })) };
      known.set(L, o);
    }
    return o;
  };

  // ---- the signs: painted again only when their words change
  let wasWay = 0, wasAtOnce, wasSplit, wasTouch, wasGerman, wasL = null;
  function letters(G) {
    if (!G.drill || !trainer) return;
    const way = trainer.way, atOnce = trainer.data.own[way]?.atOnce, split = trainer.data.all?.split, touch = trainer.touch, de = isGerman();
    if (G.L === wasL && way === wasWay && atOnce === wasAtOnce && split === wasSplit && touch === wasTouch && de === wasGerman) return;
    wasL = G.L; wasWay = way; wasAtOnce = atOnce; wasSplit = split; wasTouch = touch; wasGerman = de;
    for (const s of of(G.L).stations) {
      const words = trainer.words(s.d.id), key = words.join('\n'); if (key === s.said) continue;
      s.said = key; const w = s.sign.x1 - s.sign.x0, h = s.sign.y1 - s.sign.y0;
      s.id = letter(R, `drill_${s.d.id}`, w / h, (g, W, H) => paintSign(g, W, H, words), Math.round(w * 320));
    }
  }

  // ---- between two rule steps: the ghost and what falls
  const hand = createHaul(); // the ghost's own gesture
  let pose = null, was = null, falls = [], turn = -.5, away = 0, climb = 0, climbT = 9, len = 0, climber = null;
  const wasPos = { px: 0, py: 0, sx: 0, sy: 0, run: 0 };
  function remember(G) {
    const g = trainer?.ghost;
    was = g || null; if (g) { wasPos.px = g.p.x; wasPos.py = g.p.y; wasPos.sx = g.s.x; wasPos.sy = g.s.y; wasPos.run = g.p.run; }
    if (G.pulls) for (let i = 0; i < G.pulls.length; i++) falls[i] = G.pulls[i].y1;
  }
  const between = (q, now, a) => q !== undefined && Math.abs(now - q) < 2 ? mix(q, now, a) : now;
  function update(G, dt) {
    const g = trainer?.ghost; if (!g) { climber = pose = null; hand.clear(); return; }
    const p = g.p, s = g.s, hangs = s.st === 'bite' && p.hang;
    if (g !== climber) { hand.clear(); climber = g; turn = p.f > 0 ? -.5 : -PI + .5; away = climb = 0; climbT = 9; len = s.len; }
    pose = hand.update(g, dt); turn += (facing(pose, hand.side(g)) - turn) * Math.min(1, dt * 16); away = s.st === 'home' ? 0 : away + dt;
    const d = hangs ? Math.abs(s.len - len) : 0; len = s.len; if (d > 1e-3 && d < .5 && !(s.rise > 0)) { climb += d * 7; climbT = 0; } else climbT += dt;
  }

  // ---- what happens: dust and a shake where something lands. Returns the shake.
  function event(G, e, fx) {
    if (e.type === 'drill' && e.what === 'done') { const s = of(G.L).stations.find(s => s.d.id === e.id); if (s) fx.sparks(s.goal.x, s.goal.y + s.goal.h + .2, 24, 3.5); return 0; }
    if (e.type !== 'pull' && e.type !== 'settle') return 0;
    const mine = G.pulls?.filter(o => o.id === e.id); if (!mine?.length) return 0;
    // Comes loose: sparks at the ring, and dust off the floor where his fist and knee come down.
    if (e.type === 'pull') { fx.puff(e.x, e.y, .3, 8, DUST, { v: 1.8, size: .3 }); fx.puff(G.p.x + .5 * (Math.sign(e.x - G.p.x) || 1), G.p.y + .04, .4, 7, DUST, { v: 1.7, up: .1, size: .17, life: .6, a: .5 }); fx.sparks(e.x, e.y, 28, 5); return .25; }
    // Landed: a ring of dust runs out from under each of its boxes, both ways; fewer grains each, the more there are.
    const some = n => Math.ceil(n / Math.sqrt(mine.length));
    for (const o of mine) {
      for (const q of [-1, 1]) fx.puff(q < 0 ? o.x0 : o.x1, o.y0 + .05, .5, some(14), DUST, { v: 2.6, up: .25, size: .42, life: 1.1, a: .55, dir: .9 * q });
      for (let i = 0; i <= 3; i++) fx.puff(mix(o.x0, o.x1, i / 3), o.y0 + .05, .7, some(5), DUST, { v: 1.6, up: .7, size: .5, life: 1.2, a: .5 });
    }
    return .2;
  }

  // ---- whom the camera is on: him, or the ghost while it runs and he presses nothing. It goes there and comes back softly;
  // from his first key on it is quickly his again, and that run is not watched any more. With the settings open it is his.
  let watched = null, shunned = null, since = 9, hasty = false;
  function eye(G, dt) {
    if (!G.drill || !trainer) { watched = null; since = 9; return G; }
    const g = trainer.ghost, pressed = Object.values(trainer.input).some(Boolean);
    if (g && pressed) shunned = g;
    const to = g && g !== shunned && !trainer.open ? g : null;
    // A key while it is still on its soft way back hurries it too.
    if (to !== watched || pressed && !hasty && !to && since < SWING.soft.sec) { watched = to; hasty = pressed; since = 0; } else since += dt;
    return to || G;
  }
  // How fast the camera goes: 1 as ever. Just after it has changed over, it starts gently or it hurries.
  const pace = () => { const q = hasty ? SWING.quick : SWING.soft; return since < q.sec ? mix(q.from, 1, since / q.sec) : 1; };

  // ---- the camera: the ring of the station and what hangs there stay in the picture, and his feet. ty, zoom, tx: what it
  // would do anyway. Hanging, view.js has both ends of the chain in it. With the settings open on the right, he and the
  // nearest ring of the station move into the part left of them (not in an upright window, asp < 1.2).
  const out = { x: 0, y: 0, z: 0 }; let aimed = null, marked = null, wait = 0;
  function frame(G, ty, zoom, tx, asp) {
    out.x = tx; out.y = ty; out.z = zoom;
    if (!G.drill) return out;
    heights(G, ty, zoom);
    if (trainer?.open && asp >= 1.2) beside(G, tx, asp);
    return out;
  }
  function beside(G, tx, asp) {
    const x = G.p.x, rings = of(G.L).rings; let ring = null;
    for (const id of G.L.DRILLS[G.drill.at].rings) { const q = rings.get(id).x; if (ring === null || Math.abs(q - x) < Math.abs(ring - x)) ring = q; }
    const lo = Math.min(x, ring), hi = Math.max(x, ring), z = clamp((hi - lo) / ((CLEAR.right - CLEAR.left) * asp), out.z, Math.max(out.z, CLEAR.zoom)), w = z * asp;
    out.y += (z - out.z) * .265; out.z = z; // standing further back, the ground stays where it was in the picture
    const min = hi - (CLEAR.right - .5) * w; out.x = clamp(tx, min, Math.max(min, lo + (.5 - CLEAR.left) * w));
  }
  function heights(G, ty, zoom) {
    if (G.s.st === 'bite') return;
    const p = G.p, o = of(G.L); let top = -1e9;
    const need = r => {
      if (Math.abs(r.x - p.x) > 7.5 || r.y - Math.min(p.base, p.y) > 9) return;
      top = Math.max(top, r.y + .9);
      if (G.pulls) for (const q of G.pulls) if (q.st === 'up' && q.ring === r.id) top = Math.max(top, q.y1 + .35);
    };
    for (const id of G.L.DRILLS[G.drill.at].rings) need(o.rings.get(id));
    if (marked) need(marked);
    if (top === -1e9) return;
    const low = Math.min(p.base, p.y) - 1.15; out.z = clamp(top - low, zoom, Math.max(zoom, 10));
    out.y = clamp(ty, top - out.z / 2, Math.max(top - out.z / 2, low + out.z / 2));
  }

  // ---- a lantern: a cage with its cap on (x, y, z). k: its size; glass: the colour in it, em: how bright
  function cage(c, x, y, z, k, iron, glass, em) {
    const { box, add, late } = c, w = .17 * k, h = .42 * k;
    box(x - w - .04, x + w + .04, y, y + .05, z - w - .04, z + w + .04, iron, 4, .01);
    for (const q of [-1, 1]) for (const r of [-1, 1]) box(x + q * w - .018, x + q * w + .018, y + .04, y + h, z + r * w - .018, z + r * w + .018, iron, 4, .003);
    add(CYL, [x, y + h + .08 * k, z, 4, ...ID, .52 * k, .18 * k, .52 * k, .1, ...iron, 0]); add(SPH, [x, y + h + .2 * k, z, 4, ...ID, .09, .09, .09, 0, ...iron, 0]);
    late(SPH, [x, y + h * .5, z, em ? 5 : 0, ...ID, w * 1.25, h * .7, w * 1.25, 0, ...glass, em]);
  }
  const post = (c, x, y0, y1, z) => { c.seg(c.add, [x, y0, z], [x, y1, z], .13, .09, COL.iron, 4); c.box(x - .17, x + .17, y0, y0 + .14, z - .17, z + .17, COL.iron, 4, .02); };

  function place(G, c) {
    const o = of(G.L), { box, add, lights, P, seg, flame, near, t } = c, iron = COL.iron;
    // the walls at both ends and a pale lip under every roof
    for (const w of o.walls) {
      const left = w.x1 <= G.L.DRILLS[0].start.x, x0 = w.x0 - (left ? 8 : 0), x1 = w.x1 + (left ? 0 : 8); if (!near(left ? x1 : x0)) continue;
      box(x0, x1, -6, 16, -3.2, 1.2, V.mul(COL.stone, .8), 12, .06); const edge = left ? x1 : x0;
      for (let y = 0; y < 12; y += .92) box(edge - .2, edge + .02, y, y + .86, 1.14, 1.3, V.mul(LIT, .85 + .12 * Math.sin(y * 7)), 1, .04);
    }
    for (const l of o.lids) if (near((l.x0 + l.x1) / 2) || near(l.x0) || near(l.x1)) box(l.x0, l.x1, l.y0 - .02, l.y0 + .16, 1.55, 1.68, LIT, 1, .03);
    for (const s of o.stations) {
      const { sign, goal, d } = s;
      if (near(d.start.x - 2)) { // the sign hangs from the arm of the start's post, a small white lamp on top
        const x = sign.x1 + .09, z = sign.z - .12, top = sign.y1 + .2;
        post(c, x, d.start.y, top + .1, z); seg(add, [x, top, z], [sign.x0 + .2, top, z], .07, .06, iron, 4);
        for (const q of [.25, .75]) { const hx = mix(sign.x0, sign.x1, q); box(hx - .03, hx + .03, sign.y1 - .04, top, z - .03, z + .03, iron, 4, .01); }
        if (s.id) add(s.id, [(sign.x0 + sign.x1) / 2, sign.y0, sign.z, 10, ...ID, SIGN.h, SIGN.h, SIGN.h, 0, 1.12, 1.1, 1.02, .32]);
        cage(c, x, top + .1, z, .85, iron, [.75, .82, .88], 1.5); P.push(x, top + .3, z + .2, .5, .05, .06, .07, 0);
        lights.push({ x: (sign.x0 + sign.x1) / 2 + .4, y: sign.y1 + .3, z: -.4, r: 3.2, c: [.42, .42, .42] });
      }
      if (near(goal.x)) { // the goal's: taller, brass, dark until the station is done
        const lit = G.drill.done.includes(d.id), x = goal.x, z = goal.z, y = goal.y + goal.h, brass = lit ? [.62, .46, .18] : [.30, .24, .13];
        post(c, x, goal.y, y, z); box(x - .26, x + .26, goal.y, goal.y + .09, z - .26, z + .26, brass, 4, .02);
        cage(c, x, y, z, 1.25, brass, lit ? [1, .66, .22] : [.07, .06, .055], lit ? 5 : 0);
        if (lit) { const f = flame(x, y + .12, z + .02, .34, 1.3); lights.push({ x, y: y + .35, z: z + .8, r: 7, c: [2.6 * f, 1.3 * f, .36 * f] }); P.push(x, y + .28, z + .25, 1.3, .20, .11, .03, 0); for (let i = 0; i < 5; i++) { const q = (t * .35 + i * .2) % 1; P.push(x + Math.sin(i * 2.4 + t) * .3, y + .3 + q * .9, z + .1, .045, 1.4 * (1 - q), .9 * (1 - q), .25 * (1 - q), 0); } }
      }
    }
  }

  // ---- what hangs at a ring: a ledge of boards and iron. While it is up, two chains carry it from the roof over it, or from
  // above the picture, and one short chain to the ring holds it, which wears a red collar. Torn loose it goes down on two
  // chains from the ring.
  function links(sink, ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (l < .05) return;
    const n = Math.max(1, Math.round(l / PITCHED)), u = [dx / l, dy / l, dz / l];
    for (let i = 0; i < n; i++) { const k = (i + .5) / n; drawLink(sink, A, [ax + dx * k, ay + dy * k, az + dz * k], u, i); }
  }
  const roofOver = (L, x, y) => { let top = y + CARRY; for (const l of of(L).lids) if (x > l.x0 && x < l.x1 && l.y0 >= y && l.y0 < top) top = l.y0; return top; };
  const slings = (sink, r, o, y) => { links(sink, r.x - .12, r.y, -.1, o.x0 + .18, y, 1.02); links(sink, r.x + .12, r.y, -.1, o.x1 - .18, y, 1.02); };
  function deck(box, o, y0, y1) {
    box(o.x0, o.x1, y0 + .03, y1 - .03, -.9, 1.0, [.30, .20, .12], 6, .04); box(o.x0 - .04, o.x1 + .04, y1 - .09, y1 + .01, .9, 1.08, LIT, 1, .02);
    for (const x of [o.x0 + .18, o.x1 - .18]) box(x - .07, x + .07, y0 - .02, y1 + .02, -.95, 1.1, [.20, .21, .26], 4, .02);
  }
  function pulls(G, c) {
    const rings = of(G.L).rings, jolt = quake(G, c.t);
    for (let i = 0; i < G.pulls.length; i++) {
      const o = G.pulls[i], hung = G.rings?.find(r => r.id === o.ring) ?? rings.get(o.ring); if (!hung || G.L.id === 'cemetery' && HUNG.includes(o.id) || // those are things of their own: view/high.js
         !c.near((o.x0 + o.x1) / 2) && !c.near(hung.x)) continue;
      const held = jolt && jolt.ring.id === o.ring, dx = held ? jolt.dx : 0, dy = held ? jolt.dy : 0;
      const r = held ? { x: hung.x + dx, y: hung.y + dy } : hung, q = held ? { x0: o.x0 + dx, x1: o.x1 + dx } : o;
      const y1 = between(falls[i], o.y1, c.a) + dy, y0 = y1 - (o.y1 - o.y0), y = clamp(r.y, y0, y1);
      deck(c.box, q, y0, y1);
      if (o.st !== 'up') slings(c.add, r, q, y);
      else {
        for (const x of [o.x0 + .18, o.x1 - .18]) links(c.add, x + dx, y1, .05, x, roofOver(G.L, x, y1), .05);
        links(c.add, r.x, r.y, -.1, clamp(r.x, q.x0 + .18, q.x1 - .18), y, 1.02);
        const k = .5 + .5 * Math.sin(c.t * 3.2); c.late(TOR, [r.x, r.y, .03, 5, ...FACING, .98, .9, .98, .045, ...HOLD, .7 + .35 * k]); c.P.push(r.x, r.y, .1, .6, .06 + .03 * k, .008, .004, 0);
      }
      // While the hand closes, grit runs from under it in thin streams, more and more, each grain longer the faster it falls.
      if (held && jolt.e) for (let n = Math.round(6 + 24 * jolt.e) - 1; n >= 0; n--) {
        const k = n % 3, f = (c.t * 2.1 + (n / 3 | 0) / 8 + k * .29) % 1, x = mix(q.x0, q.x1, [.1, .46, .83][k]) + .05 * Math.sin(n * 7), h = y0 - .05 - 1.5 * f * f, w = .03 - .016 * f;
        c.box(x - w, x + w, h - w - .11 * f, h + w, 1.06, 1.1, GRIT, 1, .008);
      }
    }
  }

  // ---- the third way's ring: what a press of throw would reach, asked with the keys of a rule step, never more than once
  // in one. Only with the chain, the head at home and a ring anywhere near.
  function aim(G, inp) {
    const p = G.p;
    if (!(G.keep.chain && G.grip.smart && G.s.st === 'home' && !p.dead && G.phase === 'play' && (G.rings ?? G.L.RINGS).some(o => Math.hypot(o.x - p.x, o.y - p.y - 1.3) < G.grip.max + 4))) { aimed = null; wait = 0; return; }
    // target() flies the throw on trial, up to 3 ms: every third step is soon enough for a hint.
    if (wait-- > 0) return;
    wait = 2; aimed = target(G, inp);
  }
  const clear = () => { aimed = marked = null; wait = 0; };

  // ---- its glow, and the setting line of the trainer, from the keys held now
  function sights(G, c) {
    marked = null;
    const s = G.s; if (s.st !== 'home' || G.p.dead || G.phase !== 'play') return;
    const { late, P, box, t } = c, r = marked = aimed;
    if (r) {
      const k = .5 + .5 * Math.sin(t * 7);
      late(TOR, [r.x, r.y, .05, 5, ...FACING, .86 + .05 * k, 1, .86 + .05 * k, .06, ...AIM, .14 + .1 * k]); P.push(r.x, r.y, .15, .6, .045 + .03 * k, .03 + .02 * k, .008, 0);
      for (let i = 0; i < 4; i++) { const a = t * 2.2 + i * PI / 2; P.push(r.x + Math.cos(a) * .5, r.y + Math.sin(a) * .5, .2, .05, .7, .52, .2, 0); }
    }
    if (G.grip.line && trainer) {
      const { points, ring } = path(G, trainer.input); if (!points.length) return;
      marked ??= ring;
      let left = .45;
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1], [bx, by] = points[i], l = Math.hypot(bx - ax, by - ay);
        while (left <= l && l > 0) { const k = left / l, x = ax + (bx - ax) * k, y = ay + (by - ay) * k; late(SPH, [x, y, .12, 5, ...ID, .08, .08, .08, 0, 1, .9, .6, 1.5]); P.push(x, y, .14, .10, .12, .09, .04, 0); left += .28; }
        left -= l;
      }
      const [x, y] = points[points.length - 1];
      if (ring) { if (ring !== r) late(TOR, [ring.x, ring.y, .1, 5, ...FACING, .8, 1, .8, .06, 1, .9, .6, 1]); } // the glow says it already
      else for (const a of [PI / 4, -PI / 4]) box(x - .2, x + .2, y - .035, y + .035, .1, .16, [1, .9, .6], 5, .005, ROLL(a), 1.6);
    }
  }

  const paled = tint => (x0, x1, y0, y1, z0, z1, col, mat = 1, bev = .06) => tint(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...ID, x1 - x0, y1 - y0, z1 - z0, bev, ...col, 0]);

  // ---- the ghost: him, his head and his chain once more by the same code, all of it pale blue, none of it casting a shadow
  function ghost(G, c) {
    const g = trainer?.ghost; if (!g) return;
    const { late, P, a, t } = c, p = g.p, s = g.s, z = -.28, fresh = was !== g;
    const px = fresh ? p.x : between(wasPos.px, p.x, a), py = fresh ? p.y : between(wasPos.py, p.y, a), sx = fresh ? s.x : between(wasPos.sx, s.x, a), sy = fresh ? s.y : between(wasPos.sy, s.y, a), run = fresh ? p.run : between(wasPos.run, p.run, a);
    const tint = (m, d) => { const o = d.slice(), eye = d[3] === 5; o[3] = eye ? 5 : 0; if (m > 6) o[11] = 0; const k = eye ? PALE_EYE : PALE; o[12] = k[0]; o[13] = k[1]; o[14] = k[2]; o[15] = eye ? Math.min(1.4, d[15]) : .42; late(m, o); };
    const hangs = s.st === 'bite' && p.hang && !p.ground, home = s.st === 'home';
    const an = hangs ? clamp(Math.atan2(sx - px, Math.max(.6, sy - py - 1.3)), -1.1, 1.1) : 0;
    const rig = new D.Rig(tint, hangs ? [px - Math.sin(an) * 1.3, py + 1.3 - Math.cos(an) * 1.3, z] : [px, py, z], hangs ? Q.mul(ROLL(-an), YAW(turn)) : YAW(turn), 1, 0);
    const jolt = quake(g, t), o = D.drawHero(rig, { haul: pose, speed: Math.min(1, Math.abs(p.vx) / 5.5), phase: run * 2.75, ground: p.ground, vy: p.vy, thr: p.thr, armour: p.armour, gild: 0, t, away: home ? 0 : away, idle: 0, land: 0, ha: 0, kick: -1, bare: g.boot.st !== 'on', iron: false,
      hang: hangs ? { trail: clamp(-p.vx * p.f / 8, -1, 1), climb: climbT < .14 ? climb : null, rise: s.rise > 0 } : null, fling: p.fling && !p.ground, stand: p.onSkull, give: 0 });
    const neck = rig.at([o.neck[0], o.neck[1] + .02, 0]); D.collar(rig, o.neck);
    const at = home ? rig.at([o.neck[0] + .055, o.neck[1] + .275, 0]) : [sx + (jolt?.dx ?? 0), sy + (jolt?.dy ?? 0), z];
    D.drawSkull(new D.Rig(tint, at, Q.mul(YAW(turn), ROLL(home ? -.04 : p.onSkull ? .66 : s.a * (Math.cos(turn) < 0 ? -1 : 1))), 1, 0), 9, home ? (p.ground ? 0 : .25) : s.st === 'bite' ? .5 : .75, 0, p.onSkull ? 1 : 0);
    if (s.st === 'bite' && !loaded(g, s.ring)) {
      const grip = [px, py + 1.3, z + .03], end = [at[0], at[1] - .14, z + .03];
      const bend = p.onSkull ? [-p.f * .62, -.2, -.25] : null;
      const run = chainPoints(grip, end, s.len, { bend, side: -p.f, floor: p.ground ? py + .06 : -Infinity, tip: at });
      const chain = [...run, ...chainPoints(neck, grip, 0)];
      for (let i = 0; i < chain.length; i++) drawLink(tint, A, chain[i].p, chain[i].t, i);
    }
    P.push(px, py + 1, z - .2, 1.25, .022, .05, .13, 0); P.push(at[0], at[1], z - .1, .65, .05, .10, .26, 0);
    // Its hand closes: the thing trembles in pale, over the one that rests.
    if (jolt && G.pulls) for (let i = 0; i < g.pulls.length; i++) {
      const q = g.pulls[i]; if (q.ring !== jolt.ring.id || G.pulls[i].st !== 'up') continue;
      const moved = { x0: q.x0 + jolt.dx, x1: q.x1 + jolt.dx };
      deck(paled(tint), moved, q.y0 + jolt.dy, q.y1 + jolt.dy); slings(tint, { x: at[0], y: at[1] }, moved, clamp(at[1], q.y0 + jolt.dy, q.y1 + jolt.dy));
    }
    // What it has torn loose and his has not: that too, so that the move is seen to do something.
    if (g.pulls && G.pulls) for (let i = 0; i < g.pulls.length; i++) {
      const q = g.pulls[i], r = q.st !== 'up' && G.pulls[i].st === 'up' && of(G.L).rings.get(q.ring); if (!r) continue;
      deck(paled(tint), q, q.y0, q.y1); slings(tint, r, q, clamp(r.y, q.y0, q.y1));
    }
  }

  // c: { t, a, add, late, P, lights, near(x), box, seg, flame }
  function draw(G, c) {
    if (G.pulls) pulls(G, c);
    if (!G.drill) return sights(G, c);
    place(G, c); sights(G, c); ghost(G, c);
  }

  return { letters, remember, update, event, aim, clear, eye, pace, frame, draw };
}
