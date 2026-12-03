import assert from 'node:assert/strict';
import { runCli } from './run-cli';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyStart, decodeInputs, type Replay } from '../../prototypes/first-level/src/replay/replay';
import { A } from '../../prototypes/first-level/src/sim/input';
import { parseLevel } from '../../prototypes/first-level/src/sim/level';
import { createWorld, step } from '../../prototypes/first-level/src/sim/world';

const [executable] = process.argv.slice(2);
assert.ok(executable, 'Pass the path to the ngp-replay executable');
const prototype = new URL('../../prototypes/first-level/', import.meta.url);
const levelPath = fileURLToPath(new URL('levels/test-room.txt', prototype));
const level = parseLevel(readFileSync(levelPath, 'utf8'));
const fixturePath = fileURLToPath(new URL('replays/running-jump-throw.json', prototype));
const fixture: Replay = JSON.parse(readFileSync(fixturePath, 'utf8'));

function compare(name: string, replay: Replay, path: string) {
  const world = createWorld(level, replay.seed, replay.options);
  if (replay.start) applyStart(world, replay.start);
  const frames = decodeInputs(replay.inputs);
  const output = runCli(executable, ['--trace', levelPath, path]);
  const rows = output ? output.split(/\r?\n/) : [];
  assert.equal(rows.length, frames.length, name + ' trace length');
  const events = [];
  for (const [index, input] of frames.entries()) {
    step(world, input);
    const body = world.hero.body;
    const expected = {
      tick: world.tick,
      hero: { x: body.x, y: body.y, grounded: body.onGround },
      spears: world.projectiles.map(p => ({ x: p.body.x, y: p.body.y, stuck: p.state === 'stuck' })),
      events: world.events.map(e => e.type),
    };
    assert.deepEqual(JSON.parse(rows[index]), expected, `${name}, tick ${world.tick}`);
    for (const type of expected.events) events.push([world.tick, type]);
  }
  console.log(`${name}: ${frames.length} matching simulation ticks`);
  return events;
}

assert.deepEqual(compare('running-jump-throw', fixture, fixturePath), [
  [3, 'jump'], [3, 'throw'], [31, 'spearStick'], [38, 'land'],
]);

const variants: Record<string, Replay> = {
  'turn-and-throw-during-fixed-jump': {
    ...fixture,
    inputs: [[A.Right | A.Jump, 1], [A.Left | A.Throw, 1], [0, 1]],
  },
  'hold-through-landing': {
    ...fixture,
    inputs: [[A.Jump | A.Throw, 50], [0, 1], [A.Jump | A.Throw, 1], [0, 40]],
  },
  'airborne-throw-and-cooldown': {
    ...fixture,
    options: { jumpMode: 'air' },
    start: { tx: 7, ty: 10, lives: 2 },
    inputs: [
      [A.Left | A.Jump, 3], [A.Left | A.Throw, 1], [A.Right, 1], [A.Right | A.Throw, 1],
      [A.Right, 9], [A.Right | A.Throw, 1], [0, 12], [A.Throw, 1], [0, 160],
    ],
  },
  'walk-into-both-walls': {
    ...fixture,
    // Swapping an empty spare slot does not interrupt movement.
    inputs: [[A.Left, 45], [A.Left | A.Right | A.Swap, 1], [A.Right, 150]],
  },
  'land-on-expiring-spear': {
    ...fixture,
    options: { jumpMode: 'air' },
    start: { tx: 10, ty: 10, lives: 3 },
    inputs: [[A.Throw, 1], [A.Right | A.Jump, 1], [A.Right, 8], [0, 180]],
  },
};
const directory = mkdtempSync(join(tmpdir(), 'ngp-room-'));
try {
  for (const [name, replay] of Object.entries(variants)) {
    const path = join(directory, name + '.json');
    writeFileSync(path, JSON.stringify(replay));
    compare(name, replay, path);
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
