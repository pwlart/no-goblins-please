// What lies behind the cemetery: painted planes, each with its own parallax, mist between them, the walkers on the
// far hill path and the giant. par 0 stands still in the world, par 1 stays with the camera.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { WORKS_PLANES } from './works.js';

const PL = [
  { n: 'mountains', x: 10, y: -53, z: -160, w: 200, h: 112, par: .95, vy: .85, haze: .42, rep: 3, gain: 1.25, glow: .2 },
  { n: 'city-cathedral', x: 42, y: -23.5, z: -104, w: 90, h: 50.6, par: .88, vy: .62, haze: .22, glow: 2.6 },
  { n: 'city-low', x: 6, y: -22, z: -74, w: 60, h: 34, par: .72, vy: .42, haze: .20, glow: 2.6, rep: 9 },
  { n: 'hill-ruins', x: 40, y: -6.3, z: -50, w: 36, h: 20, par: .5, vy: .22, haze: .12, glow: 1.6, gain: 1.3 }, { n: 'hill-ruins', x: 146, y: -4.6, z: -50, w: -36, h: 20, par: .5, vy: .22, haze: .12, glow: 1.6, gain: 1.3 },
  { n: 'treeline', x: 92, y: -3.6, z: -22, w: 25, h: 14, par: 0, vy: 0, haze: .06, gain: .8 }, { n: 'treeline', x: 30, y: -3.2, z: -21, w: -19, h: 10.6, par: 0, vy: 0, haze: .08, gain: .8 }, { n: 'treeline', x: 240, y: -.4, z: -21, w: -19, h: 10.6, par: 0, vy: 0, haze: .08, gain: .8 }, { n: 'treeline', x: 265, y: -.8, z: -22, w: 25, h: 14, par: 0, vy: 0, haze: .06, gain: .8 },
];
// The path on the painted hill, from the top right down to the lower left: across and up as parts of the picture.
const PATH = [[1, .45], [.92, .44], [.87, .41], [.93, .385], [.90, .36], [.66, .335], [.5, .31], [.43, .283], [.45, .25], [.58, .238], [.59, .22], [.44, .207], [.29, .197], [.235, .17], [.26, .147], [.19, .118], [0, .092]];
const HILL = { z: -46, w: -74, h: 41.6, par: .6, vy: .16 }, HILLS = [{ x: -12, y: -10.5 }, { x: 87, y: -7.8 }]; // turned round: high on the left
// The quarter's own far planes, hung when their area is first dressed (their files come with it). The level is long, so
// they are wide, repeated, and drift slowly.
const LATER = [
  { n: 'quarter-far', x: 70, y: -15.5, z: -70, w: 68, par: .8, vy: .9, haze: .2, gain: 1.15, glow: 2.2, rep: 5 },
  { n: 'quarter-hill', x: 150, y: -14, z: -45, w: 48, par: .62, vy: .84, haze: .12, gain: 1.05, glow: 1.4, rep: 9 },
];
const LEN = PATH.map((p, i) => i ? Math.hypot((p[0] - PATH[i - 1][0]) * 1.78, p[1] - PATH[i - 1][1]) : 0), TOTAL = LEN.reduce((a, b) => a + b, 0);
function along(k) { let d = k * TOTAL; for (let i = 1; i < PATH.length; i++) { if (d <= LEN[i]) { const f = d / LEN[i]; return [PATH[i - 1][0] + (PATH[i][0] - PATH[i - 1][0]) * f, PATH[i - 1][1] + (PATH[i][1] - PATH[i - 1][1]) * f, PATH[i][0] < PATH[i - 1][0] ? 1 : -1]; } d -= LEN[i]; } return null; }

