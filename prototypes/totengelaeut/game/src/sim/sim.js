// The rules. No DOM, no clock, no Math.random and nothing hidden outside G: the same inputs always give the
// same run. Throw, roll and recall are Kopflos' numbers (test/feel.test.mjs holds them to it).
// What outlives a death is in G.keep, the area in G.L (levels/).
import { DT, GRAV, RUN, JUMP, SKULL_GRAV, THROWS, clamp, sgn, emit, rnd, oneWay, hitBox, move, floorAt } from './core.js';
import { levelOf, LIFT } from './levels/index.js';
import { newKeep, needsChain, giveBack } from './keep.js';
import { letGo, bite, biting, draw, foothold, hold, squeeze, again, pump, leap, chain, CHAIN } from './chain.js';
import { grip, GAME } from './grip.js';
import { rig, drop, loaded } from './pull.js';
import { newDrill, restart, drill } from './drill.js';
import { kick, boot, bootOn, dazed } from './boot.js';
import { collect, safeSolids, safeAt, boxAt, rubble, iron, smash, broke, shoved, layers, ungild, mend } from './collect.js';
import { eggs, eggAt } from './eggs.js';
import { secrets, forgetHalf } from './secrets.js';
import { flats, forgetFlat } from './flats.js';
import { gutterAt } from './deep.js';
import { gifted } from './gift.js';
import { struck } from './bill.js';
import { doorHolds } from './office.js';
import { belts, slide } from './belt.js';
import { wheels, teeth, hang } from './wheel.js';
import { polish, hitPolisher, line, polisher } from './polisher.js';
import { chase, chaseReset, toss } from './chase.js';
import { tacker, nails, startle } from './tacker.js';
import { stall, wareAt } from './stall.js';
import { hearse, unhitch } from './hearse.js';
import { splint, summon, onHer } from './splint.js';
import { below, duck, soak, think, met, inVault } from './below.js';

export { DT, GRAV, RUN, JUMP, SKULL_GRAV, THROWS, floorAt };

// The bell runs out about this long after it is struck. Then the game goes on, and it ends at MARKS.exit; an area
// without an exit ends right there.
const TOLL = 9;
// So long he holds Up at a coffin post before it takes him.
const BOARD = .35;
// What he loses a second of the speed a swing gave him.
const COAST = 6;

// area: an id in LEVELS or a level itself. grip: how the chain is held (grip.js); whoever likes may set G.grip anew at any time.
export function create({ seed = 7, check = 0, area = 'cemetery', keep = newKeep(), grip: held = grip(GAME) } = {}) {
  const L = levelOf(area), G = { t: keep.t, deaths: keep.deaths, check, ev: [], phase: 'play', r: seed >>> 0, teeth: keep.teeth, giant: { seen: false, t: 0 }, kicks: 0 };
  // The level and the keep ride along unseen: a hash, a copy or a note of a game holds only its state. own: see spot.js.
  Object.defineProperties(G, { L: { value: L }, keep: { value: keep, writable: true }, own: { value: null, writable: true }, grip: { value: held, writable: true }, shutters: { value: L.SHUTTERS.map(s => ({ ...s, kind: 'shutter' })) } });
  // What survives a death lives on these solids: the lever and the broken wall. A level without a door gets one that is never there.
  const { gate, wall, yard = [], splint: locks = [] } = L.DOORS, past = !!gate && L.CHECK[check].x > gate.x1;
  G.gate = gate ? { ...gate, lever: past, open: past ? 1 : 0 } : { off: true, lever: false, open: 0 };
  G.wall = wall ? { ...wall, hits: 0, open: 0 } : { off: true, hits: 0, open: 0 };
  G.yard = yard.map(d => ({ ...d }));
  G.lifts = L.LIFTS.map(l => ({ ...l, kind: 'lift', y0: l.low - .5, y1: l.low }));
  hang(G);
  G.crumbles = L.CRUMBLES.map(c => ({ ...c }));
  G.solids = [...L.SOLIDS.filter(s => !s.hollow).map(s => ({ ...s })), ...[G.gate, G.wall].filter(d => d.x0 !== undefined), ...G.yard, ...G.lifts, ...G.crumbles, ...G.shutters, ...safeSolids(L), ...locks.map(d => ({ ...d, lock: true }))];
  // Only a level with things hung at its rings has them.
  if (L.PULLS.length) { G.pulls = rig(L); G.solids.push(...G.pulls); }
  // Only a level with stations to practise has a drill.
  if (L.DRILLS.length) G.drill = newDrill(check);
  rubble(G);
  // Where a coffin post has set him down away from home: there he comes back to, until a coffin takes him back.
  if (L.POSTS.length) G.away = null;
  reset(G);
  return G;
}

// Into another area: the same keep goes along and he begins at its first checkpoint. Deaths and time go on from the keep, so
// a running game is stamped first (keep.js).
export function enter(keep, to) {
  // create() would take a missing name for the cemetery.
  if (!to) throw new Error(`Unknown area: ${to}`);
  const G = create({ area: to, keep });
  Object.assign(keep, { area: G.L.id, check: 0 });
  return G;
}

const enemy = (k, x, y, o) => ({
  k, x, y, hx: x, hy: y, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 1, live: true, stun: 0,
  w: k === 'rock' ? .6 : k === 'pall' ? 1.6 : .42, h: k === 'rock' ? 1 : k === 'beetle' ? .7 : k === 'bat' ? .6 : k === 'pall' ? 2.2 : k === 'tacker' ? 1.5 : 1.2,
  ...(k === 'tacker' && { act: 'watch', at: 0 }), ...o,
});

// The seed only shifts when and which way each one walks. One marked `fix` goes by its number in the list instead, so
// that what the seed gives the others stays as it is.
function born(G, { k, x, y, fix, range }) {
  if (k === 'polisher') return enemy(k, x, y, polisher(x, y, { range })); // draws no chance
  // A pallbearer the level puts there is as whole as one of a procession. range: the stretch he keeps to.
  const own = k === 'pall' && { hp: 3, act: 'walk', at: 0, hit: 0, cd: 1, ...(range && { range }) };
  if (!fix) return enemy(k, x, y, { t: rnd(G) * 3, d: k === 'rock' || rnd(G) < .5 ? -1 : 1, ...own });
  const i = G.L.SPAWN.findIndex(e => e.x === x && e.y === y);
  return enemy(k, x, y, { t: i % 3, d: i % 2 ? 1 : -1, ...own });
}

// Whether he has come past a checkpoint, at whatever height; it lights if he stands about on its level as well.
export const past = (p, c) => p.x > c.x - .8, passes = (p, c) => past(p, c) && Math.abs(p.y - c.y) < 1.6;

