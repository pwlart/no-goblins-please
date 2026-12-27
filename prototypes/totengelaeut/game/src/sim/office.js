// The turning door at the foot of the tower and the office behind it. Numbers: OFFICE in levels/secrets.js. Half done, in
// G.half: stone { t, home } (the first knock: how long ago, and whether the head has been back since), turn { t } (the door
// going round) and out (how long he has walked against it from within).
import { DT, emit } from './core.js';
import { letGo } from './chain.js';
import { bootOn } from './boot.js';

// Puts him somewhere else, whole and with his head on: through the door here, by basket and shroud on the roofs.
export function put(G, x, y, f = G.p.f) {
  letGo(G, true); bootOn(G);
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, f, ground: true, on: null, coyote: 0, buf: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
}

// Asked by the head: does the turning door hold it? The head in its foot stays there while it goes round.
export const doorHolds = G => !!G.half?.turn;

// The door is stiff: the first low throw at its foot rocks it, a second one soon after sets it turning, and while it turns
// whoever pushes gets in. Until then it changes nothing: one stray throw leaves the run as it was. Out: against it from within.
export function office(G, inp) {
  const F = G.L.OFFICE, p = G.p, s = G.s, i = F.inside;
  if (p.dead || G.phase === 'end') return forgetOffice(G);
  const R = G.half?.stone;
  if (R) { if (s.st !== 'fly') R.home = true; if ((R.t += DT) > F.again) delete G.half.stone; }
  if (!G.half?.turn && s.st === 'fly' && s.low && s.y < F.y + 1.6 && G.ev.some(e => e.type === 'knock' && Math.abs(e.x + s.r - F.x) < .01 && Math.abs(e.y - s.y) < .5)) {
    // Only another throw counts as the second: the head must have stopped flying in between.
    if (G.half?.stone?.home) { delete G.half.stone; G.half.turn = { t: 0 }; s.vx = 0; s.vy = Math.min(s.vy, 0); emit(G, 'turn', F.x, F.y, { n: 2 }); }
    else if (!G.half?.stone) { (G.half ||= {}).stone = { t: 0 }; emit(G, 'turn', F.x, F.y, { n: 1 }); }
  }
  const T = G.half?.turn;
  if (T) {
    T.t += DT;
    if (inp.r && p.ground && Math.abs(p.y - F.y) < .1 && p.x > F.x - p.w - .06 && p.x < F.x) { delete G.half.turn; put(G, i.x, i.y, 1); return emit(G, 'inside', p.x, p.y, { in: true }); }
    if (T.t >= F.t) { delete G.half.turn; if (s.st === 'fly') { s.vx = -7; s.vy = 4; s.idle = .4; } }
  }
  if (p.ground && inp.l && Math.abs(p.y - i.y) < .1 && p.x > i.x - 3 && p.x < i.x - .69) {
    const h = (G.half ||= {}); h.out = (h.out || 0) + DT;
    if (h.out > .3) { delete h.out; put(G, F.outside.x, F.outside.y, -1); emit(G, 'inside', p.x, p.y, { in: false }); }
  } else if (G.half) delete G.half.out;
}

export function forgetOffice(G) { if (G.half) for (const k of ['stone', 'turn', 'out']) delete G.half[k]; }
