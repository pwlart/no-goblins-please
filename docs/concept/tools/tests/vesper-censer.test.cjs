// The Ember censer card: it works while the courier is within 800 px, keeps a closed/opening/open/closing beat, throws two aimed
// embers in each open phase, can be hurt only while open, has a harmless body, and its embers live in the instance.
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
const card = globalThis.VesperMonsters.censer;
const T = card?.tuning;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const censer = (extra = {}) => ({ id: 'c1', type: 'censer', x: 1000, y: 409, face: 1, ...extra });
function yard({ entities = [censer()], parts = [], shelves = [], floor = [0, 3000] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', floor[0], floor[1], 409), ground('toad-span', 3100, 3500, 389), ...parts];
  level.shelves = [shelf('perch', 3168, 3232, 284), ...shelves];
  level.entities = entities;
  level.belfry.lantern = 'none';
  delete level.niche; // the crossing's niche would stand in the way of the arcs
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
// Steps only the card, the courier held at `courierX` (and `courierY`).
function cardRun(s, ticks, courierX, courierY = 409, each = () => {}) {
  const m = first(s);
  for (let i = 0; i < ticks; ++i) { stand(s, courierX, courierY); s.ticks++; card.step(s, m); each(m, i); }
}
const CYCLE = T.closedTicks + T.openingTicks + T.openTicks + T.closingTicks;
// A censer whose open phase has just begun (the first ember is in the air), the courier held `gap` px left of it.
function justOpen(gap = 300, level = yard(), courierY = 409) {
  const s = game.create({ level });
  cardRun(s, T.closedTicks + T.openingTicks, 1000 - gap, courierY);
  assert.deepEqual([first(s).phase, first(s).ticks], ['open', 0]);
  return s;
}
// Ticks an ember takes to come back down `drop` px below its start, worked out here from the tuning alone.
function flight(drop) {
  let y = 0, v = -T.launch, top = 0, down = null;
  for (let k = 1; k <= 200 && down === null; ++k) {
    v = Math.min(v + T.gravity, T.maxFall); y += v; top = Math.min(top, y);
    if (v > 0 && y >= drop) down = k;
  }
  return drop < top ? T.arcTicks : down;
}
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

test('the card has an id, a ground placement, a label, a text and frozen tuning', () => {
  assert.ok(card, 'VesperMonsters.censer exists');
  assert.equal(card.id, 'censer');
  assert.equal(card.label, 'Ember censer');
  assert.equal(card.placement, 'ground');
  assert.ok(card.explain.length > 20);
  assert.ok(Object.isFrozen(card.tuning));
  assert.deepEqual([T.width, T.height, T.hp, T.range, T.closedTicks, T.openingTicks, T.openTicks, T.closingTicks, T.throwEvery],
    [40, 50, 3, 800, 120, 20, 60, 20, 30]);
  assert.deepEqual([T.ember, T.launch, T.gravity, T.maxFall, T.maxSide, T.arcTicks], [15, 8.75, 0.625, 15, 7.5, 48]);
  const keys = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
  assert.ok(keys.includes('censer') && keys.includes('thurible'), 'next to the hovering thurible, not in its place');
  assert.equal(globalThis.VesperMonsters.thurible.label, 'Thurible');
  assert.equal(keys.at(-1), 'gargoyle', 'the gargoyle stays last');
});

test('the instance is plain data: shut, no embers, a hit box of its own size', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
  assert.deepEqual([m.card, m.hp, m.x, m.y, m.phase, m.ticks, m.blocked, m.embers], ['censer', T.hp, 1000, 409, 'closed', 0, 0, []]);
  assert.deepEqual(card.hitBox(m), { x1: 980, y1: 359, x2: 1020, y2: 409 });
  const box = B.boundsOf(yard(), 'c1');
  assert.deepEqual([box.x1, box.y1, box.x2, box.y2], [980, 359, 1020, 409]);
});

test('beyond 800 px across it idles shut; 800 exactly works; height does not matter', () => {
  const far = game.create({ level: yard() });
  cardRun(far, 3 * CYCLE, 1000 - T.range - 1);
  assert.deepEqual([first(far).phase, first(far).ticks, first(far).embers.length], ['closed', 0, 0]);
  cardRun(far, 3 * CYCLE, 1000 + T.range + 1);
  assert.deepEqual([first(far).phase, first(far).ticks], ['closed', 0]);
  const edge = game.create({ level: yard() });
  cardRun(edge, 1, 1000 - T.range);
  assert.equal(first(edge).ticks, 1, 'exactly 800 counts');
  const high = game.create({ level: yard() });
  cardRun(high, 5, 1100, 100);
  assert.equal(first(high).ticks, 5, 'a courier far above it still counts');
});

test('the cycle restarts when the courier leaves and comes back', () => {
  const s = game.create({ level: yard() });
  cardRun(s, T.closedTicks + T.openingTicks + 10, 800);
  assert.deepEqual([first(s).phase, first(s).ticks], ['open', 10]);
  cardRun(s, 1, 1000 - T.range - 1);
  assert.deepEqual([first(s).phase, first(s).ticks], ['closed', 0], 'shut at once');
  cardRun(s, T.closedTicks - 1, 800);
  assert.deepEqual([first(s).phase, first(s).ticks], ['closed', T.closedTicks - 1], 'the count of the closed phase starts again');
  cardRun(s, 1, 800);
  assert.deepEqual([first(s).phase, first(s).ticks], ['opening', 0]);
});

test('the phases last 120, 20, 60 and 20 ticks, in that order, and the beat repeats', () => {
  const s = game.create({ level: yard() });
  const seen = [];
  cardRun(s, 2 * CYCLE, 800, 409, m => seen.push(m.phase));
  const lengths = [];
  let length = 1;
  for (let i = 1; i <= seen.length; i++) {
    if (seen[i] === seen[i - 1]) { length++; continue; }
    lengths.push([seen[i - 1], length]); length = 1;
  }
  // The first closed phase begins one tick earlier (the instance starts in it, shut, with count 0).
  assert.deepEqual(lengths.slice(0, 5), [['closed', 119], ['opening', 20], ['open', 60], ['closing', 20], ['closed', 120]]);
  const t = game.create({ level: yard() });
  cardRun(t, T.closedTicks - 1, 800);
  assert.equal(first(t).phase, 'closed');
  cardRun(t, 1, 800);
  assert.equal(first(t).phase, 'opening', 'tick 120 opens');
  cardRun(t, T.openingTicks - 1, 800);
  assert.equal(first(t).phase, 'opening');
  cardRun(t, 1, 800);
  assert.equal(first(t).phase, 'open', 'tick 140 is open');
  cardRun(t, T.openTicks - 1, 800);
  assert.equal(first(t).phase, 'open');
  cardRun(t, 1, 800);
  assert.equal(first(t).phase, 'closing', 'tick 200 closes');
  cardRun(t, T.closingTicks - 1, 800);
  assert.equal(first(t).phase, 'closing');
  cardRun(t, 1, 800);
  assert.deepEqual([first(t).phase, first(t).ticks], ['closed', 0], 'tick 220 is shut again');
});

test('it is hittable in every phase, its body never catches the courier, in every state', () => {
  for (const [phase, ticks] of [['closed', 0], ['opening', 5], ['open', 5], ['closing', 5]]) {
    const s = game.create({ level: yard() });
    const m = first(s);
    Object.assign(m, { phase, ticks });
    assert.ok(card.hitBox(m), phase);
    stand(s, 1000);
    assert.equal(card.contact(s, m), false, 'a courier standing inside it is not caught (' + phase + ')');
    stand(s, 985);
    game.step(s, idle);
    assert.equal(s.retries, 0);
  }
  const dead = game.create({ level: yard() });
  Object.assign(first(dead), { phase: 'open', ticks: 3 });
  for (let i = 0; i < T.hp; i++) card.hurt(dead, first(dead), { x: 1000, y: 380 });
  assert.equal(card.hitBox(first(dead)), null);
  assert.equal(card.contact(dead, first(dead)), false);
});

test('a hit while it is shut, opening or closing does nothing but a cue and a short blocked flag', () => {
  for (const [phase, ticks] of [['closed', 7], ['opening', 7], ['closing', 7]]) {
    const s = game.create({ level: yard() });
    const m = first(s);
    Object.assign(m, { phase, ticks });
    card.hurt(s, m, { x: 980, y: 380, face: 1 });
    assert.deepEqual([m.hp, m.hurtTicks, m.deadTicks, m.phase, m.ticks], [T.hp, 0, 0, phase, 7], phase);
    assert.equal(m.blocked, T.blockedTicks);
    assert.deepEqual(s.events.map(e => e.id), ['debris-stone'], phase);
  }
  // Through the real step: the knife is spent on a shut censer, the censer stays whole.
  const s = game.create({ level: yard() });
  stand(s, 900);
  s.player.face = 1;
  game.step(s, { throw: true });
  assert.equal(s.shots.length, 1);
  run(s, 12);
  assert.equal(s.shots.length, 0, 'the shot is spent');
  assert.equal(first(s).hp, T.hp);
  assert.ok(first(s).blocked >= 0);
  // The flag counts down.
  const m = first(s);
  m.blocked = 3;
  cardRun(s, 3, 900);
  assert.equal(m.blocked, 0);
});

test('three hits while open put it out; it reacts to each one and the burst runs down', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  Object.assign(m, { phase: 'open', ticks: 10 });
  card.hurt(s, m, { x: 980, y: 380 });
  assert.deepEqual([m.hp, m.hurtTicks, m.phase], [2, T.hurtTicks, 'open']);
  assert.ok(s.events.some(e => e.id === 'hit-censer'));
  assert.equal(m.blocked, 0);
  card.hurt(s, m, { x: 980, y: 380 });
  assert.equal(m.hp, 1);
  s.events.length = 0;
  card.hurt(s, m, { x: 980, y: 380 });
  assert.deepEqual([m.hp, m.hurtTicks, m.deadTicks], [0, 0, T.deathTicks]);
  assert.ok(s.events.some(e => e.id === 'break-scarab'));
  assert.equal(card.hitBox(m), null);
  cardRun(s, T.deathTicks + 5, 900);
  assert.equal(m.deadTicks, 0);
  assert.deepEqual([m.phase, m.hp], ['open', 0], 'a defeated censer does not cycle on');
});

