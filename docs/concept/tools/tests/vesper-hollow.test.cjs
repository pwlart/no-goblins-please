// The Hollow card: a grave that, while the courier is near, lets a hollow rise, walk the way he was and fall off ledges;
// it can be removed (fall, distance, defeat) and the grave then rises again after a cooldown.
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
const kit = globalThis.VesperMonsters.kit;
const card = globalThis.VesperMonsters.hollow;
const T = card?.tuning;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const grave = (extra = {}) => ({ id: 'h1', type: 'hollow', x: 1000, y: 409, face: 1, ...extra });
function yard({ entities = [grave()], parts = [], floor = [0, 3000] } = {}) {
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
const delay = id => T.firstDelay + kit.hash(id, 'rise') % T.firstSpread;
// A state whose hollow has just begun to rise (the courier stands 60 px right of the grave unless said otherwise).
function rising(courierX = 1060, level = yard()) {
  const s = game.create({ level });
  const m = first(s);
  m.timer = 1;
  cardRun(s, 1, courierX);
  assert.equal(m.state, 'rise');
  return s;
}
// A hollow already walking.
function walking(courierX = 1060, level = yard()) {
  const s = rising(courierX, level);
  cardRun(s, T.riseTicks, courierX);
  assert.equal(first(s).state, 'walk');
  return s;
}

test('the card has an id, a ground placement, a text and frozen tuning', () => {
  assert.ok(card, 'VesperMonsters.hollow exists');
  assert.equal(card.id, 'hollow');
  assert.equal(card.placement, 'ground');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.ok(Object.isFrozen(card.tuning));
  assert.deepEqual([T.width, T.height, T.hp, T.range, T.firstDelay, T.firstSpread, T.riseTicks, T.hiddenTicks, T.speed, T.despawn, T.cooldown],
    [30, 70, 1, 400, 30, 60, 40, 20, 1.25, 600, 120]);
  const keys = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
  assert.ok(keys.includes('hollow'));
  assert.equal(keys.at(-1), 'gargoyle', 'the gargoyle stays last');
});

test('the grave has no hit box and no contact, box gives the grave, and the builder outlines it', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
  assert.deepEqual([m.card, m.hp, m.x, m.y, m.state, m.timer], ['hollow', T.hp, 1000, 409, 'grave', delay('h1')]);
  assert.ok(m.timer >= 30 && m.timer < 90);
  assert.equal(card.hitBox(m), null);
  stand(s, 1000);
  assert.equal(card.contact(s, m), false);
  assert.deepEqual(card.box(grave()), { x: 985, y: 339, w: 30, h: 70 });
  const box = B.boundsOf(yard(), 'h1');
  assert.deepEqual([box.x1, box.y1, box.x2, box.y2], [985, 339, 1015, 409]);
});

test('the id decides the first delay: 30 plus the id hash modulo 60, and ids differ', () => {
  const delays = new Set();
  for (const id of ['a', 'b', 'c', 'h1', 'h2', 'h3', 'grave-7', 'x']) {
    const s = game.create({ level: yard({ entities: [grave({ id })] }) });
    assert.equal(first(s).timer, 30 + kit.hash(id, 'rise') % 60);
    delays.add(first(s).timer);
  }
  assert.ok(delays.size >= 4, 'different ids give different delays');
});

test('nothing rises beyond 400 px across, however long the courier waits, and 400 exactly counts', () => {
  const far = game.create({ level: yard() });
  cardRun(far, 600, 1000 + T.range + 1);
  assert.equal(first(far).state, 'grave');
  assert.equal(first(far).timer, delay('h1'), 'the countdown has not moved');
  const farLeft = game.create({ level: yard() });
  cardRun(farLeft, 600, 1000 - T.range - 1);
  assert.equal(first(farLeft).state, 'grave');
  const edge = game.create({ level: yard() });
  cardRun(edge, 1, 1000 + T.range);
  assert.equal(first(edge).timer, delay('h1') - 1, 'exactly 400 across counts');
});

