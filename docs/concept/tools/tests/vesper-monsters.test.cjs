// Entities are lists in the level and monsters are cards in a registry. A small level with three
// candles, two lanterns and two bells exercises the card, the formation and the pickups.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game = globalThis.VesperPlay;
const crossing = globalThis.VesperLevels.crossing;
const { VesperMonsters: cards, VesperFormations: formations } = globalThis;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
// One long floor with a low wall on it. The candles stand on the floor, the wall is solid for them.
// The lanterns are listed out of order on purpose: play order follows x, not the list.
function yard() {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', 0, 2000, 409), ground('wall', 700, 760, 349), ground('toad-span', 2100, 2500, 389)];
  level.entities = [
    { id: 'c1', type: 'candle', x: 550, y: 409, face: 1 },
    { id: 'c2', type: 'candle', x: 1000, y: 409, face: -1 },
    { id: 'c3', type: 'candle', x: 1500, y: 409, face: 1, min: 1450, max: 1550 },
    { id: 'l2', type: 'lantern', x: 1800, y: 409 },
    { id: 'l1', type: 'lantern', x: 300, y: 409, span: 'floor' },
    { id: 'far', type: 'bell', x: 1950, y: 409 },
    { id: 'near', type: 'bell', x: 1850, y: 409 },
  ];
  level.belfry.lantern = 'l2';
  return level;
}
const idle = {};
// `input` is one input object or a function of the tick number; `each` sees the state after every tick.
function run(s, ticks, input = idle, each = () => {}) {
  for (let i = 0; i < ticks; ++i) { game.step(s, typeof input === 'function' ? input(i) : input); each(s, i); }
  return s;
}
const place = (s, x) => Object.assign(s.player, { x, y: 409, grounded: true, vy: 0 });
const byId = (s, id) => s.monsters.find(m => m.id === id);

test('the crossing lists its candle, lanterns, badges and bell as entities', () => {
  assert.deepEqual(crossing.entities.map(e => e.type).sort(), ['badge', 'bell', 'candle', 'lantern', 'lantern']);
  const c = game.compile(crossing);
  assert.deepEqual(c.lanterns.map(l => l.id), ['lantern-raised', 'lantern-belfry']);
  assert.deepEqual(c.badges.map(b => b.id).sort(), ['niche-badge', 'ringer-token'], 'the niche badge lives inside the niche');
  assert.equal(c.bells.length, 1);
  assert.equal(c.monsters.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(crossing)), crossing);
});

test('every candle patrols its own stretch and turns at its ends and at walls', () => {
  const s = game.create({ level: yard() });
  assert.deepEqual(s.monsters.map(m => m.id), ['c1', 'c2', 'c3']);
  assert.ok(s.monsters.every(m => m.card === 'candle' && m.hp === 2));
  const seen = Object.fromEntries(s.monsters.map(m => [m.id, { lo: Infinity, hi: -Infinity, turns: 0, face: m.face }]));
  run(s, 60);
  assert.ok(byId(s, 'c1').x > 600 && byId(s, 'c2').x < 950 && byId(s, 'c3').x > 1500, 'each walks the way it faces');
  run(s, 400, idle, () => {
    for (const m of s.monsters) {
      const r = seen[m.id];
      r.lo = Math.min(r.lo, m.x); r.hi = Math.max(r.hi, m.x);
      if (m.face !== r.face) { r.turns++; r.face = m.face; }
    }
  });
  // Without limits a candle keeps one body half-width clear of the wall (700 - 19, 760 + 19).
  assert.equal(seen.c1.hi, 681, 'c1 turns at the wall on its right');
  assert.ok(seen.c1.turns >= 1 && seen.c1.lo >= 19);
  assert.equal(seen.c2.lo, 779, 'c2 turns at the wall on its left');
  assert.ok(seen.c2.turns >= 1);
  // Limits given by the entity win over the ends of the surface.
  assert.equal(seen.c3.lo, 1450);
  assert.equal(seen.c3.hi, 1550);
  assert.ok(seen.c3.turns >= 2);
  assert.equal(s.retries, 0);
});

