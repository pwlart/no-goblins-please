// A player that only reads the state and presses the same buttons. No memory of its own.
import { DT, THROWS, SKULL_GRAV, floorAt, liftHeight, path } from './sim.js';
import { vaultWay, hoopWay, off } from './ways.js';
import { bossWay } from './splint.js';
import { belowWay } from './ways-below.js';
import { worksWay } from './ways-works.js';
import { coach } from './ways-trainer.js';
import { TACKER } from './tacker.js';

export { script } from './scripts.js';

const sgn = v => (v < 0 ? -1 : 1), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const idle = () => ({ l: false, r: false, u: false, d: false, jump: false, throw: false });

// Which of the three throws would hit e from here? Flies each one ahead through the same physics.
export function aim(G, e) {
  const p = G.p, dir = sgn(e.x - p.x);
  for (const kind of e.k === 'beetle' ? ['low', 'flat', 'up'] : ['flat', 'up', 'low']) {
    let x = p.x, y = p.y + (kind === 'low' ? .5 : 1.3), vx = dir * THROWS[kind][0] + p.vx * .35, vy = THROWS[kind][1];
    for (let t = DT; t < 1.2; t += DT) {
      vy -= SKULL_GRAV * DT; x += vx * DT; y += vy * DT;
      const s = G.solids.find(s => !s.off && s.kind !== 'ledge' && x > s.x0 && x < s.x1 && y - .28 < s.y1 && y + .28 > s.y0);
      if (s) { if (vy < 0 && y - .28 - vy * DT >= s.y1 - .05) { y = s.y1 + .28; vy = vy < -3 ? -vy * .42 : 0; } else break; }
      const ex = e.x + (e.vx || 0) * t * .8;
      if (Math.abs(ex - x) < e.w + .25 && y > e.y - .2 && y < e.y + e.h + .2) return kind;
    }
  }
  return null;
}

// A pit, or a step that needs a jump.
function ahead(G, dir) {
  const p = G.p;
  // Pits have no floor at all; a drop onto a floor needs no jump.
  { const f = floorAt(G, p.x + dir * .55, p.y); if (f < -50 || p.y > -12 && f < -12 && p.x < 350) return true; }
  const x = p.x + dir * .95;
  return G.solids.some(s => !s.off && !['ledge', 'crumble', 'lift', 'void', 'ceil'].includes(s.kind) && x > s.x0 && x < s.x1 && s.y1 > p.y + .2 && s.y1 < p.y + 2.5 && s.y0 < p.y + 1);
}

// Would a throw with these keys end on a ring? By smart aim, or drawn to one on its way.
const toRing = (G, i) => G.grip.smart && G.keep.chain && !!path(G, i).ring;

// Turns intentions (go, face, shoot, recall, jump) into buttons.
export function press(G, { go = 0, shoot = null, face = 1, recall = false, jump = false, retreat = false }) {
  const p = G.p, s = G.s, i = idle(), pulse = Math.round(G.t / DT) % 4 < 2;
  if (go < 0 && retreat && floorAt(G, p.x - 1.2, p.y) < p.y - 1.2) go = 0;
  if (shoot && s.st === 'home') {
    // Movement turns the body before the throw leaves it, so never walk against the throw.
    if (go !== face) go = p.f === face ? 0 : face;
    i.u = shoot === 'up'; i.d = shoot === 'low'; i.throw = pulse;
  } else if (recall && s.st === 'fly') i.throw = pulse;
  if (go && !retreat && p.ground && ahead(G, go)) jump = true;
  // Airborne over nothing: keep going.
  if (!p.ground && floorAt(G, p.x, p.y) < p.y - 3.5 && !go) go = p.f;
  i.l = go < 0; i.r = go > 0;
  i.jump = (jump && !(p.ground && p.jHeld)) || (!p.ground && p.jHeld && p.vy > 0);
  // No throw of his at an enemy is meant for a ring. Where it would end on one: flat, if that misses it, else not at all.
  if (shoot && i.throw && toRing(G, i)) { i.u = false; if (toRing(G, i)) i.throw = false; }
  return i;
}

const near = (G, list) => list.sort((a, b) => Math.abs(a.x - G.p.x) - Math.abs(b.x - G.p.x))[0];
const foes = G => G.en.filter(e => e.live && e.k !== 'rock' && e.k !== 'pall' && !e.ride);

const roof = (G, e) => G.solids.find(s => !s.off && Math.abs(s.y1 - e.y) < .05 && e.x > s.x0 && e.x < s.x1);

