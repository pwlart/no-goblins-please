// The dark below the cemetery. G.below is there only while he is down (level.BELOW: the stretches), so that whoever never
// falls leaves no trace of it. Same law as sim.js: no DOM, no clock, no Math.random, and nothing here draws from G.r.
import { DT, GRAV, clamp, sgn, emit, hitBox, move, oneWay } from './core.js';
import { letGo } from './chain.js';

export const LOOK = { rate: 4, angle: .6, cos: .8, reach: 9, dim: 3, near: 1.3, wet: 3.5, candle: 3.2 };
// Ghost stones: they carry from the moment the sunken head lies `deep` under the surface, and `fade` s longer than it does.
// A porter opens to whoever looks up into his eyes: the middle of the beam, tilted upwards, near, for `time` s, with the head
// on the neck. Level never does, or the head passing his face in a jump would.
export const GHOST = { deep: .9, fade: .9 }, GAZE = { cos: .95, reach: 3.2, time: .5 };
export const SHUN = { v: 2.4, wake: .6 }, RAT = { v: 3.4, flee: 5, wake: .6, drag: 1.3, hold: 2 }, JELLY = { v: .55, hp: 3 }, MIMIC = { near: 1.6, wind: .6, bite: .35, shut: 1.4 };
export const SLUICE = { warn: .6 }, RINSE = .9;
const has = (G, id) => G.keep.eggs.includes(id);
// The vault under the tower, not everything that lies as deep.
export const inVault = (L, o) => !!L.MARKS.vault && o.y < L.MARKS.vault.y && o.x > L.MARKS.vault.x - 13;
export const stretchAt = (L, p) => L.BELOW.find(b => p.x > b.x0 && p.x < b.x1 && p.y < b.y1 && p.y > b.y0) ?? null;
const waterAt = (G, x, y) => G.L.WATERS.find(w => x > w.x0 && x < w.x1 && y < w.y && y > w.bed - .5);
const zone = (G, x, y) => G.L.DRAUGHTS.some(d => x > d.x0 && x < d.x1 && y > d.y0 && y < d.y1);

// Where the light comes from and where it points: the one place both the rules and the picture ask.
export function beam(G) {
  const p = G.p, s = G.s, home = s.st === 'home', a = home ? (G.below?.look ?? 0) * LOOK.angle : -.15, f = home ? p.f : s.f || p.f;
  const x = home ? p.x : s.x, y = home ? p.y + 1.3 : s.y;
  if (!home && s.wet) return { x, y, dx: 0, dy: 1, reach: LOOK.reach, wet: true }; // from the bed it shines straight up
  return { x, y, dx: f * Math.cos(a), dy: Math.sin(a), reach: zone(G, x, y) ? LOOK.dim : LOOK.reach, wet: false };
}
const free = (G, a, b, but) => !G.solids.some(o => {
  if (o.off || o.kind === 'ledge' || but && o.door === but) return false; let from = 0, to = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, o.x0, o.x1], [a.y, b.y - a.y, o.y0, o.y1]]) {
    if (!d) { if (p <= lo || p >= hi) return false; continue; }
    const u = (lo - p) / d, v = (hi - p) / d; from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v));
  }
  return from < to;
});
export function lit(G, e) {
  const o = { x: e.x, y: e.y + e.h * .6 }, b = beam(G), dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1;
  if ((d < LOOK.near || b.wet && d < LOOK.wet || d < b.reach && (dx * b.dx + dy * b.dy) / d > LOOK.cos) && free(G, b, o)) return true;
  return G.en.some(c => c.live && c.k === 'candle' && Math.hypot(c.x - o.x, c.y - e.y) < LOOK.candle && free(G, { x: c.x, y: c.y + 1 }, o));
}

const foe = (o, i) => ({ k: o.k, x: o.x, y: o.y, hx: o.x, hy: o.y, vx: 0, vy: 0, d: o.d ?? (i % 2 ? 1 : -1), t: 0, st: 0, hp: o.k === 'jelly' ? JELLY.hp : 1, live: true, stun: 0,
  w: o.k === 'jelly' ? .9 : .42, h: { beetle: .7, rat: .5, jelly: 1.6, mimic: 1 }[o.k] ?? 1.2, deep: true, ...(MINDS[o.k] && { low: true, wake: 0 }), ...(o.range && { range: o.range }) });

