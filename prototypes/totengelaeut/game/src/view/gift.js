// The chain moment as a picture. G.gift.t (sim/gift.js) is the only clock: where every link, the skull and the hands are, what
// light there is and where the camera stands follows from it. Remembered: what was there when it ends, for the half second it
// takes to go, and the first ring's glow.
import { V, Q } from '../math.js';
import { BOX, TOR } from '../render/renderer.js';
import { GIFT } from '../sim/gift.js';
import { createGiftCard } from './giftcard.js';

const PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const lin = (t, a, b) => clamp((t - a) / (b - a), 0, 1), span = (t, a, b) => ease(lin(t, a, b)), easeOut = (k, n = 2) => 1 - (1 - k) ** n;
const hash = n => { const s = Math.sin(n * 91.7 + 3.1) * 23421.631; return s - Math.floor(s); };
const AT = Object.fromEntries(GIFT), END = AT.done, DUST = [.075, .068, .055], GOLD = [2.6, 1.9, .6];
const LAND = AT.home + .2; // the skull is back on him (and sounds it, giftsound.js)
const HEAD = 1.29; // where the worn skull sits above his feet
export const LINKS = 42; // of the eruption and the ring
const SIZE = .42, PITCH = .262; // a link, about twice the size of the ones he throws with, and one to the next
const RING = 1.7, MID = 1.75, BACK = -.78; // the ring: its radius, its middle above the floor, its depth (behind him and the safe)

const layout = (G, floor = G.p.y) => { const g = G.gift, safe = G.L.SAFES[0], f = g.f, hx = G.p.x; return { f, hx, hy: floor, d: Math.abs(g.x - hx), mouth: [g.x - f * .1, (safe?.y0 ?? floor) + .84, .46], safe }; };

// ---- what the hero and the camera do, from the state alone

// The camera goes in until the picture is about 8.4 wide (a little more where the safe is farther off and can still be shown).
export function giftCamera(G, asp = 16 / 9) {
  const g = G.gift; if (!g) return null;
  const d = Math.abs(g.x - G.p.x), w = asp < 1 ? 4.9 : d <= 7.5 ? clamp(d + 4.6, 8.4, 11.6) : 8.4, z = Math.max(5.35, w / asp), off = d <= 7.5 ? clamp(w / 2 - 3.4, .9, 2.5) : .8;
  const follow = asp < 1 ? reach(G)[0] * .5 * span(g.t, AT.throw - .35, AT.throw) * (1 - span(g.t, AT.home + .05, LAND)) : 0; // an upright phone looks after the skull
  return { k: span(g.t, 0, .7) * (1 - span(g.t, END - 1.1, END)), x: G.p.x + g.f * off * clamp((asp - .6) / .8, 0, 1) + follow, y: G.p.y + z / 2 - .55, z };
}

// Is the way of the skull free of walls and ceilings?
const bez = (a, b, c, u) => [0, 1].map(i => mix(mix(a[i], b[i], u), mix(b[i], c[i], u), u));
const clear = (G, from, by, to) => ![.3, .45, .6, .75, .9, 1].some(u => { const [x, y] = bez(from, by, to, u); return (G.solids || []).some(s => !s.off && s.kind !== 'ledge' && x > s.x0 - .22 && x < s.x1 + .22 && y > s.y0 - .22 && y < s.y1 + .22); });
// Where the proof throw goes, from the worn skull: forward and up, over the safe if it comes to that; else another way.
function reach(G) {
  const f = G.gift.f, from = [G.p.x, G.p.y + HEAD];
  for (const [dx, dy] of [[2.7, 1.6], [1.9, 2.0], [.5, 2.2], [-2.3, 1.7]]) { const to = [from[0] + dx * f, from[1] + dy]; if (clear(G, from, [from[0], to[1] + .5], to)) return [dx * f, dy]; }
  return [0, 1.1];
}

