// The Thief card: a harmless sneak that bolts away from the courier at 8.8 px/tick, turns only at walls, runs off ledges, escapes
// beyond 500 px (gone until the courier respawns) and leaves a collectable Pilgrim's badge when it is hit.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/level-file.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const crossing = globalThis.VesperLevels.crossing;
const card = globalThis.VesperMonsters.thief;
const T = card?.tuning;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const thief = (extra = {}) => ({ id: 't1', type: 'thief', x: 1000, y: 409, face: 1, ...extra });
function yard({ entities = [thief()], parts = [], floor = [0, 3000] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', floor[0], floor[1], 409), ground('toad-span', 3100, 3500, 389), ...parts];
  level.shelves = [shelf('perch', 3168, 3232, 284)];
  level.entities = entities;
  level.belfry.lantern = 'none';
  return level;
}
const idle = {};
function run(s, ticks, input = idle, each = () => {}) {
  for (let i = 0; i < ticks; ++i) { game.step(s, typeof input === 'function' ? input(i) : input); each(s, i); }
  return s;
}
const stand = (s, x, y = 409) => Object.assign(s.player, { x, y, grounded: true, vy: 0 });
const first = s => s.monsters[0];
const trace = (s, n) => { const out = []; run(s, n, idle, t => out.push(JSON.stringify(first(t)))); return out; };
// Steps only the card, the courier held at `courierX`.
function cardRun(s, ticks, courierX, each = () => {}) {
  const m = first(s);
  for (let i = 0; i < ticks; ++i) { stand(s, courierX); s.ticks++; card.step(s, m); each(m, i); }
}
// A thief that has just started running (the courier 100 px left of it, so it runs right).
function running(courierX = 900, level = yard()) {
  const s = game.create({ level });
  cardRun(s, 1, courierX);
  assert.equal(first(s).state, 'run');
  return s;
}

test('the card has an id, a ground placement, a text and frozen tuning', () => {
  assert.ok(card, 'VesperMonsters.thief exists');
  assert.equal(card.id, 'thief');
  assert.equal(card.placement, 'ground');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.ok(Object.isFrozen(card.tuning));
  assert.deepEqual([T.width, T.height, T.hp, T.wake, T.speed, T.gone], [30, 60, 1, 400, 8.8, 500]);
  const keys = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
  assert.ok(keys.includes('thief'));
  assert.equal(keys.at(-1), 'gargoyle', 'the gargoyle stays last');
});

test('the instance is plain data and starts on its perch, harmless and hittable', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
  assert.deepEqual([m.card, m.hp, m.x, m.y, m.state, m.drop], ['thief', T.hp, 1000, 409, 'perch', null]);
  assert.deepEqual(card.hitBox(m), { x1: 985, y1: 349, x2: 1015, y2: 409 });
  stand(s, 1000);
  assert.equal(card.contact(s, m), false, 'harmless on its perch, even with the courier on it');
  game.step(s, idle);
  assert.ok(!s.events.some(e => e.id === 'hit-censer'));
  const box = B.boundsOf(yard(), 't1');
  assert.deepEqual([box.x1, box.y1, box.x2, box.y2], [985, 349, 1015, 409]);
});

test('it wakes on horizontal distance only: 400 counts, 401 does not, height does not matter', () => {
  const edge = game.create({ level: yard() });
  cardRun(edge, 1, 1000 - T.wake);
  assert.equal(first(edge).state, 'run', 'exactly 400 across wakes it');
  const out = game.create({ level: yard() });
  cardRun(out, 100, 1000 - T.wake - 1);
  assert.equal(first(out).state, 'perch');
  assert.equal(first(out).x, 1000);
  const outRight = game.create({ level: yard() });
  cardRun(outRight, 100, 1000 + T.wake + 1);
  assert.equal(first(outRight).state, 'perch');
  const high = game.create({ level: yard() });
  const m = first(high);
  for (let i = 0; i < 1; i++) { stand(high, 1100, 100); high.ticks++; card.step(high, m); }
  assert.equal(m.state, 'run', 'a courier far above it still wakes it');
});

