// The places outside the rule of spot.js (needsChain), for flood.mjs: from every one of them, does he get on without the
// chain? The starts are every floor of the cemetery and of the vault in front of the safe, also those only the chain or the
// test mode leads to; from there he moves as in flood-cemetery.mjs, which never has the chain.
import { LEVELS } from '../src/sim/levels/index.js';
import { needsChain } from '../src/sim/spot.js';

export { expand } from './flood-cemetery.mjs';

const L = LEVELS.cemetery;
// Not the top of the vault's roof, nor that of the tower's far wall (46, out of reach of jump and chain): nobody gets there, and
// from the roof, which that wall and the exit's void wall close off, there would be no way on.
const sealed = s => s.kind === 'ceil' && s.x1 > L.MARKS.vault.x && s.y1 === L.MARKS.vault.y || s.y1 >= 46;
const floors = [...L.SOLIDS.filter(s => s.kind !== 'void' && !sealed(s)), ...L.CRUMBLES, ...L.SAFES,
  ...L.LIFTS.flatMap(l => [l.low, l.high].map(y1 => ({ x0: l.x0, x1: l.x1, y0: y1 - .5, y1 })))];
// Room to stand: nothing but a one-way floor may reach into him.
const inside = (x, y) => L.SOLIDS.some(s => !['ledge', 'crumble'].includes(s.kind) && x + .3 > s.x0 && x - .3 < s.x1 && y + 1.5 > s.y0 && y < s.y1 - .001);

export const starts = () => floors.flatMap(s => {
  const out = [], n = Math.max(1, Math.ceil((s.x1 - s.x0 - .7) / 1.5));
  for (let i = 0; i <= n; i++) { const x = s.x0 + .35 + (s.x1 - s.x0 - .7) * i / n; if (!needsChain(L, x) && !inside(x, s.y1)) out.push([x, s.y1]); }
  return out;
});
