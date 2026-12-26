// A flood fill with the real physics, spread over worker threads. Every place is played through on its own, and the results are
// merged in the order of the queue, so it visits the same places in the same order as a single thread would.
// A case module exports: starts(): [x, y][], expand(x, y): { to: [x, y][], done: boolean, got?: string[] }, and, if it wants a
// grid of its own, cell(x, y): string. got: what was picked up or found on the way, gathered over all places.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

if (!isMainThread && workerData?.floodCase) {
  const c = await import(workerData.floodCase);
  parentPort.on('message', list => parentPort.postMessage(list.map(([x, y]) => c.expand(x, y))));
  parentPort.postMessage('ready');
}

export const key = (x, y) => `${Math.round(x * 2)},${Math.round(y * 10)}`;

// Returns nodes (key -> {x, y}), back (key -> keys that lead there), done (keys that need no way on) and got.
export async function flood(caseUrl, { threads = Math.max(2, Math.min(6, availableParallelism() - 2)), chunk = 4 } = {}) {
  const c = await import(caseUrl), nodes = new Map(), back = new Map(), done = new Set(), got = new Set(), queue = [];
  const node = (x, y) => { const k = (c.cell ?? key)(x, y); if (!nodes.has(k)) { nodes.set(k, { x, y }); queue.push(k); } return k; };
  for (const [x, y] of c.starts()) node(x, y);
  const pool = await Promise.all(Array.from({ length: threads }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { floodCase: String(caseUrl) } }); w.once('message', () => ok(w)); w.once('error', no);
  })));
  const ask = (w, list) => new Promise((ok, no) => { const bad = e => { w.off('message', good); no(e); }, good = r => { w.off('error', bad); ok(r); }; w.once('message', good); w.once('error', bad); w.postMessage(list); });
  try {
    while (queue.length) {
      const wave = queue.splice(0), parts = [], results = [];
      for (let i = 0; i < wave.length; i += chunk) parts.push(wave.slice(i, i + chunk));
      let next = 0;
      await Promise.all(pool.map(async w => { while (next < parts.length) { const i = next++; results[i] = await ask(w, parts[i].map(k => [nodes.get(k).x, nodes.get(k).y])); } }));
      parts.forEach((part, i) => part.forEach((from, j) => {
        const r = results[i][j]; if (r.done) done.add(from);
        for (const g of r.got ?? []) got.add(g);
        for (const [x, y] of r.to) { const k = node(x, y); if (!back.has(k)) back.set(k, []); back.get(k).push(from); }
      }));
    }
  } finally { await Promise.all(pool.map(w => w.terminate())); }
  return { nodes, back, done, got };
}

// Places from which nothing in `done` can be reached.
export function traps({ nodes, back, done }) {
  const goal = [...done], ok = new Set(goal);
  for (const k of goal) for (const a of back.get(k) ?? []) if (!ok.has(a)) { ok.add(a); goal.push(a); }
  return [...nodes].filter(([k]) => !ok.has(k)).map(([, n]) => `${n.x.toFixed(1)},${n.y.toFixed(1)}`);
}
