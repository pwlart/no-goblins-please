// The bot from the first grave to the end card of the works, each seed in a thread of its own, side by side. Used by
// bot.test.mjs; by itself: node test/through.mjs [seed ...]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
import { create, step, enter, DT } from '../src/sim/sim.js';
import { stamp } from '../src/sim/keep.js';
import { bot } from '../src/sim/bot.js';

// One run: the areas in the order walked, the seconds in each, what killed him and where it ended.
export function run(seed, minutes = 15) {
  let G = create({ seed }), n = 0, from = 0;
  const areas = [G.L.id], secs = [], died = [], bites = new Set();
  // The longest the throw button stayed down while the skull had a ring, in seconds: a person's presses are short.
  let down = 0, held = 0;
  for (; n < 60 * 60 * minutes; n++) {
    if (G.phase === 'end') {
      secs.push(Math.round((n - from) * DT)); from = n;
      const to = G.L.MARKS.exit?.to; if (!to) break;
      G = enter(stamp(G), to); areas.push(to);
    }
    const k = bot(G);
    held = Math.max(held, down = k.throw && G.s.st === 'bite' ? down + 1 : 0);
    step(G, k);
    for (const e of G.ev) if (e.type === 'bite') bites.add(e.id); else if (e.type === 'die') died.push(`${G.L.id} ${e.why} ${e.x.toFixed(1)},${e.y.toFixed(1)}`);
  }
  return { seed, areas, phase: G.phase, deaths: G.deaths, died, secs, bites: [...bites], held: held * DT, total: Math.round(n * DT), at: `${G.L.id} ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)} check ${G.check} ${G.s.st}` };
}

if (!isMainThread && workerData?.through) parentPort.postMessage(run(workerData.seed));

export const runAll = seeds => Promise.all(seeds.map(seed => new Promise((ok, no) => {
  const w = new Worker(new URL(import.meta.url), { workerData: { through: true, seed } });
  w.once('message', m => { ok(m); w.terminate(); }); w.once('error', no);
})));

if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const seeds = process.argv.slice(2).map(Number);
  for (const r of await runAll(seeds.length ? seeds : [1, 2, 3, 4, 5])) console.log(`seed ${r.seed}: ${r.total} s (${r.secs.join(' + ')}), ${r.deaths} deaths, ${r.phase} at ${r.at}${r.died.length ? `; died ${r.died.join(' | ')}` : ''}`);
}
