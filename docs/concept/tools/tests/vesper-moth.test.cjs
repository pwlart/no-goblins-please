// The Moth card: it sits in the air with a slow wing beat, wakes when the courier comes within its radius, flutters after
// his chest in a zigzag, ignores stone, and drifts home when he is beyond its leash.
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
const card = globalThis.VesperMonsters.moth;
const T = card?.tuning;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom, layer = 'path') => ({ id, kind: 'block', layer, x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
// The moth sits at 800, 375: about the height of a standing courier's chest over the floor at 409.
const moth = (extra = {}) => ({ id: 'm1', type: 'moth', x: 800, y: 375, face: 1, ...extra });
function yard({ entities = [moth()], parts = [] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', 0, 2000, 409), ground('toad-span', 2100, 2500, 389), ...parts];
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
const chest = s => s.player.y - s.player.bodyHeight / 2;
const apart = (s, m = first(s)) => Math.hypot(m.x - s.player.x, m.y - chest(s));
const fromHome = m => Math.hypot(m.x - m.homeX, m.y - m.homeY);
const step = () => T.speed / game.hz;

test('the card has an id, an air placement, a text and one frozen set of tuning numbers', () => {
  assert.ok(card, 'VesperMonsters.moth exists');
  assert.equal(card.id, 'moth');
  assert.equal(card.placement, 'air');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.ok(Object.isFrozen(card.tuning));
  for (const key of ['trigger', 'speed', 'wobble', 'wobbleHz', 'leash', 'width', 'height']) {
    assert.ok(Number.isFinite(T[key]) && T[key] > 0, key);
  }
  assert.ok(T.trigger < T.leash, 'it wakes well inside its leash');
  assert.ok(Object.keys(globalThis.VesperMonsters).includes('moth'), 'it is in the registry, so the palette lists it');
});

test('it is slower than a courier who runs', () => {
  const s = game.create({ level: yard({ entities: [] }) });
  stand(s, 100);
  run(s, 60, { right: true });
  assert.ok(s.player.x - 100 > T.speed, 'a second of running covers more than a second of the moth');
});

test('a new moth sits at its place as plain data', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.equal(s.monsters.length, 1);
  assert.deepEqual([m.card, m.state, m.hp, m.x, m.y, m.homeX, m.homeY], ['moth', 'sit', 1, 800, 375, 800, 375]);
  assert.deepEqual([m.triggerTick, m.triggerWait], [null, null]);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m, 'a JSON copy is the same instance');
  const box = card.hitBox(m);
  assert.deepEqual([box.x2 - box.x1, box.y2 - box.y1, (box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2], [T.width, T.height, 800, 375]);
});

test('it sits still for 300 ticks while the courier is outside the radius, and wakes when he is inside', () => {
  const s = game.create({ level: yard() });
  stand(s, 800 + T.trigger + 2);
  const before = JSON.stringify(first(s));
  run(s, 300);
  assert.equal(JSON.stringify(first(s)), before, 'nothing changed in 300 ticks');
  assert.equal(first(s).state, 'sit');
  stand(s, 800 + T.trigger - 5);
  game.step(s, idle);
  assert.equal(first(s).state, 'chase');
  assert.ok(s.events.some(e => e.id === 'enemy-wake'), 'it wakes with enemy-wake');
});

test('the trigger is a radius, not a distance along x: a courier far below is not near', () => {
  const s = game.create({ level: yard({ entities: [moth({ y: 109 })] }) });
  stand(s, 800 + 10);
  run(s, 30);
  assert.equal(first(s).state, 'sit', 'almost straight below it but outside the radius');
  const lower = game.create({ level: yard({ entities: [moth({ y: 109 + 40 })] }) });
  stand(lower, 800 + 10);
  game.step(lower, idle);
  assert.equal(first(lower).state, 'chase', 'the same courier, the moth 40 px lower: inside the radius');
});

test('the trigger measures from the formation anchor, not from the body', () => {
  const s = game.create({ level: yard({ entities: [moth({ triggerDx: -300 })] }) });
  stand(s, 800 + 5);
  run(s, 10);
  assert.equal(first(s).state, 'sit', 'near the body but far from the anchor');
  stand(s, 500 + 5);
  game.step(s, idle);
  assert.equal(first(s).state, 'chase');
});

test('a courier inside the trigger of a far anchor but beyond the leash from the moth\'s own home does not wake it', () => {
  const dx = T.leash + 100;
  const s = game.create({ level: yard({ entities: [moth({ triggerDx: dx })] }) });
  stand(s, 800 + dx + T.trigger - 10);
  let wakes = 0;
  run(s, 300, idle, st => { wakes += st.events.filter(e => e.id === 'enemy-wake').length; });
  assert.equal(first(s).state, 'sit');
  assert.equal(wakes, 0, 'no wake and no return loop');
});

test('chasing, its distance to a courier who stands shrinks over 120 ticks', () => {
  const s = game.create({ level: yard() });
  s.god = true;
  stand(s, 800 + T.trigger - 10);
  game.step(s, idle);
  assert.equal(first(s).state, 'chase');
  const start = apart(s);
  run(s, 120);
  assert.ok(apart(s) < start - 120 * step() * .6, `closed in: ${start} -> ${apart(s)}`);
});

test('and it grows when the courier runs away, because the moth is slower', () => {
  const s = game.create({ level: yard() });
  s.god = true;
  stand(s, 800 + 150);
  game.step(s, idle);
  assert.equal(first(s).state, 'chase');
  const start = apart(s);
  run(s, 120, { right: true });
  assert.ok(apart(s) > start, `${start} -> ${apart(s)}`);
});

test('it is never farther than its leash from home, and reaches the rim when the courier stands near it', () => {
  const s = game.create({ level: yard() });
  s.god = true;
  stand(s, 800 + T.trigger - 10);
  game.step(s, idle);
  stand(s, 800 + T.leash - 5);
  let nearest = Infinity, farthest = 0;
  run(s, 800, idle, t => {
    const m = first(t);
    farthest = Math.max(farthest, fromHome(m));
    assert.ok(fromHome(m) <= T.leash + 1e-9, 'inside the leash at tick ' + t.ticks);
    if (t.ticks > 400) nearest = Math.min(nearest, apart(t));
  });
  assert.ok(farthest > T.leash - T.wobble * 2, 'it did go out to the rim: ' + farthest);
  assert.equal(first(s).state, 'chase', 'the courier is inside the leash, so it keeps at him');
});

test('with the courier beyond the leash it drifts home within a bounded time, sits there and wakes again', () => {
  const s = game.create({ level: yard() });
  s.god = true;
  stand(s, 800 + T.trigger - 10);
  run(s, 100);
  assert.equal(first(s).state, 'chase');
  stand(s, 800 + T.leash + 100);
  game.step(s, idle);
  assert.equal(first(s).state, 'home');
  let last = fromHome(first(s));
  let ticks = 0;
  while (first(s).state === 'home' && ticks < 1000) {
    game.step(s, idle); ticks++;
    if (first(s).state !== 'home') break;
    assert.ok(Math.abs(fromHome(first(s)) - (last - step())) < 1e-6, 'straight home at its speed');
    last = fromHome(first(s));
  }
  assert.ok(ticks <= Math.ceil(T.leash / step()) + 2, 'home within a bounded number of ticks: ' + ticks);
  const m = first(s);
  assert.deepEqual([m.state, m.x, m.y], ['sit', 800, 375]);
  assert.deepEqual([m.triggerTick, m.triggerWait], [null, null], 'rested: the trigger is armed again');
  run(s, 50);
  assert.equal(first(s).state, 'sit', 'the courier is still far away');
  stand(s, 800 + 100);
  game.step(s, idle);
  assert.equal(first(s).state, 'chase', 'wakes a second time');
});

test('its path is no straight line: the offset from the pursuit line changes sign several times and stays within wobble', () => {
  const s = game.create({ level: yard({ entities: [moth({ y: 275 })] }) });
  s.god = true;
  stand(s, 800 + 200);
  const target = { x: s.player.x, y: chest(s) };
  const dir = { x: target.x - 800, y: target.y - 275 }, len = Math.hypot(dir.x, dir.y);
  const offsets = [];
  run(s, 120, idle, t => {
    const m = first(t);
    offsets.push(((m.x - 800) * dir.y - (m.y - 275) * dir.x) / len);
  });
  assert.ok(Math.hypot(first(s).x - 800, first(s).y - 275) < len - 10, 'still on its way, so the line is the whole story');
  let changes = 0;
  for (let i = 1; i < offsets.length; i++) if (Math.sign(offsets[i]) !== Math.sign(offsets[i - 1]) && offsets[i] !== 0) changes++;
  assert.ok(changes >= 4, 'several sign changes: ' + changes);
  const biggest = Math.max(...offsets.map(Math.abs));
  assert.ok(biggest <= T.wobble + 1e-9, 'within wobble: ' + biggest);
  assert.ok(biggest > T.wobble * .5, 'and a real zigzag: ' + biggest);
});

test('the wobble is a pure function of the tick and the id: no random numbers', () => {
  assert.equal(typeof card.wobbleAt, 'function');
  const a = card.wobbleAt('m1', 123), b = card.wobbleAt('m1', 123);
  assert.deepEqual(a, b);
  const random = Math.random;
  Math.random = () => { throw new Error('the moth must not draw random numbers'); };
  try {
    const s = game.create({ level: yard() });
    s.god = true; stand(s, 900);
    run(s, 200);
  } finally { Math.random = random; }
  for (let t = 0; t < 600; t++) {
    const w = card.wobbleAt('m1', t);
    assert.ok(Math.hypot(w.x, w.y) <= T.wobble + 1e-9, 'never more than wobble');
  }
  assert.ok(Math.max(...Array.from({ length: 600 }, (_, t) => Math.abs(card.wobbleAt('m1', t).x))) > T.wobble * .5);
  // The beat is about wobbleHz: the sideways swing crosses zero twice per cycle.
  let crossings = 0;
  for (let t = 1; t <= 600; t++) if (Math.sign(card.wobbleAt('m1', t).x) !== Math.sign(card.wobbleAt('m1', t - 1).x)) crossings++;
  assert.ok(Math.abs(crossings - 2 * T.wobbleHz * 10) <= 2, 'about wobbleHz: ' + crossings);
});

test('two moths with different ids wobble out of step; the same id wobbles alike', () => {
  const two = ids => {
    const s = game.create({ level: yard({ entities: ids.map(id => moth({ id })) }) });
    s.god = true;
    stand(s, 800 + 220);
    const rows = [];
    run(s, 120, idle, t => rows.push(t.monsters.map(m => [m.x, m.y])));
    return rows;
  };
  const rows = two(['m1', 'm2']);
  const apartBy = rows.slice(30).filter(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1).length;
  assert.ok(apartBy > 80, 'they are mostly more than a pixel apart: ' + apartBy);
  const same = two(['m1', 'm1']);
  assert.ok(same.every(([a, b]) => a[0] === b[0] && a[1] === b[1]), 'the same id, the same path');
  assert.notDeepEqual(card.wobbleAt('m1', 50), card.wobbleAt('m2', 50));
  assert.notDeepEqual(card.wobbleAt('m1', 50), card.wobbleAt('m1', 51));
  for (const [a, b] of [['m1', 'm2'], ['moth-1', 'moth-2'], ['a', 'b'], [1, 2]]) {
    let diff = 0;
    for (let t = 0; t < 120; t++) if (Math.abs(card.wobbleAt(a, t).x - card.wobbleAt(b, t).x) > 1) diff++;
    assert.ok(diff > 60, `${a} and ${b} differ: ${diff}`);
  }
});

test('with delay 27 the moth starts 27 ticks after its trigger, though the courier leaves', () => {
  const s = game.create({ level: yard({ entities: [moth({ delay: 27 })] }) });
  stand(s, 800 + T.trigger - 5);
  game.step(s, idle);
  const latched = first(s).triggerTick;
  assert.equal(first(s).state, 'sit');
  assert.equal(first(s).triggerWait, 27, 'the delay is latched with the trigger');
  stand(s, 800 + T.trigger + 100);
  let woke = -1;
  run(s, 60, idle, t => { if (woke < 0 && first(t).state !== 'sit') woke = t.ticks; });
  assert.equal(woke - latched, 27);
});

test('it flies through stone: a wall between it and the courier gives no cover', () => {
  const wall = block('wall', 880, 940, 200, 409);
  const s = game.create({ level: yard({ parts: [wall] }) });
  s.god = true;
  stand(s, 1000);
  run(s, 200);
  assert.ok(apart(s) < 40, 'right at him: ' + apart(s));
  assert.ok(first(s).x > 940, 'it passed the wall');
});

test('one hit kills it: hit-moth, no more hit box, it runs down a burst; a standing straight throw hits it', () => {
  const s = game.create({ level: yard({ entities: [moth({ x: 1045, y: 409 - 46, delay: 1000 })] }) });
  s.god = true;
  stand(s, 1000);
  const events = [];
  run(s, 6, { throw: true }, t => events.push(...t.events.map(e => e.id)));
  const m = first(s);
  assert.equal(m.hp, 0);
  assert.ok(events.includes('hit-moth'));
  assert.ok(m.deadTicks > 0);
  assert.equal(card.hitBox(m), null);
  const at = [m.x, m.y], dead = m.deadTicks;
  card.step(s, m);
  assert.deepEqual([m.x, m.y, m.deadTicks], [...at, dead - 1], 'a dead moth only runs down its burst');
  m.x = s.player.x; m.y = chest(s);
  assert.equal(card.contact(s, m), false, 'and does not catch');
});

test('touching it catches the courier, god mode prevents it', () => {
  const caught = god => {
    const s = game.create({ level: yard({ entities: [moth({ x: 1000, y: 375, delay: 1000 })] }) });
    stand(s, 1000);
    s.god = god;
    game.step(s, idle);
    return s.retries;
  };
  assert.equal(caught(false), 1);
  assert.equal(caught(true), 0);
  const s = game.create({ level: yard() });
  stand(s, 1000);
  first(s).x = 1000 + T.width / 2 + s.level.bodyHalfWidth + 1;
  assert.equal(card.contact(s, first(s)), false, 'just beside its box');
});

test('check: a place inside path stone gives in-stone, open air and back-layer stone give nothing', () => {
  const entity = moth();
  assert.deepEqual(card.check(yard(), entity), []);
  const inside = card.check(yard({ parts: [block('rock', 700, 900, 300, 450)] }), entity);
  assert.equal(inside.length, 1);
  assert.deepEqual([inside[0].code, inside[0].entity, inside[0].x, inside[0].y], ['in-stone', 'm1', 800, 375]);
  assert.ok(inside[0].message.length > 0);
  assert.deepEqual(card.check(yard({ parts: [block('rock', 700, 900, 300, 450, 'back')] }), entity), []);
  assert.deepEqual(card.check(yard({ parts: [block('rock', 700, 900, 100, 200)] }), entity), [], 'stone beside or above is fine');
});

test('a dead moth stays where it fell and only runs down its burst', () => {
  const s = game.create({ level: yard() });
  stand(s, 900);
  const m = first(s);
  card.hurt(s, m, {});
  const at = [m.x, m.y];
  run(s, 20);
  assert.deepEqual([m.x, m.y], at);
  assert.equal(m.deadTicks, Math.max(0, T.deathTicks - 20));
});

// ---- review focus 2: plain data ----
test('a JSON copy in each state steps exactly like the original for 300 ticks', () => {
  const s = game.create({ level: yard() });
  s.god = true;
  stand(s, 800 + T.trigger + 50);
  const copies = [];
  const snap = () => copies.push(JSON.parse(JSON.stringify(s)));
  snap(); // sit
  stand(s, 800 + T.trigger - 10);
  run(s, 40);
  snap(); // chase
  stand(s, 800 + T.leash + 200);
  run(s, 5);
  snap(); // home
  assert.deepEqual(copies.map(c => c.monsters[0].state), ['sit', 'chase', 'home']);
  for (const copy of copies) {
    const live = JSON.parse(JSON.stringify(copy)), twin = JSON.parse(JSON.stringify(copy));
    for (let i = 0; i < 300; i++) { game.step(live, idle); game.step(twin, idle); }
    assert.deepEqual(live.monsters, twin.monsters, 'from ' + copy.monsters[0].state);
    assert.deepEqual(live.player, twin.player);
    assert.deepEqual(JSON.parse(JSON.stringify(live.monsters)), live.monsters, 'still plain data after the run');
  }
  // The original, stepped on, agrees with a copy taken now.
  stand(s, 800 + T.trigger - 10);
  run(s, 30);
  const copy = JSON.parse(JSON.stringify(s));
  for (let i = 0; i < 300; i++) { game.step(s, idle); game.step(copy, idle); }
  assert.deepEqual(s.monsters, copy.monsters);
});

test('the builder places it where it was clicked, in the air', () => {
  require('../../demos/vesper-lines/builder.js');
  const B = globalThis.VesperBuilder;
  const placed = B.placeEntity(yard({ entities: [] }), 'moth', { x: 700, y: 120 });
  const e = placed.level.entities[0];
  assert.deepEqual([e.type, e.x, e.y], ['moth', 700, 120]);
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

test('each state draws something on screen and nothing off screen; sitting and flying differ; a dead moth draws a burst', () => {
  const box = artBox();
  const art = box.VesperMonsters.moth;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const cam = 500, t = 3.2; // the moth at x 800 is at screen x 300
  for (const state of ['sit', 'chase', 'home']) {
    m.state = state;
    const on = recorder();
    art.draw(on.d, m, cam, t);
    assert.ok(on.ops.length >= 4, state + ' draws');
    assert.ok(on.ops.some(o => o.kind === 'poly'), state + ' has a filled body');
    assert.ok(on.ops.some(o => o.kind === 'beam'), state + ' has the glowing seed');
    const off = recorder();
    art.draw(off.d, m, cam + 3000, t);
    assert.equal(off.ops.length, 0, state + ' draws nothing off screen');
  }
  const sitting = recorder(), flying = recorder(), later = recorder();
  m.state = 'sit'; art.draw(sitting.d, m, cam, t);
  m.state = 'chase'; art.draw(flying.d, m, cam, t);
  assert.notDeepEqual(sitting.ops, flying.ops, 'sitting and flying differ');
  m.state = 'sit'; art.draw(later.d, m, cam, t + .4);
  assert.notDeepEqual(sitting.ops, later.ops, 'the wings beat while it sits');
  m.hp = 0; m.deadTicks = 15;
  const burst = recorder();
  art.draw(burst.d, m, cam, t);
  assert.ok(burst.ops.length > 0, 'a dying moth draws a burst');
  m.deadTicks = 0;
  const gone = recorder();
  art.draw(gone.d, m, cam, t);
  assert.equal(gone.ops.length, 0, 'a dead moth with no burst left draws nothing');
});

test('the whole scene draws a moth in a running level', () => {
  const box = artBox();
  const level = JSON.parse(JSON.stringify(yard()));
  const frame = withMoth => {
    level.entities = withMoth ? [moth()] : [];
    const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(level)) });
    Object.assign(s.player, { x: 800, y: 409, grounded: true });
    const { d, ops } = recorder();
    const view = box.VesperScene.viewAt(0, { mode: 'play', playState: s, settings: box.VesperScene.defaults, depth: true, glow: true, tint: false });
    box.VesperScene.render(d, view);
    return ops.length;
  };
  assert.ok(frame(true) > frame(false), 'the moth adds strokes to the frame');
});
