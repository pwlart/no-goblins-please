// The trainer's coach: the keys a person would press to solve the station G.drill is at, in the way G.grip says (way 1 holds
// throw while the chain is to stay, 2 and 3 tap), and on to the next one after success. The bot's law: all is read from G, no
// memory. It is the ghost, ?bot and the proof in the tests, so it goes about it calmly: it stops at a mark, pauses a beat
// before a step and takes the move with the widest window, not the fastest. Where a throw or a leap goes it asks the rules
// (path() in sim.js, move() in core.js).
import { DT, GRAV, RUN, JUMP, clamp, sgn, move } from './core.js';
import { path } from './sim.js';
import { keys, dir } from './ways.js';

// How far before a ring he throws up at it; a step of the search for another place, should that one miss.
const OFF = 4.2, STEP = .1, FAR = 50;
// The beat a step waits for, and how long after the throw the pull waits for him to have seen the bite.
const BEAT = .5, SEE = .8;
// A swing's chain: short enough to clear the floor, long enough to carry.
const SWING = 3.5;

const beat = G => G.t % BEAT < 3 * DT;
// A jump goes down on its own, slower beat and stays down long: a button let go before he is seen in the air cuts the jump.
const jumpBeat = G => G.t % 1 < .75;
// One press: down for a tick (or while nothing has come of it yet), then up.
const tap = (G, more) => keys({ ...more, throw: !G.p.tHeld });
// What goes with the other keys so that a biting head stays.
const hold = (G, more) => keys({ ...more, throw: !G.grip.sticky });
// What brings a biting head home by the button.
const off = G => (G.grip.sticky ? tap(G) : keys());
// Would a press with these keys bite ring r? Way 3 aims by itself, so it is the same question.
const hits = (G, r, more) => path(G, keys({ ...more, throw: true })).ring?.id === r.id;

// Walk to x and stand there facing right; null once he does. The last bit goes in small steps with a wait between, so that he
// comes to rest even when his keys arrive late (approach() of ways.js would swing round its mark). Facing left there: a short
// step back first.
function walk(G, x, tol) {
  const p = G.p;
  if (p.f > 0 && Math.abs(x - p.x) <= tol && Math.abs(p.vx) < 1) return null;
  const off = (p.f < 0 && x - p.x < .2 ? x - .35 : x) - p.x;
  // Pressed for k ticks and let go he travels about k * k / 60 units.
  return keys(Math.abs(off) > 1 || G.t % (BEAT / 2) < Math.sqrt(60 * Math.abs(off)) * DT ? dir(sgn(off)) : {});
}
// Would a throw from standing at x bite r?
function from(G, r, x, more) {
  const H = Object.create(G);
  H.p = { ...G.p, x, y: 0, vx: 0, vy: 0, f: 1, ground: true, coyote: .09, build: 0, freeze: 0 };
  H.s = { ...G.s, st: 'home', x, y: 1.3 };
  return hits(H, r, more);
}
// The place to throw from: the usual one, or the nearest to it from which it works, and never back in the station before.
function mark(G, r, more) {
  const least = G.L.DRILLS[G.drill.at].x0 + .5;
  for (let i = 0; i < FAR; i++) {
    const x = r.x - OFF + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * STEP;
    if (x >= least && from(G, r, x, more)) return x;
  }
  return Math.max(least, r.x - OFF);
}
// From the floor at r: to the mark, stop, throw up (way 3: the plain press, the ring glows). A miss is called home.
function throwAt(G, r) {
  const p = G.p, s = G.s, up = G.grip.smart ? {} : { u: true };
  if (s.st === 'fly') return s.idle > .9 ? tap(G) : hold(G, up);
  if (s.st !== 'home') return keys();
  const a = walk(G, mark(G, r, up), .15);
  if (a) return a;
  if (!p.ground || !hits(G, r, up)) return keys();
  // Way 1 takes the button and keeps it.
  if (!G.grip.sticky) return jumpBeat(G) ? keys({ ...up, throw: true }) : keys();
  return beat(G) ? tap(G, up) : keys();
}
// Biting: up the chain to the skull. An Up held since the throw may not count: then it is pressed again.
const climb = G => hold(G, { u: G.s.fresh });

