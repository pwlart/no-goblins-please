// WebGL2 renderer: instanced shapes and textured models, moon shadow map, a cube shadow map around the skull's eyes,
// painted planes with depth haze, ray-marched fog, wet floors that mirror the last picture, rain, depth of field, bloom.
import { V, M } from '../math.js';
import * as S from './shaders.js';
import { buildShapes, CYL, TOR } from './meshes.js';
import { shadowIndex } from './glb.js';
import { bakeTiles, TILE_SIZE } from './tiles.js';
import { createTuner, LEVELS } from './tune.js';

// The final picture's colours as the shader wants them; shadows and lights: from cold (below 0) to warm.
const grade = l => ({ uEx: l.exposure, uVi: l.vignette, uBl: l.bloom, uSa: l.saturation, uCo: [l.shadows * .004, .003, -l.shadows * .008], uWm: [l.lights * .012, .003, -l.lights * .012] });
export { BOX, SPH, CYL, BELL, TOR, TUFT, IVY } from './meshes.js';
export const LIGHTS = S.LIGHTS;

// px: widest picture; vol: fog runs at 1/vol size; tex: longest side of a model texture
export const TIERS = {
  high: { shadow: 2048, cube: 512, msaa: 4, vol: 2, steps: 22, rain: 2600, px: 1920, dof: 1, ssr: 1, ao: 1, tex: 2048, aniso: 8 },
  mid: { shadow: 1536, cube: 384, msaa: 2, vol: 3, steps: 16, rain: 1600, px: 1440, dof: 1, ssr: 1, ao: 1, tex: 1024, aniso: 4 },
  low: { shadow: 1024, cube: 256, msaa: 0, vol: 4, steps: 11, rain: 800, px: 960, dof: 0, ssr: 0, ao: 0, tex: 512, aniso: 1 },
};
export const SOFT = /swiftshader|basic render|llvmpipe|software/i; // the processor draws, there is no graphics card at work
export const WEAK = /intel(?!.*\barc\b)|radeon\(tm\) graphics/i; // cards inside the processor: start with the lowest tier, it may still rise
const NEAR = 1, FAR = 420, FG = 2.6; // things with z > FG are foreground: drawn, but outside both shadow maps
const UNIT = { uSM: 0, uCM: 1, uA: 2, uB: 3, uV: 4, uD: 5, uTA: 6, uTN: 8, uN: 9, uMA: 10, uMN: 11, uMR: 12, uPC: 13, uPD: 14, uF: 15, uP: 7, uBN: 3 }; // 7 doubles as scratch for uploads; blue noise shares 3 with the bloom of the last pass
const FACE = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];