export function createBackdrop(R, A) {
  // The one coffin two of the bearers carry on their shoulders, tipped towards us so that its outline shows.
  function bier(add, [a, b], z) {
    const [l, r] = a[0] < b[0] ? [a, b] : [b, a], s = (a[2] + b[2]) / 2, len = Math.min(4.2, Math.max(3.3, (r[0] - l[0]) / s + 1.3)) * s, tilt = Math.max(-.2, Math.min(.2, Math.atan2(r[1] - l[1], r[0] - l[0])));
    const q = Q.mul(Q.axis(0, 0, 1, tilt), Q.axis(1, 0, 0, .95)), at = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + 1.75 * s, z]; if (!A.has('coffin')) return add(BOX, [...at, 5, ...q, len, .6 * s, 1.1 * s, .02, .02, .016, .014, 1]);
    const m = A.size.coffin; add(A.ids.coffin, [...at, 10, ...q, len / m[0], .62 * s, 1.15 * s / m[2], 0, .62, .52, .46, 1]);
  }
  const far = PL.map(p => ({ ...p, id: R.addPlane({ image: A.plane[p.n], ...p }) }));
  const hills = HILLS.map(h => ({ ...HILL, ...h, id: R.addPlane({ image: A.plane['hill-path'], ...HILL, ...h, haze: .08, gain: 1.5, glow: .5, rim: 1.2 }) }));
  const mist = [[-135, -28, 36, .8], [-88, -21, 25, .85], [-65, -16, 19, .75], [-48, -11, 12, .5], [-38, -8, 9, .5], [-17, -2.6, 5, .4], [-6.2, -.6, 2.2, .18]].map(([z, y, h, k]) => ({ y, vy: PL_V(z), id: R.addMist({ z, y, h, k }) }));
  function PL_V(z) { return Math.min(.8, -z / 170); }
  let shown = true, names = null; // names: the pictures that stand behind the area on screen, or null for all; the mist always does
  const mine = n => !names || names.includes(n), apply = () => {
    for (const p of far) R.setPlane(p.id, { on: shown && mine(p.n) && !(p.only && !names) }); for (const h of hills) R.setPlane(h.id, { on: shown && mine('hill-path') }); for (const m of mist) R.setPlane(m.id, { on: shown });
  };
  return {
    dress(list) {
      names = list;
      for (const p of [...LATER, ...WORKS_PLANES]) if (mine(p.n) && A.plane[p.n] && !far.some(q => q.n === p.n && q.x === p.x)) { const q = { ...p, h: p.w * 1153 / 2048 }; far.push({ ...q, id: R.addPlane({ image: A.plane[p.n], ...q }) }); }
      apply();
    },
    // The town answers the fallen bell (view/shatter.js): its lit windows give more. levels: [cathedral, town, hills], or null.
    flare(levels) {
      for (const p of far) { const i = ['city-cathedral', 'city-low', 'hill-ruins'].indexOf(p.n); if (i >= 0) R.setPlane(p.id, { glow: p.glow * (1 + 1.3 * (levels?.[i] ?? 0)) }); }
    },
    // Under ground there is no sky, no town and no mist of the open air.
    show(on) { if (on === shown) return; shown = on; apply(); },
    // base: height of the ground the camera is over, so that near mist lies on it
    place(eye, base) {
      const up = eye[1] - 2.2; for (const p of far) R.setPlane(p.id, { y: p.y + up * p.vy }); for (const h of hills) R.setPlane(h.id, { y: h.y + up * h.vy });
      for (const m of mist) R.setPlane(m.id, { y: m.y + (m.vy > .2 ? up * m.vy : base) });
    },
    // Lantern bearers on the far hill. The first hill always has some; on the second they come down while the hero climbs
    // out of the graves, and are gone from it when the procession stands before him.
    walkers(add, parts, eye, t, px, done) {
      const up = eye[1] - 2.2; hills.forEach((h, j) => {
        const cx = h.x + h.par * eye[0]; if (Math.abs(cx - eye[0]) > 75) return; const run = j ? (px - 212) / 50 : null, pair = []; if (j && (run < -.1 || done)) return;
        for (let i = 0; i < 12; i++) {
          const k = j ? run * 1.75 - (i - (i === 3) * .46) * .052 : (t * .006 + i * .045 + .30) % 1, a = k > 0 && k < 1 ? along(k) : null; if (!a) continue;
          const x = cx + (a[0] - .5) * h.w, y = h.y + up * h.vy + a[1] * h.h, z = h.z + .6, s = 1.75 - a[1] * 1.5, bob = Math.abs(Math.sin(t * 3 + i * 1.7)) * .05, C = [.0035, .004, .007];
          if (A.has('pallbearer')) { const H = 2.15 * s; add(A.ids.pallbearer, [x, y - .05 + bob, z, 5, ...Q.mul(Q.axis(0, 0, 1, Math.sin(t * 3 + i * 1.7) * .05), Q.axis(0, 1, 0, a[2] * 1.25)), H, H, H, 0, ...C, 1]); } else {
          add(CYL, [x, y + .75 * s + bob, z, 5, 0, 0, 0, 1, .75 * s, 1.5 * s, .7 * s, .42, ...C, 1]); add(SPH, [x + a[2] * .06, y + 1.6 * s + bob, z, 5, 0, 0, 0, 1, .36 * s, .42 * s, .36 * s, 0, ...C, 1]); add(CYL, [x + a[2] * .06, y + 1.92 * s + bob, z, 5, 0, 0, 0, 1, .34 * s, .42 * s, .34 * s, 1.05, ...C, 1]); }
          if (j && (i === 2 || i === 3)) pair.push([x, y + bob, s]);
          const lx = x + a[2] * .55 * s, ly = y + .95 * s + bob; add(SPH, [lx, ly, z + .2, 5, 0, 0, 0, 1, .17 * s, .24 * s, .17 * s, 0, 1, .50, .12, 7]); parts.push(x + a[2] * .2 * s, y + 1.3 * s, z - .6, 1.9 * s, .20, .105, .045, 0); parts.push(lx, ly, z + .5, .62 * s, .80, .32, .06, 0, lx, ly - .7 * s, z + .5, 1.7 * s, .16, .06, .012, 0);
        }
        if (pair.length === 2) bier(add, pair, h.z + .75);
      });
    },
    // k: how strongly he shows (lightning or the wave of the bell).
    giant(add, parts, x, eye, k, t) {
      const up = eye[1] - 2.2, y = -19 + up * .55, z = -86, h = 44, c = [1.2, 1.1, 1];
      if (A.has('giant')) add(A.ids.giant, [x, y, z, 10, ...Q.axis(0, 1, 0, .12 + Math.sin(t * .4) * .02), h, h, h, 0, ...c, 0]); else { add(CYL, [x, y + h * .4, z, 2, 0, 0, 0, 1, h * .6, h * .8, h * .4, .6, .1, .1, .1, 0]); add(SPH, [x, y + h * .85, z, 2, 0, 0, 0, 1, h * .3, h * .3, h * .3, 0, .1, .1, .1, 0]); }
      const lx = x - h * .325, ly = y + h * .235; add(SPH, [lx, ly, z + 3.2, 5, 0, 0, 0, 1, 1.6, 2, 1.6, 0, 1, .55, .15, 8 * k]); parts.push(lx, ly, z + 5, 6, .9 * k, .38 * k, .08 * k, 0);
      for (const s of [-1, 1]) parts.push(x + h * (.03 + s * .022), y + h * .80, z + 9, .55, 1.6 * k, .6 * k, .1 * k, 0);
    },
  };
}