// Would a leap now, to the right, come down within x0..x1 on floor y? Flown through the same masonry.
function leapsTo(G, { x0, x1, y }) {
  const q = { ...G.p, vy: Math.max(G.p.vy, 0) + JUMP * G.grip.leap, fling: true };
  for (let i = 0; i < 180; i++) {
    const most = (q.ground ? 60 : q.fling && q.vx >= 0 && q.vx > RUN ? 6 : 34) * DT;
    q.vx += clamp(RUN - q.vx, -most, most); q.vy = Math.max(-20, q.vy - GRAV * DT);
    move(G, q, DT);
    if (q.ground) return Math.abs(q.y - y) < .05 && q.x > x0 && q.x < x1;
    if (q.y < y - 4) return false;
  }
  return false;
}

// The legs: what is to be done at each ring r. Biting, at() says what next; past it (in the air or on what he climbed to),
// away() does, or says null: then he is on the floor before it, and throws.

// Station 1: bite, then Up until he hangs. On the skull already: Down.
const hang = r => ({ r, at: G => (G.p.onSkull ? hold(G, { d: true }) : climb(G)) });

// Onto the skull, then a jump to the right onto the block. Way 1 keeps the button until he has landed.
const block = (r, x0, x1, top) => ({
  r,
  at: G => {
    const p = G.p;
    if (p.onSkull) return jumpBeat(G) ? hold(G, { jump: true, r: true }) : hold(G);
    if (!G.s.free) return climb(G);
    // Off the skull, in the air; landed, on the block or beside it, the head is let go.
    return p.ground ? off(G) : hold(G, { r: p.x < (x0 + x1) / 2, jump: p.vy > 0 });
  },
  away: G => (!G.p.ground && G.p.x > r.x - 1 ? keys({ r: G.p.x < (x0 + x1) / 2, jump: G.p.vy > 0 }) : null),
});

// Over the ditch: bite, pull up a little so that he swings, pump with the swing, Space where the leap carries across.
const swing = (r, land) => ({
  r,
  at: G => {
    const p = G.p, s = G.s;
    if (p.hang && p.vx > 0 && leapsTo(G, land)) return hold(G, { jump: true, r: true });
    return hold(G, { u: s.fresh && s.len > SWING, ...(p.hang && dir(Math.abs(p.vx) < .5 ? 1 : sgn(p.vx))) });
  },
  away: G => (!G.p.ground && G.p.x > r.x - 5 ? keys({ r: true, jump: G.p.vy > 0 }) : null),
});

// Throw, look, and take the throw back: that tears the step loose. Then onto it, and from it onto the block.
const pull = (r, id) => ({
  r,
  at: G => (G.s.idle > SEE && !G.p.hang ? off(G) : hold(G)),
  away: G => {
    const p = G.p, o = G.pulls.find(o => o.id === id);
    if (o.st === 'up') return null;
    if (o.st === 'fall') return keys();
    const mid = (o.x0 + o.x1) / 2;
    if (!p.ground) {
      // Off the step: right, onto the block. Off the floor: straight up, then onto the step.
      return p.y > o.y1 - .05 && p.x > mid + .2 ? keys({ r: true, jump: p.vy > 0 }) : keys({ ...dir(Math.abs(mid - p.x) < .2 ? 0 : sgn(mid - p.x)), jump: p.vy > 0 });
    }
    // Up on the block behind it: the leg is done.
    if (p.y > o.y1 + .5) return null;
    // From the thing onto the block: a running jump, so that he is high enough before he reaches the block's face. Once on the way he
    // keeps the button down, or keys that arrive late would cut the jump short.
    const over = keys({ jump: true, r: true });
    if (p.on === o) return p.vx > .5 && p.x > mid + .25 ? over : walk(G, o.x1 - .4, .2) ?? (jumpBeat(G) ? over : keys());
    return walk(G, mid, .3) ?? (jumpBeat(G) ? keys({ jump: true }) : keys());
  },
});

