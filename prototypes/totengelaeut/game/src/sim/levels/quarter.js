// The second area: roofs above deep streets, crossed from laundry ring to laundry ring. Entered through the exit of the vault.
const box = (x0, x1, y0, y1, kind, o) => ({ x0, x1, y0, y1, kind, ...o });
const house = (x0, x1, top, o) => box(x0, x1, -14, top, 'house', o);
const ledge = (x0, x1, top, o) => box(x0, x1, top - .3, top, 'ledge', o);
const SOLIDS = [
  box(-7, -4, -14, 40, 'void'),
  // 1 Made to Measure
  house(-4, 82, 0),
  box(24, 76, 6.4, 8.4, 'ceil'),
  box(31, 34.5, .7, 1.1, 'bench'), box(37, 37.6, .7, 2.2, 'board'),
  box(49.5, 52.5, .7, 1.1, 'bench'),
  box(64, 65, 0, 1.8, 'house'), box(64, 65, 4.6, 6.4, 'house'), box(68, 71, .7, 1.1, 'bench'),
  box(82, 88, -.5, 0, 'house'), box(88, 91, -.5, 0, 'trap', { door: 'hatch' }), box(91, 100, -.5, 0, 'house'),
  house(82, 100, -4.2), ledge(88.4, 90.6, -2),
  box(96, 97, .7, 2.2, 'house'), ledge(97, 99, 2.2), box(99, 100, 0, 2.2, 'house'),
  house(100, 117, 0), box(104, 107, 0, 2.1, 'crate'), box(107, 110, 0, 4.2, 'crate'), box(110, 111.6, 0, 2.1, 'crate'), ledge(112, 115, 6.2),
  // 2 The Widow's Washing
  house(117, 138, 8), house(138, 152, 5), ledge(138, 140, 6.6),
  house(152, 166, 12.6), house(180, 206, 12.6), ledge(191.6, 193.6, 19.6),
  house(226.5, 252, 12.6), house(254.8, 262, 10.4),
  // 3 A Funeral Goes By
  house(264.8, 356, 8), ledge(353.4, 355.4, 16.1), house(356, 384, 13.2), box(366, 367.2, 13.2, 14.4, 'chimney'),
  house(386.6, 392, 10.6),
  // 4 Nib's stall and the Funeral Detail
  house(394.6, 498, 8), ledge(433, 435, 10.2, { grows: 'ruler' }), ledge(436.2, 439.5, 12.4),
  box(492, 495, 8, 10.1, 'crate'), box(495, 498, 8, 12.2, 'crate'),
  // 5 The Long Descent
  house(498, 512, 14.2), house(514.8, 524, 12.4), house(524, 532, 11), house(532, 540, 9.6), house(542.8, 552, 7.8),
  house(561, 578, 5.4), ledge(565.2, 569, 14), ledge(576, 579.6, 18.8),
  house(578, 586, 4), house(586, 592, 2.6),
  box(592, 609, 1.2, 2.6, 'bridge'), house(592, 596, 1.2), house(596, 606, -3.2),
  house(611.8, 624, .4), house(638, 650, -1.6), house(650, 656, -3.4), house(658.8, 668, -5.4),
  // 6 Madame Splint
  house(668, 716, -8), box(716, 721, -14, -8.4, 'house'), house(721, 736, -8), box(736, 739, -14, 30, 'void'),
];
const CRUMBLES = [ledge(342.5, 345, 10.1), ledge(346.3, 348.8, 12.1), ledge(350.2, 352.7, 14)].map(c => ({ ...c, kind: 'crumble' }));
const pit = (x0, x1, y) => ({ x0, x1, y });
// The two wide gaps before these have no spikes: a clothes line hangs in each (flats.js).
const SPIKES = [pit(252, 254.8, 5), pit(262, 264.8, 3), pit(384, 386.6, 5), pit(392, 394.6, 3),
  pit(512, 514.8, 7), pit(540, 542.8, 3), pit(552, 561, 0), pit(606, 611.8, -8), pit(624, 638, -6), pit(656, 658.8, -9)];
