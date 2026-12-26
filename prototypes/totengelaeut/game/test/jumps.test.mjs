// No rule may move him far in one tick: whatever presses him into masonry gets him thrown to its other side (move() in
// core.js). Random play from all over the level, long pauses as often as not; a respawn, a coffin post, black water and the test mode's
// rescue are the only jumps there are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';

const L = LEVELS.cemetery, LIMIT = 1; // the fastest honest movement, falling or swinging, is about half of this
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };

// Every checkpoint and post, and at, on and under every coffin, gate and storey of the vault. sink: the coffin of the shaft
// starts at the bottom, as after the ride down.
const at = (x, y, check, o) => ({ x, y, check, ...o });
const STARTS = [
  ...L.CHECK.map((c, i) => at(c.x, c.y, i)), ...L.POSTS.map(o => at(o.x, o.y, o.home ? 8 : 0)),
  at(359, -24, 6, { sink: true }), at(359, 22.4, 5), at(325, 8.4, 5), at(320, 8.4, 5), at(325, 3, 5),
  at(207, -6, 3), at(214, -1.5, 3), at(218, -1.5, 3), at(222, 3, 3), at(210, -6, 3), at(296, 3, 4), at(262, 3, 4), at(169, -6, 2), at(248, 8.8, 4),
  at(432, -24, 7), at(450, -19, 7), at(465, -24, 7), at(482, -24, 8), at(468, -26.8, 8), at(514, -24, 8), at(517, -18.6, 8), at(511, -13.2, 8), at(121, 8.4, 1),
];

// The first jump over LIMIT, or null.
function wander(o, seed) {
  const r = rng(seed * 977 + Math.round(o.x * 10) + 1), chain = r() < .5, eggs = o.check >= 6 || r() < .5 ? ['toll'] : []; if (r() < .5) eggs.push('post');
  const G = create({ seed, check: o.check, keep: { ...newKeep(), chain, eggs } }), p = G.p; p.build = 0;
  if (o.sink) { const l = G.lifts.find(l => l.sink); Object.assign(l, { st: 'bottom', y1: l.low, y0: l.low - .5 }); G.en = []; }
  Object.assign(p, { x: o.x, y: o.y, base: o.y }); Object.assign(G.s, { x: o.x, y: o.y + 1.3 });
  const lazy = r() < .6; let inp = {}, left = 0;
  for (let n = 0; n < 2400; n++) {
    if (left-- <= 0) {
      if (lazy && r() < .5) { inp = {}; left = r() * 180; }
      else { const d = r(); inp = { l: d < .4, r: d >= .4 && d < .8, u: r() < .2, d: r() < .12, jump: r() < (lazy ? .12 : .35), throw: r() < (lazy ? .15 : .45) }; left = r() * (lazy ? 8 : 45); }
    }
    const x = p.x, y = p.y, dead = p.dead; step(G, inp);
    if (dead || p.dead || G.ev.some(e => ['rescue', 'post', 'respawn', 'rinse'].includes(e.type))) continue;
    if (Math.abs(p.x - x) > LIMIT || Math.abs(p.y - y) > LIMIT) return `seed ${seed}${chain ? ' with the chain' : ''}, tick ${n}: from ${x.toFixed(2)},${y.toFixed(2)} to ${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  }
  return null;
}

test('random play all over the level never moves him more than a unit in one tick', () => {
  const bad = [];
  for (const o of STARTS) for (let seed = 0; seed < (o.sink ? 30 : 8); seed++) { const why = wander(o, seed); if (why) { bad.push(`from ${o.x},${o.y} ${why}`); break; } }
  assert.deepEqual(bad, []);
});
