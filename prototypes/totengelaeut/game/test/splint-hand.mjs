// A hand for Madame Splint: the bot's keys (bossWay), pressed by someone who sees her late. Not a test itself.
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { SPLINT, bossWay } from '../src/sim/splint.js';

export const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
export const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
export const put = (G, x, y = -8, f = 1) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, inv: 0, f, ground: true }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); return G; };
export const dice = seed => { let r = seed * 7919 + 1; return () => { r = Math.imul(r ^ r >>> 15, 1 | r) + 0x6D2B79F5 | 0; return ((r ^ r >>> 14) >>> 0) / 4294967296; }; };
export const blows = ev => ev.filter(e => e.type === 'armour' || e.type === 'die').length;
// In front of the arena's last checkpoint, with whatever her state is to be. phase 2 and 3 begin at 706, as in the game.
export function arena(x, boss, keep) {
  const G = put(create({ area: 'quarter', check: 12, keep: { ...newKeep(), area: 'quarter', chain: true, ...keep } }), x);
  if (boss) Object.assign(G.boss, { st: 'fight', ...boss });
  return G;
}
export const begins = phase => ({ phase, x: phase === 1 ? 714 : 706, d: phase === 2 ? 1 : -1, act: phase === 2 ? 'park' : 'horn', hp: phase === 1 ? 2 : 3 });

// He sees what she does 8 ticks late and up to `late` more, anew for each of her acts, and a coffin a quarter of that; his own
// body he feels at once. to: the last phase to win. Gives how it went, blow by blow.
export function play(G, { seed = 1, late = 0, to = 3, secs = 150, each } = {}) {
  const r = dice(seed), lag = Math.round(r() * late / 4), past = [], ph = [0, 0, 0, 0], ev = [], acts = [], seen = Object.create(G, { boss: { writable: true } }), back = k => past[Math.max(0, past.length - 1 - k)]; let key = '', slow = 8, n = 0;
  for (; n < secs * 60 && !G.p.dead && G.boss.st !== 'done' && G.boss.phase <= to; n++) {
    const b = G.boss, now = b.act + b.phase + b.pass, at = b.phase;
    if (now !== key) { key = now; slow = 8 + Math.round(r() * late); acts.push(`${b.act}@${Math.round(b.x)}`); }
    past.push({ ...b, cargo: b.cargo.map(c => ({ ...c })) });
    seen.boss = { ...back(slow), cargo: back(lag).cargo };
    if (past.length > 200) past.shift();
    const got = tick(G, bossWay(seen) ?? { r: true }); ev.push(...got); ph[at] += blows(got); each?.(n, got);
  }
  return { won: !G.p.dead && (G.boss.st === 'done' || G.boss.phase > to), at: G.boss.phase, blows: ph[1] + ph[2] + ph[3], ph, secs: n / 60, ev, acts };
}

// A slow hand for phase 2: everything of hers reaches it `lag` ticks late, always. A coffin it has seen it leads, as anyone does
// with a thing that comes along the road at an even speed, but misjudges each one by up to `err` ticks, early or late.
export function steady(G, { seed = 1, lag = 18, err = 0 } = {}) {
  const r = dice(seed), past = [], miss = [], seen = Object.create(G, { boss: { writable: true } }); let hurt = 0;
  for (let n = 0; n < 3600 && !G.p.dead && G.boss.phase === 2; n++) {
    const b = G.boss; past.push({ ...b, cargo: b.cargo.map((c, i) => ({ ...c, id: b.n - b.cargo.length + i })) });
    const old = past[Math.max(0, n - lag)];
    seen.boss = { ...old, cargo: old.cargo.map(c => ({ ...c, x: c.x - (c.raised ? SPLINT.raised : SPLINT.low).v * (lag + (miss[c.id] ??= (r() * 2 - 1) * err)) / 60 })) };
    hurt += blows(tick(G, bossWay(seen) ?? {}));
  }
  return { won: !G.p.dead && G.boss.phase > 2, hurt };
}
