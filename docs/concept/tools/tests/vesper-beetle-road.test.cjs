// Beetle road and the Escort: a level of plain parts and entities that shows the two beetles and their formation, one stretch each, with a
// lantern before every stretch and a finish bell. The formation is a scarab in front, a moth above and a small scarab behind. The level must be
// frozen JSON data, compile, pass the level check with nothing to say, keep the order of its stretches, and be fair: the first scarab is cleared by
// one full jump, the small scarab hits its wall, the scarab at the gap stays on its stone, and the escort can be passed. Those walks are played
// through VesperPlay.step with scripted input from each lantern (the golden test records the same walks as "beetle-*").
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/level-file.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const road = globalThis.VesperLevels.beetleRoad;
const escort = globalThis.VesperFormations?.escort;
const byX = (a, b) => a.x - b.x;

const flat = () => ({ id: 'plain', kind: 'ground', layer: 'path', x1: 0, x2: 2000, y: 409 });
const bare = () => { const l = structuredClone(globalThis.VesperLevels.cryptWalk); l.platforms = [flat()]; l.shelves = []; l.entities = [{ id: 'bell', type: 'bell', x: 1950, y: 409 }]; return l; };

test('the escort is a scarab in front, a moth above and a small scarab behind, each as it is alone', () => {
  assert.ok(escort, 'VesperFormations.escort exists');
  assert.equal(escort.id, 'escort');
  assert.equal(escort.label, 'Escort');
  assert.ok(typeof escort.explain === 'string' && escort.explain.length > 20);
  assert.deepEqual(JSON.parse(JSON.stringify(escort.members)), [
    { card: 'scarab', dx: -60, dy: 0, face: -1, delay: 0 },
    { card: 'moth', dx: 0, dy: -90, face: -1, delay: 0 },
    { card: 'scarablet', dx: 55, dy: 0, face: -1, delay: 0 },
  ]);
  assert.ok(Object.isFrozen(escort) && Object.isFrozen(escort.members));
});

test('placing the escort on flat stone makes one group of a scarab and a scarablet on the stone and a moth 90 px above the click', () => {
  const level = bare(), placed = B.placeFormation(level, 'escort', { x: 900, y: 409 });
  assert.ok(placed.undo, 'something was placed');
  const added = placed.level.entities.filter(e => e.type !== 'bell'), group = new Set(added.map(e => e.group));
  assert.equal(added.length, 3);
  assert.equal(group.size, 1, 'one group');
  const of = type => added.find(e => e.type === type);
  assert.deepEqual([of('scarab').x, of('scarab').y, of('scarab').face], [840, 409, -1]);
  assert.deepEqual([of('scarablet').x, of('scarablet').y, of('scarablet').face], [955, 409, -1]);
  assert.deepEqual([of('moth').x, of('moth').y], [900, 319], 'the moth keeps its place 90 px above the click');
  for (const e of added) assert.deepEqual([e.triggerDx, e.triggerDy], [900 - e.x, 409 - e.y], 'every member shares the click as its anchor');
  assert.deepEqual(B.checkLevel(placed.level).filter(f => f.severity !== 'info'), []);
});

test('placing the escort where a ground member has no stone places nothing', () => {
  const level = bare(), left = B.placeFormation(level, 'escort', { x: 30, y: 409 }), right = B.placeFormation(level, 'escort', { x: 1980, y: 409 });
  for (const placed of [left, right]) assert.equal(placed.level.entities.filter(e => e.type !== 'bell').length, 0, 'the scarab or the scarablet would stand in the air');
});

test('Beetle road is deep-frozen, JSON-compatible data with its own ids, and the other levels are still there', () => {
  assert.ok(road, 'VesperLevels.beetleRoad exists');
  assert.equal(road.id, 'beetle-road');
  assert.deepEqual(JSON.parse(JSON.stringify(road)), road);
  const frozen = v => !v || typeof v !== 'object' || (Object.isFrozen(v) && Object.values(v).every(frozen));
  assert.ok(frozen(road), 'frozen all the way down');
  const ids = [...game.partsOf(road), ...road.entities].map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, 'parts and entities share one id space without clashes');
  for (const part of game.partsOf(road)) {
    assert.ok(['ground', 'shelf', 'block'].includes(part.kind) && ['path', 'back', 'front'].includes(part.layer), part.id);
    assert.ok(part.x1 < part.x2 && part.x2 <= road.width, part.id);
  }
  for (const key of ['width', 'capDepth', 'bodyHeight', 'crouchHeight', 'bodyHalfWidth', 'rearFloorY', 'fallY', 'start']) assert.ok(key in road, key);
  for (const key of ['crossing', 'practiceYard', 'monsterYard', 'cryptWalk', 'bellTower']) assert.ok(globalThis.VesperLevels[key], key);
  for (const key of ['roost', 'belfry', 'watch', 'niche']) assert.equal(road[key], undefined, key);
  assert.ok(road.width >= 3400 && road.width <= 4200, 'a short level, a few thousand px: ' + road.width);
});

