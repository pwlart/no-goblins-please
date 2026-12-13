// The Crypt walk: a level of plain parts and entities that shows the six monsters of the third stage, one stretch each, in the order
// guardian, mimic, hollow, thief, ember censer and spire fiend, with a lantern before every stretch and a finish bell. It must be frozen
// JSON data, compile, pass the level check without a warning (the thief's note about its badge is the one note it carries), keep that order,
// and leave the other built-in levels as they were. Whether each stretch can be played is the golden test's job (the "crypt-*" scenarios).
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const crypt = globalThis.VesperLevels.cryptWalk;
const cards = globalThis.VesperMonsters;
const kinds = ['guardian', 'mimic', 'hollow', 'thief', 'censer', 'fiend'];
const byX = (a, b) => a.x - b.x;

test('the Crypt walk is deep-frozen, JSON-compatible data with its own ids, and the other levels are still there', () => {
  assert.ok(crypt, 'VesperLevels.cryptWalk exists');
  assert.equal(crypt.id, 'crypt-walk');
  assert.deepEqual(JSON.parse(JSON.stringify(crypt)), crypt);
  const frozen = v => !v || typeof v !== 'object' || (Object.isFrozen(v) && Object.values(v).every(frozen));
  assert.ok(frozen(crypt), 'frozen all the way down');
  const ids = [...game.partsOf(crypt), ...crypt.entities].map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, 'parts and entities share one id space without clashes');
  for (const part of game.partsOf(crypt)) {
    assert.ok(['ground', 'shelf', 'block'].includes(part.kind) && ['path', 'back', 'front'].includes(part.layer), part.id);
    assert.ok(part.x1 < part.x2 && part.x2 <= crypt.width, part.id);
  }
  for (const key of ['width', 'capDepth', 'bodyHeight', 'crouchHeight', 'bodyHalfWidth', 'rearFloorY', 'fallY', 'start']) assert.ok(key in crypt, key);
  for (const key of ['crossing', 'practiceYard', 'monsterYard', 'bellTower']) assert.ok(globalThis.VesperLevels[key], key);
});

test('it carries no set piece of the crossing and no candle, and every new kind is a registered card', () => {
  for (const key of ['roost', 'belfry', 'watch', 'niche']) assert.equal(crypt[key], undefined, key);
  assert.equal(crypt.entities.filter(e => e.type === 'candle').length, 0);
  for (const kind of kinds) assert.ok(Object.hasOwn(cards, kind) && cards[kind].id === kind, kind);
});

test('it compiles and a courier can be put on it', () => {
  const compiled = game.compile(crypt);
  assert.ok(compiled.surfaces.length > 0);
  const s = game.create({ level: crypt });
  assert.equal(s.level, crypt);
  assert.equal(s.player.x, crypt.start.x);
  assert.equal(s.compiled.lanterns.length, 6);
  for (let i = 0; i < 30; i++) game.step(s, {});
  assert.equal(s.retries, 0, 'nothing reaches the start');
});

test('it has the six kinds, one of each, in the order of the stretches from west to east, and a finish bell at the end', () => {
  const monsters = crypt.entities.filter(e => Object.hasOwn(cards, e.type) && e.type !== 'kit').sort(byX);
  assert.deepEqual(monsters.map(e => e.type), kinds);
  const s = game.create({ level: crypt });
  assert.deepEqual(s.monsters.map(m => m.card).sort(), [...kinds].sort(), 'each spawns once');
  const bells = crypt.entities.filter(e => e.type === 'bell');
  assert.equal(bells.length, 1, 'a finish');
  assert.equal(bells[0].x, Math.max(...crypt.entities.map(e => e.x)), 'the bell is the last thing');
  assert.ok(bells[0].x < crypt.width);
  // A lantern comes before every stretch: the courier never has a monster between himself and the lantern he comes back to.
  const lanterns = crypt.entities.filter(e => e.type === 'lantern').sort(byX);
  assert.equal(lanterns.length, kinds.length);
  monsters.forEach((m, i) => {
    assert.ok(lanterns[i].x < m.x, 'a lantern before the ' + m.type);
    if (i) assert.ok(lanterns[i].x > monsters[i - 1].x, 'and after the one before');
  });
});

test('the level check says nothing but the thief\'s note about its badge: no warning', () => {
  const found = B.checkLevel(crypt);
  assert.deepEqual(found.filter(f => f.severity !== 'info'), [], 'no warning');
  assert.deepEqual(found.map(f => f.id), ['badge:crypt-thief']);
  assert.equal(found[0].severity, 'info');
});

test('the thief has a wall close behind it that a courier can still climb, and the fiend perches in free air', () => {
  const thief = crypt.entities.find(e => e.type === 'thief'), stub = crypt.platforms.find(p => p.id === 'thief-stub');
  assert.ok(stub.x1 - thief.x <= 60 && stub.x1 > thief.x, 'the stub is within 60 px of the thief, the distance at which a knife still catches it');
  assert.ok(thief.y - stub.y <= 80, 'a standing jump climbs it');
  const fiend = crypt.entities.find(e => e.type === 'fiend'), box = cards.fiend.hitBox(cards.fiend.create(fiend, crypt));
  const solid = game.compile(crypt).solids.some(f => box.x2 > f.x1 && box.x1 < f.x2 && box.y2 > f.y && box.y1 < f.bottom);
  assert.equal(solid, false, 'no stone at the perch');
  assert.ok(box.y2 < thief.y - 100, 'high above the floor');
});
