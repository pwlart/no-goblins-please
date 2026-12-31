// The two flats and the laundry cellar between them, for flood.mjs: from where the clothes line sets him down, every place
// he gets to by walking and jumping. Real rules and real level, nobody in it. The query of the address names the eggs found,
// none or ?collector, ?wake, ?collector,wake: they hold the two doors. A roof is the way out. A room whose door is still shut
// is walked as well, with whoever lives there in it (nothing hurts him here): its way out is opened by him, so spots() says
// where he needs the hero to stand, and flats.test.mjs takes those for its ends.
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, sync } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';

const eggs = new URL(import.meta.url).search.slice(1).split('&')[0].split(',').filter(Boolean);
const L = { ...LEVELS.quarter, SPAWN: [], CROSSINGS: [], FORM: null }, KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const G = create({ area: L, check: 3, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: [...eggs] } });
// Walks of three lengths to either side; jumps with a run-up, the direction taken later, held for so long.
const acts = [];
for (const d of [-1, 1]) for (const w of [4, 8, 30]) acts.push({ w, d });
for (const d of [-1, 0, 1]) for (const after of [0, 12, 24]) if (d || !after) for (const run of [0, 14]) for (const hold of [10, 28, 60]) if (d || (!run && hold === 10)) acts.push({ jump: true, d, after, run, hold });

// Behind the door of each flat (measured): door, stairwell and shaft up to the hatch, on the floor, the steps and in the air.
// Only places he can be at with the door gone.
const WELL = { collector: [196.5, 204.9], wake: [241.9, 250.9] }, HIGH = [5, 6, 7.1, 8, 9, 10, 10.9, 11.6, 12.4];
export function behind(id) {
  const open = create({ area: L, check: 3, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: [id] } }); sync(open);
  const walls = open.solids.filter(s => !s.off && s.kind !== 'ledge'), [a, b] = WELL[id], out = [];
  for (let x = a; x <= b + 1e-9; x += .4) for (const y of HIGH) if (!walls.some(s => x + .29 > s.x0 && x - .29 < s.x1 && y + 1.5 > s.y0 && y < s.y1 - .001)) out.push([Math.round(x * 10) / 10, y]);
  return out;
}
// The test mode switched off there, the egg won in the trial keep alone: where he comes to stand in the real one.
export function switchedOff(id, [x, y], found = eggs) {
  const H = create({ area: L, check: 3, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: [...found] } });
  setGod(H, true); H.keep.eggs.push(id); sync(H);
  Object.assign(H.p, { x, y, base: y, vx: 0, vy: 0, ground: false, on: null }); setGod(H, false);
  H.p.inv = 99;
  for (let i = 0; i < 400; i++) { H.en = []; step(H, KEYS); if (i > 2 && H.p.ground) break; }
  return H;
}
export const starts = () => [...L.NETS.map(n => [n.to.x, n.to.y]),
  ...L.NETS.filter(n => !eggs.includes(n.id)).flatMap(n => behind(n.id).map(at => { const { p } = switchedOff(n.id, at); return [p.x, p.y]; }))];
// The rooms still shut, each with the stretches of its floor the resident needs: beside every skull of the shelf (.9, as far
// as a call reaches), and both ends of the husband's way.
export const spots = () => L.NETS.filter(n => !eggs.includes(n.id)).map(n => ({
  id: n.id, y: n.room.y0, at: n.shelf ? n.shelf.x.map(x => [x - .9, x + .9]) : [[n.room.x0, n.run.x0 + .8], [n.run.coffin, n.room.x1]],
}));

export function expand(x, y) {
  if (y > 12) return { to: [], done: true };
  const to = [], got = [];
  for (const a of acts) {
    G.keep.eggs.splice(0, G.keep.eggs.length, ...eggs); delete G.tally; delete G.flat; delete G.below; G.phase = 'play';
    Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, on: null, coyote: 0, buf: 0, jHeld: false, inv: 99, dead: 0, build: 0, freeze: 0, hang: false, onSkull: false, fling: false });
    G.s.st = 'home'; sync(G);
    const run = a.jump ? a.run : 0;
    for (let i = 0; i < 300; i++) {
      G.en = [];
      const m = a.jump ? i < run || i >= run + a.after && i < run + a.after + a.hold : i < a.w;
      step(G, { ...KEYS, l: m && a.d < 0, r: m && a.d > 0, jump: !!a.jump && i >= run && i < run + 40 });
      for (const e of G.ev) if (e.type === 'rinse') got.push('rinse');
      if (G.p.dead) { got.push(`dead from ${x.toFixed(1)},${y.toFixed(1)}`); break; }
      if (i > (a.jump ? run + 2 : a.w) && G.p.ground && Math.abs(G.p.vx) < .01 && G.p.build <= 0) { to.push([G.p.x, G.p.y]); break; }
    }
  }
  return { to, done: false, got };
}
