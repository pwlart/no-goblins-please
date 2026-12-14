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

// ---- the arena on top: a longer loft, a sixth lantern, the Bell Warden, the bell behind it ----
const partOf = id => game.partsOf(tower).find(p => p.id === id);
const entityOf = id => tower.entities.find(e => e.id === id);

test('the arena: width 2800, a loft from 1430 to 2800 (the east edge of the level) at -720, the east wall at 2760..2800', () => {
  assert.equal(tower.width, 2800);
  const loft = partOf('loft');
  assert.deepEqual([loft.x1, loft.x2, loft.y], [1430, 2800, -720]);
  const wall = partOf('wall-east');
  assert.deepEqual([wall.x1, wall.x2, wall.layer], [2760, 2800, 'back']);
});

test('six lanterns, the sixth at the entrance of the loft with its stone named; the Warden at 2410 facing west; the bell at 2660', () => {
  const lanterns = ofType('lantern').sort(byX);
  assert.equal(lanterns.length, 6);
  const sixth = entityOf('tower-lantern-6');
  assert.equal(lanterns[5], sixth, 'the last lantern in the order of the climb');
  assert.deepEqual([sixth.x, sixth.y, sixth.span], [1735, -720, 'loft']);
  const warden = entityOf('tower-warden');
  assert.deepEqual([warden.type, warden.x, warden.y, warden.face], ['warden', 2410, -720, -1]);
  assert.equal(entityOf('tower-bell').x, 2660);
  assert.equal(ofType('warden').length, 1);
  assert.ok(warden.x - sixth.x > cards.warden.tuning.wakeX, 'lantern 6 is outside its wake range (620)');
  assert.deepEqual(B.checkLevel(tower), [], 'the level check still says nothing');
});

// ---- the fight, played on the real level from lantern 6 ----
// The bot is the policy of vesper-warden.test.cjs, copied (no import across test files): it walks in to about 250 px, jumps and throws
// on the rise and the fall, holds a jump over a wave, stands in a gap between shards, crouches for the low bat, and walks to the bell.
function atLantern6(options = {}) {
  const s = game.create({level: tower, ...options});
  const lantern = s.compiled.lanterns[5];
  Object.assign(s.player, {x: lantern.x, y: lantern.y});
  s.checkpoint = 6;
  return s;
}
const wardenOf = s => s.monsters.find(m => m.card === 'warden');
function bot(s) {
  const T = cards.warden.tuning;
  const p = s.player, m = wardenOf(s), keys = {};
  // Once it is falling or fallen, walk to the bell (the lock holds until the fall is over, and the loft goes on behind the bell).
  if (!m || m.phase === 'dying' || m.phase === 'dead') return {right: true};
  const side = Math.sign(m.x - p.x) || 1, d = (m.x - p.x) * side, toward = side > 0 ? 'right' : 'left', away = side > 0 ? 'left' : 'right';
  const two = m.hp <= T.phaseTwoAt, tk = n => (two ? Math.round(n * T.phaseTwoFactor) : n);
  const h = m.homeY - p.y, half = s.level.bodyHalfWidth;
  const reach = T.waveWidth / 2 + half;
  let wave = Infinity;
  for (const w of m.waves) {
    const ahead = (p.x - w.x) * w.dir;
    if (ahead > -reach) wave = Math.min(wave, Math.max(0, (ahead - reach) / T.waveSpeed));
  }
  const fromSide = Math.max(0, (d - T.width / 2 - T.waveWidth / 2 - reach) / T.waveSpeed) + 1;
  if (m.phase === 'slam' && m.phaseTicks < tk(T.slamWindup)) wave = Math.min(wave, tk(T.slamWindup) - m.phaseTicks + fromSide);
  else if (m.phase === 'idle' && !m.bats.length && m.attack % 2 === 0) wave = Math.min(wave, Math.max(0, tk(T.idleTicks) - m.phaseTicks) + tk(T.slamWindup) + fromSide);
  const shards = m.phase === 'shards' || m.shards.length > 0 ||
    (m.phase === 'idle' && m.attack % 2 === 1 && tk(T.idleTicks) - m.phaseTicks < 8);
  // The one change to the policy of vesper-warden.test.cjs: it never backs west of x 1740, where the Bat ceiling would wake (its reach ends
  // at 1730). The Warden's west leash ends at 1960, which leaves 220 px, so it can stand in the safe band of the shards (172 to 213 px) there.
  const guard = 1740, room = side > 0 ? m.x - guard : Infinity;
  const want = shards ? (room >= 172 ? Math.min(192, room) : 110) : Math.min(250, room), off = d - want, pace = Math.abs(off) > 30 ? s.ticks % 2 === 0 : s.ticks % 4 === 0;
  if (pace && off < -8) keys[away] = true; else if (pace && off > 8) keys[toward] = true;
  const low = m.bats.find(b => b.wait === 0 && b.y > m.homeY - 70);
  if (low) {
    const ahead = (p.x - low.x) * low.dir;
    if (ahead < 160 && ahead > -40) { keys.down = true; delete keys[away]; delete keys[toward]; }
  }
  if (p.grounded) {
    const free = !m.bats.length && !shards && (wave <= 28 || wave >= 66);
    keys.jump = free && !s.previous.jump;
  } else {
    keys.jump = true;
    if (h >= 72 && h <= 106 && s.ticks % 2 === 0) { keys.throw = true; delete keys[away]; keys[toward] = true; }
  }
  return keys;
}
function fight(s, {delay = 0, max = 8000} = {}) {
  const queue = Array.from({length: delay}, () => ({}));
  let ticks = 0;
  while (!s.finished && ticks < max) {
    queue.push(bot(s));
    game.step(s, queue.shift());
    ticks++;
  }
  return ticks;
}