export function reset(G) {
  const { CHECK, SPAWN, MARKS, LIFT } = G.L, c = G.away || CHECK[G.check];
  G.p = { x: c.x, y: c.y, vx: 0, vy: 0, w: .3, h: 1.5, f: 1, ground: true, base: c.y, coyote: 0, buf: 0, armour: layers(G.keep), inv: 1.2, dead: 0, build: .8, freeze: 0, run: 0, thr: 0, jHeld: false, tHeld: false, on: null };
  G.s = { st: 'home', x: c.x, y: c.y + 1.3, vx: 0, vy: 0, a: 0, idle: 0, r: .28, low: false, high: false, drain: false, struck: false };
  // Past the step of the chain hall nobody gets without the chain, and some areas are nothing but chain: who begins there, or
  // comes back there, has it.
  delete G.below;
  // A lent chain goes back or becomes his (keep.js). With the save still held in another area (spot.js) it stays lent where
  // he needs it.
  if (!(G.held && needsChain(G.L, c.x))) giveBack(G.keep, G.L, c);
  if (G.L.chain || MARKS.vault && c.y < MARKS.vault.y && c.x > MARKS.vault.hall) G.keep.chain = true;
  bootOn(G);
  // Without the chain the state holds no trace of it.
  if (G.keep.chain) Object.assign(G.p, { hang: false, onSkull: false, fling: false });
  G.en = SPAWN.filter(e => G.away ? Math.abs(e.x - c.x) > 3 : e.x > c.x + 3).map(e => born(G, e));
  // Only an area with a Tacker has nails, and none outlives a death.
  if (G.nails || SPAWN.some(e => e.k === 'tacker')) G.nails = [];
  unhitch(G); summon(G);
  // Beyond the checkpoint after the yard the procession is already at rest.
  G.form = { st: MARKS.arena && CHECK[G.check].x > MARKS.arena.x1 ? 'done' : 'wait', t: 0 };
  G.gargoyle = { t: 99 };
  // Once struck the bell stays struck, over a death and in the save.
  G.bell = G.keep.eggs.includes('toll') ? { st: 'struck', t: TOLL } : { st: 'wait', t: 0 };
  G.relief = { hist: [], pose: null };
  G.phase = 'play'; forgetHalf(G); forgetFlat(G);
  if (G.gate.lever) G.gate.open = 1;
  if (G.wall.hits >= 3) G.wall.open = 1;
  // The big coffin waits at the bottom again and every step is back.
  for (const l of G.lifts) {
    l.y1 = l.ride ? l.low : l.sink ? l.high : liftHeight(l, G.t, LIFT); l.y0 = l.y1 - .5;
    if (l.ride) Object.assign(l, { st: 'wait', away: 0, sent: 0 });
    if (l.sink) Object.assign(l, { st: 'wait', away: 0 });
  }
  for (const c of G.crumbles) Object.assign(c, { st: 'idle', t: 0, fallen: 0, off: false });
  sync(G);
  chaseReset(G);
}

// Solids that are gone or not yet there are switched off.
export function sync(G) {
  const { gate, wall } = G.L.DOORS;
  if (gate) { G.gate.y0 = gate.y0 + (gate.y1 - gate.y0) * G.gate.open; G.gate.off = G.gate.open >= 1; }
  if (wall) G.wall.off = G.wall.hits >= 3;
  const shut = G.form.st === 'enter' || G.form.st === 'fight';
  for (const y of G.yard) y.off = !shut;
  // What an egg switches: a solid with `door` is gone once it is found, one with `grows` is there only from then on.
  for (const s of G.solids) if (s.door || s.grows) s.off = s.door ? G.keep.eggs.includes(s.door) || !!(s.sluice && (G.below?.open || G.below && s.off && hitBox(G.p, s.x0 - .1, s.x1 + .1, s.y0, s.y1))) : !G.keep.eggs.includes(s.grows);
    else if (s.ghost) s.off = !(G.below?.glow > 0);
    else if (s.lock) s.off = G.boss?.st !== 'fight';
    else if (s.due) s.off = G.due?.st !== 'fight';
}

// Where a circling coffin is at time t: rest below, rise, rest above, sink. A pure function of the clock.
export function liftHeight(l, t, { rest, move: m } = LIFT) {
  const c = (t + l.phase) % (2 * (rest + m));
  const k = c < rest ? 0 : c < rest + m ? (c - rest) / m : c < 2 * rest + m ? 1 : 1 - (c - 2 * rest - m) / m;
  return l.low + (l.high - l.low) * k;
}

// The big coffin: starts under a passenger with his head on, comes back for one who has left it.
function ride(G, l) {
  const p = G.p, aboard = !p.dead && p.x + p.w > l.x0 && p.x - p.w < l.x1 && p.y > l.y1 - .1 && p.y < l.y1 + 4;
  l.away = aboard ? 0 : l.away + DT;
  if (l.st === 'wait') { if (p.on === l && G.s.st === 'home') { l.st = 'up'; emit(G, 'lift', p.x, p.y); } }
  else if (l.away > .6) l.st = 'down';
  else if (aboard && l.st === 'down') l.st = 'up';
  if (l.st === 'up') { l.y1 = Math.min(l.high, l.y1 + G.L.LIFT.speed * DT); if (l.y1 === l.high) l.st = 'top'; }
  else if (l.st === 'down') { l.y1 = Math.max(l.low, l.y1 - G.L.LIFT.speed * DT); if (l.y1 === l.low) { l.st = 'wait'; l.sent = 0; } }
  // What comes to meet the passenger: a bat, a falling stone, another bat. Once per ride.
  const due = [2, 5.5, 8.5];
  if (l.st !== 'up' || l.sent >= due.length || l.y1 - l.low < due[l.sent]) return;
  if (l.sent === 1) {
    // It totters a moment longer than a hanging one (t below zero), for a full second of warning.
    G.en.push(enemy('rock', clamp(p.x, l.x0 + .6, l.x1 - .6), p.y + 6, { st: 1, t: -.2, loose: true }));
    emit(G, 'crumble', p.x, p.y + 6);
  } else {
    // Both bats come from the left: on the right stands the tower.
    const x = (l.x0 + l.x1) / 2 - 9, y = l.y1 + (l.sent ? 6 : 4);
    G.en.push(enemy('bat', x, y, { st: 1, d: 1, loose: true })); emit(G, 'screech', x, y);
  }
  l.sent++;
}

// The coffin in the shaft: after the blow it takes a passenger with his head on down into the vault, and comes back up for
// one who has left it. It starts only once he is all inside the shaft.
function sink(G, l) {
  // Below the rim of the shaft any part of him over the lid counts, or it rises with him half on it and into the vault's
  // roof. At the rim only his middle does: standing beside the shaft must not keep the coffin down.
  const p = G.p, over = p.x > l.x0 && p.x < l.x1 || p.y < l.high - .1 && p.x + p.w > l.x0 && p.x - p.w < l.x1, aboard = !p.dead && over && p.y > l.y1 - .1;
  l.away = aboard ? 0 : l.away + DT;
  if (l.st === 'wait') { if (G.bell.st === 'struck' && G.phase === 'play' && p.on === l && p.x > l.x0 + p.w && p.x < l.x1 - p.w && G.s.st === 'home') { l.st = 'down'; emit(G, 'lift', p.x, p.y); } }
  else if (l.away > .6) l.st = 'up';
  else if (aboard && l.st === 'up') l.st = 'down';
  if (l.st === 'down') { l.y1 = Math.max(l.low, l.y1 - l.speed * DT); if (l.y1 === l.low) l.st = 'bottom'; }
  else if (l.st === 'up') { l.y1 = Math.min(l.high, l.y1 + l.speed * DT); if (l.y1 === l.high) l.st = 'wait'; }
}

