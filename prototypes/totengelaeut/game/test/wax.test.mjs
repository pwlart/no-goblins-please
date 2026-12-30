// The candle's body is wax with a light inside: its own material, as bright as its flame is at that moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rig, drawCandle, useAssets } from '../src/view/actors.js';
import { fsMain, lean } from '../src/render/shaders.js';

const drawn = (has, ...a) => { useAssets({ ids: { candle: 9 }, size: {}, has: () => has }); const seen = [], at = drawCandle(new Rig((m, d) => seen.push({ m, d }), [3, 1, 0]), .4, ...a); return { seen, at }; };

test('the candle model is drawn as glowing wax and carries the flicker of its flame', () => {
  for (const k of [.7, 1]) { const { seen } = drawn(true, k), body = seen.find(s => s.m === 9); assert.equal(body.d.length, 16); assert.equal(body.d[3], 14); assert.equal(body.d[15], k); }
  assert.equal(drawn(true).seen[0].d[15], 1);
});
test('the flame stays where it was, with and without the model', () => {
  for (const has of [true, false]) { const { at, seen } = drawn(has, .8); assert.ok(at.every(Number.isFinite)); assert.ok(at[1] > 2.2 && at[1] < 2.4, `${at}`); if (!has) assert.ok(seen.every(s => s.d[3] !== 14)); }
});
test('both sets of shaders know the wax', () => { for (const s of [fsMain, lean(fsMain)]) assert.match(s, /wax=m==14/); });
