// The Bell Warden: the boss card. A giant that sleeps as a statue, wakes, and then walks, slams the floor (two waves), throws three
// shards and, when half broken, summons two bats. Only a level throw from a jump reaches the light in its chest. While it lives the
// bells east of it do not count. Played on a flat test floor, mostly through VesperPlay.step; a written-down policy (the bot) wins.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/level-file.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const crossing = globalThis.VesperLevels.crossing;
const W = globalThis.VesperMonsters.warden;
const T = W?.tuning;

const table = {
  width: 100, height: 240, hp: 20, weakWidth: 40, weakHeight: 40, weakBottom: 115, wakeX: 620, wakeY: 120, introTicks: 60,
  idleTicks: 50, speed: 1.25, keepAway: 120, leash: 450, slamWindup: 40, slamRecover: 30, waveWidth: 40, waveHeight: 25,
  waveSpeed: 7.5, waveReach: 600, shardWindup: 30, shardRecover: 30, shardSize: 15, shardVy: -10, shardVx: [3.75, 6.25, 8.75],
  phaseTwoAt: 10, phaseTwoFactor: 0.75, staggerEvery: 5, staggerTicks: 30, batEvery: 2, batWidth: 30, batHeight: 20, batSpeed: 6,
  batHeights: [50, 95], batGap: 40, hurtTicks: 12, blockedTicks: 10, dyingTicks: 180,
};

const FLOOR = 409, HOME = 1000;
const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const wardenAt = (extra = {}) => ({ id: 'w', type: 'warden', x: HOME, y: FLOOR, face: -1, ...extra });
const bellAt = (x = 1500, id = 'bell') => ({ id, type: 'bell', x, y: FLOOR });
// A floor of 1600 px with the Warden at 1000 and a bell east of it; the courier starts 800 px west of the Warden.
function arena({ entities, parts = [], floor = [0, 1600] } = {}) {
  const level = structuredClone(crossing);
  delete level.niche;
  level.platforms = [ground('floor', floor[0], floor[1], FLOOR), ground('toad-span', 2100, 2500, 389), ...parts];
  level.shelves = [shelf('perch', 2168, 2232, 284)];
  level.entities = entities ?? [wardenAt(), bellAt()];
  level.belfry.lantern = 'none';
  level.start = { x: 200, y: FLOOR };
  return level;
}
const stand = (s, x, y = FLOOR) => Object.assign(s.player, { x, y, grounded: true, vy: 0 });
const world = (opts = {}, courier = null) => {
  const s = game.create({ level: arena(opts) });
  if (courier !== null) stand(s, courier);
  return s;
};
const warden = s => s.monsters.find(m => m.card === 'warden');
const has = (s, id) => s.events.some(e => e.id === id);
// One tick of the card alone: the courier stays where the test put him.
const look = s => { s.events.length = 0; W.step(s, warden(s)); return warden(s); };
const awake = (m, phase = 'idle') => Object.assign(m, { phase, phaseTicks: 0 });
const weakShot = m => ({ kind: 'knife', x: m.x - T.width / 2, y: m.y - 130, face: 1, up: false, age: 1 });
// Run-length list of the phases the card goes through, stepping it alone.
function phases(s, ticks) {
  const runs = [];
  for (let i = 0; i < ticks; i++) {
    const p = look(s).phase;
    if (runs.length && runs.at(-1)[0] === p) runs.at(-1)[1]++; else runs.push([p, 1]);
  }
  return runs;
}

test('the card is registered before the gargoyle, with frozen tuning equal to the table', () => {
  assert.ok(W, 'VesperMonsters.warden exists');
  assert.equal(W.id, 'warden');
  assert.equal(W.label, 'Bell Warden');
  assert.equal(W.placement, 'ground');
  assert.ok(Object.isFrozen(W.tuning) && Object.isFrozen(T.shardVx) && Object.isFrozen(T.batHeights));
  assert.deepEqual(Object.keys(T).sort(), Object.keys(table).sort());
  for (const [key, value] of Object.entries(table)) assert.deepEqual(T[key], value, key);
  assert.ok(/^[\x20-\x7e]+$/.test(W.label) && /^[\x20-\x7e]+$/.test(W.explain), 'plain ASCII');
  assert.ok(W.explain.includes('only a throw from a jump'));
  for (const fn of ['create', 'step', 'hitBox', 'hurt', 'contact', 'draw', 'check']) assert.equal(typeof W[fn], 'function', fn);
  const keys = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
  assert.ok(keys.indexOf('warden') > keys.indexOf('scarablet'));
  assert.equal(keys.at(-1), 'gargoyle', 'the gargoyle stays last');
});

test('a new one sleeps at home as plain data', () => {
  const s = world();
  const m = warden(s);
  assert.deepEqual([m.card, m.phase, m.hp, m.x, m.y, m.homeX, m.homeY, m.face, m.attack, m.cycle, m.hits],
    ['warden', 'sleep', 20, HOME, FLOOR, HOME, FLOOR, -1, 0, 0, 0]);
  assert.deepEqual([m.waves, m.shards, m.bats], [[], [], []]);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
});

