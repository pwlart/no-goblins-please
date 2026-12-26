// Test strip for the renderer: 50 units of cemetery with whatever assets exist. Query: ?q=high|mid|low, ?t=seconds (still
// picture), ?bench (300 frames at 1920x1080, result in window.BENCH), ?profile (time per pass), ?nofg (no foreground),
// ?models=a,b (names to load that were missing when the bundle was built).
/* global __ASSETS__ */
import { V, Q } from './math.js';
import { createRenderer, LIGHTS, BOX, SPH, CYL, BELL, TOR } from './render/renderer.js';
import { loadModels, loadImage } from './render/glb.js';
import { createKit, COL } from './render/kit.js';
import { standIns } from './render/standin.js';

const qs = new URLSearchParams(location.search), canvas = document.getElementById('c'), info = document.getElementById('info'), have = __ASSETS__;
const BONE = [.78, .73, .60], DARK = [.015, .012, .01], RUST = [.5, .3, .2], EYE = [1, .55, .14], GAP = [19, 21.6];

function buildStrip(ids) {
  const k = createKit(5, ids), { put, rr, R } = k, flames = [], monks = [];
  for (const [a, b] of [[-16, GAP[0]], [GAP[1], 62]]) {
    k.paving(a, b, 0, -2.1, 3.1); put(BOX, (a + b) / 2, -3.2, .35, b - a - .1, 5.6, 5, V.mul(COL.stone, .55), 12);
    k.kerb(a, b, 0, -2.3, .42); put(BOX, (a + b) / 2, -.2, -7.3, b - a, .9, 9.6, COL.earth, 2, undefined, .2);
    k.grass(a, b, .2, -7, -2.6, (b - a) * 5, .3, .75); k.grass(a, b, 0, -2.05, -1.8, (b - a) * 1.5, .15, .35); k.grass(a, b, 0, 2.6, 3.0, (b - a) * 1.2, .14, .3);
    for (let x = a + .5; x < b - 5; x += rr(6, 11)) k.fence(x, x + rr(3, 5), .2, -4.2);
  }
  // Graves in two rows, some with candles, some overgrown.
  for (let x = -14; x < 60; x += rr(1.7, 3.1)) { if (x > GAP[0] - .6 && x < GAP[1] + .6) continue; const z = rr(-3.6, -2.9), s = rr(.95, 1.45), g = R(); if (!(g < .6 && k.model(g < .3 ? 'grave_a' : 'grave_b', x, .1, z, s * 1.35, rr(-.5, .5), rr(-.13, .13)))) k.grave(x, .1, z, s); if (R() < .4) k.ivy(x + rr(-.5, .5), .1, z + .25, .9, .8, 5); if (R() < .3) flames.push(...k.candles(x + rr(-.3, .3), .36, -2.3, 2 + R() * 2 | 0)); }
  for (let x = -15; x < 62; x += rr(2, 3.6)) k.grave(x, .2, rr(-9, -5.5), rr(1, 1.7));
  for (const [x, ry] of [[4, .35], [33, -.3], [52, .2]]) { // tombs that lean towards the path
    if (!k.model('mausoleum', x, .05, -4.6, 4.6, ry, rr(-.06, .06))) {
      const c = COL.warm; put(BOX, x, .3, -4.4, 3.6, .7, 2.4, c, 1); for (const e of [-1.3, 1.3]) { put(CYL, x + e, 1.9, -3.5, .5, 2.7, .5, c, 1, undefined, .85); put(BOX, x + e, 3.3, -3.5, .75, .3, .75, c, 1); } put(BOX, x, 2, -4.9, 2.9, 2.9, 1.4, V.mul(c, .6), 1);
      put(BOX, x, 1.6, -4.15, 1.1, 2, .12, [.012, .012, .014], 0); put(BOX, x, 3.7, -4.2, 3.7, .5, 2.3, c, 1); for (const e of [-1, 1]) put(BOX, x + e * .95, 4.35, -4.2, 2.25, .28, 2.4, c, 1, Q.axis(0, 0, 1, -e * .5)); put(BOX, x, 4.15, -4, 1.7, .8, 1.6, V.mul(c, .8), 1);
    }
    k.ivy(x - 1.7, .4, -3.3, 1, 2.8, 14); k.ivy(x + 1.6, 3.2, -3.1, 1.2, 1, 7); flames.push(...k.candles(x + .1, .72, -3.25, 3));
  }
  k.model('angel', 11.5, .1, -3.6, 3, .3); k.model('angel', 43, .1, -4, 3.4, -.4);
  for (const [x, z, s, l] of [[-3, -7, 1.7, .25], [14.5, -9, 1.5, -.2], [27, -7.5, 1.9, .3], [47, -8, 1.6, -.3], [58, -9, 1.7, .1]]) if (!k.model('tree', x, .1, z, 7.5 * s, rr(-.6, .6))) k.tree(x, .1, z, s, 5, l);
  // Something to stand on: a tomb and a wooden ledge; and low stones in front that throw long shadows over the wet floor.
  put(BOX, 25.6, .55, -.3, 2.9, 1.1, 1.8, COL.stone, 1, undefined, .1); put(BOX, 25.6, 1.2, -.3, 3.1, .22, 2.1, V.mul(COL.stone, 1.2), 1, undefined, .08); for (let i = 0; i < 3; i++) put(BOX, 24.7 + i * .95, .55, .63, .7, .62, .08, V.mul(COL.stone, .7), 1);
  for (let x = 29; x < 33; x += .5) put(BOX, x + .25, 2.5, 0, .46, .2, 1.7, k.tint(COL.wood, .3), 6, k.tilt(.02), .04); for (const x of [29.4, 32.6]) put(BOX, x, 1.2, -.6, .2, 2.5, .2, COL.wood, 6);
  for (const [x, s] of [[1.2, .5], [8, .62], [16, .55], [28, .6], [38, .5], [46, .65]]) k.grave(x, 0, 2.35, s, x % 3 / 3);
  // Middle distance: earth mounds with old stones, the procession walks on the second one.
  const hills = [[-6, -5, -20, 46, 8, 20], [34, -6, -24, 56, 11.5, 24], [80, -5, -21, 40, 9, 20]];
  for (const h of hills) { k.hill(...h); for (let i = 0; i < 34; i++) { const x = h[0] + rr(-.45, .45) * h[3], z = h[2] + rr(-.1, .42) * h[5], y = k.hillAt(h, x, z); if (y > -1 && z < -11) { if (R() < .12) k.tree(x, y, z, rr(.7, 1.1), 4, rr(-.3, .3)); else k.grave(x, y - .1, z, rr(.9, 1.6)); } } k.list.length; }
  for (let i = 0; i < 13; i++) monks.push(i * 1.5);
  const way = x => { const h = hills[1], z = h[2] + 7.5 - (x - 20) * .1; return [x, k.hillAt(h, x, z), z]; };
  // A dark bank of earth closes the picture below the path.
  for (const [a, b] of [[-16, GAP[0] - .3], [GAP[1] + .3, 62]]) for (let x = a; x < b; x += rr(1.6, 2.6)) { put(SPH, x, -1.15, rr(4, 4.4), 3.4, rr(1.5, 2), 1.7, V.mul(COL.earth, .6), 2, undefined, 0); }
  // In front of the lens. Low pieces and grass everywhere, tall ones rarely, so the hero is hidden for a moment only.
  if (!qs.has('nofg')) {
    for (let x = -14; x < 60; x += rr(1.1, 2)) { const z = rr(4.6, 6.6); k.tuft(x, -.35 + (z - 4.6) * .12, z, rr(.9, 1.5), [.045, .075, .03]); }
    for (const [x, z, s, kind] of [[-2.2, 6.2, 1.5, .9], [7.2, 5.2, 1.35, .2], [16.4, 6.8, 1.25, .8], [24, 5.6, 1.5, .3], [35, 6.4, 1.4, .95], [41.5, 5, 1.3, .1], [50, 6.2, 1.5, .85]]) k.grave(x, -1.1, z, s, kind);
    for (const [x, z, h, ry] of [[-5.2, 5.6, 4.8, .9], [12.2, 6, 3.2, -.7], [30, 5.8, 3.4, .8], [47, 6, 3.2, -.8]]) if (!k.model('angel', x, -1.1, z, h, ry)) { put(CYL, x, 1, z, .95, 8, .95, COL.stone, 1, k.tilt(.06), .9); k.ivy(x, .2, z + .5, .9, 3, 10); }
  }
  return { list: k.list, flames, monks, way };
}

