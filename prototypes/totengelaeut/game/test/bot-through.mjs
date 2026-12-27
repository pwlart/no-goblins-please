// The bot from the first grave to the end card of the works, with the safe on its way: node test/bot-through.mjs [seed ...]
import { create, step } from '../src/sim/sim.js';
import { bot } from '../src/sim/bot.js';
import { onward, moveOn } from '../src/areas.js';

export function through(seed) {
  let G = create({ seed }), n = 0, gift = 0, shut = 0;
  const areas = [G.L.id], coins = [];
  for (; n < 60 * 1500; n++) {
    if (G.phase === 'end') { coins.push(G.keep.coins.length); if (!onward(G)) break; G = moveOn(G, onward(G)); areas.push(G.L.id); }
    step(G, bot(G));
    for (const e of G.ev) { if (e.type === 'gift' && e.k === 'done') gift++; if (e.type === 'shut') shut++; }
  }
  return { phase: G.phase, deaths: G.deaths, areas, seconds: Math.round(n / 60), gift, shut, coins, chain: !!G.keep.chain };
}

if (process.argv[1]?.endsWith('bot-through.mjs')) for (const s of (process.argv.length > 2 ? process.argv.slice(2) : [1, 2])) console.log(`seed ${s}`, JSON.stringify(through(+s)));
