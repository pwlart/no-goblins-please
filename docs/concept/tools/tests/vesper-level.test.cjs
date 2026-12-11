// The level is plain data. play.js compiles it, and the state carries both so later edits can recompile.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game = globalThis.VesperPlay;
const crossing = globalThis.VesperLevels.crossing;

const right = { right: true };
function run(s, ticks, input = right) { for (let i = 0; i < ticks; ++i) game.step(s, input); return s; }

test('the crossing is JSON-compatible data and the practice yard is still to come', () => {
  assert.equal(globalThis.VesperLevels.practiceYard, null);
  assert.deepEqual(JSON.parse(JSON.stringify(crossing)), crossing);
  const ids = [...crossing.platforms, ...game.shelvesOf(crossing), crossing.niche].map(part => part.id);
  assert.equal(new Set(ids).size, ids.length, 'every part has its own id');
  for (const part of [...crossing.platforms, ...game.shelvesOf(crossing), crossing.niche]) {
    assert.ok(['ground', 'shelf', 'block'].includes(part.kind) && part.layer === 'path', part.id);
    assert.ok(part.x1 < part.x2, part.id);
  }
  assert.equal(game.level.platforms, crossing.platforms, 'the old name still reads the crossing');
});

test('a new state defaults to the crossing and keeps its level and compiled lists', () => {
  const s = game.create();
  assert.equal(s.level, crossing);
  assert.deepEqual(s.compiled, game.compile(crossing));
  const { solids, shelves, decks, walkable } = s.compiled;
  assert.equal(solids.length, crossing.platforms.length + 1, 'platforms and the niche are solid');
  assert.equal(solids.at(-1).bottom, crossing.niche.bottom);
  assert.equal(solids[0].bottom, crossing.platforms[0].y + crossing.capDepth);
  assert.equal(shelves.length, 7, 'three loose shelves, the watch gallery and three belfry boards');
  assert.ok(shelves.every(f => f.oneWay));
  assert.equal(decks.length, crossing.belfry.openTicks + 1);
  assert.equal(decks[0], null);
  assert.equal(decks.at(-1).x2, crossing.belfry.bridge.x2);
  assert.equal(walkable.length, decks.length);
});

test('the state stays plain data: a clone steps exactly like the original', () => {
  const original = run(game.create(), 120);
  const viaStructured = structuredClone(original), viaJson = JSON.parse(JSON.stringify(original));
  for (const state of [original, viaStructured, viaJson]) run(state, 200);
  for (const copy of [viaStructured, viaJson]) {
    assert.deepEqual(copy.player, original.player);
    assert.deepEqual(copy.monsters, original.monsters);
    assert.equal(copy.ticks, original.ticks);
  }
});

test('an edited level takes effect once it is compiled again', () => {
  const edited = structuredClone(crossing);
  edited.platforms[0].x2 = 700; // close the first gap
  edited.entities.find(e => e.type === 'candle').x = 1500;
  const s = game.create({ level: edited });
  assert.equal(s.candle.x, 1500);
  assert.equal(s.compiled.solids[0].x2, 700);
  run(s, 140);
  assert.ok(s.player.x > 600 && s.player.grounded && s.player.y === edited.platforms[0].y && s.retries === 0,
    'the courier walks over the former gap');
  // Moving the platform back and recompiling in place restores the old floor.
  s.level = crossing; s.compiled = game.compile(s.level);
  run(s, 60);
  assert.ok(s.retries > 0 || !s.player.grounded, 'with the gap open again the courier falls');
});

test('camera and rear critters read the level of the state', () => {
  assert.equal(game.cameraX({ player: { x: 100 } }), 0);
  const wide = structuredClone(crossing);
  wide.width += 1000;
  const s = game.create({ level: wide });
  s.player.x = wide.width;
  assert.equal(game.cameraX(s), wide.width - 1280);
  const more = game.critters(1, 1, wide), same = game.critters(1, 1);
  assert.ok(more.length > same.length, 'a wider level has more rats on the eastern arcade');
});
