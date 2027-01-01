// The clothes line in a gap between two roofs (L.NETS: { id, x0, x1, y, to, time }): whoever falls past y is caught and
// thrown into a flat (levels/flats.js), which costs him nothing. G.flat is there only while something is under way; on the
// line it is { id, st: 'line', t, from } with G.phase 'line', where no key moves him and nothing hurts him.
// In the flats live two residents: in their room (the net's `room`) without their egg, he has G.flat again, and it is theirs.
// The collector, { id, st: 'shelf', own, n, t, on, wait }: the head is 'stolen' and lies at place `own` of net.shelf, five
// skulls of which only his has eyes that burn (on); n mistakes made, t seconds at this place, wait: no call counts yet.
// The widow's husband, { id, st: 'run' | 'stun' | 'bed', x, d, hits, t, rise, ready } in net.run: x and d where and which way,
// t seconds in this st, rise: of his climbing out still to come, ready: the head has been home, so its next touch counts.
import { DT, clamp, sgn, emit, hitBox } from './core.js';
import { letGo } from './chain.js';
import { find } from './secrets.js';

export const SHELF = { order: [3, 1, 4, 0, 2], on: .9, off: .7, reach: .9, wait: 1.2 };
export const HUSBAND = { rise: .6, run: 4.6, stun: .8, bed: 9, w: .35, h: 1.6, flying: 2 }; // flying: a slower head only lies there

// One this far under the line has not just fallen past it: the laundry cellar lies under one gap.
export const CATCH = 3;
// How high the line throws him over the straight way.
const HUMP = 1.5;

const net = (G, id) => G.L.NETS.find(n => n.id === id);
function carry(G) { const p = G.p; Object.assign(G.s, { st: 'home', x: p.x + p.f * .05, y: p.y + 1.3, vx: 0, vy: 0, a: 0, idle: 0 }); }
function stand(p, x, y, ground) { Object.assign(p, { x, y, base: y, vx: 0, vy: 0, ground, on: null, coyote: 0, buf: 0 }); }

const inRoom = (p, r) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 - .5 && p.y < r.y1;
function perch(G, S, i) { Object.assign(G.s, { st: 'stolen', x: S.x[i], y: S.y, vx: 0, vy: 0, a: 0, idle: 0 }); }
// The end of a resident's state, however it comes: a skull still on the shelf is his again.
function leave(G) { if (G.flat?.st === 'shelf') carry(G); delete G.flat; }
// Whoever lives in the room he stands in, without the egg, is there; the collector takes the skull once it is at home.
function meet(G) {
  const p = G.p, n = p.ground && G.L.NETS.find(n => inRoom(p, n.room) && !G.keep.eggs.includes(n.id));
  if (!n) return;
  if (!n.shelf) G.flat = { id: n.id, st: 'run', x: n.run.coffin, d: -1, hits: 0, t: 0, rise: HUSBAND.rise, ready: true };
  else if (G.s.st === 'home') {
    G.flat = { id: n.id, st: 'shelf', own: SHELF.order[0], n: 0, t: 0, on: true, wait: 0 };
    perch(G, n.shelf, G.flat.own);
  }
}

const egg = (G, id) => { const e = G.L.EGGS.find(e => e.id === id); return [e.x, e.y]; };

// J calls the nearest skull beside him: his own flies home, a wrong one bites and his moves on.
function collector(G, n, press, hurt) {
  const f = G.flat, p = G.p, S = n.shelf, C = SHELF;
  f.t += DT; f.wait = f.wait - DT > 1e-9 ? f.wait - DT : 0;
  const i = press && !f.wait ? S.x.findIndex(x => Math.abs(p.x - x) <= C.reach + 1e-9) : -1;
  if (i === f.own) {
    delete G.flat; Object.assign(G.s, { st: 'back', idle: 0 }); emit(G, 'mine', G.s.x, G.s.y);
    return find(G, f.id, ...egg(G, f.id));
  }
  if (i >= 0) { f.own = C.order[++f.n % C.order.length]; f.t = 0; f.wait = C.wait; emit(G, 'wrong', S.x[i], S.y, { i }); hurt(G, sgn(p.x - S.x[i])); }
  f.on = Math.round(f.t / DT) % Math.round((C.on + C.off) / DT) < Math.round(C.on / DT); // in ticks, or the sum drifts
  perch(G, S, f.own);
}