// Coffins move first, then take their passenger with them, so that he neither sinks in nor hops.
function lifts(G) {
  const p = G.p;
  for (const l of G.lifts) {
    const old = l.y1;
    if (l.ride) ride(G, l); else if (l.sink) sink(G, l); else l.y1 = liftHeight(l, G.t, G.L.LIFT);
    l.y0 = l.y1 - .5;
    if (p.dead) continue;
    // A head lying or rolling on the lid goes with it; move() would take a risen lid for a side wall.
    const s = G.s, low = s.y - s.r;
    if (s.st === 'fly' && s.x + s.r > l.x0 && s.x - s.r < l.x1 && low >= old - .1 && (low < l.y1 || (low < old + .02 && s.vy <= 0))) s.y = l.y1 + s.r;
    if (p.on === l && p.vy <= 0 && p.x + p.w > l.x0 && p.x - p.w < l.x1) p.y = l.y1;
    else if (hitBox(p, l.x0, l.x1, l.y0, l.y1)) {
      // Feet that were above the lid ride up with it, also when a hit or a jump is carrying him upwards.
      // Only someone who was already below it is bumped or shoved aside, never squeezed. Bumped only where there is room below:
      // knocked into the floor he jumped from, move() would throw him to its far side.
      const under = l.y0 - p.h - .001;
      if (p.y >= old - .1) p.y = l.y1;
      else if (G.keep.chain) { if (!squeeze(G, p)) die(G, 'hit'); } // the chain brings him to places where the side below may be shut
      else if (!p.ground && p.y < l.y0 && !G.solids.some(o => !o.off && !oneWay(o) && hitBox({ x: p.x, y: under, w: p.w, h: p.h }, o.x0, o.x1, o.y0, o.y1 - .02))) { p.y = under; p.vy = Math.min(p.vy, 0); }
      else p.x = p.x < (l.x0 + l.x1) / 2 ? l.x0 - p.w - .001 : l.x1 + p.w + .001;
    }
  }
}

// Gates that open and shut by the clock, from above. Whoever is beneath gives way; with no way out he is crushed.
function shutters(G) {
  G.shutters.forEach((g, i) => {
    const { y0, y1, rest, move: m, phase = 0 } = G.L.SHUTTERS[i];
    g.y0 = liftHeight({ low: y0, high: y1, phase }, G.t, { rest, move: m }); g.off = g.y1 - g.y0 < .05;
  });
  if (G.shutters.length && !G.p.dead && !squeeze(G, G.p)) die(G, 'hit');
}

// A step shakes under the first foot, drops away and is back a little later.
function crumbles(G) {
  const { CRUMBLE } = G.L;
  G.crumbles.forEach((c, i) => {
    c.t += DT;
    if (c.st === 'idle') { if (G.p.on === c && !G.p.dead) { c.st = 'shake'; c.t = 0; emit(G, 'crumble', (c.x0 + c.x1) / 2, c.y1, { step: i }); } }
    else if (c.st === 'shake') { if (c.t >= CRUMBLE.shake) { c.st = 'fall'; c.t = 0; c.off = true; } }
    else if (c.t >= CRUMBLE.back) { c.st = 'idle'; c.t = 0; c.off = false; c.fallen = 0; }
    else c.fallen = 15 * c.t * c.t;
  });
}

// Where he stands, if that is ground to come back to: no coffin lift, no step that gives way, no gate of the chase, not his own
// skull, a little in from the edges.
export function standing(G) {
  const p = G.p, s = p.on;
  if (!p.ground || p.dead || !s || s.off || s.st === 'fall' || s.kind === 'lift' || s.kind === 'crumble' || s.kind === 'shutgate' || s.kind === 'skull' || s.tile) return null;
  return { x: clamp(p.x, s.x0 + .35, s.x1 - .35), y: s.y1 };
}

// The test mode (G.god holds the last safe ground, see spot.js): no blow lands, and what would kill him puts him back there.
function rescue(G) {
  const p = G.p, { x, y } = G.god;
  Object.assign(p, { x, y, base: y, vx: 0, vy: 0, ground: true, on: null, coyote: 0, buf: 0 });
  Object.assign(G.s, { st: G.chase ? 'stolen' : 'home', x, y: y + 1.3, vx: 0, vy: 0 });
  emit(G, 'rescue', x, y);
}

export function hurt(G, dir) {
  const p = G.p;
  if (G.god || p.inv > 0 || p.dead || G.phase !== 'play') return;
  if (p.armour) {
    letGo(G); if (p.fling) { p.fling = false; p.slip = 0; }
    // Gold takes the first blow and only that: the armour under it has not broken yet.
    const gold = p.armour > 1; p.armour = gold ? 1 : 0; if (gold) ungild(G.keep);
    p.inv = 1.8; p.vx = dir * 6; p.vy = 7; p.freeze = .22; emit(G, 'armour', p.x, p.y, gold ? { dir, gold } : { dir });
    if (!gold) broke(G);
  } else die(G, 'hit', dir);
}
// Where there is a drill there is no death: back to the start of the station (drill.js).
function die(G, why, dir = 1) { const p = G.p; if (p.dead || G.phase !== 'play') return; letGo(G, true); bootOn(G); if (G.drill) return restart(G); if (G.god) return rescue(G); p.dead = 2.4; G.deaths++; emit(G, 'die', p.x, p.y, { why, dir }); }

const kill = (G, e, dir) => { e.live = false; emit(G, 'kill', e.x, e.y + e.h * .6, { k: e.k, dir }); };

// The coffin is a shield: a skull coming at its face bounces off, one coming through the bearers' backs counts.
function hitPall(G, e) {
  const s = G.s, toward = s.vx * e.d < 0, front = (s.x - e.x) * e.d >= 0;
  if (e.hit > 0) return;
  if (!front && !toward) {
    e.hp--; e.hit = .5; emit(G, 'pallhit', s.x, s.y, { hp: e.hp });
    if (s.st === 'fly') { s.vx *= -.35; s.vy = Math.max(s.vy, 5); }
    if (e.hp <= 0) kill(G, e, sgn(s.vx));
  } else if (s.st === 'fly' && toward && front) {
    e.hit = .25; s.vx = e.d * Math.max(4, Math.abs(s.vx) * .5); s.vy = Math.max(s.vy, 4); emit(G, 'block', s.x, s.y);
  }
}

// Is a head at s on enemy e? A falling stone is none, and a rider is out of reach.
const onFoe = (e, s) => e.live && e.k !== 'rock' && !e.ride && Math.abs(e.x - s.x) < e.w + s.r + .1 && s.y > e.y - .35 && s.y < e.y + e.h + .35;

