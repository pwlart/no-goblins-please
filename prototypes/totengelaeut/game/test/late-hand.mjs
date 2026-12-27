// The hoops by a person's hand with the game's grip, whose keys arrive `late` ticks after he meant them: single presses,
// never held on. He looks, then does a move in one piece (the jump and the kick after it are one rhythm, counted from the
// jump), so a late hand shifts the move but not what is inside it. Unlike the bot he may remember.
import { create, step, path } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { keys, dir } from '../src/sim/ways.js';
import { DT } from '../src/sim/core.js';

const sgn = v => (v < 0 ? -1 : 1), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Ticks from the jump off a skull to the low kick, and how long a press is down.
const KICK = 14, PRESS = 6;

export function coach(way, L, low = true) {
  const ring = id => L.RINGS.find(r => r.id === id), d = sgn(ring(way.rings.at(-1)).x - way.at), to = way.to;
  // n: the ring he is on the way to. t: ticks since the current move began. does: the move.
  let n = 0, does = 'walk', t = 0;
  const go = m => { does = m; t = 0; };
  return G => {
    const p = G.p, s = G.s, next = way.rings[n] && ring(way.rings[n]), bit = s.st === 'bite' && next && s.ring.id === next.id;
    t++;
    if (does === 'walk') {
      const off = way.at - p.x;
      if (p.ground && Math.abs(off) < .25 && Math.abs(p.vx) < .5 && p.f === d) go('wait');
      else if (Math.abs(off) > 1) return keys(dir(sgn(off)));
      else if (Math.abs(off) >= .25) return keys(G.t % .25 < Math.sqrt(60 * Math.abs(off)) * DT ? dir(sgn(off)) : {});
      else return keys(p.f !== d && G.t % .5 < 2 * DT ? dir(d) : {});
    }
    if (does === 'wait') { if (t > 15) go('throw'); return keys(); }
    if (does === 'throw') {
      // Up and the button, once; a miss is waited for and then tried again from the mark.
      if (bit) { go('climb'); return keys(); }
      if (t > 90 && s.st === 'home') { go('walk'); return keys(); }
      return keys(t <= PRESS ? { u: true, throw: true } : {});
    }
    if (does === 'climb') {
      if (p.onSkull) { go('stand'); return keys(); }
      // Up, let go once a moment: an Up held since the throw may not count.
      return keys({ u: t % 30 > 2 });
    }
    if (does === 'stand') {
      // On to the next ring, or off the last one.
      if (t > 20) go(way.rings[n + 1] ? 'jump' : 'off');
      return keys();
    }
    if (does === 'jump') {
      // n is the ring he left until the kick, the one he flies to after it.
      if (t === KICK) n++;
      const now = ring(way.rings[t < KICK ? n + 1 : n]), f = sgn(now.x - p.x);
      if (t < KICK) return keys({ ...dir(f), jump: true });
      // Kicked low and down held until it bites; low: false, the button alone, as the hint says it.
      if (bit) { go('climb'); return keys({ d: low }); }
      return keys({ ...dir(f), d: low, throw: t < KICK + PRESS });
    }
    // Off the last skull: steer to the far floor.
    const x = clamp(p.x, to.x0 + .9, to.x1 - .6);
    return keys({ ...dir(Math.abs(x - p.x) < .2 ? 0 : sgn(x - p.x)), jump: t < 40 });
  };
}

// One run over one way: from x on its floor, the keys `late` ticks behind. ok: standing on the far floor, never died.
export function cross(way, late, { x = way.at - 3, perks = [], seconds = 25, low = true } = {}) {
  const G = create({ area: 'quarter', keep: { ...newKeep(), area: 'quarter', chain: true, perks } });
  G.en = [];
  const from = clamp(x, way.x0 + .6, way.x1 - .6);
  Object.assign(G.p, { x: from, y: way.y, base: way.y, build: 0, ground: true }); Object.assign(G.s, { x: from, y: way.y + 1.3 });
  const hand = coach(way, G.L, low), queue = Array(late).fill(keys({})), bites = [];
  for (let i = 0; i < seconds / DT; i++) {
    queue.push(hand(G)); step(G, queue.shift()); G.p.inv = 9;
    for (const e of G.ev) { if (e.type === 'die') return { ok: false, t: i * DT, why: 'died', bites, x: G.p.x, y: G.p.y }; if (e.type === 'bite') bites.push(e.id); }
    if (G.p.ground && Math.abs(G.p.y - way.to.y) < .05 && G.p.x > way.to.x0 - .35 && G.p.x < way.to.x1 + .35) return { ok: true, t: (i + 1) * DT, bites };
  }
  return { ok: false, t: seconds, why: 'time', bites, x: G.p.x, y: G.p.y };
}
