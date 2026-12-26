// The Great Chicken Chase, three rounds. Nib runs as he did in Kopflos (keep, fast, slow, lure, react, dive, hold are its
// numbers). Level data: L.CHASE. G.chase is there only from the theft until the head is back. Who has the head is told by
// G.s.st === 'stolen'; its place is that of its thief, so its light goes with it. Nothing in here can hurt.
import { DT, GRAV, clamp, sgn, emit, rnd, move, floorAt, oneWay, hitBox } from './core.js';
import { slide } from './belt.js';
import { letGo } from './chain.js';

export const CHASE = {
  hen: { vx: 9, vy: 6, g: 24, life: 4 }, grab: .95, near: 5.5, far: 8, fast: 6.9, slow: 5, dash: 9, slip: 7, lure: 11, react: .35, dive: 6.4, hold: 1.5, freeze: 1.3,
  roll: 14,                                              // the head on the rail to the shelves
  hear: 5, own: 14, known: 8, find: .9, leave: 1.6, finds: 2, swap: 12, dust: 1.6, // round 2: how far the squeak carries, after how long the head laughs by itself, how long he can be told by his laugh
  ghost: { v: 7.4, near: 6, high: 3.6 },                 // round 3
  press: { warn: .7, out: 3, belt: 2.4, want: 5, flat: 1, help: 30, latest: 60, again: 1.6 }, gulp: 1.6, hand: 1,
};
const C = CHASE;
export const chasing = G => !!G.chase;
const own = (G, id) => G.keep.eggs.includes(id);
const note = (G, id, x, y) => { if (!own(G, id)) { G.keep.eggs.push(id); emit(G, 'egg', x, y, { id }); } };

const nibAt = (x, y, o) => ({ x, y, vx: 0, vy: 0, w: .3, h: 1.2, d: 1, n: 0, t: 0, inv: 1, ground: true, on: null, ...o });
// The start of a round, by walking into it (again: false) or after a death or a load at its checkpoint.
function round(G, r, again) {
  const p = G.p, L = G.L.CHASE, i = G.L.CHECK.findIndex(c => c.chase === r);
  const c = G.chase = { r, st: 'run', t: 0, hen: null, hens: [], nib: nibAt(p.x + (again ? 5 : 2.6), again ? p.y : p.y + 3) };
  letGo(G, true); G.s.st = 'stolen'; G.s.vx = G.s.vy = 0;
  if (r === 2) { c.st = 'hide'; c.finds = 0; c.at = -1; c.spot = pickSpot(G, p.x); c.known = 0; c.nib.st = 'hid'; }
  if (r === 3) { c.ghost = { x: p.x + 4, y: p.y + C.ghost.high, d: 1 }; c.press = { t: 0, on: false }; Object.assign(c.nib, { x: p.x - 1.5, y: p.y }); }
  if (!again) { p.freeze = C.freeze; p.vx = 0; }
  light(G, i);
  emit(G, 'steal', c.nib.x, c.nib.y, { r, again: !!again });
  gates(G); place(G);
}
// A checkpoint of the chase, lit by it alone. As in sim.js, one lit for real ends what the test mode left in G.held.
function light(G, i) { const p = G.p; if (G.check >= i) return; G.check = i; if (!G.god) delete G.held; p.armour = Math.max(1, p.armour); emit(G, 'check', p.x, p.y, { i }); }
// Another shelf, not near x.
function pickSpot(G, x) { const far = G.L.CHASE.spots.map((s, i) => i).filter(i => Math.abs(G.L.CHASE.spots[i].x - x) > 7); return far[Math.floor(rnd(G) * far.length)]; }

// Called by reset(): a checkpoint of the chase starts its round again, with the chicken in hand; any other place has none.
export function chaseReset(G) {
  if (!G.L.CHASE) return;
  delete G.chase; const r = G.L.CHECK[G.check].chase, last = G.L.CHECK.findIndex(c => c.chase === 'over');
  // Who begins behind it has it behind him.
  if (G.check >= last) for (const id of ['hen', 'chase', 'hen-1']) if (!own(G, id)) G.keep.eggs.push(id);
  if (r && !own(G, 'chase')) { if (!own(G, 'hen')) G.keep.eggs.push('hen'); round(G, r, true); } else gates(G);
}

// The gates of the chase: shut: [round, part][] in which it is down; it only ever shuts behind him or before him, never on him.
export function gates(G) {
  const c = G.chase, over = own(G, 'chase');
  for (const g of G.solids) if (g.chase) g.off = over || !g.chase.includes(c ? c.r + (c.open ? .5 : 0) : 0);
}

