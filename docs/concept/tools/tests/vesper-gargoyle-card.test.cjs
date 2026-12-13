// The Gargoyle card: a placed gargoyle that copies the crossing's own (statue, wake, windup with a marked point, one dive,
// recover, rise, spent; three hit points; a hit during the dive sends it to recover) against its own instance. It watches the
// nearest path surface 60 to 400 px under its perch and wakes when the courier is grounded on it within `range` either side.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game = globalThis.VesperPlay;
const crossing = globalThis.VesperLevels.crossing;
const card = globalThis.VesperMonsters.gargoyle;
const T = card?.tuning;
const roost = crossing.roost;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
// The crossing's own perch (2168 to 2232 at y 284) with the gargoyle on it, the crossing's span under it, and nothing else.
const gargoyle = (extra = {}) => ({ id: 'g1', type: 'gargoyle', x: 2200, y: 284, ...extra });
function yard({ entities = [gargoyle()], parts = [], span = [1793, 2690], withRoost = false } = {}) {
  const level = structuredClone(crossing);
  if (!withRoost) delete level.roost;
  level.platforms = [ground('toad-span', span[0], span[1], 389), ...parts];
  level.shelves = [shelf('perch', 2168, 2232, 284)];
  level.entities = entities;
  level.start = { x: 1814, y: 389 };
  level.belfry.lantern = 'none';
  return level;
}
const idle = {};
function run(s, ticks, input = idle, each = () => {}) {
  for (let i = 0; i < ticks; ++i) { game.step(s, typeof input === 'function' ? input(i) : input); each(s, i); }
  return s;
}
const stand = (s, x, y = 389) => Object.assign(s.player, { x, y, grounded: true, vy: 0 });
const first = s => s.monsters[0];
const until = (s, predicate, input = idle, limit = 600) => {
  for (let i = 0; i < limit && !predicate(s); i++) game.step(s, typeof input === 'function' ? input(s, i) : input);
  assert.ok(predicate(s), 'timed out at ' + JSON.stringify({ tick: s.ticks, player: s.player, g: first(s) }));
};
// A knife that meets the gargoyle's box on its next tick, whatever it is doing.
const strike = s => { const m = first(s); s.shots.push({ kind: 'knife', x: m.x - 30, y: m.y, face: 1, up: false, age: 1 }); };
// The golden test's key letters, so the same script drives the crossing's own gargoyle and the card.
const keyNames = { l: 'left', r: 'right', u: 'up', d: 'down', j: 'jump', t: 'throw', s: 'sneak', w: 'swap', p: 'drop' };
const inputAt = (script, tick) => {
  let keys = '';
  for (const [from, held] of script) if (from <= tick) keys = held;
  return Object.fromEntries([...keys].map(k => [keyNames[k], true]));
};
const diveScript = [[0, 'r'], [5, ''], [152, 'r'], [157, ''], [181, 'r'], [199, ''], [345, 'r']]; // the golden test's `dive`

test('the card has an id, a ground placement, a text and tuning read from the crossing\'s roost', () => {
  assert.ok(card, 'VesperMonsters.gargoyle exists');
  assert.equal(card.id, 'gargoyle');
  assert.equal(card.placement, 'ground');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.ok(Object.keys(globalThis.VesperMonsters).includes('gargoyle'), 'it is in the registry, so the palette lists it');
  assert.ok(Object.isFrozen(card.tuning));
  for (const key of ['wakeTicks', 'windupTicks', 'diveTicks', 'recoverTicks', 'riseTicks']) assert.equal(T[key], roost[key], key);
  const perch = crossing.shelves.find(f => f.id === roost.perch);
  assert.equal(T.range, Math.abs((perch.x1 + perch.x2) / 2 - roost.triggerX));
  assert.deepEqual([T.watchMin, T.watchMax], [60, 400]);
});

