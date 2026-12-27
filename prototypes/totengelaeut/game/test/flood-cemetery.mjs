// The cemetery for flood.mjs: from every place the hero can get to, can he still reach the bell, or die?
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { stretchAt } from '../src/sim/below.js';

const { MARKS, CHECK, SAFES: [safe] } = LEVELS.cemetery;

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const G = create();
Object.assign(G.gate, { lever: true, open: 1 }); Object.assign(G.wall, { hits: 3, open: 1 }); G.form.st = 'done';
// The big tomb counts as solved, like the lever: what its door does is flood-deep.mjs's to search, and a door left shut
// by one place would otherwise stand shut for the next.
G.keep.eggs.push('tenant');
// Moving floors count as always coming back, but for the coffin in the shaft, which only sinks. Down there the safe's floor is the goal:
// the chain in it opens every way out.
// Of the others, both ends of every lift and every step are solid ledges here.
const stops = G.lifts.map(l => ({ x0: l.x0, x1: l.x1, low: l.low, high: l.high, sink: l.sink }));
G.solids = G.solids.filter(s => s.kind !== 'lift');
for (const l of stops) for (const y of [l.low, l.high]) G.solids.push({ x0: l.x0, x1: l.x1, y0: y - .3, y1: y, kind: 'ledge' });
G.lifts = []; G.crumbles = [];

const actions = [];
for (const dir of [-1, 1]) for (const n of [8, 30]) actions.push({ walk: n, dir });
for (const dir of [-1, 0, 1]) for (const after of [0, 12, 24]) if (dir || !after) for (const run of [0, 14]) for (const hold of [10, 28, 60]) if (dir || (!run && hold === 10)) actions.push({ jump: true, dir, after, run, hold });

export const starts = () => [[CHECK[0].x, CHECK[0].y]];
export const isBell = n => n.x > MARKS.bell.x - 4 && n.y > MARKS.bell.y - 8;
export function expand(x, y) {
  // The dark below the cemetery has a search of its own (flood-below.mjs).
  if (stretchAt(LEVELS.cemetery, { x, y })) return { to: [], done: true };
  const to = []; let done = isBell({ x, y }) || (y === safe.y0 && x > safe.x0 - 6 && x < safe.x0);
  for (const l of stops) if (x > l.x0 && x < l.x1) for (const [a, b] of l.sink ? [[l.high, l.low]] : [[l.low, l.high], [l.high, l.low]]) if (Math.abs(y - a) < .01) to.push([x, b]);
  for (const a of actions) {
    Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, coyote: 0, buf: 0, jHeld: false, inv: 9, dead: 0, build: 0, freeze: 0 });
    G.check = 0;
    for (let i = 0; i < 260; i++) {
      const runUp = a.jump ? a.run : 0, moving = a.jump ? i < runUp || (i >= runUp + a.after && i < runUp + a.after + a.hold) : i < a.walk;
      step(G, { ...KEYS, l: moving && a.dir < 0, r: moving && a.dir > 0, jump: a.jump && i >= runUp && i < runUp + 40 });
      if (G.p.dead) { done = true; break; }
      if (i > (a.jump ? runUp + 2 : a.walk) && G.p.ground && Math.abs(G.p.vx) < .01) { to.push([G.p.x, G.p.y]); break; }
    }
  }
  return { to, done };
}
