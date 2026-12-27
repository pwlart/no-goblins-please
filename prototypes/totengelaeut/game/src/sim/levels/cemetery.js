// The old cemetery. Data only. x grows to the right, y up, one unit is about 0.8 m, the play plane is z = 0.
// y1 is the walkable top of a solid. 'ledge' is one-way, 'ceil' a roof, 'void' an invisible wall.
const box = (x0, x1, y0, y1, kind, o) => ({ x0, x1, y0, y1, kind, ...o });
const earth = (x0, x1, top) => box(x0, x1, -12, top, 'earth');
const stone = (x0, x1, top) => box(x0, x1, -12, top, 'stone');
const tomb = (x0, x1, y0, y1) => box(x0, x1, y0, y1, 'tomb');
const ledge = (x0, x1, top, o) => box(x0, x1, top - .3, top, 'ledge', o);

const SOLIDS = [
  box(-10, -7, -12, 40, 'void'),
  // A: the grave, the first gap, the lychgate.
  earth(-7, 14, 0), earth(16.6, 40, 0), tomb(22, 24.5, 0, 1.2), tomb(26, 28.5, 0, 2.2), box(29, 31, 0, 4.2, 'stone'),
  // Hard places for one with the chain, each a gallery out of reach of any jump: his own grave, the lychgate's beam.
  ledge(-6.5, -3, 6.2), ledge(35.5, 38, 10),
  // B: mausoleum row, climbed to the right: tomb, roof, a broad ledge, a narrow one, the big mausoleum.
  // The tomb behind the roof is the way back up for whoever falls in between.
  earth(42.6, 56, 0), earth(59, 93, 0), tomb(64, 66, 0, 1.8), box(67, 70, 0, 3.6, 'crypt'), tomb(70, 71.6, 0, 1.8),
  ledge(70.8, 74, 5.3), ledge(74.6, 75.8, 6.9), box(77, 84, 0, 8.6, 'crypt'),
  // The early riser's balcony and the gallery under the weathercock.
  ledge(60, 62.5, 7), ledge(87.5, 89.5, 13.2),
  // C: the main route runs under the ledges; only the climb over them leads to the blank wall.
  earth(95.8, 127, 0),
  ledge(99, 102.5, 2.1, { secret: true }), ledge(104, 107, 4.2, { secret: true }),
  ledge(108.5, 111, 6.3, { secret: true }), ledge(112, 115, 8.4, { secret: true }),
  box(118, 125, 7.6, 8.4, 'crypt', { secret: true }), box(124, 125, 8.4, 12.8, 'crypt', { secret: true }),
  box(118, 125, 12.8, 13.8, 'crypt', { secret: true }),
  // D: down into the sunken graves. The roof keeps them dark.
  stone(127, 130, -1.5), stone(130, 133, -3), stone(133, 136, -4.5), stone(136, 150, -6),
  stone(152.8, 208, -6), tomb(156, 158, -6, -5), box(136, 199, -1.5, 1.2, 'ceil'),
  // Nobody walks back over the crypt roof from the way out.
  box(198, 199, 1.2, 40, 'void'),
  // E: out by two coffin lifts (LIFTS), on through the rain, over the broken wall by crumbling steps (CRUMBLES).
  stone(212, 216, -1.5), stone(220, 232, 3),
  // F: the yard of the procession, one long flat floor. It runs on under the bell tower.
  earth(234.8, 327.5, 3), box(249.5, 252.5, 3, 8.8, 'stone'), ledge(253.5, 256, 14),
  // G: three jumps to the big coffin, the ride, the tower top.
  box(308, 311, 3, 4.8, 'stone'), ledge(312.8, 315.8, 6.6), ledge(317.5, 320.8, 8.4),
  // The shaft in the tower floor, filled to the brim by the sinking coffin (LIFTS).
  box(327.5, 357, -12, 22.4, 'tower'), box(361, 362, -12, 22.4, 'tower'), box(362, 365, -12, 46, 'tower'),
  // H: the vault under the tower. Closed on the left, its roof between the tower's foot and the floor.
  box(353, 357, -24, -12, 'vault'), box(355, 467, -34, -24, 'vault'), box(478, 545, -34, -24, 'vault'), box(361, 505, -14, -12, 'ceil'),
  // The chain hall: a high step, then the pit under a lowered roof, and in its left wall a niche no thicker on top than this.
  box(444, 452, -24, -19, 'vault'), box(466, 482, -18.2, -14, 'ceil'), box(467, 470, -34, -26.8, 'vault'), box(467, 470, -24.6, -24, 'vault'),
  // The bricked-up alcove: a low wall only the iron boot breaks, a roof and a back wall.
  box(530, 531, -24, -20, 'vault', { low: true, hides: Array.from({ length: 8 }, (_, i) => `coin-alcove-${i + 1}`) }), box(531, 541, -21, -20, 'vault'), box(540, 541, -24, -20, 'vault'),
  // The way up: three rings and three galleries between two walls nobody sees.
  ledge(516, 519.5, -18.6), ledge(509.5, 513, -13.2), ledge(516, 522, -7.8), box(504, 505, -14, 10, 'void'), box(524, 525, -20, 10, 'void'),
];

