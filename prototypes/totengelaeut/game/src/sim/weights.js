// The vault's two rings that bear weight. Standing on the biting head draws something on a thin chain: at `hall` a coffin
// out of the rack, a ledge, at `bats` the slab before a closet. Hanging moves nothing. Same law as sim.js. Numbers: WEIGHTS
// in levels/secrets.js.
// Half done, in G.half.weights: hall, bats (seconds since that ring first bore him; what it moves stays moved), cloak
// { t, on } (the attendant is up; t: seconds of his round) and tended (his round is made, once a life), knocks, rapped
// (this throw has knocked) and privy { t, quiet } (since the door fell). Whatever forgets G.half puts everything back.
import { DT, emit } from './core.js';
import { has, find } from './secrets.js';
import { mend } from './collect.js';

// s: what is drawn has arrived; the ledge holds and the doorway is open from then on.
export const SLIDE = .6;
// The attendant, in seconds from the landing: he sits up, brushes, gives the armour, lies down again, the lid is shut.
export const ROUND = { up: .7, brush: 1.6, armour: 2.8, down: 8.4, done: 10.4 };
// The closet: seconds from the door's fall until the purse is held out, the egg.
export const PURSE = 1.8;

const drawn = (h, id) => h?.[id] >= SLIDE - 1e-9;

// The solids of the two rings: what the keep has for good, what G.half has for now.
function set(G) {
  const h = G.half?.weights;
  for (const s of G.solids) if (s.weight) s.off = drawn(h, s.weight) === (s.weight === 'bats');
  else if (s.privy) s.off = has(G, 'closet') || h?.knocks >= 3;
}

export function weights(G) {
  const W = G.L.WEIGHTS, p = G.p, s = G.s, C = W.closet;
  let h = G.half?.weights;
  const state = () => h ||= (G.half ||= {}).weights ||= {};
  if (s.st === 'bite' && p.onSkull && (s.ring.id === 'hall' || s.ring.id === 'bats') && h?.[s.ring.id] === undefined) {
    state()[s.ring.id] = 0; emit(G, 'weighed', s.ring.x, s.ring.y, { id: s.ring.id });
  }
  for (const id of ['hall', 'bats']) if (h?.[id] < SLIDE) h[id] += DT;
  // Nobody is shut in: whoever is in the closet or its doorway finds it open, and behind the door finds the door down. Such a
  // door has not been knocked down, so there is no hush money for it (quiet): else leaving the test mode in there would pay.
  if (p.x - p.w < C.x1 && p.x + p.w > C.x0 && p.y >= C.y0 - .1 && p.y < C.y1) {
    state().bats = SLIDE;
    if (p.x - p.w < C.door - .02 && !has(G, 'closet')) { h.knocks = 3; h.privy ||= { t: PURSE, quiet: true }; }
  }
  cloakroom(G, state, W.ledge);
  privy(G, state, C);
  set(G);
}

// He lands on the coffin: its lid lifts beside him, and the attendant does what he is there for. Gone before the armour,
// he is let go and the attendant lies down; the next landing starts over.
function cloakroom(G, state, L) {
  const p = G.p, on = !!G.half?.weights && p.ground && !p.dead && p.on?.weight === 'hall';
  let h = G.half?.weights, c = h?.cloak;
  if (!c) { if (on && !h.tended) state().cloak = { t: 0 }, emit(G, 'valet', L.x1 - .6, L.y, { st: 'lid' }); return; }
  const was = c.t; c.t += DT;
  const passed = at => was < at && c.t >= at, say = st => emit(G, 'valet', L.x1 - .6, L.y, { st });
  if (!h.tended && !on && c.t < ROUND.down) { c.t = ROUND.down; c.away = true; say('down'); return; }
  if (passed(ROUND.up)) say('up');
  if (passed(ROUND.brush)) { find(G, 'cloak', p.x, p.y + 1); say('brush'); }
  if (passed(ROUND.armour) && !c.away) { h.tended = true; if (p.armour < 1) { mend(p); say('armour'); } }
  if (passed(ROUND.down) && !c.away) say('down');
  if (c.t >= ROUND.done) { say('shut'); delete h.cloak; }
}

// The wooden door: a cough, "Besetzt!", and at the third knock it falls. One knock a throw.
function privy(G, state, C) {
  const s = G.s;
  let h = G.half?.weights;
  if (h && G.ev.some(e => e.type === 'throw')) h.rapped = false;
  if (!has(G, 'closet') && !(h?.knocks >= 3) && !h?.rapped) {
    const e = G.ev.find(e => e.type === 'knock' && e.v >= 3 && Math.abs(e.x - s.r - C.door) < .02 && e.y > C.y0 - s.r && e.y < C.y1);
    if (e) {
      h = state(); h.rapped = true; h.knocks = (h.knocks || 0) + 1;
      emit(G, 'privy', C.door, e.y, { st: ['cough', 'busy', 'fall'][h.knocks - 1] });
      if (h.knocks === 3) h.privy = { t: 0 };
    }
  }
  const v = h?.privy;
  if (v && (v.t += DT) >= PURSE && !v.quiet && !has(G, 'closet')) { find(G, 'closet', C.x0 + 1.2, C.y0 + 1); emit(G, 'privy', C.x0 + 1.2, C.y0 + 1, { st: 'purse' }); }
}
