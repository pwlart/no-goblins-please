// The picture of the fifth encore (rules: sim/shatter.js): the cracks before it, the fall and the pieces, the town that answers,
// the souls that rise and the one that pays him, and the cheap bell that hangs there afterwards. Read from G, nothing here writes
// to G. All that moves goes by G.half.peal.t, so it stands still when the rules do; only the gift is timed by the picture.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { has } from '../sim/secrets.js';
import { SHATTER, reached, fallen, cheap } from '../sim/shatter.js';
import { HITS } from '../audio.js';
import { T } from '../texts.js';
import { lettering } from './manifest.js';

const PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); }, ID = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a), YAW = a => Q.axis(0, 1, 0, a);
const hash = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const BRONZE = [.42, .27, .12], BRONZED = [.20, .13, .07], WOOD = [.20, .12, .065], IRON = [.13, .13, .15], ROPE = [.62, .48, .27], GOLD = [2.4, 1.8, .6], DUST = [.045, .038, .033];
const GLINT = [.75, .9, 1.15];

// ---- the bell, as view.js hangs it: H high from its mouth to the top of its headstock, which sits in the yoke at TOP. The fall:
// it gives at `give` s and is on the floor at SHATTER.hit, a little further back (LAND), so that it never comes down on him.
export const BELL = { H: 4.15, TOP: 31.75, hang: .93, give: .34, land: -2.2, tint: [1.45, 1.3, 1.15], glow: 0 };
// The cheap one: shorter, on a chain, pale pot metal.
export const CHEAP = { H: 3.0, TOP: 31.0, tint: [1.1, 1.75, 1.6], glow: .07 };
// The pieces, cut from the bell's own file (cutBell): two of the headstock, three of the waist, four of the lip. rest: x from the
// bell, depth, roll, pitch, yaw; fly: s in the air; hop: how high it goes on the way.
const REST = [
  { x: -3.9, z: -1.7, r: 1.45, p: .2, y: .5, fly: .55, hop: 1.6 }, { x: 2.7, z: -2.4, r: -1.25, p: -.2, y: -.4, fly: .6, hop: 1.9 },
  { x: -2.0, z: -2.2, r: .75, p: -.25, y: .3, fly: .5, hop: .9 }, { x: .25, z: -2.7, r: .12, p: .18, y: .55, fly: .34, hop: .25 }, { x: 2.0, z: -1.9, r: -.95, p: .15, y: -.55, fly: .52, hop: 1.0 },
  { x: -3.0, z: -1.0, r: .3, p: .05, y: .9, fly: .62, hop: 1.5 }, { x: -1.0, z: -1.3, r: -1.75, p: .1, y: -.2, fly: .42, hop: .6 }, { x: 1.15, z: -1.0, r: .55, p: .85, y: .25, fly: .46, hop: .8 }, { x: 3.2, z: -1.5, r: -.35, p: -.1, y: -1.0, fly: .66, hop: 1.7 },
];
export const PIECES = REST.length, FRONT = -.7; // nothing that lies comes nearer to the glass than this: he stays in front of it
// Which piece a triangle goes to, by the middle of it in the model (1 high, standing on y 0). The borders are torn, not ruled.
export function piece(x, y, z) {
  const a = Math.atan2(z, x), u = y + .035 * Math.sin(7 * a) + .02 * Math.sin(19 * a + 40 * y), w = a + .24 * Math.sin(23 * y + 2 * a) + .1 * Math.sin(57 * y);
  if (u > .74) return x + .05 * Math.sin(31 * y) < 0 ? 0 : 1;
  const turn = (v, n) => Math.floor(((v + PI + TAU) % TAU) / TAU * n) % n;
  return u > .38 ? 2 + turn(w + .35, 3) : 5 + turn(w + 1.05, 4);
}
// The model's own triangles shared out among the pieces; each keeps its corners too, to know how it lies.
export function cutBell(n, m, ids, R, out) {
  if (n !== 'bell' || !R.addPart) return; const p = m.position, ix = m.index, list = REST.map(() => []);
  for (let t = 0; t < ix.length; t += 3) { const c = [0, 1, 2].map(k => (p[ix[t] * 3 + k] + p[ix[t + 1] * 3 + k] + p[ix[t + 2] * 3 + k]) / 3); list[piece(...c)].push(ix[t], ix[t + 1], ix[t + 2]); }
  if (list.some(l => !l.length)) return;
  out.shards = list.map((l, i) => {
    const seen = [...new Set(l)], mid = [0, 0, 0]; for (const v of seen) for (let k = 0; k < 3; k++) mid[k] += p[v * 3 + k] / seen.length;
    const pts = seen.map(v => [p[v * 3] - mid[0], p[v * 3 + 1] - mid[1], p[v * 3 + 2] - mid[2]]);
    return { id: R.addPart(`bell-${i}`, ids[n], l), mid, pts };
  });
}
// Where piece i comes to lie (its middle), for a floor at y and the bell at x: on the floor, and behind FRONT by all of it.
export function lies(shard, i, x, y, H = BELL.H) {
  // of the body's pieces the outer bronze is turned to the glass (the two of the headstock lie as they fell)
  const r = REST[i], out = i > 1 ? -Math.atan2(shard.mid[0], shard.mid[2]) : 0, q = Q.mul(ROLL(r.r), Q.mul(PITCH(r.p), YAW(out + r.y * (i > 1 ? .6 : 1))));
  let low = 1e9, near = -1e9; for (const v of shard.pts) { const w = Q.rot(q, v); low = Math.min(low, w[1]); near = Math.max(near, w[2]); }
  return { q, at: [x + r.x * H / BELL.H, y - low * H - .03, Math.min(r.z, FRONT - near * H)] };
}
const nlerp = (a, b, k) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v * (1 - k) + b[i] * d * k), l = Math.hypot(...q) || 1; return q.map(v => v / l); };
// The bell on its way down: how far gone (u 0..1), its tilt and where its mouth's middle is. t: s since the fifth blow.
export function falling(t, x, floor, H = BELL.H, top = BELL.TOP) {
  const hung = top - BELL.hang * H, u = clamp((t - BELL.give) / (SHATTER.hit - BELL.give)), jerk = t < BELL.give ? ease(t / .12) : 1;
  const shake = t < BELL.give ? Math.sin(t * 90) * .025 * jerk : 0, roll = .16 * jerk + shake + .2 * u * u;
  const q = Q.mul(ROLL(roll), PITCH(-.14 * u * u)), y = mix(hung - .16 * jerk, floor, u * u), z = BELL.land * ease(u);
  return { u, q, o: [x + Math.sin(roll) * BELL.hang * H * (1 - u) + .25 * u, y, z] };
}

