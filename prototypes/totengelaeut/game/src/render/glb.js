// Reads the small part of glTF binary this game needs: one mesh, one primitive, embedded pictures.
// parseGLB, fitUnit and shadowIndex are pure and run in node; loadModels needs a browser.
import { V, Q } from '../math.js';

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const RANGE = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const KNOWN = new Set(['EXT_texture_webp', 'KHR_mesh_quantization', 'KHR_materials_unlit', 'KHR_materials_specular', 'KHR_materials_ior']);

export function parseGLB(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546C67) throw Error('not a GLB file');
  let json = null, bin = null;
  for (let p = 12; p + 8 <= buf.byteLength;) {
    const n = dv.getUint32(p, true), kind = dv.getUint32(p + 4, true); p += 8;
    if (kind === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, p, n)));
    else if (kind === 0x004E4942) bin = { at: p, n };
    p += n;
  }
  for (const e of json.extensionsRequired || []) if (!KNOWN.has(e)) throw Error(`GLB needs ${e}, which the game does not read`);

  const read = (i, Out) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = TYPE[a.componentType], k = SIZE[a.type], w = T.BYTES_PER_ELEMENT;
    const step = v.byteStride || k * w, from = bin.at + (v.byteOffset || 0) + (a.byteOffset || 0), out = new Out(a.count * k), div = a.normalized ? RANGE[a.componentType] : 1;
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let j = 0; j < a.count; j++) for (let c = 0; c < k; c++) out[j * k + c] = dv[get](from + j * step + c * w, true) / div;
    return out;
  };

  // Find the node that carries the mesh and collect the transforms above it.
  const nodes = json.nodes || [{ mesh: 0 }], parent = nodes.map(() => -1);
  nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i; }));
  let at = nodes.findIndex(n => n.mesh !== undefined); if (at < 0) throw Error('GLB without a mesh');
  const prim = json.meshes[nodes[at].mesh].primitives[0];
  const position = read(prim.attributes.POSITION, Float32Array), count = position.length / 3;
  let normal = prim.attributes.NORMAL === undefined ? null : read(prim.attributes.NORMAL, Float32Array);
  const uv = prim.attributes.TEXCOORD_0 === undefined ? new Float32Array(count * 2) : read(prim.attributes.TEXCOORD_0, Float32Array);
  const index = prim.indices === undefined ? Uint32Array.from({ length: count }, (_, i) => i) : read(prim.indices, Uint32Array);
  for (; at >= 0; at = parent[at]) {
    const n = nodes[at], s = n.scale || [1, 1, 1], q = n.rotation || [0, 0, 0, 1], t = n.translation || [0, 0, 0];
    if (n.matrix) throw Error('GLB nodes with a matrix are not supported; bake the transform');
    if (!n.scale && !n.rotation && !n.translation) continue;
    for (let i = 0; i < position.length; i += 3) {
      position.set(V.add(Q.rot(q, [position[i] * s[0], position[i + 1] * s[1], position[i + 2] * s[2]]), t), i);
      if (normal) normal.set(V.norm(Q.rot(q, [normal[i] / s[0], normal[i + 1] / s[1], normal[i + 2] / s[2]])), i);
    }
  }
  if (!normal) normal = smoothNormals(position, index);

  const images = {}, mat = (json.materials || [])[prim.material] || {}, pbr = mat.pbrMetallicRoughness || {};
  for (const [slot, ref] of [['base', pbr.baseColorTexture], ['normal', mat.normalTexture], ['mr', pbr.metallicRoughnessTexture]]) {
    if (!ref) continue;
    const t = json.textures[ref.index], src = t.extensions && t.extensions.EXT_texture_webp ? t.extensions.EXT_texture_webp.source : t.source, im = json.images[src], v = json.bufferViews[im.bufferView];
    images[slot] = { mime: im.mimeType, data: new Uint8Array(buf, bin.at + (v.byteOffset || 0), v.byteLength) };
  }
  return { position, normal, uv, index, images };
}