// X while the head is away.
export function toss(G, press) {
  const p = G.p, c = G.chase;
  if (!press || !c || c.hen || p.freeze || p.build > 0 || c.st === 'end') return;
  p.thr = .28; c.thrown = true; c.hen = { x: p.x, y: p.y + 1, vx: p.f * C.hen.vx + p.vx * .5, vy: C.hen.vy, w: .2, h: .3, t: 0, held: 0 }; emit(G, 'hen', p.x, p.y + 1);
}
function hen(G, c) {
  const h = c.hen; if (!h) return;
  h.t += DT; h.vy -= C.hen.g * DT; const { vx, vy } = h;
  if (move(G, h, DT)) h.vx = -vx * .4;
  if (h.ground) { h.vx *= .8; slide(G, h, h.on?.belt); if (vy < -4) { h.vy = -vy * .4; emit(G, 'squeak', h.x, h.y); } }
  if (h.t > C.hen.life || h.y < G.L.deathY) c.hen = null;
}

// Does a runner have to jump here?
function ahead(G, b, dir) {
  if (floorAt(G, b.x + dir * .75, b.y) < b.y - 1.2) return true;
  return G.solids.some(s => !s.off && !oneWay(s) && s.kind !== 'void' && b.x + dir * .95 > s.x0 && b.x + dir * .95 < s.x1 && s.y1 > b.y + .2 && s.y1 < b.y + 2.1 && s.y0 < b.y + 1);
}
function runs(G, n, v) {
  if (n.ground && n.on?.belt) slide(G, n, n.on.belt);
  n.vx = n.d * v; n.vy -= GRAV * DT;
  if (n.ground && v && ahead(G, n, n.d)) n.vy = 13.2;
  if (!v && n.ground && n.t % .5 < DT) n.vy = 4;
  move(G, n, DT);
}

function round1(G, c) {
  const n = c.nib, p = G.p, L = G.L.CHASE, h = c.hen, dx = n.x - p.x; let v = 0;
  if (c.st === 'roll') { // the head on the rail, Nib and he behind it
    G.s.x = Math.min(L.pipe.x, G.s.x + C.roll * DT); G.s.y += (L.pipe.y - G.s.y) * Math.min(1, 6 * DT);
    if (G.s.x >= L.pipe.x && !c.open) { c.open = true; gates(G); emit(G, 'pipe', L.pipe.x, L.pipe.y); }
    n.d = 1; runs(G, n, n.x < L.pipe.x + 6 ? 9 : 0);
    if (c.open && p.x > L.enter[2] && p.ground) round(G, 2);
    return;
  }
  if (p.freeze > .3) v = 0;
  else if (h && h.t > C.react && Math.abs(h.x - n.x) < C.lure && n.inv <= 0) {
    n.d = sgn(h.x - n.x); v = Math.abs(h.x - n.x) > .4 ? C.dive : 0;
    if (!v && (h.held += DT) > C.hold) { c.hen = null; n.inv = .8; emit(G, 'squeak', n.x, n.y + 1); }
  } else if (c.past) { // slips past him, out of reach, and runs on a little
    n.d = c.past; v = C.dash; n.inv = .2; if (dx * c.past > C.slip || n.x > L.end && c.past > 0) c.past = 0;
  } else if (!c.thrown && (dx < 0 ? -dx < C.near : n.x > L.end && dx < C.near / 2)) { c.past = -sgn(dx); n.inv = .2; emit(G, 'slip', n.x, n.y + 1); }
  else if (!c.thrown && dx < 0) n.d = 1;
  else { n.d = 1; v = n.inv > 0 ? C.dash : dx < C.near ? C.fast : dx < C.far ? C.slow : 0; if (!v) n.d = -1; }
  if (n.x > L.end && n.d > 0) v = 0; // cornered: only who has thrown a chicken has him there
  runs(G, n, v);
  if (!p.freeze && c.thrown && n.inv <= 0 && Math.abs(dx) < C.grab && Math.abs(n.y - p.y) < 1.4) {
    n.n++; c.hen = null; const last = n.n >= 3 || n.x > L.end - 1;
    emit(G, 'catch', n.x, n.y + 1, { r: 1, n: n.n, last });
    if (last) { c.st = 'roll'; n.inv = 9; G.s.y = n.y + 1.55; } else { n.inv = 1.1; n.vy = 9; }
  }
}

