// Wild keys from every lantern of both areas, as long as he stays above ground, hashed state for state. golden-wild.json was
// recorded with the rules as they were before the dark below was dug: whoever never falls plays the same cemetery. The
// record is of way 1's chain, so that is the grip these runs are flown with.
// Record again only when a rule above ground is meant to change: node test/wild.mjs --record [folder of the rules to record from]
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { grip } from '../src/sim/grip.js';

// The pit that is open now: with spikes he dies under -2.1, so there a run ends for the old rules and the new ones alike.
const PIT = { x0: 40, x1: 42.6, y: -2.1 };
// In two gaps of the quarter a clothes line catches him now (sim/flats.js): there a run ends at its first `line` event. The old
// rules know no such event, so the place and the height are written down here, the same for both.
const NETS = [{ x0: 166, x1: 180, y: 7.4 }, { x0: 206, x1: 226.5, y: 7.4 }];
// A foe remembers the block it stands on. Two houses of the quarter are shells now (flats.js) and their roofs are pieces of
// their own, the same floor: those are hashed as the house they were part of.
const SHELLS = [[180, 206], [226.5, 252]];
function asBefore(o) {
  const h = o.hid && o.y0 === 10 && o.y1 === 12.6 && SHELLS.find(([a, b]) => o.x0 >= a && o.x1 <= b);
  return h ? { x0: h[0], x1: h[1], y0: -14, y1: 12.6, kind: 'house' } : o;
}
const foes = G => (G.L.id === 'quarter' ? G.en.map(e => (e.on ? { ...e, on: asBefore(e.on) } : e)) : G.en);
const pure = G => JSON.stringify({ p: { ...G.p, on: 0 }, s: G.s, en: foes(G), r: G.r, t: G.t, keep: G.keep, check: G.check, deaths: G.deaths, form: G.form });

export function wild({ create, step }, area) {
  const out = {};
  for (let c = 0; c < create({ area }).L.CHECK.length; c++) for (let seed = 1; seed <= 6; seed++) {
    const G = create({ area, check: c, seed, grip: grip(1) }), h = createHash('sha256'); let r = seed * 7919 + c, k = {}, left = 0, n = 0;
    const rand = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
    while (n < 2400) {
      if (left-- <= 0) { left = rand() * 30; const d = rand(); k = { l: d > .75, r: d < .55, u: rand() < .3, d: rand() < .2, jump: rand() < .4, throw: rand() < .5 }; }
      step(G, k); n++;
      if (area === 'cemetery' && G.p.x > PIT.x0 && G.p.x < PIT.x1 && G.p.y < PIT.y) break;
      if (area === 'quarter' && NETS.some(a => G.p.x > a.x0 && G.p.x < a.x1 && G.p.y < a.y)) break;
      h.update(pure(G));
    }
    out[`${area} ${c} ${seed}`] = [h.digest('hex').slice(0, 16), n];
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--record')) {
  const from = process.argv[3] ? pathToFileURL(resolve(process.argv[3], 'sim.js')) : new URL('../src/sim/sim.js', import.meta.url), rules = await import(from);
  const all = { ...wild(rules, 'cemetery'), ...wild(rules, 'quarter') };
  writeFileSync(new URL('golden-wild.json', import.meta.url), '{\n' + Object.entries(all).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
  console.log(Object.keys(all).length, 'runs', Object.values(all).reduce((a, v) => a + v[1], 0), 'ticks, from', String(from));
}
