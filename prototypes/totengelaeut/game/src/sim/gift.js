// The chain moment: the safe has given it, and he stands for it while nothing else moves and no play time passes. It comes
// once, from the safe alone; what he owns is settled before it starts (G.keep.chain), so a save in its middle is right.
import { DT, GRAV, emit, move } from './core.js';
import { bootOn } from './boot.js';

// What happens when, in seconds: a `gift` event each. After SKIP seconds a new press ends it.
export const GIFT = [['klonk', 0], ['burst', .35], ['rise', 1.25], ['crown', 2.25], ['bind', 3.65], ['throw', 4.15], ['taut', 4.5], ['home', 5.2], ['done', 6.4]];
const SKIP = 1, FALL = 3, KEYS = ['l', 'r', 'u', 'd', 'jump', 'throw', 'plain'];

const wear = G => Object.assign(G.s, { st: 'home', x: G.p.x + G.p.f * .05, y: G.p.y + 1.3, vx: 0, vy: 0, a: 0 });
const say = (G, k) => emit(G, 'gift', G.p.x, G.p.y + 1.3, { k, t: G.gift.t });
function end(G) { say(G, 'done'); forgetGift(G); }

// x: the middle of the safe. G.gift: t, seconds into the moment; x; f, which way the safe lies from him.
export function giveGift(G, x) {
  const p = G.p, f = x < p.x ? -1 : 1;
  Object.assign(p, { f, vx: 0, vy: Math.min(p.vy, 0) });
  wear(G); if (G.boot.st !== 'on') bootOn(G); // nothing hangs in the air meanwhile
  G.phase = 'gift'; G.gift = { t: 0, x, f, n: 0, held: null, fall: 0 };
}

export function gifted(G, inp) {
  const g = G.gift, p = G.p, down = KEYS.filter(k => inp[k]), fresh = !!g.held && down.some(k => !g.held.includes(k));
  // Keys that are down stay down: none of them counts as a press once he moves again.
  g.held = down; p.tHeld = !!inp.throw; p.jHeld = !!inp.jump; if (G.grip.split) p.plain = !!inp.plain;
  // Caught in the air, he lands first.
  if (!p.ground && g.fall < FALL) {
    g.fall += DT; p.vy -= GRAV * DT; move(G, p, DT); if (p.ground) p.base = p.y;
    return wear(G);
  }
  if (fresh && g.t >= SKIP - 1e-6) return end(G);
  while (g.n < GIFT.length - 1 && g.t >= GIFT[g.n][1] - 1e-6) say(G, GIFT[g.n++][0]);
  if (g.t >= GIFT.at(-1)[1] - 1e-6) return end(G);
  g.t += DT;
}

export function forgetGift(G) {
  if (G.phase === 'gift') G.phase = 'play';
  delete G.gift;
}