// Coffins on chains, .5 thick; y is the walkable top. The first two go round and round (`phase` seconds ahead),
// the last one waits for a passenger who has his head on.
const LIFTS = [
  { x0: 208.2, x1: 211.8, low: -6, high: -1.5, phase: 0 },
  { x0: 216.2, x1: 219.8, low: -1.5, high: 3, phase: .7 },
  { x0: 322.5, x1: 327.5, low: 8.4, high: 22.4, ride: true },
  // After the blow of the bell: down the shaft into the vault.
  { x0: 357.2, x1: 360.8, low: -24, high: 22.4, sink: true, speed: 5.8 },
];
const LIFT = { rest: 1.4, move: 2, speed: 2.6 };

// One-way steps that give way. Plain floor lies underneath: a fall costs seconds, not a life.
const CRUMBLES = [ledge(239, 241, 4.8), ledge(242.5, 244.5, 6.4), ledge(246, 248, 7.8)].map(c => ({ ...c, kind: 'crumble' }));
const CRUMBLE = { shake: .5, back: 2.5 };

// Chains of floors the bot hops along, in order. Where two have the same height, x tells them apart.
const floor = (x0, x1, y) => ({ x0, x1, y });
const HOPS = [
  [floor(59, 64, 0), floor(64, 66, 1.8), floor(67, 70, 3.6), floor(70.8, 74, 5.3), floor(74.6, 75.8, 6.9), floor(77, 84, 8.6)],
  [floor(71.6, 77, 0), floor(70, 71.6, 1.8), floor(67, 70, 3.6)],
  // Out of the narrow slot between the first tomb and the roof.
  [floor(66, 67, 0), floor(64, 66, 1.8), floor(67, 70, 3.6)],
  [floor(234.8, 249.5, 3), floor(239, 241, 4.8), floor(242.5, 244.5, 6.4), floor(246, 248, 7.8), floor(249.5, 252.5, 8.8)],
  [floor(296, 327.5, 3), floor(308, 311, 4.8), floor(312.8, 315.8, 6.6), floor(317.5, 320.8, 8.4), floor(322.5, 327.5, 8.4)],
];

// Every pit has spikes at its bottom, so a gap is always readable as deadly.
const pit = (x0, x1, y) => ({ x0, x1, y });
const SPIKES = [
  pit(14, 16.6, -3), pit(40, 42.6, -3), pit(56, 59, -3), pit(93, 95.8, -3), pit(150, 152.8, -9),
  pit(208, 212, -9), pit(216, 220, -4.5), pit(232, 234.8, 0), pit(470, 478, -30),
];

const at = (k, x, y) => ({ k, x, y });
const SPAWN = [
  // A: candles only.
  at('candle', 10, 0), at('candle', 20, 0), at('candle', 27.2, 2.2), at('candle', 38, 0),
  // B: the bat alone, then the beetle alone, then the mausoleum.
  at('bat', 54, 4.2), at('beetle', 61.5, 0), at('candle', 68.5, 3.6), at('bat', 83, 10.5),
  // C
  at('beetle', 103, 0), at('candle', 110, 0), at('beetle', 117, 0), at('bat', 126, 4),
  // D: rocks hang under the roof (y is where they start).
  at('beetle', 143, -6), at('bat', 147, -2.6), at('candle', 161, -6),
  at('bat', 171, -2.6), at('rock', 174, -2.6), at('candle', 178, -6), at('rock', 182, -2.6),
  at('beetle', 188.5, -6), at('beetle', 191.5, -6), at('beetle', 194.5, -6),
  // E: candles and bats mixed, none near the lifts: a knock into a shaft would not be the player's mistake.
  at('candle', 205, -6), at('candle', 228, 3), at('beetle', 225, 3), at('bat', 230, 6),
  at('candle', 236.5, 3), at('bat', 245, 11),
  // G has nothing placed: the ride brings its own.
  // H: two bats beside the last ring of the hall. `fix`: they start by their number, not by the seed.
  { ...at('bat', 490, -19.5), fix: true }, { ...at('bat', 491.5, -20), fix: true },
];

