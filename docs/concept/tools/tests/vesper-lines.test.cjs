// Run with node --test docs/concept/tools/tests/vesper-lines.test.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function scene() {
  const box = vm.createContext({});
  for (const file of ['scenery.js', 'cast.js', 'action.js', 'scene.js']) {
    const source = fs.readFileSync(path.resolve(__dirname, '../../demos/vesper-lines', file), 'utf8');
    vm.runInContext(source, box, { filename: file });
  }
  return box;
}

function frame(paint, view) {
  const ops = [];
  const draw = Object.fromEntries(['poly', 'line', 'beam', 'disc'].map(kind => [kind, (...args) => {
    const circle = kind === 'disc';
    const points = circle ? [[args[0], args[1]]] : args[0];
    assert.ok(Array.isArray(points) && points.length >= (circle ? 1 : kind === 'poly' ? 3 : 2), kind);
    for (const xy of points) {
      assert.equal(xy.length, 2);
      assert.ok(xy.every(n => Number.isFinite(n) && Math.abs(n) < 1e5), `invalid ${kind} point`);
    }
    const colourIndex = circle ? 3 : 1;
    assert.match(args[colourIndex], /^#[a-f0-9]{6}$/i);
    if (circle) assert.ok(args[2] > 0 && Number.isFinite(args[2]), 'disc radius');
    if (kind === 'line' || kind === 'beam') assert.ok((args[2] ?? 1) > 0, 'stroke width');
    const alpha = args[circle ? 4 : kind === 'poly' ? 2 : 3] ?? 1;
    assert.ok(Number.isFinite(alpha) && alpha >= 0 && alpha <= 1, `${kind} alpha ${alpha}`);
    // The painter reuses its point buffers on the next frame. Keep the submitted values.
    ops.push(circle ? [kind, ...args] : [kind, Array.from(points, xy => Array.from(xy)), ...args.slice(1)]);
  }]));
  paint(draw, view);
  return ops;
}

test('the 24-second clock wraps both ways and preserves the repeat frame', () => {
  const { VesperScene: s } = scene();
  assert.equal(s.duration, 24);
  for (const [t, wrapped] of [[-1, 23], [24, 0], [30, 6], [48, 0], [1.5, 1.5]]) {
    const v = s.viewAt(t, {});
    assert.equal(v.t, wrapped);
    assert.equal(v.phase, wrapped / s.duration);
  }
  const render = t => frame(s.render, s.viewAt(t, { depth: true, glow: true }));
  assert.deepEqual(render(0), render(24));
  assert.deepEqual(render(-1), render(23));
});

test('parallax separates the scrolling planes and can be flattened', () => {
  const { VesperScene: s } = scene();
  const shift = (depth, layer) => s.viewAt(12, { depth }).offset(layer) - s.viewAt(0, { depth }).offset(layer);
  assert.ok(Math.abs(shift(true, 1)) > Math.abs(shift(true, .2)));
  assert.equal(shift(false, .2), shift(false, 1));
  assert.equal(s.viewAt(6, { depth: false, glow: false }).glow, false);
});

test('scenery and figures submit finite, repeatable geometry and both move', () => {
  const { VesperScene: s, VesperScenery, VesperCast } = scene();
  for (const paint of [VesperScenery, VesperCast]) {
    const render = t => frame(paint, s.viewAt(t, { depth: true, glow: true }));
    const first = render(6);
    assert.ok(first.length > 0 && first.length < 10000, 'bounded draw commands');
    assert.deepEqual(first, render(6));
    assert.notDeepEqual(first, render(7));
    assert.ok(first.some(([op]) => op === (paint === VesperCast ? 'beam' : 'poly')));
    for (const t of [0, 3, 12, 18, 23.99]) render(t);
  }
});

test('both scene routes draw bounded geometry, including the crowded impact and the loop seam', () => {
  const { VesperScene: s, VesperAction: action } = scene();
  const render = (t, mode) => frame(s.render, s.viewAt(t, {mode}));
  for (const {time} of action.cues) {
    const commands = render(time, 'action');
    assert.ok(commands.length > 10 && commands.length < 2000);
    assert.notDeepEqual(commands, render(time, 'greeting'));
  }
  assert.deepEqual(render(0, 'action'), render(24, 'action'));
});
