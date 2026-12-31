// One script for every goal off the path, by name: for the tests, for pictures and for a last look. Each reads the state
// and presses buttons, with no memory of its own; on the long way there the ordinary bot plays. They start at a post end
// with the chain (the two vault goals at the vault post, the others at the start post); `alcove` needs the iron boot, and
// a `grave-` script its good. The last six are the second area's, all from its start post.
import { bot, aim, press, toward, climbSecret } from './bot.js';
import { approach, viaLink, onChain, across, hoopWay, keys, dir, off } from './ways.js';
import { loaded } from './pull.js';

const sgn = v => (v < 0 ? -1 : 1);
const way = (ring, y, at, x0, x1, top, o) => ({ ring, y, at, to: { x0, x1, y: top }, ...o });
const WAYS = {
  owngrave: way('over-owngrave', 0, 2.5, -6.5, -3, 6.2), eye: way('over-eye', 4.2, 30, 35.5, 38, 10), riser: way('over-riser', 1.8, 66, 60, 62.5, 7),
  cock: way('over-cock', 8.6, 83.8, 87.5, 89.5, 13.2), roof: way('over-roof', 8.4, 113.5, 118, 125, 13.8), crypt: way('over-crypt', 0, 126.5, 136, 198, 1.2),
  purse: way('over-purse', 8.8, 249.9, 253.5, 256, 14),
  // Back across the pit, out of the niche, and on across the pit again.
  back: way('pit', -24, 479.5, 452, 470, -24, { swing: true }), niche: way('niche', -26.8, 468.6, 452, 470, -24, { flat: true }), pit: way('pit', -24, 469, 478, 486, -24, { swing: true }),
  // The second area: up to the chimney ledge, from the lower bell ledge to the upper, and back under the bridge.
  chimney: way('chimney', 12.6, 185.6, 191.6, 193.6, 19.6), rope2: way('rope2', 14, 568, 576, 579.6, 18.8), shift: way('shift', .4, 612, 598, 605.8, -3.2, { swing: true }),
};
// Off the eaves by the hoop `drop` and on to `rope1`, down onto the lower bell ledge: the way of HOOPS, with one ring more.
const ROPE = [{ at: 551.1, y: 7.8, x0: 542.8, x1: 552, rings: ['drop', 'rope1'], to: { x0: 565.2, x1: 569, y: 14 } }];

const floor = (x0, x1, y) => ({ x0, x1, y });
// The floor he stands on, or left last: at height y between x0 and x1.
const from = (G, y, x0, x1) => Math.abs(G.p.base - y) < .05 && G.p.x > x0 && G.p.x < x1;
const walk = (G, x, tol = .25) => press(G, { go: Math.abs(x - G.p.x) > tol ? sgn(x - G.p.x) : 0 });
const hop = (G, a, b) => press(G, toward(G, { from: a, to: b }));
// A way by chain from the floor he is on; in the air he only holds what he holds.
const take = (G, k) => (G.p.ground ? viaLink(G, k) : keys({ jump: G.p.jHeld }));
const foe = (G, r) => G.en.find(e => e.live && e.k !== 'rock' && e.k !== 'pall' && Math.abs(e.x - G.p.x) < r && Math.abs(e.y - G.p.y) < 4);

function fight(G, e) {
  const k = G.s.st === 'home' ? aim(G, e) : null;
  return press(G, { shoot: k, face: sgn(e.x - G.p.x), recall: G.s.st === 'fly' && G.s.idle > .6 });
}
// Throws of one kind at a mark in the air, from x.
function shoot(G, x, face, aimed) {
  const p = G.p, s = G.s;
  if (s.st === 'fly') return keys({ throw: s.idle > .8 && !p.tHeld });
  if (s.st !== 'home' || !p.ground) return keys();
  return approach(G, x, face) ?? keys({ ...aimed, throw: !p.tHeld });
}

const has = (list, id) => list.includes(id);
// What still lies of a row where the row is: the coins that have moved into the staff's rooms keep their ids.
const left = (G, name) => G.L.COINS.find(c => c.id.startsWith(`coin-${name}-`) && !c.moved && !G.keep.coins.includes(c.id));
// The coins that lie above the roofs of beat 5: on the two bell ledges.
const bells = G => G.L.COINS.filter(c => c.x > 565 && c.x < 580 && c.y > 14 && !G.keep.coins.includes(c.id));

