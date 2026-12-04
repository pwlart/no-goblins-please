// Run both implementations with the same input. The first run also checks
// exactly where the playable excerpt stops matching the full browser level.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decodeInputs, encodeInputs, type Replay } from '../../prototypes/first-level/src/replay/replay';
import { A } from '../../prototypes/first-level/src/sim/input';
import { parseLevel } from '../../prototypes/first-level/src/sim/level';
import { createWorld, step, type World } from '../../prototypes/first-level/src/sim/world';
import { runCli } from './run-cli';

const [runner, excerptFile, sampleFile] = process.argv.slice(2);
assert.ok(runner && excerptFile && sampleFile, 'Pass the replay executable, first-hollow.txt and first-hollow-bot.json');
const reference = new URL('../../prototypes/first-level/', import.meta.url);
const gateText = readFileSync(new URL('levels/greybox-gate.txt', reference), 'utf8');
const openingText = readFileSync(excerptFile, 'utf8');
const grid = (text: string) => text.trimEnd().split(/\r?\n---\r?\n/)[1].split(/\r?\n/);
assert.deepEqual(grid(openingText), grid(gateText).map(row => row.slice(0, 14) + '#'), 'packaged gate excerpt');
const gate = parseLevel(gateText);
const bot: Replay = JSON.parse(readFileSync(new URL('replays/greybox-gate-bot.json', reference), 'utf8'));
const sample: Replay = JSON.parse(readFileSync(sampleFile, 'utf8'));
const opening = parseLevel(openingText);
const temporary = mkdtempSync(join(tmpdir(), 'ngp-encounter-'));

// The same Hollow spawner has a different array index in the full level.
// Its tile identifies it across maps. On the identical map compare raw indices.
function view(w: World, acrossMaps = false) {
  const b = w.hero.body;
  return {
    tick: w.tick,
    hero: { x: b.x, y: b.y, grounded: b.onGround },
    spears: w.projectiles.map(p => ({ x: p.body.x, y: p.body.y, stuck: p.state === 'stuck' })),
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

function compare(name: string, inputs: number[], seed: number, fullGate = false, suppliedFile?: string) {
  const path = suppliedFile ?? join(temporary, name + '.json');
  const replay: Replay = { ...bot, level: 'first-hollow', seed, inputs: encodeInputs(inputs) };
  if (!suppliedFile) writeFileSync(path, JSON.stringify(replay));
  const rows = runCli(runner, ['--trace', excerptFile, path]).split(/\r?\n/);
  assert.equal(rows.length, inputs.length, name + ' trace length');
  const world = createWorld(opening, seed, replay.options);
  const original = fullGate ? createWorld(gate, seed, replay.options) : undefined;
  const events: [number, string][] = [];
  for (const [i, mask] of inputs.entries()) {
    step(world, mask);
    if (original) {
      step(original, mask);
      assert.deepEqual(view(world, true), view(original, true), name + ' original gate, tick ' + world.tick);
    }
    assert.deepEqual(JSON.parse(rows[i]), view(world), name + ' native trace, tick ' + world.tick);
    for (const e of world.events) events.push([world.tick, e.type]);
  }
  console.log(`${name}: ${rows.length} matching simulation ticks`);
  return { world, original, events };
}

try {
  const frames = decodeInputs(bot.inputs);
  // The download contains a shortened recording of the bot's real run. A different RLE
  // grouping is fine, but the starting conditions and every decoded action must agree.
  const { inputs: sampleRuns, ...sampleMetadata } = sample;
  const { inputs: _originalRuns, ...botMetadata } = bot;
  assert.deepEqual(sampleMetadata, { ...botMetadata, level: 'first-hollow' });
  assert.deepEqual(decodeInputs(sampleRuns), frames.slice(0, 381));
  const bundled = compare('bundled-bot', frames.slice(0, 381), bot.seed, true, sampleFile);
  assert.deepEqual([bundled.world.score, bundled.world.lives, bundled.world.hero.body.onGround], [300, 3, true]);

  const { world, original, events } = compare('gate-opening', frames.slice(0, 412), bot.seed, true);
  assert.ok(original);
  assert.deepEqual(events.filter(([, type]) => type === 'enemyDie'), [[59, 'enemyDie'], [202, 'enemyDie'], [345, 'enemyDie']]);
  assert.deepEqual([world.score, world.lives, world.hero.armour], [300, 3, 1]);
  // At the next tick the excerpt's right wall meets the hero. The full level continues.
  step(world, frames[412]);
  step(original, frames[412]);
  assert.ok(world.hero.body.x < original.hero.body.x, 'tick 413 must expose the end of this excerpt');

  const alternate = compare('seeded-contact', Array(313).fill(0), 17);
  assert.deepEqual(alternate.events, [[30, 'enemySpawn'], [271, 'hit'], [271, 'armourBreak'], [295, 'land']]);
  assert.equal(alternate.world.hero.armour, 0);

  const death = compare('lose-a-life', [...Array(90).fill(A.Right), ...Array(220).fill(0)], 7);
  assert.ok(death.events.some(([t, e]) => t === 174 && e === 'death'));
  assert.ok(death.events.some(([t, e]) => t === 301 && e === 'enemySpawn'));
  assert.deepEqual([death.world.lives, death.world.hero.armour], [2, 1]);

  const tap = Array(108).fill(0);
  tap[39] = A.Throw;
  tap[62] = A.Jump | A.Throw; // One press during the freeze after the kill at tick 62.
  const frozen = compare('tap-through-hit-stop', tap, 1);
  assert.deepEqual(frozen.events.filter(([t]) => t >= 62 && t <= 66),
    [[62, 'enemyHit'], [62, 'enemyDie'], [66, 'jump'], [66, 'throw']]);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