test('a real knife thrown while it is open hurts it three times and puts it out', () => {
  const s = game.create({ level: yard() });
  s.god = true; // the ember of the first throw would catch the courier otherwise
  stand(s, 900);
  s.player.face = 1;
  run(s, T.closedTicks + T.openingTicks);
  assert.deepEqual([first(s).phase, first(s).ticks], ['open', 0]);
  for (let hits = 1; hits <= T.hp; hits++) {
    game.step(s, { throw: true });
    run(s, 11);
    assert.equal(first(s).hp, T.hp - hits, 'after knife ' + hits);
  }
  assert.equal(card.hitBox(first(s)), null);
  assert.equal(first(s).phase, 'open', 'all three fitted into one opening');
});

test('it throws an ember at the start of the open phase and again 30 ticks later: two per opening, none otherwise', () => {
  const s = game.create({ level: yard() });
  const counts = [];
  let thrown = 0;
  const seenIds = [];
  for (let n = 1; n <= 2 * CYCLE; n++) {
    cardRun(s, 1, 700);
    const m = first(s);
    // A new ember is told by its launch speed: it has not moved yet.
    const fresh = m.embers.filter(e => e.vy === -T.launch).length;
    if (fresh) { thrown += fresh; counts.push([n, m.phase, m.ticks]); }
    if (s.events.some(e => e.id === 'throw-grenade')) seenIds.push(n);
    s.events.length = 0;
  }
  assert.equal(thrown, 4, 'two per opening, two openings');
  const open0 = T.closedTicks + T.openingTicks, again = T.throwEvery;
  assert.deepEqual(counts.map(c => c[0]).slice(0, 2), [open0, open0 + again]);
  assert.deepEqual(counts.slice(0, 2).map(c => [c[1], c[2]]), [['open', 0], ['open', T.throwEvery]]);
  assert.deepEqual(counts.map(c => c[0]).slice(2), [CYCLE + open0, CYCLE + open0 + again]);
  assert.deepEqual(seenIds, counts.map(c => c[0]), 'each throw has the throw cue');
});

