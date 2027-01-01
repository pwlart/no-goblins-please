// The secrets of the cemetery, as parts laid over the finished level the way dig() lays the stretches below. Two parts, each
// complete without the other: high, what a loaded ring brings down and what lies above it; deep, the tomb and the water.
// Their rules are in sim/high.js and sim/deep.js, their numbers here.
const box = (x0, x1, y0, y1, kind = 'crypt', o) => ({ x0, x1, y0, y1, kind, ...o }), ledge = (x0, x1, top, o) => box(x0, x1, top - .3, top, 'ledge', o);
const egg = (id, k, x, y, w, n = 1, gives) => ({ id, k, x, y, w, n, ...(gives && { gives }) });

// Heights by search (test/flood-high.mjs). A jump carries 2.32 up, a ledge is landed on from .02 under its top.
export const high = {
  // The higher place with the bell, over the gallery of the weathercock; the ledge past the tea room's roof, for the frame.
  SOLIDS: [ledge(90.7, 92.8, 15.3), ledge(126, 130.8, 13.8)],
  PULLS: [
    // A. A piece of wall beside the mausoleum's roof: from the roof onto it, from it onto the gallery.
    { id: 'wall', ring: 'over-cock', x0: 85, x1: 87, y0: 10.6, y1: 10.9, from: 3.6 },
    // B. A step, and a cornice over it: ledge (8.4), step, cornice, roof (13.8).
    { id: 'perch', ring: 'over-roof', parts: [{ x0: 115.3, x1: 117.7, y0: 10.3, y1: 10.6, from: 4 }, { x0: 116.8, x1: 117.8, y0: 12.1, y1: 12.4, from: 4 }] },
    // C. The stone knight's arm: forearm, elbow and shoulder, up from the pillar (8.8) and back to the left.
    { id: 'arm', ring: 'over-purse', parts: [{ x0: 249.6, x1: 251, y0: 10.6, y1: 10.9, from: 5 }, { x0: 248, x1: 249.4, y0: 12.7, y1: 13, from: 3 }, { x0: 246.4, x1: 247.8, y0: 14.8, y1: 15.1, from: 1 }] },
  ],
  // The bell and the knight's visor want the head. Both lie above what a throw from below reaches.
  EGGS: [egg('knell', 'hit', 92.2, 16.9, .6), egg('visor', 'hit', 247, 17.2, .7, 1, { k: 'tooth', id: 'cemetery-4', x: 246.9, y: 15.8 }), egg('still', 'own', 127.6, 13.8, 0)],
  // frame: the empty golden frame, its middle, foot, height and half width;
  // flash: seconds from the curtain to the likeness.
  HIGH: { frame: { x: 127.6, y: 13.8, h: 2.6, half: .35 }, flash: .5 },
};
// The big mausoleum is hollow: HOLLOW takes its block out of the
// rules (the picture keeps the outline), and walls with the same outline
// and the same top stand in its place. tomb: 'door' and 'lid' are there only while it holds him. tide: the board in the wall
// at the sunken steps, out as far as the bucket has sunk.
export const deep = {
  HOLLOW: [box(77, 84, 0, 8.6)],
  SOLIDS: [
    box(77, 84, 3.6, 8.6), box(77, 77.6, 2.4, 3.6), box(83.4, 84, 0, 3.6),
    box(77, 77.6, 0, 2.4, 'crypt', { tomb: 'door', off: true }), box(81.2, 83.4, .8, 1.5, 'crypt', { tomb: 'lid', off: true }),
    ledge(134.6, 136, -.8, { tide: true, off: true }),
  ],
  EGGS: [egg('tenant', 'own', 82.2, 1.5, 0), egg('board', 'own', 135.3, -.8, 0)],
  DEEP: {
    // room: the inside. lever: where the low throw must roll. mercy, out: seconds shut in until any throw does, until the door
    // gives in by itself.
    tomb: { room: { x0: 77.6, x1: 83.4, y1: 3.6 }, door: { x0: 77, x1: 77.6, y0: 0, y1: 2.4 }, lid: { x0: 81.2, x1: 83.4, y0: .8, y1: 1.5 }, lever: { x0: 82.2, x1: 83.4 }, mercy: 40, out: 60 },
    // gutter: what a throw along the top from the edge of the ground runs into. again: seconds for the second knock. fill: the
    // seconds the water takes. board: its middle, its top and how far it comes out.
    gutter: { x0: 129.4, x1: 130.3, y0: 1.1, y1: 1.5 }, again: 6, fill: 4, board: { x: 135.3, y: -.8, out: 1.4 },
    niche: { x: 143, y: 1.2 },
  },
};