// Where on the screen of the camera that watches the fall (1920 x 1080), at depth z: the town and the souls are placed by eye.
const EYE = { dx: -.6, y: 27.9, z: 15.5 }, BACK = EYE.z / (2 * Math.tan(.28));
const onScreen = (bx, sx, sy, z) => { const k = (BACK - z) / BACK * EYE.z / 1080; return [bx + EYE.dx + (sx - 960) * k, EYE.y - (sy - 540) * k, z]; };
const px = (n, z) => n * (BACK - z) / BACK * EYE.z / 1080;

// The bells that answer (audio.js, TOWN.voices and the chord), each with a light where it hangs: screen place, depth, size.
const TOWNS = [[null, -104, 1.5], [1520, 700, -70, 1.1], [240, 640, -73, .8], [1290, 610, -100, .9], [560, 740, -49, .8], [1730, 500, -101, .6], [130, 470, -101, .6], [800, 780, -30, .9]];
const VOICES = [0, .42, .78, 1.08, 1.34, 1.55, 1.72, 1.86], CHORD = 2.15;

export function createShatter(A) {
  let t = 0, gift = -1, big = null, was = false, poor = false, hits = [], made = '', madeAt = -1;
  // Where the pieces lie never changes: worked out once for each bell, not in every picture.
  const lain = new Map(), rest = (sh, i, x, y, H) => { const key = `${i} ${x} ${y} ${H}`; let r = lain.get(key); if (!r) lain.set(key, r = lies(sh, i, x, y, H)); return r; };
  const reset = () => { gift = -1; big = null; was = false; hits = []; };
  const peal = G => G.half?.peal, since = G => peal(G)?.t ?? -1;
  const floorOf = G => G.L.MARKS.bellFloor ?? 22.4, here = G => !!G.L.DUE && !!G.L.MARKS.bell;

  function update(dt, G) {
    t += dt; if (gift >= 0) gift += dt; for (const h of hits) h.t += dt; hits = hits.filter(h => h.t < .35);
    if (!here(G)) return;
    // the one figure that is not of this area: fetched while the bronze is still only cracking
    if (reached(G) >= 2) A.more?.(['ghost'], []);
    if (!fallen(G)) { if (was) { was = false; big = null; gift = -1; } return; }
    was = true;
    // the big soul goes by him, wherever he stands
    const p = G.p, side = big?.side ?? (p.x > G.L.MARKS.bell.x - 1 ? -1 : 1), want = [p.x + side * 1.75, p.y + .25];
    if (!big) big = { side, x: want[0], y: want[1] }; else { const k = 1 - Math.exp(-dt * 3); big.x = mix(big.x, want[0], k); big.y = mix(big.y, want[1], k); }
  }
  function events(G, fx) {
    let jolt = 0;
    // The splinter is with him wherever he goes; everything else belongs to the tower.
    if (has(G, 'shatter')) for (const e of G.ev) if (HITS.has(e.type)) { fx.sparks(e.x, e.y, 7, 3, GLINT); hits.push({ x: e.x, y: e.y, t: 0 }); }
    if (!here(G)) return jolt; const B = G.L.MARKS.bell, floor = floorOf(G);
    for (const e of G.ev) {
      if (e.type === 'shatter') { poor = has(G, 'shatter'); jolt = .22; for (const s of [-1, 1]) { fx.sparks(B.x + s * 1.2, 31.4, 22, 6, [2.6, 1.6, .5]); fx.puff(B.x + s * 1.1, 31.4, .2, 9, [.13, .08, .045], { v: 3, size: .35, life: 1.1, g: 8 }); } }
      else if (e.type === 'bellcrash') {
        jolt = .75;
        for (const dx of [-2.2, 0, 2.2]) { fx.sparks(B.x + dx, floor + .3, 30, 11, [3, 2, .7]); fx.puff(B.x + dx, floor + .3, -1.4, 24, DUST, { v: 5.5, up: .8, size: 1.15, life: 2.1, a: .24 }); }
        fx.puff(B.x, floor + 1.4, -1.8, 30, DUST, { v: 3.4, up: 2.2, size: 1.4, life: 2.4, a: .14 });
      } else if (e.type === 'tribute') { gift = 0; fx.sparks(G.p.x, G.p.y + .2, 14, 2.5, GLINT); }
    }
    return jolt;
  }

  // ---- little helpers on the picture's lists
  const rod = (put, a, b, d, col, mat = 6, em = 0) => { const v = V.sub(b, a), l = V.len(v) || .01; put(CYL, [...V.mul(V.add(a, b), .5), mat, ...Q.fromY(V.mul(v, 1 / l)), d, l, d, 1, ...col, em]); };
  const ball = (put, p, d, col, mat = 8, em = 0, q = ID, mesh = SPH) => put(mesh, [...p, mat, ...q, ...(Array.isArray(d) ? d : [d, d, d]), 0, ...col, em]);
  // The souls' heads and eyes are many and small: a ball of their own with a fifth of the triangles. Usable from the picture after
  // the one it was made in.
  let orb = null, orbAt = -1;
  function head(c) {
    if (!orb && c.R?.addModel && typeof document !== 'undefined') {
      const U = 12, V_ = 8, pos = [], uv = [], index = [];
      for (let j = 0; j <= V_; j++) for (let i = 0; i <= U; i++) { const a = i / U * TAU, b = (j / V_ - .5) * PI; pos.push(Math.cos(a) * Math.cos(b) / 2, Math.sin(b) / 2, Math.sin(a) * Math.cos(b) / 2); uv.push(.5, .5); }
      for (let j = 0; j < V_; j++) for (let i = 0; i < U; i++) { const k = j * (U + 1) + i; index.push(k, k + U + 1, k + 1, k + 1, k + U + 1, k + U + 2); }
      const white = document.createElement('canvas'); white.width = white.height = 4; const g = white.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4);
      orb = c.R.addModel('soul_orb', { position: new Float32Array(pos), normal: new Float32Array(pos.map(v => v * 2)), uv: new Float32Array(uv), index: new Uint16Array(index), bitmaps: { base: white }, missing: false }); orbAt = t;
    }
    return orb !== null && t > orbAt ? orb : SPH;
  }
  const box = (put, p, s, col, mat = 6, q = ID, bev = .02, em = 0) => put(BOX, [...p, mat, ...q, ...s, bev, ...col, em]);
  const line = (S, a, b, wa, wb, ca, cb) => S.push(...a, wa, ...ca, 0, ...b, wb, ...cb, 0);
  // A thin ring of light, standing in the picture plane.
  function ring(S, c, r, w, col, n = 28) {
    for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; line(S, [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]], [c[0] + Math.cos(b) * r, c[1] + Math.sin(b) * r, c[2]], w, w, col, col); }
  }

  // ---- before: cracks in the bronze, from the third blow on (fair warning, nothing more)
  const PROFILE = [[0, .43], [.13, .43], [.18, .385], [.23, .36], [.28, .34], [.33, .28], [.4, .26], [.5, .248], [.6, .245], [.7, .205], [.8, .2]];
  const skin = u => { for (let i = 1; i < PROFILE.length; i++) if (u <= PROFILE[i][0]) { const [a, ra] = PROFILE[i - 1], [b, rb] = PROFILE[i]; return mix(ra, rb, (u - a) / (b - a)); } return .2; };
  // [height, angle from the front]
  const CRACKS = [
    { from: 2, p: [[.08, .22], [.17, .34], [.23, .2], [.33, .28], [.4, .08], [.52, .16], [.6, .04]] },
    { from: 3, p: [[.07, -.75], [.18, -.6], [.24, -.78], [.36, -.5], [.47, -.62], [.55, -.45]] },
    { from: 3, p: [[.23, .2], [.27, -.1], [.36, -.22]] },
    { from: 4, p: [[.07, .95], [.2, .78], [.29, .9], [.44, .66], [.57, .72], [.68, .5]] },
    { from: 4, p: [[.4, .08], [.45, .34], [.55, .42], [.62, .3]] },
    { from: 4, p: [[.36, -.22], [.4, -.45], [.36, -.62]] },
    { from: 4, p: [[.6, .04], [.66, -.18], [.73, -.12]] },
  ];
  function cracks(c, n, o, q, H = BELL.H) {
    const at = (u, a, k) => V.add(o, Q.rot(q, [Math.sin(a) * skin(u) * k * H, u * H, Math.cos(a) * skin(u) * k * H]));
    const glow = n >= 4 ? 1.5 + .7 * Math.sin(c.t * 7) : n === 3 ? .8 : .42;
    for (const { from, p } of CRACKS) {
      if (n < from) continue;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], thick = 1 - .5 * i / p.length;
        rod(c.late, at(a[0], a[1], 1.012), at(b[0], b[1], 1.012), .12 * thick, [.004, .003, .002], 0);
        rod(c.late, at(a[0], a[1], 1.05), at(b[0], b[1], 1.05), .032 * thick, [1, .5, .14], 5, glow);
      }
      const e = at(p[1][0], p[1][1], 1.09); c.P.push(e[0], e[1], e[2], .5, .05 * glow, .022 * glow, .006, 0);
    }
    if (n >= 3) for (let i = 0; i < 9; i++) { const u = (c.t * (.55 + hash(i) * .3) + hash(i, 1)) % 1, x = o[0] + (hash(i, 2) - .5) * 2.6; c.P.push(x, BELL.TOP - .2 - u * u * 3.4, .3, .035 + hash(i, 3) * .03, .24, .19, .13, .55 * (1 - u)); }
  }

  // ---- the fall itself
  // Which of the two is coming down (the splinter is his only after the first has landed, so it tells them apart).
  const kind = () => poor ? CHEAP : BELL;
  function bellWhole(c, o, q, em) {
    const { H, tint, glow } = kind();
    if (A.has('bell')) c.add(A.ids.bell, [...o, 10, ...q, H, H, H, 0, ...tint, em + glow]);
    else c.add(CYL, [...V.add(o, Q.rot(q, [0, H * .4, 0])), 4, ...q, H * .72, H * .8, H * .72, .45, ...BRONZE, em]);
  }
  function fall(G, c, s) {
    const B = G.L.MARKS.bell, floor = floorOf(G);
    if (s < SHATTER.hit) {
      const H = kind().H, f = falling(s, B.x, floor, H, kind().TOP ?? BELL.TOP), mid = V.add(f.o, Q.rot(f.q, [0, H * .4, 0]));
      bellWhole(c, f.o, f.q, .12 + .3 * Math.max(0, 1 - s * 2)); cracks(c, 4, f.o, f.q, H);
      // the highest note stands: rings of it run out of the bronze
      for (let i = 0; i < 3; i++) { const u = s * 1.7 - i * .3; if (u > 0 && u < 1) ring(c.S, [B.x, 29.4, .2], 1.2 + u * 6.5, .05 * (1 - u), [.5 * (1 - u), .36 * (1 - u), .14 * (1 - u)], 40); }
      // and while it drops, the air it leaves behind
      if (f.u > .05) for (let i = 0; i < 14; i++) {
        const x = mid[0] + (i / 13 - .5) * H * .8, y = f.o[1] + H * (.55 + hash(i) * .45), l = .6 + f.u * 2.6 * (.6 + hash(i, 1));
        line(c.S, [x, y, f.o[2] + .3], [x, y + l, f.o[2] + .3], .035, .004, [.16 * f.u, .15 * f.u, .15 * f.u], [0, 0, 0]);
      }
      c.lights.push({ x: mid[0] - 2, y: mid[1], z: 3, r: 9, c: [2.2, 1.3, .5] });
    } else pieces(G, c, s);
  }
  function pieces(G, c, s) {
    const B = G.L.MARKS.bell, floor = floorOf(G), k = s - SHATTER.hit, { H, tint, glow, TOP } = kind(), from = falling(SHATTER.hit, B.x, floor, H, TOP), shards = A.shards;
    for (let i = 0; i < PIECES; i++) {
      const r = REST[i], u = clamp(k / r.fly), after = k - r.fly, bounce = after > 0 && after < .3 ? Math.sin(after / .3 * PI) * r.hop * .12 : 0;
      if (shards) {
        const sh = shards[i], end = rest(sh, i, B.x, floor, H), start = V.add(from.o, Q.rot(from.q, V.mul(sh.mid, H)));
        const at = V.mix(start, end.at, 1 - (1 - u) ** 1.6); at[1] = mix(start[1], end.at[1], u) + 4 * r.hop * u * (1 - u) + bounce;
        const q = Q.mul(Q.axis(hash(i) - .5, hash(i, 1) - .3, 1, (1 - u) * u * (r.x < 0 ? 6 : -6)), nlerp(from.q, end.q, ease(u)));
        const o = V.sub(at, Q.rot(q, V.mul(sh.mid, H))), hot = Math.max(0, 1 - k / 1.6);
        const dim = 1 - .42 * clamp((k - .8) / 2, 0, 1); // lying, they step back: he and the souls are what one looks at
        c.add(sh.id, [...o, 10, ...q, H, H, H, 0, ...tint.map(v => v * dim), (.1 + glow) * dim + .7 * hot * hot]);
      } else {
        const at = [mix(B.x, B.x + r.x, u), floor + .5 + 4 * r.hop * u * (1 - u) + bounce, mix(BELL.land, Math.min(r.z, -1.3), u)];
        box(c.add, at, [1.2, .9, .5], BRONZE, 4, Q.mul(ROLL(r.r + (1 - u) * 4), PITCH(r.p)), .1, .1);
      }
    }
    // splinters of bronze and of the headstock, all over the floor behind him
    for (let i = 0; i < 46; i++) {
      const fly = .35 + hash(i) * .6, u = clamp(k / fly), x = B.x + (hash(i, 1) - .5) * 9.4, z = FRONT - .25 - hash(i, 2) * 2.2, size = .06 + hash(i, 3) ** 2 * .22, wood = i % 4 === 0;
      const at = [mix(B.x + (hash(i, 4) - .5) * 2, x, u), floor + size * .25 + 4 * (.6 + hash(i, 5) * 2.4) * u * (1 - u) + (1 - u) * 1.2, mix(BELL.land, z, u)];
      box(c.late, at, wood ? [size * 2.6, size * .35, size * .45] : [size * 1.3, size * .5, size], wood ? WOOD : BRONZE, wood ? 6 : 4, Q.mul(YAW(hash(i, 6) * 6), ROLL((1 - u) * (hash(i, 7) - .5) * 22 + (hash(i, 8) - .5) * .5)), .01, wood ? .05 : .12);
    }
    // the ring of dust that runs along the floor
    if (k < 3) for (let i = 0; i < 54; i++) {
      const a = i / 54 * TAU + hash(i) * .2, reach = (1.5 + 8.5 * (.5 + hash(i, 1) * .5)) * (1 - Math.exp(-k * 2.6)) + 1, fade = (1 - k / 3) ** 2;
      c.P.push(B.x + Math.cos(a) * reach, floor + .2 + hash(i, 2) * .25 + k * .22, -1.6 + Math.sin(a) * reach * .13, .35 + k * .45 + hash(i, 3) * .3, .022 * fade, .019 * fade, .017 * fade, .2 * fade);
    }
    // the blow of it: light, a white heart for a tenth, and the shock that runs through the air
    const bang = Math.exp(-k * 6);
    if (bang > .02) { c.lights.push({ x: B.x, y: floor + 1.6, z: .8, r: 14, c: [7 * bang, 4.2 * bang, 1.6 * bang] }); c.P.push(B.x, floor + 1.0, -1.4, 2.2 + k * 7, .42 * bang, .25 * bang, .10 * bang, 0); }
    if (k < .5) ring(c.S, [B.x, floor + 1.4, -1.0], 1 + k * 26, .16 * (1 - k * 2), [.7 * (1 - k * 2), .5 * (1 - k * 2), .25 * (1 - k * 2)], 48);
    // what is left of the warmth glows among them
    const warm = mix(1.1, .55, ease((k - 1.5) / 2));
    c.lights.push({ x: B.x, y: floor + 1.8, z: -.2, r: 7, c: [warm, warm * .56, warm * .2] });
    c.lights.push({ x: G.p.x, y: G.p.y + 1.3, z: 1.6, r: 2.6, c: [.55, .68, .95] }); // him, before the pile
  }

  // What came down with it: the rope, the price board, the golden clapper; and the stumps under the yoke.
  function wreck(G, c, s) {
    const B = G.L.MARKS.bell, floor = floorOf(G);
    for (const d of [-1.25, 1.05]) { rod(c.add, [B.x + d, 31.6, 0], [B.x + d * .86, 31.0 - (d > 0 ? .25 : 0), .05], .24, WOOD); for (let i = 0; i < 3; i++) rod(c.add, [B.x + d * .86 + (i - 1) * .07, 31.05 - (d > 0 ? .25 : 0), .05], [B.x + d * .8 + (i - 1) * .12, 30.75 - hash(i, d) * .4, .1], .05, [.34, .22, .11]); }
    const u = clamp((s - .45) / .75), rx = B.x - 3; // the rope slides off and lies in a heap
    const rope = i => { const k = i / 12, a = k * 11, heap = [rx - .2 + Math.cos(a) * (.24 + k * .4), floor + .07 + k * .12, -1.5 + Math.sin(a) * .3], hung = [rx, mix(31.55, 24.25, k), -1.5]; return V.mix(hung, heap, ease(u * (1.5 - k * .5))); };
    for (let i = 0; i < 12; i++) rod(c.add, rope(i), rope(i + 1), .1, ROPE, 6, .12);
    ball(c.add, rope(12), .26, ROPE, 6, .15);
    const id = A.ids.price_idle; if (id !== undefined && has(G, 'toll')) { // the board, knocked off its arm
      const k = clamp((s - SHATTER.hit) / .5), at = [mix(B.x - 4.6, B.x - 5.1, k), mix(24.8, floor + .03, k * k), mix(-1.5, -1.3, k)], q = Q.mul(ROLL(-.34 * k), PITCH(-.95 * k));
      c.late(id, [...at, 10, ...q, 1.36, 1.36, 1.36, 0, 1.15, 1.08, .95, .2]);
    }
    if (has(G, 'clapper')) {
      const k = clamp((s - BELL.give) / .8), at = [mix(B.x, B.x + .9, k), mix(poor ? 28.75 : 28.45, floor + .22, k * k) + (s > 1.14 && s < 1.4 ? Math.sin((s - 1.14) / .26 * PI) * .3 : 0), mix(.18, -.95, k)], q = ROLL(1.45 * ease(k));
      if (A.ids.clapper !== undefined) c.late(A.ids.clapper, [...at, 10, ...q, 1.75, 1.75, 1.75, 0, ...GOLD, .42]); else ball(c.late, at, .42, [1, .74, .22], 4, .7);
      c.P.push(at[0] - .6, at[1] + .15, at[2] + .5, .8 + .1 * Math.sin(c.t * 3), .2, .15, .05, 0);
    }
  }

  // ---- the town answers: the far cathedral first, then lights all over, and at the chord all of them
  function town(c, B, s) {
    const k = s - SHATTER.town; if (k < 0) return; const cam = c.cam;
    TOWNS.forEach((w, i) => {
      // the cathedral's bell is where its painting is (view/backdrop.js), the others where the eye wants them
      const at = w[0] === null ? [42 + .88 * cam.x, -23.5 + (cam.y - 2.2) * .62 + 50.6 * .70, -103] : onScreen(B.x, w[0], w[1], w[2]), size = w[w.length - 1], z = at[2];
      const rise = (when, h, loud, long) => { // the light comes up out of the tower and stands for a while
        const u = k - when; if (u <= 0 || u >= long) return; const f = Math.min(1, u * 12) * (1 - u / long) ** 1.6 * loud, up = px((150 + 620 * ease(u * 2.2)) * h, z), wide = px(34 * size, z);
        const base = [at[0], at[1], z + .3], mid = [at[0], at[1] + up * .45, z + .3], top = [at[0], at[1] + up, z + .3];
        line(c.S, base, mid, wide * (1 + u * .5), wide * .55, [.55 * f, .36 * f, .14 * f], [.22 * f, .14 * f, .06 * f]); line(c.S, mid, top, wide * .55, wide * .1, [.22 * f, .14 * f, .06 * f], [0, 0, 0]);
        line(c.S, base, mid, wide * .12, wide * .05, [1.3 * f, .95 * f, .45 * f], [.3 * f, .2 * f, .08 * f]);
        c.P.push(at[0], at[1], z + .6, px(105 * size, z), .62 * f, .38 * f, .14 * f, 0);
        if (u < .9) { const v = u / .9, r = px(20 + 150 * size * v ** .6, z), g = (1 - v) ** 2 * loud * .55; // and its ring, seen from below
          for (let n = 0; n < 24; n++) { const a = n / 24 * TAU, b = (n + 1) / 24 * TAU; line(c.S, [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r * .32, z + .5], [at[0] + Math.cos(b) * r, at[1] + Math.sin(b) * r * .32, z + .5], px(3, z), px(3, z), [g, .66 * g, .26 * g], [g, .66 * g, .26 * g]); } }
      };
      rise(VOICES[i], .7, 1, 1.7); rise(CHORD + i * .02, 1.25, 1.15, 2.3);
    });
  }

  // ---- the souls: out of the cemetery below, past the tower, up to the moon. Head, two dark eyes and a mouth, a tail that
  // wriggles under them: none of it falls, so none of it is snow.
  const SOULS = 260;
  // (when they leave they grow small and keep their light: a solid thing that only loses its glow turns into a dark blot)
  function soul(c, at, r, sway, fade, face, slant) {
    const [x, y, z] = at, C = [.30, .80, .76], M = head(c);
    c.P.push(x, y - r * .4, z - r, r * 4.6, .035 * fade, .15 * fade, .15 * fade, 0);
    let a = [x, y - r * .2, z - .02], w = r * 1.0;
    for (let i = 1; i <= 5; i++) {
      const b = [x + Math.sin(sway - i * 1.15) * r * .3 * i - slant * r * i * .75, y - r * (.2 + i * .95), z - .02], wb = r * (1 - i / 5.4), f = fade * (1 - i / 5.6);
      line(c.S, a, b, w, wb, [.20 * f, .62 * f, .58 * f], [.12 * f, .42 * f, .44 * f]); a = b; w = wb;
    }
    if (!face) { ball(c.late, at, [r * 1.6, r * 2.1, r * 1.5], C, 5, .65, ROLL(-slant * .5), M); return; }
    const q = ROLL(-slant * .5 + Math.sin(sway * .6) * .1), on = l => V.add(at, Q.rot(q, l));
    ball(c.late, at, [r * 1.85, r * 2.45, r * 1.6], C, 5, .76, q, M);
    // no two look alike: some surprised, some at peace with eyes shut, some singing
    const dark = [0, .012, .016], shut = face > 2 / 3, open = face < 1 / 3;
    for (const s of [-1, 1]) ball(c.late, on([s * r * .36, r * .22, r * .8]), shut ? [r * .5, r * .13, r * .2] : [r * .36, r * .58, r * .2], dark, 5, .02, Q.mul(q, ROLL(shut ? -s * .3 : 0)), M);
    ball(c.late, on([0, -r * .48, r * .76]), open ? [r * .42, r * .72, r * .18] : shut ? [r * .42, r * .16, r * .18] : [r * .24, r * .36, r * .18], dark, 5, .02, q, M);
    for (const s of [-1, 1]) line(c.S, on([s * r * .7, -r * .9, 0]), on([s * r * (1.8 + .35 * Math.sin(sway + s)), r * (.25 + .4 * Math.sin(sway * 1.3 + s)), 0]), r * .34, r * .08, [.18 * fade, .56 * fade, .52 * fade], [.10 * fade, .34 * fade, .34 * fade]); // arms up
  }
  function souls(G, c, s) {
    const B = G.L.MARKS.bell, k = s - SHATTER.souls; if (k < -.5) return;
    const well = ease((k + .5) / .8) * (1 - ease((k - 2.6) / 2)); // the graves below light up first
    if (well > .01) for (let i = 0; i < 7; i++) { const at = onScreen(B.x, 80 + i * 300 + Math.sin(c.t * 1.3 + i) * 60, 1120, -8 - (i % 3) * 3); c.P.push(at[0], at[1], at[2], px(340, at[2]), .018 * well, .095 * well, .09 * well, 0); }
    if (k < 0) return;
    const him = c.cam ? 960 + (G.p.x - B.x - EYE.dx) * 1080 / EYE.z : 600;
    for (let i = 0; i < SOULS; i++) {
      const late = hash(i) ** 1.5 * 3.6, age = k - late; if (age < 0) continue;
      const d = hash(i, 1), near = d > .965, mid = !near && d > .74;
      const z = near ? .8 + hash(i, 2) * 2 : mid ? -2.9 - hash(i, 2) * 5 : -9 - hash(i, 2) * 46, size = near ? 17 + hash(i, 3) * 9 : mid ? 11 + hash(i, 3) * 9 : 4.5 + hash(i, 3) * 6;
      const v = (near ? 300 : mid ? 215 : 150) * (.75 + hash(i, 4) * .55), up = v * age * (1 + .1 * age), sy = 1150 - up + hash(i, 5) * 70;
      if (sy < -140) continue;
      // they start across the whole width and are drawn together on the way up to the moon
      const sx0 = -120 + hash(i, 6) * 2160, pull = ease((1000 - sy) / 1050), toMoon = 1280 + (hash(i, 7) - .5) * 620;
      let sx = mix(sx0, toMoon, pull * .72) + Math.sin(age * (1.3 + hash(i, 8)) + i) * (22 + 30 * hash(i, 9));
      // how they lean: toward the moon, and with their own swinging
      const slant = clamp((toMoon - sx0) / 2400, -.45, .45) * (1 - pull * .4) + Math.cos(age * (1.3 + hash(i, 8)) + i) * .18;
      if (near && Math.abs(sx - him) < 240) sx += sx < him ? -260 : 260; // never across him
      // at the end they thin out, one after another
      const gone = ease((s - 9.2 - hash(i, 11) * 2) / 1.1), sway = age * (5 + hash(i, 10) * 3) + i, at = onScreen(B.x, sx, sy, z);
      if (gone < .97) soul(c, at, px(size, z) * (1 - gone), sway, clamp(age * 2.5) * (z < -30 ? .6 : 1) * (1 - gone), size >= 11 ? hash(i, 12) + .001 : 0, slant);
    }
  }

  // ---- the largest: it comes up to him, bows, and leaves the splinter at his feet
  function largest(G, c, s) {
    if (!big) return; const given = peal(G).given, g = given ? (gift >= 0 ? gift : 9) : -1;
    const come = ease((s - 4.9) / 1.6), leave = g > 1.5 ? ease((g - 1.5) / 2) : 0; if (come <= 0 || leave >= 1) return;
    const bow = given ? ease(1 - (g - .5) / .7) : ease((s - 6.45) / .6), side = big.side, h = 2.7;
    const x = big.x + side * (1 - come) * 3, y = mix(big.y - 9, big.y, come) + Math.sin(c.t * 2.4) * .07 + leave * leave * 11, z = -.55 - leave * 2;
    const q = Q.mul(ROLL(side * .55 * bow), Q.mul(YAW(-side * .7), PITCH(.3 * bow))), base = [x, y, z], fade = 1 - leave, sc = h * (1 - .8 * leave);
    const part = local => V.add(base, Q.rot(q, local));
    if (A.has('ghost')) c.late(A.ids.ghost, [...base, 10, ...q, sc, sc, sc, 0, 1.3, 2.1, 2.0, .42 + .3 * leave]);
    else { c.late(CYL, [...part([0, .38 * h, 0]), 8, ...q, .5 * h, .7 * h, .45 * h, .4, .45, .75, .7, .7]); ball(c.late, part([0, .8 * h, 0]), .4 * h, [.45, .75, .7], 8, .7); for (const e of [-1, 1]) ball(c.late, part([e * .08 * h, .84 * h, .17 * h]), .08 * h, [0, .01, .02], 5, .02); }
    const mid = part([0, .5 * h, 0]); c.P.push(mid[0], mid[1], z - .9, 3.2 * fade, .02, .09, .08, 0); c.lights.push({ x: mid[0] - side * .5, y: mid[1], z: 1.2, r: 5, c: [.3 * fade, 1.1 * fade, .95 * fade] });
    for (let i = 0; i < 10; i++) { const u = (c.t * .6 + i / 10) % 1; c.P.push(x + side * (.2 + u * .5) + Math.sin(c.t * 2 + i * 2.1) * .3, y + .1 - u * 1.3 * (1 - leave) - leave * u * 2, z - .2, (.2 - u * .15) * fade, .2 * fade, .65 * fade, .6 * fade, 0); }
    if (!given && !poor) splinter(c, part([0, .5 * h, .46 * h]), 1.0, c.t * 1.4);
  }
  // The thing itself: a sliver of the bell, with a glint.
  function splinter(c, at, size, spin) {
    const sh = A.shards?.[6], q = Q.mul(YAW(spin), ROLL(.6)), H = 1.15 * size;
    if (sh) c.late(sh.id, [...V.sub(at, Q.rot(q, V.mul(sh.mid, H))), 10, ...q, H, H, H, 0, 2.6, 2.1, 1.3, .55]); else box(c.late, at, [.34 * size, .14 * size, .12 * size], [1, .7, .25], 4, q, .03, .6);
    const g = .55 + .45 * Math.sin(c.t * 6); c.P.push(at[0], at[1], at[2] + .3, .75 * size, .28 * g, .2 * g, .07 * g, 0);
    const mid = [at[0], at[1], at[2] + .35]; // a little star: four rays that run out to nothing
    for (const [dx, dy] of [[.34, .12], [-.34, -.12], [-.12, .34], [.12, -.34]]) line(c.S, mid, [mid[0] + dx * size * g, mid[1] + dy * size * g, mid[2]], .022, 0, [1.2 * g, g, .55 * g], [0, 0, 0]);
  }
  // Laid down: from the soul's hands to the floor, it shines there, then it is his and goes into his chest.
  function given(G, c) {
    if (gift < 0 || gift > 2.1 || !big || poor) return; const p = G.p, floor = p.y + .2, rest = [p.x + big.side * .75, floor, .25], hands = [big.x - big.side * .9, big.y + 1.3, -.3];
    const down = ease(gift / .4), home = ease((gift - 1.45) / .5), at = V.mix(V.mix(hands, rest, down), [p.x, p.y + .9, .35], home);
    splinter(c, at, 1.1 * (1 - .7 * home), 1.4 + gift * 2 * (1 - down));
    if (gift > 1.9 && gift < 2.1) c.P.push(p.x, p.y + .9, .5, 1.6, .6 * (2.1 - gift) * 5, .45 * (2.1 - gift) * 5, .2, 0);
  }

  // ---- the cheap bell: smaller, a poorer metal, held together with iron bands, on a chain, its shipping label still on it
  function label(c) {
    const R = c.R; if (!R?.addModel || typeof document === 'undefined') return undefined;
    const words = String(T('bell_label')).split(/(?<=\.) /), sig = words.join('|');
    if (sig !== made) {
      made = sig; madeAt = t;
      A.ids.bell_label = lettering(R, 'bell_label', 1.7, (g, w, h) => {
        g.fillStyle = '#d9c28f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6b4a22'; g.lineWidth = h * .035; g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1);
        g.fillStyle = '#20150b'; g.beginPath(); g.arc(w * .075, h * .5, h * .07, 0, 7); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle';
        words.forEach((text, i) => {
          let s = h * (i ? .36 : .3); g.font = `bold ${s}px Georgia, serif`; s *= Math.min(1, w * .78 / g.measureText(text).width); g.font = `bold ${s}px Georgia, serif`;
          g.fillStyle = i ? '#a3150c' : '#2a1c0e'; g.fillText(text, w * .55, h * (.3 + i * .42));
        });
      }, 640);
    }
    return t > madeAt ? A.ids.bell_label : undefined;
  }
  function cheapBell(G, c) {
    const B = G.L.MARKS.bell, sw = (A.bellSway || 0) * 1.3 + Math.sin(c.t * 1.1) * .012, { H, tint, glow } = CHEAP, q = ROLL(sw);
    const hook = [B.x, 31.6, 0], top = V.add(hook, [Math.sin(sw) * .6, -.6 * Math.cos(sw), 0]), o = V.add(top, Q.rot(q, [0, -H * BELL.hang, 0])), at = l => V.add(o, Q.rot(q, l));
    for (let i = 0; i < 5; i++) c.add(TOR, [...V.mix(hook, at([0, H * .97, 0]), i / 5 + .1), 4, ...Q.mul(q, Q.mul(YAW(i % 2 ? PI / 2 : 0), PITCH(PI / 2))), .22, .22, .26, .13, ...IRON, .15]);
    if (A.has('bell')) c.add(A.ids.bell, [...o, 10, ...q, H, H, H, 0, ...tint, glow]); else c.add(CYL, [...at([0, H * .4, 0]), 4, ...q, 2.2, H * .8, 2.2, .45, .2, .24, .2, 0]);
    for (const [u, w] of [[.21, .2], [.47, .16]]) { // two bands with rivets
      const d = skin(u) * 2 * H * 1.035; c.add(TOR, [...at([0, H * u, 0]), 4, ...q, d, d, d, w * .13, ...IRON, .08]);
      for (let i = -3; i <= 3; i++) ball(c.add, at([Math.sin(i * .45) * d * .53, H * u, Math.cos(i * .45) * d * .53]), .11, [.5, .42, .3], 4, .18);
    }
    // a plate over a hole
    const plate = at([-.3 * H * .9, H * .34, .28 * H * .72]); box(c.add, plate, [.62, .7, .1], [.34, .17, .08], 4, Q.mul(q, Q.mul(YAW(-.62), ROLL(.16))), .03, .1);
    for (const [dx, dy] of [[-.22, .25], [.22, .25], [-.22, -.25], [.22, -.25]]) ball(c.add, V.add(plate, [dx * .82, dy, .09]), .09, [.42, .38, .3], 4, .12);
    // the label on its string, from the lip
    const eye = at([.36 * H * .8, H * .08, .36 * H * .62]), flap = Math.sin(c.t * 1.7) * .09 + sw * 2, tag = [eye[0] + .2 + Math.sin(flap) * .5, eye[1] - .72, eye[2] + .25], id = label(c);
    const tq = ROLL(.1 + flap);
    rod(c.late, eye, V.add(tag, Q.rot(tq, [-.78, .22, 0])), .025, [.55, .45, .3], 6, .2);
    if (id !== undefined) c.late(id, [...V.add(tag, Q.rot(tq, [0, -.42, 0])), 10, ...tq, .84, .84, .84, 0, 1.15, 1.08, .95, .34]); else box(c.late, tag, [1.4, .84, .04], [.6, .5, .3], 6, tq, .02, .3);
    c.lights.push({ x: B.x - .5, y: 27.6, z: 3, r: 7, c: [.9, .55, .22] });
  }

  function draw(G, c) {
    for (const h of hits) { const f = 1 - h.t / .35; c.P.push(h.x, h.y, .6, .5 + h.t * 3, .3 * f, .4 * f, .55 * f, 0); ring(c.S, [h.x, h.y, .5], .2 + h.t * 3.2, .03 * f, [.4 * f, .55 * f, .75 * f], 20); }
    if (!here(G)) return; const B = G.L.MARKS.bell; if (!c.near(B.x, B.y)) return;
    const s = since(G);
    if (s < 0) {
      if (cheap(G)) cheapBell(G, c);
      else if (reached(G) >= 2) { const sw = A.bellSway || 0, q = ROLL(sw), o = V.add([B.x, BELL.TOP, 0], Q.rot(q, [0, -BELL.H * BELL.hang, 0])); cracks(c, reached(G), o, q); }
      return;
    }
    if (s >= BELL.give) wreck(G, c, s);
    fall(G, c, s); town(c, B, s); souls(G, c, s); largest(G, c, s); given(G, c);
  }

  return {
    reset, update, events, draw,
    // The bell view.js would hang is not there: it has come down, or another one hangs in its place.
    gone: G => here(G) && (fallen(G) || cheap(G)),
    // While it happens the picture stands a little further back and higher: bell, floor and sky at once. He keeps his legs.
    camera(G, asp) {
      const s = since(G); if (s < 0 || s > SHATTER.end + .6 || !here(G)) return null; const B = G.L.MARKS.bell, p = G.p;
      if (p.dead || Math.abs(p.x - B.x) > 13 || p.y < 20 || p.y > 34) return null;
      return { x: clamp(mix(B.x + EYE.dx, p.x, .25), B.x - 2.4, B.x + 1.2), y: s < SHATTER.town ? mix(27.3, 27.6, ease(s)) : mix(27.6, EYE.y + .2, ease((s - SHATTER.town) / 2)), z: EYE.z * (asp < 1.2 ? Math.min(2.1, 1.2 / asp) : 1) };
    },
    // What the sky and the air do: the shock of the landing (the rain goes sideways before it), and the clouds round the moon.
    sky(G) {
      const s = since(G); if (s < 0) return null; const k = s - SHATTER.hit, B = G.L.MARKS.bell;
      const ch = s - SHATTER.town - CHORD;
      return { gold: ch > 0 ? .34 * Math.min(1, ch * 9) * Math.exp(-ch * 1.5) : 0, ring: k >= 0 && k < 2 ? [B.x, floorOf(G) + 1.5, 2.5 + k * 14 + k * k * 3, .85 * Math.exp(-k * 1.8)] : null, part: clamp(.22 * ease((s - 1.6) / 1.6) + .78 * ease((s - SHATTER.souls) / 2.6)), flash: k >= 0 ? .5 * Math.exp(-k * 9) : 0 };
    },
    // How much more the lit windows of the far town give: [the cathedral, the town below it, the hills].
    town(G) {
      const s = since(G); if (s < 0) return null; const k = s - SHATTER.town; if (k < 0) return null;
      const hit = (when, v = 1) => k < when ? 0 : v * Math.exp(-(k - when) * 2.4), chord = k < CHORD ? 0 : Math.exp(-(k - CHORD) * .42), stay = .3 * ease(k / .3);
      return [stay + 1.4 * hit(VOICES[0]) + .6 * hit(VOICES[3]) + 2.2 * chord, stay + hit(VOICES[1]) + .8 * hit(VOICES[4]) + .8 * hit(VOICES[6]) + 1.6 * chord, stay + hit(VOICES[2]) + .8 * hit(VOICES[5]) + .8 * hit(VOICES[7]) + 1.6 * chord];
    },
    // His cloak: the wind of the landing takes it away from the bell.
    tug: G => { const k = since(G) - SHATTER.hit; return k >= 0 && k < 1.6 ? -Math.sign(G.p.x - G.L.MARKS.bell.x || 1) * 4.2 * Math.exp(-k * 1.8) - .8 * (1 - Math.exp(-k * 1.8)) : null; },
  };
}
