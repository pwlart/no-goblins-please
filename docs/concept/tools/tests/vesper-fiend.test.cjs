// The Spire Fiend card: a flier that ignores stone, sits on its perch until the courier is within 400 px across, hovers 140 px above
// his head and 160 px to one side at 8.8 px/tick per axis, winds up for 36 ticks, dives at his marked centre at 12.5 px/tick, hangs
// dazed for 60 ticks and dodges knives and spears that come at it from the side.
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
const card = globalThis.VesperMonsters.fiend;
const kit = globalThis.VesperMonsters.kit;
const T = card?.tuning;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
// The courier stands on the floor at y 409 and is 69 px tall: his top is 340 and his centre 374.5.
const fiend = (extra = {}) => ({ id: 'f1', type: 'fiend', x: 1000, y: 200, ...extra });
function yard({ entities = [fiend()], parts = [] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', 0, 3000, 409), ground('toad-span', 3100, 3500, 389), ...parts];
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
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, (msg ?? '') + ' ' + a + ' vs ' + b);
// Steps only the card, the courier held at `courierX` (on the floor unless `courierY` says otherwise).
function cardRun(s, ticks, courierX, each = () => {}, courierY = 409) {
  const m = first(s);
  for (let i = 0; i < ticks; ++i) { stand(s, typeof courierX === 'function' ? courierX(i) : courierX, courierY); s.ticks++; card.step(s, m); each(m, i); }
}
// The dive countdown the card draws: 100 plus the id hash and the dive counter modulo 60.
const draw = (id, n) => T.diveMin + kit.hash(id + 'dive', n) % T.diveSpread;
// A fiend that is already hovering exactly on its hover spot for a courier at x 1160 on the floor, with a countdown that never ends.
function hovering(level = yard()) {
  const s = game.create({ level });
  cardRun(s, 1, 1160);
  const m = first(s);
  assert.equal(m.state, 'hover');
  m.countdown = 100000;
  return s;
}
const shot = (extra = {}) => ({ kind: 'knife', x: 1100, y: 200, face: -1, up: false, age: 3, ...extra });

test('the card has an id, an air placement, a text and frozen tuning', () => {
  assert.ok(card, 'VesperMonsters.fiend exists');
  assert.equal(card.id, 'fiend');
  assert.equal(card.placement, 'air');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.ok(Object.isFrozen(card.tuning));
  assert.deepEqual([T.width, T.height, T.hp, T.wake], [40, 45, 5, 400]);
  assert.deepEqual([T.hoverAbove, T.hoverBeside, T.hoverSpeed], [140, 160, 8.8]);
  assert.deepEqual([T.diveMin, T.diveSpread, T.windup, T.diveSpeed, T.diveTicks, T.dazed], [100, 60, 36, 12.5, 40, 60]);
  assert.deepEqual([T.dodgeRange, T.dodgeSpeed, T.dodgeTicks, T.dodgeCooldown], [140, 10, 12, 40]);
  const keys = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
  assert.ok(keys.includes('fiend'));
  assert.equal(keys.at(-1), 'gargoyle', 'the gargoyle stays last');
  assert.ok(!card.explain.includes('\\'), 'plain text');
});

test('the instance is plain data and starts on its perch, hittable, and touching it hurts', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
  assert.deepEqual([m.card, m.hp, m.x, m.y, m.state], ['fiend', T.hp, 1000, 200, 'perch']);
  assert.deepEqual(card.hitBox(m), { x1: 980, y1: 177.5, x2: 1020, y2: 222.5 });
  const box = B.boundsOf(yard(), 'f1');
  assert.deepEqual([box.x1, box.y1, box.x2, box.y2], [980, 177.5, 1020, 222.5]);
  // The courier's box reaches from y-69 to y and 10 to each side.
  stand(s, 1000, 260);
  assert.equal(card.contact(s, m), true, 'touch hurts, even on the perch');
  stand(s, 1030 + 0.01 - 1, 260);
  assert.equal(card.contact(s, m), true);
  stand(s, 1030, 260);
  assert.equal(card.contact(s, m), false, 'edge to edge is not touching');
  stand(s, 1000, 222.5 + 69);
  assert.equal(card.contact(s, m), false, 'his head just under its feet');
  stand(s, 1000, 222.5 + 69 - 0.5);
  assert.equal(card.contact(s, m), true);
  stand(s, 1000, 177.5);
  assert.equal(card.contact(s, m), false, 'his feet just on its top');
});