test('it runs away from the courier\'s side at 8.8 px/tick, starting on the wake tick, with a cue', () => {
  const fromLeft = game.create({ level: yard() });
  cardRun(fromLeft, 1, 900);
  const m = first(fromLeft);
  assert.deepEqual([m.state, m.face, m.x], ['run', 1, 1000 + T.speed], 'the first step is on the wake tick');
  assert.ok(fromLeft.events.some(e => e.id === 'step-stone'), 'the start cue');
  cardRun(fromLeft, 10, 900);
  assert.equal(+(m.x - 1000).toFixed(9), +(11 * T.speed).toFixed(9));
  assert.equal(m.y, 409);
  const fromRight = game.create({ level: yard() });
  cardRun(fromRight, 6, 1100);
  assert.deepEqual([first(fromRight).face, +(1000 - first(fromRight).x).toFixed(9)], [-1, +(6 * T.speed).toFixed(9)]);
  const on = game.create({ level: yard() });
  cardRun(on, 1, 1000);
  assert.equal(first(on).face, -1, 'standing exactly on it: it runs left');
  // The side is chosen once: the courier passing it later does not turn it.
  const kept = running(900);
  cardRun(kept, 5, 1300);
  assert.equal(first(kept).face, 1);
});

test('it is harmless and can be hit in every state it is in', () => {
  const perch = game.create({ level: yard() });
  const asleep = first(perch);
  assert.ok(card.hitBox(asleep));
  const s = running();
  const m = first(s);
  assert.ok(card.hitBox(m));
  const b = card.hitBox(m);
  assert.ok(b.x2 - b.x1 === T.width && b.y2 - b.y1 === T.height && b.y2 === m.y);
  // Air: it runs off a ledge and is hit while falling.
  const ledge = running(900, yard({ floor: [0, 1060], parts: [ground('low', 1060, 3000, 509)] }));
  const f = first(ledge);
  let n = 0;
  while (f.grounded && n++ < 20) cardRun(ledge, 1, 900);
  assert.equal(f.grounded, false);
  assert.ok(card.hitBox(f), 'hittable while falling');
  for (const k of [perch, s, ledge]) {
    for (const mm of k.monsters) {
      stand(k, mm.x + 5);
      assert.equal(card.contact(k, mm), false, 'never catches the courier');
    }
  }
  card.hurt(s, m, { x: m.x, y: m.y - 20 });
  stand(s, m.x);
  assert.equal(card.contact(s, m), false);
  assert.equal(card.hitBox(m), null, 'a defeated one has no hit box');
});

test('it turns only at walls, once and without jitter, and runs back at 8.8', () => {
  const s = running(900, yard({ parts: [block('w', 1300, 1500, 300, 435)] }));
  const m = first(s);
  const faces = [], xs = [];
  cardRun(s, 50, 900, mm => { faces.push(mm.face); xs.push(mm.x); });
  const turn = faces.findIndex(f => f === -1);
  assert.ok(turn > 0, 'it turned');
  assert.ok(faces.slice(turn).every(f => f === -1), 'one turn, no flip back');
  assert.ok(Math.max(...xs) <= 1300 - T.width / 2 + 1e-9, 'never inside the wall');
  assert.equal(+(xs[turn - 1] - xs[turn - 2]).toFixed(9) > 0, true);
  for (let i = turn + 1; i < xs.length; i++) assert.equal(+(xs[i - 1] - xs[i]).toFixed(9), T.speed, 'steady 8.8 away at ' + i);
  assert.equal(m.state, 'run', 'it did not escape: it never gets beyond 500 of a courier who stands still near it');
});

test('a wall to the left turns it too', () => {
  const s = game.create({ level: yard({ parts: [block('w', 600, 800, 300, 435)] }) });
  cardRun(s, 1, 1100);
  const m = first(s);
  assert.equal(m.face, -1);
  const faces = [];
  cardRun(s, 40, 1100, mm => faces.push(mm.face));
  assert.ok(faces.includes(1));
  assert.ok(m.x >= 800 + T.width / 2 - 1e-9);
});