// The skull, moved away from where it is worn: thrown on the new chain, hanging at its end, back, landed crooked, set straight.
// free: how much of that counts from where he stood upright and no longer from his neck, which leans and is jerked about.
export function giftSkull(G) {
  const g = G.gift; if (!g) return null;
  const t = g.t, f = g.f;
  if (t < AT.throw) { // he starts back; chin up as the ring stands
    const jerk = Math.sin(lin(t, 0, .45) * PI) * .2, up = span(t, AT.rise, AT.rise + .3) * (1 - span(t, AT.bind, AT.bind + .25));
    return jerk || up ? { dx: -f * .03 * up, dy: .035 * up, roll: f * (.3 * up + jerk) } : null;
  }
  if (t >= LAND) { const s = t - LAND, crook = 1 - span(s, .36, .72); return { dx: f * .05 * crook, dy: Math.abs(Math.sin(s * 17)) * .09 * Math.max(0, 1 - s * 3.2), roll: f * .6 * crook + Math.sin(s * 22) * .12 * Math.max(0, 1 - s * 2.5) }; }
  const [tx, ty] = reach(G);
  if (t < AT.taut) { const u = easeOut(lin(t, AT.throw, AT.taut), 2.2), [dx, dy] = bez([0, 0], [0, ty + .5], [tx, ty], u); return { dx, dy, roll: -f * TAU * u, free: span(t, AT.throw, AT.throw + .1) }; }
  const s = Math.min(t, AT.home) - AT.taut, hang = ease(Math.min(1, s * 2.2)), jolt = Math.exp(-s * 13) * Math.sin(s * 38) * .2, away = V.norm([tx, ty * .3, 0]);
  const at = [tx + away[0] * jolt + Math.sin(s * 6) * .07 * hang, ty + away[1] * jolt - .2 * hang], roll = f * Math.sin(s * 7) * .3 * Math.exp(-s);
  if (t < AT.home) return { dx: at[0], dy: at[1], roll, free: 1 };
  const u = lin(t, AT.home, LAND) ** 1.7;
  return { dx: at[0] * (1 - u), dy: at[1] * (1 - u) + Math.sin(u * PI) * .3, roll: mix(roll, f * (TAU + .6), u), free: 1 - ease(u) };
}

// Where the skull is drawn, from where it is worn.
export const giftSkullAt = (G, worn, gs) => V.add(gs.free ? V.mix(worn, [G.p.x + G.gift.f * .05, G.p.y + HEAD, worn[2]], gs.free) : worn, [gs.dx, gs.dy, 0]);

// Where his hands go (from the chest; near one first), how much of that counts, and how he stands: wide the feet, lean
// forward, drop into the knees.
export function giftPose(G, now = G.gift?.t) {
  const g = G.gift; if (!g) return null;
  const t = now;
  let at = [[.2, .06, .34], [.14, .02, -.34]], wide = 0, lean = 0, drop = 0;
  // Each pose flows out of the one before.
  const to = (from, secs, hands, legs, fwd, low = 0) => { const u = span(t, from, from + secs); if (u <= 0) return; at = at.map((h, i) => V.mix(h, hands[i], u)); wide = mix(wide, legs, u); lean = mix(lean, fwd, u); drop = mix(drop, low, u); };
  to(0, .16, [[.4, .12, .28], [.3, .2, -.3]], .6, -.24, .05); // he starts back, palms out
  to(AT.burst + .15, .35, [[.46, .08, .36], [-.04, .2, -.44]], .8, -.14, .03);
  to(AT.rise - .2, .2, [[.24, -.14, .36], [-.28, -.1, -.36]], .9, .1, .14); // down, to throw them up
  to(AT.rise, .24, [[-.42, .4, .4], [.5, .42, -.38]], 1, -.06, -.04);
  to(AT.crown - .09, .11, [[-.46, .56, .42], [.54, .6, -.4]], 1.15, -.13, -.05); // the fists high, one behind, one beyond: his face is free
  to(AT.bind, .3, [[.36, .24, .42], [-.36, .26, -.42]], 1, -.18, .02);
  to(AT.throw, .1, [[-.34, .2, .34], [-.44, .3, -.34]], .9, -.2, .08);
  to(AT.taut - .02, .08, [[-.48, .06, .32], [-.58, .18, -.32]], .7, .34, -.09); // jerked forward, onto his toes
  to(AT.home - .1, .22, [[.46, .18, .38], [-.48, .34, -.36]], .8, -.04, .02); // here it comes
  to(LAND - .02, .07, [[.48, .06, .42], [-.46, .1, -.42]], 1.25, .1, .28); // and squashes him
  to(LAND + .34, .16, [[.44, .44, .4], [-.33, .54, -.3]], .8, 0, .02); // both on the skull: at the cheek and behind
  // The breath of the held picture, the shudder as the chain goes in, the wobble after the landing and as he sets it straight.
  const hold = span(t, AT.crown, AT.crown + .3) * (1 - span(t, AT.bind, AT.bind + .2)), shake = Math.sin(t * 60) * .012 * span(t, AT.bind + .1, AT.bind + .2) * (1 - span(t, AT.throw - .1, AT.throw));
  const s = t - LAND, wob = s > 0 ? Math.exp(-s * 5) : 0, set = Math.sin(lin(t, LAND + .5, LAND + .8) * TAU) * .05;
  drop += wob * .16 * Math.cos(s * 19) - .05 * wob + Math.sin((t - AT.crown) * 3.2) * .008 * hold + shake;
  lean += wob * .16 * Math.sin(s * 15);
  at = at.map(h => [h[0] + set, h[1] - set + shake, h[2]]);
  if (g.f < 0) at = [[at[1][0], at[1][1], at[0][2]], [at[0][0], at[0][1], at[1][2]]]; // turned about, his first hand is the far one
  return { k: span(t, 0, .1) * (1 - span(t, END - .3, END)), at, wide, lean, drop };
}