function skullHits(G) {
  const s = G.s;
  for (const e of G.en) if (onFoe(e, s)) {
    if (e.k === 'pall') { hitPall(G, e); continue; }
    if (e.k === 'polisher') { hitPolisher(G, e, kill); continue; }
    if (e.low && met(G, e)) continue;
    kill(G, e, sgn(s.vx));
    // A skull rolled low ploughs on through beetles; everything else throws it back.
    if (s.st === 'fly' && !(s.low && e.k === 'beetle')) { s.vx *= -.35; s.vy = Math.max(s.vy, 5); }
  }
}

// Would a head at s move the clapper? Dropping onto the crown does not.
const atBell = (G, s) => { const b = G.L.MARKS.bell; return !!b && G.bell.st === 'wait' && Math.hypot(s.x - b.x, s.y - b.y) <= G.L.BELL_R + s.r && !(s.vy < 0 && s.y > b.y + .4); };
function ringBell(G) {
  const s = G.s, b = G.L.MARKS.bell;
  if (b && G.bell.st === 'struck' && G.L.DUE) return struck(G, b);
  if (!atBell(G, s)) return;
  if (!G.keep.eggs.includes('toll')) G.keep.eggs.push('toll');
  G.bell.st = 'struck'; G.bell.t = 0; G.phase = 'toll'; s.vx *= -.4; s.vy = -2; emit(G, 'toll', b.x, b.y);
}

// Is a head at s, its right side against something, on the blank wall? Only one thrown from high enough counts.
const onWall = (G, s) => { const w = G.wall; return !!w && !w.off && s.high && Math.abs(s.x + s.r - w.x0) <= .05 && s.y >= w.y0 - .2 && s.y <= w.y1; };
// Only a throw from the top ledge (or a jump off it) can crack it.
const highFor = (G, p) => !!G.L.SECRET && p.base >= G.L.SECRET.top - .05;
function wallHit(G) {
  const s = G.s, w = G.wall;
  if (s.struck || !onWall(G, s)) return;
  s.struck = true; w.hits++; emit(G, 'wallhit', w.x0, s.y, { n: w.hits });
  if (w.hits >= 3) { const m = G.L.MARKS.secret; sync(G); emit(G, 'crumble', w.x0, w.y0 + 2); if (m) emit(G, 'secret', m.x, m.y); }
}

// A skull that rolled in under the portcullis can pull the lever behind it. Nothing else can.
function drain(G) {
  const s = G.s, g = G.gate, { drain: mouth, lever: l } = G.L.MARKS, door = G.L.DOORS.gate;
  if (g.lever || !door || !mouth || !l) return;
  if (s.low && s.x > g.x0 && s.x < g.x1 && s.y < door.y0 && s.y > mouth.y - .1) s.drain = true;
  if (s.drain && Math.abs(s.x - l.x) < .4 && s.y < l.y + .8) {
    g.lever = true; s.vx *= -.3; emit(G, 'lever', l.x, l.y); emit(G, 'gate', g.x0, l.y, { open: true });
  }
}

// What the keys ask of his feet; it turns him that way.
function face(p, inp, lock) { const want = lock ? 0 : (inp.r ? 1 : 0) - (inp.l ? 1 : 0); if (want) p.f = want; return want; }
// His speed along the floor or through the air. Off the chain he keeps his swing: only steering against it brakes him.
function walkOn(p, want) {
  const most = (p.ground ? 60 : p.fling && want * p.vx >= 0 && (!want || Math.abs(p.vx) > RUN) ? COAST : 34) * DT;
  p.vx += clamp(want * RUN - p.vx, -most, most);
}

// Where a throw by p starts and how fast: the one source for skull(), target() and path(). aim: smart aim's ring and velocity.
// wide: thrown upwards or in the air with a reach above the usual, the magnet draws it (chain.js).
function launch(G, p, inp, aim) {
  const up = inp.u, dn = inp.d && !inp.u, x = p.x + p.f * .05, y = dn ? p.y + .5 : p.y + 1.3;
  if (aim?.ring) return { x, y, vx: aim.vx, vy: aim.vy, low: false, wide: true };
  const v = iron(G, THROWS[up ? 'up' : dn ? 'low' : 'flat'], dn), from = { x, y, vx: p.f * v[0] + p.vx * .35, vy: v[1], low: !!dn };
  // bare (aim.bare): an enemy goes before a ring, and this throw is neither drawn to one nor bites one.
  return aim?.bare ? { ...from, wide: false, bare: true } : { ...from, wide: !!(!inp.plain && G.keep.chain && G.grip.reach > CHAIN.reach && (up || !p.ground)) };
}

// The flying head as a body, ready for this tick's move: drawn to a ring, or falling. Way 1 is drawn only while throw is held.
function flight(G, p, s, inp) {
  const d = s.held && (G.grip.sticky || inp.throw) ? draw(G, p, s) : null;
  return { x: s.x, y: s.y - s.r, vx: d ? d.vx : s.vx, vy: d ? d.vy : s.vy - SKULL_GRAV * DT, w: s.r, h: s.r * 2 };
}
// A head that was not thrown low catches on the lip of the drain: here the gate reaches the floor.
function lipOf(G, s) {
  const mouth = G.L.MARKS.drain, door = G.L.DOORS.gate;
  return mouth && door && !s.low && !G.gate.off && G.gate.open === 0 ? { ...door, y0: mouth.y, y1: door.y0 } : null;
}

// The hero one tick on with these keys, the head at home, as hero() will move him. q is a copy of G.p; G stays as it is.
function ahead(G, q, inp) {
  if (q.build > 0) q.build -= DT;
  if (q.freeze > 0) q.freeze = Math.max(0, q.freeze - DT);
  const lock = q.freeze > 0 || q.build > 0 || G.phase !== 'play';
  walkOn(q, face(q, inp, lock));
  q.coyote = q.ground ? .09 : q.coyote - DT;
  q.buf = inp.jump && !q.jHeld ? .12 : q.buf - DT; q.jHeld = inp.jump;
  if (q.buf > 0 && q.coyote > 0 && !lock) { q.vy = JUMP; q.buf = q.coyote = 0; q.ground = false; }
  if (!inp.jump && q.vy > 5 && !lock && !q.fling) q.vy = 5;
  q.vy = Math.max(-20, q.vy - GRAV * DT);
  move(G, q, DT);
  if (q.ground) q.fling = false;
  return q;
}

