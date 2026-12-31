// The places of the game with the game's own grip: single presses, the head stays by itself. (The vault's exit rings, the
// hoops, Splint's ring and both wheels are also walked by the bot, bot.test.mjs, and the stolen head is chase.test.mjs's.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, target, DT } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { keys } from '../src/sim/ways.js';
import { bot } from '../src/sim/bot.js';
import { cross } from './late-hand.mjs';

const chained = area => ({ ...newKeep(), area, chain: true });
function stand(area, x, y, f = 1) {
  const G = create({ area, keep: chained(area) }); G.en = [];
  Object.assign(G.p, { x, y, base: y, f, build: 0, ground: true }); Object.assign(G.s, { x, y: y + 1.3 });
  return G;
}
// The keys for `seconds`; what happened in that time.
function run(G, seconds, k = {}) {
  const ev = [];
  for (let i = 0; i < seconds / DT; i++) { G.p.inv = 9; step(G, keys(typeof k === 'function' ? k(i) : k)); ev.push(...G.ev); }
  return ev;
}
const press = (G, more) => run(G, .1, { ...more, throw: true });

// The gap from the playtest: the first pair of hoops from any place of its floor, with keys that arrive up to ten ticks late; the other
// ways from hoop to hoop on time.
test('the first pair of hoops is crossed by single presses, however late the keys arrive; the other ways on time', () => {
  const HOOPS = LEVELS.quarter.HOOPS;
  assert.deepEqual(HOOPS[0].rings, ['try1', 'try2']);
  for (const [n, way] of HOOPS.entries()) for (const late of n ? [0] : [0, 3, 6, 10]) {
    for (const perks of [[], ['boot'], ['peg'], ['boot', 'peg']]) for (const x of [way.x0 + .6, way.at - 3, way.at, way.x1 - .6]) {
      const r = cross(way, late, { perks, x });
      assert.ok(r.ok, `${way.rings} from ${x}, ${late} ticks late, perks ${perks}: ${r.why} at ${r.x?.toFixed(1)},${r.y?.toFixed(1)}, bit ${r.bites}`);
    }
  }
});

test('the button alone, as the hint says it, does for the low kick too', () => {
  for (const way of LEVELS.quarter.HOOPS) for (const late of [0, 6]) { const r = cross(way, late, { low: false }); assert.ok(r.ok, `${way.rings}, ${late} ticks late: ${r.why}, bit ${r.bites}`); }
});

// The game's own chain, state for state: the bot with the chain in hand. Record again only when its flight, its swing or these
// places are meant to change: the failure prints the new line.
test('the game\'s chain flies and swings as it was recorded', () => {
  for (const [area, check, want] of [['cemetery', 7, '5 4cf888887d01e52c'], ['quarter', 1, '7 85b29d0845a9cc0d'], ['works', 4, '2 f34daf8de4ac7342']]) {
    const G = create({ area, check, seed: 1, keep: chained(area) }), h = createHash('sha256'); let bites = 0;
    for (let n = 0; n < 2400; n++) { step(G, bot(G)); bites += G.ev.filter(e => e.type === 'bite').length; h.update(JSON.stringify([G.p.x, G.p.y, G.p.vx, G.p.vy, G.s.st, G.s.x, G.s.y, G.s.len ?? 0])); }
    assert.ok(bites, `${area}: no ring bitten`); assert.equal(`${bites} ${h.digest('hex').slice(0, 16)}`, want, area);
  }
});

test('a ring on a great wheel holds the head by itself while the wheel turns', () => {
  const G = stand('works', 151.8, 10);
  assert.ok([...press(G, { u: true }), ...run(G, 1)].some(e => e.type === 'bite' && e.id.startsWith('w1-')));
  const ring = G.s.ring, at = [ring.x, ring.y];
  run(G, 6);
  assert.deepEqual([G.s.st, G.s.ring.id], ['bite', ring.id]);
  assert.ok(Math.hypot(ring.x - at[0], ring.y - at[1]) > 3, 'the wheel has not turned');
});

test('the ring in Splint\'s arena holds the head by itself, and Up takes him to it', () => {
  const r = LEVELS.quarter.RINGS.find(r => r.id === LEVELS.quarter.MARKS.splint.ring);
  const G = create({ area: 'quarter', check: 12, keep: chained('quarter') });
  Object.assign(G.p, { x: r.x - 3, f: 1, build: 0 }); Object.assign(G.s, { x: r.x - 3, y: G.p.y + 1.3 });
  run(G, .2);
  assert.equal(target(G, keys({ u: true }))?.id, r.id);
  assert.ok([...press(G, { u: true }), ...run(G, .5)].some(e => e.type === 'bite' && e.id === r.id));
  run(G, 2.5, i => ({ u: i % 30 > 2 }));
  assert.ok(G.s.st === 'bite' && G.p.y > r.y - 2.6, `at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
});

test('the head lies in the black water until a second press calls it home', () => {
  const pool = LEVELS.cemetery.WATERS.find(w => w.back?.x === 32.6);
  const G = stand('cemetery', pool.back.x, pool.back.y, -1);
  press(G); run(G, 4);
  assert.deepEqual([G.s.st, !!G.s.wet, G.s.x > pool.x0 && G.s.x < pool.x1], ['fly', true, true]);
  press(G); run(G, 2);
  assert.equal(G.s.st, 'home');
});
