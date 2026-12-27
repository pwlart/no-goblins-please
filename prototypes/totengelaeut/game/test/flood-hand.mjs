// What the floods' cases that throw at rings have in common. A module of its own: flood.mjs runs the cases in its own
// workers, so they may not import it.
import { GAME } from '../src/sim/grip.js';

// The cases that throw at rings say what a way 1 hand does: throw held while the head is to stay, let go to have it back.
// hand(G) gives the keys that mean the same with G.grip: sticky, one press to throw and a press to call a biting head home
// (a jump off the skull or a leap does that by itself). reset() before a new start.
export function hand(G) {
  let was = false;
  const h = k => {
    if (h.raw || !G.grip.sticky) return k;
    const want = !!k.throw, itself = k.jump && !G.p.jHeld && (G.p.onSkull || G.p.hang);
    const press = want ? !was : G.s.st === 'bite' && !G.p.tHeld && !itself;
    was = want;
    return { ...k, throw: press };
  };
  h.reset = () => { was = false; };
  return h;
}
// Which way of the chain a case is flown with: ?way=1, else the game's.
export const wayOf = url => +new URL(url).searchParams.get('way') || GAME;