// The head from `from` (launch()) for up to `ticks`, the thrower starting at q and going on with the same keys: every second
// place of it, and the ring it bites, if any. It ends at the bite, at the first masonry, on coming back to him or with the time,
// or where meet(s, hit) says so: asked every tick, hit being the blow against masonry ({ x, y, v, side }) or null.
function fly(G, q, from, inp, ticks = 54, meet) {
  const p = { ...q }, s = { ...from, r: G.s.r, held: !from.bare && !inp.plain && (G.keep.chain || !!from.wide) }, held = { ...inp, throw: true }, points = [[s.x, s.y]];
  let ring = null;
  for (let n = 1; n <= ticks && !ring; n++) {
    ahead(G, p, inp);
    const b = flight(G, p, s, held), vx = b.vx, vy = b.vy, wall = move(G, b, DT, lipOf(G, s));
    Object.assign(s, { x: b.x, y: b.y + s.r, vx: b.vx, vy: b.vy });
    ring = (s.held || !G.keep.chain && !s.bare) && biting(G, p, s) || null; // as bite() takes it
    if (ring) Object.assign(s, { x: ring.x, y: ring.y });
    const hit = wall || b.vy !== vy ? { x: s.x, y: s.y, v: Math.abs(wall ? vx : vy), side: wall } : null;
    const over = ring || meet?.(s, hit) || hit || s.y < p.y - 9 || n * DT > .35 && Math.hypot(s.x - p.x, s.y - p.y - .8) < .8;
    if (n % 2 === 0 || over || n === ticks) points.push([s.x, s.y]);
    if (over) break;
  }
  return { points, ring };
}

// What takes a throw. Smart aim leaves the rings be where the ordinary throw would reach one of these within SOON seconds
// and before any masonry. This is the one list; each asks what the hit itself asks, of things where they stand this moment.
// Not here: what a head only picks up in passing (coins), and what only a low throw reaches (the lever, the boot's masonry,
// the coach's brake), for a low throw never goes to a ring.
const SOON = .6;
const TAKERS = [
  (G, s) => G.en.some(e => onFoe(e, s)), // skullHits
  onHer,                                 // Madame Splint, splint.js
  atBell,
  (G, s) => boxAt(G, s) >= 0,            // the offering boxes, collect.js
  (G, s) => !!wareAt(G, s),              // what hangs at the stall, stall.js
  (G, s) => !!eggAt(G, s),               // an egg not yet found that wants the head, eggs.js
  (G, s, hit) => !!hit && safeAt(G, hit, s.r),
  (G, s, hit) => hit?.side > 0 && onWall(G, s),
  gutterAt,
];
// Would the ordinary throw by q with these keys reach one of them? Its flight says so.
function taken(G, q, inp) {
  let got = false;
  fly(G, q, { ...launch(G, q, inp, { bare: true }), high: highFor(G, q) }, inp, Math.round(SOON / DT), (s, hit) => got = TAKERS.some(on => on(G, s, hit)));
  return got;
}

// Smart grip: the ring a throw by q goes to, with the velocity that hits it after a flight of .15 to .5 s. The nearest he faces,
// of use to him and truly reached; in the air the one he left last only if there is no other. Null: the ordinary throw.
// An enemy goes before a ring (TAKERS): { bare: true }, the ordinary throw past every ring. With Up held, always the ring.
// Without the chain only a loaded ring is of use.
function aimed(G, q, inp) {
  if (!G.grip.smart || !G.keep.chain && !G.pulls || inp.plain || inp.d && !inp.u) return null;
  const x = q.x + q.f * .05, y = q.y + 1.3, air = !q.ground, last = air ? G.s.last : undefined, away = o => Math.hypot(o.x - x, o.y - y);
  const near = (G.rings ?? G.L.RINGS).filter(o => (G.keep.chain || loaded(G, o)) && away(o) < G.grip.max + 12);
  if (near.length && !inp.u && taken(G, q, inp)) return { bare: true };
  const rings = near.filter(o => (o.x - q.x) * q.f > -.6 && (air || o.y > q.y + 1.3)).sort((a, b) => (a.id === last) - (b.id === last) || away(a) - away(b));
  for (const o of rings) {
    const n = Math.round(clamp(away(o) / 16, .15, .5) / DT), T = n * DT, aim = { ring: o, vx: (o.x - x) / T, vy: (o.y - y) / T + SKULL_GRAV * (T + DT) / 2 };
    // His neck where he will be then, and no masonry on the way: the flight itself says so.
    const then = { ...q }; for (let i = 0; i < n; i++) ahead(G, then, inp);
    if (Math.hypot(then.x - o.x, then.y + 1.3 - o.y) <= G.grip.max && fly(G, q, launch(G, q, inp, aim), inp).ring === o) return aim;
  }
  return null;
}

// The hero as he will be when a press with these keys throws the head, or null if it would not.
function thrower(G, inp) {
  if (G.s.st !== 'home' || G.p.dead || G.phase !== 'play') return null;
  const q = ahead(G, { ...G.p }, inp);
  return q.build > 0 || q.freeze > 0 ? null : q;
}

// The ring a press of throw with these keys would now reach by smart aim, or null. Changes nothing.
export function target(G, inp) {
  const q = thrower(G, inp);
  return q && aimed(G, q, inp)?.ring || null;
}

// Where a press of throw with these keys (held on, for way 1) would send the head within .9 s: { points: [[x, y], …], ring }.
// Changes nothing. Empty while a press would throw nothing. Wheels, lifts, belts and water are taken as standing still or absent.
export function path(G, inp) {
  const q = thrower(G, inp);
  return q ? fly(G, q, launch(G, q, inp, aimed(G, q, inp)), inp) : { points: [], ring: null };
}

function skull(G, inp, press, raw) {
  const p = G.p, s = G.s; s.idle += DT;
  if (s.st === 'home') {
    s.x = p.x + p.f * .05; s.y = p.y + 1.3; s.a = 0;
    if (press && !p.freeze) {
      const dn = inp.d && !inp.u, from = launch(G, p, inp, aimed(G, p, inp));
      s.st = 'fly'; s.idle = 0; if (G.keep.chain || from.wide) s.held = !inp.plain && !from.bare; p.thr = .28;
      s.vx = from.vx; s.vy = from.vy;
      if (dn) s.y = from.y;
      if (from.wide) s.wide = true; else delete s.wide;
      // With the chain a bare throw is one not held; without it that says nothing, so the head carries the mark (chain.js, bite).
      if (from.bare && !G.keep.chain) s.bare = true; else delete s.bare;
      if (G.below) { s.f = p.f; duck(G); }
      s.low = from.low; s.drain = s.struck = false;
      s.high = highFor(G, p);
      if (s.turned) delete s.turned;
      emit(G, 'throw', s.x, s.y);
      if (dn) kick(G);
    }
  } else if (s.st === 'stolen') toss(G, press);
  else if (s.st === 'bite') chain(G, inp, raw);
  else if (s.st === 'fly') {
    const b = flight(G, p, s, inp), ox = b.vx, vy = b.vy, wall = move(G, b, DT, lipOf(G, s));
    s.x = b.x; s.y = b.y + s.r; s.vx = b.vx; s.vy = b.vy;
    if (wall && s.wet) s.vx = 0; else if (wall) { s.vx = -ox * .5; emit(G, 'knock', s.x, s.y, { v: Math.abs(ox) }); if (wall > 0) wallHit(G); smash(G, wall); }
    if (b.vy === 0 && Math.abs(vy) > 3) { s.vy = -vy * .42; emit(G, 'knock', s.x, s.y, { v: Math.abs(vy) }); }
    if (b.ground) { s.vx *= 1 - .9 * DT; if (b.on?.belt) { slide(G, b, b.on.belt); s.x = b.x; } }
    s.a -= s.vx * DT / s.r;
    drain(G);
    // Sticky, a second press in flight recalls, also where the head would bite in this very tick.
    if (!(G.grip.sticky && press) && bite(G, inp)) return;
    if (Math.hypot(s.vx, s.vy) > 2) skullHits(G);
    ringBell(G);
    const stays = soak(G) || doorHolds(G);
    if (press || !stays && (s.idle > 3 || s.y < p.y - 9 || (Math.abs(s.vx) < .6 && s.idle > 1))) { s.st = 'back'; s.idle = 0; emit(G, 'recall', s.x, s.y); }
    else if (s.idle > .35 && Math.hypot(s.x - p.x, s.y - p.y - .8) < .8) home(G);
  } else if (s.st === 'back') {
    // Recall flies straight, through walls and gates: the head can never be lost.
    const dx = p.x - s.x, dy = p.y + 1.3 - s.y, d = Math.hypot(dx, dy) || 1, v = Math.min(24, 8 + s.idle * 50);
    s.vx = dx / d * v; s.vy = dy / d * v; s.x += s.vx * DT; s.y += s.vy * DT; s.a += .35 * -sgn(dx);
    skullHits(G); if (d < .5) home(G);
  }
}
function home(G) { G.s.st = 'home'; G.s.vx = G.s.vy = 0; delete G.s.bare; emit(G, 'home', G.p.x, G.p.y + 1.3); }

