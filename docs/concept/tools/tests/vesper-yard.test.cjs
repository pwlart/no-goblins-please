// The practice yard: a short level built only from generic parts and entities (no roost, no belfry, no watch, no niche).
// It must be plain frozen data, play without any of the crossing's set pieces, pass the level check and use what it teaches.
// Whether a run can reach its bell is the golden test's job (the "yard" scenario).
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const yard = globalThis.VesperLevels.practiceYard;

const run = (s, ticks, input = {}) => { for (let i = 0; i < ticks; ++i) game.step(s, input); return s; };
const partsOf = level => game.partsOf(level);

test('the practice yard is deep-frozen, JSON-compatible data with its own ids', () => {
  assert.ok(yard, 'VesperLevels.practiceYard exists');
  assert.deepEqual(JSON.parse(JSON.stringify(yard)), yard);
  const frozen = v => !v || typeof v !== 'object' || (Object.isFrozen(v) && Object.values(v).every(frozen));
  assert.ok(frozen(yard), 'frozen all the way down');
  const ids = [...partsOf(yard), ...yard.entities].map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, 'parts and entities share one id space without clashes');
  for (const part of partsOf(yard)) {
    assert.ok(['ground', 'shelf', 'block'].includes(part.kind) && ['path', 'back', 'front'].includes(part.layer), part.id);
    assert.ok(part.x1 < part.x2 && part.x2 <= yard.width, part.id);
  }
  for (const key of ['width', 'capDepth', 'bodyHeight', 'crouchHeight', 'bodyHalfWidth', 'rearFloorY', 'fallY', 'start']) {
    assert.ok(key in yard, key);
  }
});

test('it carries no set piece of the crossing, and plain parts and entities cover everything it teaches', () => {
  for (const key of ['roost', 'belfry', 'watch', 'niche']) assert.equal(yard[key], undefined, key);
  const layers = new Set(partsOf(yard).map(p => game.layerOf(p)));
  assert.deepEqual([...layers].sort(), ['back', 'front', 'path']);
  const kinds = new Set(partsOf(yard).filter(p => game.layerOf(p) === 'path').map(p => p.kind));
  assert.deepEqual([...kinds].sort(), ['block', 'ground', 'shelf']);
  const types = yard.entities.map(e => e.type);
  for (const type of ['candle', 'lantern', 'badge', 'bell', 'ring']) assert.ok(types.includes(type), type);
  assert.ok(types.filter(t => t === 'candle').length >= 3, 'a pair for the watch and a guard behind a low block');
  assert.equal(types.filter(t => t === 'bell').length, 1);
  // The candle watch is the formation as data: two candles of one group facing away from each other.
  const watch = yard.entities.filter(e => e.group === 'candle-watch-1');
  assert.equal(watch.length, 2);
  assert.deepEqual(watch.map(e => e.face).sort(), [-1, 1]);
  // A low block: a path block the courier can only pass crouched.
  const low = partsOf(yard).filter(p => p.kind === 'block' && game.layerOf(p) === 'path').filter(p => {
    const floors = partsOf(yard).filter(f => game.layerOf(f) === 'path' && f.kind !== 'shelf' && f.x1 <= p.x1 && f.x2 >= p.x2 && f.y > p.bottom);
    return floors.some(f => f.y - p.bottom >= yard.crouchHeight && f.y - p.bottom < yard.bodyHeight);
  });
  assert.ok(low.length >= 1, 'a block with room for a crouched courier but not a standing one');
});

test('the level check says nothing about the yard, only that its badge needs a spear step', () => {
  const warnings = B.checkLevel(yard);
  assert.deepEqual(warnings.filter(w => w.severity === 'warn'), []);
  assert.deepEqual(warnings.map(w => w.id.split(':')[0]), ['spear']);
});

test('a state of the yard runs without a roost, a bridge, a watch or a niche', () => {
  const s = game.create({ level: yard });
  assert.equal(s.level, yard);
  assert.deepEqual([s.player.x, s.player.y], [yard.start.x, yard.start.y]);
  assert.ok(s.player.grounded === true);
  assert.equal(s.compiled.decks.length, 1);
  assert.equal(s.compiled.roost, null);
  run(s, 120, { right: true });
  run(s, 60, {});
  assert.ok(s.player.x > yard.start.x);
  // The gargoyle slot is inert: it never wakes, and a thrown knife cannot hit it.
  assert.equal(s.toad.hp, 0);
  assert.equal(s.toad.phase, 'statue');
  assert.equal(s.monsters.filter(m => m.card === 'candle').length, yard.entities.filter(e => e.type === 'candle').length);
});