const CHECK = [
  { x: 0, y: 0, name: 'grave' }, { x: 45.5, y: 0, name: 'row' }, { x: 124.5, y: 0, name: 'sunken' },
  { x: 201, y: -6, name: 'climb' }, { x: 256, y: 3, name: 'procession' }, { x: 302, y: 3, name: 'tower' },
  { x: 364, y: -24, name: 'vault' }, { x: 426, y: -24, name: 'chain' }, { x: 497, y: -24, name: 'post' },
];

// Where the areas A to G of the comments on SOLIDS begin.
const AREAS = [-Infinity, 42.6, 95.8, 127, 199, 252.5, 299];

const MARKS = {
  gargoyle: { x: 36, y: 3.6 }, giant1: { x: 78, y: 8.6 }, blankWall: { x: 118.4, y: 10 },
  secret: { x: 121, y: 8.4 }, tooth: { x: 122.3, y: 9 },
  drain: { x: 166.5, y: -6 }, lever: { x: 169.2, y: -6 }, gate: { x: 166.5, y: -6 },
  relief: { x0: 170, x1: 196, y: -6 }, procession: { x: 290, y: 3 }, arena: { x0: 260, x1: 298 },
  bell: { x: 354, y: 28.2 },
  // vault: beyond x or below y one is down there; beyond hall only with the chain. exit: the end of part 2a, and the way to the area `to`.
  vault: { x: 366, y: -12, hall: 444 }, exit: { x: 520, y: -7.8, to: 'quarter' },
};

// Rings for the chain, and the safe that holds it: it opens to four knocks.
const ring = (id, x, y) => ({ id, x, y });
const RINGS = [
  ring('hall', 432, -19), ring('step', 442.5, -18.8), ring('back', 453.5, -18.8), ring('pit', 474, -19), ring('niche', 472, -25), ring('bats', 488, -19),
  ring('exit1', 514.5, -19.2), ring('exit2', 514.5, -13.8), ring('exit3', 514.5, -8.4),
  // Over the hard places of the cemetery.
  ring('over-owngrave', -1.5, 5), ring('over-eye', 34.2, 9), ring('over-riser', 63.7, 6.6), ring('over-cock', 86, 12.6), ring('over-roof', 116.5, 13.2), ring('over-crypt', 131.5, 5), ring('over-purse', 252.2, 13.4),
];

// What lies about: 100 coins, one of them in the early riser's hand. `row` lays them out evenly.
const row = (name, n, x, y, dx = 1.2) => Array.from({ length: n }, (_, i) => ({ id: `coin-${name}-${i + 1}`, x: Math.round((x + i * dx) * 100) / 100, y }));
// Five of the vault's lie under the coffin in the big tomb, to be had once it is up (deep.js). Their ids stay as they were.
const under = coins => coins.map(c => ({ ...c, under: 'tenant' }));
const LAID = [
  // Down in the vault, 50: the waiting room, the hall, over the step, the pit, the rings and up the way out.
  ...row('wait', 11, 372, -23.3, 2), ...row('safe', 5, 416, -23.3, 2), ...row('hall', 4, 429, -23.3, 2), ...row('step', 3, 445.5, -18.3, 1.6), ...under([{ id: 'coin-step-4', x: 82.65, y: .35 }]),
  ...under(row('pit', 4, 81.65, .35, .25)), ...row('far', 4, 479.5, -23.3, 2), ...row('last', 3, 490, -23.3, 2), ...row('foot', 6, 505.5, -23.3, 2.4),
  ...row('first', 3, 516.8, -17.9, .9), ...row('second', 3, 510, -12.5, .9), ...row('third', 3, 516.8, -7.1, 1),
  // On the way through the cemetery, 24.
  ...row('start', 3, 6, .7), ...row('lych', 3, 32.5, .7), ...row('row', 3, 46.5, .7), ...row('beetle', 3, 97, .7), ...row('steps', 3, 137, -5.3),
  ...row('sunken', 3, 156, -4.3, 1), ...row('climb', 3, 222, 3.7), ...row('yard', 3, 272, 3.7),
  // Beside the other hard places, 7; the purse, 10; the alcove, 8.
  ...row('owngrave', 2, -5.6, 6.9), ...row('eye', 1, 37.5, 10.7), ...row('cock', 1, 87.9, 13.9), ...row('roof', 2, 119.2, 14.5), ...row('crypt', 1, 148.5, 1.9),
  ...row('purse', 10, 253.8, 14.7, .22), ...row('alcove', 8, 532, -23.3, 1),
];
// Fifteen of them have gone out of sight since: ten into the office behind the turning door, five into the lift attendant's
// cabin (levels/secrets.js). Ids and order are as they were, so that a save keeps what it has.
const office = x => ({ x, y: 50.7 }), cabin = x => ({ x, y: 4.9 });
const HIDDEN = {
  'coin-beetle-1': office(562), 'coin-beetle-3': office(562.6), 'coin-step-1': office(563.2), 'coin-first-1': office(563.8), 'coin-second-1': office(566.3),
  'coin-second-3': office(566.9), 'coin-third-1': office(567.5), 'coin-third-3': office(569.8), 'coin-purse-9': office(570.5), 'coin-purse-10': office(571.2),
  'coin-purse-5': cabin(212.8), 'coin-purse-6': cabin(213.35), 'coin-purse-7': cabin(213.9), 'coin-purse-8': cabin(214.45), 'coin-roof-2': cabin(215),
};
const COINS = LAID.map(c => (HIDDEN[c.id] ? { ...c, ...HIDDEN[c.id], moved: true } : c));
// What the dead miss, and where they lie who want it.
const GOODS = [{ id: 'dentures', x: 150, y: 1.9 }, { id: 'eye', x: 36.6, y: 10.7 }, { id: 'shoe', x: 468, y: -26.1 }];
const GRAVES = [{ x: 202.5, y: -6, wants: 'dentures', perk: 'bell' }, { x: 90, y: 0, wants: 'eye', perk: 'mourn' }, { x: 508, y: -24, wants: 'shoe', perk: 'boot' }];
const BOXES = [{ x: 368, y: -24 }, { x: 494, y: -24 }, { x: 44, y: 0 }];
const egg = (id, k, x, y, w, n, gives) => ({ id, k, x, y, w, n, ...(gives && { gives }) });
const EGGS = [
  egg('owngrave', 'visit', -4.6, 6.2, 1.4, 1),
  egg('quiet', 'step', 27.25, 2.2, 1.3, 3),
  egg('riser', 'visit', 61.3, 7, 1.2, 1, { k: 'coin', id: 'coin-riser', x: 60.6, y: 7.7 }),
  egg('cock', 'hit', 93.5, 18, .9, 1, { k: 'tooth', id: 'cemetery-3', x: 88.5, y: 13.9 }),
  egg('plate', 'visit', 121.8, 13.8, 2, 1, { k: 'tooth', id: 'cemetery-2', x: 122.5, y: 14.5 }),
];
const SAFES = [{ x0: 412, x1: 414, y0: -24, y1: -22, knocks: 4, holds: 'chain' }];