// ---- sleep and wake ----
test('it wakes when the courier is within 620 px across and 120 px up or down, then stands in intro for 60 ticks', () => {
  assert.equal(look(world({}, HOME - 621)).phase, 'sleep', '621 px away');
  const s = world({}, HOME - 619);
  assert.equal(look(s).phase, 'intro', '619 px away');
  assert.ok(has(s, 'enemy-wake'));
  const high = world({}, HOME - 300); stand(high, HOME - 300, FLOOR - 121);
  assert.equal(look(high).phase, 'sleep', 'feet 121 px above its level');
  const low = world({}, HOME - 300); stand(low, HOME - 300, FLOOR + 121);
  assert.equal(look(low).phase, 'sleep', 'feet 121 px below its level');
  const edge = world({}, HOME - 300); stand(edge, HOME - 300, FLOOR - 120);
  assert.equal(look(edge).phase, 'intro', 'feet 120 px above');
  // The intro: the wake tick and 59 more, then idle. It never sleeps again, even when the courier walks away.
  const runs = phases(s, 59);
  assert.deepEqual(runs, [['intro', 59]]);
  assert.equal(look(s).phase, 'idle');
  stand(s, 100);
  for (let i = 0; i < 400; i++) assert.notEqual(look(s).phase, 'sleep');
});

// ---- idle ----
test('idle: walks at 1.25 px/tick toward the courier, stops at 120 px, never past its leash or off its stone', () => {
  const walk = (opts, courier, ticks) => {
    const s = world(opts, courier), m = awake(warden(s));
    const xs = [];
    for (let i = 0; i < ticks; i++) { m.phaseTicks = 0; look(s); xs.push(m.x); }
    return xs;
  };
  const near = walk({}, 800, 200);
  assert.equal(near[0], HOME - 1.25);
  assert.equal(near.at(-1), 800 + 120, 'stops 120 px from him');
  assert.ok(near.every((x, i) => i === 0 || near[i - 1] - x <= 1.25 + 1e-9));
  const far = walk({}, 100, 600);
  assert.equal(far.at(-1), HOME - 450, 'the leash');
  assert.equal(Math.min(...far), HOME - 450);
  const ledge = walk({ floor: [900, 1100] }, 100, 300);
  assert.equal(ledge.at(-1), 900 + 50, 'its stone ends');
  const east = walk({}, 1580, 600);
  assert.equal(east.at(-1), HOME + 450, 'east too, the leash before the 120 px');
  // It faces him.
  const s = world({}, 1300), m = awake(warden(s));
  look(s);
  assert.equal(m.face, 1);
});

// ---- the cycle ----
test('the cycle: idle, slam, idle, shards, idle, slam with the tick counts of the table', () => {
  const s = world({}, HOME - 300);
  s.god = true;
  look(s);
  const runs = phases(s, 59 + 50 + 70 + 50 + 60 + 50 + 70);
  assert.deepEqual(runs, [['intro', 59], ['idle', 50], ['slam', 70], ['idle', 50], ['shards', 60], ['idle', 50], ['slam', 70]]);
  assert.equal(warden(s).attack, 3);
});

test('phase two: idle 38, slam 30 + 23, shards 23 + 23, and a summon every second cycle', () => {
  const s = world({}, HOME - 300), m = awake(warden(s));
  Object.assign(m, { hp: 10, cycle: 1 });
  // The first idle was entered by the test, not by a step: 37 of its 38 ticks are seen.
  const runs = phases(s, 37 + 53 + 38 + 46);
  assert.deepEqual(runs, [['idle', 37], ['slam', 53], ['idle', 38], ['shards', 46]]);
  assert.equal(m.cycle, 2);
  assert.equal(m.bats.length, 0, 'cycle 2 has no summon');
  // A slam's windup in phase two is 30 ticks: the waves start on its 30th tick.
  const w = world({}, HOME - 300), n = awake(warden(w), 'slam');
  n.hp = 10;
  let at = 0;
  for (let i = 1; i <= 40 && !at; i++) { look(w); if (n.waves.length) at = i; }
  assert.equal(at, 30);
});

// ---- slam ----
test('slam: two waves from the sides of the body, 7.5 px/tick, ending after 600 px, at a wall and where the stone ends', () => {
  const s = world({}, HOME - 300), m = awake(warden(s), 'slam');
  look(s);
  assert.ok(has(s, 'toad-windup'), 'the windup has a cue');
  for (let i = 1; i < T.slamWindup - 1; i++) look(s);
  assert.equal(m.waves.length, 0);
  look(s);
  assert.ok(has(s, 'debris-stone'));
  assert.equal(m.waves.length, 2);
  const [a, b] = [...m.waves].sort((p, q) => p.dir - q.dir);
  assert.deepEqual([a.x, a.y, a.dir, a.gone], [HOME - 70, FLOOR, -1, 0]);
  assert.deepEqual([b.x, b.y, b.dir, b.gone], [HOME + 70, FLOOR, 1, 0]);
  const track = { '-1': [], '1': [] };
  for (let i = 0; i < 120; i++) { look(s); for (const w of m.waves) track[w.dir].push(w.x); }
  const west = track['-1'], east = track['1'];
  assert.equal(west[0], HOME - 70 - 7.5);
  assert.equal(Math.min(...west), HOME - 70 - 600, 'the west wave runs 600 px');
  assert.ok(Math.max(...east) <= 1600, 'the east wave ends where the stone ends: ' + Math.max(...east));
  assert.ok(east.length < west.length);
  // A wall.
  const w = world({ parts: [block('wall', 700, 720, 309, 435)] }, HOME - 300), n = awake(warden(w), 'slam');
  let low = Infinity;
  for (let i = 0; i < 160; i++) { look(w); for (const v of n.waves) if (v.dir < 0) low = Math.min(low, v.x); }
  assert.ok(low - T.waveWidth / 2 >= 720 && low < 760, 'stopped at the wall: ' + low);
});

