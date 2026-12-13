// The Guardian card: a heavy walker that patrols near its home, turns at walls, ledges and its leash, never wakes and
// never chases; six hits; touch hurts.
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
const card = globalThis.VesperMonsters.guardian;
const T = card?.tuning;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const guardian = (extra = {}) => ({ id: 'g1', type: 'guardian', x: 1000, y: 409, face: 1, ...extra });
function yard({ entities = [guardian()], parts = [], floor = [0, 2000] } = {}) {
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

test('the card has an id, a ground placement, a text and frozen tuning', () => {
  assert.ok(card, 'VesperMonsters.guardian exists');
  assert.equal(card.id, 'guardian');
  assert.equal(card.placement, 'ground');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.ok(Object.isFrozen(card.tuning));
  assert.deepEqual([T.width, T.height, T.hp, T.speed, T.leash], [35, 70, 6, 1.25, 160]);
  const keys = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
  assert.ok(keys.includes('guardian'));
  assert.equal(keys.at(-1), 'gargoyle', 'the gargoyle stays last');
});

test('a new guardian stands at its place as plain data with a hit box of its size', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.deepEqual([m.card, m.hp, m.x, m.y, m.homeX, m.face], ['guardian', T.hp, 1000, 409, 1000, 1]);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
  const b = card.hitBox(m);
  assert.deepEqual([b.x2 - b.x1, b.y2 - b.y1, (b.x1 + b.x2) / 2, b.y2], [T.width, T.height, 1000, 409]);
});

test('it walks at its speed, never wakes and never chases the courier', () => {
  const s = game.create({ level: yard() });
  stand(s, 1030);
  const x0 = first(s).x;
  game.step(s, idle);
  assert.equal(first(s).x - x0, T.speed);
  s.god = true;
  // The courier stands on one side for a long time; it keeps to its patrol and does not come to him.
  stand(s, 1900);
  let far = 0;
  run(s, 600, idle, t => { stand(t, 1900); far = Math.max(far, Math.abs(first(t).x - 1000)); });
  assert.ok(far <= T.leash + T.speed, 'stays within the leash: ' + far);
  assert.ok(!s.events.some(e => e.id === 'enemy-wake'));
});

test('it turns at 160 px from home, at the tick it gets there', () => {
  const s = game.create({ level: yard() });
  s.god = true;
  const faces = [];
  run(s, 400, idle, t => { stand(t, 100); faces.push([first(t).x, first(t).face]); });
  const turn = faces.findIndex(([, f]) => f === -1);
  assert.ok(turn > 0, 'it turned');
  const x = faces[turn - 1][0];
  assert.ok(x >= 1000 + T.leash - T.speed - 1e-9 && x <= 1000 + T.leash + T.speed, 'at the leash: ' + x);
  const ticksOut = Math.round(T.leash / T.speed);
  assert.ok(Math.abs(turn - ticksOut) <= 1, `after about ${ticksOut} ticks: ${turn}`);
  const lows = faces.map(f => f[0]);
  assert.ok(Math.min(...lows) >= 1000 - T.leash - T.speed - 1e-9 && Math.min(...lows) <= 1000 - T.leash + T.speed, 'and back on the other side');
});

test('it turns at a wall', () => {
  const level = yard({ parts: [block('wall', 1080, 1200, 309, 435)] });
  const s = game.create({ level });
  s.god = true;
  run(s, 200, idle, t => stand(t, 100));
  const m = first(s);
  assert.ok(m.x <= 1080 - T.width / 2 + 1e-9 && m.x > 1080 - T.width / 2 - 2 * T.leash, 'never inside the wall: ' + m.x);
  // It turned at the wall, before the leash would have turned it (leash 160 > 80 - 17.5).
  const w = game.create({ level });
  w.god = true;
  const faces = new Set();
  let maxX = 0;
  run(w, 150, idle, t => { stand(t, 100); maxX = Math.max(maxX, first(t).x); faces.add(first(t).face); });
  assert.ok(faces.has(-1));
  assert.ok(maxX <= 1080 - T.width / 2 + 1e-9, 'stopped at the wall: ' + maxX);
});

test('it turns at a ledge instead of walking off', () => {
  const level = yard({ floor: [900, 1100] });
  const s = game.create({ level });
  s.god = true;
  let lowest = 0;
  run(s, 600, idle, t => { stand(t, 100); lowest = Math.max(lowest, first(t).y); });
  assert.equal(lowest, 409, 'never left the floor');
  const m = first(s);
  assert.ok(m.x - T.width / 2 >= 900 - 1 && m.x + T.width / 2 <= 1100 + 1, 'stays on the stretch: ' + m.x);
});

test('six hits put it out, a hit shows, and a struck guardian keeps walking', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  for (let i = 1; i <= 5; i++) {
    card.hurt(s, m, { x: m.x, y: m.y - 30 });
    assert.equal(m.hp, T.hp - i);
    assert.ok(m.hurtTicks > 0);
    assert.ok(card.hitBox(m), 'still hittable in state ' + i);
  }
  assert.ok(s.events.some(e => e.id === 'hit-censer'));
  card.hurt(s, m, { x: m.x, y: m.y - 30 });
  assert.equal(m.hp, 0);
  assert.equal(m.deadTicks, T.deathTicks);
  assert.equal(card.hitBox(m), null, 'nothing to strike once down');
  assert.ok(s.events.some(e => e.id === 'break-scarab'));
  const at = m.x;
  run(s, T.deathTicks + 5);
  assert.equal(m.deadTicks, 0);
  assert.equal(m.x, at, 'a defeated guardian stays put');
});