test('the first rise starts on the in-range tick that completes the delay, counting only in-range ticks', () => {
  const D = delay('h1');
  const s = game.create({ level: yard() });
  const m = first(s);
  cardRun(s, D - 1, 1100);
  assert.equal(m.state, 'grave');
  assert.equal(m.timer, 1);
  cardRun(s, 50, 2000); // out of range: no progress
  assert.equal(m.state, 'grave');
  assert.equal(m.timer, 1);
  cardRun(s, 1, 900);
  assert.equal(m.state, 'rise', 'the D-th in-range tick');
  assert.equal(m.timer, T.riseTicks);
  assert.ok(s.events.some(e => e.id === 'enemy-wake'), 'a wake cue');
  // The same count when the ticks come in several runs of range.
  const t = game.create({ level: yard() });
  const k = first(t);
  for (let i = 0; i < D - 1; i++) cardRun(t, 1, i % 2 ? 1100 : 900);
  cardRun(t, 7, 3000);
  assert.equal(k.state, 'grave');
  cardRun(t, 1, 1100);
  assert.equal(k.state, 'rise');
});

test('it rises 40 ticks standing still, without a hit box or contact for the first 20', () => {
  const s = rising(1060);
  const m = first(s);
  assert.deepEqual([m.x, m.y, m.timer], [1000, 409, T.riseTicks]);
  const seen = [];
  for (let i = 1; i <= T.riseTicks; i++) {
    seen.push([m.state, !!card.hitBox(m), (stand(s, 1000), card.contact(s, m))]);
    stand(s, 1060); s.ticks++; card.step(s, m);
    if (m.state === 'rise') assert.deepEqual([m.x, m.y, m.vx, m.vy], [1000, 409, 0, 0], 'still at rising tick ' + i);
  }
  // Observed at rising ticks 1..40 (the start tick is tick 1): hidden for 1..20, then hit box and contact.
  for (let i = 0; i < T.riseTicks; i++) {
    assert.equal(seen[i][0], 'rise', 'rising at observation ' + (i + 1));
    assert.equal(seen[i][1], i >= T.hiddenTicks, 'hit box at rising tick ' + (i + 1));
    assert.equal(seen[i][2], i >= T.hiddenTicks, 'contact at rising tick ' + (i + 1));
  }
  assert.equal(m.state, 'walk', 'walking after the 40th tick');
  assert.deepEqual([m.x, m.y], [1000, 409], 'it has not moved yet');
});

test('it walks 1.25 toward where the courier was at the rise tick, not where he goes later', () => {
  const right = rising(1060);
  cardRun(right, T.riseTicks, 500); // he runs away left during the rise
  const m = first(right);
  assert.equal(m.face, 1);
  cardRun(right, 20, 500);
  assert.equal(m.x, 1000 + 20 * T.speed);
  assert.equal(m.y, 409);
  const left = rising(940);
  cardRun(left, T.riseTicks + 10, 1500);
  assert.equal(first(left).face, -1);
  assert.equal(first(left).x, 1000 - 10 * T.speed);
  const level = game.create({ level: yard() });
  first(level).timer = 1;
  cardRun(level, 1, 1000);
  assert.equal(first(level).face, 1, 'standing exactly on the grave: right');
});

test('touch hurts when it is up, and not beside it, over it or for a defeated one', () => {
  const s = walking();
  const m = first(s);
  stand(s, m.x + 10);
  assert.equal(card.contact(s, m), true);
  assert.ok(s.events.some(e => e.id === 'hit-censer'));
  stand(s, m.x + T.width / 2 + s.level.bodyHalfWidth);
  assert.equal(card.contact(s, m), false, 'just clear beside it');
  stand(s, m.x, 409 - T.height - 1);
  assert.equal(card.contact(s, m), false, 'over its head');
  const t = game.create({ level: yard() });
  stand(t, 1001);
  game.step(t, idle);
  assert.ok(!t.events.some(e => e.id === 'hit-censer'), 'a grave catches nobody');
});