// The stone figure and the last window: rules only, no solids (sim/figure.js, sim/blinds.js).
export const others = {
  // own: their rules find them, eggs.js only counts them for the card.
  EGGS: [egg('rowed', 'own', 183, 0, 0), egg('blinds', 'own', 330, 18.6, 0)],
  // still: seconds of standing until the ferry; ride: how long it takes; x0, x1: its field. steps: his step at which it takes
  // the cloak; ahead: how far it struts in front; duck, fling: seconds; up: how high above the floor he is out of the field;
  // away: how far off ends a visit; speed: the fastest it changes place.
  FIGURE: { still: 3.6, ride: 4.2, x0: 171, x1: 195, steps: 3, ahead: 2.4, duck: .3, fling: .6, up: 2.7, away: 8, speed: 9 },
  // The window stands from x to x + 5 at height y and counts from lift height `from` on; quiet: seconds of the head at home.
  BLINDS: { x: 323, y: 18.6, from: 13, quiet: 1.5 },
};
// The staff's rooms: the lift attendant's cabin over the upper landing, boarded up on its right, and the office behind the
// turning door at the foot of the tower, far from everything with its own floor, roof and walls (sim/cabin.js, sim/office.js).
export const staff = {
  SOLIDS: [
    box(212, 215.8, 4, 4.2), box(212, 212.4, 4.2, 6.8), box(212, 215.8, 6.8, 7.2), box(215.5, 215.8, 4.2, 6.8, 'boards', { low: true, egg: 'boards' }),
    box(558, 574, 48, 50, 'office'), box(558, 560, 50, 55, 'office'), box(572, 574, 50, 55, 'office'), box(558, 574, 54, 55, 'office'),
  ],
  EGGS: [egg('boards', 'visit', 213.6, 4.2, 1.1), egg('office', 'visit', 568.5, 50, 1)],
  CABIN: { room: { x0: 212.4, x1: 215.5, y0: 4.1, y1: 6.8 } },
  // x, y: the foot of the door. again: seconds for the second knock. t: the seconds it goes round.
  OFFICE: { x: 327.5, y: 3, again: 6, t: 1.8, inside: { x: 561, y: 50 }, outside: { x: 326.4, y: 3 } },
};

// A run of roof tiles from a to b, each about 1.7 wide: they carry him only without his head (sim/roofs.js).
const tiles = (a, b, top) => { const n = Math.max(1, Math.round((b - a) / 1.7)), w = (b - a) / n; return Array.from({ length: n }, (_, i) => ledge(a + i * w, a + (i + 1) * w, top, { tile: true })); };
const stack = (x0, x1, top) => box(x0, x1, top - 7, top, 'chimney');
// Above the clouds, and the basket that goes there (sim/roofs.js): chimneys that carry anyone, and tiles.
export const rooftops = {
  SOLIDS: [
    // Out to the right: a short run, a long one that ends at a wall (the head comes rolling back), two stones over nothing, two steps, and the longest.
    stack(104, 111, 60), ...tiles(111, 118, 60), stack(118, 120.5, 60), ...tiles(120.5, 132.5, 60), stack(132.5, 135, 61.3),
    ...tiles(137, 139.2, 61.3), ...tiles(141, 143.2, 61.3), stack(145, 147.5, 61.3),
    ...tiles(149, 151, 62.9), ...tiles(152.5, 154.5, 64.5), stack(156, 158.5, 66), ...tiles(158.5, 192, 66), stack(192, 200, 66), box(200, 200.6, 66, 84, 'void'), box(103.4, 104, 60, 68, 'void'),
    // Up, and back to the left over gaps that swallow the head.
    ledge(197.4, 200, 68.1, { chimney: true }), ledge(193.6, 195.8, 70.1, { chimney: true }), box(189.5, 192.4, 70.8, 72, 'chimney'),
    ...tiles(184.4, 187.4, 72), ...tiles(179.3, 182.3, 72), ...tiles(174.2, 177.2, 72), box(169.4, 172.2, 70.8, 72, 'chimney'),
    ...tiles(165.6, 167.4, 73.6), ...tiles(161.8, 163.6, 75.2), ...tiles(158, 159.8, 76.8), box(153.6, 156.4, 76.8, 78, 'chimney'),
    ...[148.4, 143, 137.6, 132.2, 126.8].flatMap(x => tiles(x, x + 3, 78)), box(113, 124.6, 76.8, 78, 'chimney'), box(112.4, 113, 78, 86, 'void'),
  ],
  EGGS: [egg('roofer', 'visit', 119, 78, 1)],
  ROOFTOPS: {
    // The first stands on the roof over the sunken graves, the others on the first and on the last chimney.
    baskets: [{ x: 158, y: 1.2, to: 1 }, { x: 105.4, y: 60, to: 0 }, { x: 114.6, y: 78, to: 0 }],
    zone: { x0: 103, x1: 201, y0: 50, y1: 95 }, wage: { x: 119, y: 78 },
  },
};