test('it does not turn at the end of its ground: it runs off a ledge and falls with gravity', () => {
  const level = yard({ floor: [0, 1060], parts: [ground('low', 1060, 3000, 509)] });
  const s = running(900, level);
  const m = first(s);
  const ys = [], xs = [];
  cardRun(s, 30, 900, mm => { ys.push(mm.y); xs.push(mm.x); });
  assert.equal(m.state, 'run');
  assert.equal(m.face, 1, 'no turn at the ledge');
  assert.equal(m.y, 509, 'landed on the lower ground');
  assert.equal(m.grounded, true);
  assert.ok(ys.some(y => y > 409 && y < 509), 'it was in the air for a while');
  assert.ok(ys.every((y, i) => i === 0 || y >= ys[i - 1]), 'only ever downward');
  assert.ok(xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1] - T.speed) < 1e-9), 'the run never slowed');
});

test('beyond 500 px from the courier it is gone with hp 0, at that tick, and 500 exactly is not', () => {
  const s = running(900);
  const m = first(s);
  // The courier waits where he is; the thief gets away. Find the tick it goes.
  let n = 0;
  while (m.state === 'run' && n++ < 100) cardRun(s, 1, 900);
  assert.equal(m.state, 'gone');
  assert.equal(m.hp, 0);
  assert.ok(Math.abs(m.x - 900) > T.gone && Math.abs(m.x - T.speed - 900) <= T.gone, 'the first tick it was beyond 500 (' + (m.x - 900) + ')');
  assert.equal(card.hitBox(m), null);
  assert.equal(card.contact(s, m), false);
  const x = m.x;
  cardRun(s, 10, 900);
  assert.equal(m.x, x, 'gone stays gone');
  assert.equal(m.state, 'gone');
  // The same step with the courier close enough that it is exactly 500 away after the move.
  const t = game.create({ level: yard() });
  const k = first(t);
  Object.assign(k, { state: 'run', face: 1 }); // already running: the wake distance does not come into it
  stand(t, 1000 + T.speed - T.gone); // left of it, 500 after its next step
  t.ticks++; card.step(t, k);
  assert.equal(k.x - t.player.x, T.gone);
  assert.equal(k.state, 'run', 'exactly 500 away is still running');
  t.ticks++; stand(t, 1000 + T.speed - T.gone); card.step(t, k);
  assert.equal(k.state, 'gone');
});

test('a gone thief does not show on the minimap and is back as a thief on the perch after the courier respawns', () => {
  const s = game.create({ level: yard() });
  stand(s, 900);
  run(s, 60);
  assert.equal(first(s).state, 'gone');
  assert.equal(first(s).hp, 0, 'hp 0: the minimap leaves it out');
  s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  const m = first(s);
  assert.deepEqual([m.x, m.y, m.hp, m.state, m.vx, m.vy, m.drop, m.deadTicks], [1000, 409, T.hp, 'perch', 0, 0, null, 0]);
  assert.ok(card.hitBox(m));
});

test('falling out of the level: it is gone until the courier respawns, then back', () => {
  const s = running(900, yard({ floor: [0, 1010] }));
  const m = first(s);
  let n = 0;
  while (m.state === 'run' && n++ < 400) cardRun(s, 1, 1000 - 200 + n * 0);
  assert.equal(m.state, 'gone');
  assert.equal(m.hp, 0);
  assert.ok(m.y > s.level.fallY);
  assert.equal(card.hitBox(m), null);
  s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  assert.deepEqual([first(s).state, first(s).x, first(s).y, first(s).hp], ['perch', 1000, 409, T.hp]);
});

