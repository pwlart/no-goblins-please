// The picture of what the level hides. Drawn from the state (G.half, G.keep, G.gift); only motion is remembered here.
// deep.js: the big tomb, the water and the chain moment. high.js: what is up high.
// roofs.js, office.js, cabin.js, figure.js, blinds.js: one part each, named like their rules in sim/. events() answers with a jolt of the picture.
import { createDeep } from './deep.js';
import { createHigh } from './high.js';
import { createRoofs } from './roofs.js';
import { createOffice } from './office.js';
import { createCabin } from './cabin.js';
import { createFigure } from './figure.js';
import { createBlinds } from './blinds.js';
import { createBailiff } from './bailiff.js';
import { createBill } from './bill.js';
import { createShatter } from './shatter.js';
import { createWeights } from './weights.js';

export function createSecrets(A) {
  const parts = [createDeep(A), createHigh(A), createRoofs(A), createOffice(A), createCabin(A), createFigure(A), createBlinds(A)], tower = createBailiff(A), bill = createBill(A), shatter = createShatter(A);
  const weights = createWeights(A); // the two rings that bear weight
  parts.push(tower, bill, shatter, weights); // shatter.js: the great bell's fall
  return {
    indoors: () => parts[0].indoors(), // 0..1: how far the picture has gone into a closed room
    reset() { for (const p of parts) p.reset(); },
    update(dt, G) { for (const p of parts) p.update(dt, G); },
    events(G, fx, inp) { return parts.reduce((jolt, p) => Math.max(jolt, p.events(G, fx, inp) || 0), 0); },
    // Aloft, only the roofs (2), the office (3), the cabin (4) and the counter (bill.js) are asked: what hangs on the ground stays undrawn.
    draw(G, ctx) { const up = ctx.cam?.y > 40; parts.forEach((p, i) => { if (!up || i >= 2 && i <= 4 || p === bill) p.draw(G, ctx); }); },
    // Above the clouds and in the office the light and the camera are the part's own; elsewhere null.
    air: (G, cam) => parts.reduce((o, p) => o || p.air?.(G, cam), null),
    camera: (G, asp) => parts.reduce((o, p) => o || p.camera?.(G, asp), null),
    hush: () => tower.hush() * parts[0].hush(), tug: G => tower.tug(G) ?? shatter.tug(G), tremble: (G, t) => tower.tremble(G, t), // the magnet at his cloak, his breath at the bell
    cloak: (G, neck, face, dt) => parts[5].cloak(G, neck, face, dt), lift: G => parts[5].lift(G) - weights.dip(G), // the frieze's share of his own picture, and a ring giving under him
    gone: G => shatter.gone(G), sky: G => shatter.sky(G), town: G => shatter.town(G), // the fifth encore: what view.js itself has to know
    sag: id => weights.sag(id),
    fly: (x, y) => parts[2].fly(x, y), // the roofs' share: in the shroud he is drawn on his way (view/roofs.js)
  };
}