test('one hit puts it out: the grave comes back and waits 120 in-range ticks, not the first delay', () => {
  const s = walking(1060);
  const m = first(s);
  assert.ok(card.hitBox(m));
  const b = card.hitBox(m);
  assert.ok(Math.abs(b.x2 - b.x1 - T.width) < 1e-9 && b.y2 - b.y1 === T.height && b.y2 === m.y);
  card.hurt(s, m, { x: m.x, y: m.y - 30 });
  assert.ok(s.events.some(e => e.id === 'break-scarab'));
  assert.deepEqual([m.state, m.x, m.y, m.timer, m.hp], ['grave', 1000, 409, T.cooldown, T.hp]);
  assert.equal(m.deadTicks, T.deathTicks, 'a burst is shown');
  assert.equal(card.hitBox(m), null);
  assert.equal(card.contact(s, m), false);
  cardRun(s, T.cooldown - 1, 1060);
  assert.equal(m.state, 'grave');
  cardRun(s, 3, 3000);
  assert.equal(m.state, 'grave', 'out of range does not count');
  cardRun(s, 1, 1060);
  assert.equal(m.state, 'rise', 'the 120th in-range tick');
  assert.equal(m.deadTicks, 0, 'the burst is over by then');
});

test('it is removed below the level, and the next rise waits only the cooldown', () => {
  const s = walking(1060, yard({ floor: [0, 1010] }));
  const m = first(s);
  let n = 0;
  while (m.state === 'walk' && n++ < 400) cardRun(s, 1, 1060);
  assert.equal(m.state, 'grave');
  assert.ok(n > 5 && n < 400);
  assert.deepEqual([m.x, m.y, m.timer, m.deadTicks], [1000, 409, T.cooldown, 0], 'no burst for a fall');
  cardRun(s, T.cooldown - 1, 1060);
  assert.equal(m.state, 'grave');
  cardRun(s, 1, 1060);
  assert.equal(m.state, 'rise');
});

test('it is removed beyond 600 px from the courier, walking or rising, at that tick', () => {
  const s = walking(1060);
  const m = first(s);
  // Body centre against courier: exactly 600 stays, one pixel more goes.
  stand(s, m.x + T.despawn); s.ticks++; const x0 = m.x; card.step(s, m);
  assert.equal(m.state, 'walk', 'exactly 600 away (after its step): ' + (m.x - x0));
  const t = walking(1060);
  const k = first(t);
  stand(t, k.x - T.despawn - T.speed - 0.5 + 0); // after its 1.25 step it is just over 600 away
  t.ticks++; card.step(t, k);
  assert.equal(k.state, 'grave');
  assert.equal(k.timer, T.cooldown);
  // While rising the same rule holds.
  const r = rising(1060);
  const h = first(r);
  stand(r, 1000 - T.despawn - 1); r.ticks++; card.step(r, h);
  assert.equal(h.state, 'grave', 'removed while rising');
  assert.equal(h.timer, T.cooldown);
  const q = rising(1060);
  stand(q, 1000 + T.despawn); q.ticks++; card.step(q, first(q));
  assert.equal(first(q).state, 'rise', 'exactly 600 while rising is still fine');
});

test('it turns at a wall without jitter and walks back', () => {
  const s = walking(1060, yard({ parts: [block('w', 1100, 1300, 300, 435)] }));
  const m = first(s);
  const faces = [], xs = [];
  cardRun(s, 150, 1060, mm => { faces.push(mm.face); xs.push(mm.x); });
  const turn = faces.findIndex(f => f === -1);
  assert.ok(turn > 0, 'it turned');
  assert.ok(faces.slice(turn).every(f => f === -1), 'one turn, no flip back');
  assert.ok(xs.slice(0, turn).every((x, i) => i === 0 || x >= xs[i - 1]), 'walked right up to the wall');
  assert.ok(Math.max(...xs) <= 1100 - T.width / 2 + 1e-9, 'never inside the wall');
  for (let i = turn + 1; i < xs.length; i++) assert.equal(+(xs[i - 1] - xs[i]).toFixed(9), T.speed, 'steady 1.25 away at ' + i);
  assert.equal(m.state, 'walk');
});