test('lanterns are ordered by x and the last one reached is where the courier returns', () => {
  const level = yard();
  const s = game.create({ level });
  assert.deepEqual(s.compiled.lanterns.map(l => l.id), ['l1', 'l2']);
  place(s, 250);
  run(s, 15, { right: true });
  assert.equal(s.checkpoint, 1, 'the first lantern in x order');
  s.player.y = level.fallY + 1;
  game.step(s, idle);
  assert.equal(s.retries, 1);
  assert.deepEqual([s.player.x, s.player.y], [300, 409], 'back at the first lantern');

  const t = game.create({ level });
  place(t, 1700);
  const cues = [];
  for (let i = 0; i < 100 && t.checkpoint < 2; ++i) { game.step(t, { right: true }); for (const e of t.events) cues.push(e.id); }
  assert.ok(t.player.x >= 1800 && t.player.x < 1850 && !t.finished);
  assert.equal(t.checkpoint, 2, 'the second lantern is number two even if the first was never lit');
  assert.ok(cues.includes('lantern-lift'));
  t.player.y = level.fallY + 1;
  game.step(t, idle);
  assert.equal(t.retries, 1);
  assert.deepEqual([t.player.x, t.player.y], [1800, 409], 'respawn at the second lantern');
  assert.deepEqual([t.monsters.map(m => m.hp), t.monsters.length], [[2, 2, 2], 3], 'the candles are back');
});

test('a knife meets only the candle in its path', () => {
  const s = game.create({ level: yard() });
  Object.assign(s.player, { x: 900, y: 409, grounded: true, face: 1 });
  const events = [];
  run(s, 45, i => ({ throw: i % 9 === 0 }), () => { for (const e of s.events) events.push(e.id); });
  assert.equal(byId(s, 'c2').hp, 0, 'the second candle was struck twice');
  assert.equal(byId(s, 'c1').hp, 2);
  assert.equal(byId(s, 'c3').hp, 2);
  assert.equal(s.retries, 0);
  assert.ok(events.includes('hit-censer') && events.includes('break-scarab'));
});

test('the first bell rung finishes the run', () => {
  const s = game.create({ level: yard() });
  assert.deepEqual(s.compiled.bells.map(b => b.id), ['near', 'far']);
  place(s, 1700);
  const rung = [];
  run(s, 400, { right: true }, () => { for (const e of s.events) if (e.id === 'bell-greeting') rung.push(e.x); });
  assert.ok(s.finished);
  assert.deepEqual(rung, [1850], 'the nearer bell');
  assert.ok(s.player.x < 1950, 'the courier never reached the far bell');
});

test('a clone of the state steps exactly like the original and holds no functions', () => {
  const s = game.create({ level: yard() });
  Object.assign(s.player, { x: 900, y: 409, grounded: true, face: 1 });
  run(s, 30, i => ({ throw: i % 9 === 0 }));
  const hasFunction = (v, seen = new Set()) => typeof v === 'function' ||
    (v && typeof v === 'object' && !seen.has(v) && (seen.add(v), Object.values(v).some(x => hasFunction(x, seen))));
  assert.equal(hasFunction(s), false, 'cards live in the registry, never on the state');
  const viaStructured = structuredClone(s), viaJson = JSON.parse(JSON.stringify(s));
  const script = i => ({ right: i < 60, throw: i % 9 === 0 });
  for (const state of [s, viaStructured, viaJson]) for (let i = 0; i < 150; ++i) game.step(state, script(i));
  for (const copy of [viaStructured, viaJson]) {
    assert.deepEqual(copy.monsters, s.monsters);
    assert.deepEqual(copy.player, s.player);
    assert.deepEqual([copy.ticks, copy.retries, copy.checkpoint], [s.ticks, s.retries, s.checkpoint]);
    assert.deepEqual(copy.events, s.events);
  }
  assert.ok(s.monsters.some(m => m.hp < 2), 'the run did something to the candles');
});

test('the candle card describes itself and checks its own placement', () => {
  const card = cards.candle;
  assert.equal(card.id, 'candle');
  assert.equal(card.placement, 'ground');
  assert.match(card.label, /^[ -~]+$/);
  assert.match(card.explain, /^[ -~]{20,}$/, 'a plain English explanation');
  for (const fn of ['create', 'step', 'hitBox', 'draw', 'check']) assert.equal(typeof card[fn], 'function', fn);
  const level = yard();
  assert.deepEqual(card.check(level, level.entities[0]), []);
  const floating = { id: 'f', type: 'candle', x: 550, y: 300, face: 1 };
  const [warning] = card.check(level, floating);
  assert.ok(warning && warning.entity === 'f' && warning.x === 550 && warning.y === 300 && warning.message);
  const m = card.create(level.entities[0], level);
  assert.deepEqual(card.hitBox(m), { x1: 531, y1: 351, x2: 569, y2: 409 });
  m.hp = 0;
  assert.equal(card.hitBox(m), null, 'a dead candle cannot be hit');
});

