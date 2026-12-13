// The Mimic card: a chest that sleeps (no hit box, no contact) until the courier is near, then hops after him, resting between hops;
// three hits; it never sleeps again until the courier respawns.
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
const card = globalThis.VesperMonsters.mimic;
const T = card?.tuning;
const gravity = 0.625;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const mimic = (extra = {}) => ({ id: 'mi1', type: 'mimic', x: 1000, y: 409, face: 1, ...extra });
function yard({ entities = [mimic()], parts = [], floor = [0, 2000] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', floor[0], floor[1], 409), ground('toad-span', 2100, 2500, 389), ...parts];
  level.shelves = [shelf('perch', 2168, 2232, 284)];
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
// Steps only the card, with the courier held where he is put; no contact, no play.js.
function cardRun(s, ticks, courierX, each = () => {}) {
  const m = first(s);
  for (let i = 0; i < ticks; ++i) { stand(s, courierX); s.ticks++; card.step(s, m); each(m, i); }
}
const awakeAt = (courierX = 1060) => { const s = game.create({ level: yard() }); stand(s, courierX); card.step(s, first(s)); return s; };

test('the card has an id, a ground placement, a text that says to duck, and frozen tuning', () => {
  assert.ok(card, 'VesperMonsters.mimic exists');
  assert.equal(card.id, 'mimic');
  assert.equal(card.placement, 'ground');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.match(card.explain, /duck/i);
  assert.ok(Object.isFrozen(card.tuning));
  assert.deepEqual([T.width, T.height, T.hp, T.wakeX, T.wakeY, T.hopAcross, T.hopUp, T.restTicks], [40, 30, 3, 120, 80, 4.4, 7.5, 40]);
  const keys = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
  assert.ok(keys.includes('mimic'));
  assert.equal(keys.at(-1), 'gargoyle', 'the gargoyle stays last');
});

test('asleep it has no hit box and no contact, and box gives the chest', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
  assert.deepEqual([m.card, m.hp, m.x, m.y, m.state], ['mimic', T.hp, 1000, 409, 'sleep']);
  assert.equal(card.hitBox(m), null);
  stand(s, 1000);
  assert.equal(card.contact(s, m), false, 'a courier standing on the chest is not caught');
  assert.deepEqual(card.box(mimic()), { x: 1000 - T.width / 2, y: 409 - T.height, w: T.width, h: T.height });
  const box = B.boundsOf(yard(), 'mi1');
  assert.deepEqual([box.x1, box.y1, box.x2, box.y2], [980, 379, 1020, 409], 'the builder outlines the chest');
});

test('it wakes at 120 across and 80 up or down between body centres, and not a pixel further', () => {
  const wakes = (dx, y = 409) => {
    const s = game.create({ level: yard() });
    stand(s, 1000 + dx, y);
    card.step(s, first(s));
    return first(s).state === 'awake';
  };
  assert.equal(wakes(T.wakeX), true);
  assert.equal(wakes(-T.wakeX), true);
  assert.equal(wakes(T.wakeX + 1), false);
  assert.equal(wakes(-T.wakeX - 1), false);
  // The courier's centre is his feet minus half his body height (69 standing); the mimic's is 15 above its feet.
  const centreY = 409 - T.height / 2, half = 69 / 2;
  assert.equal(wakes(0, centreY - T.wakeY + half), true, 'exactly 80 above');
  assert.equal(wakes(0, centreY - T.wakeY - 1 + half), false);
  assert.equal(wakes(0, centreY + T.wakeY + half), true, 'exactly 80 below');
  assert.equal(wakes(0, centreY + T.wakeY + 1 + half), false);
  // A crouched courier is measured by his own, lower centre (19.5 above his feet): 81 px below the mimic's centre is out of reach.
  const lowFeet = 409 - T.height / 2 + T.wakeY + 1 + 39 / 2;
  const s = game.create({ level: yard() });
  stand(s, 1000, lowFeet); s.player.bodyHeight = 39;
  card.step(s, first(s));
  assert.equal(first(s).state, 'sleep');
  const t = game.create({ level: yard() });
  stand(t, 1000, lowFeet);
  card.step(t, first(t));
  assert.equal(first(t).state, 'awake', 'the same feet, standing: centre 66 below');
});

test('the first hop starts on the wake tick, across at 4.4 and up at 7.5, its direction fixed at take-off', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  stand(s, 1060);
  s.ticks++; card.step(s, m);
  assert.equal(m.state, 'awake');
  assert.equal(m.grounded, false, 'airborne on the wake tick');
  assert.equal(m.x, 1000 + T.hopAcross);
  assert.equal(m.y, 409 - T.hopUp + gravity, 'the tick adds gravity first, then moves');
  assert.equal(m.face, 1);
  assert.ok(s.events.some(e => e.id === 'enemy-wake'));
  // The courier runs to the other side mid-air; the hop keeps its direction.
  for (let i = 0; i < 5; i++) { stand(s, 800); card.step(s, m); }
  assert.ok(m.x > 1000 + 5 * T.hopAcross - 1e-9, 'still moving right');
  assert.equal(m.vx, T.hopAcross);
  const left = game.create({ level: yard() });
  stand(left, 940);
  card.step(left, first(left));
  assert.equal(first(left).x, 1000 - T.hopAcross);
  assert.equal(first(left).face, -1);
});