test('it compiles, a courier can be put on it, and the level check says nothing at all', () => {
  const s = game.create({ level: road });
  assert.equal(s.level, road);
  assert.equal(s.player.x, road.start.x);
  assert.equal(s.compiled.lanterns.length, 4);
  for (let i = 0; i < 30; i++) game.step(s, {});
  assert.equal(s.retries, 0, 'nothing reaches the start');
  assert.deepEqual(B.checkLevel(road), []);
});

test('it holds four lanterns, one bell, a scarab alone, a scarablet between two walls, a scarab with a gap behind it and the escort, in this order by x', () => {
  const monsters = road.entities.filter(e => ['scarab', 'scarablet', 'moth'].includes(e.type)).sort(byX);
  const lanterns = road.entities.filter(e => e.type === 'lantern').sort(byX), bells = road.entities.filter(e => e.type === 'bell');
  assert.equal(lanterns.length, 4);
  assert.equal(bells.length, 1, 'a finish');
  assert.equal(bells[0].x, Math.max(...road.entities.map(e => e.x)), 'the bell is the last thing');
  assert.ok(bells[0].x < road.width);
  assert.deepEqual(monsters.map(e => e.type), ['scarab', 'scarablet', 'scarab', 'scarab', 'moth', 'scarablet'], 'singles first, then the three of the escort');
  const [alone, small, atGap, front, moth, behind] = monsters;
  const groups = Object.groupBy(road.entities.filter(e => e.group), e => e.group);
  assert.equal(Object.keys(groups).length, 1, 'one escort group');
  assert.deepEqual(Object.values(groups)[0].map(e => e.id).sort(), [front.id, moth.id, behind.id].sort());
  for (const e of [alone, small, atGap]) assert.equal(e.group, undefined, e.id + ' stands alone');
  // A lantern comes before every stretch and after the one before.
  [alone, small, atGap, front].forEach((m, i) => {
    assert.ok(lanterns[i].x < m.x, 'a lantern before ' + m.id);
    if (i) assert.ok(lanterns[i].x > [alone, small, atGap][i - 1].x, 'and after the one before');
  });
  assert.ok(lanterns[3].x > atGap.x);
  assert.ok(behind.x < bells[0].x);
  // Ids and fields are shaped like the Crypt walk's.
  for (const e of road.entities) assert.ok(typeof e.id === 'string' && typeof e.type === 'string' && Number.isFinite(e.x) && Number.isFinite(e.y), e.id);
  for (const e of [alone, small, atGap, front, behind, moth]) assert.ok(e.face === 1 || e.face === -1, e.id + ' has a face');
  const s = game.create({ level: road });
  assert.deepEqual(s.monsters.map(m => m.card).sort(), ['moth', 'scarab', 'scarab', 'scarab', 'scarablet', 'scarablet']);
});

