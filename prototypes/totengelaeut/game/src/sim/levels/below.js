// The stretches below the cemetery. x -7 to 350 under y -12; the vault begins at x 353. Each stretch is a loop of two decks:
// down the pit, out along the lower one, back along the upper one to the pit it began with, where a ladder of coffin boards
// (grows: its egg) is let down for good.
const box = (x0, x1, y0, y1, kind = 'crypt', o) => ({ x0, x1, y0, y1, kind, ...o }), ledge = (x0, x1, top, o) => box(x0, x1, top - .3, top, 'ledge', o);
const row = (a, b, tops, o) => tops.map(t => ledge(a, b, t, o)), foe = (k, x, y, o) => ({ k, x, y, ...o });
const ladder = (x1, from, to, egg) => { const n = Math.ceil((from - to) / 2.25); return row(x1 - 1.3, x1, Array.from({ length: n - 1 }, (_, i) => Math.round((from + (to - from) * (i + 1) / n) * 100) / 100), { grows: egg }); };
// It keeps the upper deck shut from the shaft, or whoever falls with a run lands at the end; the ladder's egg takes it away.
const grate = (x, y, egg) => box(x, x + .3, y, -12, 'grate', { door: egg });
const egg = (id, k, x, y, w, n = 1) => ({ id, k, x, y, w, n });

