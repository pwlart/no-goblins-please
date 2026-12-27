// Herr Kuckuck on the tower (rules: sim/bailiff.js): his bars, what he announces, what he does and, above all, whether his door
// is shut. Read from G, nothing here writes to G; only motion is remembered. He stands behind the play plane, so that Klapper
// passes in front of him and never through him. No words: the three rounds are told by what is seen.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { DUE } from '../sim/bailiff.js';
import { Rig } from './actors.js';

const PI = Math.PI, ID = [0, 0, 0, 1], clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
const YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a), FRONT = YAW(PI / 2);
const TINT = [2.1, 1.9, 1.9], EM = .12, DEAD = [1.1, 1.15, 1.25]; // the models are dark under the night's light; a dead tool goes cold
// Shut he stands dark against his cold rim; open he is the warmest, brightest thing on the tower; a count flashes him white.
const LOOK = { shut: { coat: [1.5, 1.45, 1.65], em: .08, head: [1.95, 1.9, 1.95], hem: .14, dial: .3 }, open: { coat: [3.4, 2.8, 2.2], em: .5, head: [4.6, 3.8, 2.9], hem: 1.0, dial: 1.35 }, flash: { coat: [6, 6, 6], em: 1.3, head: [6, 6, 6], hem: 1.3, dial: 2 } };
const COAT = [.07, .085, .065], SKIN = [.82, .76, .60], PALE = [.92, .86, .68], BRONZE = [1.0, .60, .16], BRASS = [1.0, .72, .30], INK = [.025, .018, .014], FRAME = [.085, .045, .025], IRON = [.16, .17, .2], GOLD = [1.9, 1.5, .62];
const BUTTONS = [.76, 1.02, 1.28], WIDE = [21, 29.8]; // his three buttons, one gone with every count; how narrow and how wide the arena's picture may be
export const HEAD = 1.14, BODY = 1.42, NECK = 1.35; // heights: the clock, the coat, where the one sits on the other
const BACK = .35, OFF = .85; // while the stamp is in the ground: he stands this far back, the stamp this far ahead of the mark
const Z = -.9, HW = .27, Y0 = .37, Y1 = .65, DX = .385; // his depth; the door of the clock: half width, sill and lintel, and how far in front of the middle
const TAU = PI * 2;

// How far his door stands open, 0 to 1, by the rules alone: wide within two ticks and for as long as he is open; a count
// snaps it shut under the flash; and when he is beaten the cuckoo has its say.
export function doorOf(b) {
  if (b.st === 'won') return clamp(b.at * 5) * clamp((1.45 - b.at) * 4);
  if (b.st !== 'fight') return 0;
  if (b.act === 'open') return clamp(b.at * 30);
  return b.act === 'hurt' && b.at < .08 ? 1 : 0;
}
export const roundOf = b => ['stamp', 'magnet', 'call'][DUE.hp - b.hp]; // the tool of the round he is in

