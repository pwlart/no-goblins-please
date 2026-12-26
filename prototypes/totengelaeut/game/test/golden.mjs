// The runs that pin the rules down tick for tick, and their recorder. test/golden.json was written before the level data
// moved out of the rules. Record again only when a rule or the level is meant to change: node test/golden.mjs --record
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { create, step } from '../src/sim/sim.js';
import { bot } from '../src/sim/bot.js';

const EVERY = 600;
// A player without eyes: it runs, hops and throws by the clock and dies of it, by a blow and in the first grave.
const clumsy = (G, n) => ({ l: false, r: n % 400 < 340, u: false, d: false, jump: n % 97 < 20, throw: n % 131 < 3 });

export const RUNS = {
  ...Object.fromEntries([1, 2, 3, 4, 5].map(seed => [`bot${seed}`, { seed, play: bot, done: G => G.ev.some(e => e.type === 'toll'), max: 60 * 420 }])),
  deaths: { seed: 7, play: clumsy, done: (G, n) => n >= 1600, max: 1600 },
};

// ticks, deaths, a hash of p.x, p.y, s.x, s.y over every tick, and that hash as it stood every 600 ticks (to find a mismatch).
export function play(name) {
  const { seed, play: who, done, max } = RUNS[name], G = create({ seed, check: 0 }), h = createHash('sha256'), marks = [], now = () => h.copy().digest('hex').slice(0, 16);
  let n = 0, over = false;
  while (!over && n < max) {
    step(G, who(G, n)); n++;
    h.update(`${G.p.x},${G.p.y},${G.s.x},${G.s.y};`);
    if (n % EVERY === 0) marks.push(now());
    over = done(G, n);
  }
  return { ticks: n, deaths: G.deaths, hash: now(), marks };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--record')) {
  const all = Object.fromEntries(Object.keys(RUNS).map(name => [name, play(name)]));
  writeFileSync(new URL('golden.json', import.meta.url), '{\n' + Object.entries(all).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
  for (const [k, v] of Object.entries(all)) console.log(k, v.ticks, 'ticks,', v.deaths, 'deaths', v.hash);
}
