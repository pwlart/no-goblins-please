// What the chain's rings hang from (levels' RINGS). Picture only: a ring stays where the rules have it, nothing here can be
// stood on, and what carries it lies behind the play plane. In the vault a chain comes down from the ceiling; over the
// cemetery the gravediggers left a wrought iron arm, two bony ones and a gallows tree. Rings that already hang from
// something of their own (washing lines, what comes down with a secret) are not in the list.
import { Q, V } from '../math.js';
import { Rig } from './actors.js';
import { BOX, SPH, TOR } from '../render/renderer.js';

const tilt = a => Q.axis(0, 0, 1, a);
const PI = Math.PI, IRON = [.17, .165, .18], RUSTY = [.30, .20, .13], STONE = [.30, .29, .27], BARK = [.135, .112, .105];
const TOP = .60; // the clamp's upper end above the ring's middle
// kind; side: where the wall or pillar is; root: how high above the ring it is anchored; up: how far the ceiling is.
export const MOUNTS = {
  'over-owngrave': { kind: 'hand', side: -1, root: .50 }, 'over-riser': { kind: 'hand', side: -1, root: -.30 },
  'over-eye': { kind: 'bracket', side: 1, root: .30 }, 'over-crypt': { kind: 'tree', foot: -8.1 },
  hall: { kind: 'chain', up: 5 }, step: { kind: 'chain', up: 4.8 }, back: { kind: 'chain', up: 4.8 }, pit: { kind: 'chain', up: .8 }, bats: { kind: 'chain', up: 5 },
  niche: { kind: 'wall', side: -1 }, exit1: { kind: 'wall', side: 1 }, exit2: { kind: 'wall', side: -1 }, exit3: { kind: 'wall', side: 1 },
};

// Links from a to b, every second one turned by a quarter.
function links(rig, a, b, c = IRON, size = 1) {
  const d = V.sub(b, a), l = V.len(d) || .01, n = Math.max(1, Math.round(l / (.17 * size))), q = Q.fromY(V.mul(d, 1 / l));
  for (let i = 0; i < n; i++) rig.part(TOR, V.add(a, V.mul(d, (i + .5) / n)), [.13 * size, .30 * size, .24 * size], c, 4, Q.mul(q, Q.mul(Q.axis(0, 1, 0, i % 2 ? PI / 2 : 0), Q.axis(1, 0, 0, PI / 2))), .16);
}
const run = (rig, pts, d0, d1, c, mat) => { const n = pts.length - 1; for (let i = 0; i < n; i++) { const a = d0 + (d1 - d0) * i / n, b = d0 + (d1 - d0) * (i + 1) / n; rig.seg(pts[i], pts[i + 1], a, b, c, mat); if (i) rig.ball(pts[i], a, c, mat); } };
const plate = (rig, x, y, z, w, h, c = IRON) => { rig.part(BOX, [x, y, z], [w, h, .16], c, 4, null, .03); for (const s of [-1, 1]) rig.ball([x, y + s * h * .34, z + .09], .08, RUSTY, 4); };