// The scarf: blown up and back while the chain goes round him.
export function giftWind(G) {
  const g = G.gift; if (!g) return { wind: 0, lift: 0 };
  const k = span(g.t, AT.burst, AT.burst + .3) * (1 - span(g.t, AT.crown + .4, AT.bind));
  return { wind: g.f * (1.3 + Math.sin(g.t * 9) * .8) * k, lift: 8 * k }; // back from the safe, clear of his face
}

// ---- the chain

// The eruption's way: out of the safe, up to 3.4, over him and down behind him, round in front at his feet and up again.
const source = m => m.d > 7.5 ? [m.hx + m.f * 7.5, m.hy + 2.3, .4] : m.mouth;
function eruption(m) {
  const { hx, hy, f } = m, s = source(m);
  return spline([s, [s[0] - f * .35, hy + 2.2, .5], [mix(s[0], hx, .5), hy + 3.4, .15], [hx - f * .55, hy + 3.1, -.45], [hx - f * 1.55, hy + 1.9, -.45], [hx - f * 1.45, hy + .45, .05], [hx - f * .4, hy + .14, .7], [hx + f * .9, hy + .2, .55], [hx + f * 1.25, hy + .85, -.6], [hx + f * .25, hy + 1.2, -.75], [hx - f * .9, hy + .75, -.7]]);
}
// Beside it a second, shorter strand, lower and nearer the lens: it makes the stream thick and goes up into the ring.
const STRAND = 26;
function second(m) {
  const { hx, hy, f } = m, s = source(m);
  return spline([s, [s[0] - f * .7, hy + 1.5, .65], [mix(s[0], hx, .55), hy + 2.55, .55], [hx - f * .15, hy + 2.5, .3], [hx - f * 1.05, hy + 1.65, .25], [hx - f * 1.15, hy + .4, .5], [hx - f * .35, hy + .12, .85], [hx + f * .7, hy + .12, .9]]);
}
function spline(via) {
  const pts = [via[0]], len = [0];
  for (let k = 0; k + 1 < via.length; k++) {
    const [a, b, c, d] = [via[Math.max(0, k - 1)], via[k], via[k + 1], via[Math.min(via.length - 1, k + 2)]];
    for (let i = 1; i <= 8; i++) {
      const u = i / 8, p = [0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u)), q = pts.at(-1);
      len.push(len.at(-1) + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); pts.push(p);
    }
  }
  const total = len.at(-1);
  return { total, at: s => { let i = 1; while (i < len.length - 1 && len[i] < s) i++; return V.mix(pts[i - 1], pts[i], clamp((s - len[i - 1]) / (len[i] - len[i - 1] || 1), 0, 1)); } };
}