test('the ember leaves the top centre of the urn at 8.75 px/tick upward, then moves from the next tick', () => {
  const s = justOpen(300);
  const e = first(s).embers[0];
  assert.deepEqual([e.x, e.y, e.vy], [1000, 409 - T.height, -T.launch]);
  assert.equal(first(s).embers.length, 1);
  cardRun(s, 1, 700);
  const f = first(s).embers[0];
  assert.equal(f.vy, -T.launch + T.gravity, 'gravity first, then the move');
  assert.equal(f.y, 409 - T.height + f.vy);
  assert.equal(f.x, 1000 + f.vx);
});

test('the ember is aimed at the courier\'s x for the tick it is back at the height of his feet', () => {
  for (const [gap, side] of [[100, -1], [200, -1], [150, 1], [60, 1]]) {
    const s = game.create({ level: yard() });
    cardRun(s, T.closedTicks + T.openingTicks, 1000 + side * gap);
    const e = first(s).embers[0];
    const n = flight(409 - (409 - T.height));
    assert.equal(n, 32, 'the flight from the top of the urn down to the ground');
    assert.equal(e.vx, clamp(side * gap / n, -T.maxSide, T.maxSide), 'gap ' + side * gap);
  }
  // A courier on higher ground (feet 100 px above the ground): a shorter flight, so a faster sideways speed for the same gap.
  const high = game.create({ level: yard() });
  cardRun(high, T.closedTicks + T.openingTicks, 800, 309);
  const n = flight(309 - (409 - T.height));
  assert.ok(n < 32);
  assert.equal(first(high).embers[0].vx, clamp(-200 / n, -T.maxSide, T.maxSide));
  // Below the throw (a courier standing lower): a longer flight.
  const low = game.create({ level: yard({ parts: [ground('pit', 600, 900, 509)] }) });
  cardRun(low, T.closedTicks + T.openingTicks, 800, 509);
  assert.ok(flight(509 - 359) > 32);
  assert.equal(first(low).embers[0].vx, clamp(-200 / flight(509 - 359), -T.maxSide, T.maxSide));
});