test('a new gargoyle is a statue on its perch with three hit points, as plain data', () => {
  const s = game.create({ level: yard() });
  assert.equal(s.monsters.length, 1);
  const m = first(s);
  // Like the crossing's, it sits 18 px above the stone it was placed on.
  assert.deepEqual([m.card, m.phase, m.hp, m.x, m.y], ['gargoyle', 'statue', 3, 2200, 266]);
  assert.equal(m.target, null);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m, 'a JSON copy is the same instance');
  assert.deepEqual(card.hitBox(m), { x1: 2178, y1: 249, x2: 2222, y2: 283 });
});

test('it stays a statue for 300 ticks while the courier is out of range, on another surface, or above the watched one', () => {
  const cases = {
    'outside the range on the same surface': { opts: { span: [1500, 2690] }, at: [1700, 389] },
    'on a shelf less than 60 px under the perch': { opts: { parts: [], span: [1793, 2690] }, extra: [shelf('step', 2250, 2400, 330)], at: [2300, 330] },
    'on a deeper surface than the watched one': { opts: {}, extra: [ground('pit-floor', 2300, 2400, 560)], at: [2350, 560] },
    'on the perch level itself': { opts: {}, extra: [shelf('ledge', 2000, 2150, 284)], at: [2100, 284] },
  };
  for (const [name, c] of Object.entries(cases)) {
    const level = yard(c.opts);
    if (c.extra) level.shelves.push(...c.extra.filter(f => f.kind === 'shelf'));
    if (c.extra) level.platforms.push(...c.extra.filter(f => f.kind === 'ground'));
    const s = game.create({ level });
    s.god = true;
    stand(s, ...c.at);
    run(s, 300, idle, st => { assert.equal(first(st).phase, 'statue', name); });
    assert.deepEqual([first(s).x, first(s).y, first(s).hp], [2200, 266, 3], name);
    assert.equal(s.retries, 0, name);
  }
});

test('it wakes when the courier is grounded on the watched surface within range, on either side', () => {
  for (const x of [1850, 2100, 2200, 2550]) {
    const s = game.create({ level: yard() });
    stand(s, x);
    game.step(s, idle);
    assert.equal(first(s).phase, 'wake', 'at x ' + x);
    assert.ok(s.events.some(e => e.id === 'enemy-wake'), 'the wake cue at x ' + x);
  }
  for (const x of [1830, 2561]) {
    const s = game.create({ level: yard() });
    stand(s, x);
    run(s, 5);
    assert.equal(first(s).phase, 'statue', 'just outside at x ' + x);
  }
  const air = game.create({ level: yard() });
  Object.assign(air.player, { x: 2100, y: 300, grounded: false, vy: 0 });
  game.step(air, idle);
  assert.equal(first(air).phase, 'statue', 'a courier in the air does not wake it');
});

test('its phases, tick counts, positions and cues match the crossing\'s own gargoyle on the same script', () => {
  const own = game.create({ practiceToad: true }), mine = game.create({ level: yard() });
  const phases = [];
  // The crossing's practice rings its bell at tick 472 and ends there; that is the practice, not the gargoyle.
  for (let tick = 0; tick < 470; tick++) {
    const input = inputAt(diveScript, tick);
    game.step(own, input); game.step(mine, input);
    const a = own.toad, b = first(mine);
    assert.deepEqual([b.phase, b.ticks, b.x, b.y, b.hp, b.hurtTicks, b.target ? b.target.x : null, b.target ? b.target.y : null, b.face],
      [a.phase, a.ticks, a.x, a.y, a.hp, a.hurtTicks, a.targetX, a.targetY, a.face], 'tick ' + tick);
    assert.deepEqual(mine.events, own.events, 'events at tick ' + tick);
    assert.deepEqual([mine.player.x, mine.player.y, mine.retries], [own.player.x, own.player.y, own.retries], 'courier at tick ' + tick);
    if (phases.at(-1)?.[0] !== b.phase) phases.push([b.phase, tick]);
  }
  // The script stands in the first dive (a catch and a respawn at the start), then leaves the mark of the second.
  assert.deepEqual(phases.map(p => p[0]), ['statue', 'wake', 'windup', 'dive', 'statue', 'wake', 'windup', 'dive', 'recover', 'rise', 'spent']);
  assert.equal(own.retries, 1);
  const at = Object.fromEntries(phases);
  assert.equal(at.windup - at.wake, roost.wakeTicks);
  assert.equal(at.dive - at.windup, roost.windupTicks);
  assert.equal(at.recover - at.dive, roost.diveTicks);
  assert.equal(at.rise - at.recover, roost.recoverTicks);
  assert.equal(at.spent - at.rise, roost.riseTicks);
  assert.equal(own.toad.phase, 'spent');
});

