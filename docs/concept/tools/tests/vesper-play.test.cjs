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

// ---- the vertical camera ----
const gp = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const blk = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
// The crossing's frame with plain parts, translated up by `lift` px (0 for the base stage). `top` is set only when asked.
function tallYard({ lift = 0, top, parts = [] } = {}) {
  const level = JSON.parse(JSON.stringify(box.VesperLevels.crossing));
  level.platforms = [gp('floor', 0, 2000, 409 + lift), gp('toad-span', 2100, 2500, 389), ...parts];
  level.shelves = [{ id: 'perch', kind: 'shelf', layer: 'path', x1: 2168, x2: 2232, y: 284 }];
  level.entities = []; level.belfry.lantern = 'none';
  if (top !== undefined) level.top = top;
  return level;
}
const standAt = (s, x, y) => Object.assign(s.player, { x, y, grounded: true, vy: 0 });

test('topOf is 0 without top, the number when it is negative, and 0 for anything else', () => {
  assert.equal(game.topOf({}), 0);
  assert.equal(game.topOf({ top: -1120 }), -1120);
  for (const bad of [5, NaN, Infinity, '-3', null, -Infinity]) assert.equal(game.topOf({ top: bad }), 0, String(bad));
  assert.ok(Object.is(game.topOf({ top: -0 }), 0) || game.topOf({ top: -0 }) === 0);
});

test('cameraY is 0 on every built-in level at any courier position', () => {
  for (const level of [box.VesperLevels.crossing, box.VesperLevels.practiceYard, box.VesperLevels.monsterYard]) {
    const s = game.create({ level });
    for (const y of [-500, -1, 0, 100, 409, 560, 700]) {
      for (const x of [0, 400, 2000]) {
        s.player.x = x; s.player.y = y;
        assert.ok(Object.is(game.cameraY(s), 0), level.id + ' ' + x + ',' + y);
      }
    }
    s.look = { x: 100, y: -900 };
    assert.ok(Object.is(game.cameraY(s), 0), 'a look-away cannot lift the view of a level without top');
  }
  assert.ok(Object.is(game.cameraY({ player: { x: 1, y: -400 } }), 0), 'a bare state with no level reads the crossing');
});

test('cameraY keeps his feet two thirds down the stage, clamped to the level top and to 0', () => {
  const level = tallYard({ top: -1120 }), s = game.create({ level });
  for (const [feet, want] of [[-700, -1073], [-400, -773], [-1000, -1120], [-5000, -1120], [372, -1], [373, 0], [409, 0], [-373, -746], [0, -373]]) {
    s.player.y = feet;
    assert.equal(game.cameraY(s), want, 'feet at ' + feet);
  }
  // The look-away's own y wins, clamped the same way.
  s.look = { x: 900, y: -500 }; assert.equal(game.cameraY(s), -500);
  s.look = { x: 900, y: -3000 }; assert.equal(game.cameraY(s), -1120);
  s.look = { x: 900, y: 40 }; assert.equal(game.cameraY(s), 0);
  s.look = { x: 900 }; s.player.y = -700; assert.equal(game.cameraY(s), -1073, 'a look without y leaves the courier\'s height');
});

test('a shot at y -600 survives on a level with top and is culled on one without', () => {
  const survives = top => {
    const s = game.create({ level: tallYard({ top }) });
    standAt(s, 300, 409);
    s.shots.push({ kind: 'knife', x: 400, y: -600, face: 1, up: false, age: 3 });
    game.step(s, {});
    return s.shots.length;
  };
  assert.equal(survives(-1120), 1, 'above the old top, below the new one');
  assert.equal(survives(undefined), 0, 'a level without top culls it where it always did');
  assert.equal(survives(-500), 0, 'and one past its own top');
  // Exactly at the old line: a level without top keeps a shot at -tipLength and drops one above it.
  const edge = y => { const s = game.create({ level: tallYard() }); s.shots.push({ kind: 'knife', x: 400, y, face: 1, up: false, age: 3 }); game.step(s, {}); return s.shots.length; };
  assert.equal(edge(-47), 1); assert.equal(edge(-47.5), 0);
});

