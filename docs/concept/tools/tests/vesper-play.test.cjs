// Fixed-tick player input should tell the same story with a bare backdrop or a busy one.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = path.resolve(__dirname, '../../demos/vesper-lines/play.js');
const box = vm.createContext({});
const levelSource = path.resolve(__dirname, '../../demos/vesper-lines/level-data.js');
vm.runInContext(fs.readFileSync(levelSource, 'utf8'), box, { filename: levelSource });
const monstersSource = path.resolve(__dirname, '../../demos/vesper-lines/monsters.js');
vm.runInContext(fs.readFileSync(monstersSource, 'utf8'), box, { filename: monstersSource });
vm.runInContext(fs.readFileSync(source, 'utf8'), box, { filename: source });
const game = box.VesperPlay;

function ticks(s, count, input = {}) {
  const events = [];
  for (let i = 0; i < count; ++i) {
    game.step(s, input);
    for (const e of s.events) {
      assert.equal(typeof e.id, 'string');
      assert.ok(Number.isFinite(e.x), 'sound positions use world coordinates');
      events.push(e.id);
    }
  }
  return events;
}
function under(p) {
  return game.level.platforms.find(f => p.x >= f.x1 && p.x <= f.x2 && p.y === f.y);
}

test('the first tick accepts moving, jumping and throwing together', () => {
  const s = game.create(), x = s.player.x, ground = s.player.y;
  assert.equal(s.checkpoint, 0);
  assert.equal(s.finished, false);
  assert.ok(under(s.player), 'both feet start on the playable stone');
  assert.ok(s.player.grounded);
  const events = ticks(s, 1, { right: true, jump: true, throw: true });
  assert.ok(s.player.x > x);
  assert.ok(!s.player.grounded && s.player.y < ground && s.player.vy < 0);
  // A wind-up may release the projectile a few ticks after the press.
  const trail = events.concat(ticks(s, 12, { right: true, jump: true }));
  assert.equal(trail.filter(id => id.startsWith('throw-')).length, 1);
});

test('a short tap clears less height than a held jump, and holding never jumps again on landing', () => {
  function arc(hold) {
    const s = game.create(), floor = s.player.y;
    let top = floor, landed = false;
    for (let i = 0; i < 150; ++i) {
      ticks(s, 1, { jump: i < hold });
      if (landed) assert.ok(s.player.grounded, 'release and press again to launch');
      else if (i > 0 && s.player.grounded) landed = true;
      top = Math.min(top, s.player.y);
    }
    assert.ok(landed && under(s.player));
    return floor - top;
  }
  const short = arc(1), high = arc(150);
  assert.ok(short > 0 && high > short * 1.25, 'a brief press gives a distinct hop');
});

test('a jump pressed just before landing is remembered, while an extra jump at the apex is ignored', () => {
  const s = game.create(), floor = s.player.y;
  ticks(s, 1, { jump: true });
  let i = 0;
  while (s.player.vy < 0 && i++ < 120) ticks(s, 1);
  assert.ok(i < 120 && s.player.y < floor);
  const height = s.player.y;
  ticks(s, 1, { jump: true });
  assert.ok(s.player.vy >= 0 && s.player.y >= height, 'no second launch in mid-air');
  // Find the final airborne tick by replaying the same held-jump trajectory.
  const hop = game.create(), replay = [];
  do {
    assert.ok(replay.length < 120);
    const input = { jump: replay.length < 10 };
    replay.push(input);
    ticks(hop, 1, input);
  } while (!hop.player.grounded);
  const buffered = game.create();
  for (const input of replay.slice(0, -2)) ticks(buffered, 1, input);
  assert.ok(buffered.player.vy > 0);
  ticks(buffered, 1, { jump: true });
  ticks(buffered, 3);
  assert.ok(!buffered.player.grounded && buffered.player.vy < 0, 'a fresh press two ticks before landing launches the next jump');
});

