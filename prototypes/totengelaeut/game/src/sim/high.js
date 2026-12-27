// What a loaded ring brings down in the cemetery, and what waits above it. Numbers: HIGH in levels/secrets.js. The pulling
// itself is pull.js, the bell's and the visor's egg are eggs.js; here: the bell's ring ('knell', every time the head strikes
// it, once a throw), the clink of a loaded ring for one without the chain, and the golden frame.
// keep.pose, the likeness in the frame, is [facing -1 | 1, 0 stands | 1 runs | 2 in the air, armour, head 0 on the neck | 1
// away, head x, head y (from his feet), stride (p.run within two steps)]. It is there only once taken (keep.js).
import { DT, emit } from './core.js';
import { loaded } from './pull.js';
import { has, find } from './secrets.js';

const two = v => Math.round(v * 100) / 100;
const pose = ({ p, s }) => [p.f, p.ground ? (Math.abs(p.vx) > 1 ? 1 : 0) : 2, p.armour, s.st === 'home' ? 0 : 1, two(s.x - p.x), two(s.y - p.y), two(p.run % 2.3)];

export function high(G, inp) {
  const { HIGH: H, RINGS, EGGS } = G.L, p = G.p, s = G.s;
  if (G.half && G.ev.some(e => e.type === 'throw')) { delete G.half.clink; delete G.half.rung; }
  if (s.st !== 'home') {
    const bell = EGGS.find(e => e.id === 'knell');
    if (s.st === 'fly' && !G.half?.rung && bell && Math.hypot(bell.x - s.x, bell.y - s.y) <= bell.w) { (G.half ||= {}).rung = true; emit(G, 'knell', bell.x, bell.y); }
    // Before the chain is his, a head that touches a loaded ring only makes it clink; its flight goes on as it was.
    const ring = !G.keep.chain && !G.half?.clink && RINGS.find(r => Math.hypot(r.x - s.x, r.y - s.y) <= H.clink && loaded(G, r));
    if (ring) { (G.half ||= {}).clink = true; emit(G, 'clink', ring.x, ring.y, { id: G.pulls.find(o => o.st === 'up' && o.ring === ring.id).id }); }
  }
  frame(G, H.frame, H.flash);
}

// Who walks through the empty frame: the curtain falls, a flash, and it holds him as he is. He is not stopped. Once.
function frame(G, f, flash) {
  if (has(G, 'still')) return;
  const p = G.p, t = G.half?.still;
  if (p.dead) { if (t !== undefined) delete G.half.still; return; }
  if (t === undefined) {
    if (G.phase === 'play' && Math.abs(p.x - f.x) <= f.half && p.y > f.y - .3 && p.y < f.y + f.h) { (G.half ||= {}).still = 0; emit(G, 'curtain', f.x, f.y); }
    return;
  }
  if ((G.half.still = t + DT) < flash - 1e-6) return;
  delete G.half.still;
  G.keep.pose = pose(G); emit(G, 'flash', f.x, f.y); find(G, 'still', f.x, f.y);
}

export function forgetHigh(G) {
  if (G.half) { delete G.half.still; delete G.half.clink; delete G.half.rung; }
}
