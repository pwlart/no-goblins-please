// The monster yard: a level of plain parts and entities that shows each monster of the second stage, one stretch each, with a lantern
// before every stretch, then the Bat ceiling and the Moth trio, and a finish bell. It must be frozen JSON data, pass the level check
// without a single warning, keep the order of the brief, and every monster in it must be within reach of a throw from the path stone.
// Whether a run can ring its bell is the golden test's job (the "monster-yard" scenario).
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const yard = globalThis.VesperLevels.monsterYard;
const cards = globalThis.VesperMonsters;

const monsters = yard?.entities.filter(e => Object.hasOwn(cards, e.type) && e.type !== 'kit') ?? [];
const byX = (a, b) => a.x - b.x;

test('the monster yard is deep-frozen, JSON-compatible data with its own ids, and the other levels are still there', () => {
  assert.ok(yard, 'VesperLevels.monsterYard exists');
  assert.equal(yard.id, 'monster-yard');
  assert.deepEqual(JSON.parse(JSON.stringify(yard)), yard);
  const frozen = v => !v || typeof v !== 'object' || (Object.isFrozen(v) && Object.values(v).every(frozen));
  assert.ok(frozen(yard), 'frozen all the way down');
  const ids = [...game.partsOf(yard), ...yard.entities].map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, 'parts and entities share one id space without clashes');
  for (const part of game.partsOf(yard)) {
    assert.ok(['ground', 'shelf', 'block'].includes(part.kind) && ['path', 'back', 'front'].includes(part.layer), part.id);
    assert.ok(part.x1 < part.x2 && part.x2 <= yard.width, part.id);
  }
  for (const key of ['width', 'capDepth', 'bodyHeight', 'crouchHeight', 'bodyHalfWidth', 'rearFloorY', 'fallY', 'start']) assert.ok(key in yard, key);
  assert.ok(globalThis.VesperLevels.crossing && globalThis.VesperLevels.practiceYard);
});

test('it carries no set piece of the crossing and has no candle', () => {
  for (const key of ['roost', 'belfry', 'watch', 'niche']) assert.equal(yard[key], undefined, key);
  assert.equal(yard.entities.filter(e => e.type === 'candle').length, 0);
  assert.deepEqual([...new Set(game.partsOf(yard).map(p => game.layerOf(p)))].sort(), ['back', 'front', 'path']);
});

test('the level check says nothing about it: no warning and no note', () => {
  assert.deepEqual(B.checkLevel(yard), []);
});

test('in order from west to east: bellbat, thurible, moth, four bats, three moths, and a finish bell, with a lantern before each stretch', () => {
  const stretches = [...yard.entities].filter(e => e.type === 'lantern' || Object.hasOwn(cards, e.type) || e.type === 'bell').sort(byX);
  const kinds = stretches.map(e => e.group ? e.group.replace(/-\d+$/, '') : e.type);
  // The members of one formation stand together in the list; fold each group into one step.
  const folded = kinds.filter((k, i) => i === 0 || k !== kinds[i - 1] || !/^(bat-ceiling|moth-trio)$/.test(k));
  assert.deepEqual(folded, ['lantern', 'bellbat', 'lantern', 'thurible', 'lantern', 'moth', 'lantern', 'bat-ceiling', 'lantern', 'moth-trio', 'bell']);
  const bats = yard.entities.filter(e => e.group === 'bat-ceiling-1'), trio = yard.entities.filter(e => e.group === 'moth-trio-1');
  assert.equal(bats.length, 4);
  assert.ok(bats.every(e => e.type === 'bellbat'));
  assert.equal(trio.length, 3);
  assert.ok(trio.every(e => e.type === 'moth'));
  assert.equal(yard.entities.filter(e => e.type === 'bell').length, 1);
  assert.equal(yard.entities.filter(e => e.type === 'lantern').length, 5);
  assert.ok(yard.entities.find(e => e.type === 'bell').x === Math.max(...yard.entities.map(e => e.x)), 'the bell is the last thing');
});