// The place he stands at, from arriving (find) to leaving (leave): one visit.
function visit(G, c) {
  const p = G.p, S = G.L.CHASE.spots, o = S[c.at];
  if (o && (Math.abs(p.x - o.x) > C.leave || p.ground && Math.abs(p.y - o.y) > .6)) c.at = -1;
  const i = p.ground ? S.findIndex(s => Math.abs(p.x - s.x) < C.find && Math.abs(p.y - s.y) < .6) : -1;
  if (i < 0 || i === c.at) return false;
  c.at = i; return true;
}
// A squeak near the real one makes the head laugh. The right place counts whenever he touches it, also by luck; any other one
// sniggers, once a visit. Known for a while and not taken, he slips off to another shelf.
function round2(G, c) {
  const p = G.p, L = G.L.CHASE, n = c.nib, at = L.spots[c.spot], came = visit(G, c);
  if (c.st === 'end') { if (p.freeze <= 0 && c.t > C.dust) { c.open = true; gates(G); if (p.x > L.enter[3] && p.ground) round(G, 3); } return; }
  if (c.st === 'dash') { // behind the shelves, in plain sight
    const dx = at.x - n.x, dy = at.y - n.y, d = Math.hypot(dx, dy), v = C.swap * DT;
    if (d <= v) { n.x = at.x; n.y = at.y; c.st = 'hide'; c.known = 0; emit(G, 'hide', n.x, n.y); } else { n.x += dx / d * v; n.y += dy / d * v; }
    return;
  }
  n.x = at.x; n.y = at.y;
  c.still = c.known ? 0 : (c.still ?? 0) + DT;
  if (c.still > C.own || G.ev.some(e => e.type === 'squeak' && Math.hypot(e.x - at.x, e.y - at.y) < C.hear)) { if (!c.known) emit(G, 'laugh', at.x, at.y + 1, { i: c.spot }); c.known = C.known; }
  if (p.ground && Math.abs(p.x - at.x) < C.find && Math.abs(p.y - at.y) < .6) {
    c.finds++; c.hen = null; emit(G, 'catch', at.x, at.y + 1, { r: 2, n: c.finds, last: c.finds >= C.finds });
    if (c.finds >= C.finds) { c.st = 'end'; c.t = 0; p.freeze = C.freeze; p.vx = 0; emit(G, 'spook', at.x, at.y + 1); c.ghost = { x: at.x, y: at.y + 2, d: 1 }; } else away(G, c, at);
    return;
  }
  if (came && c.at !== c.spot) emit(G, 'snigger', L.spots[c.at].x, L.spots[c.at].y + 1, { i: c.at });
  if (c.known > 0 && (c.known -= DT) <= 0) away(G, c, at);
}
function away(G, c, at) { c.spot = pickSpot(G, at.x); c.st = 'dash'; c.known = c.still = 0; emit(G, 'dash', at.x, at.y); }