const ring = (id, x, y, reach) => ({ id, x, y, ...(reach && { reach }) }), hoop = (id, x, y) => ring(id, x, y, .9);
const RINGS = [
  hoop('try1', 141.5, 13), hoop('try2', 148, 13),
  hoop('one1', 169.5, 17.6), hoop('one2', 176, 17.6),
  hoop('chimney', 190, 17.6),
  hoop('two1', 209.5, 17.6), hoop('two2', 216, 17.6), hoop('two3', 222.5, 17.6),
  hoop('drop', 555.5, 12.8), hoop('rope1', 562, 12.8), hoop('rope2', 572.6, 18.6),
  hoop('shift', 608.4, -1.7), hoop('last1', 627.5, 5.4), hoop('last2', 634, 5.4),
  ring('arena', 696, -2.7),
];
// The main way from hoop to hoop, for the bot. On the floor y from x0 to x1 he walks to `at` and throws up (or flat) at the first
// ring; then from each to the next: up onto the skull, jump towards it, let go at once, 14 ticks after the jump kick low and
// hold. Off the last one onto the floor `to`.
const hoops = (at, y, x0, x1, rings, to0, to1, toY) => ({ at, y, x0, x1, rings, to: { x0: to0, x1: to1, y: toY } });
const HOOPS = [
  hoops(137, 8, 117, 138, ['try1', 'try2'], 152, 166, 12.6),
  hoops(165.1, 12.6, 152, 166, ['one1', 'one2'], 180, 206, 12.6),
  hoops(205.1, 12.6, 180, 206, ['two1', 'two2', 'two3'], 226.5, 252, 12.6),
  hoops(551.1, 7.8, 542.8, 552, ['drop'], 561, 578, 5.4),
  hoops(623.1, .4, 611.8, 624, ['last1', 'last2'], 638, 650, -1.6),
];
// Where the bot climbs: every floor is one jump from the one before. The crates of beat 1 up to the roofs (and back up to them
// from behind), out of the cellar under the hatch, back up from under the practice rings, and the three awnings.
const floor = (x0, x1, y) => ({ x0, x1, y });
const HOPS = [
  [floor(100, 104, 0), floor(104, 107, 2.1), floor(107, 110, 4.2), floor(112, 115, 6.2), floor(117, 138, 8)],
  [floor(111.6, 117, 0), floor(110, 111.6, 2.1), floor(107, 110, 4.2)],
  [floor(82, 100, -4.2), floor(88.4, 90.6, -2), floor(91, 96, 0)],
  [floor(140, 152, 5), floor(138, 140, 6.6), floor(128, 138, 8)],
  [floor(264.8, 356, 8), floor(342.5, 345, 10.1), floor(346.3, 348.8, 12.1), floor(350.2, 352.7, 14), floor(356, 366, 13.2)],
];
// Beats 1 to 6 are the letters A to F (spot.js).
const AREAS = [-Infinity, 117, 262, 392, 498, 668];
const CHECK = [
  { x: 3, y: 0, name: 'door' }, { x: 122, y: 8, name: 'washing' }, { x: 154, y: 12.6, name: 'loft' }, { x: 182.5, y: 12.6, name: 'roof' }, { x: 229, y: 12.6, name: 'line' },
  { x: 284, y: 8, name: 'funeral' }, { x: 358, y: 13.2, name: 'gutter' }, { x: 400, y: 8, name: 'market' }, { x: 484, y: 8, name: 'nib', bare: true }, { x: 545, y: 7.8, name: 'eaves' },
  { x: 563, y: 5.4, name: 'bridge' }, { x: 640, y: -1.6, name: 'last' }, { x: 672, y: -8, name: 'splint' },
];
// The Tackers: behind the board, two in the open, and on the way down two on his level and two below, for a kick downhill.
const SPAWN = [[40, 0], [56, 0], [74, 0], [529.5, 11], [536, 9.6], [603, 2.6], [664, -5.4]].map(([x, y]) => ({ k: 'tacker', x, y }));
// One pallbearer alone on a roof, who keeps to his stretch of it.
SPAWN.push({ k: 'pall', x: 196, y: 12.6, range: [184, 196] });
// Beetles and candles, on the floors between the rings. No bats: one that woke over a street would be met in the air.
for (const [k, list] of [['beetle', [[128, 8], [276, 8], [349, 8]]], ['candle', [[160, 12.6], [238, 12.6], [322, 8], [379, 13.2], [424, 8]]]]) SPAWN.push(...list.map(([x, y]) => ({ k, x, y })));
// The hearse of beat 3 crosses the street twice.
const crossing = (x, x0, x1) => ({ x, x0, x1, y: 8, warn: 2.4, live: .5 });
const CROSSINGS = [crossing(284, 303, 311), crossing(318, 330, 338)];
// The Funeral Detail of beat 4: its yard, where it marches in from, and the two doors.
const DOORS = { yard: [box(445, 446, 8, 17, 'stone'), box(474, 475, 8, 17, 'stone')] };
// Madame Splint's arena: its two doors, and what splint.js wants to know of the place.
DOORS.splint = [box(681, 682, -8, 2, 'stone'), box(710, 711, -8, 2, 'stone')];
const FORM = { who: 'detail', trigger: 450, y: 8 };
const MARKS = { arena: { x0: 446, x1: 474 }, stall: { x0: 478, x1: 482, y: 8 }, procession: { x: 472, y: 8 }, exit: { x: 730, y: -8, to: 'works' } };
MARKS.splint = { x0: 682, x1: 710, y: -8, trigger: 683, ring: 'arena', stops: [686, 706], start: 714, edge: 716, grave: 718.5 };
const row = (name, n0, list) => list.map(([x, y], i) => ({ id: `coin-q-${name}-${n0 + i}`, x, y }));
const COINS = [
  ...row('made', 1, [[12, .8], [14, .8], [32.7, 1.9], [43, .8], [51, 1.9], [73, .8], [86, -3.4], [94, -3.4], [105.5, 2.9], [108.5, 5], [113.5, 7]]),
  ...row('wash', 1, [[141.5, 14.6], [148, 14.6], [146, 5.8], [160, 13.4], [169.5, 19.2], [176, 19.2], [186, 13.4], [199, 13.4], [209.5, 19.2], [216, 19.2], [222.5, 19.2], [240, 13.4]]),
  ...row('funeral', 1, [[258, 11.2], [276, 8.8], [312, 8.8], [328, 8.8], [343.7, 10.9], [347.5, 12.9], [351.4, 14.8], [353.9, 16.9], [354.9, 16.9], [366.6, 15.2], [378, 14]]),
  ...row('stall', 1, [[389, 11.4], [410, 8.8], [434, 11], [437, 13.2], [460, 8.8], [476, 8.8], [493.5, 10.9], [496.5, 13]]),
  ...row('descent', 1, [[505, 15], [519, 13.2], [528, 11.8], [536, 10.4], [547, 8.6], [555.5, 14.4], [565.8, 14.8], [567, 14.8], [568.2, 14.8], [572.6, 20.2], [576.6, 19.6], [577.4, 19.6], [578.2, 19.6], [579, 19.6], [582, 4.8], [598, -2.4], [603, -2.4], [618, 1.2], [627.5, 7], [634, 7], [663, -4.6]]),
];
const GOODS = [{ id: 'peg', x: 192.6, y: 20.4 }, { id: 'horseshoe', x: 354.4, y: 16.9 }];
const GRAVES = [{ x: 246, y: 12.6, wants: 'peg', perk: 'peg' }, { x: 374, y: 13.2, wants: 'horseshoe', perk: 'magnet' }];
// Nib's stall: what hangs there is bought with the thrown head (stall.js). x, y, h: where the ware is, for the picture; w: half
// its width; hit: from and to which height the head meets it (measured: the armour takes a flat throw from 474.5 to 479, the
// nightcap on its hook a throw up from 474.5 and from 477 to 478.75).
const WARES = [{ id: 'repair', x: 480, y: 9.2, w: .5, h: 1, hit: [8.6, 9.8], price: 15 }, { id: 'cap', x: 480, y: 11.4, w: .6, h: .8, hit: [11.2, 12.2], price: 30 }];
const EGGS = [
  { id: 'hatch', k: 'hit', x: 98.2, y: .3, w: .7, n: 1 },
  { id: 'cellar', k: 'visit', x: 84.5, y: -4.2, w: 1.2, n: 1, gives: { k: 'tooth', id: 'quarter-1', x: 84.5, y: -3.4 } },
  { id: 'ruler', k: 'hit', x: 431, y: 11.6, w: .9, n: 1 },
  { id: 'angel', k: 'visit', x: 438.6, y: 12.4, w: 1, n: 1, gives: { k: 'tooth', id: 'quarter-2', x: 438.6, y: 13.2 } },
  { id: 'break', k: 'visit', x: 598.5, y: -3.2, w: 1.4, n: 1, gives: { k: 'tooth', id: 'quarter-3', x: 598.5, y: -2.4 } },
];
export const quarter = { id: 'quarter', chain: true, deathY: -20, SOLIDS, CRUMBLES, SPIKES, SPAWN, RINGS, HOPS, HOOPS, AREAS, CHECK, COINS, GOODS, GRAVES, EGGS, WARES, CROSSINGS, DOORS, FORM, MARKS };