// A pallbearer alone on a roof is fought like the one of a yard, but never backwards off the roof.
function lonePall(G) {
  const p = G.p, e = G.en.find(e => e.k === 'pall' && e.live && e.range && !e.form);
  if (!e || Math.abs(p.y - e.y) > 4 || p.x > e.x + e.w || e.x - p.x > 9) return null;
  const a = roof(G, e);
  if (!a || p.x < a.x0 || !p.ground && p.x < a.x0 + 1.5) return null;
  const i = fightCoffin(G, e);
  if (i.l && p.x < a.x0 + 1) { i.l = false; if (p.ground) i.jump = false; }
  return i;
}

export function fightCoffin(G, pall) {
  // a: the ground he fights on: the yard, or for one who keeps to his stretch of a roof the roof itself.
  const p = G.p, s = G.s, dx = pall.x - p.x, dir = sgn(dx), dist = Math.abs(dx), a = pall.range ? roof(G, pall) : G.L.MARKS.arena;
  const want = { go: dist < 3.8 ? -dir : dist > 5 ? dir : 0, face: dir, retreat: false };
  if ((pall.act === 'wind' || pall.act === 'shove') && dist - pall.w < 4) want.go = -dir;
  if (s.st === 'home' && dist > 3.1 && dist < 5.6) want.shoot = 'up';
  const beyond = (s.x - pall.x) * dir;
  want.recall = s.st === 'fly' && ((beyond > pall.w + .8 && s.y - p.y < 2.6) || s.idle > 1.6);
  // With the back to the gate only a jump gives the throw enough height.
  if ((dir > 0 ? p.x - a.x0 : a.x1 - p.x) < 1.5 && dist < 3.8) { want.jump = p.ground; want.go = 0; want.shoot = 'up'; }
  const add = near(G, foes(G).filter(e => e.form && Math.abs(e.x - p.x) < 6));
  if (add) {
    const k = aim(G, add);
    if (k) { want.shoot = k; want.face = sgn(add.x - p.x); }
    if (Math.abs(add.x - p.x) < 1.7 && add.y < p.y + 1) want.jump = p.ground;
  }
  return press(G, want);
}

// Which floor of a chain comes next? Told by the height of the floor last stood on, and x.
function hopping(G) {
  const p = G.p;
  // Airborne beyond the ends of the floor left behind, the height alone decides.
  for (const slack of p.ground ? [.4] : [.4, 5]) for (const floors of G.L.HOPS) {
    const k = floors.findIndex(f => Math.abs(f.y - p.base) < .05 && p.x > f.x0 - slack && p.x < f.x1 + slack);
    if (k >= 0 && k < floors.length - 1) return { from: floors[k], to: floors[k + 1], first: k === 0 };
  }
  return null;
}

// Coffin lifts: wait at the edge, board when level, stand in the middle, leave when level again.
function coffins(G, want) {
  const p = G.p;
  for (const l of G.lifts) {
    const mid = (l.x0 + l.x1) / 2, level = y => [0, .5].every(a => Math.abs(liftHeight(l, G.t + a, G.L.LIFT) - y) < .01);
    if (p.on === l) {
      want.jump = false; want.retreat = false;
      if (l.sink ? l.st === 'bottom' : l.ride ? l.st === 'top' : level(l.high)) { want.go = 1; return; }
      want.go = Math.abs(mid - p.x) > .6 ? sgn(mid - p.x) : 0;
      // A stone coming down: step to the far side of the lid.
      const r = G.en.find(e => e.live && e.k === 'rock' && e.loose && Math.abs(e.x - p.x) < 1.3);
      if (r) want.go = r.x > mid ? (p.x > l.x0 + .5 ? -1 : 0) : p.x < l.x1 - .5 ? 1 : 0;
      if ((l.ride || l.sink) && l.st === 'wait') want.shoot = null;
      return;
    }
    if (!l.ride && !l.sink && p.ground && p.x < l.x0 + .1 && p.x > l.x0 - 4 && Math.abs(p.y - l.low) < .1) {
      want.jump = false; want.retreat = false;
      want.go = level(l.low) || p.x < l.x0 - 1.2 ? 1 : p.x > l.x0 - .6 ? -1 : 0;
      return;
    }
  }
}

// Where to walk and whether to jump to get from one floor of a climb to the next.
export function toward(G, { from, to }, rush) {
  const p = G.p, mid = (to.x0 + to.x1) / 2, under = p.x > to.x0 + .3 && p.x < to.x1 - .3;
  const dir = under ? sgn(mid - p.x) : sgn(clamp(p.x, to.x0 + .5, to.x1 - .5) - p.x);
  if (!p.ground) { const tx = clamp(p.x, to.x0 + .9, to.x1 - .9); return { go: Math.abs(tx - p.x) < .15 ? 0 : sgn(tx - p.x), dir, jump: false }; }
  const gap = Math.max(to.x0 - p.x, p.x - to.x1, 0), edge = dir > 0 ? from.x1 : from.x0, room = dir * (edge - p.x);
  // A leap from a gallery's end needs a run-up: step back if the landing took all the speed.
  const slow = dir * p.vx < 4 && room < 1, backing = dir * p.vx < -.5 && room < 1.8;
  if (!under && !rush && gap > 1.8 && (slow || backing)) return { go: -dir, dir, jump: false };
  return { go: dir, dir, jump: under || gap <= .5 || room < .45 };
}