function smoothNormals(p, ix) {
  const n = new Float32Array(p.length), at = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  for (let t = 0; t < ix.length; t += 3) { const a = at(ix[t]), f = V.cross(V.sub(at(ix[t + 1]), a), V.sub(at(ix[t + 2]), a)); for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) n[ix[t + k] * 3 + c] += f[c]; }
  for (let i = 0; i < n.length; i += 3) n.set(V.norm([n[i], n[i + 1], n[i + 2]]), i);
  return n;
}

// Asset contract: centred on x and z, standing on y = 0, 1 high. Files that already follow it stay as they are.
export function fitUnit(g) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], p = g.position;
  for (let i = 0; i < p.length; i++) { const c = i % 3; if (p[i] < lo[c]) lo[c] = p[i]; if (p[i] > hi[c]) hi[c] = p[i]; }
  const s = 1 / ((hi[1] - lo[1]) || 1), o = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  if (Math.abs(s - 1) > .02 || Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) > .02) for (let i = 0; i < p.length; i++) p[i] = (p[i] - o[i % 3]) * s;
  return g;
}

// A cheap low-detail index for the shadow maps: every vertex moves to the first vertex of its grid cell,
// triangles that collapse are dropped. The vertex buffer stays shared, so this costs only an index buffer.
export function shadowIndex(g, cells) {
  const p = g.position, rep = new Map(), to = new Uint32Array(p.length / 3), out = [], seen = new Set();
  for (let i = 0; i < to.length; i++) { const k = Math.round(p[i * 3] * cells) + '_' + Math.round(p[i * 3 + 1] * cells) + '_' + Math.round(p[i * 3 + 2] * cells); if (!rep.has(k)) rep.set(k, i); to[i] = rep.get(k); }
  for (let t = 0; t < g.index.length; t += 3) {
    const a = to[g.index[t]], b = to[g.index[t + 1]], c = to[g.index[t + 2]]; if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join(); if (!seen.has(key)) { seen.add(key); out.push(a, b, c); }
  }
  return new Uint32Array(out);
}

// Stand-in for a file that is missing or broken: a plain grey box of the same size as a model.
export function greyBox() {
  const P = [], N = [], U = [], I = [];
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const o = P.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0], n = [0, 0, 0]; v[a] = s * .5; v[(a + 1) % 3] = i * .5; v[(a + 2) % 3] = j * .5; n[a] = s; P.push(v[0], v[1] + .5, v[2]); N.push(...n); U.push((i + 1) / 2, (j + 1) / 2); }
    I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), uv: new Float32Array(U), index: new Uint32Array(I), images: {}, missing: true };
}

// Loads `base/name.glb` for every name. Never rejects: what fails becomes a grey box and one common warning.
export async function loadModels(names, base = 'assets/models') {
  const bad = [];
  const list = await Promise.all(names.map(async name => {
    try {
      const r = await fetch(`${base}/${name}.glb`); if (!r.ok) throw Error(`HTTP ${r.status}`);
      const g = fitUnit(parseGLB(await r.arrayBuffer())); g.bitmaps = {};
      await Promise.all(Object.entries(g.images).map(async ([k, im]) => { g.bitmaps[k] = await createImageBitmap(new Blob([im.data], { type: im.mime }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }));
      return [name, g];
    } catch (e) { bad.push(`${name} (${e.message})`); return [name, greyBox()]; }
  }));
  if (bad.length) console.warn(`Models replaced by grey boxes: ${bad.join(', ')}`);
  return Object.fromEntries(list);
}

// A picture for setTiles or addPlane, or null when it cannot be loaded.
// Colours come premultiplied with alpha, so that the edges of painted planes do not get dark or bright fringes.
export async function loadImage(url) {
  try { const r = await fetch(url); if (!r.ok) throw Error(`HTTP ${r.status}`); return await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'premultiply' }); }
  catch (e) { console.warn(`Picture missing: ${url} (${e.message})`); return null; }
}