test('the sideways speed never exceeds 7.5 px/tick, either way', () => {
  const left = game.create({ level: yard() });
  cardRun(left, T.closedTicks + T.openingTicks, 1000 - 790);
  assert.equal(first(left).embers[0].vx, -T.maxSide);
  const right = game.create({ level: yard() });
  cardRun(right, T.closedTicks + T.openingTicks, 1000 + 790);
  assert.equal(first(right).embers[0].vx, T.maxSide);
  const inside = game.create({ level: yard() });
  cardRun(inside, T.closedTicks + T.openingTicks, 1000 - 200);
  assert.ok(Math.abs(first(inside).embers[0].vx) < T.maxSide, 'below the limit it is not clipped');
});

test('when the height of his feet is above the top of the arc, 48 ticks are used', () => {
  let apex = 0, v = -T.launch, y = 0;
  for (let k = 0; k < 20; k++) { v += T.gravity; y += v; apex = Math.min(apex, y); }
  assert.equal(apex, -56.875, 'the arc rises 56.875 px above the throw point');
  const s = game.create({ level: yard() });
  cardRun(s, T.closedTicks + T.openingTicks, 800, 250);
  assert.ok(250 < 409 - T.height + apex);
  assert.equal(first(s).embers[0].vx, clamp(-200 / T.arcTicks, -T.maxSide, T.maxSide));
  assert.equal(flight(250 - (409 - T.height)), T.arcTicks);
  // Just below the top of the arc the real crossing is used.
  const m = game.create({ level: yard() });
  cardRun(m, T.closedTicks + T.openingTicks, 800, 409 - T.height + apex + 2);
  assert.notEqual(flight(apex + 2), T.arcTicks);
  assert.equal(first(m).embers[0].vx, clamp(-200 / flight(apex + 2), -T.maxSide, T.maxSide));
});

test('an ember falls under gravity 0.625 with the fall speed capped at 15 px/tick', () => {
  const s = game.create({ level: yard({ floor: [0, 900], parts: [ground('far', 2000, 3000, 409)] }) });
  const m = first(s);
  m.embers.push({ x: 1000, y: 100, vx: 0, vy: 14 });
  cardRun(s, 1, 1000);
  assert.equal(m.embers[0].vy, 14.625);
  cardRun(s, 1, 1000);
  assert.equal(m.embers[0].vy, T.maxFall);
  assert.equal(m.embers[0].y, 100 + 14.625 + 15);
});

