// The office, the cabin and the roofs for flood.mjs, ?eggs=boards&chain=1&boot=1: from every place on their floors, is there a
// way back to the cemetery, alive? Out there the floods of the game take over. node test/flood-staff.mjs runs the five keeps.
import { isMainThread } from 'node:worker_threads';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';

const ask = new URL(import.meta.url).searchParams, eggs = (ask.get('eggs') || '').split(',').filter(Boolean);
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const G = create({ check: 5, keep: { ...newKeep(), eggs: [...eggs], chain: !!ask.get('chain') } });
Object.assign(G.gate, { lever: true, open: 1 }); Object.assign(G.wall, { hits: 3, open: 1 }); G.form.st = 'done';
const boot = !!ask.get('boot'), room = G.L.CABIN.room;
const cabin = s => s.x0 >= 212 && s.x1 <= 216 && s.y0 > 3 && s.kind === 'crypt';
export const NEW = G.solids.filter(s => s.kind === 'chimney' || s.tile || s.chimney || s.kind === 'office' || cabin(s));
const inside = (x, y) => G.solids.some(s => !s.off && !['ledge', 'crumble'].includes(s.kind) && x + .3 > s.x0 && x - .3 < s.x1 && y + 1.5 > s.y0 && y < s.y1 - .001);
export const starts = () => NEW.flatMap(s => {
  const n = Math.max(1, Math.ceil((s.x1 - s.x0 - .7) / 1.5));
  return Array.from({ length: n + 1 }, (_, i) => [s.x0 + Math.min(.35, (s.x1 - s.x0) / 2) + Math.max(0, s.x1 - s.x0 - .7) * i / n, s.y1])
    // The cabin's floor is only reached once the boards have broken.
    .filter(([x, y]) => !inside(x, y) && (eggs.includes('boards') || !(x > room.x0 && x < room.x1 && y < room.y0 + .2)));
});
export const cell = (x, y) => `${Math.round(x * 4)},${Math.round(y * 10)}`;
const actions = [{ down: true }];
for (const dir of [-1, 1]) for (const n of [8, 30, 150]) actions.push({ walk: n, dir });
for (const dir of [-1, 1]) for (const run of [0, 14]) for (const hold of [10, 28, 60]) actions.push({ jump: true, dir, run, hold });
// The blow needs the boot; a throw with the chain may fly to a ring.
if (boot) for (const dir of [-1, 1]) for (const at of [8, 16, 26]) actions.push({ jump: true, dir, run: 0, hold: 40, blow: at });
if (ask.get('chain')) for (const dir of [-1, 1]) for (const u of [false, true]) actions.push({ walk: 2, dir, fling: { u } });
const mine = (x, y) => NEW.some(s => Math.abs(s.y1 - y) < .02 && x > s.x0 - .3 && x < s.x1 + .3);

export function expand(x, y) {
  if (y < 40 && !mine(x, y)) return { to: [], done: true };
  const to = [], got = [];
  for (const a of actions) {
    Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, on: null, coyote: 0, buf: 0, jHeld: false, tHeld: false, inv: 9, dead: 0, build: 0, freeze: 0, armour: 1 });
    Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0, low: false });
    G.keep.eggs = [...eggs]; G.keep.coins = []; G.keep.perks = boot ? ['boot'] : []; delete G.half; G.phase = 'play'; G.check = 5;
    for (const s of G.solids) { if (s.tile) s.off = false; if (s.egg === 'boards') s.off = eggs.includes('boards'); }
    for (let i = 0; i < 400; i++) {
      G.en = [];
      const move = a.jump ? i < a.run + a.hold : i < a.walk, blow = a.blow && i === a.run + a.blow, fling = a.fling && i === 6;
      step(G, { ...KEYS, d: !!a.down && i < 100 || !!blow, u: fling && a.fling.u, throw: !!blow || !!fling, l: move && a.dir < 0, r: move && a.dir > 0, jump: a.jump && i >= a.run && i < a.run + 40 });
      for (const c of G.keep.coins) got.push(c);
      for (const e of G.ev) if (e.type === 'egg') got.push('egg ' + e.id);
      if (G.p.dead) { got.push(`died from ${x.toFixed(0)},${y.toFixed(0)}`); break; }
      if (i > (a.jump ? a.run + 2 : a.walk ?? 90) && G.p.ground && Math.abs(G.p.vx) < .01 && G.p.freeze <= 0) { to.push([G.p.x, G.p.y]); break; }
    }
  }
  return { to, done: false, got };
}

if (isMainThread && !ask.size && process.argv[1]?.endsWith('flood-staff.mjs')) {
  // Imported here: the workers load this file from inside flood.mjs.
  const { flood, traps } = await import('./flood.mjs');
  for (const [name, q] of [['nothing found', ''], ['chain', 'chain=1'], ['boards found', 'eggs=boards'], ['both', 'eggs=boards&chain=1'], ['boot', 'boot=1']]) {
    const r = await flood(new URL(`./flood-staff.mjs?${q || 'none=1'}`, import.meta.url), { threads: 3 }), t = traps(r), g = [...r.got];
    console.log(name.padEnd(14), String(r.nodes.size).padStart(5), 'places, traps', t.length, t.slice(0, 10).join(' '), '| coins', g.filter(c => c.startsWith('coin')).length, '| eggs', g.filter(c => c.startsWith('egg')).join(' '), '| died', g.filter(c => c.startsWith('died')).slice(0, 4).join(' '));
  }
}