// The same little scene on the base stage and lifted by 1009 px (the floor at -600): a spear thrown at a wall sticks, and the
// courier climbs it. Everything is compared with the base stage, so nothing about the height may matter.
function spearScene(lift) {
  const level = tallYard({ lift, top: lift ? -1120 : undefined, parts: [blk('wall', 600, 700, 250 + lift, 409 + lift)] });
  const s = game.create({ level });
  standAt(s, 420, 409 + lift);          // far enough from the wall that the spear is in flight for several ticks
  game.step(s, { swap: true });
  const log = [];
  for (let i = 0; i < 4; i++) game.step(s, { jump: true });
  game.step(s, { jump: true, throw: true });
  let flight = 0;
  for (let i = 0; i < 30 && !s.stuck.length; i++) { game.step(s, { jump: true }); flight++; }
  log.push(['stuck', s.stuck.length, s.stuck[0] && s.stuck[0].y - lift, s.stuck[0] && s.stuck[0].x1, s.stuck[0] && s.stuck[0].x2, flight > 2]);
  const shaft = s.stuck[0];
  // Now climb it from the foot of the wall, as the spear niche is climbed.
  s.shots.length = 0; standAt(s, 551, 409 + lift);
  game.step(s, {});                     // a fresh press for the jump
  for (let i = 0; i < 30 && s.player.y >= shaft.y; i++) game.step(s, { jump: true });
  for (let i = 0; i < 70 && !s.player.grounded; i++) game.step(s, { jump: true });
  log.push(['landed', s.player.grounded, s.player.y === shaft.y, s.retries]);
  return log;
}
test('a spear thrown high above the base stage flies, sticks and carries the courier as on the base stage', () => {
  const base = spearScene(0), high = spearScene(-1009);
  assert.equal(base[0][1], 1, 'the base stage sticks the spear');
  assert.deepEqual(high[0].slice(0, 2), base[0].slice(0, 2));
  assert.equal(base[0][5], true, 'the spear was in flight for several ticks');
  for (let k = 2; k < 5; k++) assert.ok(Math.abs(high[0][k] - base[0][k]) < 1e-6, 'the shaft sits in the same place relative to the floor');
  assert.deepEqual(high[1], base[1], 'and he lands on it');
  assert.deepEqual(base[1].slice(1, 3), [true, true]);
});

test('an upward knife thrown from a ledge far above the base stage flies up and, in a level without top, is gone at once', () => {
  const fly = top => {
    const s = game.create({ level: tallYard({ lift: -1009, top }) });
    standAt(s, 300, -600);
    game.step(s, { up: true, throw: true });
    const first = s.shots.length;
    for (let i = 0; i < 6; i++) game.step(s, { up: true });
    return { first, after: s.shots.map(k => k.y) };
  };
  const high = fly(-1120);
  assert.equal(high.first, 1);
  assert.ok(high.after.length === 1 && high.after[0] < -600 - 46 - 27, 'it climbs');
  assert.equal(fly(undefined).after.length, 0, 'no top: the old cull spends it');
});

test('the camera rig eases small moves and snaps at once for a jump of the target', () => {
  const level = tallYard({ top: -1680 }), s = game.create({ level }), rig = game.cameraRig();
  assert.equal(rig.y, 0);
  standAt(s, 300, -1200);
  rig.follow(s);
  assert.equal(rig.y, game.cameraY(s), 'the first follow snaps to the courier');
  // A walk up a few steps: the view eases, never overshoots, and ends on the target.
  const from = rig.y; standAt(s, 300, -1160); rig.follow(s);
  assert.equal(rig.y, from, 'following alone does not move the view');
  const seen = [];
  for (let i = 0; i < 200; i++) { rig.ease(); seen.push(rig.y); }
  const target = game.cameraY(s);
  assert.ok(seen[0] > from + 0 || seen[0] > target - 1e9);
  assert.ok(seen.every((y, i) => i === 0 ? true : Math.abs(target - y) <= Math.abs(target - seen[i - 1])), 'it only gets closer');
  assert.equal(rig.y, target, 'and settles exactly');
  assert.ok(Math.abs(seen[0] - from) > 0 && Math.abs(seen[0] - from) < Math.abs(target - from), 'one frame covers part of the way');
  // The target jumps by more than 280 px: a fall back to a lantern three stages below.
  standAt(s, 300, -1500); rig.follow(s); rig.ease();
  const high = rig.y;
  s.checkpoint = 1; s.compiled.lanterns.push({ id: 'low', type: 'lantern', x: 300, y: 409 });
  s.player.y = s.level.fallY + 1; game.step(s, {});
  assert.equal(s.player.y, 409, 'a respawn at a lantern three stages below');
  rig.follow(s);
  assert.ok(Object.is(rig.y, game.cameraY(s)) && rig.y === 0 && high < -1000, 'the view snapped, it did not travel');
  rig.ease(); assert.equal(rig.y, 0);
});

test('the camera rig snaps for a new world, for snap() and for a look-away, and stays exactly 0 on a level without top', () => {
  const rig = game.cameraRig(), a = game.create({ level: tallYard({ top: -1680 }) });
  standAt(a, 300, -400); rig.follow(a); rig.ease();
  const b = game.create({ level: tallYard({ top: -1680 }) });
  standAt(b, 300, -1300); rig.follow(b);
  assert.equal(rig.y, game.cameraY(b), 'another world: snapped');
  standAt(b, 300, -1290); rig.follow(b); rig.snap();
  assert.equal(rig.y, game.cameraY(b), 'snap() brings the view to the target at once');
  b.look = { x: 800, y: -300 }; rig.follow(b);
  assert.equal(rig.y, -300, 'a look-away far from the courier snaps');
  const plain = game.create(), flat = game.cameraRig();
  for (let i = 0; i < 50; i++) { plain.player.y = 409 - i * 9; flat.follow(plain); flat.ease(); assert.ok(Object.is(flat.y, 0)); }
});