// The ring: link i of it at t. It turns as it grows, comes to rest at the crown, stands out once and is perfectly round.
function ringAt(i, t, m) {
  const turn = (1 - easeOut(lin(t, AT.rise, AT.crown), 3)), s = t - AT.crown, a = -PI / 2 + m.f * (i / LINKS * TAU) + m.f * 3.2 * turn;
  const r = RING * (.55 + .45 * easeOut(lin(t, AT.rise, AT.crown - .05), 2)) * (1 + (s > 0 ? .085 * Math.exp(-s * 11) * Math.cos(s * 34) : 0));
  return [m.hx + Math.cos(a) * r, m.hy + MID + Math.sin(a) * r, BACK];
}
// Where the ring goes: cut at his back, its upper half is reeled into the back of the skull and its lower half into the
// breastbone, each as one chain that winds in round after a curl, while what is left of the circle turns and closes in.
// The stump of his neck as he stands for the throw: he leans far into it, and the figure is turned a little to the camera.
const stump = (G, t, m) => { const q = giftPose(G, t), x = q.lean * q.k * 1.35 - .03; return [m.hx + m.f * x * .88, m.hy + 1 - q.drop * q.k, x * .48]; };
const ends = m => ({ nape: [m.hx - m.f * .1, m.hy + 1.2, -.34], chest: [m.hx + m.f * .12, m.hy + .8, .24] });
const CUT = RING * .9; // the way from where it goes into him out to the circle
function boundAt(i, t, m) {
  const a0 = i / LINKS * TAU - PI / 2; // ringAt's angle of this link, mirrored to f = 1
  const up = Math.sin(a0) >= 0, fromBack = ((up ? PI - a0 : a0 - PI) % TAU + TAU) % TAU; // 0 at his back, PI at the safe's side
  const u = lin(t, AT.bind, AT.bind + .46), s = CUT + fromBack * RING - (CUT + PI * RING + .1) * u ** 1.5;
  if (s < 0) return null;
  const { nape, chest } = ends(m), to = up ? nape : chest, r = RING * (1 - .42 * u), spin = u * 1.5, cy = m.hy + MID;
  const on = v => { const a = up ? PI - v - spin : PI + v + spin; return [m.hx + m.f * Math.cos(a) * r, cy + Math.sin(a) * r, BACK]; };
  if (s >= CUT) return on((s - CUT) / RING);
  const w = s / CUT, out = on(0), by = [m.hx - m.f * 1.0, to[1] + (up ? .75 : -.45)];
  return [...bez(to, by, out, w), mix(to[2], BACK, ease(clamp(w * (up ? 1.6 : 2.2) - (up ? 0 : .3), 0, 1)))];
}

// Every link of the moment at t: [{ i, p, u }] (u: the way it lies). Those of the throw are numbered from 100, from the skull on.
export function giftLinks(G, t, floor = G.p.y) {
  const g = G.gift, m = layout(G, floor), at = [];
  const sk = giftSkull({ gift: { ...g, t }, p: G.p, solids: G.solids }) || { dx: 0, dy: 0 }, skull = [m.hx + m.f * .05 + sk.dx, m.hy + HEAD + sk.dy, 0];
  const add = (i, p) => {
    if (!p) return;
    p[1] = Math.max(p[1], m.hy + .09);
    const s = m.safe; if (s && p[0] > s.x0 - .1 && p[0] < s.x1 + .1 && p[1] < s.y1 + .08 && p[2] > -.74 && p[2] < .46) p[2] = .46; // never through the safe
    if (Math.abs(p[0] - skull[0]) < .4 && Math.abs(p[1] - skull[1]) < .38 && p[2] > -.3) p[2] = -.34; // nor across his face
    at.push({ i, p });
  };
  if (t >= AT.burst && t < AT.bind) { // the eruption, whipping up into the ring
    const path = eruption(m), sp = Math.min(PITCH, path.total / LINKS), lead = path.total * (1 - (1 - lin(t, AT.burst, AT.rise)) ** 1.7);
    for (let i = 0; i < LINKS; i++) {
      const s = lead - i * sp, u = span(t, AT.rise + i * .0055, AT.rise + .56 + i * .0055);
      if (t < AT.rise && s < 0) continue;
      let p = null;
      if (u < 1) { // it rattles as it flies
        p = path.at(Math.max(0, s)); const w = Math.sin(s * 3.6 - t * 17) * .085 * Math.min(1, s) * (1 - u); p = [p[0] + w * .5, p[1] + w, p[2]];
      }
      if (u > 0) { const r = ringAt(i, t, m), out = V.norm([r[0] - m.hx, r[1] - m.hy - MID, 0]), bulge = Math.sin(u * PI) * .34; p = u < 1 ? V.add(V.mix(p, r, u), V.mul(out, bulge)) : r; }
      add(i, p);
    }
    const more = second(m), gap = Math.min(PITCH, more.total / STRAND), head = more.total * (1 - (1 - lin(t, AT.burst + .06, AT.rise)) ** 1.5);
    for (let j = 0; j < STRAND; j++) { // numbered from 50; each ends inside the ring's link of its own kind
      const s = head - j * gap, i = 2 * Math.floor(j * LINKS / STRAND / 2) + j % 2, u = span(t, AT.rise + i * .0055 + .06, AT.rise + .62 + i * .0055);
      if (s < 0 || u >= 1) continue;
      const w = Math.sin(s * 4.2 - t * 19 + 2) * .08 * Math.min(1, s) * (1 - u); let p = more.at(s); p = [p[0] + w * .5, p[1] + w, p[2]];
      add(50 + j, u > 0 ? V.mix(p, ringAt(i, t, m), u) : p);
    }
  } else if (t >= AT.bind && t < AT.bind + .5) for (let i = 0; i < LINKS; i++) add(i, boundAt(i, t, m));
  const neck = t >= AT.throw ? stump(G, t, m) : null;
  if (neck) { // one line from the neck to the skull, then slack round his neck that goes into the collar
    const end = [skull[0] - m.f * .1, skull[1] - .1, -.34], d = Math.hypot(end[0] - neck[0], end[1] - neck[1]);
    const tail = 1.5 * span(t, AT.home + .02, LAND) * (1 - lin(t, LAND + .2, END - .3)), long = t < LAND + .2 ? Math.max(d, tail) : tail, lay = tail > 0 ? span(t, LAND - .1, LAND + .1) : 0, sag = t < AT.taut ? .4 * (1 - lin(t, AT.throw, AT.taut)) : t < AT.home ? 0 : .18 * span(t, AT.home, AT.home + .1);
    for (let j = 0; j * PITCH < long + (t < AT.home ? .08 : -.08); j++) { // out and taut, the last one sits in his neck
      const s = j * PITCH, u = d > .01 ? Math.min(1, s / d) : 1, line = [mix(end[0], neck[0], u), mix(end[1], neck[1], u) - sag * Math.sin(u * PI), mix(end[2], neck[2], u)];
      const loop = [neck[0] - m.f * (.1 + .36 * Math.sin(Math.min(s, 1.5) * 2.1)), neck[1] - .5 * Math.sin(s * 1.35), -.34];
      add(100 + j, V.mix(line, loop, lay));
    }
  }
  at.forEach((l, n) => { const a = at[n - 1]?.i === l.i - 1 ? at[n - 1].p : l.p, b = at[n + 1]?.i === l.i + 1 ? at[n + 1].p : l.p, d = V.sub(b, a); l.u = V.len(d) > 1e-4 ? V.norm(d) : [1, 0, 0]; });
  return { links: at, skull, ...ends(m), ...(neck && { nape: neck }), m };
}