test('a courier who idles on lantern 6 for 900 ticks is not caught and the Warden stays asleep', () => {
  const s = atLantern6();
  for (let i = 0; i < 900; i++) game.step(s, {});
  assert.equal(s.retries, 0);
  assert.equal(wardenOf(s).phase, 'sleep');
  assert.equal(s.checkpoint, 6);
});

test('from lantern 6 the bot fells the Warden and rings the bell, god mode off, also with every decision 6 ticks late', () => {
  for (const delay of [0, 6]) {
    const s = atLantern6();
    assert.ok(!s.god);
    const ticks = fight(s, {delay});
    assert.equal(s.retries, 0, 'delay ' + delay + ': never caught');
    assert.ok(s.finished, 'delay ' + delay + ': the bell rang after ' + ticks + ' ticks');
    assert.equal(wardenOf(s).phase, 'dead');
    assert.ok(s.player.x >= entityOf('tower-bell').x && s.player.y === -720);
  }
});

test('with god mode on, walking to the bell while the Warden lives does not finish; after its fall the bell rings', () => {
  const s = atLantern6();
  s.god = true;
  for (let i = 0; i < 1500; i++) game.step(s, s.player.x < 2675 ? {right: true} : {});
  assert.ok(s.player.x >= 2675 && s.player.y === -720, 'he walked through the arena to the bell: ' + s.player.x);
  assert.notEqual(wardenOf(s).phase, 'dead');
  assert.equal(s.finished, false, 'the bell does not count while it lives');
  wardenOf(s).hp = 1;
  Object.assign(wardenOf(s), {phase: 'dying', phaseTicks: 0});
  for (let i = 0; i < 400 && !s.finished; i++) game.step(s, {});
  assert.equal(wardenOf(s).phase, 'dead');
  assert.ok(s.finished, 'once it has fallen the bell counts');
});

test('the final hit, then right held through the death scene: the courier waits at the locked bell, never falls, and the bell rings when it is over', () => {
  const s = atLantern6();
  const m = wardenOf(s), x0 = 2200;
  Object.assign(s.player, {x: x0, y: -720, grounded: true, vy: 0});
  Object.assign(m, {phase: 'idle', phaseTicks: 0, hp: 1, hits: 19});
  let hitAt = -1, dyingTicks = 0, atBellWhileLocked = false;
  for (let i = 0; i < 900 && !s.finished; i++) {
    const dying = m.phase === 'dying';
    let keys;
    if (hitAt < 0) {
      // hold the Warden where it is and throw a level knife from the rise of a jump (the weak spot is hit on tick 12)
      m.x = 2410; m.phaseTicks = 0;
      keys = {jump: true, throw: i === 11};
    } else keys = {right: true};
    game.step(s, keys);
    if (hitAt < 0 && m.phase === 'dying') hitAt = i;
    if (dying) {
      dyingTicks++;
      if (s.player.x >= entityOf('tower-bell').x) atBellWhileLocked = true;
      if (m.phase === 'dying') assert.equal(s.finished, false, 'the bell does not ring during the death scene');
    }
    assert.equal(s.retries, 0, 'never caught, never fell (tick ' + i + ', x ' + s.player.x + ', y ' + s.player.y + ')');
  }
  assert.ok(hitAt >= 0, 'the throw was the final hit');
  assert.ok(dyingTicks >= 100 && atBellWhileLocked, 'he stood at the locked bell while it fell: ' + dyingTicks);
  assert.equal(wardenOf(s).phase, 'dead');
  assert.ok(s.finished, 'the bell rings once it is over');
  assert.ok(s.player.y === -720 && s.player.x >= entityOf('tower-bell').x);
});

test('a courier who keeps about 200 px from the Warden (never jumps) is never touched by the Bat ceiling: the bats lie asleep behind him', () => {
  const s = atLantern6();
  const bats = () => s.monsters.filter(m => m.card === 'bellbat');
  let caught = 0, woken = false, minX = Infinity, hits = 0;
  for (let i = 0; i < 2400; i++) {
    const m = wardenOf(s);
    const d = m.x - s.player.x, keys = {};
    if (m.phase !== 'sleep') {
      if (d > 215) keys.right = true; else if (d < 190) keys.left = true;
    } else keys.right = true;
    const before = s.retries;
    game.step(s, keys);
    minX = Math.min(minX, s.player.x);
    if (bats().some(b => b.state !== 'hang')) woken = true;
    if (s.retries > before) caught++;
  }
  assert.equal(woken, false, 'no bellbat ever woke');
  assert.ok(minX >= 1735, 'he never went west of the lantern: ' + minX);
  // How he fares otherwise is not the point (a standing courier is caught by a slam wave or a shard), but the bats are not the reason.
  assert.ok(caught >= 0);
});
