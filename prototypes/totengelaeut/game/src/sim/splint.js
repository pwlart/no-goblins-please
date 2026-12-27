// Madame Splint, the funeral that will not wait: three phases in the arena in front of the open grave. MARKS.splint names the
// place: x0, x1: between the two doors, y: the road, trigger: who passes it has the fight, stops: where she comes to rest at
// either end, start: where she waits before the first charge, edge, grave: where the horses stop, and the hearse does not.
// G.boss is there only in a level that has the mark. st: wait -> fight -> done, for good once `splint` is in keep.eggs.
// act: horn -> charge -> stand, in phase 3 with swing -> charge between; turn: from one phase to the next; phase 2: park ->
// ready -> park or, after a raised coffin, open, and slump once the brake is kicked; fall: into the grave. t: seconds in it.
// x: the middle of the coach, d: where the horses look, hp: what the phase still needs, cargo: the coffins on the road,
// clean: no armour lost yet. n: coffins sent, in phase 3 charges driven, pass: charges of this round, spent: the head has had its hit since it left home.
// Same law as sim.js; no solid of its own but the two doors (DOORS.splint), and everything goes with a death.
import { DT, sgn, clamp, emit, hitBox } from './core.js';
import { hurt } from './sim.js';
import { approach, keys, dir, keeps, off } from './ways.js';

// Everything along the road is measured from the middle of the coach, everything upwards from the road.
export const SPLINT = {
  coach: 2, high: 2.6, horses: 5.5, back: 2, speed: 13,
  seat: 1.6, body: .5, reach: .65, box: [2.6, 3.9], // the driver: half width for touching her, and for the head
  horn: 2.6, stand: 3.4, turn: 1.2, swing: .7, slump: 3,
  every: 1.6, sign: .6, // from coffin to coffin, and the sign before each
  tail: 3, half: 1, low: { v: 8, y0: 0, y1: .9 }, raised: { v: 5, y0: .75, y1: 1.7 }, // where a coffin comes out, half its length
  brake: { x0: -3, x1: -2, top: .7 }, slumped: { x0: -3.4, x1: -2.2, y0: .8, y1: 2.4 },
  wall: -2.3, sweep: 14, // parked: from here on the tailboard sweeps, units a second
  hits: [2, 3, 3],
};
const S = SPLINT, LOW = [false, false, true]; // low, low, raised

// With every new life she waits again, or lies where she fell. An open fight ends with it.
export function summon(G) {
  const m = G.L.MARKS.splint, open = G.boss?.st === 'fight', over = G.keep.eggs.includes('splint');
  if (!m) return;
  G.boss = { st: over ? 'done' : 'wait', phase: over ? 3 : 1, x: over ? m.grave : m.start, d: over ? 1 : -1, act: over ? 'fall' : 'horn', t: 0, hp: over ? 0 : S.hits[0], cargo: [], clean: true, n: 0, pass: 0, spent: false };
  if (open) emit(G, 'gate', m.x0, m.y, { open: true });
}

const to = (b, act) => { b.act = act; b.t = 0; };
const seat = b => b.x + b.d * S.seat;
const blast = (G, b, n) => emit(G, 'horn', b.x, G.L.MARKS.splint.y + S.high, { n });
const honk = (G, b, d) => { b.d = d; b.pass = 0; to(b, 'horn'); blast(G, b, 1); };
const parked = (b, m) => b.phase === 2 && b.x === m.stops[1] && b.act !== 'horn' && b.act !== 'charge';

// The phase is won: the next one begins with a turn in which nothing hurts and nothing counts, or she drives into the grave.
function next(G, b, m) {
  if (b.phase < 3) {
    emit(G, 'phase', b.x, m.y, { n: ++b.phase, cargo: b.cargo });
    Object.assign(b, { hp: S.hits[b.phase - 1], cargo: [], n: 0, pass: 0 });
    return to(b, 'turn');
  }
  b.st = 'done'; to(b, 'fall');
  for (const id of b.clean ? ['splint', 'pin'] : ['splint']) if (!G.keep.eggs.includes(id)) { G.keep.eggs.push(id); emit(G, 'egg', seat(b), m.y + S.box[0], { id }); }
  emit(G, 'gate', m.x0, m.y, { open: true });
}

