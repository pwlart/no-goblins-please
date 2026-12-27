// The trainer's stations (L.DRILLS: { id, x0, x1, start, rings, done }), only where a level has any. G.drill: at, the index of
// the station in whose zone he last stood on the ground (G.check is kept equal to it); t, the clock of the attempt; on, while
// it runs; tries, attempts at this station since he came to it; done, the ids done in this visit; cleared, this attempt has
// succeeded. No death: whatever would kill him puts him at the start of the station. Pure rules, nothing stored: attempts and
// best times are the shell's. Events: `rescue` (the shell snaps the camera), `drill` { what: 'again', id } and
// { what: 'done', id, t, tries }. restart() and skip() are called between ticks: their events are in G.ev right after the
// call, and the next step() empties it.
import { DT, emit, clamp } from './core.js';
import { letGo } from './chain.js';
import { bootOn } from './boot.js';
import { rewind } from './pull.js';

export const newDrill = at => ({ at, t: 0, on: false, tries: 0, done: [], cleared: false });

// A start at station i: the clock back, what hangs at its rings up again. tries goes on while he stays at it.
function begin(G, i) {
  const d = G.drill, s = G.L.DRILLS[i];
  if (d.at !== i) d.tries = 0;
  Object.assign(d, { at: i, t: 0, on: false, cleared: false }); delete d.back; delete d.hung;
  G.check = i;
  if (G.pulls) rewind(G, G.L.PULLS.filter(o => s.rings.includes(o.ring)).map(o => o.id));
}

// To the start of station i, whatever he is doing: the head with him, a moment to take it in.
function put(G, i) {
  const s = G.L.DRILLS[i], p = G.p, { x, y } = s.start;
  letGo(G, true); bootOn(G); begin(G, i);
  Object.assign(p, { x, y, base: y, vx: 0, vy: 0, f: 1, ground: true, on: null, coyote: 0, buf: 0, build: .3, freeze: 0, thr: 0, dead: 0 });
  if (G.keep.chain) Object.assign(p, { hang: false, onSkull: false, fling: false });
  delete p.slip;
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
  if ('next' in G.s) G.s.next = null;
  delete G.s.wide; delete G.s.last;
  emit(G, 'rescue', x, y); emit(G, 'drill', x, y, { what: 'again', id: s.id });
}

// Back to the start of the station he is at (R, and what a death is elsewhere).
export const restart = G => { if (G.drill) put(G, G.drill.at); };
// d stations on or back.
export const skip = (G, d) => { if (G.drill) put(G, clamp(G.drill.at + d, 0, G.L.DRILLS.length - 1)); };

function met(G, done) {
  const d = G.drill, p = G.p, s = G.s;
  if (!done.hang) return p.ground && !p.onSkull && Math.abs(p.y - done.y) < .05 && p.x > done.x0 && p.x < done.x1;
  if (!(p.hang && s.st === 'bite' && s.ring.id === done.hang)) { delete d.hung; return false; }
  d.hung = (d.hung || 0) + DT;
  return d.hung >= done.for - 1e-9;
}

// At the end of a tick.
export function drill(G, inp) {
  const d = G.drill, p = G.p, list = G.L.DRILLS;
  if (G.phase !== 'play') return;
  const s = list[d.at];
  // The attempt begins with the first input after a start.
  if (!d.on && !d.cleared && !d.back && p.build <= 0 && (inp.l || inp.r || inp.u || inp.d || inp.jump || inp.throw)) { d.on = true; d.tries++; }
  if (d.on) {
    d.t += DT;
    if (met(G, s.done)) {
      d.on = false; d.cleared = true; if (!d.done.includes(s.id)) d.done.push(s.id);
      emit(G, 'drill', p.x, p.y, { what: 'done', id: s.id, t: d.t, tries: d.tries });
    }
  }
  if (!p.ground) return;
  const i = list.findIndex(o => p.x >= o.x0 && p.x < o.x1);
  if (i < 0 || i === d.at) return;
  // From the one before it is a start. Walked back into one there is nothing to time until R or a rescue.
  const on = i === d.at + 1;
  if (on) return begin(G, i);
  Object.assign(d, { at: i, t: 0, on: false, cleared: false, tries: 0, back: true }); delete d.hung; G.check = i;
}