test('it wakes on horizontal distance only: 400 counts, 401 does not, height does not matter', () => {
  const edge = game.create({ level: yard() });
  cardRun(edge, 1, 1000 - T.wake);
  assert.equal(first(edge).state, 'hover', 'exactly 400 across wakes it');
  assert.ok(edge.events.some(e => e.id === 'enemy-wake'), 'the wake cue');
  const out = game.create({ level: yard() });
  cardRun(out, 100, 1000 - T.wake - 1);
  assert.equal(first(out).state, 'perch');
  assert.deepEqual([first(out).x, first(out).y], [1000, 200], 'a perched fiend does not move');
  const outRight = game.create({ level: yard() });
  cardRun(outRight, 100, 1000 + T.wake + 1);
  assert.equal(first(outRight).state, 'perch');
  const high = game.create({ level: yard() });
  cardRun(high, 1, 1100, undefined, 20);
  assert.equal(first(high).state, 'hover', 'a courier far above it still wakes it');
});

test('hover: it flies to 160 px beside the courier and 140 px above his head at 8.8 px/tick on each axis', () => {
  // Courier on the floor at x 1160: the spot is (1000, 340 - 140 = 200) for a fiend on his left.
  const s = game.create({ level: yard({ entities: [fiend({ x: 800, y: 20 })] }) });
  const m = first(s);
  const xs = [], ys = [];
  cardRun(s, 40, 1160, mm => { xs.push(mm.x); ys.push(mm.y); });
  assert.equal(m.state, 'hover');
  near(xs[0], 800 + T.hoverSpeed, 'the first step is on the wake tick');
  near(ys[0], 20 + T.hoverSpeed);
  near(xs[1] - xs[0], T.hoverSpeed, 'steady 8.8 across');
  near(ys[1] - ys[0], T.hoverSpeed, 'and 8.8 down at the same time');
  assert.deepEqual([m.x, m.y], [1000, 200], 'it settles exactly on the spot');
  // A fiend already on the spot stays on it.
  const t = hovering();
  cardRun(t, 10, 1160);
  assert.deepEqual([first(t).x, first(t).y], [1000, 200]);
});

test('hover: the spot uses his top (crouched is lower) and the side flips when it crosses him', () => {
  const s = hovering();
  const m = first(s);
  // Crouched, his top is at 370: the spot is 230. It moves 8.8 a tick towards it and settles.
  s.player.crouched = true; s.player.bodyHeight = 39;
  s.ticks++; card.step(s, m);
  near(m.y, 200 + T.hoverSpeed);
  for (let i = 0; i < 10; i++) { s.ticks++; card.step(s, m); }
  assert.deepEqual([m.x, m.y], [1000, 230]);
  // He moves to its left: the fiend ends up on his right, looking left at him.
  const t = hovering();
  const n = first(t);
  cardRun(t, 80, 700);
  assert.deepEqual([n.x, n.y], [700 + 160, 200], 'on his right now');
  assert.equal(n.face, -1, 'looking left at him');
  // Standing exactly under it keeps the side it had.
  const u = hovering();
  const o = first(u);
  const faceBefore = o.face;
  o.x = 1160;
  cardRun(u, 1, 1160);
  assert.equal(o.face, faceBefore);
  near(o.x, 1160 - faceBefore * T.hoverSpeed, 'it moves towards its spot 160 away, 8.8 at a time');
});

test('the dive countdown is 100 plus the id hash modulo 60 hover ticks, drawn when it leaves the perch', () => {
  assert.ok(draw('f1', 0) >= 100 && draw('f1', 0) < 160);
  const s = game.create({ level: yard() });
  const m = first(s);
  cardRun(s, 1, 1160);
  assert.equal(m.countdown, draw('f1', 0) - 1, 'the wake tick is the first hover tick');
  const c = draw('f1', 0);
  cardRun(s, c - 2, 1160);
  assert.equal(m.state, 'hover', 'one tick before');
  assert.equal(m.countdown, 1);
  cardRun(s, 1, 1160);
  assert.equal(m.state, 'windup', 'on the c-th hover tick');
  assert.ok(s.events.some(e => e.id === 'toad-windup'), 'the wind-up cue');
  // Ids differ, and the counter changes the draw.
  const draws = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => draw(id, 0)));
  assert.ok(draws.size > 3);
  assert.ok(new Set([0, 1, 2, 3, 4, 5, 6, 7].map(n => draw('f1', n))).size > 3, 'the dive counter matters');
  for (const id of ['x1', 'y2', 'zz']) {
    const k = game.create({ level: yard({ entities: [fiend({ id })] }) });
    cardRun(k, 1, 1160);
    assert.equal(first(k).countdown, draw(id, 0) - 1);
  }
});