// The quarter only (a level with HOOPS): what is seen coming there. A nail at his height: up in time, on the spot. The hearse:
// the sign says when its stretch of the street kills; go through before, or wait short of it.
function watch(G, i) {
  const p = G.p, k = G.cross;
  if (k) {
    const c = G.L.CROSSINGS[k.i], a = c.x0 - p.w - .3, b = c.x1 + p.w + .3, left = c.warn - k.t, over = c.warn + c.live - k.t;
    if (p.y < c.y + 4.2 && p.x < b) {
      if (p.x < a) { if ((b - p.x) / 6 + .2 > left && (a - p.x) / 6 < over + .1) i = { ...i, l: p.x > a - 1, r: false, jump: false }; }
      else if ((b - p.x) / 6 + .1 > left) { const back = p.x - a < b - p.x; i = { ...i, l: back, r: !back }; }
      else i = { ...i, l: false, r: true };
    }
  }
  const due = G.nails?.some(n => {
    const d = (p.x - n.x) * n.d, v = TACKER.v - p.vx * n.d;
    return d > 0 && Math.abs(n.y - p.y - TACKER.y) < .4 && d - .55 < v * .22;
  });
  if (due && p.ground && !p.jHeld) i = { ...i, l: false, r: false, jump: true };
  return i;
}

export function bot(G) {
  const p = G.p;
  if (G.phase !== 'play' || p.dead) return idle();
  if (G.drill) return coach(G);
  if (!G.L.HOOPS.length) return walker(G);
  const i = walker(G);
  // Airborne with the jump just begun: hold it, or the nail is not cleared.
  if (!p.ground && p.jHeld && p.vy > 0) i.jump = true;
  return watch(G, i);
}