test('the formations stand as the builder places them: one group, the same spot to wake them, the delays of the formation', () => {
  for (const [group, formation] of [['bat-ceiling-1', globalThis.VesperFormations['bat-ceiling']], ['moth-trio-1', globalThis.VesperFormations['moth-trio']]]) {
    const members = yard.entities.filter(e => e.group === group).sort(byX);
    const spots = members.map(e => [e.x + e.triggerDx, e.y + e.triggerDy]);
    assert.ok(spots.every(([x, y]) => x === spots[0][0] && y === spots[0][1]), group + ': every member measures from one spot');
    const [x, y] = spots[0];
    members.forEach((e, i) => {
      const m = formation.members[i];
      assert.equal(e.type, m.card, group + ' member ' + i);
      assert.equal(e.x, x + m.dx);
      if (e.type === 'moth') assert.equal(e.y, y + m.dy);
      assert.equal(e.delay ?? 0, m.delay, group + ' delay ' + i);
      assert.equal(e.delayRight, m.delayRight, group + ' delayRight ' + i);
    });
  }
});

test('each lantern lies west of the stretch it belongs to, out of the monster\'s wake', () => {
  const lanterns = yard.entities.filter(e => e.type === 'lantern').sort(byX);
  const stretch = [['yard-bat'], ['yard-thurible'], ['yard-moth'], ['bat-ceiling-bat-1', 'bat-ceiling-bat-2', 'bat-ceiling-bat-3', 'bat-ceiling-bat-4'],
    ['moth-trio-moth-1', 'moth-trio-moth-2', 'moth-trio-moth-3']];
  const entity = id => yard.entities.find(e => e.id === id);
  const wake = {bellbat: 320, thurible: 0, moth: 260};
  lanterns.forEach((lantern, i) => {
    const members = stretch[i].map(entity);
    const nearest = Math.min(...members.map(m => m.x + (m.triggerDx ?? 0)));
    assert.ok(lantern.x < nearest - wake[members[0].type] - 20, 'lantern ' + lantern.id + ' stands clear of the wake of its stretch');
    if (i > 0) assert.ok(lantern.x > Math.max(...stretch[i - 1].map(entity).map(m => m.x)), 'after the stretch before');
  });
});

test('the bellbat of the single stretch hangs under a block that is low enough to cross and high enough to walk under', () => {
  const bat = yard.entities.find(e => e.id === 'yard-bat'), lintel = yard.platforms.find(p => p.id === 'bat-lintel');
  assert.equal(lintel.layer, 'path');
  assert.equal(lintel.bottom, bat.y, 'the bat hangs from the underside');
  assert.ok(bat.x > lintel.x1 && bat.x < lintel.x2);
  const floor = yard.platforms.find(p => p.id === 'yard-floor');
  assert.ok(floor.y - (bat.y + cards.bellbat.tuning.height) > yard.bodyHeight, 'a standing courier walks under the hanging bat');
});

test('the thurible hovers over flat floor, clear of a standing head, and its cloud can be passed in the closed part of the beat', () => {
  const t = yard.entities.find(e => e.id === 'yard-thurible'), tune = cards.thurible.tuning, floor = yard.platforms.find(p => p.id === 'yard-floor');
  assert.ok(floor.x1 <= t.x - 300 && floor.x2 >= t.x + 300 && !game.partsOf(yard).some(p => game.layerOf(p) === 'path' && p.id !== 'yard-floor' && p.x2 > t.x - 300 && p.x1 < t.x + 300),
    'flat, plain floor on both sides of it');
  assert.ok(t.y + tune.height / 2 + tune.sway < floor.y - yard.bodyHeight, 'a standing courier passes under its body');
  // The cloud falls from the lower edge to the floor and then fades: the open part and the fall take less than half of the beat.
  const fall = Math.ceil((floor.y - (t.y + tune.height / 2)) / (tune.cloudSpeed / game.hz));
  assert.ok(tune.warnTicks + fall + tune.fadeTicks < tune.period - 60, 'the courier has more than a second of quiet to cross the column');
});

