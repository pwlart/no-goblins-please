// The reach simulation: scripted jumps run through the real step() on a copy of the state. The envelope of a jump
// (the longest flat jump, the widest gap, the highest step with a spear) must equal what a scripted jump in step()
// achieves, and nothing the simulation does may leak into the live state.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
const game = globalThis.VesperPlay;
const R = globalThis.VesperReach;
const crossing = globalThis.VesperLevels.crossing;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const deepFreeze = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(deepFreeze); } return v; };
const json = v => JSON.stringify(v);
// The crossing's set pieces are moved far out of the way, so only the parts given here are near the courier.
function blank(platforms, entities = []) {
  const level = structuredClone(crossing), far = 30000, shift = p => { p.x1 += far; p.x2 += far; };
  level.width = 60000;
  [...level.platforms, ...level.shelves, level.watch.gallery, ...level.belfry.gallery, level.niche].forEach(shift);
  level.niche.badge.x += far;
  level.belfry.bridge.x1 += far; level.belfry.bridge.x2 += far; level.belfry.chime.x += far; level.watch.chime.x += far;
  level.platforms = [...level.platforms, ...platforms];
  level.entities = entities;
  level.belfry.lantern = 'none';
  return level;
}
const stateOn = (level, x, y = 409) => { const s = game.create({ level }); s.god = true; game.placeCourier(s, { x, y }); return s; };
const half = crossing.bodyHalfWidth;

test('the longest flat jump of the envelope is what a scripted full jump in step achieves', () => {
  const env = R.envelope();
  const s = stateOn(blank([ground('floor', 0, 3000, 409)]), 1000);
  const x0 = s.player.x;
  let ticks = 0;
  do { game.step(s, { right: true, jump: true }); ticks++; } while (!s.player.grounded && ticks < 200);
  assert.ok(s.player.grounded && s.player.y === 409, 'a full jump lands on the floor again');
  assert.equal(s.player.x - x0, env.standing.flat, 'the standing full jump to the right');
  const l = stateOn(blank([ground('floor', 0, 3000, 409)]), 1000);
  do { game.step(l, { left: true, jump: true }); } while (!l.player.grounded);
  assert.equal(x0 - l.player.x, env.standing.flat, 'and to the left');
  assert.ok(env.standing.flat > 150 && env.standing.flat < 400, 'a plausible jump: ' + env.standing.flat);
});

test('the widest gap of a running jump is what a scripted run, late jump and full hold achieves', () => {
  const env = R.envelope();
  // Floor to x = 1000 and nothing beyond. Run off the end, jump on the last grace tick, hold the key to the top.
  const s = stateOn(blank([ground('floor', 0, 1000, 409)]), 1000);
  while (s.player.grounded) game.step(s, { right: true });
  while (s.player.coyote > 1) game.step(s, { right: true });
  game.step(s, { right: true, jump: true });
  let top = s.player.y;
  while (!(s.player.vy > 0 && s.player.y >= 409)) { game.step(s, { right: true, jump: true }); top = Math.min(top, s.player.y); }
  // The first tick that is back at the level of the floor is where a second floor at the same height would catch him.
  assert.equal(s.player.x + half - 1000, env.running.gap, 'the widest gap between two floors of the same height');
  assert.ok(env.running.gap > env.standing.flat, 'running off the end with the grace window beats the standing jump');
  assert.ok(top < 409 - 100, 'the jump really was a full one');
});

test('no scripted jump goes further than the envelope says, and one reaches it', () => {
  const env = R.envelope();
  let best = 0;
  for (let hold = 1; hold <= 40; hold++) for (const late of [0, 1, 2, 3, 4, 5]) {
    const s = stateOn(blank([ground('floor', 0, 1000, 409)]), 1000);
    while (s.player.grounded) game.step(s, { right: true });
    for (let i = 0; i < late && s.player.coyote > 1; i++) game.step(s, { right: true });
    let t = 0;
    do { game.step(s, { right: true, jump: t++ < hold }); } while (!(s.player.vy > 0 && s.player.y >= 409) && t < 200);
    best = Math.max(best, s.player.x + half - 1000);
  }
  assert.equal(best, env.running.gap, 'the longest of every hold time and every late jump');
});

test('the envelope gives the widest gap at other heights and the height of a jump', () => {
  const env = R.envelope();
  const flat = R.gapAt(env, 0), up = R.gapAt(env, -40), down = R.gapAt(env, 60);
  assert.equal(flat, env.running.gap);
  assert.ok(up < flat && flat < down, 'a step up makes the gap shorter, a step down longer: ' + [up, flat, down]);
  assert.ok(env.rise > 100 && env.rise < 130, 'a full jump rises about as high as the tuning says: ' + env.rise);
  assert.equal(R.gapAt(env, -env.rise - 5), null, 'a floor above the top of the jump cannot be reached');
  assert.ok(R.gapAt(env, -env.rise + 3) > 0);
});

