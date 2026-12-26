import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGLB, fitUnit, shadowIndex } from '../src/render/glb.js';

// Packs a glTF description and one binary buffer into the GLB container.
function pack(json, bin) {
  const text = new TextEncoder().encode(JSON.stringify(json)), jl = Math.ceil(text.length / 4) * 4, bl = Math.ceil(bin.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + jl + 8 + bl), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); out.fill(32, 20, 20 + jl); out.set(text, 20);
  dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true); out.set(bin, 28 + jl);
  return out.buffer;
}
const bytes = (...arrays) => { const n = arrays.reduce((s, a) => s + a.byteLength, 0), o = new Uint8Array(n); let p = 0; for (const a of arrays) { o.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p); p += a.byteLength; } return o; };

const POS = [0, 0, 0, 2, 0, 0, 0, 4, 0], UV = [0, 0, 1, 0, 0, 1], IDX = [0, 1, 2], PIC = [82, 73, 70, 70];
function triangle(change = () => {}) {
  const bin = bytes(new Float32Array(POS), new Float32Array(UV), new Uint16Array([...IDX, 0]), new Uint8Array(PIC));
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ extensions: { EXT_texture_webp: { source: 0 } } }], images: [{ mimeType: 'image/webp', bufferView: 3 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }, { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' }, { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 24 }, { buffer: 0, byteOffset: 60, byteLength: 6 }, { buffer: 0, byteOffset: 68, byteLength: 4 }],
    buffers: [{ byteLength: bin.length }],
  };
  change(json); return pack(json, bin);
}

test('a triangle keeps its positions, uvs, indices and picture', () => {
  const g = parseGLB(triangle());
  assert.deepEqual([...g.position], POS); assert.deepEqual([...g.uv], UV); assert.deepEqual([...g.index], IDX);
  assert.equal(g.images.base.mime, 'image/webp'); assert.deepEqual([...g.images.base.data], PIC);
});
test('missing normals are computed', () => {
  assert.deepEqual([...parseGLB(triangle()).normal], [0, 0, 1, 0, 0, 1, 0, 0, 1]);
});
test('node transforms are applied', () => {
  const g = parseGLB(triangle(j => { j.nodes = [{ children: [1], scale: [2, 2, 2] }, { mesh: 0, translation: [1, 0, 0] }]; }));
  assert.deepEqual([...g.position], [2, 0, 0, 6, 0, 0, 2, 8, 0]);
});
test('fitUnit centres the model, stands it on the ground and makes it 1 high', () => {
  const g = fitUnit(parseGLB(triangle()));
  assert.deepEqual([...g.position], [-.25, 0, 0, .25, 0, 0, -.25, 1, 0]);
});
test('compressed or broken files are refused with a readable message', () => {
  assert.throws(() => parseGLB(triangle(j => { j.extensionsRequired = ['EXT_meshopt_compression']; })), /EXT_meshopt_compression/);
  assert.throws(() => parseGLB(new ArrayBuffer(8)), /not a GLB/);
});
test('the shadow index drops triangles smaller than a cell', () => {
  const g = { position: new Float32Array([0, 0, 0, .001, 0, 0, 0, .001, 0, 1, 0, 0, 0, 1, 0]), index: new Uint32Array([0, 1, 2, 0, 3, 4]) };
  assert.equal(shadowIndex(g, 16).length, 3);
});