test('a wave does not catch on the tick it appears, then does; a jump held 4 ticks clears it', () => {
  const s = world({}, HOME - 70), m = awake(warden(s), 'slam');
  m.phaseTicks = T.slamWindup - 1;
  look(s);
  assert.equal(m.waves.length, 2);
  assert.equal(W.contact(s, m), false, 'not on its first tick');
  look(s);
  assert.equal(W.contact(s, m), true, 'the next tick');
  // A jump held for 4 ticks over a wave, through the game.
  const j = world({}, HOME - 300);
  const k = awake(warden(j), 'slam');
  k.phaseTicks = T.slamWindup - 1;
  look(j);
  const arrive = Math.ceil((300 - 70 - 30) / 7.5);
  for (let i = 0; i < arrive - 4; i++) game.step(j, {});
  for (let i = 0; i < 40; i++) game.step(j, { jump: i < 4 });
  assert.equal(j.retries, 0, 'cleared the wave');
});

// ---- shards ----
test('shards: three, from 135 px above the feet, toward the courier, landing about 158, 263 and 368 px away', () => {
  const s = world({}, HOME - 300), m = awake(warden(s), 'shards');
  look(s);
  assert.ok(has(s, 'toad-windup'));
  for (let i = 1; i < T.shardWindup; i++) look(s);
  assert.equal(m.shards.length, 3);
  assert.deepEqual(m.shards.map(q => [q.x, q.y, q.vx, q.vy]), [[HOME, FLOOR - 135, -3.75, -10], [HOME, FLOOR - 135, -6.25, -10], [HOME, FLOOR - 135, -8.75, -10]]);
  const last = {};
  for (let i = 0; i < 80 && m.shards.length; i++) {
    for (const q of m.shards) last[q.vx] = q;
    look(s);
  }
  assert.equal(m.shards.length, 0, 'gone on stone');
  const land = [-3.75, -6.25, -8.75].map(v => HOME - last[v].x);
  [158, 263, 368].forEach((want, i) => assert.ok(Math.abs(land[i] - want) <= 12, 'landing ' + land[i] + ' vs ' + want));
  // East when he is east.
  const e = world({}, HOME + 300), n = awake(warden(e), 'shards');
  for (let i = 0; i < T.shardWindup; i++) look(e);
  assert.ok(n.shards.every(q => q.vx > 0));
});

// ---- summon ----
test('summon: only in phase two, every second cycle; two bats from 700 px behind the courier, 50 and 95 px up, 40 ticks apart', () => {
  // Phase one: never.
  const one = world({}, HOME - 300), a = awake(warden(one), 'stagger');
  a.phaseTicks = T.staggerTicks - 1;
  look(one);
  assert.deepEqual([a.phase, a.bats.length, a.cycle], ['idle', 0, 0]);
  // Phase two, first cycle: a summon.
  const s = world({}, HOME - 300), m = awake(warden(s), 'stagger');
  Object.assign(m, { hp: 10, phaseTicks: T.staggerTicks - 1 });
  look(s);
  assert.deepEqual([m.phase, m.cycle, m.bats.length], ['idle', 1, 2]);
  assert.ok(has(s, 'enemy-wake'));
  const p = s.player;
  assert.deepEqual(m.bats.map(b => [b.x, b.y, b.dir, b.wait, b.gone]), [[p.x - 700, FLOOR - 50, 1, 0, 0], [p.x - 700, FLOOR - 95, 1, 40, 0]]);
  // They fly at 6 px/tick; the second leaves 40 ticks after the first. No windup while one is out.
  const xs = [];
  let first = null, last = null;
  for (let i = 0; i < 400 && first === null; i++) {
    look(s);
    if (m.bats.length) { xs.push(m.bats.map(b => b.x)); last = i; }
    if (first === null && m.phase !== 'idle') first = i;
    if (m.bats.length) assert.equal(m.phase, 'idle', 'no windup while a bat is out');
  }
  assert.equal(xs[0][0] - (p.x - 700), 6);
  assert.equal(xs[0][1], p.x - 700);
  assert.equal(xs[40][1] - (p.x - 700), 6);
  assert.ok(first > last, 'the next attack comes after the bats are gone');
  // Every second cycle: cycle 2 has none, cycle 3 has one.
  const t = world({}, HOME - 300), q = awake(warden(t), 'stagger');
  Object.assign(q, { hp: 10, cycle: 1, phaseTicks: T.staggerTicks - 1 });
  look(t);
  assert.deepEqual([q.cycle, q.bats.length], [2, 0]);
  Object.assign(q, { phase: 'stagger', phaseTicks: T.staggerTicks - 1 });
  look(t);
  assert.deepEqual([q.cycle, q.bats.length], [3, 2]);
  // A bat ends at the body or after 1200 px.
  const u = world({}, HOME - 300), r = awake(warden(u));
  r.bats = [{ x: 0, y: FLOOR - 50, dir: -1, wait: 0, gone: 1194 }];
  look(u);
  assert.equal(r.bats.length, 0, 'after 1200 px');
});

