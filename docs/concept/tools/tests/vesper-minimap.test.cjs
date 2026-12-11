// The minimap: a pure draw list of the whole level on a small strip, and the way back from a pixel to a world x.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/minimap.js');
const Map = globalThis.VesperMinimap;
const crossing = globalThis.VesperLevels.crossing;

const level = () => ({
  id: 'small', width: 4000, start: { x: 100, y: 400 },
  platforms: [
    { id: 'a', kind: 'ground', layer: 'path', x1: 0, x2: 1000, y: 400 },
    { id: 'b', kind: 'ground', layer: 'back', x1: 1000, x2: 2000, y: 300 },
    { id: 'c', kind: 'block', layer: 'front', x1: 2000, x2: 2400, y: 300, bottom: 400 },
    { id: 'd', kind: 'ground', layer: 'path', x1: 3000, x2: 4000, y: 380 },
  ],
  shelves: [{ id: 's', kind: 'shelf', layer: 'path', x1: 200, x2: 400, y: 330 }],
  entities: [
    { id: 'l1', type: 'lantern', x: 800, y: 400 },
    { id: 'k1', type: 'badge', x: 900, y: 400 },
    { id: 'c1', type: 'candle', x: 500, y: 400 },
    { id: 'bell', type: 'bell', x: 3900, y: 380 },
  ],
});
const state = () => ({ player: { x: 1000, y: 400 }, monsters: [{ id: 'c1', x: 500, y: 400, hp: 2 }, { id: 'c2', x: 600, y: 400, hp: 0 }] });
const options = (extra = {}) => ({ width: 800, height: 60, camera: 1000, viewWidth: 1280, ...extra });
const kinds = (model, kind) => model.items.filter(i => i.kind === kind);

test('the module is frozen', () => {
  assert.ok(Object.isFrozen(Map));
  assert.equal(typeof Map.model, 'function');
  assert.equal(typeof Map.toWorldX, 'function');
});

test('a level 4000 wide on a strip 800 wide has scale 0.2', () => {
  assert.equal(Map.model(level(), state(), options()).scale, 0.2);
});

test('path parts come only from the path layer', () => {
  const path = kinds(Map.model(level(), state(), options()), 'path');
  assert.equal(path.length, 3, 'two ground parts and a shelf; back and front scenery is left out');
  const first = path.find(i => i.w === 200);
  assert.equal(first.x, 0);
  assert.equal(first.w, 1000 * 0.2);
  for (const item of path) assert.ok(item.x >= 0 && item.x + item.w <= 800 + 1e-9 && item.h > 0);
});

test('the view box matches the camera and the view width', () => {
  const [view, ...rest] = kinds(Map.model(level(), state(), options()), 'view');
  assert.equal(rest.length, 0);
  assert.equal(view.x, 200);
  assert.equal(view.w, 1280 * 0.2);
  assert.equal(view.y, 0);
  assert.equal(view.h, 60);
  const end = kinds(Map.model(level(), state(), options({ camera: 99999 })), 'view')[0];
  assert.ok(Math.abs(end.x + end.w - 800) < 1e-9, 'the box never leaves the strip');
  assert.equal(kinds(Map.model(level(), state(), options({ camera: -50 })), 'view')[0].x, 0);
});

test('toWorldX inverts the scale and clamps at both ends', () => {
  const model = Map.model(level(), state(), options());
  assert.equal(Map.toWorldX(model, 0), 0);
  assert.equal(Map.toWorldX(model, 200), 1000);
  assert.equal(Map.toWorldX(model, 800), 4000);
  assert.equal(Map.toWorldX(model, -30), 0);
  assert.equal(Map.toWorldX(model, 5000), 4000);
  for (const x of [0, 123, 2500, 4000]) assert.ok(Math.abs(Map.toWorldX(model, x * model.scale) - x) < 1e-9);
});

test('a dead monster is not listed; the living, markers, bell and courier are', () => {
  const model = Map.model(level(), state(), options());
  assert.equal(kinds(model, 'monster').length, 1);
  assert.equal(kinds(model, 'marker').length, 2, 'the lantern and the badge');
  assert.equal(kinds(model, 'bell').length, 1);
  assert.equal(kinds(model, 'courier').length, 1);
  assert.ok(Math.abs(kinds(model, 'courier')[0].x + kinds(model, 'courier')[0].w / 2 - 200) < 1e-9);
  assert.deepEqual([...new Set(model.items.map(i => i.kind))].sort(), ['bell', 'courier', 'marker', 'monster', 'path', 'view']);
});

test('a level that grew gives a new scale and the same strip', () => {
  const wide = level(); wide.width = 8000;
  const a = Map.model(level(), state(), options()), b = Map.model(wide, state(), options());
  assert.equal(b.scale, 0.1);
  assert.notEqual(a.scale, b.scale);
  assert.equal(kinds(b, 'view')[0].w, 1280 * 0.1);
});

test('a strip of no width gives no NaN or Infinity', () => {
  for (const width of [0, -5, NaN]) {
    const model = Map.model(level(), state(), options({ width, height: 0 }));
    assert.ok(model.scale > 0 && Number.isFinite(model.scale));
    for (const i of model.items) for (const n of [i.x, i.y, i.w, i.h]) assert.ok(Number.isFinite(n));
    assert.ok(Number.isFinite(Map.toWorldX(model, 10)));
  }
  assert.equal(Map.toWorldX({ scale: 0, levelWidth: 4000 }, 10), 0);
});

test('the crossing fits the strip, and the model does not change its input', () => {
  const before = JSON.stringify(crossing);
  const model = Map.model(crossing, { player: { x: 132, y: 409 }, monsters: [] }, options());
  assert.equal(JSON.stringify(crossing), before);
  assert.equal(model.scale, 800 / crossing.width);
  for (const i of model.items) assert.ok(i.x >= -1e-9 && i.x + i.w <= 800 + 1e-9 && i.y >= -1e-9 && i.y + i.h <= 60 + 1e-9, i.kind + ' lies on the strip');
});
