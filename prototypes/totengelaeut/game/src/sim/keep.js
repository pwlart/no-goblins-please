// What outlives a death and an area, and the form in which it is saved. Pure: main.js owns the storage.
import { LEVELS } from './levels/index.js';

export const newKeep = () => ({ v: 1, area: 'cemetery', check: 0, deaths: 0, t: 0, teeth: [], coins: [], goods: [], given: [], perks: [], chain: false, eggs: [], spent: 0 });

// The keep of a direct start (?area=). In an area that is all chain he has it, and he got there by striking the vault's bell;
// the test level is about the chain too. Elsewhere undefined: the run starts with a new keep.
export const trialKeep = L => (L.chain || L.trial ? { ...newKeep(), area: L.id, chain: true, eggs: L.chain ? ['toll'] : [] } : undefined);

// lent, true or absent: a chain the test mode gave, not yet his own (giveBack). Always written, so a save without it is an old one.
export const pack = keep => JSON.stringify({ ...keep, lent: !!keep.lent });

// Where one cannot do without the chain: behind the safe that holds it, and in an area that is nothing but chain.
export const needsChain = (L, x, y = 0) => L.chain || y < 40 && !!L.MARKS.vault && L.SAFES.some(f => f.holds === 'chain' && x > f.x1);

// A death or a load at c, a checkpoint (or where a coffin leads) of L: a lent chain is his own if that place needs it, else
// it is taken back, and the safe is shut again. True if it was taken. Without L and c it is the keep's checkpoint; inside a
// run that one may be old, so the rules hand in the live one.
export function giveBack(keep, L = LEVELS[keep.area], c = L.CHECK[keep.check]) {
  if (!keep.lent) return false;
  delete keep.lent;
  if (needsChain(L, c.x)) return false;
  keep.chain = false; return true;
}

// pose, the likeness in the golden frame (high.js), is the one optional field: not in newKeep(), taken over when it is sound,
// else dropped without a word.
const soundPose = a => Array.isArray(a) && a.length === 7 && a.every(v => Number.isFinite(v) && Math.abs(v) < 100) && Math.abs(a[0]) === 1 && [0, 1, 2].includes(a[1]) && [0, 1, 2].includes(a[2]) && [0, 1].includes(a[3]);

// null for no save, a broken one, one of another version or one that names a place this game has not got
// or only has for trying things out.
export function unpack(text) {
  let k; try { k = JSON.parse(text); } catch { return null; }
  if (!k || typeof k !== 'object') return null;
  const keep = newKeep();
  for (const [name, fresh] of Object.entries(keep)) {
    const v = k[name];
    if (Array.isArray(fresh) ? !Array.isArray(v) : typeof v !== typeof fresh || (typeof v === 'number' && !(v >= 0 && v < Infinity))) return null;
    keep[name] = v;
  }
  if (keep.v !== 1 || !Object.hasOwn(LEVELS, keep.area) || LEVELS[keep.area].trial || ![keep.check, keep.deaths, keep.spent].every(Number.isInteger) || keep.check >= LEVELS[keep.area].CHECK.length) return null;
  if (k.lent !== undefined && typeof k.lent !== 'boolean') return null;
  // An old save: a chain before the safe, never fetched by coffin post, can only be the test mode's.
  if (k.lent ?? (keep.chain && !keep.eggs.includes('post') && !needsChain(LEVELS[keep.area], LEVELS[keep.area].CHECK[keep.check].x))) keep.lent = true;
  if (soundPose(k.pose)) keep.pose = k.pose;
  return keep;
}

// The seconds of the real run: what the test mode took does not count (G.god.t: the second it was switched on, G.untimed:
// what it has taken before).
export const played = G => (G.god ? G.god.t : G.t) - (G.untimed || 0);

// Writes where the run stands into its keep, before it is saved; in god mode that is still the real one (spot.js). What the
// test mode did never counts: G.held is where the real run stood when it was switched on (until a real run stands somewhere
// again).
export const stamp = G => Object.assign(G.own || G.keep, { area: G.held?.area ?? G.L.id, check: G.held?.check ?? G.check, deaths: G.deaths, t: played(G) });

// The events of a tick that are worth saving after, and the text to save then; null if nothing is due. A god mode run
// saves nothing at all, and neither does a level for trying things out.
const SAVES = ['check', 'tooth', 'coin', 'good', 'thanks', 'safe', 'offer', 'sale', 'egg', 'bill', 'post', 'gilded', 'encore', 'settled'];
export const toSave = G => !G.god && !G.L.trial && G.ev.some(e => SAVES.includes(e.type) || e.type === 'armour' && e.gold) ? pack(stamp(G)) : null; // a blow that takes gold changes the keep
