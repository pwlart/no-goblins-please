// The table of heights and traps: node test/deep-table.mjs
import { flood, traps } from './flood.mjs';

const UNDER = /^coin-(pit-|step-4)/;
const CASES = ['roof', 'board', 'tomb', 'tomb&chain', 'tomb&boot', 'tomb&chain&boot', 'open', 'open&chain&boot'];
for (const c of CASES) {
  const r = await flood(new URL(`flood-deep.mjs?${c}`, import.meta.url).href), nodes = [...r.nodes.values()];
  const tomb = !/roof|board/.test(c), roof = nodes.filter(n => n.x > 135.7 && n.x < 199 && n.y > 1.19), board = nodes.filter(n => n.x > 134.4 && n.x < 136 && Math.abs(n.y + .8) < .05);
  const lost = c === 'roof' ? [] : traps(r), coins = [...r.got].filter(id => UNDER.test(id));
  console.log(c.padEnd(16), `places ${nodes.length}, traps ${c === 'roof' ? '-' : lost.length}${lost.length ? ` (${lost.slice(0, 4).join(' ')})` : ''}`,
    tomb ? `, x up to ${Math.max(...nodes.map(n => n.x)).toFixed(2)}, coins under the coffin taken: ${coins.length}` : `, on the board ${board.length}, on the roof ${roof.length}, highest beyond x 136: ${Math.max(...nodes.filter(n => n.x > 135.7).map(n => n.y)).toFixed(2)}`);
}