test('the marked point is the courier at the tick the crossing would mark it, and holds through the dive', () => {
  const own = game.create({ practiceToad: true }), mine = game.create({ level: yard() });
  let marked = null;
  for (let tick = 0; tick < 300; tick++) {
    const input = inputAt(diveScript, tick);
    game.step(own, input); game.step(mine, input);
    const b = first(mine);
    if (!marked && b.phase === 'windup') {
      marked = [mine.player.x, mine.player.y - mine.player.bodyHeight / 2];
      assert.deepEqual([b.target.x, b.target.y], marked);
      assert.deepEqual([b.target.x, b.target.y], [own.toad.targetX, own.toad.targetY]);
    }
    if (marked && (b.phase === 'windup' || b.phase === 'dive')) assert.deepEqual([b.target.x, b.target.y], marked, 'tick ' + tick);
  }
  assert.ok(marked, 'the gargoyle marked a point');
  assert.equal(first(mine).watchY, 389);
});

test('a courier who leaves the mark is not caught and the gargoyle dives once; one who stays is caught', () => {
  const leaves = game.create({ level: yard() });
  stand(leaves, 2000);
  until(leaves, s => first(s).phase === 'windup', { right: false });
  const mark = first(leaves).target.x, phases = [first(leaves).phase];
  until(leaves, s => s.player.x - mark >= 99, { right: true });
  run(leaves, 400, idle, s => { if (phases.at(-1) !== first(s).phase) phases.push(first(s).phase); });
  assert.equal(leaves.retries, 0);
  assert.equal(phases.filter(p => p === 'dive').length, 1);
  assert.equal(first(leaves).phase, 'spent');
  run(leaves, 300);
  assert.equal(first(leaves).phase, 'spent', 'it cannot be woken again');

  const stays = game.create({ level: yard() });
  stand(stays, 2000);
  until(stays, s => first(s).phase === 'windup');
  until(stays, s => s.retries === 1, idle, 200);
  assert.ok(stays.events.some(e => e.id === 'hit-censer'));
  assert.ok(stays.player.x !== 2000, 'the courier was sent back to the start');
});

test('the dive only catches during the dive; the wind-up body is harmless', () => {
  const s = game.create({ level: yard() });
  stand(s, 2000);
  until(s, st => first(st).phase === 'windup');
  const touch = () => {
    const m = first(s);
    Object.assign(s.player, { x: m.x, y: m.y + s.level.bodyHeight / 2, grounded: false, vy: 0 });
    game.step(s, idle);
  };
  touch();
  assert.equal(s.retries, 0);
  assert.equal(first(s).phase, 'windup');
  until(s, st => first(st).phase === 'dive');
  touch();
  assert.equal(s.retries, 1);
});

