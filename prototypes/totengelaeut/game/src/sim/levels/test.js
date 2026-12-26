// A place for trying the chain, not part of the game (?area=test). Far to the right, clear of the cemetery's scenery.
const box = (x0, x1, y0, y1, kind) => ({ x0, x1, y0, y1, kind });
const ring = (id, x, y) => ({ id, x, y });

export const test = {
  id: 'test', trial: true,
  SOLIDS: [
    box(497, 500, -12, 16, 'void'),
    box(500, 545, -12, 0, 'earth'), box(553, 580, -12, 0, 'earth'),
    box(511.5, 515, 7, 7.3, 'ledge'),
    // The step, as high as the one in the vault.
    box(522, 530, 0, 5, 'stone'),
    // The roof over the pit leaves .8 above the ring.
    box(541, 557, 5.8, 7.5, 'ceil'),
    box(580, 583, -12, 16, 'stone'),
  ],
  SPIKES: [{ x0: 545, x1: 553, y: -5 }],
  RINGS: [ring('floor', 510, 5), ring('step', 520.5, 5.2), ring('back', 531.5, 5.2), ring('pit', 549, 5), ring('gate', 562, 5), ring('wall', 576.5, 5)],
  // Shut, it reaches the floor; it opens and closes by the clock.
  SHUTTERS: [{ x0: 565, x1: 566, y0: 0, y1: 9, rest: 1.5, move: 3 }],
  CHECK: [{ x: 503, y: 0, name: 'start' }, { x: 536, y: 0, name: 'pit' }, { x: 556, y: 0, name: 'gate' }],
};
