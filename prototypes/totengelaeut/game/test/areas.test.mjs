import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { bot, secretScript } from '../src/sim/bot.js';
import { areaOf, parseAt, safeGround, setGod } from '../src/sim/spot.js';
import { cues } from '../src/cues.js';
import { play } from './golden.mjs';
import { grip } from '../src/sim/grip.js';

const golden = JSON.parse(readFileSync(new URL('golden.json', import.meta.url), 'utf8'));
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
// Nothing but one floor and one checkpoint: every other list and object is missing.
const BARE = { id: 'bare', SOLIDS: [{ x0: -6, x1: 6, y0: -2, y1: 0, kind: 'earth' }], CHECK: [{ x: 0, y: 0, name: 'start' }] };

// Tick for tick as recorded before the level data left the rules.
function same(name) {
  const got = play(name), want = golden[name], i = want.marks.findIndex((m, i) => m !== got.marks[i]);
  assert.ok(i < 0, `${name} leaves the recorded run between tick ${i * 600} and ${(i + 1) * 600}`);
  assert.deepEqual(got, want);
}
test('golden run: bot seed 1', () => same('bot1'));
test('golden run: bot seed 2', () => same('bot2'));
test('golden run: bot seed 3', () => same('bot3'));
test('golden run: bot seed 4', () => same('bot4'));
test('golden run: bot seed 5', () => same('bot5'));
test('golden run: three deaths', () => { assert.equal(golden.deaths.deaths, 3); same('deaths'); });

test('a level with one floor and one checkpoint runs 600 ticks without an error', () => {
  // Walks off both ends, jumps and throws all three ways.
  const script = i => ({ ...KEYS, r: i % 300 > 60 && i % 300 < 170, l: i % 300 >= 170, jump: i % 90 < 20, u: i % 150 < 50, d: i % 150 >= 100, throw: i % 45 < 3 });
  for (const [who, god] of [[(G, i) => script(i), false], [(G, i) => script(i), true], [G => bot(G), false], [G => secretScript(G), false]]) {
    const G = create({ area: BARE }), seen = new Set();
    if (god) setGod(G, true);
    for (let i = 0; i < 600; i++) { step(G, who(G, i)); cues(G); for (const e of G.ev) seen.add(e.type); }
    assert.equal(G.L.id, 'bare');
    assert.ok([G.p.x, G.p.y, G.s.x, G.s.y].every(Number.isFinite), `${G.p.x},${G.p.y} ${G.s.x},${G.s.y}`);
    assert.deepEqual(cues(G), { choir: 0, knell: 0, hush: 0 });
    assert.ok(!seen.has('formation') && !seen.has('tooth') && !seen.has('toll'));
  }
  assert.ok(safeGround(create({ area: BARE }), 1, 3));
  assert.equal(parseAt('1,0', create({ area: BARE }).L).x, 1);
  assert.equal(areaOf(0, create({ area: BARE }).L), '');
});

test('each rule with a mark or a door is off without it', () => {
  // The cemetery's own masonry with no marks, doors, secret or procession: walk the places where they would act.
  const { MARKS, DOORS, SECRET, FORM, ...rest } = LEVELS.cemetery;
  for (const [x, y] of [[36, 0], [113, 8.4], [121, 8.4], [165, -6], [180, -6], [272, 3], [352, 22.4]]) {
    const G = create({ area: rest, check: 5 });
    Object.assign(G.p, { x, y, base: y, build: 0, inv: 99 }); Object.assign(G.s, { x, y: y + 1.3 });
    for (let i = 0; i < 200; i++) step(G, { ...KEYS, d: i > 100, u: i > 50 && i <= 100, throw: i % 40 < 3 });
    for (let i = 0; i < 60; i++) step(G, bot(G));
    assert.deepEqual([G.teeth.length, G.wall.hits, G.gate.lever, G.form.st, G.bell.st, G.yard.length], [0, 0, false, 'wait', 'wait', 0]);
    assert.ok(G.solids.every(s => Number.isFinite(s.x0) && Number.isFinite(s.y1)), 'no half door among the solids');
  }
});

test('a level without FORM and SECRET walks past the trigger and throws at the wall with both rules off', () => {
  // Every mark and door stays, so each of the two guards has to hold by itself.
  const { FORM, SECRET, ...rest } = LEVELS.cemetery, { tooth } = rest.MARKS;
  const play = (area, hand) => {
    const G = create({ area, check: 4 }), seen = new Set();
    const put = (x, y) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, f: 1 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3 }); };
    const go = (n, keys) => { for (let i = 0; i < n; i++) { G.p.inv = 99; step(G, { ...KEYS, ...keys(i) }); for (const e of G.ev) seen.add(e.type); } };
    put(FORM.trigger - 4, FORM.y); go(90, () => ({ r: true }));
    const past = G.p.x > FORM.trigger + 1, started = G.form.st !== 'wait';
    if (hand) G.grip = hand;
    put(113.5, SECRET.top); go(90, i => ({ throw: i > 5 && i < 9 }));
    const hits = G.wall.hits;
    put(tooth.x, SECRET.top); go(1, () => ({}));
    return { past, started, formation: seen.has('formation'), knock: seen.has('knock'), hits, teeth: G.teeth.length };
  };
  assert.deepEqual(play(LEVELS.cemetery), { past: true, started: true, formation: true, knock: true, hits: 1, teeth: 1 });
  // Way 2, without smart aim: with no secret to take the throw, smart aim would send it to the loaded ring over the roof.
  assert.deepEqual(play(rest, grip(2)), { past: true, started: false, formation: false, knock: true, hits: 0, teeth: 0 });
});

test('create refuses an area it does not know and names it', () => {
  assert.throws(() => create({ area: 'nowhere' }), /nowhere/);
  assert.throws(() => create({ area: 'toString' }), /toString/);
});

test('the level and the keep ride along unseen', () => {
  const G = create();
  assert.equal(G.L, LEVELS.cemetery);
  assert.equal(G.teeth, G.keep.teeth);
  for (const k of ['L', 'keep', 'own']) assert.ok(!Object.keys(G).includes(k), k);
  assert.ok(!('L' in JSON.parse(JSON.stringify(G))));
});

test('the fall that kills is the level\'s own depth', () => {
  assert.equal(LEVELS.cemetery.deathY, -40);
  const fall = y => { const G = create(); G.en = []; Object.assign(G.p, { x: 30, y, build: 0, ground: false }); step(G, { ...KEYS }); return G.deaths; };
  assert.equal(fall(-30), 0);
  assert.equal(fall(-40.1), 1);
});

test('?at takes the whole area, down to where the fall kills', () => {
  assert.deepEqual(parseAt('362,30'), { x: 362, y: 30 });
  assert.deepEqual(parseAt('361,-26.8'), { x: 361, y: -26.8 });
  assert.equal(parseAt('10,-41'), null);
  assert.equal(parseAt('575,0'), null); // the office behind the turning door reaches to 574
  // A wider and deeper area is accepted as far as it reaches.
  const L = create({ area: { ...BARE, SOLIDS: [{ x0: 500, x1: 545, y0: -28, y1: -24, kind: 'earth' }] } }).L;
  assert.deepEqual(parseAt('540,-24', L), { x: 540, y: -24 });
});