test('an ember stops at solid stone: a wall, a ceiling and the ground', () => {
  const s = game.create({ level: yard({ parts: [block('w', 1100, 1200, 300, 435), block('roof', 500, 700, 100, 126)] }) });
  const m = first(s);
  m.embers.push({ x: 1050, y: 360, vx: 5, vy: 0 }, { x: 600, y: 150, vx: 0, vy: -8 }, { x: 1500, y: 380, vx: 0, vy: 5 });
  cardRun(s, 1, 900);
  assert.equal(m.embers.length, 3);
  cardRun(s, 40, 900);
  assert.equal(m.embers.length, 0, 'wall, ceiling and the ground all spent them');
  // The wall stops it before it passes through.
  const t = game.create({ level: yard({ parts: [block('w', 1100, 1200, 300, 435)] }) });
  const k = first(t);
  k.embers.push({ x: 1050, y: 360, vx: 6, vy: -10 });
  let seen = 0;
  for (let i = 0; i < 30 && k.embers.length; i++) { cardRun(t, 1, 900); if (k.embers[0]) seen = Math.max(seen, k.embers[0].x); }
  assert.ok(seen < 1100, 'it never got into the wall');
});

test('an ember passes through a shelf, up and down', () => {
  const s = game.create({ level: yard({ shelves: [shelf('s', 900, 1100, 380)] }) });
  const m = first(s);
  m.embers.push({ x: 1000, y: 395, vx: 0, vy: -8 }, { x: 960, y: 360, vx: 0, vy: 6 });
  cardRun(s, 4, 700);
  assert.equal(m.embers.length, 2, 'both are still flying');
  assert.ok(m.embers[0].y < 380, 'the one thrown up went through the shelf line');
  assert.ok(m.embers[1].y > 380 && m.embers[1].y < 400, 'the one falling went through it too, above the ground');
  const g = game.create({ level: yard({ shelves: [shelf('s', 900, 1100, 380)] }) });
  first(g).embers.push({ x: 960, y: 340, vx: 0, vy: 4 });
  cardRun(g, 40, 700);
  assert.equal(first(g).embers.length, 0, 'and the ground below spends it');
});

test('an ember is removed when it leaves the level sideways or below', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  m.embers.push({ x: 4855, y: 100, vx: 5, vy: -3 }, { x: 5, y: 100, vx: -5, vy: -3 });
  cardRun(s, 3, 900);
  assert.equal(m.embers.length, 0, 'right edge and left edge');
  // Below the level: over a gap with no stone at all.
  const t = game.create({ level: yard({ floor: [0, 900], parts: [ground('far', 2000, 3000, 409)] }) });
  const k = first(t);
  k.embers.push({ x: 1500, y: 300, vx: 0, vy: 0 });
  let n = 0;
  while (k.embers.length && n++ < 100) cardRun(t, 1, 900);
  assert.equal(k.embers.length, 0);
  assert.ok(n > 15 && n < 40, 'it fell away from the gap after ' + n + ' ticks');
});

test('an ember touching the courier hurts once and is removed; others stay', () => {
  const s = game.create({ level: yard() });
  const m = first(s);
  stand(s, 800);
  m.embers.push({ x: 800, y: 380, vx: 0, vy: 0 }, { x: 1500, y: 100, vx: 0, vy: 0 });
  assert.equal(card.contact(s, m), true);
  assert.equal(m.embers.length, 1, 'the touching one is spent');
  assert.equal(card.contact(s, m), false, 'once');
  assert.ok(s.events.some(e => e.id === 'hit-censer'));
  // The edges: 17.5 px across is clear, 17 is a touch; above his head and below his feet are clear.
  const edge = (dx, y) => { const t = game.create({ level: yard() }); stand(t, 800); first(t).embers.push({ x: 800 + dx, y, vx: 0, vy: 0 }); return card.contact(t, first(t)); };
  assert.equal(edge(T.ember / 2 + 10, 380), false);
  assert.equal(edge(T.ember / 2 + 10 - 0.5, 380), true);
  assert.equal(edge(0, 409 + T.ember / 2), false, 'just under his feet');
  assert.equal(edge(0, 409 + T.ember / 2 - 0.5), true);
  assert.equal(edge(0, 409 - 69 - T.ember / 2), false, 'just over his head');
  assert.equal(edge(0, 409 - 69 - T.ember / 2 + 0.5), true);
  // Through the real step the courier is caught and respawns.
  const r = game.create({ level: yard() });
  stand(r, 800);
  first(r).embers.push({ x: 800, y: 380, vx: 0, vy: 0 });
  game.step(r, idle);
  assert.equal(r.retries, 1);
  assert.deepEqual(first(r).embers, [], 'the new instance starts without embers');
});

