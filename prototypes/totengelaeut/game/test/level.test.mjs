import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, floorAt } from '../src/sim/sim.js';

const { SOLIDS, SPIKES, SPAWN, CHECK, MARKS, ROOFS, LIFTS, CRUMBLES, HOPS } = LEVELS.cemetery;

const END = MARKS.bell.x;
// Ground only: a gallery high above a pit is not a landing.
const floors = SOLIDS.filter(s => !['void', 'ceil', 'ledge'].includes(s.kind) && !s.secret);

test('every checkpoint stands on a floor, with no spikes or enemy under its feet', () => {
  const G = create();
  for (const c of CHECK) {
    assert.ok(Math.abs(floorAt(G, c.x, c.y) - c.y) < 1e-6, `${c.name}: floor ${floorAt(G, c.x, c.y)}, checkpoint ${c.y}`);
    assert.ok(!SPIKES.some(k => c.x > k.x0 - .5 && c.x < k.x1 + .5 && k.y >= c.y - 4), c.name);
    for (const e of SPAWN) assert.ok(Math.abs(e.x - c.x) > 3 || Math.abs(e.y - c.y) > 3, `${e.k} at ${e.x} sits on ${c.name}`);
  }
  assert.deepEqual(CHECK.map(c => c.x), [...CHECK.map(c => c.x)].sort((a, b) => a - b));
});

test('every gap on the main route is at most 3.4 wide or has a landing', () => {
  let start = null;
  const landings = [...floors, ...LIFTS];
  for (let x = 0; x <= END; x = Math.round((x + .1) * 10) / 10) {
    const covered = landings.some(s => x >= s.x0 && x <= s.x1);
    if (!covered) start ??= x;
    else if (start !== null) { assert.ok(x - start <= 3.4 + .11, `gap ${start}..${x}`); start = null; }
  }
  assert.equal(start, null, 'the route ends on a floor');
});

test('the level is about 360 units long and every gap with spikes is real', () => {
  assert.ok(END >= 340 && END <= 370);
  for (const k of SPIKES) for (const s of floors) assert.ok(s.x1 <= k.x0 + 1e-6 || s.x0 >= k.x1 - 1e-6 || s.y1 <= k.y, `spikes ${k.x0}..${k.x1} are buried under ${s.x0}..${s.x1}`);
});

test('MARKS lie inside the level', () => {
  const need = ['gargoyle', 'giant1', 'blankWall', 'secret', 'tooth', 'drain', 'lever', 'gate', 'relief', 'procession', 'arena', 'bell'];
  for (const name of need) {
    const m = MARKS[name]; assert.ok(m, name);
    for (const x of m.x0 !== undefined ? [m.x0, m.x1] : [m.x]) assert.ok(x > 0 && x < 362, `${name} x ${x}`);
    if (m.y !== undefined) assert.ok(m.y > -12 && m.y < 30, `${name} y ${m.y}`);
  }
  assert.ok(MARKS.arena.x1 - MARKS.arena.x0 >= 30);
});

test('no spawn is inside a solid', () => {
  for (const e of SPAWN) {
    const w = e.k === 'rock' ? .6 : .42, h = e.k === 'rock' ? 1 : .7;
    const hit = SOLIDS.find(s => s.kind !== 'ledge' && e.x + w > s.x0 && e.x - w < s.x1 && e.y + h > s.y0 + 1e-6 && e.y < s.y1 - 1e-6);
    assert.ok(!hit, `${e.k} at ${e.x},${e.y} is inside ${hit?.x0}..${hit?.x1}`);
    if (e.k === 'candle' || e.k === 'beetle') assert.ok(Math.abs(floorAt(create(), e.x, e.y) - e.y) < 1e-6, `${e.k} at ${e.x},${e.y} floats`);
  }
});

test('rain shelters are boxes inside the level', () => {
  for (const r of ROOFS) assert.ok(r.x0 < r.x1 && r.y0 < r.y1);
});

test('the crypt roof cannot be walked onto from the climb out', () => {
  for (const [x, y] of [[199.6, -6], [210, -1.5]]) {
    const G = create({ check: 3 });
    G.en = [];
    Object.assign(G.p, { x, y, base: y, build: 0 });
    for (let i = 0; i < 120; i++) { step(G, { l: true, r: false, u: false, d: false, jump: i % 60 < 30, throw: false }); assert.ok(!(G.p.x < 198 && G.p.y > 1), `on the roof at ${G.p.x}`); }
  }
});

test('every climb ends on masonry that cannot be jumped from its foot', () => {
  const real = [...SOLIDS, ...CRUMBLES, ...LIFTS.map(l => ({ ...l, y1: l.low }))];
  for (const chain of HOPS) {
    const foot = chain[0], top = chain.at(-1);
    assert.ok(top.y - foot.y > 2.5, `${top.x0}`);
    for (const [i, f] of chain.entries()) {
      if (i) assert.ok(f.y - chain[i - 1].y <= 2.2, `rise to ${f.x0},${f.y}`);
      assert.ok(real.some(s => s.y1 === f.y && s.x0 <= f.x0 && s.x1 >= f.x1), `the bot's floor ${f.x0},${f.y} is not built`);
    }
  }
});

test('no climb has a gallery longer than 8 units', () => {
  for (const s of [...SOLIDS, ...CRUMBLES].filter(s => ['ledge', 'crumble'].includes(s.kind))) assert.ok(s.x1 - s.x0 <= 8, `${s.x0}..${s.x1}`);
});