// Where she drives and what she does, by the clock alone.
function drive(G, b, m) {
  const [left, right] = m.stops, was = b.t;
  b.t += DT;
  if (b.act === 'horn') {
    if (was < S.horn / 2 && b.t >= S.horn / 2) blast(G, b, 2);
    if (b.t > S.horn) { to(b, 'charge'); emit(G, 'charge', b.x, m.y, { d: b.d }); }
  } else if (b.act === 'charge') {
    const end = b.d > 0 ? right : left;
    b.x += b.d * S.speed * DT;
    if ((end - b.x) * b.d > 0) return;
    b.x = end; b.pass++; if (b.phase === 3) b.n++;
    emit(G, 'brake', b.x, m.y, { d: b.d });
    if (b.phase === 3 && b.pass === 1) to(b, 'swing');
    else if (b.phase === 2) to(b, 'park');
    else if (b.hp <= 0 && !G.p.dead) next(G, b, m); // the last hit fell on the way, and he lived to see it count
    else to(b, 'stand');
  } else if (b.act === 'swing') { if (b.t > S.swing) { b.d *= -1; to(b, 'charge'); emit(G, 'charge', b.x, m.y, { d: b.d }); } }
  else if (b.act === 'stand') { if (b.t > S.stand) honk(G, b, -b.d); }
  else if (b.act === 'turn') {
    if (b.t <= S.turn) return;
    if (b.phase === 3) honk(G, b, -1);
    else if (b.x === right) { b.d = 1; to(b, 'park'); } else honk(G, b, 1);
  } else if (b.act === 'park') { if (b.t >= S.every - S.sign) { to(b, 'ready'); emit(G, 'ready', b.x - S.tail, m.y, { raised: LOW[b.n % 3] }); } }
  else if (b.act === 'ready') {
    if (b.t < S.sign) return;
    const c = { x: b.x - S.tail, raised: LOW[b.n++ % 3] };
    b.cargo.push(c); to(b, c.raised ? 'open' : 'park'); emit(G, 'cargo', c.x, m.y, { raised: c.raised });
  } else if (b.act === 'open') { if (!b.cargo.length) to(b, 'park'); }
  else if (b.act === 'slump') { if (b.t > S.slump) to(b, 'park'); }
}

const meets = (s, x0, x1, y0, y1) => s.x + s.r > x0 && s.x - s.r < x1 && s.y + s.r > y0 && s.y - s.r < y1;
const bounce = s => { s.vx *= -.35; s.vy = Math.max(s.vy, 4); };

// What she does to him. Only a charge hurts; the parked coach is the end of the arena, at any height, and pushes without harm.
function press(G, b, m) {
  const p = G.p, y = m.y;
  if (b.act === 'charge') {
    const nose = b.x + b.d * S.horses, mid = seat(b), [y0, y1] = S.box;
    if (hitBox(p, b.x - S.coach, b.x + S.coach, y, y + S.high) || hitBox(p, Math.min(b.x, nose), Math.max(b.x, nose), y, y + S.back) || hitBox(p, mid - S.body, mid + S.body, y + y0, y + y1)) hurt(G, sgn(p.x - b.x));
  }
  const wall = b.x + S.wall;
  // What he ran or swung in this tick goes on top, or a fast one would get past it for a moment.
  if (parked(b, m) && p.x > wall) { p.x = Math.max(wall, p.x - (S.sweep + Math.max(p.vx, 0)) * DT); p.vx = Math.min(p.vx, 0); }
}

