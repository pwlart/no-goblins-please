// The trainer (?area=trainer): six stations side by side to learn the chain (drill.js), each a place of its own, not part of
// the game. No enemies, no coins, no death. Station 5 is the washing line of the quarter at x 138 to 152, lowered onto a floor.
const box = (x0, x1, y0, y1, kind) => ({ x0, x1, y0, y1, kind });
const floor = (x0, x1) => box(x0, x1, -12, 0, 'earth'), block = (x0, x1, top) => box(x0, x1, 0, top, 'stone');
const ring = (id, x, y, reach) => ({ id, x, y, ...(reach && { reach }) });
const ditch = (x0, x1) => ({ x0, x1, y: -5 });
// A station: its zone, where it starts, its rings, and what does it. done: { hang, for }: hanging at that ring so long; else
// { x0, x1, y }: standing there.
const station = (id, x0, x1, at, rings, done) => ({ id, x0, x1, start: { x: at, y: 0 }, rings, done });
const stand = (x0, x1, y) => ({ x0: x0 - .3, x1: x1 + .3, y });
// What hangs at a pull ring: a ledge that ends low enough to jump onto and begins out of reach.
const ledge = (id, ring, x0, x1) => ({ id, ring, x0, x1, y0: 1.9, y1: 2.2, from: 4.5 });

export const trainer = {
  id: 'trainer', trial: true, chain: true,
  SOLIDS: [
    box(597, 600, -12, 16, 'void'),
    floor(600, 645), floor(653, 690), floor(704, 735), floor(743, 768), floor(782, 796),
    // 2 The block to climb onto.
    block(628, 633, 5),
    // 3 The roof over the ditch leaves .8 above the ring.
    box(641, 657, 5.8, 7.5, 'ceil'),
    // 4 The block behind the hanging ledge. No roof: a head at a loaded ring does not carry him (chain.js), so no swing passes it.
    block(671.5, 676, 4.4),
    // 5 The landing.
    block(704, 712, 4.6),
    // 6 All of it once more.
    block(723.5, 727, 5), box(731, 747, 5.8, 7.5, 'ceil'), block(756, 760, 4.4), block(782, 792, 4.6),
    box(796, 799, -12, 16, 'void'),
  ],
  SPIKES: [ditch(645, 653), ditch(690, 704), ditch(735, 743), ditch(768, 782)],
  RINGS: [
    ring('bite', 610, 5), ring('climb', 625.5, 5), ring('swing', 649, 5), ring('pull', 667.5, 5),
    ring('two1', 693.5, 5, .9), ring('two2', 700, 5, .9),
    ring('all1', 721, 5), ring('all2', 739, 5), ring('all3', 752, 5), ring('all4', 771.5, 5, .9), ring('all5', 778, 5, .9),
  ],
  PULLS: [ledge('step', 'pull', 668.6, 670.8), ledge('step6', 'all3', 753.1, 755.3)],
  DRILLS: [
    station('bite', 600, 616, 603, ['bite'], { hang: 'bite', for: .3 }),
    station('climb', 616, 634, 619, ['climb'], stand(628, 633, 5)),
    station('swing', 634, 658, 637, ['swing'], { x0: 653, x1: 676, y: 0 }),
    station('pull', 658, 676, 661, ['pull'], stand(671.5, 676, 4.4)),
    station('rings', 676, 712, 680, ['two1', 'two2'], stand(704, 712, 4.6)),
    station('all', 712, 796, 715, ['all1', 'all2', 'all3', 'all4', 'all5'], stand(782, 792, 4.6)),
  ],
  CHECK: [
    { x: 603, y: 0, name: 'bite' }, { x: 619, y: 0, name: 'climb' }, { x: 637, y: 0, name: 'swing' }, { x: 661, y: 0, name: 'pull' },
    { x: 680, y: 0, name: 'rings' }, { x: 715, y: 0, name: 'all' },
  ],
};