test('defeated on the ground: the badge lies at its feet, with id <id>-badge and a cue', () => {
  const s = running(900);
  const m = first(s);
  cardRun(s, 3, 900);
  const x = m.x;
  card.hurt(s, m, { x: m.x, y: m.y - 30 });
  assert.equal(m.state, 'dead');
  assert.equal(m.hp, 0);
  assert.equal(m.deadTicks, T.deathTicks);
  assert.deepEqual(m.drop, { id: 't1-badge', x, y: 409 });
  assert.ok(s.events.some(e => e.id === 'break-scarab'));
  assert.ok(s.events.some(e => e.id === 'lantern-lift'), 'the badge-left cue');
  assert.equal(card.hitBox(m), null);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
});

test('defeated in the air: the badge lies on the first floor at or below its feet at its own x', () => {
  const level = yard({ floor: [0, 1060], parts: [ground('low', 1060, 3000, 559), shelf('mid', 900, 1400, 480)] });
  const s = running(900, level);
  const m = first(s);
  let n = 0;
  while (m.grounded && n++ < 20) cardRun(s, 1, 900);
  assert.equal(m.grounded, false);
  // Over the shelf and the low ground: the shelf is the first floor below.
  Object.assign(m, { x: 1080, y: 420, vy: 3 });
  card.hurt(s, m, { x: m.x, y: m.y - 30 });
  assert.deepEqual(m.drop, { id: 't1-badge', x: 1080, y: 480 });
  // Beyond the shelf, over the low ground only.
  const t = running(900, level);
  const k = first(t);
  Object.assign(k, { x: 1450, y: 420, vy: 3, grounded: false });
  card.hurt(t, k, { x: k.x, y: k.y - 30 });
  assert.deepEqual(k.drop, { id: 't1-badge', x: 1450, y: 559 });
  // Standing on a shelf it lies on that shelf.
  const u = game.create({ level: yard({ entities: [thief({ y: 300 })], parts: [shelf('s', 900, 1100, 300)] }) });
  card.hurt(u, first(u), { x: 1000, y: 280 });
  assert.deepEqual(first(u).drop, { id: 't1-badge', x: 1000, y: 300 });
});

test('defeated over a pit: the badge lies at the last ground it stood on', () => {
  const level = yard({ floor: [0, 1060], parts: [ground('far', 1500, 3000, 409)] });
  const s = running(900, level);
  const m = first(s);
  let n = 0;
  while (m.x < 1100 && n++ < 20) cardRun(s, 1, 900);
  assert.equal(m.grounded, false);
  const ground0 = { x: m.lastX, y: m.lastY };
  assert.ok(ground0.x <= 1060 + T.width / 2 && ground0.y === 409);
  card.hurt(s, m, { x: m.x, y: m.y - 30 });
  assert.deepEqual(m.drop, { id: 't1-badge', x: ground0.x, y: 409 });
});

test('the courier grounded at the drop collects it: s.found, the cue, and it is gone from the thief', () => {
  const s = game.create({ level: yard() });
  stand(s, 900);
  run(s, 3);
  const m = first(s);
  assert.equal(m.state, 'run');
  card.hurt(s, m, { x: m.x, y: m.y - 30 });
  const drop = { ...m.drop };
  stand(s, drop.x - T.reach - 1);
  game.step(s, idle);
  assert.deepEqual(s.found, [], 'one pixel too far');
  assert.deepEqual(first(s).drop, drop);
  s.player.y = drop.y - 5; s.player.grounded = false; s.player.x = drop.x;
  s.ticks++; card.step(s, m);
  assert.deepEqual(s.found, [], 'not on the ground, not collected');
  stand(s, drop.x - T.reach);
  game.step(s, idle);
  assert.deepEqual(s.found, ['t1-badge'], 'exactly 16 away, grounded: collected');
  assert.equal(first(s).drop, null);
  assert.ok(s.events.some(e => e.id === 'bell-greeting'), 'the same cue as a placed badge');
  game.step(s, idle);
  assert.deepEqual(s.found, ['t1-badge'], 'only once');
});