test('dodging and the dodge cooldown do not count toward the dive countdown: only hover ticks do', () => {
  const s = hovering();
  const m = first(s);
  m.countdown = 50;
  s.shots = [shot()];
  cardRun(s, 1, 1160);
  assert.equal(m.state, 'dodge');
  assert.equal(m.countdown, 50, 'a dodge tick is not a hover tick');
  s.shots = [];
  cardRun(s, T.dodgeTicks - 1, 1160);
  assert.equal(m.state, 'hover');
  assert.equal(m.countdown, 50);
  cardRun(s, 1, 1160);
  assert.equal(m.countdown, 49);
});

// A fiend that has just started its wind-up: the courier at x 1160, the fiend on the spot (1000, 200).
function windingUp() {
  const s = hovering();
  const m = first(s);
  m.countdown = 1;
  cardRun(s, 1, 1160);
  assert.equal(m.state, 'windup');
  return s;
}

test('wind-up: 36 still ticks, the target fixed at the courier\'s centre when it began, then the dive starts', () => {
  const s = windingUp();
  const m = first(s);
  assert.deepEqual([m.targetX, m.targetY, m.timer], [1160, 374.5, T.windup]);
  const at = [m.x, m.y];
  // He walks away meanwhile; the target stays.
  cardRun(s, T.windup - 1, i => 1160 + 20 * (i + 1));
  assert.equal(m.state, 'windup', 'still winding up on tick 35');
  assert.deepEqual([m.x, m.y], at, 'and not moving');
  assert.deepEqual([m.targetX, m.targetY], [1160, 374.5]);
  assert.ok(card.hitBox(m), 'hittable while winding up');
  cardRun(s, 1, 2000);
  assert.equal(m.state, 'dive', 'on the 36th tick');
  assert.deepEqual([m.x, m.y], at, 'the dive moves from the next tick');
  assert.ok(s.events.some(e => e.id === 'enemy-wake' && e.rate === 1.55), 'the dive cue at rate 1.55');
});

test('dive: 12.5 px/tick on the larger axis towards the target, and it ends on the target within 12.5 on both axes', () => {
  const s = windingUp();
  const m = first(s);
  cardRun(s, T.windup, 1160);
  assert.equal(m.state, 'dive');
  // From (1000, 200) to (1160, 374.5): dx 160, dy 174.5, the larger axis is y.
  const ys = [], xs = [];
  let ticks = 0;
  while (m.state === 'dive' && ticks < 60) { cardRun(s, 1, 1160, mm => { xs.push(mm.x); ys.push(mm.y); }); ticks++; }
  assert.equal(m.state, 'dazed');
  near(ys[0] - 200, 12.5, 'the larger axis moves 12.5');
  near(xs[0] - 1000, 160 * 12.5 / 174.5, 'the other in proportion');
  near(ys[5] - ys[4], 12.5);
  // 174.5 - 12 * 12.5 = 24.5 > 12.5; the next step is 12 <= 12.5 and lands on the target: 14 ticks.
  assert.equal(ticks, 14);
  assert.deepEqual([m.x, m.y], [1160, 374.5], 'on the target');
  assert.equal(m.timer, T.dazed);
});

test('dive: a horizontal dive moves 12.5 across, and a target within 12.5 on both axes is reached in one tick', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  Object.assign(m, { state: 'dive', timer: T.diveTicks, targetX: 1100, targetY: 200, aimX: 12.5, aimY: 0, countdown: 9 });
  cardRun(s, 1, 1160);
  assert.deepEqual([m.x, m.y], [1012.5, 200]);
  const t = game.create({ level: yard() });
  const k = first(t);
  Object.assign(k, { state: 'dive', timer: T.diveTicks, targetX: 1012.5, targetY: 187.5, aimX: 12.5, aimY: -12.5 });
  cardRun(t, 1, 1160);
  assert.deepEqual([k.x, k.y, k.state], [1012.5, 187.5, 'dazed'], 'exactly 12.5 on both axes lands on it');
  const u = game.create({ level: yard() });
  const w = first(u);
  Object.assign(w, { state: 'dive', timer: T.diveTicks, targetX: 1012.6, targetY: 200, aimX: 12.5, aimY: 0 });
  cardRun(u, 1, 1160);
  assert.deepEqual([w.x, w.state], [1012.5, 'dive'], '12.6 away is one more step');
});