// The bell once it has been struck, the counter in the office, and the top of the tower while the bailiff is up there (sim/bill.js,
// sim/bailiff.js). The bars stand only during the fight.
export const billing = {
  SOLIDS: [box(327.5, 328.1, 22.4, 32, 'bars', { due: true }), box(356.4, 357, 22.4, 32, 'bars', { due: true })],
  // own: their rules find them, eggs.js only counts them for the card. The receipt (settled) is not counted.
  EGGS: [egg('clapper', 'own', 354, 28.2, 0), egg('bailiff', 'own', 342, 22.4, 0), egg('shatter', 'own', 354, 22.4, 0)],
  // call: where he shouts. back: where he puts down whom he has seized. coins: the three under seal.
  DUE: { arena: { x0: 328.1, x1: 356.4, y: 22.4, call: 341 }, back: 346, coins: [334, 341, 348], counter: { x: 565, y: 50 } },
};

// The vault's two rings that bear weight (sim/weights.js): standing on the skull there draws something out or up. hall: a
// coffin out of the rack right of the ring, a ledge. bats: the slab before the closet under the lowered roof, whose hollow
// replaces the block above its underside; the underside, -18.2, is as it was. weight: the ring that moves it; privy: the
// closet's wooden door. Heights by search (test/weights.test.mjs).
export const weights = {
  HOLLOW: [box(466, 482, -18.2, -14, 'ceil')],
  SOLIDS: [
    box(466, 482, -18.2, -17.4, 'ceil'), box(466, 477.8, -17.4, -14, 'ceil'), box(481.6, 482, -14.4, -14, 'ceil'),
    box(481.6, 482, -17.4, -14.4, 'ceil', { weight: 'bats' }), box(479.6, 479.9, -17.4, -14, 'ceil', { privy: true }),
    ledge(482, 485.6, -17.4), ledge(434.6, 437.4, -17.6, { weight: 'hall', off: true }),
  ],
  // own: sim/weights.js finds them, here they are only counted for the card.
  EGGS: [egg('cloak', 'own', 436, -17.6, 0), egg('closet', 'own', 479, -17.4, 0)],
  WEIGHTS: { ledge: { x0: 434.6, x1: 437.4, y: -17.6 }, closet: { x0: 477.8, x1: 482, y0: -17.4, y1: -14, door: 479.9 } },
};

// hid: true marks what came in this way, so that the picture leaves these solids to view/secrets.js. Lists of the level grow,
// anything else a part names (HIGH, DEEP) is new.
export function hide(base, ...parts) {
  const all = { ...base };
  const same = (a, b) => a.x0 === b.x0 && a.x1 === b.x1 && a.y0 === b.y0 && a.y1 === b.y1;
  for (const part of parts) for (const [name, v] of Object.entries(part))
    if (name === 'HOLLOW') all.SOLIDS = all.SOLIDS.map(s => (v.some(h => same(h, s)) ? { ...s, hollow: true } : s));
    else all[name] = Array.isArray(v) ? [...(all[name] ?? []), ...(name === 'SOLIDS' ? v.map(s => ({ ...s, hid: true })) : v)] : v;
  return all;
}