test('embers outlive their censer', () => {
  const s = justOpen(100);
  const m = first(s);
  Object.assign(m, { phase: 'open', ticks: 10 });
  for (let i = 0; i < T.hp; i++) card.hurt(s, m, { x: 980, y: 380 });
  assert.equal(m.hp, 0);
  assert.equal(m.embers.length, 1);
  cardRun(s, 5, 900);
  assert.ok(m.embers.length === 1 && m.embers[0].y !== 359, 'it flies on');
  // It still catches the courier, and the dead urn throws no more.
  cardRun(s, 40, 900);
  const wasCaught = m.embers.length;
  assert.equal(wasCaught, 0, 'it lands and is spent');
  const t = game.create({ level: yard() });
  const k = first(t);
  Object.assign(k, { hp: 0, deadTicks: 0 });
  k.embers.push({ x: 800, y: 380, vx: 0, vy: 0 });
  stand(t, 800);
  assert.equal(card.contact(t, k), true, 'a dead censer\'s ember still hurts');
  const u = game.create({ level: yard() });
  Object.assign(first(u), { hp: 0, deadTicks: 0 });
  cardRun(u, CYCLE * 2, 800);
  assert.deepEqual([first(u).embers.length, first(u).phase, first(u).ticks], [0, 'closed', 0]);
});

// ---- fairness, with the real courier on flat ground ----
// The courier stands (or, after the first throw, walks `walk`) `gap` px left of the censer on the same ground. True if the first ember
// of the first opening touched him.
function exposed(gap, walk = null) {
  const s = game.create({ level: yard() });
  Object.assign(s.player, { x: 1000 - gap, y: 409, grounded: true });
  let ember = null, closest = Infinity;
  for (let i = 0; i < CYCLE && !s.retries; i++) {
    game.step(s, ember && walk ? { [walk]: true } : idle);
    const m = first(s);
    ember ??= m.embers[0] ?? null;
    if (ember && !m.embers.includes(ember)) break;
    if (ember) closest = Math.min(closest, Math.abs(ember.x - s.player.x));
  }
  return { hit: s.retries > 0, closest };
}
test('the real courier standing still within reach is touched by the ember', () => {
  for (const gap of [0, 60, 120, 200, 240]) assert.equal(exposed(gap).hit, true, 'standing ' + gap + ' px away');
});

test('the real courier who walks on after the throw is missed', () => {
  for (const gap of [100, 200]) {
    for (const way of ['left', 'right']) assert.equal(exposed(gap, way).hit, false, 'walking ' + way + ' from ' + gap);
  }
});

test('measured: standing still 300 px away the ember falls short of him (the 7.5 px/tick limit allows about 248 px)', () => {
  // Spec text: "at 300 px on level ground the ember touches him". With the specified numbers it does not: the aimed speed 300 / 32 =
  // 9.4 px/tick is cut to 7.5, so the ember has gone 31 * 7.5 = 232.5 px when it reaches the ground, 67.5 px short of his centre.
  // If `maxSide` changes, the 67.5 px, the 249/250 edge and the 250 sum below must be updated with it.
  const at300 = exposed(300);
  assert.equal(at300.hit, false);
  assert.equal(at300.closest, 67.5);
  assert.equal(exposed(249).hit, true);
  assert.equal(exposed(250).hit, false, 'the reach of the ember on level ground ends between 249 and 250 px');
  assert.equal(T.maxSide * (32 - 1) + T.ember / 2 + 10, 250);
});

test('it is deterministic: two runs give the same trace', () => {
  const a = game.create({ level: yard() }), b = game.create({ level: yard() });
  stand(a, 700); stand(b, 700);
  a.god = b.god = true; // the embers would catch the courier and restart the run
  const ta = trace(a, 260);
  assert.deepEqual(ta, trace(b, 260));
  assert.ok(ta.some(line => line.includes('"embers":[{')), 'there were embers in the air');
});