// The ghost keeps ahead as far as the press room; there only a parade of chickens gets him. Nib runs along at the hero's side.
function round3(G, c) {
  const p = G.p, L = G.L.CHASE, n = c.nib, g = c.ghost, P = C.press, k = c.press;
  if (c.st === 'gulp') {
    const to = L.chute.x - g.x, v = Math.max(9, Math.abs(to) * 3) * DT; g.x += clamp(to, -v, v); g.y += (L.chute.y + .6 - g.y) * Math.min(1, 3 * DT);
    if (c.t > C.gulp) { c.st = 'hand'; c.t = 0; emit(G, 'gulp', L.chute.x, L.chute.y); c.ghost = null; n.x = clamp(L.chute.x - 1.2, p.x - 14, p.x + 14); n.y = Math.max(floorAt(G, n.x, L.chute.y + 1.5), L.chute.y - 2); n.vy = 8; n.has = true; }
  } else if (c.st === 'hand') { // Nib brings it, the wrong way round
    const dx = p.x - n.x; n.d = sgn(dx); runs(G, n, Math.abs(dx) > 1 ? C.fast : 0);
    if (c.t > .6 && Math.abs(dx) < 1.6 && Math.abs(n.y - p.y) < 1.5 || c.t > 5) return end(G, n);
  } else {
    const far = g.x - p.x, to = L.hover; g.d = 1;
    if (g.x < to.x) g.x = Math.min(to.x, g.x + (far < C.ghost.near ? C.ghost.v : far < 9 ? C.slow : 0) * DT); else g.x = to.x;
    g.y += (p.freeze > .3 || g.x < to.x ? floorAt(G, g.x, p.y + 3) + C.ghost.high - g.y : to.y - Math.min(1.4, c.hens.length * .35) - g.y) * Math.min(1, 3 * DT);
    n.d = sgn(p.x - 1.4 * p.f - n.x); const off = Math.abs(p.x - 1.4 * p.f - n.x); runs(G, n, p.freeze > .3 || off < .4 ? 0 : off > 3 ? 8 : C.dive);
    if (n.y < p.y - 9) { n.x = p.x; n.y = p.y; }
  }
  // So long without a stamp, from the start of the round and wherever he stands: Nib throws one in, and soon one more (two make
  // the parade). A stamp of his own starts the time again, but P.latest after the start or his own last help Nib throws all
  // the same: else a chicken now and then, each too late for the one before, would keep the help away for good.
  if (c.st === 'run' && !k.on && !(p.freeze > 0) && ((k.idle = (k.idle ?? 0) + DT) > P.help || c.t - (k.helped ?? 0) > P.latest)) { k.nib = !k.nib; Object.assign(k, { on: true, t: 0, hen: true, helped: c.t, idle: k.nib ? P.help - P.again : 0 }); emit(G, 'press', L.press.x0, L.press.y, { nib: true }); }
  // The press: a chicken on the feed belt goes in, three come out and one is his again.
  if (k.on) { k.t += DT; if (k.t >= P.warn) { k.on = false; const m = { x0: L.press.x0, x1: L.press.x1 };
    emit(G, 'stamp', (m.x0 + m.x1) / 2, L.press.y, { hen: k.hen });
    if (k.hen) { for (let i = 0; i < P.out; i++) c.hens.push({ x: m.x1 + .4 + i * .7, y: L.press.y, t: i * .13 }); if (c.hen && c.hen.x > m.x0 - .5 && c.hen.x < m.x1 + .5) c.hen = null; }
    if (p.x > m.x0 && p.x < m.x1 && p.y < L.press.y + 1) { p.freeze = P.flat; p.vx = 0; p.flat = P.flat; emit(G, 'flat', p.x, p.y); } } }
  else if (c.st === 'run') { const h = c.hen, inside = h && h.x > L.press.x0 && h.x < L.press.x1 && h.y < L.press.y + 1; if (inside) { k.on = true; k.t = 0; k.hen = true; k.idle = 0; k.nib = false; emit(G, 'press', h.x, h.y); } }
  if (k.on && k.hen && c.hen && c.hen.x > L.press.x0 - .1 && c.hen.x < L.press.x1 + .1) { c.hen.x = (L.press.x0 + L.press.x1) / 2; c.hen.vx = 0; c.hen.t = 0; }
  if (p.flat > 0) p.flat -= DT;
  for (const h of c.hens) { h.x += P.belt * DT; h.t += DT; if (h.t % .4 < DT) emit(G, 'squeak', h.x, h.y, { soft: true }); }
  c.hens = c.hens.filter(h => h.x < L.chute.x);
  if (c.st === 'run' && c.hens.length >= P.want) { c.st = 'gulp'; c.t = 0; emit(G, 'lured', g.x, g.y); }
}
// The head comes home the wrong way round (G.s.turned until the next throw, for the picture), and he keeps one chicken.
function end(G, n) {
  const i = G.L.CHECK.findIndex(c => c.chase === 'over'), p = G.p;
  G.s.st = 'back'; G.s.idle = 0; G.s.turned = true; delete p.flat; delete G.chase;
  note(G, 'chase', n.x, n.y); note(G, 'hen-1', p.x, p.y); emit(G, 'gothead', p.x, p.y + 1.3);
  light(G, i);
  gates(G);
}
// The head is where its thief is.
function place(G) {
  const c = G.chase, s = G.s; if (!c || (c.r === 1 && c.st === 'roll')) return;
  const o = c.ghost ?? c.nib; s.x = o.x; s.y = o.y + (c.ghost ? .3 : c.r === 2 && c.st === 'hide' ? .75 : 1.55); s.a = 0; s.vx = s.vy = 0;
}

// Once per tick, after the hero.
export function chase(G) {
  const L = G.L.CHASE, p = G.p, c = G.chase;
  if (!L || p.dead || G.phase !== 'play') return;
  if (!c) {
    if (own(G, 'chase')) return;
    // Taken by walking past it, from there on the way is his.
    if (!own(G, 'hen')) { if (Math.abs(p.x - L.hen.x) < 1 && p.y > L.hen.y - .5 && p.y < L.hen.y + 3) { G.keep.eggs.push('hen'); emit(G, 'egg', L.hen.x, L.hen.y, { id: 'hen' }); gates(G); } return; }
    if (p.x > L.enter[1] && p.ground) round(G, 1);
    return;
  }
  c.t += DT; c.nib.t += DT; if (c.nib.inv > 0) c.nib.inv -= DT;
  hen(G, c);
  if (c.r === 1) round1(G, c); else if (c.r === 2) round2(G, c); else round3(G, c);
  if (G.chase) place(G);
}