test('the spear line is found by simulation: a second jump from a spear thrown at the top of the first', () => {
  const env = R.envelope();
  assert.ok(env.spear, 'a wall within reach gives a spear step');
  assert.ok(env.spear.rise > env.rise * 1.7 && env.spear.rise < env.rise * 2.1, 'about two jumps: ' + env.spear.rise + ' against ' + env.rise);
  assert.ok(env.spear.foothold > 80 && env.spear.foothold <= env.rise, 'the foothold is near the top of the first jump');
  // The same rule as in the spear test of the crossing: from the casting step the niche (224) is out of a plain jump's reach.
  const s = game.create(); s.god = true;
  game.placeCourier(s, { x: 820, y: 344 });
  assert.ok(s.player.grounded && s.player.y === 344);
  const r = R.reach(s);
  assert.ok(r.rise < 344 - 224 + 1 && 344 - r.rise > 224, 'a plain jump does not reach the niche');
  assert.ok(r.spear && r.spear.y <= 224, 'with a spear step it does: ' + (r.spear && r.spear.y));
});

test('reach from the courier lists where jumps land, grouped along each surface', () => {
  const s = game.create(); s.god = true;
  game.placeCourier(s, { x: 150, y: 409 });
  const r = R.reach(s);
  assert.deepEqual(r.origin, { x: 150, y: 409 });
  assert.ok(r.landings.length > 20);
  const onShelf = r.spans.filter(sp => sp.y === 341);
  assert.ok(onShelf.length && onShelf.every(sp => sp.x1 >= 235 - half && sp.x2 <= 399 + half), 'a jump from the bank can land on the first shelf');
  assert.ok(r.spans.some(sp => sp.y === 409), 'and back on the bank');
  assert.ok(!r.spans.some(sp => sp.y === 224), 'the niche is out of reach');
  for (const sp of r.spans) assert.ok(sp.x1 <= sp.x2);
  assert.ok(r.landings.every(l => Number.isFinite(l.x) && Number.isFinite(l.y)));
  assert.equal(r.arcs.length, 2, 'the full jump to each side, for drawing');
});

test('a running start from the edge reaches across a gap that a standing jump cannot', () => {
  const level = blank([ground('a', 0, 1000, 409), ground('b', 1250, 2500, 409)]);
  const s = stateOn(level, 500);
  const r = R.reach(s);
  assert.ok(r.spans.some(sp => sp.y === 409 && sp.x1 >= 1250 - half), 'the far floor is a landing from the run off the end');
  const near = stateOn(blank([ground('a', 0, 1000, 409), ground('b', 1400, 2500, 409)]), 500);
  assert.ok(!R.reach(near).spans.some(sp => sp.x1 >= 1400 - half), 'a gap wider than the running jump is not');
});

test('the simulation leaves the live state alone: no events, no sounds, nothing changed', () => {
  const level = deepFreeze(blank([ground('floor', 0, 3000, 409), ground('wall', 1400, 1500, 300)]));
  const s = stateOn(level, 1000);
  s.events.push({ id: 'kept', x: 1, y: 2, velocity: 1, rate: 1 });
  const before = json(s), parts = s.compiled, lvl = s.level;
  deepFreeze(s.compiled);
  const r = R.reach(s);
  assert.ok(r.landings.length);
  assert.equal(json(s), before, 'the state is byte for byte as it was');
  assert.equal(s.compiled, parts); assert.equal(s.level, lvl);
  assert.equal(s.events.length, 1);
  // The state keeps stepping exactly as a state that was never looked at.
  const twin = stateOn(blank([ground('floor', 0, 3000, 409), ground('wall', 1400, 1500, 300)]), 1000);
  twin.events.push({ id: 'kept', x: 1, y: 2, velocity: 1, rate: 1 });
  for (let i = 0; i < 90; i++) { game.step(s, i % 40 < 20 ? { right: true } : { jump: true }); game.step(twin, i % 40 < 20 ? { right: true } : { jump: true }); }
  assert.equal(json({ ...s, level: 0, compiled: 0 }), json({ ...twin, level: 0, compiled: 0 }));
  // A copy of the state is as good as the state.
  while (!twin.player.grounded) game.step(twin, {});
  assert.deepEqual(R.reach(structuredClone(twin)).spans, R.reach(twin).spans);
});

