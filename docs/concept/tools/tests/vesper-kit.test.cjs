// The shared helpers of the monster cards (VesperMonsters.kit): a ground body that falls and lands, the patrol limits,
// the box-against-stone test and the id hash.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game = globalThis.VesperPlay;
const kit = globalThis.VesperMonsters.kit;
const crossing = globalThis.VesperLevels.crossing;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
function yard({ parts = [], shelves = [] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', 0, 2000, 409), ground('toad-span', 2100, 2500, 389), ...parts];
  level.shelves = [shelf('perch', 2168, 2232, 284), ...shelves];
  level.entities = [];
  level.belfry.lantern = 'none';
  return level;
}
const world = opts => game.create({ level: yard(opts) });
const half = 17.5, height = 70;
const body = (x, y, extra = {}) => ({ x, y, vx: 0, vy: 0, ...extra });
const G = 0.625, CAP = 15;

test('the kit still is a helper: it has no id, so card loops skip it, and the gargoyle stays last', () => {
  assert.equal(kit.id, undefined);
  const cards = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
  assert.equal(cards.at(-1), 'gargoyle');
  for (const name of ['body', 'limits', 'hitsStone', 'hash']) assert.equal(typeof kit[name], 'function', name);
});

test('body: gravity is added before the move, capped at 15, and the body lands on ground', () => {
  const s = world();
  const m = body(300, 300);
  const r = kit.body(s, m, { half, height });
  assert.equal(m.vy, G, 'gravity first');
  assert.equal(m.y, 300 + G, 'then the move');
  assert.deepEqual(r, { grounded: false, wall: 0, fell: false });
  let ticks = 1;
  while (!r.grounded && ticks < 200) { Object.assign(r, kit.body(s, m, { half, height })); ticks++; }
  assert.equal(r.grounded, true);
  assert.equal(m.y, 409, 'on the floor line');
  assert.equal(m.vy, 0);
  // Standing on the ground it stays grounded tick after tick.
  for (let i = 0; i < 5; i++) assert.deepEqual(kit.body(s, m, { half, height }), { grounded: true, wall: 0, fell: false });
  assert.equal(m.y, 409);
});

test('body: the fall speed never exceeds 15 px/tick', () => {
  const s = world();
  const m = body(300, -400);
  let top = 0;
  for (let i = 0; i < 80; i++) { kit.body(s, m, { half, height }); top = Math.max(top, m.vy); if (m.y >= 409) break; }
  assert.equal(top, CAP);
});

test('body: lands on a shelf from above, passes it from below', () => {
  const s = world({ shelves: [shelf('board', 200, 400, 300)] });
  const down = body(300, 250);
  let r;
  for (let i = 0; i < 40 && !(r = kit.body(s, down, { half, height })).grounded; i++);
  assert.equal(down.y, 300, 'lands on the shelf');
  assert.equal(r.grounded, true);
  // From below: jumping up through the shelf, the body is not stopped by it, and comes down onto it.
  const low = world({ shelves: [shelf('board', 200, 400, 380)] });
  const up = body(300, 409, { vy: -12 });
  const seen = [];
  for (let i = 0; i < 12; i++) { kit.body(low, up, { half, height }); seen.push(up.y); }
  assert.ok(Math.min(...seen) < 380 - 5, 'rose through the shelf: ' + Math.min(...seen));
  let landed;
  for (let i = 0; i < 40 && !(landed = kit.body(low, up, { half, height })).grounded; i++);
  assert.equal(up.y, 380, 'and came down on it');
});

test('body: lands on top of a block and is stopped under it', () => {
  const s = world({ parts: [block('slab', 500, 700, 309, 335)] });
  const down = body(600, 200);
  let r;
  for (let i = 0; i < 40 && !(r = kit.body(s, down, { half, height })).grounded; i++);
  assert.equal(down.y, 309, 'on the block top');
  // Jumping up from the floor under the block: the head stops at the underside.
  const jump = body(600, 409, { vy: -9 });
  for (let i = 0; i < 20; i++) kit.body(s, jump, { half, height });
  assert.ok(jump.y - height >= 335 - 1e-9, 'head not inside the block: ' + (jump.y - height));
});

test('body: stops at a wall on each side and reports it', () => {
  const s = world({ parts: [block('wall', 500, 600, 309, 409 + 26)] });
  const right = body(400, 409, { vx: 5 });
  let r;
  for (let i = 0; i < 40; i++) { r = kit.body(s, right, { half, height }); if (r.wall) break; }
  assert.equal(r.wall, 1);
  assert.equal(right.x, 500 - half);
  const left = body(700, 409, { vx: -5 });
  for (let i = 0; i < 60; i++) { r = kit.body(s, left, { half, height }); if (r.wall) break; }
  assert.equal(r.wall, -1);
  assert.equal(left.x, 600 + half);
});

test('body: a body that falls off a ledge keeps falling and reports fell below fallY', () => {
  const t = game.create({ level: Object.assign(yard(), { platforms: [ground('floor', 0, 1000, 409), ground('toad-span', 2100, 2500, 389)] }) });
  const f = body(1020, 409, { vx: 0 });
  let r;
  for (let i = 0; i < 200; i++) { r = kit.body(t, f, { half, height }); if (r.fell) break; }
  assert.equal(r.fell, true);
  assert.ok(f.y > t.level.fallY);
});

test('body: no tunnelling at 15 px/tick through a 26 px cap', () => {
  const s = world({ parts: [ground('deck', 600, 900, 300)] });
  for (let start = 120; start < 160; start += 1.3) {
    const m = body(700, start, { vy: 15 });
    let r;
    for (let i = 0; i < 60; i++) { r = kit.body(s, m, { half, height }); if (r.grounded) break; }
    assert.equal(m.y, 300, 'caught by the deck from start ' + start);
  }
});

test('limits: for the candle (half 19, height 58) equals the old rule on every stretch of the crossing, with and without own limits', () => {
  // The old rule, written out: where the candle may walk.
  function old(s, m) {
    const hf = 19, ht = 58;
    const floor = s.compiled.surfaces.find(f => f.y === m.y && m.x >= f.x1 && m.x <= f.x2);
    let low = m.min ?? (floor ? floor.x1 + hf : m.x), high = m.max ?? (floor ? floor.x2 - hf : m.x);
    for (const f of s.compiled.solids) {
      if (!(f.y < m.y && m.y - ht < f.bottom)) continue;
      if (f.x2 <= m.x) low = Math.max(low, f.x2 + hf);
      else if (f.x1 >= m.x) high = Math.min(high, f.x1 - hf);
    }
    return { low, high };
  }
  let checked = 0;
  for (const name of ['crossing', 'practiceYard', 'monsterYard', 'bellTower']) {
    const level = globalThis.VesperLevels[name];
    const s = game.create({ level });
    for (const f of s.compiled.surfaces) for (const x of [f.x1, (f.x1 + f.x2) / 2, f.x2, f.x1 + 7]) {
      for (const extra of [{}, { min: f.x1 + 30 }, { max: f.x2 - 30 }, { min: f.x1 - 9, max: f.x2 + 9 }]) {
        const m = { x: x, y: f.y, ...extra };
        const want = old(s, m);
        const got = kit.limits(s, m.x, m.y, 19, { height: 58, min: m.min ?? null, max: m.max ?? null });
        assert.deepEqual(got, want, `${name} ${f.y} ${x} ${JSON.stringify(extra)}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 100, 'many stretches compared: ' + checked);
});

test('limits: a wider body keeps more clear of the ends of its stone and of walls', () => {
  const s = world({ parts: [block('wall', 800, 900, 309, 435)] });
  const narrow = kit.limits(s, 500, 409, 10), wide = kit.limits(s, 500, 409, 17.5);
  assert.deepEqual(narrow, { low: 10, high: 800 - 10 });
  assert.deepEqual(wide, { low: 17.5, high: 800 - 17.5 });
  assert.deepEqual(kit.limits(s, 5000, 409, 10), { low: 5000, high: 5000 }, 'off the stone it has no stretch');
});

test('hitsStone: true for a box overlapping solid stone, false for air, shelves and the box resting on top', () => {
  const s = world({ parts: [block('slab', 500, 700, 309, 335)], shelves: [shelf('board', 100, 300, 250)] });
  assert.equal(kit.hitsStone(s, { x1: 550, y1: 300, x2: 570, y2: 320 }), true);
  assert.equal(kit.hitsStone(s, { x1: 550, y1: 200, x2: 570, y2: 250 }), false, 'air');
  assert.equal(kit.hitsStone(s, { x1: 150, y1: 240, x2: 200, y2: 260 }), false, 'a shelf is not stone');
  assert.equal(kit.hitsStone(s, { x1: 550, y1: 250, x2: 570, y2: 309 }), false, 'touching the top is not overlapping');
  assert.equal(kit.hitsStone(s, { x1: 100, y1: 400, x2: 120, y2: 420 }), true, 'inside the floor');
});

test('hash: a stable integer, different per salt and per id, and usable as a draw', () => {
  const h = kit.hash('g1', 0);
  assert.ok(Number.isInteger(h) && h >= 0);
  assert.equal(kit.hash('g1', 0), h);
  assert.notEqual(kit.hash('g1', 1), h);
  assert.notEqual(kit.hash('g2', 0), h);
  const seen = new Set();
  for (let salt = 0; salt < 200; salt++) seen.add(kit.hash('h7', salt) % 60);
  assert.ok(seen.size > 30, 'the draws spread over 0 to 59: ' + seen.size);
  assert.ok(Number.isInteger(kit.hash(undefined, 3)));
});
