// Behind the facades of the quarter (levels/index.js hides them in it): under two of the gaps between the roofs hangs a
// clothes line (NETS, sim/flats.js) that throws the fallen into a flat. Flat 1 is a collector's, Flat 2 a widow's, a laundry
// cellar with two tubs joins them, and from each flat a stairwell goes up to a hatch in its roof. A flat's door and the steps
// of its stairwell are switched by the egg of the same name, so they stay open for good. The measures are measured ones.
const box = (x0, x1, y0, y1, kind = 'flat', o) => ({ x0, x1, y0, y1, kind, ...o }), ledge = (x0, x1, top, o) => box(x0, x1, top - .3, top, 'ledge', o);
const egg = (id, x, y) => ({ id, k: 'own', x, y, w: 0, n: 0 });
const stair = (x0, x1, id) => [7.1, 9, 10.9].map(y => ledge(x0, x1, y, { grows: id }));

export const flats = {
  // The houses above are shells: what was solid through and through is now drawn only.
  HOLLOW: [{ x0: 180, x1: 206, y0: -14, y1: 12.6 }, { x0: 226.5, x1: 252, y0: -14, y1: 12.6 }],
  SOLIDS: [ // flat: drawn by view/flats.js
    // house 1: the roof with its hatch, the outer walls, the floor of the flat, the door and the stairwell
    box(180, 198, 10, 12.6), ledge(198, 199.6, 12.6), box(199.6, 206, 10, 12.6),
    box(180, 180.8, -14, 10), box(205.2, 206, 1.2, 10), box(180.8, 201.6, -14, 5),
    box(196.4, 197, 5, 10, 'door', { door: 'collector' }),
    ...stair(198, 199.6, 'collector'),
    // the laundry cellar
    box(201.6, 234.6, -14, -5.4), box(206, 226.5, 1, 1.2), box(226.5, 231, 1, 5),
    box(201.6, 208, -5.4, -3), box(211.2, 216, -5.4, -3), box(219.2, 234.6, -5.4, -3),
    // house 2
    box(226.5, 227.3, 5, 10), box(226.5, 243.4, 10, 12.6), ledge(243.4, 245, 12.6), box(245, 252, 10, 12.6), box(251.2, 252, -14, 10), box(234.6, 251.2, -14, 5),
    ledge(231, 234.6, 5), ledge(231, 232.6, -1.1), ledge(233, 234.6, .8), ledge(231, 232.6, 2.8),
    box(241.8, 242.4, 5, 10, 'door', { door: 'wake' }),
    ...stair(243.4, 245, 'wake'),
  ].map(s => ({ ...s, flat: true })),
  // the tubs: black water that carries the body back to its bank
  WATERS: [{ x0: 208, x1: 211.2, y: -3.5, bed: -5.4, back: { x: 206.8, y: -3 } }, { x0: 216, x1: 219.2, y: -3.5, bed: -5.4, back: { x: 214.8, y: -3 } }],
  // Whoever lives there awards these; they count on the card.
  EGGS: [egg('collector', 189, 5), egg('wake', 241, 5)],
  // flat: dressed by view/flats.js, not as a stretch under the cemetery
  BELOW: [{ id: 'collector', flat: true, dark: 0, x0: 180, x1: 206, y0: 1, y1: 10, foes: [] }, { id: 'laundry', flat: true, dark: 0, x0: 200, x1: 235, y0: -6, y1: 1, foes: [] },
    { id: 'wake', flat: true, dark: 0, x0: 226.5, x1: 252, y0: 1, y1: 10, foes: [] }],
  // room: the floor between walls and door, where the resident is. shelf: the five skulls that stand out (the rest of the
  // shelf is picture). run: the ends of the husband's way and the coffin he climbs out of. behind: what the shut door cuts off,
  // the stairwell (and in flat 1 the top of the shaft to the cellar) up to the hatch.
  NETS: [{ id: 'collector', x0: 166, x1: 180, y: 7.4, to: { x: 182.6, y: 5 }, time: .9, room: { x0: 180.8, x1: 196.4, y0: 5, y1: 10 }, behind: { x0: 196.4, x1: 205.2, y0: 5, y1: 12.6 }, shelf: { x: [183.5, 186, 188.5, 191, 193.5], y: 7.2 } },
    { id: 'wake', x0: 206, x1: 226.5, y: 7.4, to: { x: 229, y: 5 }, time: .9, room: { x0: 227.3, x1: 241.8, y0: 5, y1: 10 }, behind: { x0: 241.8, x1: 251.2, y0: 5, y1: 12.6 }, run: { x0: 228.2, x1: 241, coffin: 239.5 } }],
};