// ---- hits ----
// The courier stands `away` px west of an awake Warden (kept in idle) and does `inputs(i)`; returns the cues and the Warden.
function shoot(away, inputs, { phase = 'idle', weapon = 'knife', ticks = 70 } = {}) {
  const s = world({}, HOME - away), m = awake(warden(s), phase);
  s.god = true; s.weapon = weapon;
  const cues = [];
  let spent = true, blockedMax = 0;
  for (let i = 0; i < ticks; i++) {
    m.phaseTicks = 0; m.x = HOME;
    game.step(s, inputs(i));
    blockedMax = Math.max(blockedMax, m.blocked);
    cues.push(...s.events.map(e => e.id));
    if (i > 50 && s.shots.length) spent = false;
  }
  return { s, m, cues, spent, blockedMax };
}
const jumpThrow = tick => i => ({ jump: true, throw: i + 1 === tick });
test('hits: a level throw from a jump on its rising tick 12 counts; standing, crouched, overhead and apex throws are blocked', () => {
  const counted = shoot(200, jumpThrow(12));
  assert.equal(counted.m.hp, 19);
  assert.ok(counted.cues.includes('hit-censer'));
  assert.ok(counted.spent);
  const falling = shoot(200, jumpThrow(33));
  assert.equal(falling.m.hp, 19, 'falling tick 33');
  for (const [name, inputs] of [
    ['standing', i => ({ throw: i === 0 })],
    ['crouched', i => ({ down: true, throw: i === 2 })],
    ['at the apex', jumpThrow(23)],
  ]) {
    const r = shoot(200, inputs);
    assert.equal(r.m.hp, 20, name + ' is blocked');
    assert.ok(r.cues.includes('debris-stone') && !r.cues.includes('hit-censer'), name + ' cues stone');
    assert.equal(r.blockedMax, T.blockedTicks, name + ' sets the blocked time right after the hit');
    assert.ok(r.spent, name + ' spends the shot');
  }
  for (const [name, inputs] of [['overhead, standing under it', i => ({ up: true, throw: i === 0 })],
    ['overhead, from a jump under it', i => ({ jump: true, up: true, throw: i + 1 === 12 })]]) {
    const r = shoot(30, inputs);
    assert.equal(r.m.hp, 20, name + ' is blocked');
    assert.ok(r.cues.includes('debris-stone') && !r.cues.includes('hit-censer') && r.spent, name);
  }
  const spear = shoot(600, jumpThrow(12), { weapon: 'spear' });
  assert.equal(spear.m.hp, 19, 'the spear from 600 px');
  assert.ok(spear.cues.includes('hit-censer') && spear.spent);
  for (const phase of ['sleep', 'intro']) {
    const r = shoot(phase === 'sleep' ? 700 : 200, jumpThrow(12), { phase, weapon: phase === 'sleep' ? 'spear' : 'knife' });
    assert.equal(r.m.hp, 20, phase + ' blocks');
    assert.ok(r.cues.includes('debris-stone') && !r.cues.includes('hit-censer'), phase);
  }
});

test('counters: hit 5 staggers for 30 ticks and cancels a windup; hit 10 staggers and starts phase two; hit 20 starts dying', () => {
  const s = world({}, HOME - 300), m = awake(warden(s), 'slam');
  m.phaseTicks = 10;
  for (let i = 0; i < 4; i++) W.hurt(s, m, weakShot(m));
  assert.deepEqual([m.phase, m.hp, m.hits, m.hurtTicks], ['slam', 16, 4, 12]);
  W.hurt(s, m, weakShot(m));
  assert.deepEqual([m.phase, m.hp, m.hits], ['stagger', 15, 5]);
  const runs = phases(s, 31);
  assert.deepEqual(runs, [['stagger', 29], ['idle', 2]]);
  assert.equal(m.waves.length, 0, 'the windup was cancelled');
  for (let i = 0; i < 4; i++) W.hurt(s, m, weakShot(m));
  assert.equal(m.phase, 'idle');
  W.hurt(s, m, weakShot(m));
  assert.deepEqual([m.phase, m.hp], ['stagger', 10]);
  for (let i = 0; i < 30; i++) look(s);
  assert.deepEqual([m.phase, m.cycle, m.bats.length], ['idle', 1, 2], 'phase two begins with a summon');
  for (let i = 0; i < 9; i++) W.hurt(s, m, weakShot(m));
  assert.equal(m.hp, 1);
  s.events.length = 0;
  W.hurt(s, m, weakShot(m));
  assert.deepEqual([m.phase, m.hp, m.hits], ['dying', 0, 20], 'dying, not a stagger');
  assert.ok(has(s, 'break-scarab'));
  assert.deepEqual([m.waves, m.shards, m.bats], [[], [], []], 'lists emptied');
  let ticks = 0;
  while (m.phase === 'dying' && ticks < 400) { look(s); ticks++; }
  assert.equal(ticks, 180);
  assert.equal(m.phase, 'dead');
  assert.ok(has(s, 'blast-grenade'));
});

test('boxes: the hit box is the 100 x 240 body in every phase before dying, then none', () => {
  const s = world(), m = warden(s);
  const box = { x1: HOME - 50, y1: FLOOR - 240, x2: HOME + 50, y2: FLOOR };
  for (const phase of ['sleep', 'intro', 'idle', 'slam', 'shards', 'stagger']) assert.deepEqual(W.hitBox({ ...m, phase }), box, phase);
  for (const phase of ['dying', 'dead']) assert.equal(W.hitBox({ ...m, phase }), null, phase);
});