export const GOALS = {
  owngrave: {
    ways: ['owngrave'], done: G => has(G.keep.eggs, 'owngrave'),
    play: G => (from(G, 6.2, -7, -3) ? walk(G, -4.6) : from(G, 0, -6, 8) ? take(G, WAYS.owngrave) : G.p.x < 8 ? walk(G, 2.5) : bot(G)),
  },
  // Three jumps on the one tomb that minds.
  quiet: {
    ways: [], done: G => has(G.keep.eggs, 'quiet'),
    play: G => {
      const p = G.p;
      if (from(G, 2.2, 25.7, 28.8)) return foe(G, 5) ? fight(G, foe(G, 5)) : Math.abs(p.x - 27.25) > .5 ? walk(G, 27.25) : keys({ jump: !p.jHeld });
      return p.x > 29 && p.y < 2.3 ? walk(G, 27.25) : bot(G);
    },
  },
  eye: {
    ways: ['eye'], done: G => has(G.keep.goods, 'eye') || has(G.keep.given, 'eye'),
    play: G => (from(G, 10, 35, 38.5) ? walk(G, 36.6) : from(G, 4.2, 28.6, 31.4) ? take(G, WAYS.eye)
      : from(G, 2.2, 25.6, 30) ? hop(G, floor(26, 28.5, 2.2), floor(29, 31, 4.2)) : from(G, 0, 29, 36) ? walk(G, 24.8) : bot(G)),
  },
  riser: {
    ways: ['riser'], done: G => has(G.keep.coins, 'coin-riser'),
    play: G => (from(G, 7, 59.5, 63) ? walk(G, 60.6) : from(G, 1.8, 63.5, 66.5) ? take(G, WAYS.riser)
      : from(G, 0, 59, 64.5) ? hop(G, floor(59, 64, 0), floor(64, 66, 1.8)) : from(G, 3.6, 66.5, 70.5) ? walk(G, 65) : bot(G)),
  },
  // Tooth 3: from the gallery an upward throw at the weathercock, and it lets fall what it had.
  tooth3: {
    ways: ['cock'], done: G => has(G.teeth, 'cemetery-3'),
    play: G => (from(G, 13.2, 87, 90) ? (has(G.keep.eggs, 'cock') ? walk(G, 88.5) : shoot(G, 89.3, 1, { u: true }))
      : from(G, 8.6, 77, 84.4) ? take(G, WAYS.cock) : bot(G)),
  },
  tooth2: {
    ways: ['roof'], done: G => has(G.teeth, 'cemetery-2'),
    play: G => (from(G, 13.8, 117.7, 125.3) ? walk(G, 122.5, .1) : from(G, 8.4, 111.7, 115.3) ? take(G, WAYS.roof) : climbSecret(G) ?? bot(G)),
  },
  dentures: {
    ways: ['crypt'], done: G => has(G.keep.goods, 'dentures') || has(G.keep.given, 'dentures'),
    play: G => (from(G, 1.2, 135, 198) ? walk(G, 150) : from(G, 0, 119, 127.5) ? (foe(G, 6) ? bot(G) : take(G, WAYS.crypt)) : bot(G)),
  },
  purse: {
    ways: ['purse'], done: G => !left(G, 'purse'),
    play: G => (from(G, 14, 253, 256.4) ? walk(G, left(G, 'purse')?.x ?? 254.5, .1) : from(G, 8.8, 249.1, 252.9) ? take(G, WAYS.purse) : bot(G)),
  },
  // Into the niche no chain is needed: off the edge and back in under it.
  shoe: {
    ways: ['back'], done: G => has(G.keep.goods, 'shoe') || has(G.keep.given, 'shoe'),
    play: G => {
      const p = G.p;
      if (from(G, -26.8, 466.5, 470.5)) return walk(G, 468);
      // In the air off the edge, or off the chain over the pit: to the left.
      if (!p.ground && from(G, -24, 466, 478) && (p.vx < 0 || p.x < 472)) return keys({ l: true, jump: p.jHeld });
      if (p.ground && from(G, -24, 455, 470.35)) return p.x < 469.9 ? approach(G, 470.05, 1) ?? keys(dir(1)) : keys(dir(p.vx < .5 ? 1 : 0));
      const e = foe(G, 7);
      return e && p.x > 478 ? fight(G, e) : from(G, -24, 478, 505) ? take(G, WAYS.back) : p.x > 505 ? walk(G, 480) : bot(G);
    },
  },
  // The left shoe's neighbour: a low throw with the iron boot, and eight coins behind the brick.
  alcove: {
    ways: [], done: G => !left(G, 'alcove'),
    play: G => (G.solids.some(s => s.low === true && s.hides && !s.off) ? shoot(G, 527, 1, { d: true }) : walk(G, left(G, 'alcove')?.x ?? 538, .1)),
  },
  'grave-dentures': { ways: [], done: G => has(G.keep.given, 'dentures'), play: G => bot(G) },
  'grave-eye': { ways: [], done: G => has(G.keep.given, 'eye'), play: G => bot(G) },
  'grave-shoe': {
    ways: ['niche', 'pit'], done: G => has(G.keep.given, 'shoe'),
    play: G => (from(G, -26.8, 466.5, 470.5) ? take(G, WAYS.niche) : from(G, -24, 452, 470.4) ? take(G, WAYS.pit) : bot(G)),
  },
  // A kick through the delivery flap, down the hatch it opens, and the tooth in the cellar.
  hatch: {
    ways: [], done: G => has(G.teeth, 'quarter-1'),
    play: G => {
      if (!has(G.keep.eggs, 'hatch')) return from(G, 0, 88, 96) ? shoot(G, 93, 1, { d: true }) : bot(G);
      return from(G, 0, 85, 96) ? walk(G, 89.5) : from(G, -2, 88, 91) ? walk(G, 86) : from(G, -4.2, 82, 100) ? walk(G, 84.5) : bot(G);
    },
  },
  // The grave good on the chimney ledge. The pallbearer on that roof comes first.
  pegs: {
    ways: ['chimney'], done: G => has(G.keep.goods, 'peg') || has(G.keep.given, 'peg'),
    play: G => (from(G, 19.6, 191.3, 193.9) ? walk(G, 192.6, .1)
      : from(G, 12.6, 180, 206) && !G.en.some(e => e.live && e.k === 'pall') ? take(G, WAYS.chimney) : bot(G)),
  },
  // Up the awnings, and from the last one onto the ledge before it gives way.
  horseshoe: {
    ways: [], done: G => has(G.keep.goods, 'horseshoe') || has(G.keep.given, 'horseshoe'),
    play: G => (from(G, 16.1, 353.1, 355.7) ? walk(G, 354.4, .1) : from(G, 14, 349.9, 353) ? press(G, toward(G, { from: floor(350.2, 352.7, 14), to: floor(353.4, 355.4, 16.1) }, true)) : bot(G)),
  },
  // Tooth 2: throw up at the angel's ruler, and up the step it unfolds into the niche.
  ruler: {
    ways: [], done: G => has(G.teeth, 'quarter-2'),
    play: G => {
      if (from(G, 12.4, 436, 440)) return walk(G, 438.6);
      if (from(G, 10.2, 432.7, 435.3)) return hop(G, floor(433, 435, 10.2), floor(436.2, 439.5, 12.4));
      if (!from(G, 8, 424, 446) || foe(G, 6)) return bot(G);
      return has(G.keep.eggs, 'ruler') ? hop(G, floor(424, 446, 8), floor(433, 435, 10.2)) : shoot(G, 429.5, 1, { u: true });
    },
  },
  // Off the eaves and on by the bell ropes: the coins of both ledges.
  rope: {
    ways: ['rope2'], hoops: ROPE, done: G => !bells(G).length,
    play: G => {
      const coin = bells(G)[0];
      if (from(G, 18.8, 575.7, 579.9)) return walk(G, coin?.x ?? 577.5, .1);
      if (from(G, 14, 564.9, 569.3)) return coin.y < 16 ? walk(G, coin.x, .1) : take(G, WAYS.rope2);
      return hoopWay(G, ROPE) ?? bot(G);
    },
  },
  // Tooth 3: back off the far roof, a kick in the fall at the hoop under the bridge, and swing into the break room.
  break: {
    ways: ['shift'], done: G => has(G.teeth, 'quarter-3'),
    play: G => {
      const p = G.p;
      if (from(G, -3.2, 595.7, 606.3)) return walk(G, 598.5);
      if (from(G, .4, 611.5, 624) && !foe(G, 5)) return (Math.abs(p.vx) < .1 && Math.abs(p.x - 612.4) > .2) || p.x > 612.6 ? approach(G, 612.4, -1) ?? keys(dir(-1)) : keys(dir(-1));
      // In the air west of that roof: the kick, late, so that the hoop takes the head low under the bridge.
      if (!p.ground && from(G, .4, 605, 612)) return keys({ l: true, d: true, throw: G.s.st === 'fly' || (G.s.st === 'home' && p.vy < -12 && !p.tHeld) });
      return bot(G);
    },
  },
};

export function script(G, name) {
  const goal = GOALS[name], p = G.p, s = G.s;
  if (p.dead || G.phase !== 'play' || goal.done(G)) return keys();
  // At a loaded ring the thing is pulled down first, by the press that elsewhere calls the head back (chain.js, force()).
  if (s.st === 'bite') { const k = goal.ways.map(n => WAYS[n]).find(k => k.ring === s.ring.id); return k ? (loaded(G, s.ring) ? off(G) : onChain(G, k)) : (goal.hoops && hoopWay(G, goal.hoops)) || (G.L.HOOPS?.length ? bot(G) : off(G)); }
  return across(G, goal.ways.map(n => WAYS[n])) ?? goal.play(G);
}
