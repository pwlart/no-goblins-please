// Compare the packaged gate excerpts with the browser, including the first tick
// where each temporary wall changes the original run.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyStart, decodeInputs, encodeInputs, type Replay } from '../../prototypes/first-level/src/replay/replay';
import { A } from '../../prototypes/first-level/src/sim/input';
import { parseLevel } from '../../prototypes/first-level/src/sim/level';
import { createWorld, step, type World } from '../../prototypes/first-level/src/sim/world';
import { runCli } from './run-cli';

const [runner, levels, replays] = process.argv.slice(2);
assert.ok(runner && levels && replays, 'Pass the replay executable, levels directory and replays directory');
const reference = new URL('../../prototypes/first-level/', import.meta.url);
const gateText = readFileSync(new URL('levels/greybox-gate.txt', reference), 'utf8');
const grid = (text: string) => text.trimEnd().split(/\r?\n---\r?\n/)[1].split(/\r?\n/);
const gate = parseLevel(gateText);
const bot: Replay = JSON.parse(readFileSync(new URL('replays/greybox-gate-bot.json', reference), 'utf8'));
const frames = decodeInputs(bot.inputs);

function excerpt(id: string, columns: number) {
  const file = join(levels, id + '.txt');
  const text = readFileSync(file, 'utf8');
  assert.deepEqual(grid(text), grid(gateText).map(row => row.slice(0, columns) + '#'), id + ' packaged map');
  return { id, file, sample: join(replays, id + '-bot.json'), level: parseLevel(text) };
}
const hollow = excerpt('first-hollow', 14);
const gap = excerpt('first-gap', 25);
const ledge = excerpt('high-ledge', 31);
const ladder = excerpt('gate-ladder', 34);
const knives = excerpt('gate-knives', 38);
const temporary = mkdtempSync(join(tmpdir(), 'ngp-encounter-'));

// The same Hollow spawner has a different array index in the full level.
// Its tile identifies it across maps. On the identical map compare raw indices.
function view(w: World, acrossMaps = false, inventory = w.pickups.some(p => p.kind === 'knives')) {
  const b = w.hero.body;
  return {
    tick: w.tick,
    hero: { x: b.x, y: b.y, grounded: b.onGround,
      ...(b.onLadder ? { climbing: true } : {}), ...(b.h !== 32 * 256 ? { height: b.h } : {}) },
    spears: w.projectiles.map(p => ({ x: p.body.x, y: p.body.y, stuck: p.state === 'stuck',
      ...(p.kind === 'knives' ? { kind: 'knives' } : {}) })),
    ...(inventory ? { inventory: { active: w.weapon, spare: w.spare,
      pickups: w.pickups.filter(p => p.kind === 'knives').map(p => ({ x: p.x, y: p.y, taken: p.taken })) } } : {}),
    events: w.events.map(e => e.type),
    encounter: {
      enemies: w.enemies.map(e => {
        const s = w.spawners[e.spawner];
        return { x: e.body.x, y: e.body.y, dir: e.dir, riseTicks: e.state === 'rise' ? e.timer : 0,
          spawner: acrossMaps ? [s.tx, s.ty] : e.spawner };
      }),
      score: w.score, lives: w.lives, armour: w.hero.armour, hitStop: w.hitStop,
    },
  };
}

function compare(room: ReturnType<typeof excerpt>, name: string, inputs: number[], seed: number, fullGate = false, options: { file?: string; start?: Replay['start'] } = {}) {
  const { file: suppliedFile, start } = options;
  const path = suppliedFile ?? join(temporary, name + '.json');
  const replay: Replay = { ...bot, level: room.id, seed, start, inputs: encodeInputs(inputs) };
  if (!suppliedFile) writeFileSync(path, JSON.stringify(replay));
  const rows = runCli(runner, ['--trace', room.file, path]).split(/\r?\n/);
  assert.equal(rows.length, inputs.length, name + ' trace length');
  const world = createWorld(room.level, seed, replay.options);
  // Earlier excerpts end before the weapon shelf; compare only the state they contain.
  const inventory = world.pickups.some(p => p.kind === 'knives');
  const original = fullGate ? createWorld(gate, seed, replay.options) : undefined;
  if (start) {
    applyStart(world, start);
    if (original) applyStart(original, start);
  }
  const events: [number, string][] = [];
  for (const [i, mask] of inputs.entries()) {
    step(world, mask);
    if (original) {
      step(original, mask);
      assert.deepEqual(view(world, true), view(original, true, inventory), name + ' original gate, tick ' + world.tick);
    }
    assert.deepEqual(JSON.parse(rows[i]), view(world), name + ' native trace, tick ' + world.tick);
    for (const e of world.events) events.push([world.tick, e.type]);
  }
  console.log(`${name}: ${rows.length} matching simulation ticks`);
  const at = (tick: number): ReturnType<typeof view> => JSON.parse(rows[tick - 1]);
  return { world, original, events, at };
}