test('contact: the body before dying; waves, shards and bats as their heights say; nothing in dying and dead', () => {
  const at = (phase, x, y = FLOOR, flags = {}, extra = {}) => {
    const s = world({}, x); stand(s, x, y);
    Object.assign(s.player, flags);
    const m = Object.assign(warden(s), { phase }, extra);
    return W.contact(s, m);
  };
  for (const phase of ['sleep', 'intro', 'idle', 'slam', 'shards', 'stagger']) {
    assert.equal(at(phase, HOME - 59), true, phase + ': touching the body');
    assert.equal(at(phase, HOME - 61), false, phase + ': beside it');
  }
  for (const phase of ['dying', 'dead']) assert.equal(at(phase, HOME - 30), false, phase);
  const wave = { waves: [{ x: 500, y: FLOOR, dir: -1, gone: 30 }] };
  assert.equal(at('idle', 500, FLOOR, {}, wave), true, 'a wave catches a standing courier');
  assert.equal(at('idle', 500, FLOOR - 26, {}, wave), false, 'not one 26 px up');
  // A jump held 4 ticks is 36.9 px up after 4 ticks.
  assert.equal(at('idle', 500, FLOOR - 36.9, {}, wave), false, 'not one in a jump held 4 ticks');
  const shard = { shards: [{ x: 500, y: FLOOR - 30, vx: -3.75, vy: 5 }] };
  assert.equal(at('idle', 510, FLOOR, {}, shard), true, 'a shard');
  assert.equal(at('idle', 530, FLOOR, {}, shard), false);
  const lowBat = { bats: [{ x: 500, y: FLOOR - 50, dir: 1, wait: 0, gone: 100 }] };
  const crouch = { crouched: true, bodyHeight: 39 };
  assert.equal(at('idle', 500, FLOOR, {}, lowBat), true, 'the low bat catches a standing courier');
  assert.equal(at('idle', 500, FLOOR, crouch, lowBat), false, 'not a crouched one');
  const highBat = { bats: [{ x: 500, y: FLOOR - 95, dir: 1, wait: 0, gone: 100 }] };
  assert.equal(at('idle', 500, FLOOR, {}, highBat), false, 'the high bat passes over a standing courier');
  assert.equal(at('idle', 500, FLOOR - 40, {}, highBat), true, 'and catches a jumping one');
  const waiting = { bats: [{ x: 500, y: FLOOR - 50, dir: 1, wait: 10, gone: 0 }] };
  assert.equal(at('idle', 500, FLOOR, {}, waiting), false, 'a bat that has not left yet');
  assert.equal(at('dying', 500, FLOOR, {}, { ...wave }), false, 'nothing in dying');
});

// ---- the finish bell ----
test('the finish bell: locked while it lives or dies, also in god mode; open on the first tick of dead; locked again after a respawn', () => {
  const s = world({}, 1550);
  s.god = true;
  const ids = () => s.compiled.bells.map(b => b.id);
  let before = s.compiled.bells;
  const step = (input = {}) => {
    const was = JSON.stringify(before);
    game.step(s, input);
    if (JSON.stringify(s.compiled.bells) !== was) assert.notEqual(s.compiled.bells, before, 'a changed list is a new array');
    before = s.compiled.bells;
  };
  step();
  assert.deepEqual(ids(), []);
  const m = warden(s);
  assert.deepEqual(m.bells, [bellAt(1500)]);
  assert.notEqual(m.bells[0], s.level.entities.find(e => e.id === 'bell'), 'plain copies');
  for (let i = 0; i < 100; i++) { stand(s, 1550); step(); assert.equal(s.finished, false); }
  for (let i = 0; i < 19; i++) W.hurt(s, m, weakShot(m));
  W.hurt(s, m, weakShot(m));
  assert.equal(m.phase, 'dying');
  let ticks = 0;
  while (!s.finished && ticks < 400) {
    stand(s, 1550); step(); ticks++;
    if (m.phase === 'dying') assert.equal(s.finished, false, 'not while it dies');
  }
  assert.equal(m.phase, 'dead');
  assert.equal(ticks, 180, 'finished on the first tick of dead');
  assert.deepEqual(ids(), ['bell']);
  assert.deepEqual(m.bells, []);
  // A respawn after its death: a fresh Warden, and the bell is locked again.
  s.finished = false;
  s.player.y = 700;
  step();
  assert.equal(s.retries, 1);
  const fresh = warden(s);
  assert.deepEqual([fresh.phase, fresh.hp, fresh.waves, fresh.shards, fresh.bats], ['sleep', 20, [], [], []]);
  step();
  assert.deepEqual(ids(), []);
  // Bells west of it always count.
  const w = world({ entities: [wardenAt(), bellAt(1500), bellAt(500, 'west-bell')] }, 520);
  w.god = true;
  game.step(w, {});
  assert.equal(w.finished, true);
});