test('the badge on a shelf needs the courier on that shelf, not on the ground below', () => {
  const level = yard({ entities: [thief({ y: 300 })], parts: [shelf('s', 900, 1100, 300)] });
  const s = game.create({ level });
  card.hurt(s, first(s), { x: 1000, y: 280 });
  stand(s, 1000, 409);
  game.step(s, idle);
  assert.deepEqual(s.found, []);
  stand(s, 1000, 300);
  game.step(s, idle);
  assert.deepEqual(s.found, ['t1-badge']);
});

test('the card keeps stepping after death and collects like a placed badge through the real step', () => {
  const s = game.create({ level: yard() });
  stand(s, 1000);
  const m = first(s);
  card.hurt(s, m, { x: m.x, y: m.y - 30 });
  assert.equal(m.state, 'dead');
  game.step(s, idle);
  assert.deepEqual(s.found, ['t1-badge']);
  assert.equal(m.deadTicks, T.deathTicks - 1, 'the burst counts down meanwhile');
});

test('an uncollected drop is gone at respawn, and a found badge is not dropped again', () => {
  const s = game.create({ level: yard() });
  stand(s, 900);
  run(s, 3);
  card.hurt(s, first(s), { x: first(s).x, y: 380 });
  assert.ok(first(s).drop);
  s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  assert.equal(first(s).drop, null);
  assert.equal(first(s).state, 'perch');
  assert.deepEqual(s.found, []);
  // Collect once, respawn, defeat again: no second badge.
  card.hurt(s, first(s), { x: 1000, y: 380 });
  stand(s, 1000);
  game.step(s, idle);
  assert.deepEqual(s.found, ['t1-badge']);
  s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  card.hurt(s, first(s), { x: 1000, y: 380 });
  assert.equal(first(s).drop, null, 'a found badge is not dropped again');
  assert.equal(first(s).state, 'dead');
  assert.deepEqual(s.found, ['t1-badge'], 'and not found twice');
});

test('the drop is not a level badge: compiled.badges stays as it was and the bell is not affected', () => {
  const level = yard();
  const before = JSON.stringify(game.compile(level).badges);
  const s = game.create({ level });
  stand(s, 900);
  run(s, 3);
  card.hurt(s, first(s), { x: first(s).x, y: 380 });
  assert.equal(JSON.stringify(s.compiled.badges), before);
});

// ---- fairness, with the real courier on flat ground ----
// The knife flies 11 px/tick for at most 24 ticks and the spear 16 px/tick for 49; the thief wakes at 400 and runs at 8.8.
function thrownAtWake(gap, weapon) {
  const s = game.create({ level: yard() });
  s.weapon = weapon;
  Object.assign(s.player, { x: 1000 - gap, y: 409, grounded: true, face: 1 });
  run(s, 80, i => ({ throw: i === 0 }));
  return first(s);
}
test('a knife thrown on the tick the thief starts running hits it when the courier is close', () => {
  for (const gap of [20, 60, 89]) {
    const m = thrownAtWake(gap, 'knife');
    assert.equal(m.state, 'dead', 'knife from ' + gap);
    assert.ok(m.drop, 'and it left its badge');
  }
});

test('measured: at the full waking distance neither knife nor spear thrown at the wake tick reaches it', () => {
  assert.notEqual(thrownAtWake(90, 'knife').state, 'dead', 'the knife reaches 89 px at most');
  assert.equal(thrownAtWake(T.wake, 'knife').state, 'gone');
  assert.equal(thrownAtWake(T.wake, 'spear').state, 'gone');
  assert.equal(thrownAtWake(266, 'spear').state, 'dead', 'the spear reaches 266 px');
  assert.notEqual(thrownAtWake(267, 'spear').state, 'dead');
});

test('a courier who only walks after it never catches it, and it is gone', () => {
  const s = game.create({ level: yard() });
  stand(s, 1000 - T.wake);
  let closest = Infinity, goneAt = null;
  run(s, 300, { right: true }, (t, i) => {
    const m = first(t);
    if (m.state === 'run') closest = Math.min(closest, Math.abs(m.x - t.player.x));
    if (m.state === 'gone' && goneAt === null) goneAt = i;
  });
  assert.ok(closest > 400, 'it was never closer than 400: ' + closest);
  assert.ok(goneAt !== null && goneAt < 60, 'gone after ' + goneAt + ' ticks');
});

