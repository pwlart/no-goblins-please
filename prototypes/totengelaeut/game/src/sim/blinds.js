// The last window of the tower, on the ride up: whoever peeps behind it looks after a head thrown up past him, until it turns
// back. He is shy: he only comes to the window when the head has been still on its neck for a while. Numbers: BLINDS in
// levels/secrets.js. G.half.blinds, only on the ride: hush (seconds the head has been on its neck), over (1 thrown well,
// 2 past the window). Events: peep, egg 'blinds'.
import { DT, emit } from './core.js';
import { has, find } from './secrets.js';

export function blinds(G, inp) {
  const B = G.L.BLINDS, s = G.s, l = G.lifts.find(o => o.ride);
  if (has(G, 'blinds')) return;
  if (G.p.dead || G.phase !== 'play' || !l || G.p.on !== l && l.away > .5) return forgetBlinds(G);
  const h = ((G.half ||= {}).blinds ||= { hush: 0, over: 0 });
  if (G.ev.some(e => e.type === 'throw')) { h.over = inp.u && h.hush >= B.quiet ? 1 : 0; h.hush = 0; }
  if (s.st === 'home') h.hush += DT;
  if (s.st !== 'fly') { h.over = 0; return; }
  if (!h.over || s.x < B.x || s.x > B.x + 5 || l.y1 < B.from) return;
  if (h.over === 1 && s.vy > 0 && s.y > B.y && s.y < B.y + 1.5) { h.over = 2; emit(G, 'peep', B.x + 7, B.y); }
  else if (h.over === 2 && s.vy < 0) { forgetBlinds(G); find(G, 'blinds', B.x + 7, B.y); }
}
export function forgetBlinds(G) {
  if (!G.half) return;
  delete G.half.blinds;
  if (!Object.keys(G.half).length) delete G.half;
}