test('dive: at most 40 ticks, then it is dazed wherever it is', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  Object.assign(m, { state: 'dive', timer: T.diveTicks, targetX: 5000, targetY: 200, aimX: 12.5, aimY: 0 });
  cardRun(s, T.diveTicks - 1, 1160);
  assert.equal(m.state, 'dive', 'still diving on tick 39');
  cardRun(s, 1, 1160);
  assert.equal(m.state, 'dazed');
  assert.equal(m.x, 1000 + 40 * 12.5);
  assert.equal(m.timer, T.dazed);
});

test('a target straight on the fiend ends the dive at once', () => {
  const s = windingUp();
  const m = first(s);
  Object.assign(m, { targetX: m.x, targetY: m.y });
  cardRun(s, T.windup, 1160);
  assert.equal(m.state, 'dive');
  assert.deepEqual([m.aimX, m.aimY], [0, 0]);
  cardRun(s, 1, 1160);
  assert.equal(m.state, 'dazed');
});

test('dazed: still and hittable for 60 ticks, no dodging, then it recovers with a new countdown from the dive counter', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  cardRun(s, 1, 1160);
  assert.equal(m.dives, 1, 'one draw so far');
  Object.assign(m, { state: 'dazed', timer: T.dazed, y: 100 });
  const at = [m.x, m.y];
  s.shots = [shot({ x: m.x + 60, y: m.y })];
  cardRun(s, T.dazed - 1, 1160);
  assert.equal(m.state, 'dazed');
  assert.deepEqual([m.x, m.y], at, 'still');
  assert.ok(card.hitBox(m), 'hittable');
  s.shots = [];
  cardRun(s, 1, 1160);
  assert.equal(m.state, 'recover', 'on the 60th tick');
  assert.equal(m.dives, 2);
  assert.equal(m.countdown, draw('f1', 1), 'drawn again, with the counter');
  assert.deepEqual([m.x, m.y], at, 'recover itself has not moved yet');
  cardRun(s, 1, 1160);
  assert.equal(m.state, 'hover', 'one tick of hover movement, then hover');
  near(m.y, at[1] + T.hoverSpeed, 'it moved towards the spot');
  assert.equal(m.countdown, draw('f1', 1), 'the recover tick does not count down');
  cardRun(s, 1, 1160);
  assert.equal(m.countdown, draw('f1', 1) - 1);
});

test('recover moves like hover: one hover step, and it can dodge', () => {
  const s = game.create({ level: yard({ entities: [fiend({ x: 700, y: 20 })] }) });
  const m = first(s);
  cardRun(s, 1, 1160);
  Object.assign(m, { state: 'recover', x: 700, y: 20, cooldown: 0 });
  cardRun(s, 1, 1160);
  near(m.x, 700 + T.hoverSpeed);
  assert.equal(m.state, 'hover');
  const t = game.create({ level: yard() });
  cardRun(t, 1, 1160);
  const k = first(t);
  Object.assign(k, { state: 'recover', cooldown: 0 });
  t.shots = [shot()];
  cardRun(t, 1, 1160);
  assert.equal(k.state, 'dodge', 'a shot at a recovering fiend is dodged');
});

// ---- the dodge ----
test('dodge: a shot within 140 on both axes (centre to centre) coming at it sideways starts it; 141 does not', () => {
  for (const [dx, dy, dodges] of [[140, 0, true], [141, 0, false], [140, 140, true], [140, 141, false], [100, -140, true], [100, -141, false], [1, 0, true]]) {
    const s = hovering();
    s.shots = [shot({ x: 1000 + dx, y: 200 + dy })];
    cardRun(s, 1, 1160);
    assert.equal(first(s).state === 'dodge', dodges, `dx ${dx} dy ${dy}`);
  }
  // From the left too, travelling right.
  const s = hovering();
  s.shots = [shot({ x: 900, y: 200, face: 1 })];
  cardRun(s, 1, 1160);
  assert.equal(first(s).state, 'dodge');
});

test('dodge: only an approaching shot counts: one moving away or already level with it does not', () => {
  const away = hovering();
  away.shots = [shot({ x: 1100, face: 1 })];
  cardRun(away, 1, 1160);
  assert.equal(first(away).state, 'hover', 'moving away');
  const level = hovering();
  level.shots = [shot({ x: 1000, face: -1 })];
  cardRun(level, 1, 1160);
  assert.equal(first(level).state, 'hover', 'exactly over it: neither coming nor going');
  const passed = hovering();
  passed.shots = [shot({ x: 960, face: -1 })];
  cardRun(passed, 1, 1160);
  assert.equal(first(passed).state, 'hover', 'already past it');
  const spear = hovering();
  spear.shots = [shot({ kind: 'spear' })];
  cardRun(spear, 1, 1160);
  assert.equal(first(spear).state, 'dodge', 'a spear too');
});