export function createBailiff(A) {
  let face = null, clank = 9, sealT = 9, ticket = 9, hitT = 9, falls = [], seal = null, star = null, shot = null, hushed = 1, sealed = 0, G0 = null; // sealed: seals on him in the picture before
  function reset() { face = shot = null; clank = sealT = ticket = hitT = 9; falls = []; hushed = 1; G0 = null; }
  function update(dt, G) {
    if (G !== G0) { face = shot = null; falls = []; clank = sealT = ticket = hitT = 9; hushed = 1; G0 = G; }
    clank += dt; sealT += dt; ticket += dt; hitT += dt;
    const b = G.due; face = !b ? null : face === null ? b.d : face + clamp(b.d - face, -dt * 9, dt * 9);
    hushed += clamp((b?.st === 'fight' ? .34 : 1) - hushed, -dt, dt);
    for (const f of falls) { f.t += dt; f.vy -= 14 * dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.floor !== undefined && f.y < f.floor) { f.y = f.floor; f.vx *= .8; f.vy = 0; } } if (falls.length) falls = falls.filter(f => f.t < (f.kind === 'button' ? 2.4 : 1.3));
    follow(dt, G);
  }
  function events(G, fx) {
    let jolt = 0;
    for (const e of G.ev) {
      if (e.type === 'block' && G.due) { clank = 0; fx.sparks(e.x, e.y, 16, 4.5, [2.2, 1.6, .7]); }
      else if (e.type === 'seal') { sealT = 0; fx.puff(e.x, e.y + .8, .4, 10, [.9, .08, .05], { v: 2.4, up: 1, size: .1, life: .5, g: 6, a: .8 }); jolt = Math.max(jolt, .07); }
      else if (e.type === 'billhit') { if (sealed) falls.push({ x: G.p.x, y: G.p.y + .9, vx: -e.x + G.p.x > 0 ? 2.2 : -2.2, vy: 4.5, t: 0 }); if (G.due && G.L.DUE) struck(G, e.hp); fx.sparks(e.x, e.y, 18, 5.5, [2.4, 1.9, .8]); jolt = Math.max(jolt, .12); }
      else if (e.type === 'slam') { fx.puff(e.x, e.y + .12, .5, 26, [.36, .31, .26], { v: 3.4, up: .6, size: .22, life: .7, g: 2, a: .5 }); jolt = Math.max(jolt, .16); }
      else if (e.type === 'dun') jolt = Math.max(jolt, .09);
      else if (e.type === 'spoilt') { fx.sparks(e.x, e.y + .4, 22, 5, [2.1, 1.6, .6]); jolt = Math.max(jolt, .08); }
      else if (e.type === 'coinkick') fx.sparks(e.x, e.y + .1, 10, 3, [1.8, 1.3, .4]);
      else if (e.type === 'bailiff') { if (e.st === 'back') ticket = 0; else if (e.st === 'come' || e.st === 'gone') { fx.puff(e.x, e.y + .4, -.4, 14, [.20, .18, .17], { v: 2, up: .8, size: .3, life: .8, a: .35 }); jolt = Math.max(jolt, .06); } }
    }
    sealed = G.due?.seals || 0;
    return jolt;
  }
  // A count: splinters of the clock and a few feathers fly off him, away from Klapper, and the button he loses with them.
  function struck(G, hp) {
    const b = G.due, gy = G.L.DUE.arena.y, away = -b.d; hitT = 0;
    for (let i = 0; i < 16; i++) { const a = Math.sin(i * 12.9) * .5 + .5, k = Math.sin(i * 7.7) * .5 + .5; falls.push({ kind: i < 10 ? 'chip' : 'feather', x: b.x, y: gy + 1.1 + a * .9, vx: away * (1.5 + k * 4.5) + (a - .5) * 3, vy: 1.5 + a * 5, t: 0, floor: gy + .05, i }); }
    if (hp >= 0 && hp < 3) falls.push({ kind: 'button', x: b.x + b.d * .4, y: gy + BUTTONS[hp], vx: b.d * 1.6, vy: 6, t: 0, floor: gy + .14, i: hp });
  }

  // ---- little things
  const model = (c, n, p, h, q, col = TINT, em = EM, sink = c.add) => A.has(n) && (sink(A.ids[n], [...p, 10, ...q, h, h, h, 0, ...col, em]), true);
  const box = (sink, p, s, col, mat, q = ID, bev = .03, em = 0) => sink(BOX, [...p, mat, ...q, ...s, bev, ...col, em]);
  const ball = (sink, p, d, col, mat = 5, em = 1, q = ID) => sink(SPH, [...p, mat, ...q, ...(Array.isArray(d) ? d : [d, d, d]), 0, ...col, em]);
  const rod = (sink, a, b, d0, d1, col, mat, em = 0) => { const d = V.sub(b, a), l = V.len(d) || .01; sink(CYL, [...V.mul(V.add(a, b), .5), mat, ...Q.fromY(V.mul(d, 1 / l)), d0, l, d0, d1 / d0, ...col, em]); };
  // The seal: the painted one on a round slip, or red wax on cream paper while the picture is missing.
  function sealMesh(R, t) {
    if (seal && seal.R === R) return t > seal.t ? seal.id : undefined; // the lists of this picture have no room for a mesh made during it
    if (!R?.addModel || !A.plane?.seal || typeof document === 'undefined') return undefined;
    const can = document.createElement('canvas'); can.width = can.height = 256; const g = can.getContext('2d'); g.fillStyle = '#efe4c4'; g.fillRect(0, 0, 256, 256); g.drawImage(A.plane.seal, 0, 0, 256, 256);
    const N = 22, pos = [0, 0, 0], nor = [0, 0, 1], uv = [.5, .5], ix = [];
    for (let i = 0; i < N; i++) { const a = i / N * TAU; pos.push(Math.cos(a) / 2, Math.sin(a) / 2, 0); nor.push(0, 0, 1); uv.push(.5 + Math.cos(a) / 2, .5 - Math.sin(a) / 2); ix.push(0, 1 + i, 1 + (i + 1) % N); }
    seal = { R, t, id: R.addModel('bailiff-seal', { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uv), index: new Uint32Array(ix), images: {}, bitmaps: { base: can }, missing: false }) };
  }
  function drawSeal(c, p, d, turn = 0) {
    const id = sealMesh(c.R, c.t), q = ROLL(turn);
    if (id !== undefined) return c.late(id, [...p, 10, ...q, d, d, d, 0, 1.25, 1.2, 1.15, .75]);
    box(c.late, [p[0], p[1], p[2] - .02], [d * .9, d * .9, .02], PALE, 8, q, .01, .35); ball(c.late, p, [d * .72, d * .72, .06], [.95, .05, .03], 8, .5);
  }
  // Three stars going round his head, real five-pointed ones.
  function starMesh(R, t) {
    if (star && star.R === R) return t > star.t ? star.id : undefined;
    if (!R?.addModel || typeof document === 'undefined') return undefined;
    const can = document.createElement('canvas'); can.width = can.height = 8; const g = can.getContext('2d'); g.fillStyle = '#ffd438'; g.fillRect(0, 0, 8, 8);
    const pos = [0, 0, 0], nor = [0, 0, 1], uv = [.5, .5], ix = [];
    for (let i = 0; i < 10; i++) { const a = PI / 2 + i / 10 * TAU, r = i % 2 ? .22 : .5; pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); nor.push(0, 0, 1); uv.push(.5, .5); ix.push(0, 1 + i, 1 + (i + 1) % 10); }
    star = { R, t, id: R.addModel('bailiff-star', { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uv), index: new Uint32Array(ix), images: {}, bitmaps: { base: can }, missing: false }) };
  }
  function stars(c, p, r) {
    const id = starMesh(c.R, c.t);
    for (let i = 0; i < 3; i++) {
      const a = c.t * 4.6 + i * TAU / 3, s = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * .17, p[2] + Math.sin(a) * r * .4], q = ROLL(c.t * 5 + i), d = .5 + .08 * Math.sin(a);
      if (id !== undefined) c.late(id, [...s, 10, ...q, d, d, d, 0, 1.3, 1.15, .7, 1.5]); else for (let j = 0; j < 3; j++) box(c.late, s, [d, d * .16, .04], [1, .8, .15], 5, ROLL(j * PI / 3 + c.t * 5), .01, 2.5);
      c.P.push(...s, .55, .16, .11, .02, 0);
    }
  }

  // Sound made to be seen: rings that widen and thin out.
  function ringOut(c, p, d, far, phase, col) { for (let i = 0; i < 3; i++) { const u = (phase + i / 3) % 1, r = (d + u * (far - d)) / 2, th = .09 * (1 - u) + .015; for (const e of [-1, 1]) for (let j = -2; j <= 2; j++) { const a = j * .27; box(c.late, [p[0] + e * r * Math.cos(a), p[1] + r * Math.sin(a), p[2]], [th, r * .29, th], col, 5, ROLL(e * a), .01, 2.2 * (1 - u * .6)); } } }

  // ---- the bars: striped barriers, exactly where the solids are
  function bars(G, c) {
    const b = G.due, up = b?.act === 'come' && b.st === 'fight' ? ease(clamp(b.at / .35)) : 1;
    for (const o of G.solids) {
      if (!o.due || o.off || !c.near((o.x0 + o.x1) / 2, o.y0 + 2)) continue;
      const x = (o.x0 + o.x1) / 2, w = o.x1 - o.x0, h = (o.y1 - o.y0) * up, n = 12, seg = (o.y1 - o.y0) / n;
      for (let i = 0; i < n && i * seg < h - .01; i++) { const y0 = o.y0 + i * seg, sy = Math.min(seg, o.y0 + h - y0); box(c.add, [x, y0 + sy / 2, -.1], [w * .82, sy, .34], i % 2 ? [.95, .88, .70] : [.92, .06, .03], 8, ID, .05, .34); }
      box(c.add, [x, o.y0 + .14, -.1], [w * 1.5, .28, .7], IRON, 4, ID, .08); box(c.add, [x, o.y0 + h + .08, -.1], [w * 1.15, .18, .55], IRON, 4, ID, .06); ball(c.late, [x, o.y0 + h + .3, -.1], .3, [1, .35, .1], 5, 2.5 + Math.sin(c.t * 5 + x)); c.P.push(x, o.y0 + h + .3, .2, .9, .14, .04, .01, 0);
    }
  }

  // ---- where he comes down: an X painted flat on the floor inside a ring DUE.stamp.reach to each side, the stamp's shadow on it
  function cross(c, x, y, hot) {
    const r = DUE.stamp.reach, dz = 1.05, B = .06, ph = .8 + .2 * Math.sin(c.t * 14), col = [1, .05, .03], em = (.5 + .7 * hot) * ph, k = .68;
    c.late(TOR, [x, y + .035, .05, 5, ...ID, r / (.5 + B), .75, dz / (.5 + B), B, ...col, em]);
    for (const s of [-1, 1]) box(c.late, [x, y + .04, .05], [2 * k * Math.hypot(r, dz), .05, .2], col, 5, YAW(s * Math.atan2(dz, r)), .01, em);
    const g = .3 + .7 * hot; ball(c.late, [x, y + .012, .05], [2 * r * .86 * g, .02, 1.5 * g], [.004, .002, .004], 5, 0);
  }

  // ---- his tools
  // The stamp, as tall as himself; its origin is the middle of the printing face.
  function stamp(c, x, y, roll = 0, dead = false) {
    const q = ROLL(roll);
    if (model(c, 'duestamp', [x, y, Z], 2.2, Q.mul(q, FRONT), dead ? DEAD : [2.5, 2.15, 1.8], dead ? .02 : .16)) { const k = V.add([x, y, Z], Q.rot(q, [0, .58, .48])); if (!dead) box(c.late, k, [.82, .09, .03], [.95, .06, .03], 5, q, .01, 1.6); return; }
    const at = p => V.add([x, y, Z], Q.rot(q, p));
    box(c.add, at([0, .26, 0]), [1.2, .46, .9], FRAME, 6, q, .06); box(c.add, at([0, .03, 0]), [1.24, .08, .92], [.8, .05, .03], 8, q, .01, .4);
    c.add(CYL, [...at([0, .62, 0]), 4, ...q, .5, .24, .5, 1, ...BRASS, .2]); c.add(CYL, [...at([0, 1.25, 0]), 6, ...q, .3, 1.05, .3, 1.5, .3, .17, .08, .1]); ball(c.add, at([0, 1.87, 0]), .66, [.34, .19, .09], 6, .1);
  }
  // The magnet: a horseshoe held broadside to the camera; `p` is its mouth, `turn` where the two ends point (PI / 2: right).
  function magnet(c, p, turn, dead = false, h = 2) {
    const r = ROLL(turn), o = V.add(p, Q.rot(r, [.085 * h, 0, 0]));
    if (model(c, 'magnet', o, h, r, dead ? [1, 1.05, 1.1] : [3.4, 2.4, 2.2], dead ? .04 : .4)) return;
    const at = v => V.add(p, Q.rot(r, V.mul(v, h))), col = dead ? [.3, .2, .2] : [.95, .05, .03];
    box(c.add, at([0, .56, 0]), [.62 * h, .2 * h, .18 * h], col, 8, r, .06, dead ? 0 : .5);
    for (const s of [-1, 1]) { box(c.add, at([s * .22, .32, 0]), [.18 * h, .4 * h, .18 * h], col, 8, r, .03, dead ? 0 : .5); box(c.add, at([s * .22, .06, 0]), [.2 * h, .14 * h, .2 * h], [.9, .93, 1], 4, r, .02, .45); }
  }
  function arms(c, root, sq, hands) {
    hands.forEach((h, i) => { const s = i ? 1 : -1, sh = root.at([.04, 1.12 * sq, s * .23]), mid = [(sh[0] + h[0]) / 2, (sh[1] + h[1]) / 2 - .14, (sh[2] + h[2]) / 2 + .05]; rod(c.add, sh, mid, .2, .16, COAT, 13, .12); rod(c.add, mid, h, .16, .12, COAT, 13, .12); ball(c.add, h, .16, SKIN, 3, .25); });
  }

  // ---- the coins the magnet round is fought over: gold pieces standing tilted, a red paper seal stuck across each
  function coin(c, x, y, z, roll, dead) {
    const q = Q.mul(ROLL(roll), Q.mul(YAW(.3), PITCH(PI / 2))), gold = dead ? [.24, .2, .13] : [1, .66, .09], em = dead ? 0 : .3, at = v => V.add([x, y, z], Q.rot(Q.mul(ROLL(roll), YAW(.3)), v));
    c.add(CYL, [x, y, z, 4, ...q, .82, .13, .82, 1, ...V.mul(gold, .8), em * .7]);
    c.add(TOR, [...at([0, 0, .07]), 4, ...q, .74, .5, .74, .11, ...gold, em]); c.add(TOR, [...at([0, 0, .08]), 4, ...q, .42, .3, .42, .07, ...gold, em]);
  }
  function band(c, x, y, z, roll) {
    const q = ROLL(roll - .7);
    box(c.late, [x, y, z], [.92, .14, .02], [.75, .035, .02], 8, q, .006, .2);
    ball(c.late, [x, y, z + .02], [.24, .24, .05], [.55, .015, .012], 8, .2); ball(c.late, [x, y, z + .05], [.1, .1, .03], [.75, .05, .03], 8, .25);
  }
  function coins(G, c, b, gy) {
    for (const [i, o] of b.coins.entries()) {
      if (o.st === 'off') continue;
      const going = o.st === 'go', x = going ? o.at : o.x; if (!c.near(x, gy)) continue;
      const roll = going ? -o.at * 3.2 : i % 2 ? -.28 : .3, cz = mix(.05, -1.5, clamp((1.7 - Math.abs(x - b.x)) / .5));
      coin(c, x, gy + .43, cz, roll, false); band(c, x, gy + .42, cz + .19, roll);
      if (going) for (let j = 1; j < 5; j++) c.P.push(x - Math.sign(o.v || 1) * j * .3, gy + .35, .2, .3 - j * .04, .3, .22, .06, 0);
      else { const k = Math.max(0, Math.sin(c.t * 2.2 + o.x)) ** 8; if (k > .05) c.P.push(x + .24, gy + .7, .5, .2 * k, .6 * k, .5 * k, .2 * k, 0); }
    }
  }

  // ---- the clock on his neck: dial, door, cuckoo
  function head(c, rig, open, b, look) {
    const real = model(c, 'bailiffhead', rig.p, HEAD, Q.mul(rig.q, FRONT), look.head, look.hem);
    if (!real) {
      rig.part(BOX, [0, .34, 0], [.56, .66, .74], V.mul([.22, .12, .065], look.head[0] / 2), 6, null, .05, look.hem); for (const s of [-1, 1]) rig.part(BOX, [0, .76, s * .24], [.72, .09, .62], [.14, .075, .045], 6, PITCH(s * .65), .02, .1); rig.part(BOX, [.29, (Y0 + Y1) / 2, 0], [.02, .2, .5], INK, 0, null, .01);
    }
    // the dial: pale, with two hands, so that he reads as a clock across the whole tower
    const spin = b.act === 'breath' ? b.at * 9 : c.t * .35, dy = .19;
    rig.part(CYL, [.335, dy, 0], [.34, .03, .34], PALE, 8, ROLL(PI / 2), 1, look.dial); rig.part(TOR, [.35, dy, 0], [.37, .05, .37], BRASS, 4, ROLL(PI / 2), .05, .35);
    for (const [a, l] of [[spin, .14], [spin / 12 + 2.1, .1]]) rig.part(BOX, [.36, dy + Math.cos(a) * l / 2, Math.sin(a) * l / 2], [.012, l, .03], INK, 0, PITCH(a), .005);
    // the door, or what is behind it
    const ym = (Y0 + Y1) / 2, hh = Y1 - Y0, ring = clank < .25 ? 1 - clank / .25 : 0;
    rig.part(BOX, [DX - .06, ym, 0], [.05, hh + .1, HW * 2 + .1], FRAME, 6, null, .015, .08);
    if (open > .02) rig.part(BOX, [DX - .03, ym, 0], [.02, hh - .01, HW * 2 - .02], [.7, .2, .04], 5, null, .005, (.6 + .1 * Math.sin(c.t * 13)) * open);
    // two leaves, each hung at its outer edge: shut they close the hole, open they stand out wide like ears
    for (const s of [-1, 1]) {
      const th = open * 1.9, long = HW * (1 + .4 * open), tall = hh * (1 + .2 * open), dir = [Math.sin(th), 0, -s * Math.cos(th)], at = [DX + dir[0] * long / 2, ym, s * HW + dir[2] * long / 2], q = YAW(-s * th);
      rig.part(BOX, at, [.055, tall, long - .012], BRONZE, 4, q, .045, .07 + .16 * open + ring * 2.5);
      for (const u of [-.3, .3]) rig.part(BOX, V.add(at, Q.rot(q, [.03, u * tall, 0])), [.014, .035, long - .06], FRAME, 6, q, .004);
      if (open < .5) rig.ball([DX + .04, ym, s * .045], .06, INK, 0);
    }
  }
  // The cuckoo: thrown far out on its spring while he is open, twice life size and wobbling.
  function cuckooOut(c, hr, d, k) {
    const sill = hr.at([DX, (Y0 + Y1) / 2, 0]), end = [sill[0] + d * (1.15 + Math.sin(c.t * 7) * .14) * k, sill[1] - .05 * k + Math.sin(c.t * 9.3) * .2, sill[2] + .55 * k];
    const at = u => { const w = V.mix(sill, end, u); w[1] += Math.sin(u * PI) * .3 + Math.sin(u * 9 + c.t * 11) * .035; return w; };
    let was = sill;
    for (let i = 1; i <= 9; i++) { const w = at(i / 9), dir = V.sub(w, was); rod(c.late, was, w, .035, .035, [.4, .38, .36], 4, .2); c.late(TOR, [...w, 4, ...ROLL(Math.atan2(-dir[0], dir[1])), .2, .2, .2, .09, .62, .6, .55, .25]); was = w; }
    const h = 1.3 * k, q = Q.mul(ROLL(-d * .3 + Math.sin(c.t * 6) * .22), YAW(d * (PI / 2 - .5))), origin = V.sub(end, Q.rot(q, [-.06 * h, 0, -.17 * h]));
    if (!model(c, 'cuckoo', origin, h, q, [3.8, 2.2, 1.3], .6, c.late)) {
      const body = V.add(end, Q.rot(q, [0, .55 * h, 0]));
      ball(c.late, body, .45 * h, [.62, .34, .15], 6, .6); ball(c.late, V.add(body, Q.rot(q, [0, .2 * h, .18 * h])), .3 * h, [.68, .4, .18], 6, .6); box(c.late, V.add(body, Q.rot(q, [0, .2 * h, .4 * h])), [.09, .1, .22], [1, .72, .15], 4, q, .02, 1);
    }
  }
  // Beaten: it looks out of its door and calls the hour.
  function cuckooWon(c, hr, open) {
    const ym = (Y0 + Y1) / 2, a = -1.25 + Math.max(0, Math.sin(c.t * 11)) * .25, s = 1.05 * (.35 + .65 * ease(clamp(open * 1.6))), q = ROLL(a), foot = [DX - .02, ym - .06, 0], origin = V.sub(foot, Q.rot(q, [-.17 * s, 0, .06 * s]));
    if (!model(c, 'cuckoo', hr.at(origin), s, Q.mul(hr.q, Q.mul(q, FRONT)), [3.6, 2.0, 1.2], .35, c.late)) { const tip = V.add(foot, Q.rot(q, [0, s * .75, 0])); hr.ball(tip, .27, [.55, .3, .14], 6, .3); hr.part(BOX, V.add(tip, Q.rot(q, [.23, .14, 0])), [.14, .06, .08], [1, .7, .15], 4, q, .02, .6); }
  }

  // ---- the coat and what is under it
  function coat(c, root, sq, swell, look) {
    const w = 1 + .62 * swell;
    if (A.has('bailiff')) c.add(A.ids.bailiff, [...root.p, 10, ...Q.mul(root.q, FRONT), BODY * w, BODY * sq, BODY * w, 0, ...look.coat, look.em]);
    else {
      const tone = look.coat[0] / 2;
      root.part(CYL, [0, .65 * sq, 0], [.92 * w, .78 * sq, .92 * w], V.mul([.09, .12, .085], tone), 13, null, .45, look.em);
      for (const s of [-1, 1]) { root.seg([0, .02, s * .17], [0, .34 * sq, s * .15], .11, .11, SKIN, 3, .1); root.part(BOX, [.08, .09, s * .2], [.38, .18, .2], [.07, .045, .03], 6, null, .07, .1); root.seg([0, 1.08 * sq, s * .24], [.02, .62 * sq, s * .42], .2, .16, COAT, 13, .12); }
    }
  }
  // Three big brass buttons down his front: what is left of him. One flies off with every count.
  function buttons(c, root, sq, swell, hp) {
    for (let i = 0; i < Math.min(3, hp); i++) { const w = root.at([.43 + .32 * swell - .03 * Math.abs(i - 1), BUTTONS[i] * sq, 0]); const z = w[2] + .1 + .55 * swell; ball(c.add, [w[0], w[1], z], .27, [1, .72, .2], 4, .6); ball(c.late, [w[0], w[1], z + .14], [.09, .09, .03], [.5, .3, .08], 4, .5); }
  }
  // Sitting where it threw him: two thin legs stretched out on the floor, the shoes turned up.
  function legs(c, x, gy, z, d) {
    for (const s of [-1, 1]) { const hip = [x, gy + .3, z + s * .2], foot = [x + d * (1.05 + s * .08), gy + .13, z + .3 + s * .24]; rod(c.add, hip, foot, .24, .17, [.2, .15, .1], 13, .35); box(c.add, [foot[0] + d * .06, foot[1] + .14, foot[2]], [.2, .42, .24], [.13, .075, .04], 6, ROLL(-d * (.2 + s * .12)), .08, .3); ball(c.add, [foot[0] + d * .17, foot[1] + .2, foot[2] + .08], .09, BRASS, 4, .6); }
  }

  // ---- what he does, act by act
  function him(G, c, b) {
    const gy = G.L.DUE.arena.y, t = c.t, d = b.d, f = face ?? d, k = (f + 1) / 2, act = b.st === 'fight' ? b.act : b.st, round = roundOf(b), open = doorOf(b), p = G.p;
    // open: down on the floor, the same in every round, whatever it was that failed him
    const down = act === 'open' ? clamp(b.at * 30) : 0, flash = hitT < .12, look = flash ? LOOK.flash : down ? LOOK.open : LOOK.shut;
    let x = b.x, y = gy + (b.y || 0), z = Z, sq = 1, lean = 0, swell = 0, pitch = 0, tilt = 0, headYaw = mix(-PI + .95, -.95, k), yaw = mix(-PI + .55, -.55, k), shake = 0;
    if (act === 'come') { const u = clamp(b.at / DUE.come), up = ease(clamp(u / .5)), over = clamp((u - .5) / .5); z = mix(-3.4, Z, ease(over)); y = u < .5 ? gy - 2.3 + up * 3.6 : gy + 1.3 * (1 - over * over) + Math.sin(over * PI) * .5; lean = Math.sin(u * PI) * .35; }
    else if (act === 'walk') { y += Math.abs(Math.sin(x * 4.2)) * .09; lean = .09; tilt = Math.sin(x * 4.2) * .07; }
    else if (act === 'mark') { const crouch = DUE.stamp.mark * .45; x -= d * BACK * ease(clamp((b.at - crouch) / (DUE.stamp.mark - crouch))); if (b.at < crouch) sq = 1 - .24 * Math.sin(clamp(b.at / crouch) * PI / 2); else lean = .12 + .2 * clamp((b.at - crouch) / (DUE.stamp.mark - crouch)); }
    else if (act === 'stuck') { const tug = Math.sin(t * 15); sq = .9 + .05 * Math.max(0, tug); lean = .2 - .16 * Math.max(0, tug); shake = tug * .05; pitch = -.1; x -= d * BACK; }
    else if (act === 'warm' || act === 'pull') { lean = act === 'pull' ? -.08 : -.02; shake = act === 'pull' ? Math.sin(t * 43) * .025 : 0; y += act === 'pull' ? Math.abs(Math.sin(t * 29)) * .02 : 0; }
    else if (act === 'breath') { const u = clamp(b.at / DUE.call.breath); swell = ease(u); lean = -.14 * u; shake = Math.sin(t * 37) * .018 * u; }
    else if (act === 'shout') { const u = clamp(1 - b.at / .6); swell = .5 * u * u; lean = .22 * u; }
    else if (act === 'open') {
      if (b.why === 'stamp') x -= d * BACK;
      const stir = b.at > DUE.open[b.why] - .45 ? Math.sin(t * 30) * .05 : 0; // he is about to get up
      y -= .48 * down; sq = 1 - .22 * down; lean = -.3 * down; tilt = Math.sin(t * 3.4) * .06 + stir; shake = stir; headYaw = mix(-PI + 1.4, -1.4, k); pitch = -.06;
    } else if (act === 'won') { const u = ease(clamp((b.at - 1.2) / .7)); sq = 1 - .8 * u; y -= u * .1; }
    else if (act === 'lost') { const u = clamp((b.at - 1.2) / .8); lean = .28 * Math.sin(clamp(b.at / .5) * PI); z = mix(Z, -3.4, ease(u)); y = gy + Math.sin(u * PI) * 1.6 - (u > .75 ? (u - .75) * 8 : 0); }
    else if (act === 'rest') { y += Math.sin(t * 2.2) * .012; }
    // the count goes through him: thrown back, off his feet for a moment
    if (hitT < .4) { const u = Math.sin(hitT / .4 * PI); lean -= .6 * u; y += .28 * u; x -= d * .3 * u; }
    // while he breathes in he looks up to the bell, again and again
    let glance = 0;
    if (act === 'breath') { const u = (b.at / 1.25) % 1; glance = ease(clamp(Math.min(u / .18, (.72 - u) / .18))); const bx = G.L.MARKS.bell.x; headYaw = mix(headYaw, bx > x ? -.75 : -PI + .75, glance); pitch = .5 * glance; }
    if (clank < .3) { pitch += Math.sin(clank / .3 * PI) * .22; }
    x += shake;
    const roll = ROLL(-d * lean + tilt), root = new Rig(c.add, [x, y, z], Q.mul(roll, YAW(yaw)), 1, .12);
    coat(c, root, sq, swell, look); buttons(c, root, sq, b.act === 'breath' ? swell : 0, b.hp);
    if (down) legs(c, x, gy, z, d);
    // the collar and the chest swell for the whole breath: a barrel of a chest and two collar points standing out
    if (swell > .02 && b.act === 'breath') {
      root.ball([.04, .86 * sq, 0], .5 + .66 * swell, COAT, 13, .2);
      for (const e of [-1, 1]) root.part(BOX, [.12, 1.3 * sq, e * (.26 + .34 * swell)], [.26, .09, .2 + .3 * swell], [.5, .46, .36], 6, ROLL(0), .03, .25);
    }
    // his head lolls while he sits
    const tip = down * d * (.14 + Math.sin(t * 4.2) * .09);
    const hr = new Rig(c.add, root.at([0, NECK * sq * (1 + .1 * swell), 0]), Q.mul(ROLL(tip), Q.mul(roll, Q.mul(YAW(headYaw), ROLL(pitch)))), HEAD, .12);
    head(c, hr, open, b, look);
    if (act === 'open') { stars(c, hr.at([0, 1.15, 0]), .72); cuckooOut(c, hr, d, ease(clamp(b.at * 14))); }
    else if (act === 'won' && open > .02) cuckooWon(c, hr, open);
    // steam out of the clock while he draws breath
    if (act === 'breath') for (let i = 0; i < 8; i++) { const u = (t * (.9 + .5 * swell) + i / 8) % 1, s = i % 2 ? 1 : -1; c.P.push(x + s * (.5 + u * (.7 + .5 * swell)) + Math.sin(i * 5 + t * 6) * .12 * u, y + 1.7 + u * u * 1.1 + Math.sin(i * 3 + t * 8) * .14 * u, z + .5, .14 + u * .45 * (.5 + swell), .45, .47, .52, .24 * (1 - u) * (.4 + .6 * swell)); }
    // the tools
    const hand = (o, s) => [o[0], o[1], z + s * .34];
    // the magnet in his two hands, held out in front of him, its mouth to where he pulls from
    const hold = mouth => { magnet(c, mouth, d * PI / 2); arms(c, root, sq, [hand([mouth[0] - d * 1.12, mouth[1] - .12], -1), hand([mouth[0] - d * .72, mouth[1] - .5], 1)]); };
    if (act === 'walk' || act === 'rest' || act === 'come' && b.at > DUE.come * .5) {
      if (round === 'stamp') { const bob = act === 'walk' ? .16 + Math.abs(Math.sin(x * 4.2)) * .12 : 0, sx = x + d * 1.05, sy = act === 'come' ? y + .1 : gy + bob; stamp(c, sx, sy, act === 'walk' ? -d * .09 : 0); arms(c, root, sq, [hand([sx - d * .12, sy + 1.05], -1), hand([sx - d * .12, sy + .95], 1)]); }
      else if (round === 'magnet') hold([x + d * 1.95, y + .78, z + .55]);
    } else if (act === 'mark') {
      const crouch = DUE.stamp.mark * .45, u = clamp((b.at - crouch) / (DUE.stamp.mark - crouch)), sx = x + d * mix(1.05, OFF + BACK, ease(u)), /* at his hands all the way */ sy = b.at < crouch ? gy + .55 * ease(clamp(b.at / crouch)) : mix(gy + .55, gy + (b.y || 0) * .9, ease(clamp(u * 4)));
      stamp(c, sx, sy, -d * .14 * Math.sin(u * PI)); arms(c, root, sq, [hand([sx - d * .15, sy + 1.05], -1), hand([sx - d * .15, sy + .92], 1)]);
    } else if (act === 'stuck') {
      const sx = b.mark + d * OFF, sy = gy - .1; stamp(c, sx, sy, Math.sin(t * 15) * .035); arms(c, root, sq, [hand([sx - d * .2, sy + 1.12 + Math.max(0, Math.sin(t * 15)) * .06], -1), hand([sx - d * .2, sy + .98], 1)]);
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) box(c.late, [sx + s * (.85 + i * .22), gy + .12 + i * .1, -.3], [.06, .24, .04], [1, .85, .55], 5, ROLL(-s * (.6 + i * .2)), .01, 1.2 + Math.sin(t * 15) * .8);
    } else if (act === 'warm' || act === 'pull') {
      const mouth = [x + d * 1.95, y + .82, z + .55], crank = t * (act === 'warm' ? 7 + b.at * 22 : 24);
      magnet(c, mouth, d * PI / 2);
      const hub = [mouth[0] - d * 1.05, mouth[1] + .72, z + .62], knob = [hub[0] + Math.cos(crank) * .24, hub[1] + Math.sin(crank) * .24, hub[2] + .08];
      rod(c.add, hub, knob, .09, .09, BRASS, 4, .3); ball(c.add, knob, .17, [.55, .27, .12], 6, .3); c.add(TOR, [...hub, 4, ...PITCH(PI / 2), .55, .55, .55, .05, ...BRASS, .3]);
      arms(c, root, sq, [hand([mouth[0] - d * 1.12, mouth[1] - .15], -1), knob]);
      pull(c, b, p, mouth, act === 'pull' ? 1 : .25 * clamp(b.at / DUE.magnet.warm));
    } else if (act === 'open') {
      // his hands on the floor beside him, one behind to hold him up
      arms(c, root, sq, [hand([x - d * .85, gy + .16], -1), hand([x + d * .5, gy + .42], 1)]);
      // and what failed him lies ahead of his feet
      if (b.why === 'stamp') stamp(c, (b.mark ?? b.x) + d * (OFF + .85), gy - .1, -d * .16, true);
      else if (b.why === 'magnet') {
        const mouth = [x + d * 2.1, gy + .62, z + .5]; magnet(c, mouth, d * (PI / 2 - .24), true);
        coin(c, mouth[0], mouth[1] - .12, mouth[2] + .06, d * .5, false); band(c, mouth[0], mouth[1] - .13, mouth[2] + .24, d * .5);
        for (let i = 0; i < 16; i++) { const u = (t * .7 + i / 16) % 1; c.P.push(mouth[0] + Math.sin(i * 5 + t) * .2 * u, mouth[1] + .2 + u * 1.7, mouth[2] + .2, .18 + u * .6, .045, .042, .046, .5 * (1 - u)); }
      } else ringOut(c, [G.L.MARKS.bell.x, 29.4, .8], 1.8, 5, t * 1.6, [1, .8, .35]);
    } else if (act === 'won') { /* nothing left to hold */ }
    else if (act === 'lost') { if (b.at < 1.2) { const w = root.at([.55, 1.0, -.3]); box(c.late, [w[0], w[1], z + .55], [.34, .44, .03], PALE, 8, ROLL(Math.sin(t * 3) * .1), .02, .45); drawSeal(c, [w[0], w[1] - .02, z + .6], .24); } }
    // the light on him: cold from behind while he is shut; warm and full on his face while he sits open
    c.lights.push({ x: x - d * .5, y: gy + 2.4, z: z - 1.0, r: 3.8, c: down ? [.6, .5, .45] : [.45, .85, 2.1], keep: true });
    c.lights.push(down ? { x: x + d * .2, y: gy + 1.8, z: z + 1.4, r: 3.8, c: [4.2, 2.9, 1.4], keep: true } : { x: x + d * .6, y: gy + 1.6, z: z + 2.0, r: 3.2, c: [.45, .48, .62], keep: true });
    if (down) c.P.push(x - d * .1, gy + 1.15, z - .6, 3.4, .12 * down, .085 * down, .03 * down, 0);
    if (flash) { c.P.push(x, y + 1.15, z + .6, 2.2, .28, .28, .26, 0); c.P.push(x, y + 1.15, z + .6, 1.0, .5, .5, .46, 0); }
    c.late(SPH, [x, gy + .015, z, 5, ...ID, 1.5 - clamp((b.y || 0) / 3) * .6, .02, .9, 0, .002, .002, .004, 0]); // his shadow
    // while he breathes in the bell shivers: a glint runs over it and dust comes down from the beam
    if (act === 'breath') shiver(G, c, gy, clamp(b.at / 1.0));
    // the shout: rings out of the clock, and the wave along the ground at both sides of him
    if (act === 'shout') {
      if (b.at < .9) { const w = hr.at([.4, .2, 0]); ringOut(c, [w[0], w[1], w[2] + .25], .5, 3, b.at * 2.2, [1, .88, .5]); }
      if (b.wave !== undefined) for (const s of [-1, 1]) wave(G, c, b.x + s * b.wave, s, gy);
    }
  }
  function shiver(G, c, gy, k) {
    const bx = G.L.MARKS.bell.x, u = (c.t * 1.3) % 1, gl = Math.sin(u * PI) * k, at = [bx - 1.1 + u * 1.7 + Math.sin(c.t * 34) * .05, 28.6 + u * 1.2, 1.7];
    for (const [w, h, a] of [[.55, .035, .5], [.035, .55, .5], [.3, .025, -.8], [.025, .3, -.8]]) if (gl > .15) box(c.late, at, [w * gl, h * gl, .02], [1, .92, .68], 5, ROLL(a), .004, 1.8);
    c.P.push(...at, .5 * gl, .3, .24, .13, 0);
    for (let i = 0; i < 22; i++) { const v = (c.t * (.55 + (i % 5) * .08) + i * .137) % 1, x = bx + Math.sin(i * 12.3) * 2.3 + Math.sin(c.t * 3 + i) * .06; c.P.push(x, 31.6 - v * v * (31.6 - gy - .1), .9, .055 + .025 * (i % 3), .5, .42, .3, .8 * k * (1 - v * .5)); }
  }
  // The call along the ground: its front stands exactly where it takes, as high as it takes.
  function wave(G, c, x, s, gy) {
    const A0 = G.L.DUE.arena, h = DUE.call.high; if (x < A0.x0 || x > A0.x1 || !c.near(x, gy)) return;
    // a curling crest: its foot leans into the way it goes, its top is the height one must clear
    [[0, .16, 1.0], [.05, .42, .96], [.14, .66, .86], [.3, .88, .74], [.52, .98, .6]].forEach(([back, high, wide], i) => { box(c.late, [x - s * back, gy + h * high - .07, .05], [.26, .17, .9 * wide], [1, .84, .42], 5, ROLL(s * (1.45 - i * .36)), .05, 3 - i * .3); });
    for (const [back, high, len] of [[.55, .5, .7], [.75, .2, 1.3]]) box(c.late, [x - s * (back + len / 2), gy + h * high, .1], [len, .035, .1], [1, .72, .30], 5, ID, .02, 1.2);
    c.P.push(x, gy + h * .55, .5, 1.5, .42, .28, .1, 0); for (let i = 0; i < 9; i++) { const u = (c.t * 2.6 + i / 9) % 1; c.P.push(x - s * (.3 + u * 2), gy + .1 + Math.abs(Math.sin(i * 7 + c.t * 9)) * .5 * u, .3, .22 + u * .35, .16, .15, .13, .55 * (1 - u)); }
  }
  // The pull: streaks from whoever stands there into the magnet's mouth, iron bits off his plates.
  function pull(c, b, p, tip, k) {
    const from = [p.x, p.y + .85, .15];
    for (let i = 0; i < 26; i++) {
      const u = (c.t * (.9 + k) + i / 26) % 1, spread = .2 + (1 - u) * 1.05, a = [mix(from[0], tip[0], u) + Math.sin(i * 7.3) * spread * .35, mix(from[1], tip[1], u) + Math.sin(i * 2.4) * spread, mix(from[2], tip[2], u)];
      const dir = V.sub(tip, a), l = V.len(dir) || 1, n = V.mul(dir, 1 / l);
      box(c.late, a, [(.45 + .7 * u) * (.4 + .6 * k), .085 * (.4 + .6 * k), .05], [.55, .82, 1.0], 5, ROLL(Math.atan2(n[1], n[0])), .02, (.9 + 1.1 * u) * k);
    }
    for (let i = 0; i < 4; i++) { const u = (c.t * 2.2 + i / 4) % 1, x = from[0] + Math.sign(tip[0] - from[0]) * (.2 + u * .9), y = from[1] - .15 + Math.sin(i * 2.7) * .25; box(c.late, [x, y, .35], [.11, .09, .03], [.8, .8, .86], 4, ROLL(c.t * 9 + i), .01, .9 * k); }
    c.P.push(tip[0], tip[1], tip[2] + .2, 1.3, .1 * k, .18 * k, .3 * k, 0);
  }

  // ---- what he does to Klapper: the seals, and the ticket of the one he puts back
  function onHim(G, c, b) {
    const p = G.p, f = p.f, px = c.px ?? p.x, py = c.py ?? p.y, n = b ? b.seals : 0, s = G.s;
    const where = [[px + f * .14, py + .80, .34], [px - f * .27, py + .98, .3], s.st === 'home' ? [s.x + f * .02, s.y + .2, .36] : [px, py + 1.3, .34]];
    for (let i = 0; i < Math.min(3, n); i++) { const pop = i === n - 1 ? 1 + 2.2 * clamp(1 - sealT / .28) : 1; drawSeal(c, where[i], .3 * pop, [-.2, .35, -.1][i]); box(c.late, [where[i][0] + .05, where[i][1] - .17, where[i][2] - .02], [.07, .2, .02], [.8, .05, .03], 8, ROLL(.3 - i * .25), .005, .4); }
    for (const o of falls) if (!o.kind) drawSeal(c, [o.x, o.y, .5], .34, o.t * 9);
    // Klapper in front of him: a rim of his own light, so that the two never run into one lump
    if (b) { c.lights.push({ x: px - f * .6, y: py + 1.6, z: -.45, r: 2.1, c: [.8, 1.0, 1.7], keep: true }); const near = clamp((1.8 - Math.abs(px - b.x)) / .7) * (b.st === 'fight' && b.act !== 'open' ? 1 : 0); if (near > 0) c.P.push(px, py + .95, -.45, 1.9, .015, .018, .035, .62 * near); }
    if (ticket < 4.5) { const y = py + .74 + Math.sin(c.t * 3) * .03, x = px + f * .2, q = ROLL(Math.sin(c.t * 2.1) * .18 - f * .15); rod(c.late, [px + f * .02, py + 1.0, .3], [x, y + .2, .38], .02, .02, PALE, 8, .4); box(c.late, [x, y, .38], [.34, .46, .02], PALE, 8, q, .02, .5); drawSeal(c, [x, y - .04, .42], .24, .3); box(c.late, [x, y + .15, .4], [.22, .035, .01], INK, 0, q, .005); }
  }

  // what a count knocked off him
  function debris(c) {
    for (const o of falls) {
      if (!o.kind) continue;
      if (o.kind === 'button') ball(c.late, [o.x, o.y, -.2], .25, [1, .76, .26], 4, 1.2);
      else if (o.kind === 'feather') box(c.late, [o.x + Math.sin(o.t * 14 + o.i) * .12, o.y, .1], [.26, .08, .02], [.95, .9, .78], 8, ROLL(Math.sin(o.t * 9 + o.i)), .02, .7);
      else box(c.late, [o.x, o.y, .1], [.34, .08, .06], [.42, .2, .06], 6, ROLL(o.t * 11 + o.i), .01, .45);
    }
  }
  function draw(G, c) {
    const b = G.due;
    if (!G.L.DUE) return;
    if (!b) { if (ticket < 4.5 || falls.length) { onHim(G, c, null); debris(c); } return; }
    const gy = G.L.DUE.arena.y;
    if (!c.near(b.x, gy) && !c.near(G.p.x, gy)) return;
    bars(G, c);
    if (b.st === 'fight' && b.act === 'mark') cross(c, b.mark, gy, clamp(b.at / DUE.stamp.mark));
    coins(G, c, b, gy);
    if (c.near(b.x, gy)) him(G, c, b);
    onHim(G, c, b); debris(c);
  }

  // ---- the arena's picture: as narrow as the round allows, both fighters and all that threatens in it; it changes slowly
  function need(G) {
    const b = G.due, p = G.p, fight = b.st === 'fight', round = roundOf(b), d = b.d, xs = [p.x - 1.5, p.x + 1.5, b.x - 1.8, b.x + 1.8];
    if (fight) {
      if (round === 'stamp') xs.push(b.x + d * 2.7); else if (round === 'magnet') xs.push(b.x + d * 2.6);
      if (b.act === 'mark') xs.push(b.mark - DUE.stamp.reach - .7, b.mark + DUE.stamp.reach + .7);
      if (b.act === 'breath') xs.push(G.L.MARKS.bell.x + 2);
    }
    const lo = Math.min(...xs), hi = Math.max(...xs), least = fight && b.act === 'come' ? 24 : 22;
    return { lo, hi, mid: (lo + hi) / 2, w: clamp(Math.max(least, hi - lo), ...WIDE) };
  }
  const middle = (A0, x, w) => w >= A0.x1 - A0.x0 + 1.6 ? (A0.x0 + A0.x1) / 2 : clamp(x, A0.x0 - .8 + w / 2, A0.x1 + .8 - w / 2);
  // a dead zone on width and middle, then an easing: no pumping when the two step to and fro
  function follow(dt, G) {
    if (!G.due || !G.L.DUE) { shot = null; return; }
    const A0 = G.L.DUE.arena, n = need(G);
    if (!shot) { const x = middle(A0, n.mid, n.w); shot = { w: n.w, x, wt: n.w, xt: x }; }
    if (n.w > shot.wt + .05 || n.w < shot.wt - 2) shot.wt = n.w;
    const half = shot.wt / 2;
    if (n.lo < shot.xt - half) shot.xt = n.lo + half;
    if (n.hi > shot.xt + half) shot.xt = n.hi - half;
    shot.xt = middle(A0, clamp(shot.xt, n.mid - 3, n.mid + 3), shot.wt);
    shot.w += (shot.wt - shot.w) * (1 - Math.exp(-dt * (shot.wt > shot.w ? 2.6 : .8))); shot.x += (shot.xt - shot.x) * (1 - Math.exp(-dt * 2.2));
  }
  function camera(G, asp) {
    const b = G.due, D = G.L.DUE, p = G.p; if (!b || !D) return null;
    const A0 = D.arena; if (p.y < A0.y - 1.5 || p.x < A0.x0 - 2 || p.x > A0.x1 + 2) return null;
    let s = shot; if (!s) { const n = need(G); s = { w: n.w, x: middle(A0, n.mid, n.w) }; }
    const z = s.w / asp;
    // whatever the easing lags behind, the two and the cross stay in (view.js holds these boxes)
    const must = [[Math.min(p.x - .8, b.x - 1.1), Math.max(p.x + .8, b.x + 1.1), A0.y, A0.y + 2.4]];
    if (b.st === 'fight' && b.act === 'mark') must.push([Math.min(must[0][0], b.mark - DUE.stamp.reach), Math.max(must[0][1], b.mark + DUE.stamp.reach), A0.y, A0.y + 2.4]);
    return { x: s.x, y: A0.y + z / 2 - Math.max(1.1, .1 * z + .05), z, must };
  }

  return {
    reset, update, events, draw, camera,
    hush: () => hushed, // the tower's own warm lamps step back while the two fight
    tug: G => { const b = G.due; return b?.st === 'fight' && b.act === 'pull' ? -Math.sign(b.x - G.p.x) * 3.6 : null; }, // Klapper's cloak streams to the magnet
    tremble: (G, t) => { const b = G.due; return b?.st === 'fight' && b.act === 'breath' ? Math.sin(t * 34) * .065 * clamp(b.at / 1.0) : 0; }, // and the bell shivers under his breath
  };
}