test('rear critters animate at fixed coordinates and density cannot change the playable state', () => {
  const snapshot = (t, density) => structuredClone(game.critters(t, density));
  const all = snapshot(1, 1), some = snapshot(1, .5);
  assert.deepEqual(snapshot(1, 0), []);
  assert.ok(some.length > 0 && all.length > some.length);
  assert.deepEqual(snapshot(1, 1), all);
  assert.notDeepEqual(snapshot(1.5, 1), all, 'critters move even when the player is still');
  const a = game.create(), b = game.create();
  for (let i = 0; i < 200; ++i) {
    snapshot(i / 60, i % 2);
    const input = { right: i < 150, jump: i % 45 < 12, throw: i % 23 === 0 };
    ticks(a, 1, input);
    ticks(b, 1, input);
    assert.deepEqual(a, b);
  }
});

function until(s, predicate, input, max = 600) {
  const events = [];
  for (let i = 0; i < max; i++) {
    if (predicate()) return events;
    events.push(...ticks(s, 1, typeof input === 'function' ? input(i) : input));
  }
  assert.fail('Timed out while travelling the causeway at x=' + s.player.x + ', y=' + s.player.y);
}

test('the first open span is a real gap, with a short grace period for a late jump', () => {
  function walkOff() {
    const s = game.create();
    until(s, () => !s.player.grounded, { right: true });
    assert.ok(s.player.x > game.level.platforms[0].x2);
    return s;
  }
  const late = walkOff();
  ticks(late, 2, { right: true });
  ticks(late, 1, { right: true, jump: true });
  assert.ok(late.player.vy < 0);
  until(late, () => late.player.grounded, { right: true, jump: true });
  assert.equal(under(late.player), game.level.platforms[1], 'landed on the raised span');
  const missed = walkOff();
  ticks(missed, 9);
  ticks(missed, 1, { jump: true });
  assert.ok(missed.player.vy > 0, 'too late to jump from empty space');
  until(missed, () => missed.retries === 1, {});
  assert.equal(missed.checkpoint, 0);
  assert.ok(missed.player.grounded && under(missed.player) === game.level.platforms[0]);
});

// This driver only holds buttons and reads visible floor edges. No player or enemy is teleported.
function drive(s, goal, withKnives = true) {
  let jumpUntil = -1;
  return until(s, goal, i => {
    const floor = under(s.player);
    const {bridge,chime,openTicks} = game.level.belfry;
    // Aim once from solid stone, then let the deck reach the far bank before running.
    const besideBridge = s.player.x >= chime.x-200 && s.player.x < bridge.x1;
    if (besideBridge && s.bridgeTicks < openTicks) return {throw: withKnives && i % 12 === 0};
    if (floor && floor !== game.level.toadSpan && floor.x2 !== bridge.x1 && floor !== game.level.platforms.at(-1) && s.player.x >= floor.x2-55)
      jumpUntil = i+36;
    // Take aim on the candle's span so the knives meet its body at waist height.
    const aim = withKnives && floor === game.level.platforms[2] && s.candle.hp > 0;
    return { right: !aim, jump: i < jumpUntil, throw: aim && i % 10 === 0 };
  }, 1400);
}

test('a fall after ringing the checkpoint restarts there, and the finish is reachable with ordinary input', () => {
  const s = game.create();
  const first = drive(s, () => s.checkpoint > 0);
  assert.ok(first.includes('lantern-lift'));
  assert.equal(s.retries, 0, 'a clean crossing to the checkpoint');
  const checkpoint = under(s.player);
  until(s, () => s.retries === 1, { right: true });
  assert.ok(s.checkpoint > 0 && under(s.player) === checkpoint);
  const rest = drive(s, () => s.finished);
  assert.ok(rest.includes('bell-greeting'));
  assert.equal(s.retries, 1, 'no second death on the successful run');
  assert.ok(s.player.grounded && under(s.player) === game.level.platforms.at(-1));
  assert.equal(ticks(s, 30, { right: true, throw: true }).includes('bell-greeting'), false,
    'the finish bell rings once');
});

test('the candle is a ground-plane opponent that knives can strike twice', () => {
  const s = game.create();
  const events = drive(s, () => s.checkpoint === 2);
  assert.equal(s.retries, 0);
  assert.ok(events.includes('hit-censer'), 'a physical contact between knife and candle');
  assert.ok(events.includes('break-scarab'), 'its shell breaks after the second hit');
  assert.equal(s.candle.hp, 0);
});