// The coffin posts: each sends to another. home: the one in the vault, open from the first; the others open once it has
// been used. start stands clear of the ring over the own grave (smart aim throws Up at it from as far as x 5.55): Up is also
// how he takes the coffin.
const post = (id, x, y, to, o) => ({ id, x, y, to, ...o });
const POSTS = [post('vault', 500, -24, 'start', { home: true }), post('start', 6.4, 0, 'vault'), post('yard', 254.5, 3, 'vault')];

// The bot's ways by chain: standing on a floor at y between x0 and x1 it bites the ring from at, then climbs onto its skull and
// jumps to `to`, or swings across (swing).
const link = (ring, y, x0, x1, at, to, o) => ({ ring, y, x0, x1, at, to, ...o });
const LINKS = [
  link('step', -24, 414, 444, 438, floor(444, 452, -19)),
  link('pit', -24, 452, 470, 469, floor(478, 486, -24), { swing: true }),
  link('exit1', -24, 478, 524, 509.8, floor(516, 519.5, -18.6)),
  link('exit2', -18.6, 515, 521, 519.2, floor(509.5, 513, -13.2)),
  link('exit3', -13.2, 508, 514, 509.8, floor(516, 522, -7.8)),
];

const ROOFS = [
  { x0: 34, x1: 38, y0: 0, y1: 4 }, { x0: 118, x1: 125, y0: 8.4, y1: 12.8 }, { x0: 136, x1: 199, y0: -7, y1: -1.5 },
  { x0: 355, x1: 545, y0: -34, y1: -12 },
];

// Moving or breakable masonry. The portcullis hangs 0.7 above the floor: that gap is the drain.
const DOORS = {
  gate: box(166, 167, -5.3, -1.5, 'stone'),
  yard: [box(259, 260, 3, 12, 'stone'), box(298, 299, 3, 12, 'stone')],
  wall: box(118, 118.8, 8.4, 12.8, 'crypt'),
};
const SECRET = { top: 8.4, tooth: 'cemetery-1' };
const FORM = { trigger: 269, y: 3 };
const BELL_R = 1.2;

// Below this a fall kills. Far down, because the vault lies at -24.
export const cemetery = {
  id: 'cemetery', deathY: -40,
  SOLIDS, LIFTS, LIFT, CRUMBLES, CRUMBLE, HOPS, LINKS, SPIKES, SPAWN, CHECK, AREAS, MARKS, ROOFS, RINGS, SAFES, POSTS, COINS, GOODS, GRAVES, BOXES, EGGS, DOORS, SECRET, FORM, BELL_R,
};