export function createRenderer(canvas, tierName = 'high') {
  const tier = { ...(typeof tierName === 'string' ? TIERS[tierName] || TIERS.high : tierName) };
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic'), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), dbg = gl.getExtension('WEBGL_debug_renderer_info');

  // ---- programs: start all compilations first, then ask for results, so the driver can work in parallel
  const src = {
    main: [S.vsInst, S.fsMain], dep: [S.vsInst, S.fsDepth], sky: [S.vsFull, S.fsSky], plane: [S.vsPlane, S.fsPlane], mist: [S.vsPlane, S.fsMist], part: [S.vsPart, S.fsPart], streak: [S.vsStreak, S.fsStreak], rain: [S.vsRain, S.fsRain], water: [S.vsWater, S.fsWater],
    vol: [S.vsFull, S.fsVol], blur: [S.vsFull, S.fsBlur], pre: [S.vsFull, S.fsDofPre], near: [S.vsFull, S.fsDofNear], down: [S.vsFull, S.fsDown], up: [S.vsFull, S.fsUp], fin: [S.vsFull, S.fsFinal], edge: [S.vsFull, S.fsEdge],
  }, P = {};
  const start = (k, src) => { const p = gl.createProgram(), sh = src.map((s, i) => { const h = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); return h; }); gl.linkProgram(p); return { k, p, sh, u: {} }; };
  const finish = Pg => {
    const { k, p, sh, u } = Pg; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(`Shader ${k}: ${sh.map(h => gl.getShaderInfoLog(h)).join(' ')} ${gl.getProgramInfoLog(p)}`);
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = [gl.getUniformLocation(p, a.name), a.type]; }
    gl.useProgram(p); for (const s in UNIT) if (u[s]) gl.uniform1i(u[s][0], UNIT[s]); return Pg;
  };
  for (const k in src) P[k] = start(k, src[k]); for (const k in P) finish(P[k]);
  function set(Pg, U) {
    for (const k in U) {
      const e = Pg.u[k], v = U[k]; if (!e || v === undefined) continue; const [l, t] = e;
      if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.INT) gl.uniform1i(l, v); else gl.uniform1f(l, v);
    }
  }
  const use = (Pg, U) => { gl.useProgram(Pg.p); set(Pg, U); };
  const bind = (t, u, kind = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(kind, t); };

  // ---- textures
  function params(kind, o) { for (const k in o) gl.texParameteri(kind, gl[k], o[k]); }
  { // 32^3 random values, repeated and interpolated by the hardware
    let s = 4711; const n = 32, a = Uint8Array.from({ length: n ** 3 }, () => (s = (s * 16807) % 2147483647) / 2147483647 * 256); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    bind(gl.createTexture(), UNIT.uN, gl.TEXTURE_3D); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, a); params(gl.TEXTURE_3D, { TEXTURE_MIN_FILTER: gl.LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR });
  }
  let blueTex; { // 64^2 blue noise: every rank goes to the emptiest place that is left
    let s = 99; const n = 64, N = n * n, e = new Float32Array(N), out = new Uint8Array(N), K = []; for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) K.push([x, y, Math.exp(-(x * x + y * y) / 4.4)]); for (let i = 0; i < N; i++) { s = (s * 16807) % 2147483647; e[i] = s / 2147483647 * .02; }
    for (let r = 0; r < N; r++) { let b = 0; for (let i = 1; i < N; i++) if (e[i] < e[b]) b = i; out[b] = r * 256 / N; const x = b & 63, y = b >> 6; for (const [u, v, w] of K) e[(y + v & 63) << 6 | x + u & 63] += w; e[b] = 1e9; }
    bind(blueTex = gl.createTexture(), UNIT.uBN); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, out); params(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.NEAREST, TEXTURE_MAG_FILTER: gl.NEAREST });
  }
  const solid = (...c) => { const t = gl.createTexture(); bind(t, 7); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c)); params(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.NEAREST }); return t; };
  const GREY = solid(120, 120, 126, 255), FLAT = solid(128, 128, 255, 255);
  let texBytes = 0;
  function picture(im, max, premult, clamp) {
    const k = Math.min(1, max / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
    if (k < 1) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); im = c; }
    const t = gl.createTexture(), bmp = typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap; bind(t, 7); texBytes += w * h * 5.33;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premult && !bmp); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); params(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR, ...(clamp ? { TEXTURE_WRAP_S: gl.CLAMP_TO_EDGE, TEXTURE_WRAP_T: gl.CLAMP_TO_EDGE } : {}) });
    if (anisoExt) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, tier.aniso)); return { t, w, h };
  }
  let tileMean = new Float32Array(12).fill(1), tileScale = [1, 1, 1, 1], tileTex = [];
  function layers(unit, list, size) {
    const t = gl.createTexture(); bind(t, unit, gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RGBA8, size, size, 4);
    list.forEach((d, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, d)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    params(gl.TEXTURE_2D_ARRAY, { TEXTURE_MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR }); if (anisoExt) gl.texParameterf(gl.TEXTURE_2D_ARRAY, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, tier.aniso); return t;
  }
  const px4 = c => Array(4).fill(new Uint8Array(c)); tileTex = [layers(UNIT.uTA, px4([255, 255, 255, 200]), 1), layers(UNIT.uTN, px4([128, 128, 255, 255]), 1)];
  function setTiles(set) { const b = bakeTiles(set || {}); tileTex.forEach(t => gl.deleteTexture(t)); tileTex = [layers(UNIT.uTA, b.map(x => x.color), TILE_SIZE), layers(UNIT.uTN, b.map(x => x.normal), TILE_SIZE)]; b.forEach((x, i) => { x.mean.forEach((m, c) => { tileMean[i * 3 + c] = 1 / Math.max(.004, m); }); tileScale[i] = x.scale; }); }

  // ---- meshes
  const meshes = [], buffer = (kind, data) => { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const shape = ([v, ix]) => ({ b: buffer(gl.ARRAY_BUFFER, new Float32Array(v.flat())), step: 36, extra: 3, e: buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix)), n: ix.length, type: gl.UNSIGNED_SHORT, ext: null });
  meshes.push(...buildShapes().map(shape));
  const names = {};
  const drop = m => { for (const k of ['base', 'normal', 'mr']) if (m[k]) { gl.deleteTexture(m[k]); m[k] = null; } texBytes -= m.bytes || 0; };
  function addModel(name, g) {
    const old = meshes[names[name]]; if (old) { drop(old); const b0 = texBytes; if (g.bitmaps?.base) old.base = picture(g.bitmaps.base, tier.tex).t; old.bytes = texBytes - b0; return names[name]; } // a known name keeps its shape and gets a new picture (lettering in the other language)
    const id = meshes.length; names[name] = id; meshes[id] = model(g); dyn[id] = room(id); return id;
  }
  // A piece of a model drawn by itself (the Polisher's brush): the same corners and pictures, its own triangles.
  function addPart(name, of, ix) { const m = meshes[of], id = meshes.length; names[name] = id; meshes[id] = { ...m, e: buffer(gl.ELEMENT_ARRAY_BUFFER, m.type === gl.UNSIGNED_INT ? new Uint32Array(ix) : new Uint16Array(ix)), n: ix.length, se: undefined, sn: undefined, bytes: 0 }; dyn[id] = room(id); return id; }
  function model(g, cells = 34) { // cells: how fine the index for shadows (and, in the simpler set, for the far background) is
    const b0 = texBytes;
    const n = g.position.length / 3, a = new Float32Array(n * 8), ext = [0, 0, 0];
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { a[i * 8 + c] = g.position[i * 3 + c]; a[i * 8 + 3 + c] = g.normal[i * 3 + c]; ext[c] = Math.max(ext[c], Math.abs(g.position[i * 3 + c])); } a[i * 8 + 6] = g.uv[i * 2]; a[i * 8 + 7] = g.uv[i * 2 + 1]; }
    const wide = n > 65535, pack = ix => buffer(gl.ELEMENT_ARRAY_BUFFER, wide ? new Uint32Array(ix) : new Uint16Array(ix)), low = shadowIndex(g, cells), im = g.bitmaps || {};
    const m = { b: buffer(gl.ARRAY_BUFFER, a), step: 32, extra: 2, e: pack(g.index), n: g.index.length, type: wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, ext, model: true, texel: 1 / 1024 };
    if (low.length < g.index.length * .8) { m.se = pack(low); m.sn = low.length; }
    if (im.base) { const p = picture(im.base, tier.tex); m.base = p.t; m.texel = 1 / Math.max(p.w, p.h); } if (im.normal) m.normal = picture(im.normal, tier.tex).t; if (im.mr) m.mr = picture(im.mr, tier.tex / 2).t;
    m.bytes = texBytes - b0; return m;
  }
  // The simpler set for weak cards: loaded once a tier below high is in use, then swapped with the full one. source: () => promise of { name: model }
  let source = null, simple = null, lite = false;
  function setSimple(get) { source = get; return swap(); }
  async function swap() {
    const want = tierNow !== 'high'; if (want && !simple) {
      if (!source) return; const get = source; source = null; const g = await get(); simple = buildShapes(true).map(shape); for (const n in g) if (names[n] !== undefined && !g[n].missing) simple[names[n]] = { ...model(g[n], 16), ext: meshes[names[n]].ext };
      return swap(); // the tier may have changed meanwhile
    }
    if (!simple || want === lite) return; lite = want; P.lean ||= finish(start('lean', src.main.map(S.lean)));
    simple.forEach((s, i) => { simple[i] = meshes[i]; meshes[i] = s; gl.deleteVertexArray(dyn[i].v); dyn[i].v = vao(i, dyn[i].b); if (wall[i]) { gl.deleteVertexArray(wall[i].v); wall[i].v = vao(i, wall[i].b); } for (const { sets } of groups) if (sets[i]) { gl.deleteVertexArray(sets[i].v); sets[i].v = vao(i, sets[i].b); } });
  }
  // A sheet of nu x nv cells whose corners the caller moves every picture (scarf). setCloth takes 8 floats per corner: position, normal, uv.
  function addCloth(nu, nv) {
    const ix = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1; ix.push(a, a + 1, c, c, a + 1, c + 1); }
    const id = meshes.length; meshes[id] = { b: buffer(gl.ARRAY_BUFFER, new Float32Array((nu + 1) * (nv + 1) * 8)), step: 32, extra: 2, e: buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix)), n: ix.length, type: gl.UNSIGNED_SHORT, ext: [1, 1, 1] }; dyn[id] = room(id); return id;
  }
  function setCloth(id, data) { gl.bindBuffer(gl.ARRAY_BUFFER, meshes[id].b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); }
  function vao(mi, buf) {
    const a = gl.createVertexArray(), m = meshes[mi]; gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i < 2 ? 3 : m.extra, gl.FLOAT, false, m.step, i * 12); }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.e); gl.bindVertexArray(null); return a;
  }
  const room = i => { const b = gl.createBuffer(); return { b, v: vao(i, b), n: 0, cap: 0 }; }, dyn = meshes.map((_, i) => room(i));

  // Walls: instances that move with the state and fill the picture (a room that opens for him). Unlike the others they are
  // also drawn in the depth pass, so that what they hide is not shaded for nothing. Like the others they throw moon shadows;
  // the skull's light (cast) does not ask them.
  const wall = [];

  // ---- static world: groups of neighbours with a bounding box, so every pass draws only what it can see
  let groups = [];
  const reach = (m, d) => { const e = meshes[m].ext; if (e) return Math.hypot(e[0] * d[8], e[1] * d[9], e[2] * d[10]); return Math.hypot(d[8], d[9], d[10]) * (m > 4 ? 1.1 : .5 * (m === CYL ? Math.max(1, d[11]) : 1)) + (m === TOR ? d[11] * Math.max(d[8], d[9], d[10]) : 0); };
  function setStatic(list) {
    for (const g of groups) g.sets.forEach(s => { gl.deleteBuffer(s.b); gl.deleteVertexArray(s.v); });
    const map = new Map();
    for (const { m, d, u = false } of list) {
      const layer = d[2] > FG ? 'f' : d[2] < -12 ? 'b' : 'n', k = layer + Math.floor(d[0] / (u ? 64 : layer === 'b' ? 24 : 8)) + (u ? 'u' : '') /* u: what lies under the cemetery (view/below.js marks it), a storey of its own because culling is by x alone, in wider pieces: little stands there */; let g = map.get(k); if (!g) map.set(k, g = { layer, u, box: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], raw: [] });
      const r = reach(m, d); for (let c = 0; c < 3; c++) { g.box[c] = Math.min(g.box[c], d[c] - r); g.box[c + 3] = Math.max(g.box[c + 3], d[c] + r); } (g.raw[m] ||= []).push(...d);
    }
    groups = [...map.values()].map(g => ({ layer: g.layer, u: g.u, box: g.box, sets: g.raw.map((a, i) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); return { b, v: vao(i, b), n: a.length / 16 }; }) }));
  }
  const near2 = (b, p, r) => { let q = 0; for (let c = 0; c < 3; c++) { const d = Math.max(b[c] - p[c], 0, p[c] - b[c + 3]); q += d * d; } return q < r * r; };

  const count = { draws: 0, tris: 0 }; let heavy = []; // with R.profile(true): triangles per mesh
  // cast: how many dynamic instances of each mesh throw shadows (undefined: draw them all); low: use the shadow index
  function draw(Pg, list, low, cast, still, walls) { // still: only the fixed scenery; walls: and the walls
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i], d = dyn[i], dn = still ? 0 : cast ? Math.min(d.n, cast[i] ?? d.n) : d.n; let ready = false;
      const one = (v, n, far) => {
        if (!ready) {
          ready = true; gl.uniform1i(Pg.u.uMesh[0], i);
          if (m.model && !low && Pg !== P.dep) { bind(m.base || GREY, UNIT.uMA); bind(m.normal || FLAT, UNIT.uMN); bind(m.mr || GREY, UNIT.uMR); set(Pg, { uMH: [m.normal ? 1 : 0, m.mr ? 1 : 0, m.texel] }); }
        }
        gl.bindVertexArray(v); const s = (low || far) && m.se, c = s ? m.sn : m.n; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s ? m.se : m.e); gl.drawElementsInstanced(gl.TRIANGLES, c, m.type, 0, n); count.draws++; count.tris += c / 3 * n; if (profile) heavy[i] = (heavy[i] || 0) + c / 3 * n;
      };
      if (dn) one(d.v, dn); if (walls && wall[i]?.n) one(wall[i].v, wall[i].n); for (const g of list) if (g.sets[i]) one(g.sets[i].v, g.sets[i].n, lite && g.layer === 'b');
    }
  }

  // ---- planes: painted pictures and mist sheets at real depth
  const planes = [], pics = new Map(); // one texture per picture, however often it is hung
  const picOf = im => pics.get(im) || pics.set(im, picture(im, tier.tex, true, true).t).get(im);
  function addPlane(o) { const p = { x: 0, y: 0, z: -40, w: 60, h: 34, par: 0, glow: 1, haze: .3, gain: 1, rim: 1, rep: 1, on: true, ...o }; p.tex = o.image ? picOf(o.image) : null; delete p.image; planes.push(p); return planes.length - 1; }
  function addMist(o) { planes.push({ x: 0, y: -1, z: -20, w: 0, h: 8, k: .6, drift: .5, par: 0, on: true, mist: true, ...o }); return planes.length - 1; }
  const setPlane = (id, o) => { Object.assign(planes[id], o); };
  let roofs = []; const setRoofs = r => { roofs = r.slice(); };

  const pb = gl.createBuffer(), pv = gl.createVertexArray(), ev = gl.createVertexArray();
  const sb = gl.createBuffer(), sv = gl.createVertexArray(); gl.bindVertexArray(sv); gl.bindBuffer(gl.ARRAY_BUFFER, sb); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i, 1); }
  gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);

  // ---- render targets
  function target(w, h, fmt = gl.RGBA16F) {
    const t = gl.createTexture(), z = fmt === gl.DEPTH_COMPONENT24, fl = z ? gl.NEAREST : gl.LINEAR; bind(t, 7); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); params(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: fl, TEXTURE_MAG_FILTER: fl, TEXTURE_WRAP_S: gl.CLAMP_TO_EDGE, TEXTURE_WRAP_T: gl.CLAMP_TO_EDGE });
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, z ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h };
  }
  let held = null, tierNow = tierName, SMN, sm, CMN, cm, cf; // both shadow maps; made again when the tier changes
  function shadowMaps() {
    if (sm) { gl.deleteTexture(sm.t); gl.deleteFramebuffer(sm.f); gl.deleteTexture(cm); cf.forEach(f => gl.deleteFramebuffer(f)); }
    SMN = tier.shadow; sm = target(SMN, SMN, gl.DEPTH_COMPONENT24); bind(sm.t, 0); params(gl.TEXTURE_2D, { TEXTURE_COMPARE_MODE: gl.COMPARE_REF_TO_TEXTURE, TEXTURE_MIN_FILTER: gl.LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR });
    CMN = tier.cube; cm = gl.createTexture(); bind(cm, 1, gl.TEXTURE_CUBE_MAP); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.DEPTH_COMPONENT24, CMN, CMN); params(gl.TEXTURE_CUBE_MAP, { TEXTURE_COMPARE_MODE: gl.COMPARE_REF_TO_TEXTURE, TEXTURE_MIN_FILTER: gl.LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR });
    cf = FACE.map((_, i) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cm, 0); return f; });
  }
  shadowMaps();

  let pictures = 0, W = 0, H = 0, T = null, last = null; // last: view-projection of the previous picture, null when there is none
  function resize(w, h) {
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h; last = null;
    if (T) { for (const t of [T.c, T.z, T.f, T.v, T.v2, T.p, T.n, ...T.b, ...T.u].filter(Boolean)) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } gl.deleteRenderbuffer(T.rc); gl.deleteRenderbuffer(T.rz); gl.deleteFramebuffer(T.ms); }
    T = { c: target(w, h), z: target(w, h, gl.DEPTH_COMPONENT24), f: target(w, h, gl.RGBA8), b: [], u: [] };
    const n = Math.min(tier.msaa, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] || 0);
    T.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
    for (const [k, f, a] of [['rc', gl.RGBA16F, gl.COLOR_ATTACHMENT0], ['rz', gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { T[k] = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T[k]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, T[k]); }
    const vw = Math.ceil(w / tier.vol), vh = Math.ceil(h / tier.vol); T.v = target(vw, vh); T.v2 = target(vw, vh);
    if (tier.dof) { T.p = target(w >> 1, h >> 1); T.n = target(w >> 1, h >> 1); }
    for (let i = 1; i <= 6; i++) T.b.push(target(Math.max(2, w >> i), Math.max(2, h >> i)));
  }
  const pass = (Pg, t, U) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); const w = t ? t.w : W, h = t ? t.h : H; gl.viewport(0, 0, w, h); use(Pg, { ...U, uRes: [w, h] }); gl.bindVertexArray(ev); gl.drawArrays(gl.TRIANGLES, 0, 3); count.draws++; };

  // ---- time on the graphics card, whole picture or per pass
  const free = [], wait = []; let open = null, profile = false, cost = {}, gpuMs = 0, cpuMs = 0;
  function mark(name) { // ends the running measurement and starts the next one; null only ends
    if (!timer) return; if (open) { if (name && !profile) return; gl.endQuery(timer.TIME_ELAPSED_EXT); wait.push(open); open = null; } if (!name || wait.length > 60) return;
    open = { q: free.pop() || gl.createQuery(), name: profile ? name : 'all' }; gl.beginQuery(timer.TIME_ELAPSED_EXT, open.q);
  }
  function collect() {
    if (!timer) return; const bad = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (wait.length && gl.getQueryParameter(wait[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, name } = wait.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; free.push(q); if (bad) continue; cost[name] = cost[name] === undefined ? ms : cost[name] * .92 + ms * .08; if (name === 'all') { gpuMs = cost.all; if (R.onGpu) R.onGpu(ms); } }
  }

  // ---- one picture
  // f: eye, at, fov, t; lists (instances per mesh id, 16 floats each), cast (how many of each throw skull shadows), parts (8 floats);
  // sk, skC, skD (skull light: place, colour, direction), moon (colour), lp, lc (point lights), flash, dawn, rain, ring, dark, and
  // optional: water ([x0, x1, y, bed, deep 0/1, flow] each), walls (like lists: also drawn in the depth pass; nothing in them may discard), toll, focus [z back, z front], lightning {x, y, k}, moonAt (direction to the painted moon), moonD (direction of its light), fogY, wet, skR (reach of the skull light), skS (its side light), night
  function frame(f) {
    const t0 = performance.now(); collect(); count.draws = count.tris = 0; heavy = [];
    const as = W / H, fov = f.fov || .56, VP = M.mul(M.persp(fov, as, NEAR, FAR), M.look(f.eye, f.at, [0, 1, 0])), IVP = M.inv(VP), hw = Math.tan(fov / 2) * f.eye[2] * as;
    const md = V.norm(f.moonD || [.34, .78, -.52]), sc = [f.at[0], f.at[1], -2], SVP = M.mul(M.ortho(hw + 7, 15, 1, 70), M.look(V.add(sc, V.mul(md, 34)), sc, [0, 0, 1]));
    for (const i of [12, 13]) SVP[i] = Math.round(SVP[i] * SMN / 2) * 2 / SMN; // whole texels only, or shadow edges crawl while the camera moves
    // Lowest tier: the two shadow maps take turns. The one that waits is read with the values it was drawn with.
    const turn = lite && !tier.dof && held ? pictures & 1 : 2; held ||= {}; if (turn !== 1) { held.SB = new Float32Array(SVP); held.SB[14] -= .001; } if (turn) held.sk = [...f.sk]; const SB = held.SB, sk = held.sk;
    const lp = [], lc = []; for (let i = 0; i < S.LIGHTS; i++) if (f.lp && f.lp[i * 4 + 3] > 0) { lp.push(...f.lp.slice(i * 4, i * 4 + 4)); lc.push(...f.lc.slice(i * 3, i * 3 + 3)); } const ln = lp.length / 4; while (lp.length < S.LIGHTS * 4) { lp.push(0, 0, 0, 1e-3); lc.push(0, 0, 0); }
    const rf = roofs.filter(r => r.x1 > f.at[0] - hw - 6 && r.x0 < f.at[0] + hw + 6).slice(0, S.ROOFS), ru = new Float32Array(S.ROOFS * 4); rf.forEach((r, i) => ru.set([r.x0, r.y0, r.x1, r.y1], i * 4));
    const bolt = f.lightning || { x: 0, k: 0 }, ring = f.ring || [0, 0, 0, 0], foc = f.focus || [-34, 2.4], rain = f.rain || 0, skD = f.skD || [1, 0, 0];
    const pools = (f.water || []).slice(0, S.POOLS), pool = new Float32Array(S.POOLS * 4); pools.forEach((w, i) => pool.set(w.slice(0, 4), i * 4));
    const U = {
      uVP: VP, uIVP: IVP, uSVP: SB, uPVP: last || VP, uSSR: tier.ssr && last ? 1 : 0, uEye: f.eye, uT: f.t, uSk: sk, uSkC: f.skC, uSkD: skD, uSkR: f.skR ?? 99, uSkS: f.skS ?? .3, uNight: f.night ?? 0, uMoonD: md, uMoonV: V.norm(f.moonAt || [.215, .205, -1]), uMoonC: f.moon,
      uLP: lp, uLC: lc, uLN: ln, uFlash: f.flash || 0, uPart: f.part || 0, uDawn: f.dawn || 0, uWet: f.wet ?? (rain > 0 ? 1 : .4), uRing: ring, uRain: rain, uC: f.at, uSt: tier.steps, uDark: f.dark || 0, uToll: f.toll || 0, uBolt: [bolt.x, bolt.y ?? 34, bolt.k, 0],
      uRoof: ru, uRoofN: rf.length, uFogY: f.fogY ?? f.at[1] - 2, uAO: tier.ao, uTM: tileMean, uTS: tileScale, uDof: tier.dof, uFoc: [f.eye[2] - foc[1], f.eye[2] - foc[0], 1], uRad: H * .5 * .017, uPool: pool, uPoolN: pools.length, uFr: (pictures++ * .6180339887) % 1,
    };
    dyn.forEach((d, i) => { const a = f.lists && f.lists[i]; d.n = a ? a.length / 16 : 0; if (!d.n) return; gl.bindBuffer(gl.ARRAY_BUFFER, d.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW); });
    for (let i = 0; i < meshes.length; i++) { const a = f.walls && f.walls[i]; if (wall[i]) wall[i].n = 0; if (!a?.length) continue; const w = wall[i] ||= room(i); w.n = a.length / 16; gl.bindBuffer(gl.ARRAY_BUFFER, w.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW); }
    const seen = m => { const p = M.planes(m); return g => M.sees(p, g.box); }, solidGroups = groups.filter(g => g.layer !== 'f');
    bind(cm, 1, gl.TEXTURE_CUBE_MAP); bind(sm.t, 0); bind(tileTex[0], UNIT.uTA, gl.TEXTURE_2D_ARRAY); bind(tileTex[1], UNIT.uTN, gl.TEXTURE_2D_ARRAY);
    for (const u of [UNIT.uPC, UNIT.uPD, UNIT.uF, 2, 4, 5]) bind(null, u); bind(blueTex, UNIT.uBN);

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    mark('moon shadow'); gl.bindFramebuffer(gl.FRAMEBUFFER, sm.f); gl.viewport(0, 0, SMN, SMN); if (turn !== 1) { gl.clear(gl.DEPTH_BUFFER_BIT); use(P.dep, { uVP: SVP, uT: f.t }); if (!(f.night >= 1)) draw(P.dep, solidGroups.filter(g => !g.u).filter(seen(SVP)), true, undefined, false, true); } // no moon to shadow in the full dark below, and nothing down there shadows what it lights
    mark('skull shadow'); gl.viewport(0, 0, CMN, CMN); const pr = M.persp(Math.PI / 2, 1, .06, S.RANGE), close = solidGroups.filter(g => (!g.u || sk[1] < -6) && near2(g.box, sk, Math.min(S.RANGE, f.skR ?? S.RANGE))); // what the light does not reach shadows nothing it does; from the surface nobody sees below
    if (turn) FACE.forEach(([d, u], i) => { const vp = M.mul(pr, M.look(sk, V.add(sk, d), u)); gl.bindFramebuffer(gl.FRAMEBUFFER, cf[i]); gl.clear(gl.DEPTH_BUFFER_BIT); use(P.dep, { uVP: vp, uT: f.t }); draw(P.dep, close.filter(seen(vp)), true, f.cast || []); });

    mark('world'); bind(T.c.t, UNIT.uPC); bind(T.z.t, UNIT.uPD);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const vis = groups.filter(seen(VP)), order = { f: 0, n: 1, b: 2 }; vis.sort((a, b) => order[a.layer] - order[b.layer]);
    gl.colorMask(false, false, false, false); use(P.dep, { uVP: VP, uT: f.t }); draw(P.dep, vis.filter(g => !g.u || g.box[1] < -6), false, null, true, true); gl.colorMask(true, true, true, true); // depth first: the costly shader then runs once per pixel; u up here is a back wall (works' shelves): not worth its triangles twice
    const Pm = lite && !tier.dof ? P.lean : P.main; use(Pm, U); draw(Pm, vis, false, undefined, false, true);
    mark('sky and planes'); use(P.sky, { ...U, uRes: [W, H] }); gl.depthMask(false); gl.bindVertexArray(ev); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let cur = null; for (const p of planes.filter(p => p.on && (p.mist || p.tex)).sort((a, b) => a.z - b.z)) {
      const Pg = p.mist ? P.mist : P.plane, half = Math.tan(fov / 2) * (f.eye[2] - p.z) * as * 1.15, w = p.mist ? half * 2 : p.w, x = p.mist ? f.eye[0] : p.x + p.par * f.eye[0]; if (Math.abs(x - f.eye[0]) - Math.abs(w) * (p.rep || 1) / 2 > half) continue;
      if (cur !== Pg) { use(Pg, U); cur = Pg; gl.bindVertexArray(ev); } if (!p.mist) bind(p.tex, 2);
      set(Pg, { uPl: [x, p.y, w, p.h], uPz: [p.z, p.rep || 1, 0], uPk: p.mist ? [0, p.k, p.drift, 0] : [p.glow, p.haze, p.gain, p.rim] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.rep || 1); count.draws++;
    }
    if (pools.length) { use(P.water, U); gl.bindVertexArray(ev); for (const w of pools) for (const side of [0, 1]) { set(P.water, { uW: w.slice(0, 4), uWk: [w[4], w[5], side, 0] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 2 * (S.WAVES + 1)); count.draws++; } } // first the surface, then the pane towards the camera
    if (rain > 0) { use(P.rain, U); gl.bindVertexArray(ev); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, tier.rain); count.draws++; }
    const ns = f.streaks ? f.streaks.length / 16 : 0; if (ns) { gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f.streaks), gl.DYNAMIC_DRAW); use(P.streak, { uVP: VP, uEye: f.eye }); gl.bindVertexArray(sv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ns); count.draws++; }
    const np = f.parts ? f.parts.length / 8 : 0; if (np) { const z = V.norm(V.sub(f.eye, f.at)), r = V.norm(V.cross([0, 1, 0], z)); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f.parts), gl.DYNAMIC_DRAW); use(P.part, { uVP: VP, uR: r, uU: V.cross(z, r) }); gl.bindVertexArray(pv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np); count.draws++; }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);

    mark('resolve'); for (const u of [UNIT.uPC, UNIT.uPD, 2]) bind(null, u);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.c.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.z.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    mark('fog'); bind(T.z.t, 5); pass(P.vol, T.v, U); bind(T.v.t, 2); pass(P.blur, T.v2, U);
    mark('blur'); if (tier.dof) { bind(T.c.t, 2); bind(T.v2.t, 4); pass(P.pre, T.p, U); bind(T.p.t, 2); pass(P.near, T.n, U); }
    mark('bloom'); T.b.forEach((b, i) => { bind(i ? T.b[i - 1].t : T.c.t, 2); pass(P.down, b, { uK: i ? 0 : .9 }); });
    gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.BLEND); for (let i = 5; i > 0; i--) { bind(T.b[i].t, 2); pass(P.up, T.b[i - 1], {}); } gl.disable(gl.BLEND);
    mark('final'); const s = v => { const a = VP, w = a[3] * v[0] + a[7] * v[1] + a[15]; return [(a[0] * v[0] + a[4] * v[1] + a[12]) / w * .5 + .5, (a[1] * v[0] + a[5] * v[1] + a[13]) / w * .5 + .5]; }, c = s(ring), e = s([ring[0], ring[1] + ring[2]]);
    bind(T.c.t, 2); bind(T.v2.t, 4); if (tier.dof) bind(T.n.t, UNIT.uF); bind(T.p ? T.p.t : null, 7); bind(T.b[0].t, 3); pass(P.fin, T.f, { ...U, ...grade(R.look), uRingS: [c[0], c[1], Math.abs(e[1] - c[1]), ring[3]] });
    mark('edges'); bind(T.f.t, 2); pass(P.edge, null, U); mark(null);
    last = VP; cpuMs = cpuMs * .92 + (performance.now() - t0) * .08;
  }

  const R = {
    gl, tier, names, planes, scale: 1, onGpu: null, look: { ...S.LOOK }, addModel, addPart, setSimple, addCloth, setCloth, setTiles, addPlane, addMist, setPlane, setStatic, setRoofs, resize, frame,
    lists: () => meshes.map(() => []), // empty instance lists for frame().lists
    size: () => [W, H],
    // Picture size for a canvas of w x h CSS pixels, limited by the tier and by R.scale.
    fit(w, h, dpr = Math.min(window.devicePixelRatio || 1, 2)) { const k = dpr * Math.min(1, tier.px / (w * dpr)) * R.scale; resize(Math.max(320, Math.round(w * k)), Math.max(200, Math.round(h * k))); },
    // Main loop hook: call it once per picture with the raw time step; see tune.js.
    tune(dt) { tuner.step(dt, timer ? gpuMs : 0); },
    level: i => setLevel(LEVELS[i]), get at() { return tuner.at; }, get weak() { return tuner.weak; },
    profile(on) { profile = on; cost = {}; }, // per-pass times in stats().passes
    stats: () => ({ ms: cpuMs, gpuMs: profile ? Object.values(cost).reduce((a, b) => a + b, 0) : gpuMs, passes: profile ? { ...cost } : null, heavy: profile ? heavy.map((t, i) => [Object.keys(names).find(k => names[k] === i) || i, t]).filter(Boolean).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([n, t]) => `${n} ${Math.round(t / 1000)}k`).join(' ') : null, draws: count.draws, tris: Math.round(count.tris), textureMB: Math.round(texBytes / 1e6), gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown', timer: !!timer }),
  };
  // Another level of quality: size of the picture, and with a new tier also shadows, fog, reflections and blur. Textures stay.
  function setLevel(l) {
    R.scale = l.scale; delete cost.all; gpuMs = 0; for (const w of wait) w.name = 'old'; // times of the level before
    if (l.tier === tierNow) return; tierNow = l.tier; const { tex, aniso, ...rest } = TIERS[l.tier]; Object.assign(tier, rest);
    shadowMaps(); held = null; swap(); W = H = 0; last = null; // the next fit() makes the other targets
  }
  const tuner = createTuner(setLevel, Math.max(0, LEVELS.findIndex(l => l.tier === tierName)));
  { const g = R.stats().gpu; if (SOFT.test(g)) tuner.least(); else if (WEAK.test(g)) tuner.from(LEVELS.findIndex(l => l.tier === 'low')); }
  return R;
}