// Down he comes or up he goes; the look; the black water; the sluice.
export function below(G, inp) {
  const p = G.p, s = G.s, L = G.L, was0 = G.below && L.BELOW.find(b => b.id === G.below.id && p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1 + 1), b = p.dead ? null : was0 || stretchAt(L, p); // a unit of play at the rim: he hops up the boards
  if (!b) { if (G.below && !p.dead) { G.en = G.en.filter(e => !e.deep); delete G.below; delete s.wet; delete s.f; delete s.in; emit(G, 'below', p.x, p.y, { in: false }); } return; }
  if (G.below?.id !== b.id) { G.en = G.en.filter(e => !e.deep); G.below = { id: b.id, look: 0, open: 0 }; G.en.push(...b.foes.map(foe)); emit(G, 'below', p.x, p.y, { in: true, id: b.id }); }
  const want = p.build > 0 || s.st !== 'home' ? 0 : (inp.u ? 1 : 0) - (inp.d ? 1 : 0), g = G.below;
  g.look += clamp(want - g.look, -LOOK.rate * DT, LOOK.rate * DT);
  if (s.st === 'home') { delete s.wet; delete s.in; }
  const w = waterAt(G, p.x, p.y + .4);
  if (w?.back && p.build <= 0) { // black water carries the body back to its bank
    if (s.st === 'bite') { letGo(G); p.fling = false; p.slip = 0; } // a head that bites comes home too
    Object.assign(p, { x: w.back.x, y: w.back.y, base: w.back.y, vx: 0, vy: 0, ground: true, on: null, coyote: 0, buf: 0, build: RINSE, inv: 1.2 }); if (s.st === 'fly') { s.st = 'back'; s.idle = 0; } emit(G, 'rinse', p.x, p.y, { n: g.rinsed = (g.rinsed || 0) + 1 });
  }
  if (b.ghosts) { // the head on the bed lights the whole pool, and in that light the stones are there
    const h = b.ghosts, on = s.st === 'fly' && s.wet && s.x > h.x0 && s.x < h.x1 && s.y < h.y - GHOST.deep, old = g.glow || 0; g.glow = on ? GHOST.fade : Math.max(0, old - DT);
    if (!old !== !g.glow) emit(G, 'ghosts', (h.x0 + h.x1) / 2, h.y, { on: g.glow > 0 }); else if (old === GHOST.fade && !on) emit(G, 'fading', p.x, p.y);
  }
  if (b.gaze && !has(G, b.gaze.id)) {
    const o = b.gaze, m = beam(G), dx = o.x - m.x, dy = o.y - m.y, d = Math.hypot(dx, dy) || 1, met = s.st === 'home' && g.look > 0 && d < GAZE.reach && (dx * m.dx + dy * m.dy) / d > GAZE.cos && free(G, m, o, o.id);
    g.gaze = met ? (g.gaze || 0) + DT : 0; if (g.gaze > GAZE.time) { G.keep.eggs.push(o.id); emit(G, 'egg', o.x, o.y, { id: o.id }); }
  }
  const sl = b.sluice;
  if (sl) { const on = s.st === 'fly' && s.wet && s.x > sl.x0 && s.x < sl.x1 && s.y < sl.y; const was = g.open; g.open = on ? SLUICE.warn : Math.max(0, g.open - DT); if (!was !== !g.open) emit(G, 'gate', sl.gate, p.y, { open: !!g.open }); }
}
// Under a low ceiling a throw in the jump would begin inside the masonry, and move() would put the head out at its far end.
export function duck(G) { const s = G.s; for (const o of G.solids) if (!o.off && !oneWay(o) && o.y0 >= G.p.y + G.p.h - .01 && s.x + s.r > o.x0 && s.x - s.r < o.x1 && s.y + s.r > o.y0 && s.y < o.y0 + 1) s.y = o.y0 - s.r - .02; }
// The thrown head in water: it sinks, drifts with the current and lies there and shines. True: it does not come by itself.
export function soak(G) {
  const s = G.s, w = waterAt(G, s.x, s.y); if (!G.below) return false;
  if (w) { if (!s.wet) emit(G, 'splash', s.x, w.y); s.wet = true; s.vx += clamp((w.flow || 0) - s.vx, -22 * DT, 22 * DT); s.vy = Math.max(s.vy, -2.2); }
  return !!(s.wet || s.in);
}