test('monsters, bells and badges do not change where a courier can land', () => {
  const plain = stateOn(blank([ground('floor', 0, 3000, 409)]), 1000);
  const busy = stateOn(blank([ground('floor', 0, 3000, 409)], [
    { id: 'c1', type: 'candle', x: 1050, y: 409, face: 1 }, { id: 'b1', type: 'bell', x: 1000, y: 409 }, { id: 'l1', type: 'lantern', x: 1010, y: 409 }]), 1000);
  assert.deepEqual(R.reach(busy).spans, R.reach(plain).spans);
  assert.equal(busy.finished, false, 'standing on the bell does not end the live run');
  assert.equal(busy.retries, 0, 'and the candle never caught him');
});

test('the result is cached until the courier stands somewhere else or the level changes', () => {
  const s = stateOn(blank([ground('floor', 0, 3000, 409)]), 1000);
  const a = R.reach(s);
  assert.equal(R.reach(s), a, 'asking again is free');
  assert.equal(R.valid(s), true);
  game.step(s, { right: true });
  assert.equal(R.valid(s), false, 'he moved');
  const b = R.reach(s);
  assert.notEqual(b, a);
  assert.equal(R.cached(s), b);
  // In the air the last result stays: it is where he took off from.
  game.step(s, { jump: true });
  assert.equal(s.player.grounded, false);
  assert.equal(R.reach(s), b);
  while (!s.player.grounded) game.step(s, {});
  assert.equal(R.reach(s), b, 'landing where he started needs no new computation');
  // A new level object: the old answer is not his any more.
  s.level = structuredClone(s.level); s.compiled = game.compile(s.level);
  assert.equal(R.valid(s), false);
  assert.notEqual(R.reach(s), b);
  // A spear planted (or gone) changes what he can reach from here: it is part of the key.
  s.stuck.push({ x1: 1040, x2: 1110, y: 360, face: 1, oneWay: true, life: 100 });
  assert.equal(R.valid(s), false, 'a spear in the wall');
  const withSpear = R.reach(s);
  assert.notEqual(withSpear, b);
  assert.equal(R.reach(s), withSpear);
  s.stuck.length = 0;
  assert.equal(R.valid(s), false, 'and when it is gone again');
  // No ground under him and nothing cached: nothing to show.
  const lost = game.create({ level: blank([ground('floor', 0, 3000, 409)]) });
  lost.player.grounded = false;
  assert.equal(R.reach(lost), null);
});

test('one computation is cheap enough to run after every edit', () => {
  const s = game.create(); s.god = true;
  game.placeCourier(s, { x: 150, y: 409 });
  R.envelope();
  const t0 = process.hrtime.bigint();
  const n = 5;
  for (let i = 0; i < n; i++) { game.placeCourier(s, { x: 150 + i * 5, y: 409 }); R.reach(s); }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / n;
  console.log('reach per computation: ' + ms.toFixed(1) + ' ms');
  assert.ok(ms < 80, 'well under a few frames: ' + ms);
});

// The envelope is measured on a neutral stage of its own. It must give exactly what the crossing's stage (its set pieces moved far
// away, one floor at y 409) gives: the same arcs, the same flat jump, the same rise and spear step, field by field. The reference is
// built here from the crossing, the way the envelope used to be, and measured by the same scripts through `envelopeOn`.
test('the envelope of the neutral stage equals the envelope of the crossing-derived stage, field by field', () => {
  const legacy = floors => blank(floors.map(([id, x2]) => ground(id, 0, x2, 409)));
  const reference = R.envelopeOn(legacy), env = R.envelope();
  assert.deepEqual(Object.keys(env).sort(), Object.keys(reference).sort());
  for (const field of Object.keys(reference)) assert.deepEqual(env[field], reference[field], 'envelope.' + field);
  assert.deepEqual(env, reference);
  assert.ok(env.running.arc.length > 10 && env.running.edge.length > 10 && env.rise > 0 && env.spear, 'and it is a real envelope, not an empty one');
});

test('the envelope does not depend on the crossing: a neutral stage has none of its set pieces', () => {
  // Measured on a stage written out here, with no set pieces at all, it gives the same numbers as the envelope in use.
  const before = structuredClone(R.envelope());
  const probe = R.envelopeOn(floors => {
    return { id: 'probe', width: 60000, capDepth: 26, bodyHeight: 69, crouchHeight: 39, bodyHalfWidth: 10, rearFloorY: 304, fallY: 630, start: { x: 132, y: 409 },
      platforms: floors.map(([id, x2]) => ground(id, 0, x2, 409)), shelves: [], entities: [] };
  });
  assert.deepEqual(probe, before, 'the stage of the practice yard kind (no set pieces) measures the same');
});