// The husband runs up and down; a flying head stops him and turns him to the coffin, the second one sends him into it.
function husband(G, n, hurt) {
  const f = G.flat, p = G.p, s = G.s, R = n.run, C = HUSBAND, y = n.room.y0;
  f.t += DT;
  if (f.st === 'bed') { // nothing about him can hurt any more
    const to = R.coffin - f.x, v = C.bed * DT;
    if (Math.abs(to) > v) { f.x += sgn(to) * v; return; }
    delete G.flat; emit(G, 'lid', R.coffin, y);
    return find(G, f.id, ...egg(G, f.id));
  }
  if (f.rise) f.rise = f.rise - DT > 1e-9 ? f.rise - DT : 0;
  if (f.st === 'stun') { if (f.t >= C.stun - 1e-9) { f.st = 'run'; f.t = 0; } }
  else if (!f.rise) {
    f.x += f.d * C.run * DT;
    if (f.d > 0 ? f.x >= R.x1 : f.x <= R.x0) { f.x = clamp(f.x, R.x0, R.x1); f.d = -f.d; }
  }
  if (s.st === 'home') f.ready = true;
  else if (f.ready && s.st === 'fly' && Math.hypot(s.vx, s.vy) > C.flying && Math.abs(s.x - f.x) < C.w + s.r && s.y > y - s.r && s.y < y + C.h + s.r) {
    f.ready = false; f.t = 0; f.st = ++f.hits < 2 ? 'stun' : 'bed'; f.d = sgn(R.coffin - f.x);
    emit(G, 'knock', s.x, s.y, { v: Math.abs(s.vx) }); s.vx *= -.35; s.vy = Math.max(s.vy, 4);
    if (f.st === 'bed') return;
  }
  if (!f.rise && hitBox(p, f.x - C.w, f.x + C.w, y + .08, y + C.h * .85)) hurt(G, sgn(p.x - f.x));
}

// Once per tick, after the hero. press: J has just gone down. hurt: sim.js.
export function flats(G, inp, press, hurt) {
  const p = G.p, f = G.flat;
  if (G.phase === 'line') {
    const n = net(G, f.id), k = (f.t += DT) / n.time, lerp = (a, b) => a + (b - a) * k;
    p.jHeld = inp.jump; // a jump held through the throw does not fire on landing
    if (f.t >= n.time - 1e-9) { land(G, n); return meet(G); }
    stand(p, lerp(f.from.x, n.to.x), lerp(f.from.y, n.to.y) + HUMP * 4 * k * (1 - k), false); carry(G);
    return;
  }
  if (p.dead || G.phase !== 'play') return;
  const n = G.L.NETS.find(n => p.x > n.x0 && p.x < n.x1 && p.y < n.y && p.y > n.y - CATCH);
  if (!n) {
    if (!f) return meet(G);
    const m = net(G, f.id);
    // Out of the room, or the head put back by another rule (the test mode's rescue): the state ends and may begin anew.
    if (!inRoom(p, m.room) || m.shelf && G.s.st !== 'stolen') return leave(G);
    return m.shelf ? collector(G, m, press, hurt) : husband(G, m, hurt);
  }
  // The head comes home at once, whatever it was at, and a blow that had him is over.
  letGo(G, true);
  if ('next' in G.s) G.s.next = null; // and a throw asked for before the fall is not thrown in the flat
  stand(p, p.x, p.y, false); Object.assign(p, { hang: false, onSkull: false, fling: false, slip: 0, freeze: 0, thr: 0 });
  for (const k of ['bare', 'wide', 'wet', 'in']) delete G.s[k];
  carry(G);
  G.flat = { id: n.id, st: 'line', t: 0, from: { x: p.x, y: p.y } }; G.phase = 'line';
  emit(G, 'line', p.x, p.y, { id: n.id });
}

function land(G, n) {
  const p = G.p;
  stand(p, n.to.x, n.to.y, true); carry(G);
  delete G.flat; G.phase = 'play';
  emit(G, 'indoors', p.x, p.y, { id: n.id });
}

// A new life has only to forget the throw or the resident; a tester who switches the mode on the way has the throw finished
// for him (spot.js).
export function forgetFlat(G) { if (G.phase === 'line') land(G, net(G, G.flat.id)); leave(G); }
// A flat's door and stairs go with its egg (sim.js sync). Where the egg can go while he stands behind the door (the test mode
// switched off), he would be shut in: he is set down where the line sets a man down, and his head with him.
export function unshut(G) {
  const p = G.p, n = G.L.NETS.find(n => !G.keep.eggs.includes(n.id) && inRoom(p, n.behind));
  if (!n) return;
  Object.assign(p, n.to, { base: n.to.y, vx: 0, vy: 0, ground: true, on: null, hang: false, onSkull: false, fling: false });
  Object.assign(G.s, { st: 'home', x: n.to.x, y: n.to.y + 1.3, vx: 0, vy: 0 });
}
