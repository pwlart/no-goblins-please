// The trial pit for flood.mjs (?eggs=a,b&open=1&chain=1&glow=1&from=1&places=x,y;x,y). done: he is out, or he has set off an
// egg that opens more (the flood with that egg is its own run), or he stands where the route proof looks at the porter or
// throws the lamp into the water. The flood itself neither throws nor looks.
import { create, step, sync } from '../src/sim/sim.js';
import { safeGround } from '../src/sim/spot.js';
import { newKeep } from '../src/sim/keep.js';

const q = new URL(import.meta.url).searchParams, eggs = (q.get('eggs') || '').split(',').filter(Boolean), GLOW = !!q.get('glow'), KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const G = create({ check: 0, keep: { ...newKeep(), eggs, chain: !!q.get('chain'), perks: q.get('open') ? ['boot'] : [] } });
if (q.get('open') || q.get('from')) G.solids = G.solids.filter(s => !(s.low && s.x0 < 350));
// Where the route proof throws or looks; with GLOW the head lies in the black water already.
const THROW = { porter: (x, y) => y < -19 && x > 35.3 && x < 39, dark: (x, y) => !GLOW && y > -19.3 && y < -19 && x > 31.6 && x < 34.7 };
const actions = []; for (const dir of [-1, 1]) for (const n of [8, 30]) actions.push({ walk: n, dir });
for (const dir of [-1, 0, 1]) for (const after of [0, 12, 24]) if (dir || !after) for (const run of [0, 14]) for (const hold of [10, 28, 60]) if (dir || (!run && hold === 10)) actions.push({ jump: true, dir, after, run, hold });

export const starts = () => {
  const s = [[40.4, -11], [42.2, -11]], places = q.get('places');
  if (places) for (const [x, y] of places.split(';').map(p => p.split(',').map(Number))) { G.keep.eggs = [...eggs]; sync(G); const w = safeGround(G, x, y); s.push([w.x, w.y]); }
  return s;
};
export function expand(x, y) {
  const to = [], got = []; if (y > -.1) return { to, done: true, got }; let done = Object.entries(THROW).some(([e, f]) => !eggs.includes(e) && f(x, y));
  for (const a of actions) {
    Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, on: null, coyote: 0, buf: 0, jHeld: false, inv: 9, dead: 0, build: 0, freeze: 0 }); Object.assign(G.s, { st: 'home' }); G.keep.eggs = [...eggs]; delete G.tally; delete G.below; sync(G);
    for (let i = 0; i < 260; i++) {
      if (GLOW && G.below) G.below.glow = .9;
      G.en = []; const runUp = a.jump ? a.run : 0, moving = a.jump ? i < runUp || (i >= runUp + a.after && i < runUp + a.after + a.hold) : i < a.walk;
      step(G, { ...KEYS, l: moving && a.dir < 0, r: moving && a.dir > 0, jump: a.jump && i >= runUp && i < runUp + 40 });
      const e = G.ev.find(e => e.type === 'egg'); if (e) { got.push(e.id); if (e.id === 'porter' || e.id.startsWith('ladder')) { done = true; break; } }
      if (G.p.dead) { got.push(`died from ${x.toFixed(1)},${y.toFixed(1)} at ${G.p.x.toFixed(0)},${G.p.y.toFixed(0)}`); break; }
      if (i > (a.jump ? runUp + 2 : a.walk) && G.p.ground && Math.abs(G.p.vx) < .01) { to.push([G.p.x, G.p.y]); break; }
    }
  }
  return { to, done, got };
}
