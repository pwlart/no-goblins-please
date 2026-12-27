// The tomb that shuts behind him and the water that moves a board. Numbers: DEEP in levels/secrets.js.
// Half done, in G.half: tomb { came, shut, lid, t, mercy }, rock { at, in } (the gutter's first knock), tide { t, k } (the
// bucket filling; k is how far the board is out) and niche (the layer is taken). Whatever forgets G.half opens the door.
import { DT, clamp, emit } from './core.js';
import { has, find } from './secrets.js';
import { mend } from './collect.js';

const touches = (s, b, near = 0) => Math.hypot(s.x - clamp(s.x, b.x0, b.x1), s.y - clamp(s.y, b.y0, b.y1)) <= s.r + near;

// The solids of the tomb and the board: what the keep has for good, what G.half has for now.
function set(G) {
  const T = G.half?.tomb, open = has(G, 'tenant'), k = has(G, 'board') ? 1 : G.half?.tide?.k ?? 0;
  for (const s of G.solids) if (s.tomb) s.off = open || !(s.tomb === 'door' ? T?.shut : T?.lid);
  else if (s.tide) { s.off = !k; s.x0 = s.x1 - G.L.DEEP.board.out * (k || 1); }
}

export const gutterAt = (G, s) => !!G.L.DEEP && !has(G, 'board') && !G.half?.tide && touches(s, G.L.DEEP.gutter);

// He walks in and the door falls shut behind him, never on him. Only a low throw reaches the lever under the coffin; after
// mercy seconds any throw at it does, and after out seconds the door gives in by itself, without the find.
function tomb(G) {
  const D = G.L.DEEP.tomb, p = G.p, s = G.s;
  if (has(G, 'tenant')) return;
  let T = G.half?.tomb;
  // To be shut in he has to be wholly past the doorway; shut in, he may stand right against the door.
  const past = T?.shut || T?.lid ? D.room.x0 : D.room.x0 + .05 + p.w;
  const inside = p.x > past && p.x < D.room.x1 && p.y > -.5 && p.y < D.room.y1;
  // Outside, in the doorway, or carried off: everything as it was, and the next time he is in counts.
  if (!inside) { if (!T?.came || T.shut || T.lid) (G.half ||= {}).tomb = { came: true }; return; }
  // Nobody is shut in with him.
  for (const e of G.en) if (e.live && e.x + e.w > D.room.x0 - .1 && e.x - e.w < D.room.x1 && e.y < D.room.y1) { e.x = D.room.x0 - 1.6; e.d = -1; }
  if (!T) return;
  if (T.came && !T.shut && !T.lid) {
    const loose = s.st === 'fly' && (touches(s, D.door) || touches(s, D.lid));
    if (loose || p.x + p.w > D.lid.x0 - .05) return;
    T = G.half.tomb = { came: false, shut: true, lid: true, t: 0 };
    emit(G, 'shut', D.door.x1, D.door.y1); emit(G, 'tip', D.lid.x0, D.lid.y1);
  }
  if (T.shut) {
    T.t += DT;
    if (!T.mercy && T.t >= D.mercy - 1e-6) { T.mercy = true; emit(G, 'mercy', D.lid.x0, D.lid.y1); }
    if (T.t >= D.out - 1e-6) { T.shut = false; emit(G, 'free', D.door.x1, D.door.y1, { self: true }); }
  }
  if (!T.lid || s.st !== 'fly') return;
  const under = s.low && s.x > D.lever.x0 && s.x < D.lever.x1 && s.y < D.lid.y0;
  if (!under && !(T.mercy && touches(s, { ...D.lid, y0: 0 }, .1))) return; // a head against its face has knocked
  delete G.half.tomb;
  emit(G, 'latch', D.lever.x1, 0); emit(G, 'free', D.door.x1, D.door.y1);
  find(G, 'tenant', D.lid.x0 + 1, D.lid.y1);
}

// The gutter is stiff: the first knock rocks it, a second throw soon after turns it. The water fills the bucket, the bucket
// sinks, and in the same measure the board comes out of the wall.
function water(G) {
  const { gutter: b, board, fill, again } = G.L.DEEP, s = G.s, H = G.half;
  if (has(G, 'board')) return;
  if (H?.tide) {
    H.tide.t += DT; H.tide.k = Math.min(1, H.tide.t / fill);
    if (H.tide.t < fill - 1e-6) return;
    delete H.tide;
    emit(G, 'board', board.x, board.y);
    return find(G, 'board', board.x, board.y);
  }
  if (s.st !== 'fly') { if (H?.rock) H.rock.in = false; return; }
  if (H?.rock?.in || !touches(s, b)) return;
  const turns = !!H?.rock && G.t - H.rock.at <= again;
  emit(G, 'gutter', b.x0, b.y1, { n: turns ? 2 : 1 });
  if (turns) { delete H.rock; H.tide = { t: 0, k: 0 }; }
  else (G.half ||= {}).rock = { at: G.t, in: true };
}

// The suit of armour in the dry niche on the roof: a layer for whoever has none.
function niche(G) {
  const n = G.L.DEEP.niche, p = G.p;
  if (Math.hypot(p.x - n.x, p.y - n.y) > 3) { if (G.half) delete G.half.niche; return; } // he has left: a new visit
  if (G.half?.niche || p.armour >= 1 || !p.ground || Math.abs(p.x - n.x) > .7 || Math.abs(p.y - n.y) > .3) return;
  (G.half ||= {}).niche = true; mend(p);
  emit(G, 'niche', n.x, n.y);
}

export function deep(G, inp) {
  if (!G.p.dead) { tomb(G); water(G); niche(G); }
  set(G);
}

export function forgetDeep(G) {
  if (!G.L.DEEP) return;
  if (G.half) for (const k of ['tomb', 'rock', 'tide', 'niche']) delete G.half[k];
  set(G);
}