// The one who carries for a formation; a pallbearer the level has put somewhere by himself is none of its business.
const bearer = G => G.en.find(o => o.k === 'pall' && o.live && o.form);
// The Detail's Tacker stays so far behind his bearer, and so far off the doors. Fallen behind, he wants ROOM beside the hero.
const BEHIND = 3, OFF = .5, ROOM = 1;

// The procession: two pallbearers with a coffin, two beetles ahead of it, a candle on top. Or the Funeral Detail (FORM.who):
// a bearer and a Tacker who covers him and shoots past him. The names of the states and events serve both.
function formation(G) {
  const f = G.form, p = G.p, { FORM, MARKS } = G.L;
  if (FORM?.who === 'buffing') return line(G, (k, x, y, o) => enemy(k, x, y, o));
  if (!FORM || !MARKS.procession || !MARKS.arena) return;
  f.t += DT;
  const to = st => { f.st = st; f.t = 0; sync(G); emit(G, 'formation', MARKS.procession.x, FORM.y, { st }); };
  if (f.st === 'wait') {
    if (p.dead || p.x < FORM.trigger || p.x > MARKS.arena.x1 || p.y < FORM.y - 1) return;
    const x = MARKS.procession.x, y = FORM.y;
    G.en.push(enemy('pall', x, y, { form: true, hp: 3, act: 'enter', at: 0, hit: 0, cd: 1 }));
    if (FORM.who === 'detail') G.en.push(enemy('tacker', Math.min(x + BEHIND, MARKS.arena.x1 - OFF), y, { form: true, at: -2.5 })); // he lets them march in first
    else {
      for (let i = 0; i < 2; i++) G.en.push(enemy('beetle', x - 2.4 - i * 1.4, y, { form: true, escort: i }));
      G.en.push(enemy('candle', x, y + 2.2, { form: true, ride: true }));
    }
    to('enter'); emit(G, 'gate', MARKS.arena.x0, y, { open: false });
  } else if (f.st === 'enter' && f.t > 2.5) to('fight');
  else if (f.st !== 'done' && !G.en.some(e => e.form && e.live)) { to('done'); emit(G, 'gate', MARKS.arena.x0, FORM.y, { open: true }); }
}

// walk -> wind (0.7 s of clear warning) -> shove -> rest. It needs a moment to turn round.
function pall(G, e) {
  const p = G.p, dx = p.x - e.x, ox = e.x, arena = G.L.MARKS.arena;
  const to = act => { e.act = act; e.at = 0; };
  e.at += DT; e.hit -= DT; e.cd -= DT;
  if (e.act === 'enter') { e.x += e.d * 2.4 * DT; if (G.form.st === 'fight') to('walk'); }
  else if (e.act === 'walk') {
    if (Math.abs(dx) > .3 && sgn(dx) !== e.d) to('turn');
    else {
      if (Math.abs(dx) > .2) e.x += e.d * DT;
      if (!p.dead && e.cd <= 0 && Math.abs(dx) - e.w < 3) to('wind');
    }
  } else if (e.act === 'turn') { if (e.at > .6) { e.d = sgn(dx); to('walk'); } }
  else if (e.act === 'wind') { if (e.at > .7) to('shove'); }
  else if (e.act === 'shove') { e.x += e.d * 9 * DT; if (e.at > .32) to('rest'); }
  else if (e.at > 1.1) { e.cd = 1.4; to('walk'); }
  const ends = e.range || arena && [arena.x0, arena.x1];
  if (ends) e.x = clamp(e.x, ends[0] + e.w, ends[1] - e.w);
  e.vx = (e.x - ox) / DT;
}

const inStone = (G, e) => G.solids.some(s => !s.off && !oneWay(s) && s.kind !== 'lift' && hitBox(e, s.x0, s.x1, s.y0, s.y1));

function walk(G, e, v) {
  e.vx = e.d * v; e.vy -= GRAV * DT;
  if (move(G, e, DT)) e.d *= -1;
}

function escort(G, e) {
  const p = G.p, lead = bearer(G), dx = p.x - e.x, { MARKS } = G.L;
  if (!e.st) {
    if (lead && Math.abs(dx) > (e.escort ? 4.5 : 7)) { e.d = lead.d; e.x = clamp(lead.x + lead.d * (lead.w + .8 + e.escort * 1.4), MARKS.arena.x0 + 1, MARKS.arena.x1 - 1); e.vx = lead.vx; return; }
    e.st = 1; e.d = sgn(dx);
  }
  // It runs past and comes back, so there is always a moment to throw.
  if (Math.abs(dx) > 3) e.d = sgn(dx);
  walk(G, e, 2.6);
  e.x = clamp(e.x, MARKS.arena.x0 + e.w, MARKS.arena.x1 - e.w);
}

// Without his bearer, or without a yard, the Tacker stays where he is. Stunned or shoved he falls behind (astray), and takes
// his place again only when the way there is clear of the hero, at any height: never onto him or through him.
function cover(G, e) {
  const p = G.p, lead = bearer(G), a = G.L.MARKS.arena;
  e.vx = lead ? lead.vx : 0;
  if (!lead || !a) return;
  const x = clamp(lead.x - lead.d * BEHIND, a.x0 + OFF, a.x1 - OFF), reach = e.w + p.w + ROOM;
  if (e.astray && p.x > Math.min(e.x, x) - reach && p.x < Math.max(e.x, x) + reach) { e.vx = 0; return; }
  delete e.astray; e.x = x;
}