// A wall `behind` px beyond the thief (on the side away from the courier): the courier walks up until it wakes, then throws.
function cornered(behind, weapon) {
  const s = game.create({ level: yard({ parts: [block('w', 1000 + behind, 1000 + behind + 100, 300, 435)] }) });
  s.weapon = weapon;
  Object.assign(s.player, { x: 500, y: 409, grounded: true, face: 1 });
  const m = first(s);
  let woke = false, thrown = false, turned = false;
  for (let i = 0; i < 200 && m.state !== 'dead' && m.state !== 'gone'; i++) {
    const shoot = woke && !thrown;
    if (shoot) thrown = true;
    game.step(s, { right: !woke, throw: shoot });
    if (m.state === 'run') woke = true;
    if (m.face === -1) turned = true;
  }
  return { s, m, turned };
}
test('a thief cornered by a wall close behind it turns, runs back into the throw and drops its badge', () => {
  for (const weapon of ['knife', 'spear']) {
    const { s, m, turned } = cornered(60, weapon);
    assert.ok(turned, weapon + ': it turned at the wall');
    assert.equal(m.state, 'dead', weapon);
    assert.ok(m.drop && m.drop.id === 't1-badge' && m.drop.y === 409, weapon + ': it left its badge');
    assert.ok(m.x <= 1060 - T.width / 2, 'it was hit on the way back');
    assert.ok(s.player.x > 500 && s.player.x < 700, 'the courier walked up to the wake distance');
  }
});

test('measured: a wall 150 px behind it is too far: the thief escapes before it reaches the wall', () => {
  for (const weapon of ['knife', 'spear']) {
    const { m, turned } = cornered(150, weapon);
    assert.equal(turned, false, weapon + ': it was beyond 500 px before it reached the wall');
    assert.equal(m.state, 'gone', weapon);
    assert.equal(m.drop, null);
  }
  // The limit lies between 60 and 100 px for the knife and between 100 and 120 for the spear.
  assert.equal(cornered(100, 'knife').m.state, 'gone');
  assert.equal(cornered(100, 'spear').m.state, 'dead');
  assert.equal(cornered(120, 'spear').m.state, 'gone');
});

test('it is deterministic: two runs give the same trace', () => {
  const a = game.create({ level: yard() }), b = game.create({ level: yard() });
  stand(a, 900); stand(b, 900);
  assert.deepEqual(trace(a, 80), trace(b, 80));
  assert.notEqual(first(a).state, 'perch');
});

test('a JSON round trip of the state mid-behaviour continues identically', () => {
  const level = yard({ floor: [0, 1060], parts: [ground('low', 1060, 3000, 509)] });
  for (const stop of [0, 4, 12, 40]) {
    const a = game.create({ level });
    stand(a, 900);
    run(a, stop);
    const b = JSON.parse(JSON.stringify(a));
    assert.deepEqual(trace(a, 40), trace(b, 40), 'stopped at ' + stop);
  }
  const d = game.create({ level: yard() });
  stand(d, 900);
  run(d, 2);
  card.hurt(d, first(d), { x: first(d).x, y: 380 });
  const e = JSON.parse(JSON.stringify(d));
  stand(e, first(e).drop.x);
  stand(d, first(d).drop.x);
  assert.deepEqual(trace(d, 5), trace(e, 5));
  assert.deepEqual(d.found, e.found);
});

test('an unchanged thief keeps its instance through rebuild, an edited one starts again', () => {
  const s = game.create({ level: yard() });
  stand(s, 900);
  run(s, 3);
  const before = first(s);
  game.rebuild(s);
  assert.equal(first(s), before, 'same object');
  s.level = yard({ entities: [thief({ x: 1010 })] });
  game.rebuild(s);
  assert.notEqual(first(s), before);
  assert.equal(first(s).x, 1010);
  assert.equal(first(s).state, 'perch');
});