test('walking into the candle costs a retry on the shared floor', () => {
  const s = game.create();
  drive(s, () => s.retries > 0, false);
  assert.equal(s.candle.hp, 2);
  assert.ok(s.checkpoint > 0);
  assert.ok(under(s.player) === game.level.platforms[1]);
});

test('the raised shelf lets the courier jump through from below, land, then drop on request', () => {
  const s = game.create(), shelf = game.level.shelves[0], floor = game.level.platforms[0];
  const middle = (shelf.x1 + shelf.x2) / 2;
  until(s, () => s.player.x >= middle, { right: true });
  assert.equal(s.player.y, floor.y, 'walking beneath the shelf is allowed');
  assert.ok(s.player.grounded);
  ticks(s, 1, { jump: true });
  until(s, () => s.player.y < shelf.y, { jump: true });
  assert.ok(s.player.vy < 0 && !s.player.grounded, 'no collision with its underside');
  until(s, () => s.player.grounded, {});
  assert.equal(s.player.y, shelf.y);
  ticks(s, 1, { down: true });
  assert.ok(s.player.grounded && s.player.y === shelf.y);
  ticks(s, 1, { down: true, jump: true });
  assert.ok(!s.player.grounded);
  until(s, () => s.player.grounded, { down: true });
  assert.equal(s.player.y, floor.y);
  ticks(s, 1); ticks(s, 20, { down: true });
  assert.ok(s.player.grounded && s.player.y === floor.y, 'down cannot drop through solid stone');
});

test('a live knife can cross a rear rat on the screen without striking it', () => {
  const s = game.create();
  // At the start the camera is stationary, so the two planes share screen x coordinates.
  until(s, () => s.player.y < game.level.rearFloorY + 56, { jump: true });
  ticks(s, 1, { jump: true, throw: true });
  const knife = s.shots[0];
  assert.ok(knife);
  until(s, () => game.critters(s.ticks / 60, 1).some(rat =>
    Math.abs(knife.x - rat.x) < 10 && Math.abs(knife.y - (rat.y - 4)) < 9
  ), { jump: true }, 32);
  const oldX = knife.x;
  const events = ticks(s, 2, { jump: true });
  assert.ok(s.shots.includes(knife) && knife.x > oldX, 'rear residents do not intercept a foreground projectile');
  assert.ok(!events.some(id => /^(hit-|break-)/.test(id)));
});

// These three fixtures isolate sub-frame bridge-cap contacts which a normal playthrough can miss.
for (const side of ['left', 'right']) {
  test('the ' + side + ' end of a bridge cap stops an airborne courier at its face', () => {
    const s = game.create(), span = game.level.platforms[1];
    const dir = side === 'left' ? 1 : -1;
    const edge = dir === 1 ? span.x1 : span.x2;
    const stop = edge - dir * game.level.bodyHalfWidth, before = stop - dir * 4;
    Object.assign(s.player, { x: before, y: span.y + game.level.capDepth - 2, vy: 0, grounded: false, coyote: 0 });
    const input = dir === 1 ? { right: true } : { left: true };
    ticks(s, 1, input);
    assert.equal(s.player.x, stop, 'the courier stops flush with the stone');
    assert.ok(!s.player.grounded && s.player.y > span.y, 'a side contact cannot snap the feet onto the deck');
    ticks(s, 3, input);
    assert.equal(s.player.x, stop, 'holding the direction cannot tunnel through the cap');
  });
}

test('jumping into the underside of solid stone stops the head and then gravity takes over', () => {
  const s = game.create(), span = game.level.platforms[1];
  const { bodyHeight, capDepth } = game.level, underside = span.y + capDepth;
  Object.assign(s.player, { x: (span.x1 + span.x2) / 2, y: underside + bodyHeight + 3,
    vy: -7, grounded: false, coyote: 0 });
  ticks(s, 1);
  assert.equal(s.player.y - bodyHeight, underside);
  assert.equal(s.player.vy, 0);
  assert.equal(s.player.grounded, false);
  ticks(s, 1);
  assert.ok(s.player.vy > 0 && s.player.y - bodyHeight > underside);
});