function cargo(G, b, m) {
  const p = G.p, s = G.s;
  b.cargo = b.cargo.filter(c => {
    const o = c.raised ? S.raised : S.low, y0 = m.y + o.y0, y1 = m.y + o.y1;
    c.x -= o.v * DT;
    if (!p.dead && hitBox(p, c.x - S.half, c.x + S.half, y0, y1)) hurt(G, -1);
    if (!p.dead && s.st === 'fly' && meets(s, c.x - S.half, c.x + S.half, y0, y1)) {
      // No head gets through a coffin: it is thrown back to the side it came from.
      const d = s.x < c.x ? -1 : 1, hard = s.vx * d < 0;
      s.x = d < 0 ? Math.min(s.x, c.x - S.half - s.r) : Math.max(s.x, c.x + S.half + s.r); s.vx = d < 0 ? -6 : Math.abs(s.vx) * .5;
      if (hard) emit(G, 'block', s.x, s.y, { by: 'cargo' });
    }
    return c.x > m.x0 - 2 * S.half;
  });
}

// Is a head at s on what counts of her as she stands: the driver, or in phase 2 her back when she has slumped?
function inBox(b, m, s) {
  const y = m.y, k = S.slumped;
  if (b.phase === 2) return b.act === 'slump' && s.vx > 0 && meets(s, b.x + k.x0, b.x + k.x1, y + k.y0, y + k.y1);
  return meets(s, seat(b) - S.reach, seat(b) + S.reach, y + S.box[0], y + S.box[1]);
}
// Can she be hit at all this moment?
const reachable = (b, m) => b.hp > 0 && b.act !== 'turn' && b.x <= m.stops[1];
// Before her first drive of phase 3 nothing counts: he stands right under her then, and need only hammer.
const deaf = b => b.phase === 3 && b.act === 'horn' && !b.n;
// For sim.js's list of what takes a throw.
export function onHer(G, s) {
  const b = G.boss, m = G.L.MARKS.splint;
  return b?.st === 'fight' && reachable(b, m) && !deaf(b) && inBox(b, m, s);
}

// What his head does to her: one hit for every time it leaves home.
function struck(G, b, m) {
  const s = G.s, at = b.x, y = m.y;
  if (s.st === 'home') b.spent = false;
  const fly = s.st === 'fly' && Math.hypot(s.vx, s.vy) > 2, back = s.st === 'back';
  if (b.act === 'open' && s.st === 'fly' && s.low && s.vx > 0 && meets(s, at + S.brake.x0, at + S.brake.x1, y, y + S.brake.top)) {
    s.vx *= -.4; to(b, 'slump'); emit(G, 'slump', at + S.brake.x0, y);
  }
  if (!(fly || back) || b.spent || !reachable(b, m) || !inBox(b, m, s)) return;
  const mid = seat(b);
  if (b.phase === 3 && fly) {
    // The plate at her hat takes what comes in level, whether she looks ahead or back, as seen by her; what drops in from
    // above flies on past her and may be called back.
    const was = s.x - mid - (s.vx - (b.act === 'charge' ? b.d * S.speed : 0)) * DT;
    if (was * s.vx < 0 && Math.abs(was) >= S.reach + s.r) { bounce(s); emit(G, 'block', s.x, s.y, { by: 'hat' }); }
    return;
  }
  if (deaf(b)) return;
  b.hp--; b.spent = true; emit(G, 'bosshit', s.x, s.y, { phase: b.phase, hp: b.hp });
  if (fly) bounce(s);
  // In the middle of a charge she drives on to the end first.
  if (b.hp <= 0 && b.act !== 'charge' && b.act !== 'swing') next(G, b, m);
}

export function splint(G) {
  const b = G.boss, m = G.L.MARKS.splint, p = G.p;
  if (!b) return;
  if (b.st === 'wait') {
    if (p.dead || p.x < m.trigger || p.x > m.x1 - p.w) return;
    b.st = 'fight';
    emit(G, 'gate', m.x0, m.y, { open: false }); emit(G, 'phase', b.x, m.y, { n: 1, cargo: [] }); honk(G, b, -1);
  }
  if (b.st === 'done') {
    b.t += DT;
    if (b.x < m.grave && (b.x += S.speed * DT) >= m.grave) { b.x = m.grave; emit(G, 'buried', b.x, m.y); }
    return;
  }
  drive(G, b, m);
  if (b.st !== 'fight') return;
  if (!p.dead) press(G, b, m);
  cargo(G, b, m);
  if (G.ev.some(e => e.type === 'armour')) b.clean = false;
  if (!p.dead) struck(G, b, m);
}