// ---- drawing

// A quaternion from the three axes of a turned frame.
function frameQ(x, y, z) {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}

// One link: every other one turned, so that holes and bars take turns. Cold iron with a bright edge; gold g runs over it.
function drawBig(c, A, p, u, i, g = 0, lit = 1) {
  let n = V.sub([0, 0, 1], V.mul(u, u[2])); n = V.len(n) > .1 ? V.norm(n) : [0, 1, 0];
  const side = V.cross(u, n), a = i % 2 ? 1.3 : .12, face = V.add(V.mul(n, Math.cos(a)), V.mul(side, Math.sin(a))), wide = V.cross(u, face);
  const iron = [mix(1.85, 3.4, g), mix(2.0, 2.3, g), mix(2.4, .7, g)];
  if (A.has('link')) c.late(A.ids.link, [...V.sub(p, V.mul(u, SIZE / 2)), 10, ...frameQ(wide, u, face), SIZE * 1.14, SIZE, SIZE * 1.55, 0, ...iron, (.46 + 1.5 * g) * lit]);
  else c.late(TOR, [...p, 4, ...frameQ(u, face, V.cross(u, face)), SIZE * .78, SIZE * .7, SIZE * .46, .16, .5, .5, .52, .2 * lit]);
  // The edge: a thin line of steel (amber where the gold is) on the side that faces the lens.
  const lift = V.mul(face, .068), edge = i % 2 ? .6 : 1;
  c.late(TOR, [...V.add(p, lift), 5, ...frameQ(u, face, V.cross(u, face)), SIZE * .92, SIZE * .34, SIZE * .54, .028, mix(.6, 1, g), mix(.72, .66, g), mix(.95, .16, g), mix(.26, 2.4, g) * edge * lit]);
}