test('dodge: a straight-up throw is never dodged, however close', () => {
  const s = hovering();
  s.shots = [shot({ x: 1000, y: 300, face: 1, up: true }), shot({ x: 1030, y: 230, face: -1, up: true })];
  cardRun(s, 5, 1160);
  assert.equal(first(s).state, 'hover');
  assert.ok(card.hitBox(first(s)));
});

test('dodge: a shot at or below its centre sends it straight up, a shot above it sideways away; 10 px/tick for 12 ticks', () => {
  const levelShot = hovering();
  levelShot.shots = [shot({ y: 200 })];
  cardRun(levelShot, 1, 1160);
  const m = first(levelShot);
  assert.equal(m.state, 'dodge');
  assert.deepEqual([m.x, m.y], [1000, 190], 'level with the centre: up');
  const ys = [];
  cardRun(levelShot, T.dodgeTicks - 1, 1160, mm => ys.push(mm.y));
  assert.equal(m.state, 'hover', 'back to hover after 12 ticks in all');
  assert.deepEqual([m.x, m.y], [1000, 200 - 120], 'it moved 120 up and nothing across');
  near(ys[0] - 190, -10);
  const below = hovering();
  below.shots = [shot({ y: 260 })];
  cardRun(below, 1, 1160);
  assert.deepEqual([first(below).x, first(below).y], [1000, 190], 'below: up');
  // Above its centre by a hair: sideways, away from the shot (the shot is on its right: it goes left).
  const above = hovering();
  above.shots = [shot({ y: 199.5 })];
  cardRun(above, 1, 1160);
  assert.deepEqual([first(above).x, first(above).y], [990, 200], 'above: away, sideways');
  cardRun(above, T.dodgeTicks - 1, 1160);
  assert.deepEqual([first(above).x, first(above).y], [1000 - 120, 200]);
  assert.equal(first(above).state, 'hover');
  // The shot on its left: it goes right.
  const left = hovering();
  left.shots = [shot({ x: 900, y: 150, face: 1 })];
  cardRun(left, 1, 1160);
  assert.deepEqual([first(left).x, first(left).y], [1010, 200]);
});

test('dodge: one at a time, at most once every 40 ticks, counted from the start of the dodge', () => {
  const s = hovering();
  const m = first(s);
  s.shots = [shot()];
  cardRun(s, 1, 1160);
  assert.equal(m.state, 'dodge');
  assert.equal(m.cooldown, T.dodgeCooldown);
  // Another shot at once, and for every tick after: nothing until 40 ticks have passed since it began.
  let second = null;
  for (let k = 1; k < 60; k++) {
    s.shots = [shot({ x: m.x + 100, y: m.y })];
    const before = m.state;
    cardRun(s, 1, 1160);
    if (before !== 'dodge' && m.state === 'dodge') { second = k; break; }
  }
  assert.equal(second, T.dodgeCooldown, 'the next dodge starts 40 ticks after the first');
});

test('dodge: never while winding up, diving or dazed, and never when dead', () => {
  for (const state of ['windup', 'dive', 'dazed']) {
    const s = hovering();
    const m = first(s);
    Object.assign(m, { state, timer: 30, targetX: 1160, targetY: 374.5, aimX: 0, aimY: 0 });
    s.shots = [shot()];
    cardRun(s, 1, 1160);
    assert.notEqual(m.state, 'dodge', state);
  }
  const s = hovering();
  card.hurt(s, first(s), { x: 1000, y: 200 });
  for (let i = 0; i < 4; i++) card.hurt(s, first(s), { x: 1000, y: 200 });
  s.shots = [shot()];
  cardRun(s, 1, 1160);
  assert.notEqual(first(s).state, 'dodge');
});