test('the candle watch formation is two candles facing opposite ways on one surface', () => {
  const watch = formations['candle-watch'];
  assert.match(watch.explain, /^[ -~]+$/);
  assert.equal(watch.members.length, 2);
  for (const m of watch.members) {
    assert.ok(cards[m.card], 'every member is a registered card');
    assert.ok(Number.isFinite(m.dx) && Number.isFinite(m.dy) && m.delay >= 0);
  }
  const [a, b] = watch.members;
  assert.equal(a.face, -b.face);
  assert.equal(a.dy, b.dy, 'both stand at the same height');
  assert.notEqual(a.dx, b.dx);
  // Placed on the floor of the small level, both stand on the same path surface.
  const level = yard(), at = { x: 1200, y: 409 };
  level.entities = watch.members.map((m, i) => ({ id: 'w' + i, type: m.card, x: at.x + m.dx, y: at.y + m.dy, face: m.face }));
  const { surfaces } = game.compile(level);
  const under = e => surfaces.filter(f => f.y === e.y && e.x >= f.x1 && e.x <= f.x2);
  assert.deepEqual(level.entities.map(e => cards[e.type].check(level, e)), [[], []]);
  assert.deepEqual(under(level.entities[0]), under(level.entities[1]));
  const s = game.create({ level });
  assert.deepEqual(s.monsters.map(m => m.face), [a.face, b.face]);
});

test('a candle in a level with no watch hears no chime and does not throw', () => {
  const level = yard(); delete level.watch;
  const s = game.create({ level });
  game.placeCourier(s, { x: 500, y: 300 });
  for (let i = 0; i < 20; i++) { s.watchChimeTick = s.ticks; game.step(s, idle); }
  assert.equal(s.monsters.some(m => Number.isNaN(m.lastKnownX)), false, "no chime was heard, so no spot was learned from it");
});

// ---- the shared kit of the air monsters ----
const kit = () => globalThis.VesperMonsters.kit;
const probe = { // a test-only card that wakes by distance and counts its wake-ups
  id: 'probe', label: 'Probe', explain: 'Test card.', placement: 'ceiling',
  create: e => ({ ...kit().base(e), wakes: 0 }),
  step(s, m) { if (kit().trigger(s, m, (a, p) => Math.abs(p.x - a.x) <= 100)) m.wakes++; },
  hitBox: () => null, hurt() {}, contact: () => false, draw() {}, check: () => [],
};
function withProbe(fn) {
  const before = globalThis.VesperMonsters;
  globalThis.VesperMonsters = Object.freeze({ ...before, probe: Object.freeze(probe) });
  try { fn(); } finally { globalThis.VesperMonsters = before; }
}
function probeLevel(extra = {}) {
  const level = yard();
  level.entities = [{ id: 'p1', type: 'probe', x: 1000, y: 100, face: 1, ...extra }, { id: 'bell1', type: 'bell', x: 1950, y: 409 }];
  level.belfry.lantern = 'none';
  return level;
}
// Moves the courier without respawning the monsters (placeCourier does that).
const stand = (s, x) => { Object.assign(s.player, { x, y: 409, vx: 0, vy: 0, grounded: true }); s.god = true; };

test('kit is frozen, not a card, and every instance starts from kit.base', () => {
  assert.ok(Object.isFrozen(kit()));
  const m = kit().base({ id: 'a', type: 'probe', x: 5, y: 6, delay: 3, delayRight: 4, triggerDx: 7, triggerDy: 8 });
  assert.deepEqual(m, { id: 'a', card: 'probe', x: 5, y: 6, homeX: 5, homeY: 6, face: 1, hp: 1, hurtTicks: 0, deadTicks: 0,
    triggerTick: null, triggerWait: null, delay: 3, delayRight: 4, triggerDx: 7, triggerDy: 8 });
  assert.deepEqual(kit().anchor(m), { x: 12, y: 14 });
  assert.deepEqual(kit().anchor(kit().base({ id: 'b', type: 'probe', x: 5, y: 6 })), { x: 5, y: 6 });
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m, 'plain data');
});