test('the single moth has a long flat stretch to back off along', () => {
  const m = yard.entities.find(e => e.id === 'yard-moth'), floor = yard.platforms.find(p => p.id === 'yard-floor'), lantern = yard.entities.find(e => e.id === 'yard-lantern-3');
  assert.ok(floor.x1 <= m.x - cards.moth.tuning.leash && floor.x2 >= m.x + cards.moth.tuning.trigger, 'floor from the end of its leash to the end of its wake');
  assert.ok(m.x - lantern.x >= cards.moth.tuning.trigger + 300, 'room between the lantern and the moth to back off in');
  const solidsBetween = game.partsOf(yard).filter(p => game.layerOf(p) === 'path' && p.kind !== 'ground' && p.x2 > m.x - 600 && p.x1 < m.x + 300);
  assert.deepEqual(solidsBetween, [], 'no stone to catch the courier\'s back');
  // It does not sit where a standing level throw (46 px above the feet) reaches it: the courier has to wait for it to come.
  assert.ok(m.y + cards.moth.tuning.height / 2 < yard.start.y - 46);
});

// ---- Every monster can be struck by a throw from the path stone ----
// A throw is tried from the stone near the monster: level, from a crouch, and straight up, from a standing courier and a crouched one,
// facing either way. The courier takes no damage. A monster counts as within reach when any throw lowers its hit points.
const hits = (level, monsterId, x) => {
  const found = [];
  for (const face of [-1, 1]) for (const down of [false, true]) for (const up of [false, true]) {
    const s = game.create({ level });
    s.god = true;
    game.placeCourier(s, { x, y: level.start.y });
    const target = s.monsters.find(m => m.id === monsterId);
    const before = target.hp;
    game.step(s, { throw: true, up, down, left: face < 0, right: face > 0 });
    for (let i = 0; i < 40 && target.hp === before; ++i) game.step(s, { down, up: false });
    if (target.hp < before) found.push({ face, down, up, x });
  }
  return found;
};

test('every monster of the level is reachable by a throw from a path surface', () => {
  assert.equal(monsters.length, 1 + 1 + 1 + 4 + 3);
  const surfaces = game.compile(yard).surfaces;
  for (const m of monsters) {
    const home = m.x + (m.triggerDx ?? 0);
    const spots = [];
    for (const f of surfaces) for (let x = Math.max(f.x1 + 10, home - 320); x <= Math.min(f.x2 - 10, home + 320); x += 40) spots.push(x);
    assert.ok(spots.length > 0, m.id + ' has stone near it');
    let reached = null;
    for (const x of spots) {
      reached = hits(yard, m.id, x)[0];
      if (reached) break;
    }
    assert.ok(reached, m.id + ' can be struck by a throw from the stone near it');
  }
});

test('the thurible can be broken from below: an upward throw from under it strikes it, and two hits put it out', () => {
  const t = yard.entities.find(e => e.id === 'yard-thurible');
  const s = game.create({ level: yard });
  s.god = true;
  game.placeCourier(s, { x: t.x, y: yard.start.y });
  const m = s.monsters.find(x => x.id === t.id);
  for (let n = 0; n < 2; ++n) {
    for (let i = 0; i < 30; ++i) game.step(s, { throw: i === 0, up: true });
  }
  assert.equal(m.hp, 0);
});

test('a state of the monster yard starts everything at rest and a restart keeps the levels apart', () => {
  const s = game.create({ level: yard });
  assert.equal(s.level, yard);
  assert.deepEqual([s.player.x, s.player.y], [yard.start.x, yard.start.y]);
  assert.equal(s.monsters.length, 1 + 1 + 1 + 4 + 3);
  assert.ok(s.monsters.every(m => m.hp > 0));
  assert.ok(s.monsters.filter(m => m.card === 'bellbat').every(m => m.state === 'hang'));
  assert.ok(s.monsters.filter(m => m.card === 'moth').every(m => m.state === 'sit'));
  for (let i = 0; i < 90; ++i) game.step(s, {});
  assert.equal(s.retries, 0);
});
