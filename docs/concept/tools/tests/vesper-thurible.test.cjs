// The Thurible card: it hovers and sways at its place, opens on a fixed rhythm, lets a smoke cloud fall that catches the courier,
// and dies to two hits. Its rhythm is a function of the world tick, not of when it was made.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
const game = globalThis.VesperPlay;
const crossing = globalThis.VesperLevels.crossing;
const card = globalThis.VesperMonsters.thurible;
const T = card?.tuning;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom, layer = 'path') => ({ id, kind: 'block', layer, x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const thurible = (extra = {}) => ({ id: 't1', type: 'thurible', x: 800, y: 200, face: 1, ...extra });
// A floor at 409 from 0 to 2000. The thurible hangs at 800,200, its body from 178 to 222.
function yard({ entities = [thurible()], platforms, shelves = [] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = platforms ?? [ground('floor', 0, 2000, 409), ground('toad-span', 2100, 2500, 389)];
  level.shelves = [shelf('perch', 2168, 2232, 284), ...shelves];
  level.entities = entities;
  level.belfry.lantern = 'none';
  return level;
}
const pit = () => yard({ platforms: [ground('left', 0, 600, 409), ground('right', 1000, 2000, 409), ground('toad-span', 2100, 2500, 389)] });
const idle = {};
function run(s, ticks, input = idle, each = () => {}) {
  for (let i = 0; i < ticks; ++i) { game.step(s, typeof input === 'function' ? input(i) : input); each(s, i); }
  return s;
}
const stand = (s, x, y = 409) => Object.assign(s.player, { x, y, grounded: true, vy: 0 });
const first = s => s.monsters[0];
// The next step has this phase (for a thurible with offset 0).
const phaseNext = (s, phase) => { s.ticks = phase - 1 + T.period * 10; };
const bottom = m => m.y + T.height / 2;

test('the card has an id, an air placement, a text and one frozen set of tuning numbers', () => {
  assert.ok(card, 'VesperMonsters.thurible exists');
  assert.equal(card.id, 'thurible');
  assert.equal(card.placement, 'air');
  assert.ok(card.label.length > 0 && card.explain.length > 20);
  assert.ok(Object.isFrozen(card.tuning));
  for (const key of ['period', 'openTicks', 'warnTicks', 'cloudSpeed', 'cloudMax', 'cloudWidth', 'cloudHeight', 'sway', 'fadeTicks', 'width', 'height', 'upReach']) {
    assert.ok(Number.isFinite(T[key]) && T[key] > 0, key);
  }
  assert.equal(T.period, 150);
  assert.equal(T.openTicks, 50);
  assert.equal(T.warnTicks, 30);
  assert.equal(T.cloudSpeed, 180);
  assert.equal(T.cloudMax, 420);
  assert.equal(T.cloudWidth, 44);
  assert.ok(T.warnTicks < T.openTicks && T.openTicks < T.period);
  assert.ok(Object.keys(globalThis.VesperMonsters).includes('thurible'), 'it is in the registry, so the palette lists it');
});

test('a new thurible is plain data: closed, no cloud, two hit points, a body hit box', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.equal(s.monsters.length, 1);
  assert.deepEqual([m.card, m.x, m.y, m.hp, m.open, m.cloud], ['thurible', 800, 200, 2, false, null]);
  assert.deepEqual([m.period, m.offset], [T.period, 0]);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
  const box = card.hitBox(m);
  assert.deepEqual([box.x2 - box.x1, box.y2 - box.y1], [T.width, T.height]);
  assert.deepEqual([(box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2], [800, 200]);
});

test('the body stays within sway of its home for 600 ticks, wherever the courier is', () => {
  for (const where of [100, 800, 1500]) {
    const s = game.create({ level: yard() });
    stand(s, where);
    s.god = true;
    const m = first(s);
    let moved = 0;
    run(s, 600, idle, () => {
      assert.ok(Math.abs(m.x - 800) <= T.sway && Math.abs(m.y - 200) <= T.sway, 'within sway at tick ' + s.ticks);
      moved = Math.max(moved, Math.abs(m.x - 800) + Math.abs(m.y - 200));
    });
    assert.ok(moved > 1, 'it does sway, courier at ' + where);
    assert.equal(m.homeX, 800);
  }
});

test('a cloud appears once per period, warnTicks after open turns true, below the body', () => {
  const s = game.create({ level: yard() });
  s.god = true;
  stand(s, 100);
  const m = first(s);
  phaseNext(s, T.period - 1);
  let openAt = [], cloudAt = [], was = false, hadCloud = false;
  run(s, T.period * 3, idle, t => {
    if (m.open && !was) openAt.push(t.ticks);
    was = m.open;
    if (m.cloud && !hadCloud) {
      cloudAt.push(t.ticks);
      assert.ok(m.cloud.startY >= bottom(m) - 1e-9, 'it leaves the lower end of the body');
      assert.ok(Math.abs(m.cloud.x - m.x) < 1e-9, 'straight under the body');
    }
    hadCloud = !!m.cloud;
  });
  assert.equal(openAt.length, 3);
  assert.equal(cloudAt.length, 3, 'one cloud per period');
  openAt.forEach((t, i) => assert.equal(cloudAt[i] - t, T.warnTicks, 'the cloud drops warnTicks after it opened'));
  assert.equal(openAt[1] - openAt[0], T.period);
});

test('open is true for openTicks of every period', () => {
  const s = game.create({ level: yard() });
  stand(s, 100); s.god = true;
  let open = 0;
  run(s, T.period * 2, idle, () => { if (first(s).open) open++; });
  assert.equal(open, T.openTicks * 2);
});

test('a cloud over stone stops at the surface and then fades away', () => {
  const s = game.create({ level: yard() });
  s.god = true; stand(s, 100);
  const m = first(s);
  let landed = null, fadeSeen = 0, gone = false, last = null;
  run(s, T.period, idle, () => {
    if (m.cloud && m.cloud.fadeTicks > 0) { fadeSeen++; landed ??= { y: m.cloud.y }; assert.equal(m.cloud.y, 409, 'it rests on the stone while it fades'); }
    if (last && !m.cloud) gone = true;
    last = m.cloud;
  });
  assert.equal(landed.y, 409);
  assert.ok(fadeSeen >= 3 && fadeSeen <= T.fadeTicks);
  assert.ok(gone, 'and it is gone afterwards');
});

test('a cloud stops on a shelf board it falls on', () => {
  const level = yard({ shelves: [shelf('board', 760, 840, 300)] });
  const s = game.create({ level });
  s.god = true; stand(s, 100);
  const m = first(s);
  phaseNext(s, T.warnTicks);
  run(s, 1);
  assert.ok(m.cloud);
  let guard = 0;
  while (m.cloud.fadeTicks === 0 && guard++ < 200) run(s, 1);
  assert.equal(m.cloud.y, 300, 'the board stops it, not the floor');
  assert.ok(m.cloud.fadeTicks > 0);
});

test('a cloud over a gap ends after cloudMax', () => {
  const s = game.create({ level: pit() });
  s.god = true; stand(s, 100);
  const m = first(s);
  phaseNext(s, T.warnTicks);
  run(s, 1);
  const start = m.cloud.startY;
  assert.equal(m.cloud.fadeTicks, 0, 'falling');
  let guard = 0;
  while (m.cloud.fadeTicks === 0 && guard++ < 1000) run(s, 1);
  assert.ok(Math.abs(m.cloud.y - start - T.cloudMax) < 1e-9, 'it has fallen cloudMax and no more');
  assert.ok(Math.abs(guard * T.cloudSpeed / game.hz - T.cloudMax) < T.cloudSpeed / game.hz + 1e-9);
  let after = 0;
  while (m.cloud && after++ < 100) run(s, 1);
  assert.equal(m.cloud, null);
  assert.ok(after <= T.fadeTicks + 1);
});

test('the cloud catches a courier it touches, not before it arrives and not while it fades', () => {
  const s = game.create({ level: yard() });
  stand(s, 800);
  const m = first(s);
  m.cloud = { x: 800, y: 260, startY: 222, fadeTicks: 0 };
  assert.equal(card.contact(s, m), false, 'still above his head (feet 409, head ' + (409 - s.player.bodyHeight) + ')');
  m.cloud.y = 409 - s.player.bodyHeight + T.cloudHeight + 5;
  assert.equal(card.contact(s, m), true, 'its lower end is in his head');
  m.cloud.y = 409;
  assert.equal(card.contact(s, m), true, 'on the stone at his feet');
  m.cloud.fadeTicks = 3;
  assert.equal(card.contact(s, m), false, 'a fading cloud no longer catches');
  m.cloud.fadeTicks = 0;
  stand(s, 800 + T.cloudWidth / 2 + s.level.bodyHalfWidth + 1);
  assert.equal(card.contact(s, m), false, 'beside it');
  stand(s, 800 + T.cloudWidth / 2 + s.level.bodyHalfWidth - 1);
  assert.equal(card.contact(s, m), true, 'touching its edge');
});

test('through the simulation: standing under the thurible is caught, running through the closed part is not', () => {
  const caught = create => {
    const s = game.create({ level: yard() });
    stand(s, 800);
    create(s);
    return s;
  };
  const under = caught(() => {});
  run(under, T.period);
  assert.ok(under.retries > 0, 'a courier who waits under it is caught by the cloud');
  const quiet = caught(s => phaseNext(s, T.openTicks + 10));
  run(quiet, T.period - T.openTicks - 20);
  assert.equal(quiet.retries, 0, 'standing under it in the closed part is safe');
  assert.equal(first(quiet).cloud, null);
  const through = caught(s => { phaseNext(s, T.openTicks + 10); stand(s, 700); });
  run(through, 30, { right: true });
  assert.ok(through.player.x > 800 + 50, 'he ran through');
  assert.equal(through.retries, 0);
});

test('touching the body catches the courier; with god mode on it does nothing', () => {
  const caught = god => {
    const s = game.create({ level: yard({ entities: [thurible({ y: 330 })] }) });
    stand(s, 800);
    s.god = god;
    const m = first(s);
    assert.equal(card.contact(s, m), true, 'the head (feet 409, 69 tall, up to 340) is inside the body down to 352');
    run(s, 1);
    return s.retries;
  };
  assert.equal(caught(false), 1);
  assert.equal(caught(true), 0);
  const s = game.create({ level: yard({ entities: [thurible({ y: 200 })] }) });
  stand(s, 800);
  assert.equal(card.contact(s, first(s)), false, 'a body well above his head');
});

test('the upward throw from below hits at a height the reach allows; two hits kill it, the cloud dies with it', () => {
  const env = globalThis.VesperReach.envelope();
  assert.ok(env.rise > 0);
  const place = depth => game.create({ level: yard({ entities: [thurible({ y: 409 - depth - T.height / 2 })] }) });
  // The standing upward throw reaches T.upReach above his feet: a body whose lower edge is there is struck, one a little higher is not.
  const hits = depth => {
    const s = place(depth);
    stand(s, 800); s.god = true;
    run(s, 1, { up: true, throw: true });
    run(s, 30);
    return first(s).hp;
  };
  assert.equal(hits(T.upReach), 1, 'at the reach');
  assert.equal(hits(T.upReach + 20), 2, 'just beyond');
  assert.equal(hits(60), 1, 'close above');
  const s = place(200);
  stand(s, 800); s.god = true;
  const m = first(s);
  const events = [];
  run(s, 1, { up: true, throw: true }, t => events.push(...t.events.map(e => e.id)));
  run(s, 30, idle, t => events.push(...t.events.map(e => e.id)));
  assert.equal(m.hp, 1);
  assert.ok(events.includes('hit-censer'), 'the first hit sounds hit-censer');
  assert.ok(!events.includes('break-scarab'));
  m.cloud = { x: 800, y: 300, startY: 222, fadeTicks: 0 };
  run(s, 1, { up: true, throw: true }, t => events.push(...t.events.map(e => e.id)));
  run(s, 30, idle, t => events.push(...t.events.map(e => e.id)));
  assert.equal(m.hp, 0);
  assert.ok(events.includes('break-scarab'), 'the kill sounds break-scarab');
  assert.equal(m.cloud, null, 'a cloud dies with its thurible');
  assert.equal(card.hitBox(m), null);
  assert.ok(m.deadTicks > 0);
  assert.equal(card.contact(s, m), false);
});

test('a throw passes through the cloud and the cloud is unchanged by it', () => {
  const s = game.create({ level: yard({ entities: [thurible({ y: 409 - 250 })] }) });
  stand(s, 800); s.god = true;
  const m = first(s);
  m.cloud = { x: 800, y: 330, startY: 222, fadeTicks: 0 };
  phaseNext(s, T.openTicks + 20);
  run(s, 1, { up: true, throw: true });
  run(s, 3);
  assert.ok(s.shots.length === 0 || s.shots[0].y < m.cloud.y, 'the shot is past the cloud or spent');
  assert.equal(m.cloud.fadeTicks, 0, 'the throw did not stop the cloud');
  assert.ok(m.cloud.y > 330, 'the cloud fell on by itself');
  run(s, 30);
  assert.equal(m.hp, 1, 'the throw went through the cloud and reached the body');
  assert.equal(m.cloud.x, 800);
});

test('period and offset shift the rhythm: two thuribles alternate', () => {
  const level = yard({ entities: [thurible({ id: 'a', x: 600 }), thurible({ id: 'b', x: 1000, offset: T.period / 2 })] });
  const s = game.create({ level });
  stand(s, 100); s.god = true;
  const [a, b] = s.monsters;
  assert.equal(b.offset, T.period / 2);
  const cloudAt = { a: [], b: [] }, had = { a: false, b: false };
  run(s, T.period * 2, idle, t => {
    assert.ok(!(a.open && b.open), 'never open together at tick ' + t.ticks);
    for (const [k, m] of [['a', a], ['b', b]]) { if (m.cloud && !had[k]) cloudAt[k].push(t.ticks); had[k] = !!m.cloud; }
  });
  assert.equal(cloudAt.a.length, 2);
  assert.equal(cloudAt.b.length, 2);
  assert.equal(cloudAt.b[0] - cloudAt.a[0], T.period / 2);
});

test('a custom period changes how often it opens', () => {
  const s = game.create({ level: yard({ entities: [thurible({ period: 90 })] }) });
  stand(s, 100); s.god = true;
  const m = first(s);
  assert.equal(m.period, 90);
  let clouds = 0, had = false;
  run(s, 360, idle, () => { if (m.cloud && !had) clouds++; had = !!m.cloud; });
  assert.equal(clouds, 4);
});

test('a respawn does not shift the rhythm: the phase follows the world tick', () => {
  const s = game.create({ level: yard({ entities: [thurible({ offset: 17 })] }) });
  stand(s, 100); s.god = true;
  run(s, 233);
  game.placeCourier(s, { x: 100, y: 409 });
  assert.equal(first(s).cloud, null, 'a new instance starts without a cloud');
  for (let i = 0; i < 300; i++) {
    game.step(s, idle);
    const phase = (s.ticks + 17) % T.period;
    assert.equal(first(s).open, phase < T.openTicks, 'tick ' + s.ticks);
    assert.equal(first(s).phase, phase);
  }
});

// ---- the level check ----
test('check: a body in stone gives in-stone, one in the open gives nothing', () => {
  assert.deepEqual(card.check(yard(), thurible()), []);
  const inStone = yard({ platforms: [ground('floor', 0, 2000, 409), ground('toad-span', 2100, 2500, 389), block('wall', 700, 900, 150, 250)] });
  const found = card.check(inStone, thurible());
  assert.equal(found.length, 1);
  assert.deepEqual([found[0].code, found[0].entity, found[0].x, found[0].y], ['in-stone', 't1', 800, 200]);
  assert.ok(found[0].message.length > 0);
  const back = yard({ platforms: [ground('floor', 0, 2000, 409), ground('toad-span', 2100, 2500, 389), block('wall', 700, 900, 150, 250, 'back')] });
  assert.deepEqual(card.check(back, thurible()), [], 'a back-layer block is no stone');
});

test('check: a body higher than the upward throw reaches from every surface below gives out-of-throw as info', () => {
  const env = globalThis.VesperReach.envelope();
  const reach = env.rise + T.upReach;
  const at = depth => thurible({ y: 409 - depth - T.height / 2 });
  const level = yard();
  const near = card.check(level, at(reach - 5), { envelope: env });
  assert.deepEqual(near, [], 'within a jump and a throw');
  const far = card.check(level, at(reach + 5), { envelope: env });
  assert.equal(far.length, 1);
  assert.deepEqual([far[0].code, far[0].severity, far[0].entity], ['out-of-throw', 'info', 't1']);
  const withShelf = yard({ shelves: [shelf('board', 700, 900, 409 - reach)] });
  assert.deepEqual(card.check(withShelf, at(reach + 5), { envelope: env }), [], 'a surface that is near enough below it');
  assert.deepEqual(card.check(level, at(reach + 5)), [], 'without an envelope given the rule does not judge (the game logic knows no reach tool)');
  assert.deepEqual(card.check(pit(), at(reach + 5), { envelope: env }), [], 'with no surface under it the rule does not judge');
  const builder = require('../../demos/vesper-lines/builder.js') && globalThis.VesperBuilder;
  const warned = builder.checkLevel(yard({ entities: [at(reach + 5)] }));
  assert.ok(warned.some(w => w.id === 'out-of-throw:t1' && w.severity === 'info'), 'the builder lists it');
});

// ---- review focus 4: no surface below; killed while the cloud falls ----
test('over a pit it is killed while the cloud falls: the cloud goes with it and the state stays plain', () => {
  const s = game.create({ level: pit() });
  s.god = true; stand(s, 100);
  const m = first(s);
  phaseNext(s, T.warnTicks);
  run(s, 40);
  assert.ok(m.cloud && m.cloud.fadeTicks === 0 && m.cloud.y > m.cloud.startY, 'the cloud is falling');
  card.hurt(s, m, { up: true });
  card.hurt(s, m, { up: true });
  assert.equal(m.hp, 0);
  assert.equal(m.cloud, null);
  run(s, 600);
  assert.equal(m.cloud, null, 'no new cloud from a dead thurible');
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
  for (const value of Object.values(m)) if (typeof value === 'number') assert.ok(Number.isFinite(value));
  assert.equal(m.deadTicks, 0);
});

test('over a pit the cloud falls its distance with nothing to stop it, and the state stays finite', () => {
  const s = game.create({ level: pit() });
  s.god = true; stand(s, 100);
  const m = first(s);
  run(s, T.period * 4);
  for (const value of [...Object.values(m), ...Object.values(m.cloud ?? {})]) if (typeof value === 'number') assert.ok(Number.isFinite(value));
});

// ---- review focus 2: plain data ----
test('a JSON copy of the state, with and without a cloud, steps exactly as the original for 300 ticks', () => {
  const s = game.create({ level: yard() });
  stand(s, 800);
  s.god = true;
  const copies = [];
  const snap = () => copies.push(JSON.parse(JSON.stringify(s)));
  snap(); // phase 0, closed, no cloud
  run(s, T.warnTicks + 20, idle, () => {});
  snap(); // cloud falling
  run(s, 60);
  snap(); // cloud fading or gone
  run(s, T.period);
  snap();
  assert.ok(copies[1].monsters[0].cloud, 'a copy with a falling cloud');
  assert.equal(copies[0].monsters[0].cloud, null, 'a copy without');
  for (const copy of copies) {
    const a = JSON.parse(JSON.stringify(copy)), b = JSON.parse(JSON.stringify(copy));
    for (let i = 0; i < 300; i++) { game.step(a, idle); game.step(b, idle); }
    assert.deepEqual(a.monsters, b.monsters);
    assert.deepEqual(a.player, b.player);
    assert.deepEqual(JSON.parse(JSON.stringify(a.monsters)), a.monsters, 'still plain data');
  }
  // And a copy continues exactly as the original, which was never copied.
  const original = game.create({ level: yard() });
  stand(original, 800); original.god = true;
  run(original, 55);
  const twin = JSON.parse(JSON.stringify(original));
  run(original, 300); run(twin, 300);
  assert.deepEqual(twin.monsters, original.monsters);
});

test('the gargoyle slot stays after the monsters and the cloud is not a new list in the state', () => {
  const s = game.create({ level: yard() });
  assert.deepEqual(Object.keys(s).filter(k => /cloud/i.test(k)), []);
  assert.ok(Array.isArray(s.monsters));
});

test('the builder places it in the air and a rebuild keeps an untouched one running', () => {
  require('../../demos/vesper-lines/builder.js');
  const B = globalThis.VesperBuilder;
  const placed = B.placeEntity(yard({ entities: [] }), 'thurible', { x: 700, y: 300 });
  const e = placed.level.entities[0];
  assert.deepEqual([e.type, e.x, e.y], ['thurible', 700, 300], 'it stays where it was clicked');
  const s = game.create({ level: yard() });
  stand(s, 100); s.god = true;
  run(s, T.warnTicks + 10);
  const cloud = JSON.stringify(first(s).cloud);
  game.rebuild(s);
  assert.equal(JSON.stringify(first(s).cloud), cloud);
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
const draws = (art, m, cam, t) => { const r = recorder(); art.draw(r.d, m, cam, t); return r.ops; };

test('each state draws something on screen and nothing off screen; closed, opening and open differ', () => {
  const box = artBox();
  const art = box.VesperMonsters.thurible, TT = art.tuning;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const cam = 500, t = 2.7; // x 800 is at screen 300
  const at = (phase, open) => Object.assign(m, { phase, open });
  const closed = draws(art, at(TT.openTicks + 40, false), cam, t);
  const opening = draws(art, at(5, true), cam, t);
  const ready = draws(art, at(TT.warnTicks + 5, true), cam, t);
  for (const ops of [closed, opening, ready]) {
    assert.ok(ops.length >= 8);
    assert.ok(ops.some(o => o.kind === 'poly'), 'a filled shell');
    assert.ok(ops.some(o => o.kind === 'beam'), 'the glowing eye');
  }
  assert.notDeepEqual(closed, opening, 'the crescents part when it opens');
  assert.notDeepEqual(opening, ready, 'the eye brightens during the warning');
  assert.equal(draws(art, at(5, true), cam + 3000, t).length, 0, 'nothing off screen');
  const hurt = (m.hp = 1, draws(art, at(TT.openTicks + 40, false), cam, t));
  assert.notDeepEqual(hurt, closed, 'a wounded thurible shows a crack');
  m.hp = 0; m.deadTicks = 15;
  assert.ok(draws(art, m, cam, t).length > 0, 'a dying one draws a burst');
  m.deadTicks = 0;
  assert.equal(draws(art, m, cam, t).length, 0);
});

test('the cloud is drawn as soft stacked strokes with no solid fill, and fades out', () => {
  const box = artBox();
  const art = box.VesperMonsters.thurible, TT = art.tuning;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  Object.assign(m, { phase: TT.warnTicks + 5, open: true });
  const without = draws(art, m, 500, 1);
  m.cloud = { x: 800, y: 330, startY: 222, fadeTicks: 0 };
  const falling = draws(art, m, 500, 1);
  const count = (ops, kind) => ops.filter(o => o.kind === kind).length;
  assert.equal(count(falling, 'poly'), count(without, 'poly'), 'the cloud adds no filled polygon');
  assert.equal(count(falling, 'disc'), count(without, 'disc'), 'and no solid disc');
  assert.ok(count(falling, 'line') - count(without, 'line') >= 6, 'several stacked strokes');
  const extra = falling.filter(o => !without.some(w => JSON.stringify(w) === JSON.stringify(o)));
  assert.ok(extra.length >= 6 && extra.every(o => o.args[3] !== undefined && o.args[3] < 1), 'each stroke is see-through');
  const alphaSum = ops => ops.reduce((n, o) => n + (o.args[3] ?? 0), 0);
  m.cloud.fadeTicks = 2;
  const fading = draws(art, m, 500, 1);
  assert.ok(alphaSum(fading) < alphaSum(falling), 'a fading cloud is fainter');
  const offscreen = draws(art, m, 500 + 3000, 1);
  assert.equal(offscreen.length, 0);
});

test('the whole scene draws a thurible in a running level', () => {
  const box = artBox();
  const level = JSON.parse(JSON.stringify(yard()));
  const frame = withIt => {
    level.entities = withIt ? [thurible()] : [];
    const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(level)) });
    Object.assign(s.player, { x: 800, y: 409, grounded: true });
    const { d, ops } = recorder();
    const view = box.VesperScene.viewAt(0, { mode: 'play', playState: s, settings: box.VesperScene.defaults, depth: true, glow: true, tint: false });
    box.VesperScene.render(d, view);
    return ops.length;
  };
  assert.ok(frame(true) > frame(false), 'the thurible adds strokes to the frame');
});