export const trial = {
  pit: 40, SOLIDS: [
    box(42.6, 43.6, -24, -12), box(15.8, 16.8, -24, -12), box(37.6, 42.6, -24, -20.1), box(31.6, 37.6, -24, -19.2), box(21.6, 31.6, -24, -22), box(16.8, 21.6, -24, -19.2),
    ...[[28.8, 30], [26, 27.2], [23.2, 24.4]].map(([a, b]) => ledge(a, b, -19.2, { ghost: true })), box(34.7, 35, -19.2, -16, 'grate', { door: 'porter' }),
    box(16.8, 18.6, -19.2, -17.3), box(20.4, 40, -16, -15.4), box(33.6, 34.6, -15.4, -14.5), grate(39.7, -15.4, 'ladder-trial'), ...ladder(42.6, 0, -20.1, 'ladder-trial'),
  ],
  WATERS: [{ x0: 37.6, x1: 42.6, y: -19.4, bed: -20.1 }, { x0: 21.6, x1: 31.6, y: -19.5, bed: -22, back: { x: 32.6, y: -19.2 } }], DRAUGHTS: [],
  EGGS: [egg('ladder-trial', 'visit', 38, -15.4, .9), egg('porter', 'gaze', 34.6, -16.9, 0)],
  BELOW: [{ id: 'trial', dark: 1, x0: 15.8, x1: 43, y0: -24, y1: -12, ghosts: { x0: 21.6, x1: 31.6, y: -19.5 }, gaze: { id: 'porter', x: 34.6, y: -16.9 }, foes: [foe('beetle', 28, -15.4)] }],
};
export const catacombs = {
  pit: 56, SOLIDS: [
    box(55, 56, -24, -12), box(56, 60.4, -24, -21.7), box(60.4, 92.4, -24, -20.8), box(59, 86.4, -17.2, -16.6), ledge(87.2, 89.2, -18.7), box(90, 90.8, -17.2, -12), box(90.8, 92.4, -17.2, -16.6),
    box(90, 90.8, -20.8, -17.2, 'crypt', { low: true }), box(92.4, 93, -24, -12), grate(59, -16.6, 'ladder-catacombs'), box(76, 77, -16.6, -12, 'skulls', { door: 'skulls' }), ...ladder(59, 0, -21.7, 'ladder-catacombs'),
  ],
  WATERS: [{ x0: 56, x1: 60.4, y: -21, bed: -21.7 }], DRAUGHTS: [{ x0: 73, x1: 87, y0: -20.8, y1: -17.2 }],
  EGGS: [egg('ladder-catacombs', 'visit', 61.2, -16.6, .9), egg('skulls', 'hit', 77.1, -14.9, .7), egg('chamber', 'visit', 91.6, -20.8, .7)],
  BELOW: [{ id: 'catacombs', dark: 1, x0: 55, x1: 93, y0: -24, y1: -12, foes: [foe('shun', 69, -20.8, { range: [64, 73.5] }), foe('candle', 78, -20.8), foe('shun', 75, -20.8, { range: [73.5, 80] }), foe('shun', 84.5, -20.8, { range: [81, 87] }), foe('mimic', 68, -16.6)] }],
};
export const sewer = {
  pit: 150, SOLIDS: [
    box(149, 150, -24, -12), box(150, 155, -24, -21.3), box(155, 166, -24, -20.6), box(166, 169, -24, -22.4), box(169, 177.6, -24, -22.4), box(169, 177.6, -21, -20.6), box(177.6, 192, -24, -20.6),
    box(173.4, 174, -20.6, -17, 'gate', { door: 'sluice', sluice: true }), box(152.8, 187.4, -17, -16.4), ledge(188.2, 190.2, -18.5), box(192, 193, -24, -12), box(170, 171, -16.4, -15.5), grate(152.8, -16.4, 'ladder-sewer'), ...ladder(152.8, -6, -21.3, 'ladder-sewer'),
  ],
  WATERS: [{ x0: 150, x1: 155, y: -20.8, bed: -21.3 }, { x0: 166, x1: 169, y: -20.9, bed: -22.4, flow: 1.6, back: { x: 164.8, y: -20.6 } }, { x0: 169, x1: 177.6, y: -21, bed: -22.4, flow: 1.6 }], DRAUGHTS: [],
  EGGS: [egg('ladder-sewer', 'visit', 155, -16.4, .9), egg('sluice', 'visit', 175.2, -20.6, .9)],
  BELOW: [{ id: 'sewer', dark: 1, x0: 149, x1: 193, y0: -24, y1: -12, sluice: { x0: 170.5, x1: 176.5, y: -21, gate: 173.7 },
    foes: [foe('rat', 160, -20.6, { range: [155.5, 165.4] }), foe('rat', 163, -20.6, { range: [155.5, 165.4] }), foe('jelly', 184, -20.6, { range: [178.6, 189.5] }), foe('rat', 162, -16.4, { range: [154.6, 169] }), foe('rat', 179, -16.4, { range: [172, 186] })] }],
};
// The hole without a sign, and hard. Whoever falls into the black water begins again at once.
const bank = { x: 100.6, y: -20.6 }, bank2 = { x: 122.6, y: -15.6 };
export const sump = {
  pit: 93, SOLIDS: [
    box(93, 101.6, -24, -20.6), box(101.6, 121.4, -24, -23.6), box(121.4, 126, -24, -20.6), box(126, 127, -24, -12), box(108.6, 112.4, -23.6, -20.6),
    ledge(103.8, 104.9, -20.6), ledge(106.2, 107.1, -19.9), ledge(114.4, 115.3, -20.2), ledge(117, 117.8, -19.6), ledge(119.3, 120.1, -20.2),
    box(124.4, 126, -20.6, -18.6), box(120.6, 122.8, -17.2, -16.6), box(95.8, 99, -17.2, -16.6), grate(95.8, -16.6, 'ladder-sump'), ledge(117.2, 118.2, -16.6), ledge(113.8, 114.7, -16), ledge(110.3, 111.2, -16.4), ledge(106.8, 107.7, -16), ledge(103, 104.2, -16.6), ...ladder(95.8, 0, -20.6, 'ladder-sump'),
  ],
  WATERS: [{ x0: 101.6, x1: 108.6, y: -21.4, bed: -23.6, back: bank }, { x0: 112.4, x1: 121.4, y: -21.4, bed: -23.6, back: { x: 111.4, y: -20.6 } }], DRAUGHTS: [],
  EGGS: [egg('ladder-sump', 'visit', 98, -16.6, .8), egg('sump', 'visit', 124.9, -18.6, .9)],
  BELOW: [{ id: 'sump', dark: 1, x0: 92.8, x1: 127, y0: -24, y1: -12, foes: [foe('shun', 110.5, -20.6, { range: [109, 112] })] }],
};
export const ALL = [trial, catacombs, sewer, sump];
export function dig(base, parts = ALL) {
  const more = n => [...(base[n] ?? []), ...parts.flatMap(p => p[n])];
  // A stretch keeps the spikes entry its pit has lost: whoever draws the ground still needs the hole (BELOW[].pit).
  parts = parts.map(p => ({ ...p, BELOW: p.BELOW.map(b => ({ ...b, pit: base.SPIKES.find(k => k.x0 === p.pit) })) }));
  return { ...base, ...Object.fromEntries(['SOLIDS', 'EGGS', 'BELOW', 'WATERS', 'DRAUGHTS'].map(n => [n, more(n)])), SPIKES: base.SPIKES.filter(k => !parts.some(p => p.pit === k.x0)) };
}