// ---- the bot ----
// A written-down policy: walk in to about 250 px, jump and throw on the rise and on the fall, hold a jump over a wave, step into a
// gap between shards, crouch for the low bat, stand for the high one, and walk to the bell once it has fallen.
function bot(s) {
  const p = s.player, m = warden(s), keys = {};
  if (!m || m.phase === 'dying' || m.phase === 'dead') return { right: true };
  const side = Math.sign(m.x - p.x) || 1, d = (m.x - p.x) * side, toward = side > 0 ? 'right' : 'left', away = side > 0 ? 'left' : 'right';
  const two = m.hp <= T.phaseTwoAt, tk = n => (two ? Math.round(n * T.phaseTwoFactor) : n);
  const h = m.homeY - p.y, half = s.level.bodyHalfWidth;
  // When will a wave reach him (its box within reach of his), in ticks from now?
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
  // Where to stand: about 250 px, in the gap at 190 px while shards come.
  // It steps in short pulses (every second tick when far off, every fourth when near), so a late decision cannot overshoot far.
  const want = shards ? 192 : 250, off = d - want, pace = Math.abs(off) > 30 ? s.ticks % 2 === 0 : s.ticks % 4 === 0;
  if (pace && off < -8) keys[away] = true; else if (pace && off > 8) keys[toward] = true;
  // The bats: crouch for the low one when it is near, never jump while one is out.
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
// Plays `policy` with every decision applied `delay` ticks late; returns the ticks it took and the counted hits per jump.
function fight(s, policy, { delay = 0, max = 6000 } = {}) {
  const queue = Array.from({ length: delay }, () => ({}));
  let ticks = 0, jumps = 0, wasGrounded = true;
  while (!s.finished && ticks < max) {
    queue.push(policy(s));
    game.step(s, queue.shift());
    ticks++;
    if (wasGrounded && !s.player.grounded) jumps++;
    wasGrounded = s.player.grounded;
  }
  return { ticks, jumps };
}
test('the bot wins from 800 px west with god mode off, also with its decisions 6 ticks late; standing still is caught', () => {
  for (const delay of [0, 6]) {
    const s = world();
    stand(s, HOME - 800);
    const r = fight(s, bot, { delay });
    assert.equal(s.retries, 0, 'delay ' + delay + ': no respawn');
    assert.ok(s.finished, 'delay ' + delay + ': the bell rang after ' + r.ticks + ' ticks');
    assert.equal(warden(s).phase, 'dead');
  }
  const still = world({}, HOME - 300);
  for (let i = 0; i < 600 && !still.retries; i++) game.step(still, {});
  assert.ok(still.retries > 0, 'a courier who only stands is caught');
});

// ---- plain data ----
test('plain data: after 600 mixed ticks it equals its JSON round trip, and a structuredClone stepped alongside stays equal', () => {
  const s = world({}, HOME - 300);
  s.god = true;
  warden(s).hp = 11;
  const twin = structuredClone(s);
  const seen = new Set();
  for (let i = 0; i < 600; i++) {
    const keys = bot(s);
    game.step(s, keys); game.step(twin, keys);
    const m = warden(s);
    seen.add(m.phase);
    if (m.bats.length) seen.add('bats');
    assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
    assert.deepEqual(warden(twin), m);
  }
  assert.ok(['idle', 'slam', 'shards', 'bats'].every(k => seen.has(k)), 'mixed: ' + [...seen]);
  s.god = false;
  s.player.y = 700;
  game.step(s, {});
  const m = warden(s);
  assert.deepEqual([m.phase, m.hp, m.waves, m.shards, m.bats, m.attack, m.cycle, m.hits], ['sleep', 20, [], [], [], 0, 0, 0]);
});

// ---- level check ----
test('check: no stone under it, stone in its body, a short stone, no bell east of it; nothing on the test floor', () => {
  const codes = (opts, entity = wardenAt()) => W.check(arena(opts), entity, {}).map(f => [f.code, f.severity]);
  assert.deepEqual(codes({}), []);
  assert.deepEqual(codes({}, wardenAt({ y: 300 })).map(c => c[0]).includes('no-ground'), true);
  assert.deepEqual(codes({}, wardenAt({ y: 300 })).find(c => c[0] === 'no-ground')[1], 'warn');
  const inStone = codes({ parts: [block('lintel', 980, 1100, 250, 300)] });
  assert.deepEqual(inStone, [['in-stone', 'warn']]);
  assert.deepEqual(codes({ floor: [700, 1250] }), [['short-stone', 'info']]);
  assert.deepEqual(codes({ entities: [wardenAt(), bellAt(900)] }), [['no-bell-east', 'info']]);
  const f = W.check(arena({ floor: [700, 1250] }), wardenAt(), {})[0];
  assert.deepEqual([f.entity, f.x, f.y, typeof f.message], ['w', HOME, FLOOR, 'string']);
});

// ---- drawing: a recording stub of the drawing context, in a box that has the art kit ----
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const demoDir = path.resolve(__dirname, '../../demos/vesper-lines');
function artBox() {
  const box = vm.createContext({});
  for (const file of ['scenery.js', 'cast.js', 'action.js', 'scene.js', 'level-data.js', 'monsters.js', 'play.js', 'play-art.js']) {
    vm.runInContext(fs.readFileSync(path.join(demoDir, file), 'utf8'), box, { filename: file });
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
const spread = ops => {
  const xs = [], ys = [];
  for (const { kind, args } of ops) for (const [x, y] of (kind === 'disc' ? [[args[0], args[1]]] : args[0])) { xs.push(x); ys.push(y); }
  return { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
};
// Plain JSON data: objects, arrays, strings, booleans, null and finite numbers only (the box is another realm, so no deepEqual).
const isPlain = v => v === null || ['string', 'boolean'].includes(typeof v) || (typeof v === 'number' && Number.isFinite(v)) ||
  (typeof v === 'object' && (Array.isArray(v) ? v.every(isPlain) : Object.values(v).every(isPlain)));
function drawer() {
  const box = artBox();
  const card = box.VesperMonsters.warden;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(arena())) });
  const m = s.monsters.find(q => q.card === 'warden');
  const CAM = 700;
  // Every draw leaves the instance exactly as it was (and still plain JSON): compared directly before and after the call.
  const draw = (mutate = {}, cam = CAM, t = 2.1) => {
    Object.assign(m, mutate);
    const before = JSON.stringify(m), r = recorder();
    card.draw(r.d, m, cam, t);
    assert.equal(JSON.stringify(m), before, 'draw does not change the instance');
    assert.ok(isPlain(m), 'and it is still plain JSON data');
    return r.ops;
  };
  return { card, m, s, draw, CAM };
}
// The bar is the one 100 x 6 px box in the drawing (the track).
const hasBar = ops => ops.some(({ kind, args }) => {
  if (kind !== 'poly') return false;
  const b = spread([{ kind, args }]);
  return Math.abs(b.x2 - b.x1 - 100) < 0.01 && Math.abs(b.y2 - b.y1 - 6) < 0.01;
});

test('draw: every phase, hurt and blocked, with full lists, finite, inside the camera and nothing far outside', () => {
  const { card, m, draw, CAM } = drawer();
  const t = card.tuning;
  const idle = draw({ phase: 'idle', phaseTicks: 3 });
  assert.ok(idle.length >= 20, 'something is drawn');
  const b = spread(idle);
  assert.ok(b.x1 >= m.x - CAM - 130 && b.x2 <= m.x - CAM + 130 && b.y1 >= m.y - 310 && b.y2 <= m.y + 12, 'close to the body: ' + JSON.stringify(b));
  assert.equal(draw({}, 3700).length, 0, 'far off screen');
  assert.equal(draw({}, -3700).length, 0, 'far off screen on the other side');
  m.waves = [{ x: m.x + 200, y: m.y, dir: 1, gone: 90 }, { x: m.x - 200, y: m.y, dir: -1, gone: 90 }];
  m.shards = [{ x: m.x - 100, y: m.y - 150, vx: -3.75, vy: -4 }, { x: m.x - 190, y: m.y - 100, vx: -6.25, vy: 2 }];
  m.bats = [{ x: m.x - 300, y: m.y - 50, dir: 1, wait: 0, gone: 10 }, { x: m.x - 400, y: m.y - 95, dir: 1, wait: 12, gone: 0 }];
  m.bells = [{ id: 'bell', type: 'bell', x: m.x + 500, y: m.y }];
  const listed = draw({ phase: 'idle' });
  assert.ok(listed.length > idle.length, 'waves, shards, bats and the bound bell are drawn too');
  for (const phase of ['sleep', 'intro', 'idle', 'slam', 'shards', 'stagger', 'dying', 'dead']) {
    const ticks = { sleep: [0], intro: [0, 30, t.introTicks - 1], idle: [0, 25, 49], slam: [0, 20, 39, 40, 44, 55, 69], shards: [0, 15, 29, 30, 40, 59], stagger: [0, 10, 29], dying: [0, 90, 179], dead: [0] }[phase];
    for (const phaseTicks of ticks) for (const face of [1, -1]) for (const hp of [20, 15, 10, 5, 1]) for (const extra of [{}, { hurtTicks: 7 }, { blocked: 5 }, { vx: 1.25 }]) {
      const ops = draw({ phase, phaseTicks, face, hp: phase === 'dying' || phase === 'dead' ? 0 : hp, hurtTicks: 0, blocked: 0, vx: 0, cycle: 2, ...extra });
      assert.ok(ops.length > 0, phase + ' draws');
    }
  }
  draw({ phase: 'idle', phaseTicks: 4, hp: 8, cycle: 2, bats: [], waves: [], shards: [] });
  draw({ phase: 'slam', phaseTicks: 50, hp: 8, cycle: 2 });
  draw({ phase: 'stagger', phaseTicks: 12, hp: 10, cycle: 0 });
});

test('draw: the bar is there from intro to dying and not in sleep or dead; it follows the hit points', () => {
  const { m, draw } = drawer();
  const base = { phaseTicks: 5, hp: 20, hurtTicks: 0, blocked: 0 };
  for (const phase of ['intro', 'idle', 'slam', 'shards', 'stagger', 'dying']) assert.equal(hasBar(draw({ ...base, phase })), true, phase + ' has the bar');
  for (const phase of ['sleep', 'dead']) assert.equal(hasBar(draw({ ...base, phase })), false, phase + ' has no bar');
  const full = JSON.stringify(draw({ ...base, phase: 'idle', hp: 20 })), half = JSON.stringify(draw({ ...base, phase: 'idle', hp: 10 }));
  assert.notEqual(full, half, 'the filled part of the bar shrinks with the hit points');
  assert.ok(m.hp > 0);
});

test('draw: the bound bell comes from m.bells before dead; in dead there is no bell of its own, only the wreck', () => {
  const { m, draw } = drawer();
  const bell = { id: 'bell', type: 'bell', x: m.x + 500, y: m.y };
  for (const phase of ['sleep', 'intro', 'idle', 'slam', 'shards', 'stagger', 'dying']) {
    const without = draw({ phase, phaseTicks: 5, bells: [], hp: phase === 'dying' ? 0 : 20 });
    const withBell = draw({ phase, phaseTicks: 5, bells: [bell], hp: phase === 'dying' ? 0 : 20 });
    assert.ok(withBell.length > without.length + 8, phase + ': the locked bell is drawn');
    const far = spread(withBell);
    assert.ok(far.x2 > m.x - 700 + 440, 'near the bell');
  }
  const wreck = draw({ phase: 'dead', phaseTicks: 0, bells: [], hp: 0 });
  assert.ok(wreck.length > 0, 'the broken bell lies on the floor');
  const b = spread(wreck);
  assert.ok(b.x1 > m.x - 700 - 90 && b.x2 < m.x - 700 + 90 && b.y1 > m.y - 60 && b.y2 <= m.y + 12, 'low and near the body: ' + JSON.stringify(b));
  assert.equal(JSON.stringify(draw({ phase: 'dead', phaseTicks: 0, bells: [bell], hp: 0 })), JSON.stringify(wreck), 'no bell of its own in dead');
});

test('draw: more crack strokes at hp 5 than at hp 15, and none at full health', () => {
  const { draw } = drawer();
  const at = hp => draw({ phase: 'idle', phaseTicks: 3, hp, hurtTicks: 0, blocked: 0 }).length;
  assert.ok(at(15) > at(20), 'the first crack at 15');
  assert.ok(at(10) > at(15), 'a second step at 10');
  assert.ok(at(5) > at(10), 'a third step at 5');
  assert.ok(at(5) > at(15) + 1, 'more strokes at 5 than at 15');
});

test('draw: the tells can be read from the picture alone (arms up before the slam, bell tilted before the shards, ring before a summon)', () => {
  const { m, draw } = drawer();
  const pose = (phase, phaseTicks, rest = {}) => JSON.stringify(draw({ phase, phaseTicks, hp: 20, hurtTicks: 0, blocked: 0, cycle: 1, vx: 0, ...rest }));
  const top = (phase, phaseTicks, rest = {}) => spread(draw({ phase, phaseTicks, hp: 20, hurtTicks: 0, blocked: 0, cycle: 1, vx: 0, ...rest })).y1;
  assert.ok(top('slam', 39) < top('slam', 0) - 25, 'the arms rise above the head over the windup');
  assert.ok(top('slam', 55) > top('slam', 39) + 20, 'and come down after the impact');
  assert.notEqual(pose('shards', 0), pose('shards', 29), 'the bell tilts back over the shard windup');
  assert.notEqual(pose('shards', 29), pose('shards', 36), 'and snaps forward at the release');
  assert.notEqual(pose('idle', 3), pose('slam', 20), 'an idle giant and a winding-up one differ');
  assert.notEqual(pose('idle', 3), pose('shards', 20), 'idle and shard windup differ');
  assert.notEqual(pose('slam', 0, { hp: 8 }), pose('slam', 0, { hp: 11 }), 'phase two glows red');
  // A summon is coming when phase two's recover or stagger ends in an idle that calls the bats: a ring gathers.
  const ring = (rest) => draw({ phase: 'slam', phaseTicks: 52, hp: 8, hurtTicks: 0, blocked: 0, vx: 0, ...rest }).length;
  assert.ok(ring({ cycle: 2 }) > ring({ cycle: 3 }), 'a ring of light gathers when the next idle will summon');
  const burst = rest => draw({ phase: 'idle', phaseTicks: 4, hp: 8, hurtTicks: 0, blocked: 0, vx: 0, cycle: 1, ...rest }).length;
  assert.ok(burst({ bats: [{ x: m.x + 300, y: m.y - 50, dir: -1, wait: 0, gone: 0 }] }) > burst({ bats: [] }), 'the ring bursts when the bats are called');
  assert.notEqual(pose('stagger', 3, { hp: 15 }), pose('stagger', 20, { hp: 15 }), 'the stagger moves');
  assert.notEqual(pose('idle', 3, { hurtTicks: 0 }), pose('idle', 3, { hurtTicks: 8 }), 'a counted hit flashes');
  assert.notEqual(pose('idle', 3, { blocked: 0 }), pose('idle', 3, { blocked: 6 }), 'a blocked hit throws sparks');
  assert.equal(pose('slam', 20), pose('slam', 20), 'a function of the state');
  // `t` is the only input that varies besides the instance: the same state at other t values is still finite (the recorder asserts it) and drawn.
  for (const t of [0, 0.37, 2.1, 59.9, 1e4]) {
    for (const phase of ['sleep', 'intro', 'idle', 'slam', 'shards', 'stagger', 'dying', 'dead']) {
      assert.ok(draw({ phase, phaseTicks: 7, hp: phase === 'dying' || phase === 'dead' ? 0 : 8, cycle: 2, bats: [{ x: m.x + 300, y: m.y - 50, dir: -1, wait: 0, gone: 30 }] }, 700, t).length > 0, phase + ' at t=' + t);
    }
  }
  assert.equal(JSON.stringify(draw({ phase: 'idle', phaseTicks: 3, bats: [] }, 700, 5)), JSON.stringify(draw({ phase: 'idle', phaseTicks: 3, bats: [] }, 700, 5)), 'the same state at the same t is the same picture');
});

test('draw: the ring of light before a summon shows exactly when the next idle starts a summon', () => {
  const { card, m, s, draw } = drawer();
  const t = card.tuning;
  // Closed 24-gon beams: the light in the chest is always one; the gathering ring adds two.
  const rings = ops => ops.filter(o => o.kind === 'beam' && o.args[0].length === 25).length - 1;
  // The last tick of the recover of a phase-two attack: the next card step enters idle (a summon when the card says so).
  const last = Math.round(t.slamWindup * t.phaseTwoFactor) + Math.round(t.slamRecover * t.phaseTwoFactor) - 1;
  for (const [phase, ticks] of [['slam', last], ['stagger', t.staggerTicks - 1]]) for (const cycle of [0, 1, 2, 3, 4, 5]) {
    Object.assign(m, { phase, phaseTicks: ticks, hp: 8, cycle, bats: [], waves: [], shards: [], bells: [], hurtTicks: 0, blocked: 0 });
    const ringed = rings(draw()) > 0;
    card.step(s, m);
    assert.equal(m.phase, 'idle', 'it went on to idle');
    assert.equal(ringed, m.bats.length > 0, phase + ', cycle ' + cycle + ': the ring shows iff the idle summoned');
  }
  // Phase one never summons and never shows the ring.
  Object.assign(m, { phase: 'slam', phaseTicks: 60, hp: 14, cycle: 0, bats: [] });
  assert.equal(rings(draw()), 0);
});
