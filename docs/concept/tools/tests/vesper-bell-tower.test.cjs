// The Bell tower: a level three stages high, built from plain parts and entities. It must be frozen JSON data, pass the level check
// without a single warning, have every stone reachable on foot by the reach graph, climb in the order of its lanterns, and carry the
// gargoyle, the Bat ceiling and the thurible on the way and the finish bell on top. Whether a run can ring the bell is the golden
// test's job (the "bell-tower" scenario).
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const tower = globalThis.VesperLevels.bellTower;
const cards = globalThis.VesperMonsters;

const byX = (a, b) => a.x - b.x;
const ofType = type => tower.entities.filter(e => e.type === type);

test('the Bell tower is deep-frozen, JSON-compatible data with its own ids, and the other levels are still there', () => {
  assert.ok(tower, 'VesperLevels.bellTower exists');
  assert.equal(tower.id, 'bell-tower');
  assert.deepEqual(JSON.parse(JSON.stringify(tower)), tower);
  const frozen = v => !v || typeof v !== 'object' || (Object.isFrozen(v) && Object.values(v).every(frozen));
  assert.ok(frozen(tower), 'frozen all the way down');
  const ids = [...game.partsOf(tower), ...tower.entities].map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, 'parts and entities share one id space without clashes');
  for (const part of game.partsOf(tower)) {
    assert.ok(['ground', 'shelf', 'block'].includes(part.kind) && ['path', 'back', 'front'].includes(part.layer), part.id);
    assert.ok(part.x1 < part.x2 && part.x2 <= tower.width, part.id);
  }
  for (const key of ['width', 'capDepth', 'bodyHeight', 'crouchHeight', 'bodyHalfWidth', 'rearFloorY', 'fallY', 'start']) assert.ok(key in tower, key);
  assert.ok(globalThis.VesperLevels.crossing && globalThis.VesperLevels.practiceYard && globalThis.VesperLevels.monsterYard);
  for (const key of ['roost', 'belfry', 'watch', 'niche']) assert.equal(tower[key], undefined, key + ': no set piece of the crossing');
});

test('it is three stages high: top about -1120, and the finish bell is far above the start', () => {
  assert.ok(tower.top >= -1200 && tower.top <= -1040, 'top is about -1120: ' + tower.top);
  assert.equal(game.topOf(tower), tower.top);
  const bell = ofType('bell');
  assert.equal(bell.length, 1);
  assert.ok(tower.start.y - bell[0].y >= 1000, 'the bell stands more than a thousand px above the start');
  assert.ok(bell[0].y - game.cameraY({level: tower, player: {y: bell[0].y}}) < 560, 'the bell is within one stage of the camera at the top');
  const lowest = Math.min(...game.partsOf(tower).filter(p => (p.layer ?? 'path') === 'path').map(p => p.y));
  assert.equal(lowest, bell[0].y, 'the bell is on the highest stone');
  assert.ok(tower.top <= lowest - 373 - 0, 'the top leaves room for the camera above the bell');
});

test('the level check says nothing about it: no warning and no note', () => {
  assert.deepEqual(B.checkLevel(tower), []);
});

test('every path surface is reachable on foot from the start stone, by the graph that the level check uses', () => {
  const r = B.reachOf(tower);
  assert.ok(r, 'a stone lies under the start');
  assert.equal(r.foot.size, r.surfaces.length, 'every surface is reached without a spear step');
  const peak = r.surfaces.reduce((best, f) => f.y < best.y ? f : best);
  assert.ok(r.foot.has(peak), 'the highest stone is one of them');
});