test('the scarablet stands between two low walls within a roll of the west one, and the scarab at the gap stands on a far bank a courier can jump to', () => {
  const small = road.entities.find(e => e.type === 'scarablet' && !e.group);
  const solids = game.compile(road).solids.filter(f => f.bottom - f.y <= 60);
  const left = solids.filter(f => f.x2 <= small.x && f.bottom >= small.y).sort((a, b) => b.x2 - a.x2)[0];
  const right = solids.filter(f => f.x1 >= small.x && f.bottom >= small.y).sort((a, b) => a.x1 - b.x1)[0];
  assert.ok(left && right, 'a wall on each side');
  assert.ok(small.x - left.x2 - 17 <= 360, 'it can roll into the west wall from where it stands: ' + (small.x - left.x2));
  assert.ok(small.y - left.y <= 60 && small.y - right.y <= 60, 'low enough for a standing jump');
  const atGap = road.entities.filter(e => e.type === 'scarab' && !e.group).sort(byX)[1];
  const banks = road.platforms.filter(p => p.layer === 'path' && p.kind === 'ground').sort((a, b) => a.x1 - b.x1);
  const far = banks.find(p => p.x1 <= atGap.x && p.x2 >= atGap.x), near = banks.filter(p => p.x2 < far.x1).pop();
  assert.ok(far && near, 'two banks');
  assert.ok(far.x1 - near.x2 > 40 && far.x1 - near.x2 <= 130, 'a gap a running jump clears: ' + (far.x1 - near.x2));
  assert.equal(far.y, near.y, 'the far bank is as high');
  assert.ok(atGap.x - far.x1 >= 120 && atGap.x - far.x1 <= 300, 'room to roll to the edge, which ends the stone: ' + (atGap.x - far.x1));
});

// ---- the walks, played through VesperPlay.step from a lantern with scripted input
const keyNames = { l: 'left', r: 'right', u: 'up', d: 'down', j: 'jump', t: 'throw', s: 'sneak' };
const inputAt = (script, tick) => { let keys = ''; for (const [from, held] of script) if (from <= tick) keys = held; return Object.fromEntries([...keys].map(k => [keyNames[k], true])); };
function walk(lantern, script, ticks, watch = () => {}) {
  const s = game.create({ level: road }), l = s.compiled.lanterns[lantern - 1];
  Object.assign(s.player, { x: l.x, y: l.y });
  s.checkpoint = lantern;
  const events = [];
  for (let i = 0; i < ticks; i++) {
    game.step(s, inputAt(script, i));
    for (const e of s.events) events.push(e.id);
    watch(s, i);
  }
  return { s, events, m: id => s.monsters.find(m => m.id === id) };
}
// One script per lantern: [tick, held keys]; the courier is put on the lantern with that checkpoint lit, as the golden test does. Found by driving the
// real simulation with a small bot (walk, wait for the tell, jump on the roll, throw on the back) and writing down what it pressed.
const scripts = {
  // Walk up, jump on the tick the roll starts and hold the jump; turn round and throw twice at the scarab on its back.
  alone: { ticks: 205, script: [[0, 'r'], [60, 'jr'], [105, 'r'], [109, ''], [119, 'l'], [175, 'lt'], [176, 'l'], [189, 'lt'], [190, '']] },
  // Jump the wall into the pocket (the scarablet sees him as he lands), stand, jump as it rolls under him into the wall, one throw, on over the east wall.
  small: { ticks: 270, script: [[0, 'r'], [15, 'jr'], [70, 'r'], [76, ''], [89, 'j'], [134, 'l'], [136, 'lt'], [137, ''], [138, 'r'], [215, 'jr'], [265, '']] },
  // Walk to the edge until the far scarab curls, wait while it rolls to the edge and lies on its back, then run and jump the gap.
  gap: { ticks: 255, script: [[0, 'r'], [57, ''], [95, 'r'], [113, 'jr'], [158, 'r'], [248, '']] },
  // Stop short of the moth, jump the first roll standing, break the scarab on its back with two knives, wait for the moth and shoot it, walk up to the
  // small scarab, jump its roll, one knife, then to the bell.
  escort: { ticks: 430, script: [[0,'r'],[35,''],[53,'j'],[98,''],[112,'lt'],[113,'l'],[126,'lt'],[127,'l'],[132,'r'],[163,''],[237,'rt'],[238,''],[257,'rt'],[258,''],[261,'r'],[275,''],[299,'j'],[344,''],[347,'lt'],[348,''],[353,'r'],[420,'']] },
};

test('the lone scarab is cleared by one full jump and broken on its back with two throws', () => {
  const alone = road.entities.find(e => e.type === 'scarab' && !e.group), phases = new Set();
  const r = walk(1, scripts.alone.script, scripts.alone.ticks, s => phases.add(s.monsters.find(m => m.id === alone.id).phase));
  assert.equal(r.s.retries, 0, 'never caught');
  for (const phase of ['walk', 'curl', 'roll', 'back']) assert.ok(phases.has(phase), 'it went through ' + phase);
  assert.equal(r.m(alone.id).hp, 0, 'two throws on its back break it');
  assert.equal(r.events.filter(e => e === 'hit-censer').length, 1, 'one that it survived');
  assert.equal(r.events.filter(e => e === 'break-scarab').length, 1);
  assert.ok(r.m(alone.id).phase === 'back' && r.s.player.x < alone.x, 'it lies where it ended, behind him');
});