// ---- hits, touch, stone ----
test('it can be hit in every state; five hits put it out; touch hurts in every state', () => {
  for (const state of ['perch', 'hover', 'dodge', 'windup', 'dive', 'dazed', 'recover']) {
    const s = game.create({ level: yard() });
    const m = first(s);
    m.state = state;
    const b = card.hitBox(m);
    assert.ok(b, state + ' can be hit');
    assert.deepEqual([b.x2 - b.x1, b.y2 - b.y1], [T.width, T.height]);
    stand(s, m.x, m.y + 30);
    assert.equal(card.contact(s, m), true, state + ' hurts on touch');
  }
  const s = game.create({ level: yard() });
  const m = first(s);
  for (let i = 1; i < T.hp; i++) {
    card.hurt(s, m, { x: 980, y: 200 });
    assert.equal(m.hp, T.hp - i);
    assert.ok(card.hitBox(m), 'still there after ' + i);
    assert.equal(m.hurtTicks, T.hurtTicks);
  }
  assert.ok(s.events.some(e => e.id === 'hit-censer'));
  card.hurt(s, m, { x: 980, y: 200 });
  assert.equal(m.hp, 0);
  assert.equal(m.deadTicks, T.deathTicks);
  assert.ok(s.events.some(e => e.id === 'break-scarab'));
  assert.equal(card.hitBox(m), null, 'a defeated one has no hit box');
  stand(s, m.x, m.y + 30);
  assert.equal(card.contact(s, m), false);
  cardRun(s, 3, 1000);
  assert.equal(m.deadTicks, T.deathTicks - 3);
  assert.equal(m.state, 'perch', 'it does nothing more');
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
});

test('a hit through the real step: a knife thrown straight up at a dazed fiend over the courier hits it', () => {
  const s = game.create({ level: yard({ entities: [fiend({ x: 1000, y: 300 })] }) });
  Object.assign(first(s), { state: 'dazed', timer: T.dazed });
  Object.assign(s.player, { x: 1000, y: 409, grounded: true, face: 1 });
  run(s, 6, i => ({ up: true, throw: i === 0 }));
  assert.equal(first(s).hp, T.hp - 1, 'the knife reached it');
  assert.equal(s.shots.length, 0, 'and was spent');
});

test('it ignores stone: it flies through a block and a ceiling, and touching it inside stone still hurts', () => {
  const level = yard({ entities: [fiend({ x: 800, y: 20 })], parts: [block('wall', 850, 950, 0, 380), block('ceil', 0, 3000, 40, 80)] });
  const s = game.create({ level });
  const m = first(s);
  const xs = [];
  cardRun(s, 40, 1160, mm => xs.push(mm.x));
  assert.deepEqual([m.x, m.y], [1000, 200], 'it came through the stone to its spot');
  assert.ok(xs.some(x => x > 850 && x < 950), 'it was inside the block on the way');
  stand(s, 1000, 409);
  m.x = 800; m.y = 300;
  stand(s, 800, 330);
  assert.equal(card.contact(s, m), true);
});

// ---- the game around it ----
test('it is deterministic: two runs give the same trace', () => {
  const a = game.create({ level: yard() }), b = game.create({ level: yard() });
  a.god = b.god = true; // the dive hits the courier; he stays so that the trace goes on
  stand(a, 1160); stand(b, 1160);
  assert.deepEqual(trace(a, 400), trace(b, 400));
  assert.notEqual(first(a).state, 'perch');
});

test('a JSON round trip of the state mid-behaviour continues identically', () => {
  for (const stop of [0, 3, 40, 120, 160, 200, 260]) {
    const a = game.create({ level: yard() });
    a.god = true;
    stand(a, 1160);
    run(a, stop);
    const b = JSON.parse(JSON.stringify(a));
    assert.deepEqual(trace(a, 120), trace(b, 120), 'stopped at ' + stop);
  }
});

test('the card runs the whole cycle: perch, hover, windup, dive, dazed, recover, hover, windup again', () => {
  const s = game.create({ level: yard() });
  s.god = true; // the dive hits the courier; he stays for the trace
  stand(s, 1160);
  const seen = [];
  run(s, 600, idle, t => { const st = first(t).state; if (seen.at(-1) !== st) seen.push(st); });
  assert.deepEqual(seen.slice(0, 8), ['hover', 'windup', 'dive', 'dazed', 'recover', 'hover', 'windup', 'dive']);
});

test('after the courier respawns it is back on its perch, whole, and a fresh countdown starts', () => {
  const s = game.create({ level: yard() });
  stand(s, 1160);
  run(s, 30);
  card.hurt(s, first(s), { x: 980, y: 200 });
  assert.notEqual(first(s).state, 'perch');
  s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  const m = first(s);
  assert.deepEqual([m.x, m.y, m.state, m.hp, m.dives, m.cooldown, m.deadTicks], [1000, 200, 'perch', T.hp, 0, 0, 0]);
  assert.ok(card.hitBox(m));
});