function rider(G, e) {
  const lead = bearer(G);
  if (lead) { e.x = lead.x; e.y = lead.y + lead.h; e.d = lead.d; } else { e.ride = false; e.vy = 8; e.hx = e.x; }
}

function enemies(G) {
  const p = G.p;
  for (const e of G.en) {
    if (!e.live || (!e.form && Math.abs(e.x - p.x) > 15)) continue;
    if (e.k === 'tacker' && (e.push || e.stun > 0)) { startle(e); if (e.form) e.astray = true; }
    if (e.push) shoved(G, e);
    else if (e.stun > 0) dazed(G, e);
    else if (e.low) { if (think(G, e)) hurt(G, sgn(p.x - e.x)); continue; }
    else if (e.t += DT, e.k === 'polisher') { if (polish(G, e)) hurt(G, e.d); if (e.act === 'drop') continue; }
    else if (e.k === 'pall') pall(G, e);
    else if (e.ride) { rider(G, e); continue; }
    else if (e.escort !== undefined) escort(G, e);
    else if (e.k === 'tacker') { if (e.form) cover(G, e); tacker(G, e); }
    else if (e.k === 'candle' || e.k === 'beetle') {
      const v = e.k === 'candle' ? 1.1 : 2.3, r = e.k === 'candle' ? 2.2 : 3;
      if (Math.abs(e.x - e.hx) > r) e.d = sgn(e.hx - e.x);
      if (e.vy === 0 && floorAt(G, e.x + e.d * .7, e.y) < e.y - .3) e.d *= -1;
      walk(G, e, v);
    } else if (e.k === 'bat') {
      const ox = e.x, oy = e.y;
      if (!e.st && Math.abs(e.x - p.x) < 7.5 && Math.abs(e.y - p.y) < 9) { e.st = 1; e.t = 0; emit(G, 'screech', e.x, e.y); }
      if (e.st) { e.d = e.t < .5 ? sgn(p.x - e.x) : e.d; const k = clamp((e.t - .4) * 2, 0, 1); e.x += e.d * 4.2 * k * DT; const ty = p.y + 1.1 + Math.sin(e.t * 3.2) * 1.5; e.y += clamp(ty - e.y, -3.2, 3.2) * DT * k * 1.6; if (e.t > 6) e.live = false; }
      // A bat from the ride turns round at the tower instead of flying into it.
      if (e.loose && inStone(G, e)) { e.x = ox; e.d *= -1; if (inStone(G, e)) e.y = oy; }
    } else if (e.k === 'rock') {
      // Only someone close below shakes it loose, not a climber several floors down.
      if (!e.st && p.x > e.x - 2 && p.x < e.x + .8 && p.y < e.y && p.y > e.y - 6) { e.st = 1; e.t = 0; emit(G, 'crumble', e.x, e.y); }
      // A stone that met the riding coffin breaks up, or it would be left hanging in the air.
      if (e.st === 1 && e.t > .45) { e.vy -= 30 * DT; e.y += e.vy * DT; const f = floorAt(G, e.x, e.y); if (e.y <= f) { e.y = f; e.st = 2; e.live = !e.loose; emit(G, 'crash', e.x, e.y); } }
    }
    // A hanging or fallen stone is harmless, only a falling one hurts.
    if (e.live && hitBox(p, e.x - e.w, e.x + e.w, e.y + .08, e.y + e.h * .85) && !(e.k === 'rock' && e.st !== 1)) hurt(G, sgn(p.x - e.x));
  }
}

// Gargoyle, giant and copying relief: small surprises the view draws from this state.
function surprises(G) {
  const p = G.p, s = G.s, { MARKS } = G.L, g = MARKS.gargoyle, giant = MARKS.giant1;
  G.gargoyle.t += DT;
  if (g && G.gargoyle.t >= 6 && !p.dead && Math.hypot(s.x - g.x, s.y - g.y) < 3) {
    G.gargoyle.t = 0; emit(G, 'sneeze', g.x, g.y);
    if (s.st === 'fly') { s.vx = sgn(s.x - g.x) * 9; s.vy += 3; }
  }
  G.giant.t += DT;
  if (giant && !G.giant.seen && !G.below && p.x > giant.x - 1) { G.giant.seen = true; G.giant.t = 0; emit(G, 'lightning', giant.x, giant.y, { giant: true }); }
  // The relief repeats the hero one second late, so it needs a second of his past.
  const r = MARKS.relief, h = G.relief;
  if (r && p.x > r.x0 - 8 && p.x < r.x1 + 8 && p.y < r.y + 5) {
    h.hist.push({ x: p.x, y: p.y, f: p.f, vx: p.vx, vy: p.vy, ground: p.ground, run: p.run, thr: p.thr, build: p.build, dead: p.dead });
    if (h.hist.length > 60) h.pose = h.hist.shift();
  } else if (h.hist.length) { h.hist = []; h.pose = null; }
}

function hero(G, inp, press) {
  const p = G.p, play = G.phase === 'play', { SPIKES, CHECK, MARKS, SECRET, deathY } = G.L;
  if (p.build > 0) p.build -= DT;
  if (p.freeze > 0) p.freeze = Math.max(0, p.freeze - DT);
  p.inv -= DT; p.thr -= DT;
  const lock = p.freeze > 0 || p.build > 0 || !play, want = face(p, inp, lock);
  if (p.hang) pump(G, want); else walkOn(p, want);
  p.coyote = p.ground ? .09 : p.coyote - DT;
  p.buf = inp.jump && !p.jHeld ? .12 : p.buf - DT; p.jHeld = inp.jump;
  if (p.buf > 0 && p.coyote > 0 && !lock) {
    // Sticky, the jump off his skull brings the head home: from standing on it, or just off its side.
    if (G.grip.sticky && G.s.st === 'bite' && G.s.free && (p.onSkull || !p.ground)) letGo(G);
    p.vy = JUMP; p.buf = p.coyote = 0; p.ground = false; emit(G, 'jump', p.x, p.y);
  }
  if (p.slip > 0) { p.slip -= DT; if (p.buf > 0 && !p.ground && !lock) leap(G); }
  if (!inp.jump && p.vy > 5 && !lock && !p.hang && !p.fling) p.vy = 5;
  p.vy = Math.max(-20, p.vy - GRAV * DT);
  const air = !p.ground, fall = p.vy, wall = move(G, p, DT, foothold(G));
  if (p.hang && wall) p.vx *= -.2; // or he would stick to it until the swing turns
  if (G.keep.chain) p.onSkull = p.ground && p.on.kind === 'skull';
  if (p.ground) { p.base = p.y; if (p.fling) p.fling = false; if ('last' in G.s) delete G.s.last; }
  if (p.ground && air && fall < -5) emit(G, 'land', p.x, p.y, { v: -fall });
  p.run += Math.abs(p.vx) * DT;
  if (p.ground && Math.abs(p.vx) > 1 && Math.floor(p.run / 1.15) !== Math.floor((p.run - Math.abs(p.vx) * DT) / 1.15)) emit(G, 'step', p.x, p.y);
  for (const k of SPIKES) if (p.x > k.x0 && p.x < k.x1 && p.y < k.y + .9 && p.y > k.y - 6) die(G, 'spikes');
  if (p.y < deathY) die(G, 'fall');
  if (G.god) Object.assign(G.god, standing(G));
  if (G.stale && p.ground) { G.stale = G.stale.filter(i => past(p, CHECK[i])); if (!G.stale.length) delete G.stale; } // spot.js
  // A drill keeps G.check itself.
  for (let i = G.check + 1; i < CHECK.length && !G.drill; i++) if (!CHECK[i].chase && p.ground && passes(p, CHECK[i]) && !G.stale?.includes(i)) { G.check = i; if (!G.god) delete G.held; if (needsChain(G.L, CHECK[i].x)) delete G.keep.lent; if (!CHECK[i].bare) mend(p); emit(G, 'check', p.x, p.y, { i }); }
  const t = MARKS.tooth;
  if (t && SECRET && !G.teeth.includes(SECRET.tooth) && Math.abs(p.x - t.x) < .7 && Math.abs(p.y + .7 - t.y) < 1) { G.teeth.push(SECRET.tooth); emit(G, 'tooth', t.x, t.y, { id: SECRET.tooth }); }
  skull(G, inp, (again(G, inp, press) || press) && p.build <= 0 && play, press);
}