test('one gargoyle, one Bat ceiling and one thurible on the way, then the bell: in the order of the climb', () => {
  assert.equal(ofType('gargoyle').length, 1);
  assert.equal(ofType('thurible').length, 1);
  const bats = ofType('bellbat');
  assert.equal(bats.length, 4, 'the Bat ceiling is four bellbats');
  assert.ok(bats.every(e => e.group === 'bat-ceiling-1'));
  for (const type of ['candle', 'moth']) assert.equal(ofType(type).length, 0, type);
  const group = globalThis.VesperFormations['bat-ceiling'];
  const members = [...bats].sort(byX), spots = members.map(e => [e.x + e.triggerDx, e.y + e.triggerDy]);
  assert.ok(spots.every(([x, y]) => x === spots[0][0] && y === spots[0][1]), 'every bat measures from one spot');
  members.forEach((e, i) => {
    assert.equal(e.x, spots[0][0] + group.members[i].dx);
    assert.equal(e.delay ?? 0, group.members[i].delay);
    assert.equal(e.delayRight, group.members[i].delayRight);
  });
  // The bats hang from one ceiling block, with a stone to stand on 133 px under it.
  const underside = bats[0].y, ceiling = game.partsOf(tower).find(p => p.kind === 'block' && p.bottom === underside && bats.every(b => b.x > p.x1 && b.x < p.x2));
  assert.ok(ceiling, 'a block that all four bats hang from');
  assert.ok(tower.platforms.some(p => p.kind === 'ground' && p.x1 <= ceiling.x1 && p.x2 >= ceiling.x2 && p.y - underside === 133), 'floor under the whole ceiling');
  // The climb: thurible, then the ceiling, then the gargoyle, then the bell; each higher than the one before.
  const order = [ofType('thurible')[0], members[0], ofType('gargoyle')[0], ofType('bell')[0]];
  assert.deepEqual(order.map(e => e.y), [...order.map(e => e.y)].sort((a, b) => b - a), 'each one stands higher than the one before');
  assert.ok(cards.gargoyle.check(tower, ofType('gargoyle')[0]).length === 0, 'the gargoyle has stone below it to watch');
});

test('a lantern at each stage, every one tied to its own stone, lit in the order of the climb', () => {
  const lanterns = ofType('lantern').sort(byX);
  assert.ok(lanterns.length >= 4);
  assert.deepEqual(lanterns.map(e => e.y), [...lanterns.map(e => e.y)].sort((a, b) => b - a), 'higher with each step east: the order the game counts them in is the order of the climb');
  const parts = game.partsOf(tower);
  for (const l of lanterns.slice(1)) {
    const span = parts.find(p => p.id === l.span);
    assert.ok(span && span.y === l.y && l.x >= span.x1 && l.x <= span.x2, l.id + ' names the stone it stands on');
  }
  // The stages: the base stage (y >= 0), the second (-300 .. 0) and the third above.
  const stage = y => y >= 0 ? 1 : y > -300 ? 2 : 3;
  assert.deepEqual([...new Set(lanterns.map(l => stage(l.y)))].sort(), [1, 2, 3], 'lanterns on all three stages');
  // The game rings the first bell the courier is grounded at or east of, at any height, so every other stone lies west of it.
  const bell = ofType('bell')[0];
  assert.ok(parts.filter(p => (p.layer ?? 'path') === 'path' && p.y !== bell.y).every(p => p.x2 < bell.x), 'no stone below the loft reaches the bell');
  assert.ok(lanterns.every(l => l.x < bell.x));
});

test('ledges above the base stage use ground parts with y < 0, and there are shelves and blocks among the steps too', () => {
  const path = game.partsOf(tower).filter(p => (p.layer ?? 'path') === 'path');
  assert.ok(path.filter(p => p.kind === 'ground' && p.y < 0).length >= 5, 'ledges above the base stage');
  assert.ok(path.filter(p => p.kind === 'shelf').length >= 3, 'shelves');
  assert.ok(path.filter(p => p.kind === 'block').length >= 2, 'blocks');
  // Every step up is one jump: the rise from stone to the nearest stone below it never passes 100 px.
  for (const p of path.filter(q => q.y < tower.start.y)) {
    const below = path.filter(q => q !== p && q.y > p.y && q.y - p.y <= 100 && q.x1 - 130 <= p.x2 && q.x2 + 130 >= p.x1);
    assert.ok(below.length > 0 || p.y >= tower.start.y - 100 || p.id === 'ceiling', p.id + ' has a stone within one jump under it');
  }
});
