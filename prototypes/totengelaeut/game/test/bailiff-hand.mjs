// A hand for the bailiff (package N3), like splint-hand.mjs: he sees what the bailiff does 8 ticks late and up to `late` more, anew for
// each of his acts; his own body and the flying head he feels at once. Not a test itself: bailiff.test.mjs plays it.
// node bailiff-hand.mjs <runs> <late> [chain|bare]   one cell      node bailiff-hand.mjs 6 naive   the naive players
import { pathToFileURL } from 'node:url';
import { create } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { layers } from '../src/sim/collect.js';
import { summonBailiff } from '../src/sim/bailiff.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { KEYS, tick, put, dice } from './splint-hand.mjs';

export { tick, put, dice };
export const { arena: A, back: BACK } = LEVELS.cemetery.DUE, BELL = LEVELS.cemetery.MARKS.bell, FOOT = BELL.x - 3.2; // FOOT: from here a throw with Up meets the bell
export const K = o => ({ ...KEYS, ...o }), side = (d, o) => K({ l: d < 0, r: d > 0, ...o });
// On the tower's top with the bell struck and no coin: whoever rings twice more orders him. armour: 0, 1, 2 (gold).
export function top({ x = FOOT, chain = false, armour = 0, keep } = {}) {
  const G = put(create({ check: 5, keep: { ...newKeep(), check: 5, eggs: ['toll'], chain, perks: armour > 1 ? ['gold'] : [], ...keep } }), x, A.y);
  G.form.st = 'done'; G.p.armour = Math.max(armour, armour > 1 ? layers(G.keep) : 0); return G;
}
export const fight = o => { const G = top(o); summonBailiff(G); tick(G); return G; };

// Plays until he is gone. way(G, b, plan, r): other keys than the hand's; b is what is seen. each(G, ev, n): looks on.
export function play(G, { seed = 1, late = 0, secs = 120, way = keys, each } = {}) {
  const r = dice(seed), past = [], plan = {}, res = { seals: 0, by: [], end: null, coins: 0 }; let key = '', slow = 8, n = 0;
  for (; n < 60 * secs && G.due && !G.p.dead; n++) {
    const b = G.due, now = `${b.act}${b.n}${b.hp}`; if (now !== key) { key = now; slow = 8 + Math.round(r() * late); }
    past.push({ ...b, coins: b.coins.map(c => ({ ...c })) }); if (past.length > 200) past.shift();
    const act = b.act, ev = tick(G, way(G, past[Math.max(0, past.length - 1 - slow)], plan, r));
    for (const e of ev) { if (e.type === 'seal') { res.seals++; res.by.push(act); } if (e.type === 'bailiff') { res.end = e.st; res.tired ||= !!e.tired; } }
    each?.(G, ev, n);
  }
  return { won: G.keep.eggs.includes('bailiff'), secs: n / 60, ...res };
}

// The hand: off the cross and a head at him while he tugs; a low throw through a coin at the magnet; the bell while he breathes in, or
// a hop over the call.
export function keys(G, b) {
  const p = G.p, s = G.s, home = s.st === 'home', dx = b.x - p.x, to = Math.sign(dx) || 1;
  const go = x => Math.abs(x - p.x) < .15 ? K() : side(x - p.x), hop = () => K({ jump: p.ground ? !p.jHeld : p.vy > 0 });
  const toss = (f, o) => (p.f !== f ? side(f) : Math.abs(p.vx) > 2 ? K() : K({ ...o, throw: !p.tHeld }));
  const back = () => !home && s.st === 'fly' && (s.idle > 1 || s.idle > .4 && Math.abs(s.vx) < 3) ? K({ throw: !p.tHeld }) : null;
  if (b.st !== 'fight') return K();
  if (b.act === 'open') return home ? Math.abs(dx) > 7 ? side(to) : toss(to) : s.billed || Math.abs(s.x - p.x) > Math.abs(dx) + 1 ? back() ?? K() : K();
  if (b.act === 'mark') {
    const away = p.x - b.mark; if (Math.abs(away) >= 2.6) return back() ?? K();
    return side(p.x < A.x0 + 2 ? 1 : p.x > A.x1 - 2 ? -1 : Math.sign(away) || Math.sign(b.mark - b.from) || 1);
  }
  if (b.act === 'stuck') return home ? toss(to) : back() ?? K();
  if (b.act === 'warm' || b.act === 'pull') { // behind a coin that lies towards him
    const c = b.coins.filter(c => c.st === 'on' && (b.x - c.x) * (p.x - c.x) < 0).sort((c, d) => Math.abs(c.x - p.x) - Math.abs(d.x - p.x))[0], near = Math.abs(dx) < 5;
    if (!home) return back() ?? (near ? side(-to) : K());
    if (b.act === 'pull' && c && (c.x - p.x) * to > .5 && Math.abs(c.x - p.x) < 6) return p.f !== to ? side(to) : K({ d: true, throw: !p.tHeld });
    return near ? side(-to) : go(c ? c.x - to * 1.6 : p.x);
  }
  if (b.act === 'breath') return !home ? back() ?? go(FOOT) : Math.abs(p.x - FOOT) > .35 ? go(FOOT) : toss(1, { u: true });
  if (b.act === 'shout' && b.wave !== undefined) { const d = Math.abs(dx) - b.wave; return d > 0 && d < 2.6 || !p.ground ? hop() : K(); }
  return !home ? back() ?? K() : Math.abs(dx) < 4 && b.act !== 'come' ? side(-to) : K();
}

// Who has not understood him.
export const NAIVE = {
  'stands still': () => K(),
  'hammers the throw': G => K({ throw: !G.p.tHeld }),
  'hammers, aiming up': G => K({ u: true, throw: !G.p.tHeld }),
  'jumps and hammers': G => K({ throw: !G.p.tHeld, jump: G.p.ground ? !G.p.jHeld : G.p.vy > 0 }),
  'runs from him': (G, b) => side(G.p.x - b.x || 1),
  'runs, jumps, throws anything': (G, b, plan, r) => K({ l: r() < .3, r: r() < .3, u: r() < .3, d: r() < .2, jump: r() < .5, throw: r() < .3 }),
};
// One cell of the table: runs 1 to n.
export function cell(n, late, o) {
  const R = Array.from({ length: n }, (_, i) => play(fight(o), { seed: i + 1, late })), secs = R.filter(r => r.won).map(r => r.secs).sort((a, b) => a - b), by = {};
  for (const r of R) for (const a of r.by) by[a] = (by[a] || 0) + 1;
  return { runs: n, late, won: secs.length, untouched: R.filter(r => r.won && !r.seals).length, seals: R.reduce((a, r) => a + r.seals, 0), by, median: secs[secs.length >> 1], longest: Math.max(...R.map(r => r.secs)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [n = 50, what = '0', chain] = process.argv.slice(2);
  if (what !== 'naive') for (const c of chain ? [chain === 'chain'] : [false, true]) console.log(c ? 'chain' : 'bare ', JSON.stringify(cell(+n, +what, { chain: c })));
  else for (const [name, way] of Object.entries(NAIVE)) { const R = Array.from({ length: +n }, (_, i) => play(fight(), { seed: i + 1, way, secs: 180 })); console.log(name.padEnd(30), 'won', R.filter(r => r.won).length, 'of', n, 'after', R.map(r => r.secs.toFixed(0) + (r.tired ? 't' : '')).join(' ')); }
}