test('falling respawns at the start, a thrown knife and a spear fly, and an edit rebuilds the state', () => {
  const s = game.create({ level: yard });
  s.player.y = yard.fallY + 10;
  game.step(s, {});
  assert.equal(s.retries, 1);
  assert.deepEqual([s.player.x, s.player.y], [yard.start.x, yard.start.y]);
  // Past the lantern, a fall brings the courier back to the lantern.
  const lantern = yard.entities.find(e => e.type === 'lantern');
  game.placeCourier(s, { x: lantern.x + 20, y: lantern.y });
  run(s, 3, {});
  assert.equal(s.checkpoint, 1);
  s.player.y = yard.fallY + 10;
  game.step(s, {});
  assert.equal(s.retries, 2);
  assert.deepEqual([s.player.x, s.player.y], [lantern.x, lantern.y]);
  run(s, 30, { throw: true });
  run(s, 30, { swap: true, up: true });
  run(s, 30, { throw: true, up: true });
  const edited = JSON.parse(JSON.stringify(yard));
  edited.entities = edited.entities.filter(e => e.type !== 'candle');
  s.level = edited;
  game.rebuild(s);
  assert.equal(s.monsters.length, 0);
  assert.equal(s.candle, undefined);
  run(s, 10, {});
  assert.equal(s.toad.hp, 0);
});

test('the reach overlay and the builder helpers accept the yard', () => {
  const s = game.create({ level: yard });
  const result = globalThis.VesperReach.reach(s);
  assert.ok(result && result.landings.length > 0);
  assert.ok(B.hitTest(yard, { x: yard.start.x, y: yard.start.y + 30 }), 'the start bank can be picked');
  const moved = B.movePart(yard, partsOf(yard).find(p => p.layer === 'path').id, 10, 0);
  assert.ok(moved.undo, 'a part of the yard can be moved');
  const cut = B.removeItem(yard, partsOf(yard).find(p => p.kind === 'shelf').id);
  assert.ok(cut.undo, 'a shelf of the yard can be deleted: there is no set piece to protect');
});

// Where the lessons bite: the low block is a wall for a standing courier and a standing throw, the rise wants a held jump.
const at = (x, y = 409) => { const s = game.create({ level: yard }); game.placeCourier(s, { x, y }); return s; };
const guardOf = s => s.monsters.find(m => m.id === 'guard-candle');

test('the low block stops a standing courier and a standing throw, but not a crouched courier or a low throw', () => {
  const low = yard.platforms.find(p => p.id === 'low-block');
  assert.ok(yard.bodyHeight > yard.start.y - low.bottom && yard.start.y - low.bottom >= yard.crouchHeight);
  let s = at(1080);
  run(s, 80, { right: true });
  assert.equal(s.player.x, low.x1 - yard.bodyHalfWidth, 'a standing courier stops at the block');
  s = at(1080);
  s.god = true; // the candle behind the block would catch him
  run(s, 200, { right: true, down: true });
  assert.ok(s.player.x > low.x2 + yard.bodyHalfWidth && s.player.crouched, 'a crouched courier walks under it');
  s = at(1090);
  run(s, 1, { throw: true }); run(s, 45, {});
  assert.equal(guardOf(s).hp, 2, 'a standing throw hits the block, not the candle behind it');
  s = at(1090);
  run(s, 1, { down: true, throw: true }); run(s, 45, { down: true });
  assert.equal(guardOf(s).hp, 1, 'a low throw passes under the block and hits the candle');
  run(s, 300, { down: true });
  assert.ok(guardOf(s).x >= low.x2 + 19, 'the candle keeps to its pocket: the block is a wall for it');
});

test('the rise wants a held jump and a tap is not enough', () => {
  const rise = yard.platforms.find(p => p.id === 'rise');
  let s = at(rise.x1 - 15);
  for (let i = 0; i < 70; i++) game.step(s, { right: true, jump: true });
  assert.ok(s.player.grounded && s.player.y === rise.y, 'a held jump lands on the rise');
  s = at(rise.x1 - 15);
  for (let i = 0; i < 70; i++) game.step(s, { right: true, jump: i < 3 });
  assert.equal(s.player.y, yard.start.y, 'a tap falls back to the court');
});