test('apex and airtime follow from gravity 0.625; it lands where the arc says', () => {
  const s = awakeAt(1060);
  const m = first(s);
  let vy = -T.hopUp + gravity, y = 409 + vy, k = 1;
  const arc = [[m.x, m.y]];
  while (y < 409) { vy += gravity; y += vy; k++; arc.push([null, y]); }
  const airtime = k, expectedApex = Math.min(...arc.map(a => a[1]));
  assert.equal(airtime, 23);
  assert.equal(409 - expectedApex, 41.25);
  let apex = m.y, ticks = 1;
  const xs = [m.x];
  while (!m.grounded && ticks < 100) { stand(s, 1060); card.step(s, m); ticks++; apex = Math.min(apex, m.y); xs.push(m.x); }
  assert.equal(ticks, airtime, 'airtime');
  assert.equal(apex, expectedApex, 'apex');
  assert.equal(m.y, 409);
  assert.ok(Math.abs(m.x - (1000 + airtime * T.hopAcross)) < 1e-9, 'lands ' + airtime * T.hopAcross + ' across: ' + m.x);
  assert.ok(s.events.some(e => e.id === 'step-stone'), 'a landing cue');
});

test('it rests 40 ticks after each landing, still, then hops toward the courier as he is then', () => {
  const s = awakeAt(1060);
  const m = first(s);
  const hops = [], lands = [];
  let wasGrounded = m.grounded;
  for (let t = 1; t < 400; t++) {
    stand(s, t < 150 ? 1060 : 400); // he runs far to the left after the first hop
    const x = m.x; s.ticks++; card.step(s, m);
    if (wasGrounded && !m.grounded) hops.push(t); // the wake tick was t = 0
    if (!wasGrounded && m.grounded) lands.push(t);
    if (m.grounded && wasGrounded) assert.equal(m.x, x, 'still while it rests (tick ' + t + ')');
    wasGrounded = m.grounded;
  }
  assert.equal(lands[0], 22, 'first landing 23 ticks after the wake tick');
  assert.equal(hops[0] - lands[0], T.restTicks, 'hops again 40 ticks after landing');
  for (let i = 0; i < 3; i++) assert.equal(hops[i] - lands[i], T.restTicks);
  assert.ok(hops.length >= 4 && m.state === 'awake');
  // After he left to the far side, a later hop goes left.
  const turned = game.create({ level: yard() });
  stand(turned, 1060);
  const tm = first(turned);
  card.step(turned, tm);
  let sawLeft = false;
  for (let t = 1; t < 300; t++) { stand(turned, 100); card.step(turned, tm); if (tm.vx < 0) sawLeft = true; }
  assert.ok(sawLeft, 'a hop after he moved to the left goes left');
});

test('it lands on a shelf and on a block, and stops at a wall', () => {
  const onShelf = game.create({ level: yard({ parts: [shelf('s', 1050, 1300, 379)] }) });
  stand(onShelf, 1060); card.step(onShelf, first(onShelf));
  for (let i = 0; i < 24; i++) { stand(onShelf, 1060); card.step(onShelf, first(onShelf)); if (first(onShelf).grounded) break; }
  assert.equal(first(onShelf).y, 379, 'on the shelf board');
  const onBlock = game.create({ level: yard({ parts: [block('b', 1050, 1300, 380, 435)] }) });
  stand(onBlock, 1060); card.step(onBlock, first(onBlock));
  for (let i = 0; i < 24; i++) { stand(onBlock, 1060); card.step(onBlock, first(onBlock)); if (first(onBlock).grounded) break; }
  assert.equal(first(onBlock).y, 380, 'on the block top');
  const wall = game.create({ level: yard({ parts: [block('w', 1040, 1200, 200, 435)] }) });
  stand(wall, 1060); card.step(wall, first(wall));
  for (let i = 0; i < 80; i++) { stand(wall, 1060); card.step(wall, first(wall)); }
  assert.ok(first(wall).x <= 1040 - T.width / 2 + 1e-9, 'never inside the wall: ' + first(wall).x);
});

