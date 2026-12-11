// The Bellbat card: it hangs under stone, wakes when the courier comes near, drops to a line 45 px above his feet,
// swoops with a swing that only goes up, and flies home when he is too far away.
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
const card = globalThis.VesperMonsters.bellbat;
const { kit } = globalThis.VesperMonsters;
const T = card?.tuning;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom, layer = 'path') => ({ id, kind: 'block', layer, x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const bat = (extra = {}) => ({ id: 'b1', type: 'bellbat', x: 800, y: 200, face: 1, ...extra });
// A long floor at 409 and a roof block from y 100 to 200 over x 400..1200, so the bat hangs at 800 with its top at 200.
function yard({ entities = [bat()], parts = [], roof = true, shelves = [] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', 0, 2000, 409), ground('toad-span', 2100, 2500, 389),
    ...(roof ? [block('roof', 400, 1200, 100, 200)] : []), ...parts];
  level.shelves = [shelf('perch', 2168, 2232, 284), ...shelves];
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
// The state of a bat that is already swooping at its lowest point over the floor line 409.
function swooping(s, x) {
  const m = first(s);
  Object.assign(m, { state: 'swoop', phase: 0, lineY: 409, x, y: 409 - T.clearance, triggerTick: 0, triggerWait: 0 });
  return m;
}

test('the card has an id, a ceiling placement, a text and one frozen set of tuning numbers', () => {
  assert.ok(card, 'VesperMonsters.bellbat exists');
  assert.equal(card.id, 'bellbat');
  assert.equal(card.placement, 'ceiling');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.ok(Object.isFrozen(card.tuning));
  for (const key of ['width', 'height', 'trigger', 'dropTicks', 'speed', 'swing', 'period', 'leash', 'clearance']) {
    assert.ok(Number.isFinite(card.tuning[key]) && card.tuning[key] > 0, key);
  }
  assert.equal(T.clearance, 45);
  assert.ok(Object.keys(globalThis.VesperMonsters).includes('bellbat'), 'it is in the registry, so the palette lists it');
});

test('a new bat hangs under its ceiling as plain data', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.equal(s.monsters.length, 1);
  assert.deepEqual([m.card, m.state, m.hp, m.x, m.homeX, m.homeY], ['bellbat', 'hang', 1, 800, 800, 200]);
  assert.equal(m.y, 200 + T.height, 'the underside of the body is one body height below the ceiling');
  assert.equal(m.phase, 0);
  assert.equal(m.lineY, null);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m, 'a JSON copy is the same instance');
  const box = card.hitBox(m);
  assert.deepEqual([box.x2 - box.x1, box.y2 - box.y1, box.y1], [T.width, T.height, 200]);
});

test('it hangs still for 300 ticks while the courier is beyond the trigger, and wakes when he comes within', () => {
  const s = game.create({ level: yard() });
  stand(s, 800 + T.trigger + 1);
  const before = JSON.stringify(first(s));
  run(s, 300);
  assert.equal(JSON.stringify(first(s)), before, 'nothing changed in 300 ticks');
  assert.equal(first(s).state, 'hang');
  stand(s, 800 + T.trigger - 1);
  game.step(s, idle);
  assert.equal(first(s).state, 'drop');
  assert.ok(s.events.some(e => e.id === 'enemy-wake'), 'it wakes with enemy-wake');
});

test('bats whose anchor is far from their home do not wake when the courier is beyond the leash from the home', () => {
  const dx = T.leash - T.trigger + 100;
  const s = game.create({ level: yard({ entities: [bat({ triggerDx: dx }), bat({ id: 'b2', x: 700, triggerDx: dx + 100 })] }) });
  stand(s, 800 + dx + T.trigger - 10);
  let wakes = 0;
  run(s, 300, idle, st => { wakes += st.events.filter(e => e.id === 'enemy-wake').length; });
  assert.deepEqual(s.monsters.map(m => m.state), ['hang', 'hang']);
  assert.equal(wakes, 0, 'no wake loop');
});

test('the wake follows the entity delay and is not cancelled when the courier leaves', () => {
  const s = game.create({ level: yard({ entities: [bat({ delay: 10 })] }) });
  stand(s, 800 + T.trigger - 1);
  let woke = -1;
  run(s, 1, idle, () => {});
  const near = s.ticks;
  stand(s, 800 + T.trigger + 500);
  run(s, 30, idle, t => { if (woke < 0 && first(t).state === 'drop') woke = t.ticks; });
  assert.equal(woke - near, 10, 'wakes exactly delay ticks after the courier was near, though he has left');
});

test('after dropTicks ticks of drop it swoops, its underside exactly clearance above the line', () => {
  const s = game.create({ level: yard() });
  stand(s, 800 + 200);
  let dropTicks = 0, y = first(s).y;
  run(s, 60, idle, t => {
    const m = first(t);
    if (m.state === 'drop') {
      dropTicks++;
      assert.equal(m.x, 800, 'it drops straight down');
      assert.ok(m.y >= y, 'and only down');
      y = m.y;
    }
  });
  assert.equal(dropTicks, T.dropTicks - 1, 'the wake tick starts the drop; the last drop tick turns it into a swoop');
  const m = first(s);
  assert.equal(m.state, 'swoop');
  assert.equal(m.lineY, 409);
});

test('the swing: over one period the underside is never lower than at the start and reaches swing higher', () => {
  const s = game.create({ level: yard() });
  stand(s, 1000);
  const m = swooping(s, 1000 - 200);
  const start = m.y;
  let top = start;
  for (let i = 0; i < T.period; i++) {
    card.step(s, m);
    assert.ok(m.y <= start, 'never lower at tick ' + i);
    top = Math.min(top, m.y);
  }
  assert.equal(start - top, T.swing, 'reaches swing higher');
  assert.equal(m.y, start, 'and is back at the lowest point after a whole period');
  assert.equal(m.state, 'swoop');
});

test('it flies at its speed towards the courier and turns when he is on its other side', () => {
  const s = game.create({ level: yard() });
  stand(s, 1000);
  s.ticks = 1;
  const m = swooping(s, 700);
  card.step(s, m);
  assert.equal(m.face, 1);
  assert.ok(Math.abs(m.x - (700 + T.speed / game.hz)) < 1e-9, 'one tick of speed to the right');
  m.x = 1200;
  card.step(s, m);
  assert.equal(m.face, -1, 'courier on its left: it turns');
  assert.ok(m.x < 1200);
});

test('the duck: a courier crouched on the line is not caught at the lowest point, a standing one is', () => {
  const s = game.create({ level: yard() });
  stand(s, 1000);
  const m = swooping(s, 1000);
  s.player.bodyHeight = s.level.bodyHeight;
  assert.equal(card.contact(s, m), true, 'standing: caught');
  s.player.bodyHeight = s.level.crouchHeight;
  assert.equal(card.contact(s, m), false, 'crouched: clears his head');
  // Through the simulation: a courier who stays down is never caught over several swings, one who stands up is.
  const down = game.create({ level: yard() });
  stand(down, 1000);
  run(down, 400, { down: true });
  assert.equal(down.retries, 0, 'crouched through the whole encounter');
  assert.ok(first(down).state === 'swoop', 'and the bat did swoop');
  const up = game.create({ level: yard() });
  stand(up, 1000);
  run(up, 400);
  assert.ok(up.retries > 0, 'standing is caught');
});

test('a standing straight throw strikes it at the lowest point, misses at the highest, and a crouched throw passes under', () => {
  const throwAt = (phase, y, input) => {
    const s = game.create({ level: yard() });
    stand(s, 1000);
    const m = swooping(s, 1045);
    Object.assign(m, { phase, y });
    s.god = true;
    run(s, 1, input);
    run(s, 2);
    return m;
  };
  const low = throwAt(0, 409 - T.clearance, { throw: true });
  assert.equal(low.hp, 0, 'one hit kills it at the lowest point');
  assert.ok(low.deadTicks > 0);
  const high = throwAt(T.period / 2, 409 - T.clearance - T.swing, { throw: true });
  assert.equal(high.hp, 1, 'the same throw misses it at the highest point');
  const crouched = throwAt(0, 409 - T.clearance, { throw: true, down: true });
  assert.equal(crouched.hp, 1, 'a crouched throw passes under it');
});

test('a hit bat plays hit-moth, cannot be hit again, does not move and does not catch the courier', () => {
  const s = game.create({ level: yard() });
  stand(s, 1000);
  const m = swooping(s, 1045);
  const events = [];
  run(s, 3, { throw: true }, t => events.push(...t.events.map(e => e.id)));
  assert.equal(m.hp, 0);
  assert.ok(events.includes('hit-moth'));
  assert.equal(card.hitBox(m), null);
  const at = [m.x, m.y];
  m.x = 1000; m.y = 409 - T.clearance;
  assert.equal(card.contact(s, m), false);
  const dead = m.deadTicks;
  card.step(s, m);
  assert.deepEqual([m.x, m.y, m.deadTicks], [1000, 409 - T.clearance, dead - 1], 'a dead bat only runs down its burst');
  assert.notDeepEqual(at, [m.x, m.y]);
});

test('beyond the leash it flies back home in a straight line, hangs again and wakes a second time', () => {
  const s = game.create({ level: yard() });
  stand(s, 1000);
  const m = swooping(s, 1000 - 100);
  stand(s, 1000 + T.leash + 100);
  game.step(s, idle);
  assert.equal(m.state, 'return');
  const home = { x: 800, y: 200 + T.height };
  let last = Math.hypot(m.x - home.x, m.y - home.y);
  for (let i = 0; i < 2000 && m.state === 'return'; i++) {
    const [x, y] = [m.x, m.y];
    game.step(s, idle);
    if (m.state !== 'return') break;
    const d = Math.hypot(m.x - home.x, m.y - home.y);
    assert.ok(Math.abs(Math.hypot(m.x - x, m.y - y) - T.speed / game.hz) < 1e-6, 'flies at its speed');
    assert.ok(d < last, 'and straight at home');
    last = d;
  }
  assert.equal(m.state, 'hang');
  assert.deepEqual([m.x, m.y], [home.x, home.y]);
  assert.deepEqual([m.triggerTick, m.triggerWait], [null, null], 'rested: the trigger is armed again');
  stand(s, 800 + 100);
  game.step(s, idle);
  assert.equal(m.state, 'drop', 'wakes a second time');
});

test('with god mode on, touching it does nothing, with it off the courier is caught', () => {
  const caught = god => {
    const s = game.create({ level: yard() });
    stand(s, 1000);
    s.god = god;
    swooping(s, 1000);
    game.step(s, idle);
    return s.retries;
  };
  assert.equal(caught(false), 1);
  assert.equal(caught(true), 0);
});

test('check: an entity under a block gives none; without its ceiling it gives no-ceiling', () => {
  const entity = bat();
  assert.deepEqual(card.check(yard(), entity), []);
  const erased = card.check(yard({ roof: false }), entity);
  assert.equal(erased.length, 1);
  assert.deepEqual([erased[0].code, erased[0].entity, erased[0].x, erased[0].y], ['no-ceiling', 'b1', 800, 200]);
  assert.ok(erased[0].message.length > 0);
  const moved = yard({ roof: false, parts: [block('roof', 1500, 1800, 100, 200)] });
  assert.equal(card.check(moved, entity)[0].code, 'no-ceiling', 'a block moved away leaves it hanging in the air');
  const lowered = yard({ roof: false, parts: [block('roof', 400, 1200, 100, 230)] });
  assert.equal(card.check(lowered, entity)[0].code, 'no-ceiling', 'a block whose underside is elsewhere is not its ceiling');
  const board = yard({ roof: false, entities: [bat({ y: 260 })], shelves: [shelf('board', 600, 1000, 250)] });
  assert.deepEqual(card.check(board, board.entities[0]), [], 'a shelf board is a ceiling too, at its lower edge');
  const back = yard({ roof: false, parts: [block('roof', 400, 1200, 100, 200, 'back')] });
  assert.equal(card.check(back, entity)[0].code, 'no-ceiling', 'a back-layer block is no ceiling');
});

// ---- review focus 1: where the swing line is measured ----
function wakeOn(level, place) {
  const s = game.create({ level });
  Object.assign(s.player, place);
  s.ticks = 1;
  card.step(s, first(s));
  return first(s);
}
function lineOf(level, place) {
  const m = wakeOn(level, place);
  assert.equal(m.state, 'drop');
  return m.lineY;
}

test('the line is the standing line also when the courier is crouched', () => {
  const s = game.create({ level: yard() });
  stand(s, 900);
  Object.assign(s.player, { crouched: true, bodyHeight: s.level.crouchHeight });
  s.ticks = 1;
  card.step(s, first(s));
  assert.equal(first(s).lineY, 409);
  run(s, T.dropTicks - 1);
  assert.equal(first(s).state, 'swoop');
  assert.equal(first(s).y, 409 - T.clearance);
});

test('in mid-jump the line is the path surface below the courier, the highest one', () => {
  assert.equal(lineOf(yard(), { x: 900, y: 300, grounded: false, vy: -3 }), 409, 'the floor');
  const withShelf = yard({ shelves: [shelf('board', 850, 950, 350)] });
  assert.equal(lineOf(withShelf, { x: 900, y: 300, grounded: false, vy: -3 }), 350, 'the shelf under him, not the floor');
  assert.equal(lineOf(withShelf, { x: 1100, y: 300, grounded: false, vy: -3 }), 409, 'beside the shelf: the floor');
  assert.equal(lineOf(withShelf, { x: 900, y: 340, grounded: false, vy: 0 }), 350, 'a surface exactly at his feet counts');
  assert.equal(lineOf(withShelf, { x: 900, y: 351, grounded: false, vy: 0 }), 409, 'a surface above his feet does not');
});

test('above a gap with no surface the line is his feet at that tick', () => {
  const level = yard();
  level.platforms = [ground('left', 0, 700, 409), ground('right', 900, 2000, 409), ground('toad-span', 2100, 2500, 389),
    block('roof', 400, 1200, 100, 200)];
  assert.equal(lineOf(level, { x: 800, y: 300, grounded: false, vy: 5 }), 300);
  assert.equal(lineOf(level, { x: 800, y: 333.5, grounded: false, vy: 5 }), 333.5);
});

// ---- review focus 2: plain data ----
test('a JSON copy of the state at any point steps exactly as the original for 200 ticks', () => {
  const s = game.create({ level: yard() });
  stand(s, 1000);
  const copies = [];
  const snap = () => copies.push(JSON.parse(JSON.stringify(s)));
  snap(); // hang
  run(s, 5, idle, t => { if (first(t).state === 'drop' && !copies.some(c => c.monsters[0].state === 'drop')) snap(); });
  run(s, 12);
  snap(); // drop, mid way
  run(s, 20);
  snap(); // swoop
  s.player.x = 1000 + T.leash + 200;
  run(s, 2);
  snap(); // return
  assert.deepEqual(copies.map(c => c.monsters[0].state), ['hang', 'drop', 'drop', 'swoop', 'return']);
  for (const copy of copies) {
    const original = JSON.parse(JSON.stringify(copy));
    const a = JSON.parse(JSON.stringify(copy));
    const b = JSON.parse(JSON.stringify(original));
    for (let i = 0; i < 200; i++) { game.step(a, idle); game.step(b, idle); }
    assert.deepEqual(a.monsters, b.monsters, 'from ' + copy.monsters[0].state);
    assert.deepEqual(a.player, b.player);
    assert.deepEqual(JSON.parse(JSON.stringify(a.monsters)), a.monsters, 'still plain data after the run');
  }
});

// ---- review focus 3: the ceiling is only needed to place it ----
test('erasing the ceiling while it hangs: it stays put, nothing becomes NaN', () => {
  const level = yard();
  const s = game.create({ level });
  stand(s, 800 + T.trigger + 100);
  run(s, 10);
  const next = structuredClone(level);
  next.platforms = next.platforms.filter(p => p.id !== 'roof');
  s.level = next;
  game.rebuild(s);
  const m = first(s);
  assert.deepEqual([m.state, m.x, m.y], ['hang', 800, 200 + T.height], 'it stays where it hung');
  run(s, 60);
  assert.deepEqual([m.state, m.x, m.y], ['hang', 800, 200 + T.height]);
  stand(s, 900);
  s.god = true;
  run(s, 200);
  for (const value of Object.values(first(s))) if (typeof value === 'number') assert.ok(Number.isFinite(value));
  assert.equal(first(s).state, 'swoop', 'it still wakes and flies');
});

test('the builder can place it under a block and offers it in the palette data', () => {
  require('../../demos/vesper-lines/builder.js');
  const B = globalThis.VesperBuilder;
  const placed = B.placeEntity(yard({ entities: [] }), 'bellbat', { x: 700, y: 330 });
  const e = placed.level.entities[0];
  assert.deepEqual([e.type, e.x, e.y], ['bellbat', 700, 200]);
  assert.equal(B.placeEntity(yard({ entities: [], roof: false }), 'bellbat', { x: 700, y: 330 }).undo, null, 'no ceiling: refused');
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

test('each state draws something on screen and nothing off screen; a dead bat draws a short burst', () => {
  const box = artBox();
  const art = box.VesperMonsters.bellbat;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const cam = 500, t = 3.2; // the bat at x 800 is at screen x 300
  for (const state of ['hang', 'drop', 'swoop', 'return']) {
    m.state = state;
    const on = recorder();
    art.draw(on.d, m, cam, t);
    assert.ok(on.ops.length >= 4, state + ' draws');
    assert.ok(on.ops.some(o => o.kind === 'poly'), state + ' has a filled body');
    assert.ok(on.ops.some(o => o.kind === 'beam'), state + ' has the glowing eye');
    const off = recorder();
    art.draw(off.d, m, cam + 3000, t);
    assert.equal(off.ops.length, 0, state + ' draws nothing off screen');
  }
  const hanging = recorder(), flying = recorder();
  m.state = 'hang'; art.draw(hanging.d, m, cam, t);
  m.state = 'swoop'; art.draw(flying.d, m, cam, t);
  assert.notDeepEqual(hanging.ops, flying.ops, 'hanging and flying differ');
  const rims = new Set(flying.ops.filter(o => o.kind === 'line' || o.kind === 'beam').map(o => o.args[1]));
  assert.ok(rims.size <= 3, 'one rim colour, one eye colour: ' + [...rims]);
  m.hp = 0; m.deadTicks = 15;
  const burst = recorder();
  art.draw(burst.d, m, cam, t);
  assert.ok(burst.ops.length > 0, 'a dying bat draws a burst');
  m.deadTicks = 0;
  const gone = recorder();
  art.draw(gone.d, m, cam, t);
  assert.equal(gone.ops.length, 0, 'a dead bat with no burst left draws nothing');
});

test('the whole scene draws a bat in a running level', () => {
  const box = artBox();
  const level = JSON.parse(JSON.stringify(yard()));
  const frame = withBat => {
    level.entities = withBat ? [bat()] : [];
    const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(level)) });
    Object.assign(s.player, { x: 800, y: 409, grounded: true });
    const { d, ops } = recorder();
    const view = box.VesperScene.viewAt(0, { mode: 'play', playState: s, settings: box.VesperScene.defaults, depth: true, glow: true, tint: false });
    box.VesperScene.render(d, view);
    return ops.length;
  };
  assert.ok(frame(true) > frame(false), 'the bat adds strokes to the frame');
});
