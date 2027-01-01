// The secrets of the cemetery: where the rules of its parts hang into the game. Same law as sim.js. What is half done is in
// G.half, there only while it lasts, and never saved; what is found is an egg in the keep. No rule here draws from rnd():
// whoever finds nothing plays the same cemetery.
import { emit } from './core.js';
import { high, forgetHigh } from './high.js';
import { deep, forgetDeep } from './deep.js';
import { forgetGift } from './gift.js';
import { roofs, forgetRoofs } from './roofs.js';
import { office, forgetOffice } from './office.js';
import { cabin } from './cabin.js';
import { figure, forgetFigure } from './figure.js';
import { blinds, forgetBlinds } from './blinds.js';
import { bill, forgetBill } from './bill.js';
import { bailiff } from './bailiff.js';
import { shatter } from './shatter.js';
import { weights } from './weights.js';

export const has = (G, id) => G.keep.eggs.includes(id);
export function find(G, id, x, y, gives) { if (!has(G, id)) { G.keep.eggs.push(id); emit(G, 'egg', x, y, { id, ...(gives && { gives }) }); } }

// One tick, after what lies about has been picked up.
export function secrets(G, inp, press) {
  if (G.L.HIGH) high(G, inp);
  if (G.L.DEEP) deep(G, inp);
  if (G.L.FIGURE) figure(G, inp);
  if (G.L.CABIN) cabin(G);
  if (G.L.OFFICE) office(G, inp);
  if (G.L.BLINDS) blinds(G, inp);
  if (G.L.ROOFTOPS) roofs(G, inp);
  if (G.L.DUE) { bill(G, press, inp); bailiff(G, inp); shatter(G); }
  if (G.L.WEIGHTS) weights(G);
}
// A new life, or the test mode comes or goes: nothing is half done.
export function forgetHalf(G) { forgetHigh(G); forgetDeep(G); forgetGift(G); forgetFigure(G); forgetOffice(G); forgetBlinds(G); forgetRoofs(G); forgetBill(G); delete G.half; }
