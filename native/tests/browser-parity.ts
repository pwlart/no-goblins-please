import assert from 'node:assert/strict';
import { runCli } from './run-cli';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeInputs, type Replay } from '../../prototypes/first-level/src/replay/replay';

const [executable, directory] = process.argv.slice(2);
const files = readdirSync(directory).filter(name => name.endsWith('.json')).sort();
assert.ok(files.length, 'Expected stored browser replays');
for (const name of files) {
  const path = join(directory, name);
  const replay: Replay = JSON.parse(readFileSync(path, 'utf8'));
  const expected = decodeInputs(replay.inputs);
  const text = runCli(executable, ['--frames', path]);
  const actual = text ? text.split(/\r?\n/).map(Number) : [];
  assert.deepEqual(actual, expected, name);
  console.log(`${name}: ${expected.length} matching ticks`);
}