function walker(G) {
  const p = G.p, s = G.s;
  const way = belowWay(G) ?? worksWay(G) ?? vaultWay(G) ?? bossWay(G);
  if (way) return way;
  // A head bitten in passing, on no way of his: back with it.
  if (s.st === 'bite' && !G.L.HOOPS.some(w => w.rings.includes(s.ring.id))) return off(G);
  const pall = G.en.find(e => e.k === 'pall' && e.live && e.form);
  if (pall && (G.form.st === 'enter' || G.form.st === 'fight')) return fightCoffin(G, pall);
  const hoop = lonePall(G) ?? hoopWay(G);
  if (hoop) return hoop;

  const hop = hopping(G), path = hop && toward(G, hop, p.on?.kind === 'crumble'), head = path ? path.dir : 1;
  const want = path ? { go: path.go, face: head, jump: path.jump } : { go: 1, face: 1 };
  want.recall = s.st === 'fly' && s.idle > .75;
  const e = near(G, foes(G).filter(e => {
    const fwd = (e.x - p.x) * head;
    return e.form ? Math.abs(fwd) < 30 : fwd > -3.5 && fwd < 8.5 && e.y - p.y > -1.5 && e.y - p.y < 5;
  }));
  if (e) {
    const dx = e.x - p.x, d = Math.abs(dx), dir = sgn(dx), level = Math.abs(e.y - p.y) < 1.4;
    if (e.form) want.go = dir;
    const k = s.st === 'home' ? aim(G, e) : null;
    if (k) { want.shoot = k; want.face = dir; }
    if (e.k === 'bat') {
      if (d < 5) want.go = 0;
      if (d < 1.6 && level && s.st !== 'home') want.jump = p.ground;
    } else if (level) {
      if (d < 3.6 && p.ground) want.go = 0;
      if (d < 2.4 && s.st !== 'home') { want.go = -dir; want.retreat = true; }
      if (d < 1.7) { want.jump = p.ground; want.go = dir; want.retreat = false; }
      // A Tacker is not run into, nor jumped onto over his board: stand where a throw gets him, and wait for the head.
      if (e.k === 'tacker' && p.ground && d > 2.4 && d < 6 && (k || s.st !== 'home')) { want.go = 0; want.jump = false; }
    }
  }
  for (const r of G.en) if (r.live && r.k === 'rock' && r.st === 1 && r.x > p.x - .8 && r.x - p.x < 2.6) { want.go = r.x - p.x < 1.5 ? -1 : 0; want.retreat = true; }

  const g = G.gate;
  if (!g.lever && !e && p.x < g.x0 && g.x0 - p.x < 9 && p.y < -4) {
    const d = g.x0 - p.x;
    want.go = d < 3 ? -1 : d > 5.5 ? 1 : p.f === 1 ? 0 : 1; want.face = 1; want.recall = false;
    if (d >= 3 && d <= 5.5 && p.ground) want.shoot = 'low';
  }
  if (g.lever && g.open < .5 && p.x < g.x0 && g.x0 - p.x < 1.5 && p.y < -4) want.go = 0;

  const b = G.L.MARKS.bell;
  if (b && G.bell.st === 'wait' && !e && b.x - p.x < 8 && p.y > b.y - 8) {
    const d = b.x - p.x;
    want.go = d < 2.3 ? -1 : d > 3.5 ? 1 : p.f === 1 ? 0 : 1; want.face = 1;
    if (d >= 2.3 && d <= 3.5 && p.ground) want.shoot = 'up';
  }
  // On a shaking step there is no time for anything but the next leap (a throw ahead is fine, turning round is not).
  if (path && (p.on?.kind === 'crumble' || (p.base > hop.from.y - .1 && G.crumbles.includes(p.on)))) {
    want.go = path.go; want.jump = path.jump; want.retreat = false;
    if (want.face !== path.go) want.shoot = null;
    want.face = path.go;
  }
  // A step still missing: wait below the first one until it is back.
  if (hop?.first && (hop.from.y === 3 || G.L.HOOPS.length) && p.ground && G.crumbles.some(c => c.st !== 'idle') && p.x < hop.to.x0 + 9) {
    const x = hop.to.x0 - 1.5;
    if (G.crumbles.some(c => c.x0 === hop.to.x0)) { want.go = Math.abs(x - p.x) > .3 ? sgn(x - p.x) : 0; want.jump = false; }
  }
  // The bell has been struck: into the shaft, whose coffin goes down.
  const shaft = G.lifts.find(l => l.sink), mid = shaft && (shaft.x0 + shaft.x1) / 2;
  if (shaft && G.bell.st === 'struck' && p.y > shaft.high - 4 && p.x > shaft.x0 - 6 && p.x < shaft.x1) { want.go = Math.abs(mid - p.x) > .5 ? sgn(mid - p.x) : 0; want.jump = false; }
  coffins(G, want);
  return press(G, want);
}

// Up the hidden ledges, from in front of the first to the last but one. Null: not climbing them.
export function climbSecret(G) {
  const p = G.p, ledges = G.L.SOLIDS.filter(l => l.secret && l.kind === 'ledge'), first = ledges[0];
  if (!first) return null;
  const on = ledges.findIndex(l => p.ground && Math.abs(p.y - l.y1) < .01 && p.x > l.x0 - .35 && p.x < l.x1 + .35);
  if (on === ledges.length - 1) return null;
  if (on >= 0) return press(G, { go: 1, jump: p.x >= ledges[on].x1 - .8 });
  // The long way there, over the mausoleum and all, is the ordinary bot's job.
  if (p.x < first.x0 - 6 || p.x > 130) return null;
  if (p.ground && p.y < 1) {
    if (p.vx > 3 && p.x > first.x0 - .8 && p.x < first.x0 + .3) return press(G, { go: 1, jump: true });
    // Too close or too slow for the run-up: step back first.
    return press(G, { go: p.x > first.x0 - 2.2 && p.vx <= 3 ? -1 : 1 });
  }
  return press(G, { go: 1 });
}

// The way to the tooth: climb the four ledges, crack the blank wall three times, jump in.
export function secretScript(G) {
  const p = G.p, s = G.s;
  if (p.dead || G.teeth.includes(G.L.SECRET?.tooth)) return idle();
  const { SOLIDS, MARKS } = G.L, ledges = SOLIDS.filter(l => l.secret && l.kind === 'ledge'), top = ledges[ledges.length - 1];
  if (!top || !MARKS.blankWall) return bot(G);
  if (p.ground && Math.abs(p.y - top.y1) < .01 && p.x > MARKS.blankWall.x) return press(G, { go: 1 });
  if (p.ground && Math.abs(p.y - top.y1) < .01 && p.x > top.x0 - .35) {
    if (G.wall.hits >= 3) return press(G, { go: 1, jump: p.x >= top.x1 - .6 });
    const go = p.x < 113 ? 1 : p.x > 114 ? -1 : 0;
    return press(G, { go, face: 1, shoot: go ? null : 'flat', recall: s.idle > .6 });
  }
  return climbSecret(G) ?? bot(G);
}