test('an unchanged fiend keeps its instance through rebuild, an edited one starts again', () => {
  const s = game.create({ level: yard() });
  stand(s, 1160);
  run(s, 3);
  const before = first(s);
  assert.equal(before.state, 'hover');
  game.rebuild(s);
  assert.equal(first(s), before, 'same object');
  s.level = yard({ entities: [fiend({ x: 1010 })] });
  game.rebuild(s);
  assert.notEqual(first(s), before);
  assert.equal(first(s).x, 1010);
  assert.equal(first(s).state, 'perch');
});

test('the check warns for a perch inside stone or outside the level and is otherwise quiet', () => {
  assert.deepEqual(card.check(yard(), fiend()), []);
  const inStone = yard({ parts: [block('b', 950, 1050, 180, 260)] });
  assert.deepEqual(card.check(inStone, fiend()).map(w => w.code), ['in-stone']);
  assert.ok(card.check(inStone, fiend())[0].message.length > 10);
  const touching = yard({ parts: [block('b', 1010, 1100, 180, 260)] });
  assert.deepEqual(card.check(touching, fiend()).map(w => w.code), ['in-stone'], 'a box that overlaps the edge by 10 px is in stone');
  assert.deepEqual(card.check(yard({ parts: [block('b', 1020, 1100, 180, 260)] }), fiend()).map(w => w.code), [], 'touching only');
  const width = crossing.width;
  for (const [x, y] of [[-1, 200], [width + 1, 200], [1000, 631], [1000, (game.topOf ? game.topOf(yard()) : 0) - 1]]) {
    assert.deepEqual(card.check(yard(), fiend({ x, y })).map(w => w.code), ['off-level'], x + ',' + y);
  }
  assert.deepEqual(card.check(yard(), fiend({ x: 0, y: 0 })).map(w => w.code), [], 'on the edge is inside');
  const listed = B.checkLevel(inStone);
  assert.ok(listed.some(w => w.id === 'in-stone:f1' && w.severity === 'warn'));
});

// ---- fairness, with the real courier on flat ground ----
// The courier walks 5.5 px/tick and jumps about 113 px; the knife flies 11 px/tick for at most 24 ticks and the spear 16 px/tick for 49.
// The fiend (unless noted) wakes at 160 px from a courier who stands still, and hovers on its spot at (1000, 200), his top at 340.
const real = () => game.create({ level: yard() });
// Steps the real game and tells, per tick, the state the fiend was in before it and whether the courier was caught on it.
function realRun(s, ticks, input, each = () => {}) {
  const caught = [];
  for (let i = 0; i < ticks; ++i) {
    const was = first(s).state, retries = s.retries;
    game.step(s, typeof input === 'function' ? input(i, was) : input);
    each(s, i, was);
    if (s.retries > retries) { caught.push({ i, was }); break; }
  }
  return caught;
}
// Runs until the wind-up starts and returns the number of the tick it started on.
function toWindup(s) {
  let n = 0;
  while (first(s).state !== 'windup' && n < 400) { game.step(s, idle); n++; }
  assert.equal(first(s).state, 'windup');
  return n;
}
test('fairness: a courier who stands still through the wind-up is hit by the dive', () => {
  const s = real();
  stand(s, 1160);
  const caught = realRun(s, 400, idle);
  assert.equal(caught.length, 1);
  assert.equal(caught[0].was, 'dive', 'caught by the dive, not by the hover');
});

test('fairness: the dive can be walked out of: walking away from the wind-up start or up to 44 ticks into it is never hit', () => {
  for (const [delay, dir] of [[0, 1], [0, -1], [10, 1], [20, 1], [30, -1], [36, 1], [44, 1]]) {
    const s = real();
    stand(s, 1160);
    const start = toWindup(s);
    let k = 0, mark = null;
    const caught = realRun(s, 120, () => (k++ >= delay ? (dir > 0 ? { right: true } : { left: true }) : idle),
      (t, i, was) => { if (was === 'dive' && first(t).state === 'dazed') mark = [first(t).x, first(t).y]; });
    assert.deepEqual(caught, [], `walking ${dir > 0 ? 'right' : 'left'} after ${delay} ticks of the wind-up (started on tick ${start})`);
    assert.deepEqual(mark, [1160, 374.5], 'the dive ended on the mark, empty');
  }
  // Too late: starting 48 ticks in, he is still in the way.
  const s = real();
  stand(s, 1160);
  toWindup(s);
  let k = 0;
  assert.equal(realRun(s, 120, () => (k++ >= 48 ? { right: true } : idle)).length, 1);
  // Walking into the dive is no way out either.
  const t = real();
  stand(t, 1160);
  toWindup(t);
  assert.equal(realRun(t, 120, { left: true }).length, 0, 'walking towards where it starts is fine: he leaves the mark');
});