test('three hits put it out; each shows, it never sleeps again, and it can be hit while airborne', () => {
  const s = awakeAt();
  const m = first(s);
  assert.ok(card.hitBox(m), 'awake: a hit box of its size');
  const b = card.hitBox(m);
  assert.ok(Math.abs(b.x2 - b.x1 - T.width) < 1e-9 && b.y2 - b.y1 === T.height && Math.abs((b.x1 + b.x2) / 2 - m.x) < 1e-9 && b.y2 === m.y);
  card.hurt(s, m, { x: m.x, y: m.y - 10 });
  assert.equal(m.hp, T.hp - 1); assert.ok(m.hurtTicks > 0); assert.ok(s.events.some(e => e.id === 'hit-censer'));
  card.hurt(s, m, { x: m.x, y: m.y - 10 });
  assert.equal(m.hp, 1); assert.ok(card.hitBox(m));
  card.hurt(s, m, { x: m.x, y: m.y - 10 });
  assert.equal(m.hp, 0);
  assert.equal(m.deadTicks, T.deathTicks);
  assert.equal(card.hitBox(m), null);
  assert.ok(s.events.some(e => e.id === 'break-scarab'));
  assert.equal(card.contact(s, m), false, 'a defeated one does not catch');
  const at = [m.x, m.y];
  for (let i = 0; i < T.deathTicks + 70; i++) { stand(s, 1060); card.step(s, m); }
  assert.deepEqual([m.x, m.y], at, 'a defeated mimic stays put');
  assert.equal(m.deadTicks, 0);
});

test('it never sleeps again, however far the courier goes, until the courier respawns', () => {
  const s = awakeAt();
  const m = first(s);
  cardRun(s, 600, 1900);
  assert.equal(m.state, 'awake');
  assert.ok(card.hitBox(m), 'still hittable');
  const x = m.x;
  cardRun(s, 200, 1900);
  assert.notEqual(m.x, x, 'and still hopping');
});

test('touch hurts only while it is awake', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  stand(s, m.x + 20);
  assert.equal(card.contact(s, m), false, 'asleep');
  card.step(s, m);
  m.vy = 0; m.y = 409; m.grounded = true; m.x = 1000; m.vx = 0; m.timer = 30;
  stand(s, 1000 + 20);
  assert.equal(card.contact(s, m), true, 'awake and touching');
  stand(s, 1000 + T.width / 2 + s.level.bodyHalfWidth);
  assert.equal(card.contact(s, m), false, 'just clear beside it');
  stand(s, 1000, 409 - T.height - 1);
  assert.equal(card.contact(s, m), false, 'over its head');
  const t = game.create({ level: yard() });
  stand(t, 1001); t.player.y = 409;
  game.step(t, idle);
  assert.ok(t.events.some(e => e.id === 'hit-censer'), 'the touch of an awake mimic caught the courier');
  assert.equal(first(t).state, 'sleep', 'and the respawn put the chest back to sleep');
});

// A mimic at rest on the ground, awake, so that a thrown knife has something to meet.
function restingMimic() {
  const s = game.create({ level: yard() });
  Object.assign(first(s), { state: 'awake', timer: 100000, grounded: true });
  stand(s, 800); s.player.face = 1;
  return s;
}
test('a standing level throw passes over it; a crouched throw hits it', () => {
  const standing = restingMimic();
  standing.god = true;
  run(standing, 40, i => ({ throw: i === 1 }));
  assert.equal(first(standing).hp, T.hp, 'the knife flew over a 30 px chest');
  const crouched = restingMimic();
  crouched.god = true;
  run(crouched, 40, i => ({ down: true, throw: i === 2 }));
  assert.equal(first(crouched).hp, T.hp - 1, 'the knife hit');
});

test('a sleeping mimic cannot be hit: a crouched throw flies on through it', () => {
  const s = game.create({ level: yard() });
  stand(s, 800); s.player.face = 1;
  run(s, 40, i => ({ down: true, throw: i === 2 }));
  assert.equal(first(s).hp, T.hp);
  assert.equal(first(s).state, 'sleep');
});

test('it is deterministic: two runs give the same trace', () => {
  const a = game.create({ level: yard() }), b = game.create({ level: yard() });
  a.god = b.god = true;
  stand(a, 1100); stand(b, 1100);
  assert.deepEqual(trace(a, 400), trace(b, 400));
  assert.ok(first(a).state === 'awake');
});