test('a JSON round trip of the state mid-behaviour continues identically', () => {
  for (const stop of [0, 100, 139, 141, 150, 175, 200, 230]) {
    const a = game.create({ level: yard() });
    stand(a, 700);
    run(a, stop);
    const b = JSON.parse(JSON.stringify(a));
    assert.deepEqual(trace(a, 120), trace(b, 120), 'stopped at ' + stop);
  }
});

test('it is shut again at the start after the courier respawns, and a defeated one is back with its hp', () => {
  const s = game.create({ level: yard() });
  stand(s, 700);
  run(s, 165);
  assert.ok(first(s).embers.length > 0);
  Object.assign(first(s), { hp: 1, blocked: 4 });
  s.player.y = s.level.fallY + 5;
  game.step(s, idle);
  const m = first(s);
  assert.deepEqual([m.phase, m.ticks, m.hp, m.embers, m.blocked, m.hurtTicks, m.deadTicks], ['closed', 0, T.hp, [], 0, 0, 0]);
  assert.ok(card.hitBox(m));
});

test('an unchanged censer keeps its instance through rebuild, an edited one starts again', () => {
  const s = game.create({ level: yard() });
  stand(s, 700);
  run(s, 150);
  const before = first(s);
  game.rebuild(s);
  assert.equal(first(s), before, 'same object');
  s.level = yard({ entities: [censer({ x: 1010 })] });
  game.rebuild(s);
  assert.notEqual(first(s), before);
  assert.equal(first(s).x, 1010);
  assert.equal(first(s).phase, 'closed');
});

test('the check warns when there is no ground under it and is otherwise quiet', () => {
  assert.deepEqual(card.check(yard(), censer()), []);
  assert.deepEqual(card.check(yard({ shelves: [shelf('s', 900, 1100, 300)] }), censer({ y: 300 })), [], 'a shelf is ground');
  const air = card.check(yard(), censer({ y: 380 }));
  assert.deepEqual(air.map(w => w.code), ['no-ground']);
  assert.ok(air[0].message.length > 10 && !air[0].severity);
  assert.equal(card.check(yard(), censer({ x: 3050 })).length, 1, 'beside the ground');
  const listed = B.checkLevel(yard({ entities: [censer({ y: 380 })] }));
  assert.ok(listed.some(w => w.id === 'no-ground:c1' && w.severity === 'warn'));
  assert.ok(!B.checkLevel(yard()).some(w => w.id === 'no-ground:c1'));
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
test('it draws shut, opening, open, blocked, as a burst and with embers; nothing off screen', () => {
  const box = artBox();
  const c = box.VesperMonsters.censer;
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard())) });
  const m = s.monsters[0];
  const draw = (cam = 700, t = 2.1) => { const r = recorder(); c.draw(r.d, m, cam, t); return r.ops; };
  const shut = draw();
  assert.ok(shut.length >= 6);
  assert.equal(draw(3700).length, 0, 'off screen');
  m.phase = 'opening'; m.ticks = 10;
  const opening = draw();
  assert.notDeepEqual(opening, shut);
  m.phase = 'open'; m.ticks = 20;
  const open = draw();
  assert.notDeepEqual(open, opening);
  assert.notDeepEqual(draw(700, 2.4), open, 'the glow moves');
  m.phase = 'closed'; m.ticks = 0; m.blocked = 5;
  assert.notDeepEqual(draw(), shut, 'the blocked shudder');
  m.blocked = 0;
  m.embers.push({ x: 1100, y: 300, vx: 3, vy: -2 });
  const withEmber = draw();
  assert.ok(withEmber.length > shut.length);
  assert.equal(draw(3700).length, 0, 'the ember off screen');
  m.hp = 0; m.deadTicks = 15;
  const burst = draw();
  assert.ok(burst.length > 0);
  m.deadTicks = 0;
  const embersOnly = draw();
  assert.ok(embersOnly.length > 0 && embersOnly.length < withEmber.length, 'only the ember is left');
  m.embers = [];
  assert.equal(draw().length, 0);
});
