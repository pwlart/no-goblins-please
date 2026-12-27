// Heights and traps of the deep secrets for flood.mjs, one case per query: ?roof (no board, no chain), ?board (the board
// out), ?tomb&chain&boot (shut in: from every place, is there a way out with a low throw?) and ?open (shut in until the door
// gave by itself: can he walk out?).
import { create, step } from '../src/sim/sim.js';

const ask = new URL(import.meta.url).searchParams, TOMB = ask.has('tomb') || ask.has('open');
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const G = create(), D = G.L.DEEP, { room } = D.tomb;
Object.assign(G.gate, { lever: true, open: 1 }); Object.assign(G.wall, { hits: 3, open: 1 }); G.form.st = 'done';
const stops = G.lifts.map(l => ({ x0: l.x0, x1: l.x1, low: l.low, high: l.high }));
G.solids = G.solids.filter(s => s.kind !== 'lift');
for (const l of stops) for (const y of [l.low, l.high]) G.solids.push({ x0: l.x0, x1: l.x1, y0: y - .3, y1: y, kind: 'ledge' });
G.lifts = []; G.crumbles = [];
if (ask.has('board')) G.keep.eggs.push('board');

const actions = [];
for (const dir of [-1, 1]) for (const n of [4, 8, 30]) actions.push({ walk: n, dir });
for (const dir of [-1, 0, 1]) for (const after of [0, 12, 24]) if (dir || !after) for (const run of [0, 14]) for (const hold of [10, 28, 60]) if (dir || (!run && hold === 10)) actions.push({ jump: true, dir, after, run, hold });
// A blow in mid-air, the one thing that lifts him once more.
if (!TOMB) for (const dir of [-1, 1]) for (const at of [14, 22]) for (const away of [-1, 1]) actions.push({ jump: true, dir, after: 0, run: 14, hold: 60, blow: { at, away } });

function set(x, y) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, coyote: 0, buf: 0, jHeld: false, tHeld: false, inv: 9, dead: 0, build: 0, freeze: 0, armour: 1 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0, low: false });
  G.check = 0; G.en = []; G.phase = 'play';
  G.keep.chain = ask.has('chain'); G.keep.perks = ask.has('boot') ? ['boot'] : []; G.keep.coins = [];
  if (G.keep.chain) Object.assign(G.p, { hang: false, onSkull: false, fling: false });
  if (TOMB) { G.keep.eggs = []; G.half = { tomb: ask.has('open') ? { came: false, shut: false, lid: true, t: 61 } : { came: false, shut: true, lid: true, t: 1 } }; }
  else delete G.half;
  step(G, KEYS); // puts the solids as the state says
}

// Out with a low throw: off the lid to the left, look right, down and the button, wait.
function out() {
  for (let i = 0; i < 90 && (G.p.y > .1 || G.p.x > 80.3 || !G.p.ground); i++) step(G, { ...KEYS, l: true });
  for (let i = 0; i < 2; i++) step(G, { ...KEYS, r: true });
  for (let i = 0; i < 30; i++) step(G, KEYS);
  for (let i = 0; i < 240 && !G.keep.eggs.includes('tenant'); i++) step(G, { ...KEYS, d: i < 6, throw: i < 6 });
  return G.keep.eggs.includes('tenant');
}

export const starts = () => (TOMB ? [[79, 0], [81.5, 1.5]]
  : G.solids.filter(s => !s.off && s.x1 > 96 && s.x0 < 197 && s.y1 < (ask.has('board') ? 2 : 1) && s.y1 > -10 && s.x1 - s.x0 > .7)
    .flatMap(s => Array.from({ length: Math.ceil((s.x1 - s.x0) / 1.5) }, (_, i) => [Math.min(s.x0 + .35 + i * 1.5, s.x1 - .35), s.y1]))
    .filter(([x, y]) => x > 96 && x < 197 && !G.solids.some(o => !o.off && !['ledge', 'crumble'].includes(o.kind) && x + .3 > o.x0 && x - .3 < o.x1 && y + 1.5 > o.y0 && y < o.y1 - .001)));

export const cell = (x, y) => `${Math.round(x * 4)},${Math.round(y * 10)}`;

export function expand(x, y) {
  const to = [], got = [];
  let done = false;
  set(x, y);
  if (ask.has('open')) done = x < room.x0 - .6;
  else if (TOMB) done = out();
  else done = ask.has('board') && Math.abs(y) < .05 && x < 127; // up on the ground again
  for (const a of actions) {
    set(x, y);
    for (let i = 0; i < 260; i++) {
      const runUp = a.jump ? a.run : 0, moving = a.jump ? i < runUp || (i >= runUp + a.after && i < runUp + a.after + a.hold) : i < a.walk;
      if (a.blow && i === runUp + a.blow.at) Object.assign(G.p, { vx: a.blow.away * 6, vy: 7, freeze: .22 });
      step(G, { ...KEYS, l: moving && a.dir < 0, r: moving && a.dir > 0, jump: a.jump && i >= runUp && i < runUp + 40 });
      for (const c of G.keep.coins) got.push(c);
      if (G.p.dead) { done = true; break; }
      if (i > (a.jump ? runUp + 2 : a.walk) && G.p.ground && Math.abs(G.p.vx) < .01) { to.push([G.p.x, G.p.y]); break; }
    }
  }
  return { to, done, got };
}