test('the scarablet bonks the wall and is broken with one throw', () => {
  const small = road.entities.find(e => e.type === 'scarablet' && !e.group), seen = new Set();
  const r = walk(2, scripts.small.script, scripts.small.ticks, s => seen.add(s.monsters.find(m => m.id === small.id).phase));
  assert.equal(r.s.retries, 0, 'never caught');
  assert.ok(seen.has('roll') && seen.has('back'));
  assert.ok(r.events.includes('debris-stone'), 'it hit the wall');
  assert.equal(r.m(small.id).hp, 0, 'one throw on its back broke it');
  assert.equal(r.events.filter(e => e === 'break-scarab').length, 1);
  assert.ok(r.s.checkpoint >= 3, 'on to the next lantern');
});

test('the scarab at the gap rolls to the edge and stops on the stone, and the courier gets across', () => {
  const atGap = road.entities.filter(e => e.type === 'scarab' && !e.group).sort(byX)[1], far = road.platforms.find(p => p.x1 <= atGap.x && p.x2 >= atGap.x && p.layer === 'path');
  let leftmost = Infinity, onBack = false;
  const r = walk(3, scripts.gap.script, scripts.gap.ticks, s => {
    const m = s.monsters.find(x => x.id === atGap.id);
    leftmost = Math.min(leftmost, m.x);
    if (m.phase === 'back') { onBack = true; assert.ok(m.x - 23 >= far.x1 - 1e-6 && m.y === atGap.y, 'on its back it lies on the stone: ' + m.x); }
  });
  assert.equal(r.s.retries, 0, 'never caught, never fell');
  const m = r.m(atGap.id);
  assert.ok(m.y === atGap.y && m.hp === 2, 'the scarab is still on its stone and unhurt');
  assert.ok(onBack && leftmost - 23 >= far.x1 - 1e-6, 'it rolled toward the courier across the stone and ended on its back at the edge, never past it: ' + leftmost);
  assert.ok(leftmost - 23 <= far.x1 + 1, 'right at the edge: ' + leftmost);
  assert.ok(r.s.checkpoint >= 4, 'the courier is across and at the next lantern');
});

test('the escort is passed without being caught, and the bell is reached', () => {
  const bell = road.entities.find(e => e.type === 'bell');
  const r = walk(4, scripts.escort.script, scripts.escort.ticks);
  assert.equal(r.s.retries, 0, 'never caught');
  assert.ok(r.events.includes('enemy-wake'), 'they woke');
  assert.ok(r.s.finished && r.s.player.x >= bell.x, 'rang the bell');
});

test('a courier idling 900 ticks on any lantern is not bothered: no scarab leaves its walk', () => {
  road.entities.filter(e => e.type === 'lantern').forEach((_, n) => {
    const left = new Set();
    walk(n + 1, [[0, '']], 900, s => { for (const m of s.monsters) if (m.card !== 'moth' && m.phase !== 'walk') left.add(m.id + ':' + m.phase); if (s.retries) left.add('retry'); });
    assert.deepEqual([...left], [], 'lantern ' + (n + 1) + ' is out of every beetle\'s sight');
  });
});

test('the first scarab is clearable with one full jump held from the start of its roll, and 12 ticks late is caught', () => {
  const alone = road.entities.find(e => e.type === 'scarab' && !e.group);
  const attempt = late => {
    const s = game.create({ level: road });
    const l = s.compiled.lanterns[0];
    Object.assign(s.player, { x: l.x, y: l.y });
    s.checkpoint = 1;
    let rollAt = -1;
    for (let i = 0; i < 300; i++) {
      game.step(s, rollAt < 0 ? { right: true } : { right: true, jump: i - rollAt < 45 && i - rollAt >= late });
      if (rollAt < 0 && s.monsters.find(x => x.id === alone.id).phase === 'roll') rollAt = i + 1;
      if (s.retries > 0) return true;
      if (rollAt >= 0 && i > rollAt + 60) return false;
    }
    return false;
  };
  assert.equal(attempt(0), false, 'a full jump from the start of the roll clears it');
  assert.equal(attempt(12), true, '12 ticks late he is caught');
});
