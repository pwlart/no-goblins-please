// The two residents by a person's hand: key presses only, every one `late` ticks behind, from the gap between the roofs to
// the egg. As in high-hand.mjs: he looks at the room as it is, then does one move in one piece, so a late hand shifts a move
// but not what is inside it. flats.test.mjs plays it.
import { create, step, sync } from '../src/sim/sim.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { newKeep } from '../src/sim/keep.js';
import { keys, dir } from '../src/sim/ways.js';
import { DT, sgn } from '../src/sim/core.js';

const L = { ...LEVELS.quarter, SPAWN: [], CROSSINGS: [], FORM: null }, GAP = { collector: [168, 178], wake: [208, 224] };
function* rest(n) { for (let i = 0; i < n; i++) yield keys(); }

function* person(G, late) {
  const p = () => G.p, settle = function* (n) { yield* rest(late + n); };
  function* tap(k, n = 2) { for (let i = 0; i < n; i++) yield keys(k); }
  function* goto(x, tol) {
    for (let k = 0; k < 8; k++) {
      const off = x - p().x, a = Math.abs(off);
      if (a <= tol && Math.abs(p().vx) < .3) return;
      yield* tap(dir(sgn(off)), Math.max(1, Math.round(a < .65 ? Math.sqrt(a * 60) - .5 : a * 9.7)));
      yield* settle(16);
    }
  }
  for (;;) {
    const f = G.flat, s = G.s;
    if (!f || G.phase !== 'play') { yield keys(); continue; }
    if (f.id === 'collector') {
      if (!f.on) { yield keys(); continue; } // he looks for the burning eyes
      const x = L.NETS[0].shelf.x[f.own];
      yield* goto(x, .5);
      if (!p().tHeld) { yield* tap({ throw: true }); yield* settle(30); } else yield keys();
      continue;
    }
    // The husband: a head sent to where he will be when it gets there, and called back.
    if (f.st === 'bed') { yield keys(); continue; }
    if (s.st === 'fly') { if (s.idle > .45 && !p().tHeld) { yield* tap({ throw: true }); yield* settle(4); } else yield keys(); continue; }
    if (s.st !== 'home') { yield keys(); continue; }
    const d = sgn(f.x - p().x), runs = f.st === 'run' && !f.rise, then = Math.abs(f.x - p().x) + (runs ? f.d * d * 4.6 * late * DT : 0);
    if (p().f !== d) { yield* tap(dir(d), 1); yield* settle(8); }
    else if (then > 1.2 && then < 5.5) { yield* tap({ throw: true }); yield* settle(16); }
    else if (then >= 5.5) yield keys(dir(d));
    else yield keys();
  }
}

// From a fall into the gap before flat `id` to its egg. i: where in the gap he falls. ok: got it and nothing touched him.
export function run(id, late, i = 0, { seconds = 60 } = {}) {
  const G = create({ area: L, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: ['toll'] } }), [a, b] = GAP[id], x = a + (b - a) * (i % 5) / 4;
  G.en = []; sync(G);
  Object.assign(G.p, { x, y: 9, base: 9, vx: 0, vy: 0, ground: false, on: null, build: 0, inv: 0, armour: 1 });
  const hand = person(G, late), queue = Array(late).fill(keys()), heard = [];
  for (let n = 0; n < seconds / DT; n++) {
    queue.push(hand.next().value); step(G, queue.shift()); G.en = [];
    heard.push(...G.ev.filter(e => ['armour', 'die', 'wrong', 'indoors'].includes(e.type)).map(e => e.type));
    if (G.keep.eggs.includes(id)) return { ok: heard.join() === 'indoors', t: n * DT, heard, G };
  }
  return { ok: false, t: seconds, heard, G, why: `at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}, ${JSON.stringify(G.flat)}` };
}