export function createGiftShow(A) {
  let last = null, fallen = null, pending = false, glow = 0, time = 0, dim = 0;
  const card = createGiftCard(), reset = () => { last = fallen = null; pending = false; glow = dim = 0; card(null); };
  const dark = t => span(t, 0, .4) * (1 - span(t, END - 1, END - .05));
  function update(dt, G) {
    time += dt; glow = Math.max(0, glow - dt);
    if (fallen && (fallen.t += dt) > 1.1) fallen = null;
    if (!G.gift && last) { fallen = { ...last, t: 0 }; last = null; pending = !!G.keep.chain; } // done, or a key ended it; or the test mode went off and he has none
    dim = G.gift ? dark(G.gift.t) : fallen ? fallen.dark * Math.max(0, 1 - fallen.t / .35) : 0;
  }

  function events(G, fx) {
    let jolt = 0; const g = G.gift; if (!g) return 0;
    const f = g.f, x = G.p.x, y = G.p.y, m = layout(G), [mx, my] = m.mouth, puff = (px, py, pz, n, v, size, life) => fx.puff(px, py, pz, n, DUST, { v, size, life });
    for (const e of G.ev) if (e.type === 'gift') {
      if (e.k === 'klonk') { jolt = .22; puff(mx - f * .5, my + .4, .6, 7, 2, .26, .6); puff(g.x, y + .1, .7, 10, 2.4, .3, .7); fx.sparks(mx, my, 22, 5, GOLD); }
      else if (e.k === 'burst') { jolt = .26; fx.sparks(mx, my, 34, 8, GOLD); fx.sparks(mx, my + .2, 14, 5, [2.6, 2.5, 2.2]); puff(mx - f * .3, y + .1, .7, 8, 2, .3, .7); }
      else if (e.k === 'rise') for (let i = 0; i < 12; i++) puff(x + Math.cos(i / 12 * TAU) * .5, y + .08, .3 + Math.sin(i / 12 * TAU) * .3, 1, 1.6, .24, .6);
      else if (e.k === 'crown') { // the blow: dust in a ring at his feet, sparks off the whole circle
        jolt = .3; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; fx.puff(x + Math.cos(a) * .55, y + .09, .25 + Math.sin(a) * .5, 1, [.16, .12, .075], { v: 0, up: 0, dir: Math.cos(a) * 4.5, size: .3, life: .8, a: .5 }); }
        for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + .2; fx.sparks(x + Math.cos(a) * RING, y + MID + Math.sin(a) * RING, 3, 3.5, GOLD); }
      }
      else if (e.k === 'throw') { jolt = .08; fx.sparks(x + f * .1, y + 1.2, 16, 4.5, GOLD); }
      else if (e.k === 'taut') { jolt = .14; const s = giftSkull(G); fx.sparks(x + (s?.dx || 0), y + HEAD + (s?.dy || 0), 18, 4, [2.8, 2.6, 2]); puff(x + f * .25, y + .06, .3, 6, 1.6, .26, .5); }
    }
    if (Math.round(g.t * 60) === Math.round((LAND + 1 / 60) * 60)) { jolt = .2; fx.sparks(x, y + HEAD - .1, 12, 3.5, GOLD); for (const s of [-1, 1]) fx.puff(x + s * .3, y + .08, .35, 8, DUST, { v: .6, up: .4, dir: s * 2.6, size: .34, life: .7 }); }
    return jolt;
  }

  const star = (c, p, s, k, tone) => { if (k <= .02) return; for (const [turn, len] of [[0, 1], [PI / 2, .72], [PI / 4, .4], [-PI / 4, .4]]) c.late(BOX, [...p, 5, ...Q.axis(0, 0, 1, turn + .2), s * len * k, .022 * k, .022 * k, .008, ...tone, 4.5 * k]); };
  const streak = (S, a, b, wa, wb, ca, cb) => S.push(...a, wa, ...ca, 0, ...b, wb, ...cb, 0);

  // Night around them: black veils behind the safe and behind the pillars, and two in front at the sides. They go first
  // among the particles, so that every light that follows lies on top of them.
  function veil(c, hx, hy, k) {
    if (k <= .002) return;
    c.P.unshift(hx, hy + 2, -2.35, 70, 0, 0, 0, .55 * k, hx, hy + 2, -1.05, 70, 0, 0, 0, .64 * k, hx, hy - 3.3, 1.2, 4.8, 0, 0, 0, .7 * k, hx - 7.4, hy + 1.4, 1.5, 6.6, 0, 0, 0, .75 * k, hx + 7.6, hy + 1.4, 1.5, 6.4, 0, 0, 0, .75 * k);
  }

  function ring(G, c) { // the first ring the chain can hold on to
    const safe = G.L.SAFES[0], r = safe && G.L.RINGS?.filter(o => Math.abs(o.y - safe.y0) < 12 && o.x > safe.x1).sort((a, b) => a.x - b.x)[0]; if (!r) return;
    if (pending && c.cam && Math.abs(r.x - c.cam.x) < c.cam.z * .8 && Math.abs(r.y - c.cam.y) < c.cam.z * .6) { pending = false; glow = 2; }
    if (glow <= 0) return;
    const k = Math.min(1, glow * 2, (2 - glow) * 4) * (.82 + .18 * Math.sin(time * 7)), at = [r.x, r.y - .12, .05];
    c.late(TOR, [at[0], at[1] - .2, at[2] - .2, 5, ...Q.axis(1, 0, 0, PI / 2), .56, .34, .56, .07, 1, .74, .28, 2.6 * k]);
    star(c, [r.x + .2, r.y + .02, .2], .8, k, [1, .86, .5]);
    c.P.push(r.x, r.y - .3, .1, 1.9, .2 * k, .14 * k, .045 * k, 0); c.lights.push({ x: r.x, y: r.y - .3, z: .9, r: 4, c: V.mul([1.8, 1.25, .45], k), keep: true });
  }

  const keyLight = (c, x, y, f, k) => { if (k > .01) c.lights.push({ x: x + f * .7, y: y + 1.9, z: 1.9, r: 4.2, c: V.mul([1.2, .98, .68], k), keep: true }); };

  function draw(G, c) {
    ring(G, c);
    const g = G.gift, S = c.S || [];
    card(g ? g.t : null, AT.crown, AT.throw);
    if (fallen) { // the links drop, lie, and go one after the other; the night lifts
      veil(c, fallen.hx, fallen.floor, dim); keyLight(c, fallen.hx, fallen.floor, fallen.f, dim);
      for (const l of fallen.links) {
        if (fallen.t > .55 + (l.i % LINKS) / LINKS * .5) continue;
        const y = Math.max(fallen.floor + .07, l.p[1] - 9 * fallen.t * fallen.t * (.8 + .4 * hash(l.i)));
        drawBig(c, A, [l.p[0], y, l.p[2]], y > fallen.floor + .08 ? l.u : V.norm([l.u[0] || 1, 0, l.u[2]]), l.i, 0, Math.max(.3, 1 - fallen.t * 1.5));
      }
    }
    if (!g || G.p.ground === false) return;
    const t = clamp(g.t + ((c.a ?? 1) - 1) / 60, 0, END), { links, skull, chest, nape, m } = giftLinks(G, t), { hx, hy, f } = m, [mx, my] = m.mouth, k = dark(t), comp = 1 / (1 - .64 * k);
    veil(c, hx, hy, k); keyLight(c, hx, hy, f, k);
    const crown = t - AT.crown, shock = lin(t, AT.taut, AT.taut + .3), thrown = links.filter(l => l.i >= 100).length;
    for (const l of links) {
      let gold;
      if (l.i >= 100) { const at = 1 - (l.i - 100) / Math.max(1, thrown - 1); gold = shock > 0 && shock < 1 ? Math.max(0, 1 - Math.abs(at - shock) * 4.5) : t < AT.taut ? .15 : 0; } // the shock runs from the neck out
      else if (t < AT.rise) gold = .7 * Math.max(0, Math.cos(l.i * .5 - t * 21)) ** 6;
      else if (crown < 0) gold = Math.max(0, Math.cos(l.i / LINKS * TAU * 2 - t * 12)) ** 5; // it runs along the ring, link by link
      else if (t < AT.bind) gold = Math.max(Math.exp(-crown * 5), Math.max(0, 1 - Math.abs(l.i / LINKS - (t - AT.crown - .45) / .8) * 9)) * .9 + .12;
      else gold = .5;
      drawBig(c, A, l.p, l.u, l.i, gold);
      if (gold > .55) c.P.push(l.p[0], l.p[1], l.p[2] + .1, .3, .16 * gold, .1 * gold, .025 * gold, 0);
    }
    last = { links, floor: hy, hx, f, dark: k };

    // The door flies open: a shaft of gold falls out of the safe on him, and it boils with light while the chain comes.
    const out = span(t, 0, .12) * (1 - span(t, AT.rise, AT.rise + .5));
    if (out > 0) {
      const far = m.d > 7.5, from = far ? [hx + f * 7.5, hy + 2.3, .3] : [mx, my, .5], w = span(t, 0, .2);
      streak(S, from, [mix(from[0], hx - f * 1.5, w), mix(from[1], hy + .8, w), -.4], .25, 1.5, [.7 * out * comp, .46 * out * comp, .13 * out * comp], [0, 0, 0]);
      streak(S, from, [mix(from[0], hx - f * .9, w), mix(from[1], hy + .06, w), -.3], .14, .6, [.45 * out * comp, .3 * out * comp, .09 * out * comp], [0, 0, 0]);
      c.lights.push({ x: from[0] - f * 1.1, y: from[1] + .3, z: 1.4, r: 5.5, c: V.mul([1.15, .78, .27], out), keep: true });
      if (!far) c.P.push(mx, my, .6, 2.1 * (.9 + .1 * Math.sin(t * 17)), .1 * out, .063 * out, .018 * out, 0, mx, my, .65, .6, .55 * out, .39 * out, .125 * out, 0);
      for (let i = 0; i < 22; i++) { const u = (t * 1.5 + hash(i)) % 1, a = hash(i + 7) * TAU; c.P.push(from[0] + Math.cos(a) * u * 1.5 - f * u * .7, from[1] + Math.sin(a) * u * 1.1 + u * .3, .7, .06, (1 - u) * out, .7 * (1 - u) * out, .22 * (1 - u) * out, 0); }
    }
    // The crown: a warm flash behind him, rays like a saint's, and a glow that stays round the ring while it stands.
    if (crown > -.3 && t < AT.bind + .3) {
      const halo = span(t, AT.crown - .3, AT.crown) * (1 - span(t, AT.bind, AT.bind + .3)), flash = crown > -.02 ? span(crown, -.02, .03) * Math.exp(-Math.max(0, crown - .03) * 6) : 0, cy = hy + MID;
      c.P.push(hx, cy, BACK - .12, 2.8, .085 * halo, .05 * halo, .012 * halo, 0);
      if (flash > .01) c.P.push(hx, cy, BACK - .1, 3.3, .34 * flash, .23 * flash, .08 * flash, 0);
      if (crown >= 0) {
        const e = halo * (.3 + .7 * Math.exp(-crown * 3)), grow = easeOut(lin(crown, 0, .16), 3);
        for (let i = 0; i < 28; i++) {
          const a = i / 28 * TAU + .11 + crown * .05, long = (i % 2 ? .34 : .72) * (.85 + .3 * hash(i)) * grow * (.85 + .15 * Math.sin(t * 5 + i * 2.4)), r = RING + .28, ca = Math.cos(a), sa = Math.sin(a);
          streak(S, [hx + ca * r, cy + sa * r, BACK - .05], [hx + ca * (r + long), cy + sa * (r + long), BACK - .05], .05, .006, [1.9 * e * comp, 1.25 * e * comp, .4 * e * comp], [.35 * e * comp, .2 * e * comp, .05 * e * comp]);
        }
      }
      c.lights.push({ x: hx, y: cy + .3, z: -.1, r: 4.5, c: V.mul([1.5, 1.0, .34], halo * .45 + flash * .6), keep: true });
    }
    // The end of the spiral: a glint at both places where it holds.
    const hold = span(t, AT.throw - .14, AT.throw - .06) * (1 - span(t, AT.throw - .02, AT.throw + .05));
    if (hold > .02) for (const p of [[chest[0], chest[1], .45], [nape[0] - f * .14, nape[1], .3]]) { star(c, p, .42, hold, [1, .9, .6]); c.P.push(p[0], p[1], p[2], .36 * hold, .42 * hold, .28 * hold, .1 * hold, 0); }
    // The flying skull: light along its way, and the shock as the chain snaps straight.
    if (t >= AT.throw && t < AT.taut + .25) {
      const fly = 1 - lin(t, AT.taut, AT.taut + .15), before = giftLinks(G, Math.max(AT.throw, t - .08), hy).skull;
      const way = V.sub(before, skull), far = V.len(way), e = fly * span(far, .3, .7); // it starts behind him, not across his face
      if (e > .01) streak(S, [...V.add(skull, V.mul(way, .2 / far)).slice(0, 2), -.35], [before[0], before[1], -.35], .3, .04, [.5 * e * comp, .27 * e * comp, .08 * e * comp], [0, 0, 0]);
      const snap = span(t, AT.taut - .03, AT.taut + .01) * (1 - span(t, AT.taut + .05, AT.taut + .25));
      star(c, [skull[0], skull[1], .35], .9, snap, [.95, .97, 1]);
      if (shock > 0 && shock < 1) c.P.push(mix(nape[0], skull[0], shock), mix(nape[1], skull[1], shock), -.2, .3, .7, .5, .18, 0);
    }
  }

  return { reset, update, events, draw, hush: () => 1 - .62 * dim };
}