test('three hits kill it in statue too; every phase takes the crossing\'s hit rules', () => {
  const s = game.create({ level: yard({ span: [1500, 2690] }) });
  s.god = true;
  stand(s, 1700); // out of range: it stays a statue
  for (const hp of [2, 1, 0]) {
    strike(s);
    game.step(s, idle);
    assert.equal(first(s).hp, hp);
    assert.equal(first(s).phase, hp ? 'statue' : 'dead');
  }
  assert.ok(s.events.some(e => e.id === 'break-scarab'));
  assert.equal(card.hitBox(first(s)), null, 'a dead gargoyle cannot be hit again');
  run(s, 100);
  assert.equal(first(s).phase, 'dead');
  assert.equal(card.contact(s, first(s)), false);
  // The same in the air after the wake.
  const awake = game.create({ level: yard() });
  awake.god = true;
  stand(awake, 2000);
  until(awake, st => first(st).phase === 'windup');
  for (let hp = 2; hp >= 0; hp--) { strike(awake); game.step(awake, idle); assert.equal(first(awake).hp, hp); }
  assert.equal(first(awake).phase, 'dead');
});

test('a hit during the dive sends it to recover without a second dive', () => {
  const s = game.create({ level: yard() });
  stand(s, 2000);
  until(s, st => first(st).phase === 'windup');
  const mark = first(s).target.x;
  until(s, st => st.player.x - mark >= 112, { right: true });
  until(s, st => first(st).phase === 'dive');
  strike(s);
  game.step(s, idle);
  assert.equal(first(s).hp, 2);
  assert.equal(first(s).phase, 'recover');
  assert.equal(first(s).hurtTicks, 15);
  until(s, st => first(st).phase === 'spent');
  run(s, 240);
  assert.equal(first(s).phase, 'spent');
  assert.equal(s.retries, 0);
});

test('after a respawn it is a fresh statue again with three hit points', () => {
  const s = game.create({ level: yard() });
  stand(s, 2000);
  until(s, st => first(st).phase === 'windup');
  strike(s); game.step(s, idle);
  assert.equal(first(s).hp, 2);
  until(s, st => st.retries === 1, idle, 200);
  const m = first(s);
  assert.deepEqual([m.phase, m.hp, m.x, m.y, m.ticks, m.hurtTicks, m.target], ['statue', 3, 2200, 266, 0, 0, null]);
  assert.equal(s.monsters.length, 1);
});

test('check warns nothing-below when no path surface lies 60 to 400 px under it within its range', () => {
  const entity = gargoyle();
  assert.deepEqual(card.check(yard(), entity), []);
  const none = card.check(yard({ parts: [] , span: [100, 400] }), entity);
  assert.equal(none.length, 1);
  assert.deepEqual([none[0].code, none[0].entity, none[0].x, none[0].y], ['nothing-below', 'g1', 2200, 284]);
  assert.ok(none[0].message.length > 0);
  const near = yard({ span: [1793, 2690] }); near.platforms[0].y = 343; // 59 px under: too close
  assert.equal(card.check(near, entity)[0]?.code, 'nothing-below');
  near.platforms[0].y = 344; // 60 px under
  assert.deepEqual(card.check(near, entity), []);
  near.platforms[0].y = 684; // 400 px under
  assert.deepEqual(card.check(near, entity), []);
  near.platforms[0].y = 685; // 401 px under
  assert.equal(card.check(near, entity)[0]?.code, 'nothing-below');
  // A back-layer part is not stone; a surface beyond the range does not count.
  const back = yard({ span: [100, 400], parts: [{ id: 'far', kind: 'ground', layer: 'back', x1: 1900, x2: 2500, y: 389 }] });
  assert.equal(card.check(back, entity)[0]?.code, 'nothing-below');
  assert.equal(card.check(yard({ span: [100, 1839] }), entity)[0]?.code, 'nothing-below');
  assert.deepEqual(card.check(yard({ span: [100, 1840] }), entity), []);
});

