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

export function createSecrets(A) {
  const parts = [createDeep(A), createHigh(A), createRoofs(A), createOffice(A), createCabin(A), createFigure(A), createBlinds(A)];
  return {
    indoors: () => parts[0].indoors(), // 0..1: how far the picture has gone into a closed room
    reset() { for (const p of parts) p.reset(); },
    update(dt, G) { for (const p of parts) p.update(dt, G); },
    events(G, fx, inp) { return parts.reduce((jolt, p) => Math.max(jolt, p.events(G, fx, inp) || 0), 0); },
    // Aloft, only the roofs (2), the office (3) and the cabin (4) are asked: what hangs on the ground stays undrawn.
    draw(G, ctx) { const up = ctx.cam?.y > 40; parts.forEach((p, i) => { if (!up || i >= 2 && i <= 4) p.draw(G, ctx); }); },
    // Above the clouds and in the office the light and the camera are the part's own; elsewhere null.
    air: (G, cam) => parts.reduce((o, p) => o || p.air?.(G, cam), null),
    camera: (G, asp) => parts.reduce((o, p) => o || p.camera?.(G, asp), null),
    cloak: (G, neck, face, dt) => parts[5].cloak(G, neck, face, dt), lift: G => parts[5].lift(G), // the frieze's share of his own picture
    fly: (x, y) => parts[2].fly(x, y), // the roofs' share: in the shroud he is drawn on his way (view/roofs.js)
    jolt(G, t) { for (const p of parts) { const j = p.jolt?.(G, t); if (j) return j; } return null; }, // a ring that shivers, for finds.js
  };
}