// Kopflos' hero as a stand-in for the real one, with the modelled skull when it exists.
class Rig {
  constructor(sink, pos, q = [0, 0, 0, 1]) { this.k = sink; this.p = pos; this.q = q; }
  at(p) { return V.add(this.p, Q.rot(this.q, p)); }
  part(m, p, s, c, mat, q, bev = .04, em = 0) { const w = this.at(p), r = q ? Q.mul(this.q, q) : this.q; this.k(m, [...w, mat, ...r, ...s, bev, ...c, em]); }
  ball(p, d, c, mat, em) { this.part(SPH, p, Array.isArray(d) ? d : [d, d, d], c, mat, null, 0, em); }
  seg(a, b, d0, d1, c, mat) { const d = V.sub(b, a), l = V.len(d) || .01; this.part(CYL, V.mul(V.add(a, b), .5), [d0, l, d0], c, mat, Q.fromY(V.mul(d, 1 / l)), d1 / d0); }
  bone(a, b, w) { this.seg(a, b, w, w * .8, BONE, 3); this.ball(a, w * 1.5, BONE, 3); this.ball(b, w * 1.45, BONE, 3); }
}
function joint(a, b, l1, l2, bend) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, D = Math.min(L, l1 + l2 - .001), k = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)) * bend; return [a[0] + dx / L * k - dy / L * h, a[1] + dy / L * k + dx / L * h, (a[2] + b[2]) / 2]; }
function drawHero(rig, ph, air) {
  const s = 1, lean = .16, bob = air ? 0 : Math.abs(Math.sin(ph)) * .07, pel = [-.02, .52 + bob, 0], ch = [lean * .45, .9 + bob, 0], neck = [lean * .7, 1.1 + bob, 0];
  for (const z of [-1, 1]) { const a = ph + (z > 0 ? 0 : Math.PI), f = air ? (z > 0 ? [.22, .25, .13] : [-.22, .05, -.13]) : [Math.cos(a) * .36, Math.max(0, Math.sin(a)) * .27 + .05, z * .13], hip = [pel[0], pel[1], z * .1], n = joint(hip, f, .27, .27, 1); rig.bone(hip, n, .085); rig.bone(n, f, .075); rig.part(BOX, [f[0] + .06, f[1] - .01, f[2]], [.26, .13, .15], [.22, .13, .08], 6, null, .05); }
  rig.part(BOX, pel, [.2, .13, .3], BONE, 3, null, .06); for (let i = 0; i < 4; i++) rig.part(BOX, [pel[0] + (neck[0] - pel[0]) * (i + .7) / 4.4, pel[1] + .13 * (i + .7), 0], [.09, .085, .09], BONE, 3, null, .03);
  for (const z of [-1, 1]) { const sh = [ch[0], ch[1] + .15, z * .24], h = [ch[0] - Math.cos(ph + (z > 0 ? 0 : Math.PI)) * .3 * s + .1, ch[1] - .19, z * .28], e = joint(sh, h, .23, .23, -1); rig.bone(sh, e, .07); rig.bone(e, h, .06); rig.ball(h, .13, BONE, 3); rig.ball([ch[0], ch[1] + .19, z * .27], [.25, .2, .22], RUST, 4); }
  rig.part(CYL, [ch[0], ch[1] - .01, 0], [.44, .4, .5], RUST, 4, Q.axis(0, 0, 1, Math.PI - lean), .8); rig.part(CYL, [pel[0], pel[1] + .06, 0], [.4, .1, .42], [.25, .15, .1], 6, null, 1); return neck;
}
function drawSkull(rig, ids, em) {
  if (ids.skull !== undefined) rig.part(ids.skull, [-.01, -.2, 0], [.56, .56, .56], [1, 1, 1], 10, Q.axis(0, 1, 0, Math.PI / 2), 0);
  else { rig.ball([-.02, .05, 0], [.56, .5, .48], BONE, 3); rig.part(BOX, [.13, -.1, 0], [.28, .2, .32], BONE, 3, null, .07); for (let i = -2; i < 3; i++) rig.part(BOX, [.262, -.175, i * .05], [.03, .065, .038], [.9, .86, .72], 3, null, .01); }
  if (ids.skull === undefined) rig.part(BOX, [.1, -.25, 0], [.28, .08, .28], BONE, 3, Q.axis(0, 0, 1, -.12), .04);
  for (const z of [-1, 1]) { if (ids.skull === undefined) rig.ball([.19, .02, z * .11], [.14, .17, .15], DARK, 0); rig.ball(ids.skull === undefined ? [.16, .03, z * .105] : [.19, .035, z * .123], ids.skull === undefined ? .10 : [.1, .13, .13], EYE, 5, em); }
}