test('knives strike it through the game: six knife hits defeat it', () => {
  const level = yard({ entities: [guardian({ x: 700 })] });
  const s = game.create({ level });
  let hits = 0;
  stand(s, 400);
  s.player.face = 1;
  for (let i = 0; i < 1800 && first(s).hp > 0; i++) {
    stand(s, 400); first(s).x = 700; first(s).vx = 0;
    game.step(s, { throw: i % 40 === 0 });
    hits = T.hp - first(s).hp;
  }
  assert.equal(first(s).hp, 0, 'defeated after ' + hits + ' hits');
});

test('touch hurts in every state while it stands, not after it is down; a courier above or beside it is clear', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  stand(s, m.x + 20);
  assert.equal(card.contact(s, m), true, 'alive and touching');
  stand(s, m.x + 20 + T.width / 2 + s.level.bodyHalfWidth);
  assert.equal(card.contact(s, m), false, 'just clear beside it');
  stand(s, m.x, m.y - T.height - 1);
  assert.equal(card.contact(s, m), false, 'over its head');
  m.hurtTicks = 10; stand(s, m.x);
  assert.equal(card.contact(s, m), true, 'a struck guardian still hurts');
  m.hp = 0; m.deadTicks = 20;
  assert.equal(card.contact(s, m), false, 'a defeated one does not');
  const t = game.create({ level: yard() });
  stand(t, first(t).x + 5);
  game.step(t, idle);
  assert.ok(t.events.some(e => e.id === 'hit-censer'), 'a respawn cue came with the touch');
});

test('it is deterministic: two runs give the same trace', () => {
  const a = game.create({ level: yard() }), b = game.create({ level: yard() });
  a.god = b.god = true;
  assert.deepEqual(trace(a, 500), trace(b, 500));
});

test('a JSON round trip of the state mid-patrol continues identically', () => {
  const a = game.create({ level: yard() });
  a.god = true;
  run(a, 137);
  const b = JSON.parse(JSON.stringify(a));
  assert.deepEqual(trace(a, 300), trace(b, 300));
});

test('it is back at its place after the courier respawns', () => {
  const s = game.create({ level: yard() });
  stand(s, 1200);
  run(s, 60);
  assert.notEqual(first(s).x, 1000);
  first(s).hp = 2;
  stand(s, 1200); s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  const m = first(s);
  assert.deepEqual([m.x, m.y, m.hp, m.face, m.hurtTicks], [1000, 409, T.hp, 1, 0]);
});

test('an unchanged guardian keeps its instance through rebuild, an edited one starts again', () => {
  const s = game.create({ level: yard() });
  stand(s, 100);
  run(s, 50);
  const before = first(s);
  game.rebuild(s);
  assert.equal(first(s), before, 'same object');
  s.level = yard({ entities: [guardian({ x: 1010 })] });
  game.rebuild(s);
  assert.notEqual(first(s), before);
  assert.equal(first(s).x, 1010);
});

test('the check warns when its patrol is shorter than its own width, and is quiet otherwise', () => {
  const okLevel = yard();
  assert.deepEqual(card.check(okLevel, guardian()), []);
  const tight = yard({ floor: [990, 1020] });
  const warned = card.check(tight, guardian());
  assert.equal(warned.length, 1);
  assert.equal(warned[0].entity, 'g1');
  const none = yard({ entities: [guardian({ y: 300 })] });
  assert.equal(card.check(none, guardian({ y: 300 })).length, 1, 'off any stone it cannot move either');
  // Through the builder's level check.
  const level = yard({ floor: [990, 1020], entities: [guardian()] });
  const found = B.checkLevel(level).filter(w => w.id?.includes('g1') || /guardian/i.test(w.message ?? ''));
  assert.ok(found.length >= 1, 'the level check lists it');
});

test('the builder outlines it through its hit box', () => {
  const level = yard({ entities: [guardian()] });
  const box = B.boundsOf(level, 'g1');
  assert.deepEqual([box.x1, box.y1, box.x2, box.y2], [1000 - T.width / 2, 409 - T.height, 1000 + T.width / 2, 409]);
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

test('it draws on screen, nothing off screen, a burst when down, and the badge drawing is in the art kit', () => {
  const box = artBox();
  const c = box.VesperMonsters.guardian;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const on = recorder();
  c.draw(on.d, m, 700, 2.1);
  assert.ok(on.ops.length >= 10 && on.ops.some(o => o.kind === 'poly') && on.ops.some(o => o.kind === 'beam'));
  const off = recorder();
  c.draw(off.d, m, 700 + 3000, 2.1);
  assert.equal(off.ops.length, 0);
  m.hurtTicks = 9;
  const hurt = recorder();
  c.draw(hurt.d, m, 700, 2.1);
  assert.notDeepEqual(hurt.ops, on.ops, 'a struck guardian looks different');
  m.hp = 0; m.deadTicks = 20;
  const burst = recorder();
  c.draw(burst.d, m, 700, 2.1);
  assert.ok(burst.ops.length > 0);
  m.deadTicks = 0;
  const gone = recorder();
  c.draw(gone.d, m, 700, 2.1);
  assert.equal(gone.ops.length, 0);
  assert.equal(typeof box.VesperPlayArt.kit.pilgrimBadge, 'function');
  const badge = recorder();
  box.VesperPlayArt.kit.pilgrimBadge(badge.d, 100, 200);
  assert.ok(badge.ops.length > 0);
});