// A coffin post: he lies down in it here and gets up out of its twin. The monsters there are all back.
export function travel(G, from) {
  const to = G.L.POSTS.find(o => o.id === from.to), p = G.p;
  letGo(G, true); bootOn(G);
  // Who has come back by coffin keeps the chain: a lent one (keep.js) is his own from here on.
  if (from.home && !G.keep.eggs.includes('post')) { G.keep.eggs.push('post'); delete G.keep.lent; }
  G.away = to.home ? null : { x: to.x, y: to.y };
  Object.assign(p, { x: to.x, y: to.y, vx: 0, vy: 0, base: to.y, ground: true, on: null, coyote: 0, buf: 0, inv: 1.2, build: .8, freeze: 0 });
  if (G.keep.chain) Object.assign(p, { hang: false, onSkull: false, fling: false });
  Object.assign(G.s, { st: 'home', x: to.x, y: to.y + 1.3, vx: 0, vy: 0 });
  G.en = G.L.SPAWN.filter(e => Math.abs(e.x - to.x) > 3).map(e => born(G, e));
  if (G.nails) G.nails = [];
  unhitch(G);
  // Up is likely still held: it counts as done until it is let go.
  G.boarding = { id: to.id, t: BOARD };
  emit(G, 'post', to.x, to.y, { id: to.id, ok: true });
}

// A coffin post takes whoever stands at it and holds Up a moment, if his head is on. Those away from the vault stay shut
// until the one in the vault has been used: the one at the start stands two steps from where the game begins.
function posts(G, inp) {
  const p = G.p, o = inp.u && !inp.throw && p.ground && p.build <= 0 && G.L.POSTS.find(o => Math.abs(p.x - o.x) < .8 && Math.abs(p.y - o.y) < .1);
  if (!o || !(o.home || G.keep.eggs.includes('post'))) { if (!inp.u) delete G.boarding; return; }
  const b = G.boarding?.id === o.id ? G.boarding : (G.boarding = { id: o.id, t: 0 }), was = b.t;
  b.t += DT;
  if (was >= BOARD || b.t < BOARD) return;
  if (G.s.st !== 'home') return emit(G, 'post', o.x, o.y, { id: o.id, ok: false });
  travel(G, o);
}

// The blow has died away. What the ride brought goes with it, and the bill comes.
function tolled(G) {
  const { bell: b, exit } = G.L.MARKS;
  if (!exit) { G.phase = 'end'; return emit(G, 'end', b.x, b.y); }
  G.phase = 'play';
  for (const e of G.en) if (e.loose) e.live = false;
  emit(G, 'bill', b.x, b.y);
}

function leave(G) {
  const p = G.p, x = G.L.MARKS.exit;
  if (!x || G.phase !== 'play' || p.dead || !p.ground || Math.abs(p.x - x.x) >= 1 || Math.abs(p.y - x.y) >= 1) return;
  G.phase = 'end'; emit(G, 'end', x.x, x.y);
}

export function step(G, inp) {
  G.ev.length = 0;
  // The chain moment stands outside play time.
  if (G.phase === 'gift') { gifted(G, inp); return G; }
  G.t += DT; const p = G.p;
  // In the trainer's split the biting button is one of its own: it counts as pressed while a throwing one is still down.
  const split = G.grip.split, press = inp.throw && (!p.tHeld || split && !!p.plain && !inp.plain); p.tHeld = inp.throw; if (split) p.plain = !!inp.plain;
  // What has come loose from a ring falls, also while he lies in pieces.
  if (G.pulls) drop(G, squeeze);
  if (p.dead) {
    p.dead -= DT;
    if (p.dead <= 0) {
      const shut = G.form.st === 'enter' || G.form.st === 'fight';
      reset(G); emit(G, 'respawn', G.p.x, G.p.y);
      if (shut) emit(G, 'gate', G.L.MARKS.arena.x0, G.L.FORM.y, { open: true });
    }
  } else {
    lifts(G); shutters(G); wheels(G);
    // On the clothes line (flats.js) he is carried: nothing holds, moves or hurts him there.
    if (G.phase !== 'line') { if (!p.dead && !hold(G)) die(G, 'hit'); if (!p.dead) { if (p.build <= 0 && !p.freeze) belts(G, inp); hero(G, inp, press); teeth(G, hurt); } }
  }
  if (p.dead) { shutters(G); wheels(G); }
  // While he lies in pieces the coffins keep their rounds.
  if (p.dead) for (const l of G.lifts) if (!l.ride && !l.sink) { l.y1 = liftHeight(l, G.t, G.L.LIFT); l.y0 = l.y1 - .5; }
  crumbles(G);
  if (!p.dead) boot(G);
  collect(G, press); eggs(G); secrets(G, inp, press); chase(G);
  stall(G);
  if (G.phase === 'play' && !p.dead) posts(G, inp);
  // Back down in the vault, by whatever coffin: no longer away.
  if (G.away && G.p.ground && inVault(G.L, G.p)) G.away = null;
  if (G.L.NETS.length) flats(G, inp, press, hurt);
  if (G.L.BELOW.length) below(G, inp);
  if (G.phase === 'play') { formation(G); enemies(G); nails(G); hearse(G); splint(G); surprises(G); }
  if (G.gate.lever && G.gate.open < 1) G.gate.open = Math.min(1, G.gate.open + DT);
  if (G.wall.hits >= 3 && G.wall.open < 1) G.wall.open = Math.min(1, G.wall.open + DT * 1.2);
  sync(G);
  if (G.drill) drill(G, inp);
  if (G.bell.st === 'struck') {
    G.bell.t += DT;
    if (G.phase === 'toll' && G.bell.t >= TOLL) tolled(G);
  }
  leave(G);
  return G;
}