async function main() {
  const R = createRenderer(canvas, qs.get('q') || 'high'); if (!R) { info.textContent = 'WebGL2 is required.'; return; }
  const t0 = performance.now(), models = await loadModels([...have.models, ...(qs.get('models') || '').split(',').filter(Boolean)]), ids = {}; for (const n in models) ids[n] = R.addModel(n, models[n]);
  const pic = async (dir, n) => have[dir].includes(n + '.webp') ? await loadImage(`assets/${dir}/${n}.webp`) : null, tiles = {}; for (const n of ['stone', 'slab', 'earth', 'wood']) tiles[n] = await pic('textures', n); R.setTiles(tiles);
  const plane = async (n, o) => R.addPlane({ image: await pic('planes', n) || standIns[n](), ...o });
  await plane('mountains', { x: 30, y: -26, z: -150, w: 190, h: 107, haze: .50, rep: 3, gain: 1.1 });
  await plane('city-cathedral', { x: 34, y: -17, z: -92, w: 104, h: 58, haze: .38, glow: 2.4 });
  await plane('city-low', { x: 20, y: -15, z: -66, w: 90, h: 50, haze: .26, glow: 2.6, rep: 3 });
  await plane('hill-ruins', { x: 24, y: -11, z: -46, w: 64, h: 36, haze: .16, rep: 3 });
  for (const [z, y, h, k] of [[-120, -14, 34, .75], [-78, -13, 22, .75], [-55, -10, 15, .65], [-36, -6, 9, .5], [-13, -1.5, 4.5, .28]]) R.addMist({ z, y, h, k });
  const strip = buildStrip(ids); R.setStatic(strip.list); const ready = Math.round(performance.now() - t0);

  let cam = null;
  function draw(t) {
    const run = 5.4, x = -4 + (t * run) % 58, n = Math.min(1, Math.max(0, (x - GAP[0] + .8) / (GAP[1] - GAP[0] + 1.6))), y = n > 0 && n < 1 ? Math.sin(n * Math.PI) * 1.9 : x > 24 && x < 27.2 ? 1.31 : n >= 1 && x > 22.9 && x <= 24 ? (x - 22.9) * 1.2 : 0;
    const L = R.lists(), G = R.lists(), add = (m, d) => L[m].push(...d), glow = (m, d) => G[m].push(...d), parts = [], fly = (t % 6) / 1.6, away = fly < 1 && !qs.has('home');
    const rig = new Rig(add, [x, y, 0], Q.axis(0, 1, 0, -.35)), neck = drawHero(rig, x * 2.75, y > 0 && x < 24), head = away ? [x + Math.sin(fly * Math.PI) * 6.5, y + 1.35 + Math.sin(fly * Math.PI) * 1.5, 0] : rig.at([neck[0], neck[1] + .24, 0]);
    const turn = away ? Q.axis(0, 0, 1, -fly * 12) : Q.axis(0, 0, 1, -.05); drawSkull(new Rig(glow, head, Q.mul(away ? turn : Q.mul(Q.axis(0, 1, 0, -.35), turn), Q.axis(0, 1, 0, away ? -.35 : 0))), ids, 9);
    let a = rig.at([neck[0] - .05, neck[1] - .02, 0]); rig.part(TOR, [neck[0], neck[1] - .02, 0], [.28, .42, .3], [.55, .035, .03], 8, null, .22);
    for (let i = 0; i < 9; i++) { const b = V.add(a, [-.13, -.012 + Math.sin(t * 11 - i * .9) * .045, Math.cos(t * 7 - i) * .02]), d = V.norm(V.sub(b, a)); add(BOX, [...V.mul(V.add(a, b), .5), 8, ...Q.fromY(d), .035, .17, .24 - i * .012, .015, .6, .035, .03, .02]); a = b; }
    const eye = V.add(head, Q.rot(Q.axis(0, 1, 0, -.35), [.22, .03, .1])); parts.push(...eye, .42, .5, .19, .035, 0, ...eye, .15, 1.6, .6, .12, 0);
    // procession and flames
    const lights = []; for (const o of strip.monks) { const px = 8 + (o + t * .35) % 26, [wx, wy, wz] = strip.way(px); add(CYL, [wx, wy + .75, wz, 0, 0, 0, 0, 1, .8, 1.7, .8, .35, .03, .032, .045, 0]); add(SPH, [wx, wy + 1.65, wz, 0, 0, 0, 0, 1, .45, .5, .45, 0, .03, .032, .045, 0]); add(SPH, [wx + .6, wy + .8, wz + .3, 5, 0, 0, 0, 1, .22, .3, .22, 0, 1, .55, .15, 6]); parts.push(wx + .6, wy + .8, wz + 1.6, .8, .5, .2, .04, 0); }
    for (const [i, q] of strip.flames.entries()) { const f = .85 + .15 * Math.sin(t * 11 + i * 3) * Math.sin(t * 17 + i); add(SPH, [q[0], q[1] + .03, q[2], 5, 0, 0, 0, 1, .055, .16 * f, .055, 0, 1, .6, .2, 9]); parts.push(q[0], q[1] + .02, q[2] + .05,   .3, .4 * f, .16 * f, .035, 0); if (i % 3 === 0) lights.push({ x: q[0] + .15, y: q[1] + .25, z: q[2] + .35, r: 5.5, c: [1.5 * f, .58 * f, .14 * f] }); }
    const cx = x + 1.6; cam = [cx, y * .35 + 1.95]; lights.sort((p, q) => Math.abs(p.x - cx) - Math.abs(q.x - cx));
    const lp = new Float32Array(LIGHTS * 4), lc = new Float32Array(LIGHTS * 3); lights.slice(0, LIGHTS).forEach((q, i) => { lp.set([q.x, q.y, q.z, q.r], i * 4); lc.set(q.c, i * 3); });
    const cast = L.map(l => l.length / 16); G.forEach((l, i) => { for (const v of l) L[i].push(v); });
    const force = +qs.get('bolt') || 0, bolt = force || Math.max(0, 1 - (t % 9) / .5) * (t > 9 ? 1 : 0), st = (away ? 1.35 : 1) * (.96 + .04 * Math.sin(t * 23)), dist = 7.4 / (2 * Math.tan(.28)), toll = +qs.get('toll') || 0;
    R.frame({ eye: [cam[0], cam[1] + 1.05, dist], at: [cam[0], cam[1], 0], fov: .56, t, lists: L, cast, parts, sk: [head[0] + (away ? 0 : .3), head[1] + .05, .95], skC: [5.4 * st, 2.75 * st, .95 * st], skD: V.norm(away ? [Math.cos(fly * Math.PI), -.2, 0] : [1, -.16, 0]), moon: [.36, .52, .94], lp, lc, flash: bolt * .15, dawn: 0, rain: 1, ring: toll ? [x + 5, 5, toll * 14, 1.2 * (1 - toll * .5)] : [0, 0, 0, 0], dark: 0, toll: toll * .6, lightning: { x: cx + 6, y: 26, k: bolt }, fogY: 0 });
  }
  const say = () => { const s = R.stats(); info.textContent = `${s.gpuMs.toFixed(1)} ms GPU  ${s.ms.toFixed(1)} ms CPU  ${s.draws} draws  ${(s.tris / 1e6).toFixed(2)} M triangles  ${R.size().join('x')}  loaded in ${ready} ms`; };

  window.DEMO = { R, ready, show(t, w = 1920, h = 1080, frames = 5) { R.resize(w, h); for (let i = frames - 1; i >= 0; i--) draw(t - i / 60); R.gl.finish(); } };
  if (qs.has('t')) { info.remove(); DEMO.show(+qs.get('t')); window.READY = true; return; }
  const bench = qs.has('bench'), rec = []; if (bench) { R.resize(1920, 1080); R.onGpu = ms => rec.push(ms); } if (qs.has('profile')) R.profile(true);
  let n = 0, first = 0, prev = 0; window.READY = true;
  requestAnimationFrame(function loop(now) {
    first ||= now; const dt = (now - prev) / 1000; prev = now; if (!bench) R.fit(innerWidth, innerHeight); draw(bench ? n / 6 : (now - first) / 1000); if (!bench) R.tune(dt); if (++n % 20 === 0) say(); // the bench flies over the whole strip
    if (bench && (rec.length >= 320 || n > 1500)) { const a = rec.slice(20, 320).sort((p, q) => p - q), s = R.stats(); window.BENCH = { frames: a.length, mean: a.reduce((p, q) => p + q, 0) / a.length, p95: a[Math.floor(a.length * .95)], max: a[a.length - 1], fps: 1000 * n / (now - first), size: R.size(), ...s }; info.textContent = JSON.stringify(window.BENCH, null, 1); return; }
    requestAnimationFrame(loop);
  });
}
main().catch(e => { console.error(e); info.textContent = String(e); });
