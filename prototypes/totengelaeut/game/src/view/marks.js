// What stays behind: wax where a candle burst, scratches and chips where the skull struck stone. Flat pieces on the ground
// and on walls, drawn from a short list; the oldest one shrinks away when a new one needs its place. Picture only.
import { Q } from '../math.js';
import { BOX, SPH } from '../render/renderer.js';

export const MOST = 120, EVERY = .09; // pieces at once; the skull scratches the same spot no more often than this
const WAX = [.50, .27, .085], PALE = [.74, .71, .64], SOOT = [.035, .032, .03], PI = Math.PI;
// Ground and walls that never move, open or crumble.
const STILL = new Set(['earth', 'tomb', 'stone', 'ledge', 'crypt', 'tower', 'vault', 'house', 'bench']), PLAIN = new Set(['x0', 'x1', 'y0', 'y1', 'kind']);
const fast = s => STILL.has(s.kind) && Object.keys(s).every(k => PLAIN.has(k));

export function createMarks(rnd = Math.random) {
  let list = [], going = [], last = -9;
  const rr = (a, b) => a + (b - a) * rnd();
  const keep = m => { list.push({ t: 0, ...m }); while (list.length > MOST) going.push({ ...list.shift(), end: 0 }); };
  // The still ground right under a point, or null: over an edge, on a lift or on a board nothing stays.
  const ground = (G, x, y, w = .1) => G.L.SOLIDS.find(s => fast(s) && Math.abs(s.y1 - y) < .06 && x - w > s.x0 && x + w < s.x1) || null;
  return {
    get count() { return list.length; }, get list() { return list; },
    clear() { list = []; going = []; last = -9; },
    // A drop of wax came to rest at (x, y, z), s wide when it flew.
    blot(G, x, y, z, s) {
      const w = s * rr(1.5, 2.4); if (!ground(G, x, y, w * .5)) return false;
      const c = WAX.map(v => v * rr(.85, 1.1)), one = (dx, dz, k, h) => keep({ kind: 'wax', x: x + dx, y, z: z + dz, w: w * k * rr(.85, 1.1), d: w * k * rr(.6, .9), h, q: Q.axis(0, 1, 0, rr(-.9, .9)), c, grow: .25 });
      one(0, 0, .8, .016); const n = 2 + Math.floor(rnd() * 2), a0 = rr(0, 6); // run together from a few drops, one of them splashed away
      for (let i = 0; i < n; i++) { const a = a0 + i * 2.2, far = i ? .36 : .72; one(Math.cos(a) * w * far, Math.sin(a) * w * far * .7, i ? rr(.4, .6) : .2, i ? .013 : .010); }
      return true;
    },
    // The skull, r wide from its middle, struck at (x, y) with speed v.
    strike(G, x, y, v, r, t) {
      if (v < 6 || t - last < EVERY) return false;
      const floor = ground(G, x, y - r), n = v > 13 ? 3 : 2;
      if (floor) {
        last = t; const z = rr(-.12, .12), lean = rr(-.35, .35);
        keep({ kind: 'cut', x, y: y - r, z, w: .46, d: .34, h: .006, q: Q.axis(0, 1, 0, lean), c: SOOT, round: true });
        for (let i = 0; i < n; i++) keep({ kind: 'cut', x: x + rr(-.05, .05), y: y - r + .003, z: z + (i - (n - 1) / 2) * .07, w: rr(.20, .42), d: rr(.022, .036), h: .010, q: Q.axis(0, 1, 0, lean + rr(-.1, .1)), c: PALE });
        return true;
      }
      const wall = !(G.wall && Math.abs(x + r - G.wall.x0) < .3) && G.L.SOLIDS.find(s => fast(s) && y > s.y0 + .15 && y < s.y1 - .15 && Math.min(Math.abs(x + r - s.x0), Math.abs(x - r - s.x1)) < .12); if (!wall) return false;
      last = t; const side = Math.abs(x + r - wall.x0) < .12 ? wall.x0 : wall.x1, out = side === wall.x0 ? -1 : 1;
      for (let i = 0; i < n; i++) keep({ kind: 'cut', x: side + out * .004, y: y + (i - (n - 1) / 2) * .08, z: rr(-.05, .15), w: rr(.20, .40), d: rr(.022, .036), h: .012, q: Q.mul(Q.axis(0, 0, 1, PI / 2), Q.axis(0, 1, 0, PI / 2 + rr(-.3, .3))), c: PALE });
      return true;
    },
    update(dt) { for (const m of list) m.t += dt; for (const m of going) m.end += dt; going = going.filter(m => m.end < 1); },
    draw(add, near) {
      for (const m of going.length ? [...going, ...list] : list) if (near(m.x, m.y)) {
        const k = (m.grow ? .45 + .55 * Math.min(1, m.t / m.grow) : 1) * (1 - (m.end || 0)), wax = m.kind === 'wax';
        add(wax || m.round ? SPH : BOX, [m.x, m.y + (wax ? 0 : m.h * .5), m.z, wax ? 8 : 0, ...m.q, m.w * k, m.h * (wax ? 2 : 1), m.d * k, 0, ...m.c, 0]);
      }
    },
  };
}