test('a JSON copy in every phase steps exactly like the original', () => {
  const s = game.create({ level: yard() });
  s.god = true;
  const copies = [];
  const seen = new Set();
  const snap = () => { if (!seen.has(first(s).phase)) { seen.add(first(s).phase); copies.push(JSON.parse(JSON.stringify(s))); } };
  snap(); // statue
  stand(s, 2000);
  for (let i = 0; i < 400; i++) { game.step(s, i < 200 ? idle : { right: true }); snap(); }
  strike(s); game.step(s, idle); strike(s); game.step(s, idle); strike(s); game.step(s, idle); snap();
  assert.deepEqual(copies.map(c => c.monsters[0].phase).sort(), ['dead', 'dive', 'recover', 'rise', 'spent', 'statue', 'wake', 'windup']);
  for (const copy of copies) {
    const live = JSON.parse(JSON.stringify(copy)), twin = JSON.parse(JSON.stringify(copy));
    for (let i = 0; i < 300; i++) { game.step(live, idle); game.step(twin, idle); assert.deepEqual(live.monsters, twin.monsters, 'from ' + copy.monsters[0].phase); }
    assert.deepEqual(live.player, twin.player);
    assert.deepEqual(JSON.parse(JSON.stringify(live.monsters)), live.monsters, 'still plain data after the run');
  }
});

test('the crossing\'s own gargoyle is unchanged with the card registered, and a crossing has no card instance', () => {
  const s = game.create();
  assert.equal(s.monsters.some(m => m.card === 'gargoyle'), false);
  assert.equal(s.toad.phase, 'statue');
  assert.equal(game.compile(crossing).monsters.some(e => e.type === 'gargoyle'), false);
});

test('the builder places it on a surface and keeps the settled spot', () => {
  require('../../demos/vesper-lines/builder.js');
  const B = globalThis.VesperBuilder;
  const placed = B.placeEntity(yard({ entities: [] }), 'gargoyle', { x: 2200, y: 284 });
  const e = placed.level.entities[0];
  assert.deepEqual([e.type, e.x, e.y], ['gargoyle', 2200, 284]);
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
    const circle = kind === 'disc', points = circle ? [[args[0], args[1]]] : args[0];
    for (const xy of points) assert.ok(Array.from(xy).every(Number.isFinite), 'finite ' + kind);
    ops.push({ kind, args });
  }]));
  return { d, ops };
}

test('the kit exports the crossing\'s gargoyle and mark drawings', () => {
  const kit = artBox().VesperPlayArt.kit;
  assert.equal(typeof kit.gargoyle, 'function');
  assert.equal(typeof kit.diveMark, 'function');
});

test('each phase draws on screen and nothing off screen; the mark shows in wind-up and dive only', () => {
  const box = artBox();
  const art = box.VesperMonsters.gargoyle;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  s.god = true;
  Object.assign(s.player, { x: 2000, y: 389, grounded: true, vy: 0 });
  const m = s.monsters[0], cam = 1900, t = 2.5;
  const drawn = {};
  const seenPhases = new Set();
  for (let i = 0; i < 400; i++) {
    box.VesperPlay.step(s, {});
    if (seenPhases.has(m.phase)) continue;
    seenPhases.add(m.phase);
    const on = recorder();
    art.draw(on.d, m, cam, t);
    assert.ok(on.ops.length >= 4, m.phase + ' draws');
    drawn[m.phase] = on.ops.length;
    // The mark is drawn at a world point whatever the view, as the crossing's is; the body is culled.
    if (m.phase !== 'windup' && m.phase !== 'dive') {
      const off = recorder();
      art.draw(off.d, m, cam + 4000, t);
      assert.equal(off.ops.length, 0, m.phase + ' draws nothing off screen');
    }
  }
  for (const phase of ['windup', 'dive']) {
    Object.assign(m, {phase, ticks: 20, target: {x: 2000, y: 355}, floors: [{x1: 1793, x2: 2690, y: 389}]});
    const marked = recorder(), unmarked = recorder();
    art.draw(marked.d, m, cam, t);
    m.target = null; art.draw(unmarked.d, m, cam, t);
    assert.ok(marked.ops.length > unmarked.ops.length, 'the marked point adds drawing in ' + phase);
  }
  m.hp = 0; m.phase = 'dead'; m.ticks = 10;
  const burst = recorder();
  art.draw(burst.d, m, cam, t);
  assert.ok(burst.ops.length > 0, 'a dying gargoyle draws a burst');
});