// ---- The bot's part, without a memory: up on the own skull while she drives, a throw up from the right distance while she
// stands (in phase 3 over her, and home through her), and in phase 2 a jump at every coffin, the kick, the flat throws.
const CLIMB = 3, FROM = 7.4, OVER = 6.2, POST = 695, SHOOT = 699;
export function bossWay(G) {
  const b = G.boss, m = G.L.MARKS.splint, p = G.p, s = G.s, tap = !p.tHeld;
  if (b?.st !== 'fight') return null;
  if (b.act === 'turn') return keys();
  if (b.phase !== 2 || b.act === 'horn' || b.act === 'charge') {
    if (b.act === 'stand' && b.t <= S.stand - .3) {
      // Off the skull by a jump; off the chain by the button.
      if (p.onSkull || p.hang) return { ...(p.onSkull ? keys({ jump: true }) : off(G)), ...dir(sgn(seat(b) - p.x)) };
      let d = sgn(seat(b) - p.x);
      const want = b.phase === 3 ? OVER : FROM;
      // No room on this side of her: past her to the other one.
      if (seat(b) - d * want > m.x1 - 1 || seat(b) - d * want < m.x0 + 1) d = -d;
      if (!p.ground) return keys(dir(d));
      if (s.st === 'back') return keys();
      if (s.st === 'fly') return keys({ throw: tap && (b.phase === 3 ? (s.x - seat(b)) * d > .8 && s.vy < 0 : s.vy < -9 || Math.abs(s.vx) < 3) });
      return approach(G, seat(b) - d * want, d, .5) ?? keys({ u: true, throw: tap });
    }
    // Up and out of the way.
    const ring = G.L.RINGS.find(r => r.id === m.ring), side = p.x < ring.x ? -1 : 1, beside = Math.abs(p.x - ring.x), spot = ring.x + side * CLIMB;
    if (s.st === 'bite') return keys({ throw: keeps(G), u: !p.onSkull && s.fresh });
    if (s.st === 'back') return approach(G, spot, -side) ?? keys();
    if (s.st === 'fly') return keys({ throw: tap ? s.idle > .9 || s.vy < -6 : !G.grip.sticky && s.vy > -6 && s.idle < .9 });
    if (beside < CLIMB - .4 || beside > CLIMB + 1) return approach(G, spot, -side, .3) ?? keys();
    if (Math.abs(p.vx) > 1.5) return keys();
    return p.f === -side ? keys({ u: true, throw: tap }) : keys(dir(-side));
  }
  if (s.st === 'bite') return off(G);
  const c = b.cargo.filter(c => c.x > p.x - 1.2).sort((a, c) => a.x - c.x)[0], gap = c ? c.x - S.half - p.w - p.x : 99;
  // At a raised one only a jump towards it gets over.
  if (!p.ground) return keys({ jump: p.vy > 0, r: !!c?.raised });
  if (gap > 0 && gap < (c?.raised ? 2.75 : 2.2)) return keys({ jump: true, r: c.raised });
  if (b.act === 'slump') {
    if (s.st === 'fly') return keys({ throw: tap && s.idle > .35 });
    if (s.st !== 'home') return keys();
    const go = Math.abs(p.x - SHOOT) > 1.4 && approach(G, SHOOT, 1, .5);
    return go || (p.f === 1 ? keys({ throw: tap }) : keys(dir(1)));
  }
  if (s.st === 'fly') return keys({ throw: tap && (s.idle > 1.2 || s.vx < 0 && s.idle > .3) });
  if (b.act === 'open' && s.st === 'home' && gap > 2.4) return p.x < POST + 1 ? keys(dir(1)) : p.f === 1 ? keys({ d: true, throw: tap }) : keys(dir(1));
  return approach(G, POST, 1, .6) ?? keys();
}