test('the check notes the badge, warns when boxed in under 500 px, and is otherwise quiet', () => {
  const open = card.check(yard(), thief());
  assert.deepEqual(open.map(w => w.code), ['badge']);
  assert.equal(open[0].severity, 'info');
  assert.ok(open[0].message.length > 10);
  const box = (a, b) => yard({ parts: [block('l', a - 100, a, 300, 435), block('r', b, b + 100, 300, 435)] });
  const tight = card.check(box(900, 1300), thief());
  assert.deepEqual(tight.map(w => w.code), ['badge', 'boxed-in'], '400 apart');
  assert.ok(tight[1].message.length > 10 && !tight[1].severity);
  assert.deepEqual(card.check(box(900, 1400), thief()).map(w => w.code), ['badge'], 'exactly 500 apart is not boxed in');
  assert.deepEqual(card.check(box(900, 1399), thief()).map(w => w.code), ['badge', 'boxed-in'], '499 apart');
  assert.deepEqual(card.check(yard({ parts: [block('l', 800, 900, 300, 435)] }), thief()).map(w => w.code), ['badge'], 'one wall is not enough');
  const lowWall = yard({ parts: [block('l', 800, 900, 300, 345), block('r', 1100, 1200, 300, 345)] });
  assert.deepEqual(card.check(lowWall, thief()).map(w => w.code), ['badge'], 'stone that does not reach its body is no wall');
  const listed = B.checkLevel(box(900, 1300));
  assert.ok(listed.some(w => w.id === 'boxed-in:t1' && w.severity === 'warn'));
  assert.ok(listed.some(w => w.id === 'badge:t1' && w.severity === 'info'));
});

// ---- drawing ----
const demo = path.resolve(__dirname, '../../demos/vesper-lines');
function artBox() {
  const box = vm.createContext({});
  for (const file of ['scenery.js', 'cast.js', 'action.js', 'scene.js', 'level-data.js', 'monsters.js', 'play.js', 'play-art.js']) {
    vm.runInContext(fs.readFileSync(path.join(demo, file), 'utf8'), box, { filename: file });
  }
  return box;
}
function recorder() {
  const ops = [];
  const d = Object.fromEntries(['poly', 'line', 'beam', 'disc'].map(kind => [kind, (...args) => {
    const points = kind === 'disc' ? [[args[0], args[1]]] : args[0];
    for (const xy of points) assert.ok(Array.from(xy).every(Number.isFinite), 'finite ' + kind);
    ops.push({ kind, args });
  }]));
  return { d, ops };
}
test('it draws on its perch, running, as a burst and with its badge, nothing when gone or off screen', () => {
  const box = artBox();
  const c = box.VesperMonsters.thief;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const draw = (cam = 700, t = 2.1) => { const r = recorder(); c.draw(r.d, m, cam, t); return r.ops; };
  const perch = draw();
  assert.ok(perch.length >= 5);
  assert.equal(draw(3700).length, 0, 'off screen');
  m.state = 'run';
  const runs = draw();
  assert.notDeepEqual(runs, perch);
  assert.notDeepEqual(draw(700, 2.3), runs, 'the gait moves');
  m.state = 'dead'; m.hp = 0; m.deadTicks = 15;
  const burst = draw();
  assert.ok(burst.length > 0);
  m.deadTicks = 0;
  assert.equal(draw().length, 0, 'nothing but the badge is left, and there is none yet');
  m.drop = { id: 't1-badge', x: 1100, y: 409 };
  const badge = draw();
  assert.ok(badge.length >= 4, 'the badge is drawn with the shared badge drawing');
  const r = recorder();
  box.VesperPlayArt.kit.pilgrimBadge(r.d, 1100 - 700, 409 - 23 + Math.sin(2.1 * 2.7) * 1.3);
  assert.deepEqual(badge, r.ops, 'and it is the shared drawing');
  assert.equal(draw(3700).length, 0, 'the badge off screen');
  m.drop = null; m.state = 'gone';
  assert.equal(draw().length, 0, 'gone: nothing');
});
