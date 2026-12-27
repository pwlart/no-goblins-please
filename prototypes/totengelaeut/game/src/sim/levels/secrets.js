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
  // clink: how near the head touches a loaded ring. frame: the empty golden frame, its middle, foot, height and half width;
  // flash: seconds from the curtain to the likeness.
  HIGH: { clink: .6, frame: { x: 127.6, y: 13.8, h: 2.6, half: .35 }, flash: .5 },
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