test('kit.trigger fires once, delay ticks after near first holds, even when the courier leaves meanwhile', () => withProbe(() => {
  const s = game.create({ level: probeLevel({ delay: 10 }) });
  stand(s, 1000);
  for (let i = 0; i < 9; i++) game.step(s, idle);
  const m = s.monsters[0];
  assert.equal(m.wakes, 0, 'not yet');
  assert.equal(m.triggerTick, 1, 'latched on the first tick near held');
  stand(s, 1500); // gone before the delay is over
  game.step(s, idle);
  assert.equal(m.wakes, 0, 'tick 10: one tick to go');
  game.step(s, idle);
  assert.equal(m.wakes, 1, 'fired on tick 11 = latch + delay');
  for (let i = 0; i < 30; i++) game.step(s, idle);
  assert.equal(m.wakes, 1, 'only once');
}));

test('kit.trigger picks delayRight when the courier is right of the anchor, and fires again after kit.rest', () => withProbe(() => {
  const s = game.create({ level: probeLevel({ delay: 10, delayRight: 2 }) });
  stand(s, 1050);
  for (let i = 0; i < 3; i++) game.step(s, idle);
  const m = s.monsters[0];
  assert.equal(m.wakes, 1, 'right of the anchor: the short delay');
  kit().rest(m);
  assert.equal(m.triggerTick, null);
  stand(s, 950);
  for (let i = 0; i < 12; i++) game.step(s, idle);
  assert.equal(m.wakes, 2, 'left of the anchor: the plain delay, after a rest');
  const none = game.create({ level: probeLevel() });
  stand(none, 1000); game.step(none, idle);
  assert.equal(none.monsters[0].wakes, 1, 'no delay: fires on the latching tick');
}));

test('the trigger anchor follows the formation offsets', () => withProbe(() => {
  const s = game.create({ level: probeLevel({ triggerDx: 300, triggerDy: 0 }) });
  stand(s, 1000); game.step(s, idle);
  assert.equal(s.monsters[0].wakes, 0, 'the anchor is 300 px to the right');
  stand(s, 1300); game.step(s, idle);
  assert.equal(s.monsters[0].wakes, 1);
}));

test('rebuild after moving an entity gives an instance at the new home, resting', () => withProbe(() => {
  const s = game.create({ level: probeLevel({ delay: 5 }) });
  stand(s, 1000); game.step(s, idle);
  assert.notEqual(s.monsters[0].triggerTick, null);
  s.level = structuredClone(s.level); s.level.entities[0].x = 1200;
  game.rebuild(s);
  const m = s.monsters[0];
  assert.deepEqual([m.x, m.homeX, m.triggerTick], [1200, 1200, null]);
}));

test('placeCourier respawns the monsters at rest with full hp', () => {
  const s = game.create({ level: yard() });
  s.monsters[0].hp = 0; s.monsters[0].x = 5;
  game.placeCourier(s, { x: 500, y: 300 });
  assert.deepEqual([s.monsters[0].hp, s.monsters[0].x], [2, 550]);
  assert.equal(s.candle, s.monsters.find(m => m.card === 'candle'));
});

test('kit.base sets delayRight only when the entity has one', () => {
  assert.ok(!('delayRight' in kit().base({ id: 'a', type: 'probe', x: 1, y: 2 })));
  assert.equal(kit().base({ id: 'a', type: 'probe', x: 1, y: 2, delayRight: 6 }).delayRight, 6);
});

test('an instance keeps one shape: a JSON round trip equals it when fresh, latched and after rest', () => withProbe(() => {
  const s = game.create({ level: probeLevel({ delay: 10 }) });
  const m = s.monsters[0], same = label => assert.deepEqual(JSON.parse(JSON.stringify(m)), m, label);
  same('fresh');
  stand(s, 1000); game.step(s, idle);
  assert.notEqual(m.triggerTick, null);
  same('latched');
  kit().rest(m);
  assert.deepEqual([m.triggerTick, m.triggerWait], [null, null]);
  same('after rest');
}));
