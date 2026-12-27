// node test/flood-high-run.mjs [A|B|C] : the table of the high places, chain and pull on and off, and whether from every
// place found there is a way down to the ground without a death (a trap).
import { flood } from './flood.mjs';

// The ground, and below it the main way that goes on.
const ground = y => y < .05 || Math.abs(y - 3) < .05;
for (const at of process.argv.slice(2).length ? process.argv.slice(2) : ['A', 'B', 'C']) {
  for (const [chain, down] of [[false, false], [false, true], [true, false], [true, true]]) {
    const url = new URL(`flood-high.mjs?at=${at}${chain ? '&chain' : ''}${down ? '&down' : ''}`, import.meta.url), { ZONES, zone } = await import(url);
    const { nodes, back, got } = await flood(url.href, { threads: 3 });
    const up = new Set([...nodes].filter(([, n]) => ground(n.y)).map(([k]) => k)), todo = [...up];
    while (todo.length) for (const k of back.get(todo.pop()) ?? []) if (!up.has(k)) { up.add(k); todo.push(k); }
    const stuck = [...nodes].filter(([k, n]) => !up.has(k) && n.x > 55 && n.x < (at === 'A' ? 97 : at === 'B' ? 131 : 258.5)).map(([, n]) => `${n.x.toFixed(1)},${n.y.toFixed(1)}`);
    const floors = new Set([...nodes.values()].map(n => zone(n.x, n.y)).filter(Boolean));
    console.log(`${at} chain=${+chain} down=${+down} nodes=${nodes.size} | ${Object.keys(ZONES).map(k => `${k}:${floors.has(k) ? 'Y' : '-'}`).join(' ')} | eggs ${['knell', 'visor', 'curtain', 'cock'].filter(e => got.has(e)).join(',') || '-'} | stuck ${stuck.length}${stuck.length ? ' ' + stuck.slice(0, 6).join(' ') : ''}`);
  }
}