test('pressed at a wall from the first step it does not shake or sink into it', () => {
  // The grave is 1 px from a wall on the right: it rises facing right and meets the wall at once.
  const level = yard({ entities: [grave({ x: 1084 })], parts: [block('w', 1100, 1300, 300, 435)] });
  const s = game.create({ level });
  first(s).timer = 1;
  cardRun(s, 1, 1150);
  assert.equal(first(s).face, 1);
  const m = first(s);
  const faces = [], xs = [];
  cardRun(s, T.riseTicks + 60, 1150, mm => { faces.push(mm.face); xs.push(mm.x); });
  const turn = faces.findIndex(f => f === -1);
  assert.ok(turn >= T.riseTicks - 1, 'not before it walks');
  assert.ok(faces.slice(turn).every(f => f === -1), 'turns once');
  assert.ok(xs.every(x => x <= 1100 - T.width / 2 + 1e-9), 'never inside the wall');
  assert.ok(m.x < xs[turn - 1] || xs[turn] <= xs[turn - 1], 'and then away from it');
});

test('it walks off a ledge, falls with gravity, lands lower and keeps walking', () => {
  const level = yard({ floor: [0, 1060], parts: [ground('low', 1060, 3000, 509)] });
  const s = walking(1100, level);
  const m = first(s);
  const ys = [], xs = [];
  cardRun(s, 140, 1100, mm => { ys.push(mm.y); xs.push(mm.x); });
  assert.equal(m.state, 'walk');
  assert.equal(m.y, 509, 'landed on the lower ground');
  assert.equal(m.grounded, true);
  assert.equal(m.face, 1);
  assert.ok(ys.some(y => y > 409 && y < 509), 'it was in the air for a while');
  assert.ok(ys.every((y, i) => i === 0 || y >= ys[i - 1]), 'only ever downward');
  assert.ok(xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1] - T.speed) < 1e-9), 'the walk never slowed or stopped');
  const before = m.x;
  cardRun(s, 40, 1100);
  assert.equal(+(m.x - before).toFixed(9), 40 * T.speed, 'it keeps walking at 1.25');
});

test('it walks off a ledge to the left too, and onto a shelf below', () => {
  const level = yard({ floor: [940, 3000], parts: [shelf('s', 700, 960, 480)], entities: [grave({ x: 1000 })] });
  const s = walking(940, level);
  assert.equal(first(s).face, -1);
  cardRun(s, 120, 940);
  assert.equal(first(s).y, 480, 'landed on the shelf below');
  assert.equal(first(s).state, 'walk');
});

test('a defeated or removed hollow leaves no stray state when the grave rises again', () => {
  const s = walking(1060);
  const m = first(s);
  cardRun(s, 30, 1060);
  card.hurt(s, m, { x: m.x, y: m.y - 20 });
  cardRun(s, T.cooldown + 1, 1000);
  assert.equal(m.state, 'rise');
  assert.deepEqual([m.x, m.y, m.vx, m.vy, m.grounded], [1000, 409, 0, 0, true], 'risen at the grave, not where it died');
  assert.equal(m.face, 1);
});

test('a knife through the hidden part of the rise flies on; a later one defeats it and the cooldown starts', () => {
  const thrown = at => {
    const s = game.create({ level: yard() });
    s.god = true;
    first(s).timer = 1;
    stand(s, 800); s.player.face = 1;
    run(s, 1);
    assert.equal(first(s).state, 'rise');
    let hit = null;
    run(s, 80, i => ({ throw: i === at }), t => { if (hit === null && first(t).state === 'grave') hit = t.ticks; });
    return { s, hit };
  };
  const early = thrown(0);
  assert.equal(early.hit, null, 'the knife met the hidden part and flew on');
  assert.equal(first(early.s).state, 'walk');
  const late = thrown(8);
  assert.ok(late.hit !== null, 'the later knife defeated it');
  assert.equal(first(late.s).state, 'grave');
  assert.equal(first(late.s).timer, T.cooldown - (late.s.ticks - late.hit), 'and the cooldown has been counting since (in range)');
});

