// The bot's way out of the dark: one list of steps per stretch, each step [when it is its turn, the buttons]. The first
// whose turn it is goes. No memory: the step is read from where he stands, what is found and where the head is.
import { approach, keys, dir } from './ways.js';

const sgn = v => (v < 0 ? -1 : 1), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Jump: pressed anew from a floor, held while rising.
const hop = (p, now) => (p.ground ? now && !p.jHeld : p.vy > 0);
// Walks to x, hopping over what stands in the way.
function walk(G, x) {
  const p = G.p, d = sgn(x - p.x);
  const block = G.solids.some(s => !s.off && s.kind !== 'ledge' && p.x + d * .9 > s.x0 && p.x + d * .9 < s.x1 && s.y1 > p.y + .2 && s.y1 < p.y + 2.3 && s.y0 < p.y + 1);
  return keys({ ...dir(Math.abs(x - p.x) < .2 ? 0 : d), jump: hop(p, block) });
}
// One jump onto a floor: from under or beside it, steering onto it.
function up(G, x0, x1, near) {
  const p = G.p, away = clamp(p.x, x0 + .5, x1 - .5) - p.x;
  return keys({ ...dir(Math.abs(away) < .1 ? 0 : sgn(away)), jump: hop(p, Math.abs(away) < near) });
}
// The head is called back with a press.
const recall = G => keys({ throw: G.s.st === 'fly' && !G.p.tHeld });

// The trial pit. TOP parts the decks, BANK is where the black water ends and STONES where one comes down on each way over.
const TOP = -16.1, FAR = 21.7, BANK = 31.9, LADDER = 41.95, STONES = [29.4, 26.6, 23.8, 20.6];
const upper = p => (p.ground ? p.y : Math.min(p.y, p.base)) > TOP;
const has = (G, id) => G.keep.eggs.includes(id);

// Over the stones: to the left edge of what he stands on, and off.
function stride(G) {
  const p = G.p;
  if (p.ground) return keys({ l: true, jump: p.x < p.on.x0 + .2 && !p.jHeld });
  const off = (STONES.find(x => x < p.x + .35) ?? STONES.at(-1)) - p.x, left = off - p.vx * Math.abs(p.vx) / 68;
  return keys({ ...dir(Math.abs(left) < .1 ? 0 : sgn(left)), jump: p.vy > 0 });
}
// Comes to rest at x looking west. Turning round takes him a hair further: whoever already looks there may stand .1 wider,
// or at the edge he would turn to and fro for ever.
const settle = (G, x, tol) => (G.p.f < 0 && Math.abs(G.p.x - x) < tol + .1 && Math.abs(G.p.vx) <= 1 ? null : approach(G, x, -1, tol));
// Only on the floor of the lower deck he brakes to a place; else he walks, over the edge of the basin too.
const deck = p => p.ground && p.y > -19.5;
// The lamp into the black water from the bank, and over once the stones are there.
function cross(G) {
  const p = G.p, s = G.s, pool = G.L.BELOW.find(b => b.id === G.below.id).ghosts;
  const lamp = s.st === 'fly' && s.wet && s.x > pool.x0 && s.x < pool.x1;
  if (lamp) {
    if (!deck(p)) return walk(G, 32.6);
    return G.below.glow > 0 && p.on?.x0 < BANK && p.x < 34.4 ? stride(G) : settle(G, 32.6, .3) ?? keys();
  }
  // In the wrong water, or lying about: back with it.
  if (s.st !== 'home') return s.wet || s.idle > 1.5 ? recall(G) : keys();
  if (!deck(p)) return walk(G, 32.6);
  return settle(G, 32.6, .3) ?? keys({ d: true, throw: !p.tHeld });
}
// The porter is looked in the eyes, from the lower deck in front of him.
function gaze(G) {
  const p = G.p;
  if (G.s.st !== 'home') return recall(G);
  if (p.ground && Math.abs(p.y + 19.2) < .05 && p.x > 35.5 && p.x < 37.5) return settle(G, 36.5, .9) ?? keys({ u: true });
  return walk(G, 36.5);
}
// East along the upper deck; the beetle gets a low throw, and he backs off while the head is out and it is near.
function east(G) {
  const p = G.p, s = G.s, e = G.en.find(e => e.deep && e.live && e.k === 'beetle' && Math.abs(e.y - p.y) < 1.2 && Math.abs(e.x - p.x) < 5);
  if (e && p.ground) {
    const f = sgn(e.x - p.x);
    if (s.st === 'home') return keys(p.f !== f ? dir(f) : { d: true, throw: !p.tHeld });
    // Back off, but leave the throw its chance: called back at once it never gets there, and the two swing to and fro.
    if (Math.abs(e.x - p.x) < 2.5) return { ...(s.idle > .4 || f * (s.x - e.x) > 0 ? recall(G) : keys()), ...dir(-f) };
  }
  return { ...walk(G, has(G, 'ladder-trial') ? 39.2 : 38), throw: s.st === 'fly' && s.idle > .7 && !p.tHeld };
}
// Board after board. From the upper deck he jumps across to them, from below he first stands under them. From the top
// board he pushes right all the way: the wall of the shaft holds him until he is over the rim.
function climb(G) {
  const p = G.p;
  if (p.ground && !upper(p) && Math.abs(p.x - LADDER) > .7) return walk(G, LADDER);
  return keys({ ...dir(p.base > -3 && p.base < -.1 ? 1 : Math.abs(LADDER - p.x) < .2 ? 0 : sgn(LADDER - p.x)), jump: hop(p, true) });
}

const WAYS = {
  trial: [
    // On a stone, or in the air over the water: on to the far side.
    [G => G.p.ground ? !!G.p.on?.ghost : !upper(G.p) && G.p.x > FAR && G.p.x < BANK && Math.abs(G.p.base + 19.2) < .05, stride],
    // Across: the head comes along, up onto the step and from there onto the upper deck.
    [G => !upper(G.p) && G.p.x < FAR && G.s.st !== 'home', recall],
    [G => !upper(G.p) && G.p.x < FAR && Math.abs(G.p.base + 17.3) < .05, G => up(G, 20.4, 24, 3.4)],
    [G => !upper(G.p) && G.p.x < FAR, G => up(G, 16.8, 18.6, 2.2)],
    [G => has(G, 'ladder-trial') && (!upper(G.p) || G.p.x > 38.9), climb],
    [G => upper(G.p), east],
    [G => !has(G, 'porter') && G.p.x > 34.7, gaze],
    [() => true, cross],
  ],
};

// The boards go on up the shaft, where G.below is gone again.
const shaft = G => G.p.y < -.1 && G.solids.some(o => o.grows && !o.off && o.y1 > -12 && G.p.x > o.x0 - 1.4 && G.p.x < o.x1 + .3);

// Null: nothing special, or a stretch the bot does not know.
export const belowWay = G => G.below ? WAYS[G.below.id]?.find(([when]) => when(G))[1](G) ?? null : shaft(G) ? climb(G) : null;
