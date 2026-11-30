/**
 * Runs the planner bot on a level and stores its replay.
 *
 *   npm run bot -- <level> [seed]
 *
 * Reads `levels/<level>.txt`, plays it with the fixed jump arc (seed 1 by default) and writes
 * `replays/<level>-bot.json`. Exits with code 1 unless the bot won.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runBot } from '../src/bot/bot';

const [name, seedArg = '1'] = process.argv.slice(2);
const seed = Number(seedArg);
if (!name || !Number.isInteger(seed)) {
  console.error('Usage: npm run bot -- <level> [seed]');
  process.exit(2);
}

const root = new URL('../', import.meta.url);
const text = readFileSync(new URL(`levels/${name}.txt`, root), 'utf8');

const start = performance.now();
const { replay, result, ticks } = runBot(text, seed, { jumpMode: 'fixed' });
const seconds = (performance.now() - start) / 1000;

mkdirSync(new URL('replays/', root), { recursive: true });
// The lab loads a replay's level by file name.
writeFileSync(new URL(`replays/${name}-bot.json`, root), `${JSON.stringify({ ...replay, level: name })}\n`);

const played = (ticks / 60).toFixed(1);
console.log(`${name}, seed ${seed}: ${result} after ${ticks} ticks (${played} s of play), bot time ${seconds.toFixed(1)} s`);
console.log(`Wrote replays/${name}-bot.json`);
process.exitCode = result === 'won' ? 0 : 1;