// A different RLE grouping is fine. All metadata and decoded actions must agree.
function checkSample(room: ReturnType<typeof excerpt>, ticks: number) {
  const sample: Replay = JSON.parse(readFileSync(room.sample, 'utf8'));
  const { inputs: sampleRuns, ...sampleMetadata } = sample;
  const { inputs: _originalRuns, ...botMetadata } = bot;
  assert.deepEqual(sampleMetadata, { ...botMetadata, level: room.id });
  assert.deepEqual(decodeInputs(sampleRuns), frames.slice(0, ticks));
  return compare(room, room.id + '-sample', frames.slice(0, ticks), bot.seed, true, { file: room.sample });
}

function checkBoundary(room: ReturnType<typeof excerpt>, lastMatchingTick: number) {
  const result = compare(room, room.id + '-boundary', frames.slice(0, lastMatchingTick), bot.seed, true);
  const { world, original } = result;
  assert.ok(original);
  step(world, frames[lastMatchingTick]);
  step(original, frames[lastMatchingTick]);
  assert.ok(world.hero.body.x < original.hero.body.x, room.id + ' wall must stop the hero on tick ' + world.tick);
  return result;
}

try {
  const bundled = checkSample(hollow, 381);
  assert.deepEqual([bundled.world.score, bundled.world.lives, bundled.world.hero.body.onGround], [300, 3, true]);
  const opening = checkBoundary(hollow, 412);
  assert.deepEqual(opening.events.filter(([, type]) => type === 'enemyDie'), [[59, 'enemyDie'], [202, 'enemyDie'], [345, 'enemyDie']]);
  const { score, lives, armour } = opening.at(412).encounter;
  assert.deepEqual([score, lives, armour], [300, 3, 1]);

  const alternate = compare(hollow, 'seeded-contact', Array(313).fill(0), 17);
  assert.deepEqual(alternate.events, [[30, 'enemySpawn'], [271, 'hit'], [271, 'armourBreak'], [295, 'land']]);
  assert.equal(alternate.world.hero.armour, 0);

  const death = compare(hollow, 'lose-a-life', [...Array(90).fill(A.Right), ...Array(220).fill(0)], 7);
  assert.ok(death.events.some(([t, e]) => t === 174 && e === 'death'));
  assert.ok(death.events.some(([t, e]) => t === 301 && e === 'enemySpawn'));
  assert.deepEqual([death.world.lives, death.world.hero.armour], [2, 1]);

  const tap = Array(108).fill(0);
  tap[39] = A.Throw;
  tap[62] = A.Jump | A.Throw; // One press during the freeze after the kill at tick 62.
  const frozen = compare(hollow, 'tap-through-hit-stop', tap, 1);
  assert.deepEqual(frozen.events.filter(([t]) => t >= 62 && t <= 66),
    [[62, 'enemyHit'], [62, 'enemyDie'], [66, 'jump'], [66, 'throw']]);

  const crossing = checkSample(gap, 537);
  assert.deepEqual(crossing.events.filter(([tick]) => tick >= 409),
    [[409, 'jump'], [444, 'land'], [489, 'enemySpawn'], [499, 'jump'], [499, 'throw'],
      [509, 'enemyHit'], [509, 'enemyDie'], [537, 'land']]);
  assert.deepEqual(crossing.at(444).hero, { x: 64384, y: 40960, grounded: true });
  assert.deepEqual([crossing.world.score, crossing.world.lives, crossing.world.hero.body.onGround], [400, 3, true]);
  checkBoundary(gap, 823);

  // Walk off the lip instead of jumping on tick 409. Release Right in the pit,
  // then prove movement, jumping and throwing work together after the respawn.
  const miss = compare(gap, 'miss-first-gap', [...frames.slice(0, 408), ...Array(37).fill(A.Right),
    ...Array(90).fill(0), A.Right | A.Jump | A.Throw, ...Array(35).fill(0)], bot.seed, true);
  assert.deepEqual(miss.events.filter(([tick]) => tick >= 409),
    [[444, 'death'], [536, 'jump'], [536, 'throw'], [571, 'land']]);
  const falling = miss.at(444), lastDead = miss.at(533), respawn = miss.at(534), retry = miss.at(536);
  assert.deepEqual([falling.encounter.armour, falling.encounter.score, lastDead.encounter.lives], [1, 300, 3]);
  assert.deepEqual(respawn.hero, view(createWorld(gate, bot.seed, bot.options)).hero);
  assert.deepEqual([respawn.encounter.lives, respawn.encounter.armour, respawn.encounter.score], [2, 1, 300]);
  assert.ok(retry.hero.x > respawn.hero.x && retry.hero.y < respawn.hero.y && retry.spears.length === 1);

  const ascent = checkSample(ledge, 860);
  assert.deepEqual(ascent.events.filter(([tick]) => tick >= 831), [[831, 'land'], [835, 'jump'], [860, 'land']]);
  assert.deepEqual(ascent.at(860).hero, { x: 111104, y: 32768, grounded: true });
  assert.equal(ascent.at(831).hero.y - ascent.at(860).hero.y, 32 * 256);
  assert.deepEqual([ascent.world.score, ascent.world.lives], [600, 3]);
  checkBoundary(ledge, 900);

  // The standing jump misses. Holding right afterwards reaches the face of the ledge.
  // A second jump from there clears it, with the original spear still in the wall.
  const approach = Array(80).fill(A.Right);
  approach[0] = A.Jump | A.Throw;
  approach[54] |= A.Jump;
  const practice = compare(ledge, 'ledge-wall-and-retry', approach, 1, true,
    { start: { tx: 25, ty: 11, lives: 3 } });
  assert.deepEqual(practice.events, [[1, 'jump'], [1, 'throw'], [2, 'spearStick'], [36, 'land'],
    [39, 'enemySpawn'], [55, 'jump'], [80, 'land']]);
  assert.deepEqual(practice.at(36).hero, { x: 102912, y: 40960, grounded: true });
  assert.deepEqual(practice.at(51).hero, { x: 107520, y: 40960, grounded: true });
  assert.deepEqual(practice.at(54).hero, practice.at(51).hero);
  assert.deepEqual(practice.at(80).hero, { x: 112640, y: 32768, grounded: true });
  assert.deepEqual(practice.at(2).spears, [{ x: 107520, y: 42408, stuck: true }]);
  assert.deepEqual(practice.at(80).spears, practice.at(2).spears);

  const summit = checkSample(ladder, 998);
  assert.deepEqual(summit.at(919).hero, { x: 514 * 256, y: 127 * 256, grounded: false, climbing: true });
  assert.deepEqual(summit.at(998).hero, { x: 514 * 256, y: 48 * 256, grounded: true });
  assert.deepEqual([summit.world.score, summit.world.lives], [600, 3]);
  checkBoundary(ladder, 1012);

  const start = { tx: 32, ty: 9, lives: 3 };
  const climb = (name: string, runs: [number, number][]) =>
    compare(ladder, name, decodeInputs(runs), bot.seed, true, { start });
  const reverse = climb('ladder-stop-and-reverse', [
    [A.Up, 22], [0, 4], [A.Up | A.Down, 4], [A.Down, 12], [A.Right | A.Throw, 6],
    [A.Up, 70], [0, 2], [A.Down, 90],
  ]);
  assert.deepEqual(reverse.at(22).hero, { x: 514 * 256, y: 106 * 256, grounded: false, climbing: true });
  assert.deepEqual(reverse.at(30).hero, reverse.at(22).hero, 'release and opposed directions hold the rung');
  assert.equal(reverse.at(42).hero.y - reverse.at(30).hero.y, 12 * 256, 'reverse by exactly twelve pixels');
  assert.deepEqual(reverse.at(48).hero, reverse.at(42).hero, 'horizontal input cannot move along a rung');
  assert.equal(reverse.at(48).spears.length, 0, 'throwing while climbing cannot launch a spear');
  assert.deepEqual(reverse.at(118).hero, summit.at(998).hero);
  assert.deepEqual(reverse.at(200).hero, { x: 514 * 256, y: 128 * 256, grounded: true });
  assert.deepEqual(reverse.at(201).hero, { x: 514 * 256, y: 140 * 256, grounded: true, height: 20 * 256 });

  const release = climb('ladder-release-and-throw', [[A.Up, 12], [A.Right | A.Jump | A.Throw, 1], [0, 12]]);
  assert.deepEqual(release.events, [[13, 'throw'], [14, 'spearStick'], [22, 'land']]);
  assert.deepEqual(release.at(13).hero, { x: 514 * 256, y: 116 * 256 + 64, grounded: false });

  // Starting on the upper rung, Down + Jump drops through it; holding Down alone would descend.
  // Crouching on the solid floor lowers the throw and keeps the feet in the same position.
  const drop = climb('ladder-drop-and-crouch', [[A.Up, 80], [A.Down | A.Jump, 1], [0, 30], [A.Down | A.Right | A.Throw, 1], [0, 1]]);
  assert.deepEqual(drop.at(81).hero, { x: 514 * 256, y: 48 * 256 + 64, grounded: false });
  assert.ok(drop.at(111).hero.grounded);
  assert.deepEqual(drop.at(112).hero, reverse.at(201).hero);
  assert.deepEqual(drop.at(112).spears, [{ x: 526 * 256, y: 146 * 256, stuck: false }]);
  assert.deepEqual(drop.at(113).hero, reverse.at(200).hero);

  // The greybox uses lowercase k (knives), not the uppercase K used for a door key.
  const shelf = checkSample(knives, 1027);
  const available = { x: 562 * 256, y: 68 * 256, taken: false };
  const initialKit = { active: 'spear', spare: null, pickups: [available] };
  const equipped = { active: 'knives', spare: 'spear', pickups: [{ ...available, taken: true }] };
  assert.deepEqual(shelf.at(1026).inventory, initialKit);
  assert.deepEqual(shelf.at(1027).inventory, equipped);
  assert.deepEqual(shelf.events.filter(([, type]) => type === 'pickup'), [[1027, 'pickup']]);
  assert.deepEqual([shelf.world.key, shelf.world.score, shelf.world.lives], [false, 600, 3]);
  checkBoundary(knives, 1063);

  const shelfStart = { tx: 32, ty: 4, lives: 3 };
  const fromShelf = (name: string, runs: [number, number][], useFullGate = true) =>
    compare(knives, name, decodeInputs(runs), bot.seed, useFullGate, { start: shelfStart });

  // Exercise the new weapon, the existing spear and a second pass over the pickup.
  // The temporary wall shortens the knife's flight on this route.
  const swap = fromShelf('knives-fan-and-swap', [
    [A.Right, 32], [A.Throw, 1], [0, 1], [A.Swap, 2], [0, 13], [A.Throw, 1], [0, 2],
    [A.Swap, 1], [0, 17], [A.Throw, 1], [0, 17], [A.Left, 30], [A.Right, 30],
  ], false);
  assert.deepEqual(swap.events.filter(([, e]) => ['pickup', 'swap', 'throw'].includes(e)),
    [[29, 'pickup'], [33, 'throw'], [35, 'swap'], [50, 'throw'], [53, 'swap'], [71, 'throw']]);
  assert.deepEqual(swap.at(34).spears, [58, 57, 59].map(y =>
    ({ kind: 'knives', x: 572 * 256, y: y * 256, stuck: false })));
  assert.deepEqual(swap.at(35).inventory, { ...equipped, active: 'spear', spare: 'knives' });
  assert.equal(swap.at(50).spears.length, 1);
  assert.equal(swap.world.score, 0, 'revisiting the pickup gives no points');

  const hit = fromShelf('knives-hit-hollow', [
    [A.Right, 34], [A.Left, 121], [A.Left | A.Throw, 1], [A.Left, 14],
  ]);
  assert.deepEqual(hit.at(157).events, ['enemyHit', 'enemyDie']);
  assert.deepEqual([hit.at(157).spears.length, hit.world.score, hit.world.lives], [2, 100, 3]);

  // Before the first checkpoint, a death restores the spear and restocks the shelf.
  const restock = fromShelf('knives-respawn-and-collect', [
    [A.Right, 34], [A.Left, 320], [0, 82], [A.Right, 29],
  ]);
  assert.deepEqual(restock.events.filter(([, e]) => e === 'pickup' || e === 'death'),
    [[29, 'pickup'], [346, 'death'], [465, 'pickup']]);
  assert.deepEqual(restock.at(1).inventory, initialKit);
  assert.deepEqual(restock.at(435).inventory, equipped);
  assert.deepEqual(restock.at(436).inventory, initialKit);
  assert.deepEqual(restock.at(465).inventory, equipped);
  assert.deepEqual([restock.world.score, restock.world.lives], [0, 2]);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