test('a JSON round trip of the state mid-hop continues identically', () => {
  const a = game.create({ level: yard() });
  a.god = true;
  stand(a, 1080);
  run(a, 9);
  assert.equal(first(a).grounded, false, 'mid-air');
  const b = JSON.parse(JSON.stringify(a));
  assert.deepEqual(trace(a, 300), trace(b, 300));
});

test('it is back asleep as a chest after the courier respawns', () => {
  const s = game.create({ level: yard() });
  stand(s, 1100); s.god = true;
  run(s, 100);
  assert.equal(first(s).state, 'awake');
  first(s).hp = 1;
  s.god = false;
  stand(s, 400); s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  const m = first(s);
  assert.deepEqual([m.x, m.y, m.hp, m.state, m.grounded, m.vx, m.vy, m.hurtTicks], [1000, 409, T.hp, 'sleep', true, 0, 0, 0]);
  assert.equal(card.hitBox(m), null);
});

test('an unchanged mimic keeps its instance through rebuild, an edited one starts again', () => {
  const s = game.create({ level: yard() });
  stand(s, 1100); s.god = true;
  run(s, 30);
  const before = first(s);
  game.rebuild(s);
  assert.equal(first(s), before, 'same object');
  s.level = yard({ entities: [mimic({ x: 1010 })] });
  game.rebuild(s);
  assert.notEqual(first(s), before);
  assert.equal(first(s).x, 1010);
  assert.equal(first(s).state, 'sleep');
});

test('a mimic that falls out of the level is gone for good until respawn', () => {
  const s = game.create({ level: yard({ floor: [0, 1005] }) });
  const m = first(s);
  stand(s, 1060);
  card.step(s, m);
  for (let i = 0; i < 400 && m.hp > 0; i++) { stand(s, 1060); card.step(s, m); }
  assert.equal(m.hp, 0);
  assert.equal(card.hitBox(m), null);
  assert.equal(card.contact(s, m), false);
});

test('the check warns when no ground lies in its waking box, and is quiet otherwise', () => {
  assert.deepEqual(card.check(yard(), mimic()), []);
  // Ground that reaches only the edge of the box still counts.
  assert.deepEqual(card.check(yard({ floor: [1120, 1500] }), mimic({ y: 409 })), [], 'ground starting 120 px away is in the box');
  const far = yard({ floor: [1121, 1500] });
  const warned = card.check(far, mimic());
  assert.equal(warned.length, 1);
  assert.equal(warned[0].entity, 'mi1');
  assert.ok(warned[0].message.length > 10);
  const high = yard({ entities: [mimic({ y: 60 })] });
  assert.equal(card.check(high, mimic({ y: 60 })).length, 1, 'the only ground is more than 80 px below the courier-centre reach');
  const nearGround = yard({ parts: [shelf('s', 900, 1100, 300)], entities: [mimic({ y: 280 })] });
  assert.deepEqual(card.check(nearGround, mimic({ y: 280 })), [], 'a shelf within the box counts');
  const level = yard({ floor: [1121, 1500], entities: [mimic()] });
  const found = B.checkLevel(level).filter(w => w.id === 'out-of-reach:mi1');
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

test('it draws a chest asleep, something else awake and in the air, a burst when down, nothing off screen', () => {
  const box = artBox();
  const c = box.VesperMonsters.mimic;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const asleep = recorder();
  c.draw(asleep.d, m, 700, 2.1);
  assert.ok(asleep.ops.length >= 6 && asleep.ops.some(o => o.kind === 'poly'));
  const off = recorder();
  c.draw(off.d, m, 700 + 3000, 2.1);
  assert.equal(off.ops.length, 0);
  m.state = 'awake';
  const awake = recorder();
  c.draw(awake.d, m, 700, 2.1);
  assert.notDeepEqual(awake.ops, asleep.ops, 'an awake mimic looks different from the chest');
  m.grounded = false; m.vy = -3;
  const air = recorder();
  c.draw(air.d, m, 700, 2.1);
  assert.notDeepEqual(air.ops, awake.ops, 'a hopping mimic looks different from a resting one');
  m.hurtTicks = 9;
  const hurt = recorder();
  c.draw(hurt.d, m, 700, 2.1);
  assert.notDeepEqual(hurt.ops, air.ops);
  m.hp = 0; m.deadTicks = 20;
  const burst = recorder();
  c.draw(burst.d, m, 700, 2.1);
  assert.ok(burst.ops.length > 0);
  m.deadTicks = 0;
  const gone = recorder();
  c.draw(gone.d, m, 700, 2.1);
  assert.equal(gone.ops.length, 0);
});
