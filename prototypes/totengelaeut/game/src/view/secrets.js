// The picture of what the level hides. Drawn from the state (G.half, G.keep, G.gift); only motion is remembered here.
// deep.js: the big tomb, the water and the chain moment. high.js: what is up high. events() answers with a jolt of the picture.
import { createDeep } from './deep.js';
import { createHigh } from './high.js';

export function createSecrets(A) {
  const parts = [createDeep(A), createHigh(A)];
  return {
    indoors: () => parts[0].indoors(), // 0..1: how far the picture has gone into a closed room
    reset() { for (const p of parts) p.reset(); },
    update(dt, G) { for (const p of parts) p.update(dt, G); },
    events(G, fx) { return parts.reduce((jolt, p) => Math.max(jolt, p.events(G, fx) || 0), 0); },
    draw(G, ctx) { for (const p of parts) p.draw(G, ctx); },
    jolt(G, t) { for (const p of parts) { const j = p.jolt?.(G, t); if (j) return j; } return null; }, // a ring that shivers, for finds.js
  };
}
