// What the bell costs (package N3). The first blow is as it was: nobody asks, the bill comes and stays open. Every blow after that is
// an encore at PRICE coins. The board at the rope asks first; a second, deliberate blow pays, by the same rule as gold at the offering
// box (collect.js boxes). Who cannot pay is asked whether to put it on the slate, and whoever then says yes has ordered the bailiff.
// The question is asked again when it turns from money to credit (the last coin has gone, or a coin has been found): G.tab.credit.
// G.tab { t, wait, credit, sure, called } is there only while the question stands. Same law as sim.js.
import { DT, emit } from './core.js';
import { ASK, HEAR, purse, tally } from './collect.js';
import { has, find } from './secrets.js';
import { summonBailiff, helmet } from './bailiff.js';
import { peal, fallen } from './shatter.js';

export const TOLL = { price: 5, all: 100, hold: .35 }; // hold: seconds of up at the counter, as long as at a post
export const everything = G => tally(G.keep, G.L).coins >= tally(G.keep, G.L).of.coins; // ever found; spent ones count

// The thrown head at the bell that has been struck before (sim.js ringBell). Once a throw.
export function struck(G, b) {
  const s = G.s; if (G.phase !== 'play' || fallen(G) || s.rung || Math.hypot(s.x - b.x, s.y - b.y) > G.L.BELL_R + s.r || s.vy < 0 && s.y > b.y + .4) return;
  s.rung = true; s.vx *= -.4; s.vy = -2;
  if (G.due) { helmet(G, b); return; } // during the fight it costs nothing
  const encore = how => { delete G.tab; peal(G, b, how); }; // a step, and the fifth brings it down
  // All coins ever found: the golden clapper, once and for nothing. Whoever has beaten the bailiff rings for nothing for good.
  if (!has(G, 'clapper') && everything(G)) { find(G, 'clapper', b.x, b.y); return encore({ gold: true }); }
  if (has(G, 'bailiff')) return encore({ free: true });
  const credit = purse(G.keep) < TOLL.price, A = G.L.DUE.arena, p = G.p; let yes = s.sure && G.tab?.credit === credit; delete s.sure;
  // The bailiff comes only to whoever is up here between his bars: not to someone who sinks with the coffin beside the bell.
  if (credit && !(p.x > A.x0 && p.x < A.x1 && p.y > A.y - .1 && p.y < A.y + 3)) yes = false;
  if (!yes) { G.tab = { t: ASK, wait: HEAR, credit }; return emit(G, 'price', b.x, b.y, { credit }); }
  if (credit) { delete G.tab; return summonBailiff(G); }
  G.keep.spent += TOLL.price; encore({ paid: TOLL.price }); if (!fallen(G)) G.tab = { t: ASK, wait: HEAR, credit };
}

// A new life, or the test mode comes or goes: no question stands, and the bailiff has never been here.
export function forgetBill(G) { delete G.tab; delete G.due; }

export function bill(G, press, inp) {
  const s = G.s, p = G.p;
  if (p.dead || G.phase !== 'play') { delete G.tab; return; }
  if (G.ev.some(e => e.type === 'throw')) { delete s.rung; delete s.sure; }
  const a = G.tab;
  if (a) {
    if ((a.t -= DT) <= 1e-6) delete G.tab;
    a.wait -= DT;
    if (a.called && s.st === 'home') { a.called = false; a.wait = HEAR; }
    if (press) { if (a.wait <= 1e-6) a.sure = true; if (s.st === 'back') a.called = true; a.wait = HEAR; }
    if (G.ev.some(e => e.type === 'throw')) { if (a.sure) s.sure = true; a.sure = false; }
  }
  // The counter in the office takes what the first blow cost, from whoever holds up before it for TOLL.hold (a tap, a throw upwards or
  // running past is not a yes), and nothing once the bailiff is beaten and the bill void. The receipt is an egg. G.half.pay: held so
  // far; G.half.short: it was too little, and the shutter stays down until he lets go.
  const c = G.L.DUE.counter;
  if (inp?.u && !inp.throw && has(G, 'toll') && !has(G, 'settled') && !has(G, 'bailiff') && Math.abs(p.x - c.x) < .8 && Math.abs(p.y - c.y) < .1 && p.ground) {
    const h = (G.half ||= {}), was = h.pay || 0; h.pay = was + DT;
    if (was >= TOLL.hold || h.pay < TOLL.hold) return;
    if (purse(G.keep) >= TOLL.price) { G.keep.spent += TOLL.price; find(G, 'settled', c.x, c.y); emit(G, 'settled', c.x, c.y); }
    else { h.short = true; emit(G, 'short', c.x, c.y); }
  } else if (G.half?.pay) { delete G.half.pay; delete G.half.short; if (!Object.keys(G.half).length) delete G.half; }
}