// Nobody stirs for one on the other deck.
const far = (G, e) => Math.abs(G.p.y - e.y) > 3 || Math.abs(G.p.x - e.x) > 11;
const MINDS = {
  // Lit it is a figure of stone; out of the light it takes a moment and comes for the body.
  shun(G, e) {
    const p = G.p; if (far(G, e)) { e.wake = 0; e.vx = 0; return false; }
    if (lit(G, e)) { e.wake = 0; e.vx = 0; return false; }
    if ((e.wake += DT) < SHUN.wake) { if (e.wake <= DT * 1.5) emit(G, 'stir', e.x, e.y, { k: 'shun' }); return false; }
    go(G, e, Math.abs(p.x - e.x) > .15 ? sgn(p.x - e.x) * SHUN.v : 0); return true;
  },
  // It runs from the light and wants what lies about: a head, else his ankles.
  rat(G, e) {
    if (far(G, e)) { e.wake = 0; return false; }
    const p = G.p, s = G.s, out = s.st === 'fly' && Math.abs(s.y - e.y) < 1.2 && !s.wet && !s.in, lies = out && s.idle > .3 && Math.abs(s.vx) < 2, b = beam(G);
    if (!lies) e.has = 0;
    if (lit(G, e) && !e.has && !(out && (e.x - s.x) * b.dx < 0)) { e.wake = 0; go(G, e, sgn(e.x - b.x) * RAT.flee); return false; }
    if (lies && Math.abs(e.x - s.x) < .6) { e.has = (e.has || 0) + DT; const d = sgn(e.hx - e.x); go(G, e, d * RAT.drag); s.x = e.x; s.vx = 0; if (e.has < RAT.hold) s.idle = Math.min(s.idle, .9); return false; }
    if ((e.wake += DT) < RAT.wake) { if (e.wake <= DT * 1.5) emit(G, 'stir', e.x, e.y, { k: 'rat' }); go(G, e, 0); return false; }
    const at = out ? s.x : p.x; go(G, e, Math.abs(at - e.x) > .2 ? sgn(at - e.x) * RAT.v : 0); return true;
  },
  // It fills the passage. A head thrown in sticks and lights it up; called back it takes a piece along.
  jelly(G, e) {
    const s = G.s, p = G.p; if (s.in === e.hx) { if (s.st === 'back') { delete s.in; e.hp--; emit(G, 'tear', e.x, e.y, { hp: e.hp }); if (e.hp <= 0) { e.live = false; emit(G, 'kill', e.x, e.y + .8, { k: 'jelly', dir: sgn(s.vx) }); return false; } } else Object.assign(s, { x: e.x, y: e.y + .8, vx: 0, vy: 0 }); }
    e.w = .4 + .5 * e.hp / JELLY.hp; e.h = .7 + .9 * e.hp / JELLY.hp; go(G, e, Math.abs(p.x - e.x) < 9 ? sgn(p.x - e.x) * JELLY.v : 0); return true;
  },
  // It stands like an offering box until he is near. Open it can be killed, shut it is a box.
  mimic(G, e) {
    const p = G.p, d = Math.abs(p.x - e.x); e.wake += DT; const to = n => { e.st = n; e.wake = 0; emit(G, 'mimic', e.x, e.y, { st: n }); };
    if (e.st === 0) { if (d < MIMIC.near && Math.abs(p.y - e.y) < 1) to(1); } else if (e.st === 1) { if (e.wake > MIMIC.wind) to(2); } else if (e.st === 2) { if (e.wake > MIMIC.bite) to(3); } else if (e.wake > MIMIC.shut) to(0);
    e.w = e.st === 2 ? 1.1 : .42; return e.st === 2;
  },
};
function go(G, e, v) { e.vx = v; e.vy = Math.max(-20, e.vy - GRAV * DT); const x = e.x, y = e.y; move(G, e, DT); if (e.range) e.x = clamp(e.x, ...e.range); if (e.y < y - .5) { e.x = x; e.y = y; e.vy = 0; } if (v) e.d = sgn(v); }
// Returns true if he is touched.
export function think(G, e) { const p = G.p; return MINDS[e.k](G, e) && e.live && hitBox(p, e.x - e.w, e.x + e.w, e.y + .08, e.y + e.h * .85); }
// The head has met one of them. True: dealt with; false: it dies like any other.
export function met(G, e) {
  const s = G.s;
  if (e.k === 'rat') return false;
  if (e.k === 'jelly') { if (s.st === 'fly' && !s.in) { s.in = e.hx; s.vx = s.vy = 0; emit(G, 'stick', s.x, s.y); } return true; }
  if (e.k === 'mimic' && e.st) return false;
  if (s.st === 'fly' && Math.sign(s.vx) === Math.sign(e.x - s.x)) { s.vx *= -.35; emit(G, 'knock', s.x, s.y, { v: 6 }); }
  return true;
}