// The second of two rings in a row: from the first one's skull a jump, and near the top Down and throw, so that the head
// drops into the next. (Way 1 has let go of the button for it, way 3 only presses.) From its skull onto the landing.
const next = (from, r, x0, x1, top) => {
  const b = block(r, x0, x1, top);
  return {
    ...b,
    away: G => {
      const p = G.p;
      if (p.ground || p.x < from.x - 1) return null;
      // Nearly over it: this is the jump from its own skull.
      if (p.x > r.x - 1.5) return b.away(G);
      const low = G.grip.smart ? {} : { d: true }, k = { r: p.x < r.x, jump: p.vy > 0 };
      if (G.s.st === 'home' && p.vy < 6 && hits(G, r, { ...low, ...k })) return tap(G, { ...low, ...k });
      // Way 1 holds the button on until the head bites.
      return G.s.st === 'fly' ? hold(G, k) : keys(k);
    },
  };
};
// The first of the two: off its skull the button is let go at once, so that the head comes along.
const first = r => ({
  r,
  at: G => {
    const p = G.p;
    if (p.onSkull) return jumpBeat(G) ? hold(G, { jump: true, r: true }) : hold(G);
    if (!G.s.free) return climb(G);
    return p.ground ? off(G) : keys({ r: true, jump: p.vy > 0 });
  },
});

// The legs of the station he is at, in their order, each with where it ends.
function legs(G) {
  const R = Object.fromEntries(G.L.RINGS.map(r => [r.id, r])), to = (end, leg) => ({ ...leg, end });
  // A leg of the pair ends where the second ring begins to count.
  const pair = (a, b, x0, x1, top) => [to(R[a].x + 1, first(R[a])), to(x1, next(R[a], R[b], x0, x1, top))];
  return {
    bite: () => [to(Infinity, hang(R.bite))],
    climb: () => [to(633, block(R.climb, 628, 633, 5))],
    swing: () => [to(Infinity, swing(R.swing, { x0: 653.8, x1: 660, y: 0 }))],
    pull: () => [to(Infinity, pull(R.pull, 'step'))],
    rings: () => pair('two1', 'two2', 704, 712, 4.6),
    all: () => [to(727, block(R.all1, 723.5, 727, 5)), to(743, swing(R.all2, { x0: 743.8, x1: 750, y: 0 })), to(760, pull(R.all3, 'step6')), ...pair('all4', 'all5', 782, 792, 4.6)],
  }[G.L.DRILLS[G.drill.at].id]();
}

export function coach(G) {
  const p = G.p, s = G.s, d = G.drill;
  if (!d || G.phase !== 'play' || p.dead) return keys();
  // Done: let go and walk on to the next one. The last one is the end.
  if (d.cleared) {
    if (s.st === 'bite') return off(G);
    return d.at < G.L.DRILLS.length - 1 ? keys({ r: true }) : keys();
  }
  const list = legs(G);
  // Biting: the leg of that ring says what next; a ring that is none of this station's is left.
  if (s.st === 'bite') {
    const leg = list.find(l => l.r.id === s.ring.id);
    return leg ? leg.at(G) : off(G);
  }
  // Else by where he is: the first leg not yet behind him.
  const i = list.findIndex(l => p.x < l.end), leg = list[i < 0 ? list.length - 1 : i];
  const a = leg.away?.(G);
  if (a) return a;
  if (!p.ground) return keys({ jump: p.vy > 0 && p.jHeld, r: p.vx > .5 });
  // On top of a block: walk off it to the right.
  if (p.y > .1) return keys({ r: true });
  return throwAt(G, leg.r);
}