// Walks right for `N` ticks from the start of the wind-up, turns, and throws once when `when(fiend)` says so.
function afterDive(N, weapon, when) {
  const s = real();
  s.weapon = weapon;
  stand(s, 1160);
  toWindup(s);
  let k = 0, thrown = null, dodged = false;
  const caught = realRun(s, 260, (i, was) => {
    const j = k++;
    if (j < N) return { right: true };
    if (j === N) return { left: true };
    if (!thrown && when(first(s))) { thrown = { dist: first(s).x - s.player.x, state: was }; return { throw: true }; }
    return idle;
  }, () => { if (first(s).state === 'dodge') dodged = true; });
  return { caught, hp: first(s).hp, thrown, dodged };
}
test('fairness: a dazed fiend is hit by a level throw from 50 to 300 px away, knife or spear, and cannot dodge', () => {
  for (const weapon of ['knife', 'spear']) {
    for (const N of [10, 20, 40, 55]) {
      const r = afterDive(N, weapon, f => f.state === 'dazed' && f.timer <= T.dazed - 2);
      assert.deepEqual(r.caught, [], `${weapon} N ${N}`);
      assert.ok(r.thrown, 'it threw');
      assert.equal(r.hp, T.hp - 1, `${weapon} thrown from ${r.thrown.dist}`);
      assert.equal(r.dodged, false);
    }
  }
});

test('fairness: after the daze it dodges level throws again: a knife from 72 and 117 px, thrown a few ticks later, misses', () => {
  for (const N of [11, 22]) {
    const r = afterDive(N, 'knife', f => f.state === 'hover' && f.dives === 2 && f.countdown <= draw('f1', 1) - 3);
    assert.deepEqual(r.caught, []);
    assert.ok(r.thrown);
    assert.equal(r.hp, T.hp, `knife from ${r.thrown?.dist}`);
    assert.equal(r.dodged, true);
  }
});

test('fairness: a straight-up throw from under the winding-up fiend hits it and is not dodged', () => {
  for (const [weapon, W] of [['knife', 27], ['spear', 28]]) {
    const s = real();
    s.weapon = weapon;
    stand(s, 1160);
    toWindup(s);
    let k = 0;
    const caught = realRun(s, 60, () => (k < W ? (k++, { left: true }) : k++ === W ? { up: true, throw: true } : idle));
    assert.deepEqual(caught, [], weapon);
    assert.equal(first(s).hp, T.hp - 1, weapon + ': the throw went straight up the fiend');
  }
});

test('fairness: a hovering fiend cannot be hit by the courier on level ground, even with a jump: its spot is out of reach', () => {
  for (const weapon of ['knife', 'spear']) {
    const s = real();
    s.weapon = weapon;
    stand(s, 1160);
    Object.assign(s.player, { face: -1 });
    game.step(s, idle);
    let top = 409;
    realRun(s, 140, i => ({ jump: i < 40, throw: i % 9 === 0 && i > 3 && i < 100 }), t => { first(t).countdown = 100000; top = Math.min(top, t.player.y); });
    assert.ok(409 - top > 100 && 409 - top < 120, 'he jumped about 113 px: ' + (409 - top));
    assert.equal(first(s).hp, T.hp, weapon);
  }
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
test('it draws in every state, changes between them, and draws nothing off screen or once its burst is over', () => {
  const box = artBox();
  const c = box.VesperMonsters.fiend;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const draw1 = (cam = 700, t = 2.1) => { const r = recorder(); c.draw(r.d, m, cam, t); return r.ops; };
  const seen = [];
  for (const state of ['perch', 'hover', 'dodge', 'windup', 'dive', 'dazed', 'recover']) {
    m.state = state; m.timer = 20; m.aimX = 4; m.aimY = 8;
    const ops = draw1();
    assert.ok(ops.length >= 6, state + ' draws');
    seen.push(JSON.stringify(ops));
  }
  assert.ok(new Set(seen.slice(0, 6)).size >= 5, 'the states look different');
  m.state = 'hover';
  assert.notDeepEqual(draw1(700, 2.3), draw1(700, 2.1), 'it moves with time');
  assert.equal(draw1(3700).length, 0, 'off screen');
  m.hurtTicks = 9;
  assert.ok(draw1().length > 0);
  m.hp = 0; m.deadTicks = 15;
  assert.ok(draw1().length > 0, 'a burst');
  m.deadTicks = 0;
  assert.equal(draw1().length, 0, 'nothing once it is over');
});