// k: 0 free, 1 with his weight on it. Every kind gives way a little; the ring itself does not move.
const KINDS = {
  chain(rig, m) { links(rig, [0, TOP, -.12], [0, m.up, -.12]); rig.part(BOX, [0, m.up - .03, -.12], [.34, .08, .34], IRON, 4, null, .02); },
  // An arm out of the wall behind him; it comes from the side, so that one sees its length.
  wall(rig, m, k) {
    const s = m.side, dip = -.05 * k, tip = [0, 1.02 + dip, -.12];
    plate(rig, s * .62, .98, -2.06, .30, .74); run(rig, [[s * .62, 1.12, -2.1], [s * .5, 1.26 + dip * .3, -1.5], [s * .24, 1.2 + dip * .7, -.7], tip], .13, .09, IRON, 4);
    run(rig, [[s * .62, .72, -2.05], [s * .5, .86, -1.5], [s * .32, 1.14 + dip * .6, -.95]], .08, .07, IRON, 4); rig.ball(tip, .14, RUSTY, 4); links(rig, [0, TOP, -.12], tip);
  },
  // Like the arm an inn's sign hangs from: rising in a bow, so that nobody takes it for a ledge.
  bracket(rig, m, k) {
    const s = m.side, y = m.root, d = -.07 * k, z = -.30, tip = [0, 1.06 + d, -.14];
    rig.part(BOX, [s * 1.72, y - .42, z], [.12, 1.05, .36], IRON, 4, null, .03); for (const h of [0, -.84]) rig.ball([s * 1.64, y + h, z + .1], .11, RUSTY, 4);
    run(rig, [[s * 1.74, y, z], [s * 1.3, y + .10, z], [s * .98, y + .42 + d * .3, z], [s * .62, 1.02 + d * .6, z + .04], [s * .26, 1.16 + d * .9, z + .1], tip], .15, .09, IRON, 4);
    run(rig, [[s * 1.72, y - .84, z], [s * 1.28, y - .56, z], [s * .98, y - .12, z], [s * .86, y + .5 + d * .4, z]], .10, .08, IRON, 4);
    rig.part(TOR, [s * 1.27, y - .19, z], [.30, .30, .30], IRON, 4, Q.axis(1, 0, 0, PI / 2), .13); rig.ball(tip, .14, RUSTY, 4);
    run(rig, [tip, [-s * .16, 1.02 + d, -.14], [-s * .22, 1.14 + d, -.14], [-s * .13, 1.22 + d, -.14]], .08, .05, IRON, 4); links(rig, [0, TOP, -.12], tip);
  },
  // Somebody in there is still on duty: an arm out of the masonry that holds the ring. Loaded, its elbow gives way.
  hand(rig, m, k) {
    const s = m.side, y = m.root, z = -.34, low = y < 0, el = [s * .92, (low ? y + .16 : y + .46) - .13 * k, z], wrist = [s * .10, TOP + .14, -.16], root = [s * 1.95, y, z];
    rig.part(BOX, [s * 1.74, y, z], [.14, .46, .46], STONE, 1, null, .05); rig.part(TOR, [s * 1.64, y, z], [.40, .5, .40], IRON, 4, Q.axis(0, 0, 1, PI / 2), .16);
    rig.bone(root, el, .17); rig.bone(el, wrist, .14); rig.ball(el, .21, RUSTY, 4); rig.part(BOX, [el[0], el[1], z + .11], [.13, .03, .03], IRON, 4, tilt(.6), .005);
    rig.part(TOR, V.add(V.mul(el, .16), V.mul(wrist, .84)), [.24, .3, .24], IRON, 4, Q.fromY(V.norm(V.sub(wrist, el))), .2); // the cuff
    if (!rig.fist([0, TOP - .10, -.13], .36 + .015 * k, s)) rig.ball([0, TOP + .06, -.13], .26, [.8, .75, .64], 3);
  },
  // Where there is nothing at all: a dead tree from far below, behind him, with an iron band about its bough.
  tree(rig, m, k) {
    const d = -.12 * k, bough = [[1.42, .45, -1.5], [.98, 1.2, -1.1], [.5, 1.55 + d * .5, -.6], [0, 1.46 + d, -.2]];
    run(rig, [[2.6, m.foot, -1.9], [2.3, m.foot + 1.7, -1.8], [2.55, m.foot + 3.6, -1.8], [2.1, m.foot + 5.4, -1.7], [2.05, m.foot + 7, -1.6], bough[0]], .66, .34, BARK, 6);
    run(rig, bough, .32, .17, BARK, 6); run(rig, [bough[3], [-.42, 1.2 + d * 1.2, .0 - .2], [-.66, .84 + d * 1.3, -.25], [-.74, .5 + d * 1.3, -.3]], .15, .03, BARK, 6);
    for (const [a, b, c] of [[[2.1, m.foot + 5.4, -1.7], [2.9, m.foot + 6.6, -1.9], [3.1, m.foot + 7.8, -2]], [[2.05, m.foot + 7, -1.6], [2.0, m.foot + 8.6, -1.8], [2.5, m.foot + 9.7, -1.9]], [[.98, 1.2, -1.1], [.9, 2.1, -1.3], [.45, 2.7, -1.4]], [[.5, 1.55, -.6], [.1, 2.15, -.7], [-.3, 2.35, -.8]]]) run(rig, [a, b, c], .15, .03, BARK, 6);
    for (const [x, z] of [[-.7, -.2], [.8, .2], [.2, -.6]]) rig.seg([2.55, m.foot + .5, -1.9], [2.6 + x, m.foot - .15, -1.9 + z], .34, .1, BARK, 6);
    rig.part(TOR, [.02, 1.47 + d, -.21], [.30, .42, .30], IRON, 4, Q.axis(0, 0, 1, PI / 2 + .1), .2); links(rig, [0, TOP, -.12], [0, 1.36 + d, -.18]);
  },
};

export function createMounts(A) {
  const load = new Map(); let clock = 0;
  // o: add(mesh, data), near(x, y), t
  return function draw(G, { add, near, t }) {
    const dt = Math.max(0, Math.min(.1, t - clock)); clock = t; if (G.L.id !== 'cemetery') return;
    for (const r of G.L.RINGS) {
      const m = MOUNTS[r.id]; if (!m) continue;
      const on = G.s.st === 'bite' && G.s.ring?.id === r.id ? 1 : 0, was = load.get(r.id) || { k: 0, v: 0 };
      for (let i = 0; i < 4; i++) { was.v += ((on - was.k) * 160 - was.v * 9) * dt / 4; was.k += was.v * dt / 4; } load.set(r.id, was); // a stiff spring: it nods once or twice
      if (!near(r.x, r.y)) continue;
      const rig = new Rig(add, [r.x, r.y, 0]);
      rig.fist = (p, h, s) => A.has('fist') && (rig.model('fist', p, h, Q.axis(0, 1, 0, s > 0 ? PI : 0), [1.45, 1.25, .98]), true);
      KINDS[m.kind](rig, m, was.k);
    }
  };
}
