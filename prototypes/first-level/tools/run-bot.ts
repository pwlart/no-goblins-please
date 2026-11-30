/**
 * Runs the planner bot on a level and stores its replay.
 *
 *   npm run bot -- <level> [seed] [--from-checkpoint] [--out <file>]
 *
 * Reads `levels/<level>.txt` and plays it with the fixed jump arc (seed 1 by default), from the
 * level's start or, with `--from-checkpoint`, from its last checkpoint `S` with three lives. Writes
 * the replay to `--out` (a path inside the prototype; default `replays/<level>-bot.json`). Exits
 * with code 1 unless the bot won.
 *
 * The golden replays of the first level:
 *
 *   npm run bot -- level1 --out replays/full-run.json
 *   npm run bot -- level1 --from-checkpoint --out replays/boss-only.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runBot } from '../src/bot/bot';
import type { ReplayStart } from '../src/replay/replay';
import { parseLevel } from '../src/sim/level';
import { START_LIVES } from '../src/sim/tuning';

const args = process.argv.slice(2);
const flag = (name: string): boolean => {
  const i = args.indexOf(name);
  if (i >= 0) args.splice(i, 1);
  return i >= 0;
};
const option = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};

const fromCheckpoint = flag('--from-checkpoint');
const out = option('--out');
const [name, seedArg = '1'] = args;
const seed = Number(seedArg);
if (!name || !Number.isInteger(seed) || args.length > 2 || (out !== undefined && out.startsWith('-'))) {
  console.error('Usage: npm run bot -- <level> [seed] [--from-checkpoint] [--out <file>]');
  process.exit(2);
}

const root = new URL('../', import.meta.url);
const text = readFileSync(new URL(`levels/${name}.txt`, root), 'utf8');

let start: ReplayStart | undefined;
if (fromCheckpoint) {
  const checkpoint = parseLevel(text).entities.filter((e) => e.kind === 'S').pop();
  if (!checkpoint) {
    console.error(`Level "${name}" has no checkpoint "S"`);
    process.exit(2);
  }
  start = { tx: checkpoint.tx, ty: checkpoint.ty, lives: START_LIVES };
}

const t0 = performance.now();
const { replay, result, ticks } = runBot(text, seed, { jumpMode: 'fixed' }, { start });
const seconds = (performance.now() - t0) / 1000;

const file = out ?? `replays/${name}-bot.json`;
const target = new URL(file, root);
mkdirSync(new URL('./', target), { recursive: true });
// The lab loads a replay's level by file name.
writeFileSync(target, `${JSON.stringify({ ...replay, level: name })}\n`);

const played = (ticks / 60).toFixed(1);
const from = start ? ` from the checkpoint at (${start.tx}, ${start.ty})` : '';
console.log(`${name}, seed ${seed}${from}: ${result} after ${ticks} ticks (${played} s of play), bot time ${seconds.toFixed(1)} s`);
console.log(`Wrote ${file}`);
process.exitCode = result === 'won' ? 0 : 1;