test('it is deterministic: two runs give the same trace', () => {
  const a = game.create({ level: yard() }), b = game.create({ level: yard() });
  a.god = b.god = true;
  stand(a, 1100); stand(b, 1100);
  assert.deepEqual(trace(a, 400), trace(b, 400));
  assert.notEqual(first(a).state, 'grave');
});

test('a JSON round trip of the state mid-behaviour continues identically', () => {
  for (const stop of [20, delay('h1') + 25, delay('h1') + 80]) {
    const a = game.create({ level: yard() });
    a.god = true;
    stand(a, 1100);
    run(a, stop);
    const b = JSON.parse(JSON.stringify(a));
    assert.deepEqual(trace(a, 300), trace(b, 300), 'stopped at ' + stop);
  }
});

test('it is back as a grave with the first delay after the courier respawns', () => {
  const s = game.create({ level: yard() });
  stand(s, 1100); s.god = true;
  run(s, delay('h1') + 60);
  assert.equal(first(s).state, 'walk');
  s.god = false;
  stand(s, 400); s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  const m = first(s);
  assert.deepEqual([m.x, m.y, m.hp, m.state, m.timer, m.vx, m.vy, m.deadTicks], [1000, 409, T.hp, 'grave', delay('h1'), 0, 0, 0]);
  assert.equal(card.hitBox(m), null);
});

test('an unchanged grave keeps its instance through rebuild, an edited one starts again', () => {
  const s = game.create({ level: yard() });
  stand(s, 1100); s.god = true;
  run(s, 30);
  const before = first(s);
  game.rebuild(s);
  assert.equal(first(s), before, 'same object');
  s.level = yard({ entities: [grave({ x: 1010 })] });
  game.rebuild(s);
  assert.notEqual(first(s), before);
  assert.equal(first(s).x, 1010);
  assert.equal(first(s).state, 'grave');
});

test('the check warns when there is no ground under the grave, and is quiet otherwise', () => {
  assert.deepEqual(card.check(yard(), grave()), []);
  assert.deepEqual(card.check(yard({ floor: [1000, 1500] }), grave()), [], 'ground that starts at the grave counts');
  const warned = card.check(yard({ floor: [1001, 1500] }), grave());
  assert.equal(warned.length, 1);
  assert.equal(warned[0].entity, 'h1');
  assert.ok(warned[0].message.length > 10);
  assert.equal(card.check(yard(), grave({ y: 300 })).length, 1, 'floating above the ground');
  assert.deepEqual(card.check(yard({ parts: [shelf('s', 900, 1100, 300)], entities: [grave({ y: 300 })] }), grave({ y: 300 })), [], 'on a shelf');
  const found = B.checkLevel(yard({ floor: [1001, 1500] })).filter(w => w.id === 'no-ground:h1');
  assert.ok(found.length >= 1, 'the level check lists it');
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
test('it draws a grave, a rising and a walking hollow, a burst, nothing off screen', () => {
  const box = artBox();
  const c = box.VesperMonsters.hollow;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const draw = (cam = 700, t = 2.1) => { const r = recorder(); c.draw(r.d, m, cam, t); return r.ops; };
  const asleep = draw();
  assert.ok(asleep.length >= 4);
  assert.equal(draw(3700).length, 0, 'off screen');
  m.state = 'rise'; m.timer = 40;
  const low = draw();
  m.timer = 10;
  const high = draw();
  assert.notDeepEqual(low, asleep);
  assert.notDeepEqual(high, low, 'it climbs out');
  m.state = 'walk'; m.timer = 0;
  const walk = draw();
  assert.notDeepEqual(walk, high);
  assert.notDeepEqual(draw(700, 2.4), walk, 'the gait moves');
  m.state = 'grave'; m.deadTicks = 20; m.deadX = 1100; m.deadY = 409; m.deadFace = 1;
  const burst = draw();
  assert.ok(burst.length > asleep.length, 'grave and a burst');
  m.deadTicks = 0;
  assert.deepEqual(draw(), asleep);
});
