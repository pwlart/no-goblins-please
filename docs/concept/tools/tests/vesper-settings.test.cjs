// Display settings may change a paused frame without changing the simulation.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = path.resolve(__dirname, '../../demos/vesper-lines');
const box = vm.createContext({});
for (const name of ['scene', 'action', 'cast', 'play']) {
  const file = path.join(source, name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
}
const { VesperScene: scene, VesperAction: action } = box;

test('headless callers and the controls share the same bounded scene settings', () => {
  const settings = input => {
    const s = scene.viewAt(12, { settings: input }).settings;
    return [s.starDensity, s.orbit, s.decalLimit];
  };
  assert.deepEqual(settings(undefined), [.65, .55, 24]);
  assert.deepEqual(settings({ starDensity: NaN, orbit: Infinity, decalLimit: -Infinity }), [.65, .55, 24]);
  assert.deepEqual(settings({ starDensity: 0, orbit: 0, decalLimit: 0 }), [0, 0, 0]);
  assert.deepEqual(settings({ starDensity: 10, orbit: -1, decalLimit: 500 }), [1, 0, 96]);
  assert.deepEqual(settings({ starDensity: -1, orbit: 3, decalLimit: -5 }), [0, 1, 0]);
  const input = Object.freeze({ starDensity: .123, orbit: .234, decalLimit: 12.1 });
  assert.deepEqual(settings(input), [.123, .234, 12]);
  assert.deepEqual(settings({ decalLimit: 12.6 }), [.65, .55, 13]);
});

for (const [key,initial] of [['critterDensity',.5],['torchParticles',.7],['propMotion',.75]]) {
  test(key+' in the playable scene has a bounded, shared default', () => {
    const s=box.VesperPlay.create(), before=structuredClone(s);
    const density=value=>scene.viewAt(0,{mode:'play',playState:s,settings:{[key]:value}}).settings[key];
    for(const [input,want] of [[undefined,initial],[NaN,initial],[Infinity,initial],[-2,0],[0,0],[.34,.34],[2,1]])
      assert.equal(density(input),want);
    assert.deepEqual(structuredClone(s),before,'display settings leave the game state unchanged');
  });
}

test('the impact cue keeps the newest visible marks on the paving, up to the chosen budget', () => {
  const t = action.cues.find(c => c.kind === 'burst').time;
  const full = structuredClone(action.decalsAt(t, 96));
  assert.ok(full.length > 24 && full.length <= 96, 'the impact cue must show a difference above the default limit');
  for (const limit of [0, 1, 8, 24, 96]) {
    assert.deepEqual(structuredClone(action.decalsAt(t, limit)), full.slice(0, limit));
  }
  for (const [input, take] of [[-5, 0], [1e6, 96], [NaN, 24], [undefined, 24], [12.6, 13]]) {
    assert.deepEqual(structuredClone(action.decalsAt(t, input)), full.slice(0, take));
  }
  for (const [i, mark] of full.entries()) {
    assert.ok([mark.x, mark.y, mark.alpha, mark.born].every(Number.isFinite));
    assert.ok(mark.y >= 405 && mark.y <= 413, 'mark touches the bridge deck');
    assert.ok(mark.born <= t && mark.alpha > 0 && mark.alpha <= 1, 'visible at the selected time');
    if (i) assert.ok(mark.born <= full[i - 1].born, 'most recent marks are retained first');
  }
});

test('marks are time-local and rewind without leaking across the loop', () => {
  const t = 18.5;
  const marks = structuredClone(action.decalsAt(t, 96));
  assert.ok(marks.length > 0);
  for (const time of [0, 3, 5, 23.999, 24, -0.001]) assert.equal(action.decalsAt(time, 96).length, 0);
  for (const time of [t, t - 24, t + 48]) {
    assert.deepEqual(structuredClone(action.decalsAt(time, 96)), marks);
  }
  const after = action.decalsAt(t + .02, 96);
  const same = marks.filter(m => after.some(a => a.born === m.born && a.x === m.x && a.y === m.y));
  assert.ok(same.length > 0, 'surface marks retain their world coordinates as the camera moves');
});

test('lowering the mark budget changes the drawing while the action state stays identical', () => {
  const t = action.cues.find(c => c.kind === 'burst').time;
  const before = structuredClone(action.sample(t));
  function capture(limit) {
    const ops = [];
    const draw = Object.fromEntries(['poly', 'line', 'beam', 'disc'].map(k => [k, (...args) => ops.push([k, ...args])]));
    action.draw(draw, scene.viewAt(t, { mode: 'action', settings: { decalLimit: limit } }));
    return structuredClone(ops);
  }
  const none = capture(0), withMarks = capture(24);
  assert.notDeepEqual(none, withMarks, 'the slider must affect submitted drawing commands');
  assert.deepEqual(capture(0), none);
  assert.deepEqual(structuredClone(action.sample(t)), before);
  assert.ok(before.bursts.some(b => b.particles.length > 0), 'particles are tracked separately');
});
