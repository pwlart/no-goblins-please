// Scratch copy of part 2c's masonry, for the checks of the plan. The plan's tables are made from this file (../../../table.mjs).
// PART 1 ends behind the chase (2c-1); PART 2 carries on to the roof (2c-2). worksOne is the first package alone; only its name in the list of areas differs (works1), its id is the final one, so that its saves go on.
const box = (x0, x1, y0, y1, kind, o) => ({ x0, x1, y0, y1, kind, ...o });
const house = (x0, x1, top, o) => box(x0, x1, -14, top, 'house', o);
const ledge = (x0, x1, top, o) => box(x0, x1, top - .3, top, 'ledge', o);
const belt = (x0, x1, top, v, o) => box(x0, x1, top - .8, top, 'belt', { belt: v, ...o });
const gate = (x, chase) => box(x, x + 1, 14, 24, 'shutgate', { chase });
const END1 = 478;
const SOLIDS1 = [
  box(-7, -4, -14, 60, 'void'),
  // 1 Incoming Goods
  house(-4, 16, 0), belt(16, 28, 0, 3), house(16, 28, -.8), house(28, 32, 0), belt(32, 44, 0, -3), house(32, 44, -.8),
  box(44, 45.5, .7, 2.1, 'crate'), box(44, 46.5, -.5, 0, 'house'), box(46.5, 49.5, -.5, 0, 'trap', { door: 'chute' }), house(44, 49.5, -4.2), ledge(46.6, 49.4, -2.1), house(49.5, 74, 0),
  belt(74, 82, 0, 3), belt(84.6, 92.6, 1.5, -3), belt(95.2, 103.2, 3, 3), house(105.8, 148, 3),
  // 2 The Great Rosette
  box(139, 142, 3, 5.1, 'crate'), box(142, 145, 3, 7.2, 'crate'), box(145, 148, 3, 9.2, 'crate'), house(148, 152.6, 10),
  house(152.6, 177.5, 3), ledge(152.6, 154.6, 5.1), ledge(152.6, 154.6, 7.2), ledge(152.6, 154.6, 9),
  house(177.5, 188, 14), ledge(203.6, 207, 30.2),
  // 3 Quality Control
  house(213.5, 231, 14), belt(231, 251, 14, 0, { id: 'line' }), house(231, 251, 13.2), house(251, 292, 14),
  // 4 The Great Chicken Chase: first round, the shelves, the run, the press room
  gate(273, [1, 1.5]), house(292, 295, 12.5), house(295, 300, 14), belt(300, 312, 14, 3), house(300, 312, 13.2), house(312, 384, 14), box(318, 319.5, 14, 15.4, 'crate'),
  gate(331, [0, 1, 2, 2.5, 3]), ledge(344, 347.5, 17.9), ledge(349, 352, 16.1), ledge(354.5, 357.5, 17.9), ledge(359, 362, 16.1), gate(369, [0, 1, 1.5, 2, 3]),
  belt(384, 396, 14, -3), house(384, 396, 13.2), house(396, 402, 14), house(402, 405, 12.5), house(405, 410, 14), belt(410, 422, 14, 3), house(410, 422, 13.2), house(422, 438, 14), box(428, 429, 14, 15.2, 'crate'),
  belt(438, 446, 14, 2.4), house(438, 446, 13.2), house(446, 448.5, 14), belt(448.5, 461, 14, 2.4), house(448.5, 461, 13.2), house(461, END1, 14), gate(466, [0, 1, 1.5, 2, 2.5, 3]),
];
const SOLIDS2 = [
  // 5 First Crack
  house(END1, 504, 14), box(484, 497, 24, 30, 'ceil'), box(497, 503, 28, 30, 'ceil'), box(488, 490, 14, 24, 'cracked', { crack: 'first' }), house(504, 535, 23.5),
  box(503, 512.5, 31, 32.5, 'ceil'), box(512.5, 515.5, 31, 32.5, 'cracked', { crack: 'lid' }), box(515.5, 531, 31, 32.5, 'ceil'), box(502, 503, 30, 40, 'void'), box(531, 532, 31, 40, 'ceil'), box(503, 531, 37, 40, 'ceil'),
  // 6 The hand: the cuffs of the five fingers, the roof
  box(534.6, 535.4, 27.6, 28.6, 'cuff', { crack: 'pin1' }), box(544.3, 545.1, 28.7, 29.7, 'cuff', { crack: 'pin2' }), box(553.8, 554.6, 30.2, 31.2, 'cuff', { crack: 'pin3' }), box(563.3, 564.1, 31.7, 32.7, 'cuff', { crack: 'pin4' }), box(572.8, 573.6, 33.2, 34.2, 'cuff', { crack: 'pin5' }),
  ledge(555, 558, 36.2), box(532, 576, 40.2, 41.2, 'ceil'), box(576, 583.6, 38.2, 39, 'cracked', { crack: 'roof' }), house(583.6, 612, 40), box(612, 615, 40, 70, 'void'),
];
const F = (id, x0, high, o) => ({ id, x0, x1: x0 + 7, low: 17, high, deep: 24, pin: `pin${id.slice(-1)}`, v: 6.5, ...o });
const LIFTS2 = [F('f1', 537.5, 25), F('f2', 547, 26.5), F('f3', 556.5, 28), F('f4', 566, 29.5, { dip: 1.5 }), F('f5', 575.5, 31, { x1: 583 })];
const WHEELS = [{ id: 'w1', x: 165, y: 15, r: 9, dir: 1 }, { id: 'w2', x: 201, y: 19, r: 9, dir: -1 }];
const TEETH = [{ x0: 158, x1: 160.5, y0: 16.6, y1: 18.9 }, { x0: 169.5, x1: 172, y0: 22.6, y1: 24.6 }];
const pit = (x0, x1, y) => ({ x0, x1, y });
const SPIKES1 = [pit(74, 105.8, -5), pit(188, 213.5, 0)], SPIKES2 = [pit(535, 583.6, 17.2)];
const ring = (id, x, y, o) => ({ id, x, y, reach: .9, ...o });
const RINGS2 = [ring('fork', 486, 19, { gives: 'burst' }), ring('up', 500, 19), ring('attic', 514, 28.5), ring('r0', 532.5, 28.5), ring('r1', 542, 30), ring('r2', 551.5, 31.5), ring('r3', 561, 33), ring('r4', 570.5, 34.5), ring('r5', 580.5, 36)];
const CHECK1 = [
  { x: 3, y: 0, name: 'dock' }, { x: 53, y: 0, name: 'clear' }, { x: 71.5, y: 0, name: 'pit' }, { x: 107.5, y: 3, name: 'polish' }, { x: 149, y: 10, name: 'rosette' }, { x: 180, y: 14, name: 'wheel' }, { x: 215, y: 14, name: 'line' },
  { x: 260, y: 14, name: 'plinth' }, { x: 277, y: 14, name: 'nib', chase: 1 }, { x: 341, y: 14, name: 'shelves', chase: 2 }, { x: 375, y: 14, name: 'ghost', chase: 3 }, { x: 464, y: 14, name: 'head', chase: 'over' },
];
const got = n => ({ perks: ['burst'], eggs: ['first', 'pin1', 'pin2', 'pin3', 'pin4', 'pin5'].slice(0, n) });
const CHECK2 = [{ x: 480, y: 14, name: 'fork' }, { x: 506, y: 23.5, name: 'terrace', has: got(1) }, { x: 540, y: 25, name: 'index', has: got(2) }, { x: 559, y: 28, name: 'ring', has: got(4) }, { x: 578, y: 31, name: 'thumb', has: got(6) }, { x: 590, y: 40, name: 'snow', has: got(6) }];
const SPAWN1 = [{ k: 'polisher', x: 64, y: 0, range: [58, 70] }, { k: 'polisher', x: 124, y: 3, range: [113, 135] }], SPAWN2 = [{ k: 'polisher', x: 523, y: 23.5, range: [517, 529] }];
const row = (name, n0, list) => list.map(([x, y], i) => ({ id: `coin-w-${name}-${n0 + i}`, x, y }));
const COINS1 = [
  ...row('goods', 1, [[8, .8], [11, .8], [20, .8], [24, .8], [36, .8], [40, .8], [44.8, 2.9], [47.4, -3.4], [48.4, -3.4], [59, .8], [78, .8], [88.6, 2.3], [99.2, 3.8], [115, 3.8]]),
  ...row('wheel', 1, [[140.5, 5.9], [143.5, 8], [146.5, 10], [165, 3.8], [165, 25.8], [174, 16.8], [184, 14.8], [201, 11.8], [210, 20.8], [204.6, 31], [205.3, 31], [206, 31]]),
  ...row('line', 1, [[219, 14.8], [222, 14.8], [241, 14.8], [258, 14.8]]),
  ...row('chase', 1, [[283, 14.8], [293.5, 13.3], [306, 14.8], [318.8, 16.2], [345.5, 18.7], [356, 18.7], [390, 14.8], [403.5, 13.3], [416, 14.8], [428.5, 16], [469, 14.8]]),
];
const COINS2 = [...row('crack', 1, [[494, 14.8], [500, 20.8], [500, 23.4], [508, 24.3], [514, 32], [518, 33.3], [526, 33.3]]), ...row('hand', 1, [[541, 25.8], [550.5, 27.3], [560, 28.8], [569.5, 30.3], [579.5, 31.8], [580.5, 40.8], [555.6, 37], [593, 40.8], [600, 40.8]])];
const GOODS1 = [{ id: 'hobnails', x: 45.2, y: -3.3 }], GOODS2 = [{ id: 'signet', x: 556.8, y: 37.1 }];
const GRAVES1 = [{ x: 56, y: 0, wants: 'hobnails', perk: 'nails' }], GRAVES2 = [{ x: 597, y: 40, wants: 'signet', perk: 'loud' }];
const EGGS1 = [
  { id: 'chute', k: 'hit', x: 46.3, y: .4, w: .7, n: 1 },
  { id: 'cellar-w', k: 'visit', x: 48.9, y: -4.2, w: .8, n: 1, gives: { k: 'tooth', id: 'works-1', x: 48.9, y: -3.4 } },
  { id: 'reliquary', k: 'visit', x: 205.3, y: 30.2, w: 1.2, n: 1, gives: { k: 'tooth', id: 'works-2', x: 206.4, y: 31 } },
];
const EGGS2 = [{ id: 'attic', k: 'visit', x: 522, y: 32.5, w: 1.2, n: 1, gives: { k: 'tooth', id: 'works-3', x: 522, y: 33.3 } }];
const CHASE = {
  hen: { x: 268, y: 14 }, enter: { 1: 276, 2: 340, 3: 374 }, end: 328.5, pipe: { x: 334, y: 15 },
  spots: [{ x: 345.5, y: 17.9 }, { x: 350.5, y: 16.1 }, { x: 347, y: 14 }, { x: 356, y: 17.9 }, { x: 360.5, y: 16.1 }, { x: 366, y: 14 }],
  hover: { x: 454, y: 18.4 }, press: { x0: 446, x1: 448.5, y: 14 }, chute: { x: 461, y: 14 },
};
const FORM = { who: 'buffing', y: 14, trigger: 236, at: [229, 253], mid: 241, belt: 'line' };
const yard = [box(225, 226, 14, 24, 'stone'), box(256, 257, 14, 24, 'stone')];
const one = { deathY: -20, chain: true, WHEELS, TEETH, CHASE, FORM, DOORS: { yard } };
export const works = { id: 'works', ...one, SOLIDS: [...SOLIDS1, box(END1, 481, 14, 40, 'void')], SPIKES: SPIKES1, RINGS: [], CHECK: CHECK1, SPAWN: SPAWN1, COINS: COINS1, GOODS: GOODS1, GRAVES: GRAVES1, EGGS: EGGS1, MARKS: { arena: { x0: 226, x1: 256 }, exit: { x: 473, y: 14 } } };

