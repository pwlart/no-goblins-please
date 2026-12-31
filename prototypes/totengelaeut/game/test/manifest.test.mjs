// The files an area asks for on entry: one that did not come is asked for again the next time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { loadAssets, PLANES, MODELS, VAULT, SECRETS } from '../src/view/manifest.js';
import { AREA_KIT } from '../src/areas.js';

test('a failed area file is asked for again, one that came is not', async () => {
  const asked = [], was = { fetch: globalThis.fetch, bitmap: globalThis.createImageBitmap, warn: console.warn };
  let down = true;
  globalThis.__ASSETS__ = { models: ['tacker'], planes: [...PLANES, 'quarter-far'].map(n => `${n}.webp`), textures: [], light: [] };
  globalThis.createImageBitmap = async () => ({ picture: true });
  globalThis.fetch = async url => {
    asked.push(url); const area = /tacker|quarter-far/.test(url), glb = () => readFileSync(new URL('../assets/models/coin.glb', import.meta.url));
    return area && down ? { ok: false, status: 503 } : { ok: true, blob: async () => ({}), arrayBuffer: async () => { const b = glb(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } };
  };
  console.warn = () => {};
  try {
    const A = await loadAssets({ at: 0, addModel: () => 1, setSimple: f => f(), setTiles() {} }), count = name => asked.filter(u => u.includes(name)).length;
    const more = () => A.more(['tacker'], ['quarter-far']);
    await more();
    assert.deepEqual([A.has('tacker'), A.plane['quarter-far'], count('tacker'), count('quarter-far')], [false, undefined, 1, 1]);
    down = false; await more();
    assert.deepEqual([A.has('tacker'), !!A.plane['quarter-far'], count('tacker'), count('quarter-far')], [true, true, 2, 2]);
    await more(); assert.deepEqual([count('tacker'), count('quarter-far')], [2, 2]);
  } finally { globalThis.fetch = was.fetch; globalThis.createImageBitmap = was.bitmap; console.warn = was.warn; delete globalThis.__ASSETS__; }
});

// What the cemetery fetches after its title must not carry what only the quarter shows.
test('the residents of the flats are fetched with the quarter, not with the secrets of the cemetery', () => {
  for (const n of ['collector', 'widow', 'widowsit', 'husband']) assert.deepEqual([SECRETS.includes(n), AREA_KIT.quarter.models.includes(n)], [false, true], n);
});

// A name without a file is skipped without a word and drawn as a stand-in, so every name is checked here.
const at = p => new URL(`../${p}`, import.meta.url);
test('every model and picture an area lists is on disk', () => {
  for (const [area, kit] of Object.entries(AREA_KIT)) {
    for (const n of kit.models) for (const dir of ['assets/models', 'assets/models/light']) assert.ok(existsSync(at(`${dir}/${n}.glb`)), `${area}: ${dir}/${n}.glb`);
    for (const n of kit.planes) assert.ok(existsSync(at(`assets/planes/${n}.webp`)), `${area}: ${n}.webp`);
  }
});
test('every model the views ask for by name is in a list that loads it', () => {
  const listed = new Set([...MODELS, ...VAULT.models, ...SECRETS, ...Object.values(AREA_KIT).flatMap(k => k.models)]);
  const code = readdirSync(at('src/view')).map(f => readFileSync(at(`src/view/${f}`), 'utf8')).join('\n');
  const lettered = new Set([...code.matchAll(/(?:lettering\(R, |carveSign\(R, |board\()'(\w+)'/g)].map(m => m[1]));
  const asked = [...code.matchAll(/(?:\bmodel\(|\bA\.has\()'(\w+)'[),]/g)].map(m => m[1]).filter(n => !lettered.has(n));
  assert.ok(asked.length > 40, `only ${asked.length} found`);
  assert.deepEqual([...new Set(asked.filter(n => !listed.has(n)))], []);
});
