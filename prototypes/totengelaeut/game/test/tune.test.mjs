import test from 'node:test';
import assert from 'node:assert/strict';
import { createTuner, LEVELS } from '../src/render/tune.js';

// A make-believe graphics card: base = milliseconds for the first level; it never shows more than hz pictures a second.
function run(base, secs, { first = 0, hz = 60, gpu = true, t = null } = {}) {
  let level = LEVELS[first], n = 0, clock = 0; const log = []; const tn = t || createTuner(l => { level = l; n++; log.push([+clock.toFixed(2), LEVELS.indexOf(l)]); }, first);
  while (clock < secs) { const ms = base * level.cost, slot = 1000 / hz, dt = Math.ceil(ms / slot - 1e-9) * slot / 1000; clock += dt; tn.step(dt, gpu ? ms : 0); }
  return { at: tn.at, weak: tn.weak, log, tn };
}
const LAST = LEVELS.length - 1;

test('a fast card keeps the best level', () => { const r = run(9, 60); assert.equal(r.at, 0); assert.equal(r.log.length, 0); });
test('7 pictures a second: within two seconds it jumps to a level that fits', () => {
  for (const gpu of [true, false]) { const r = run(135, 20, { gpu }); assert.ok(r.log[0][0] < 2, `first change after ${r.log[0]}`); assert.equal(LEVELS[r.log[0][1]].tier, 'low'); assert.ok(LEVELS[r.at].cost * 135 < 16.7); assert.equal(r.weak, false); }
});
test('even 3 pictures a second are noticed', () => { const r = run(330, 12); assert.ok(r.log[0][0] < 4); assert.equal(r.at, LAST); });
test('a card that is far too weak ends on the last level and says so', () => { const r = run(700, 30); assert.equal(r.at, LAST); assert.equal(r.weak, true); });
test('a little too slow: one level at a time', () => { const r = run(20, 10); assert.deepEqual(r.log.map(l => l[1]), [1]); });
test('a display with 30 pictures a second does not cost quality', () => { const r = run(9, 30, { hz: 30 }); assert.equal(r.at, 0); });
test('one long hitch changes nothing', () => {
  const tn = createTuner(() => assert.fail('changed')); for (let i = 0; i < 900; i++) tn.step(i % 300 === 150 ? .4 : 1 / 60, 9);
});
test('quality comes back after the load is gone, and does not swing', () => {
  let level = LEVELS[0], n = 0; const tn = createTuner(l => { level = l; n++; }); const go = (base, s) => { for (let t = 0; t < s;) { const ms = base * level.cost, dt = Math.ceil(ms / (1000 / 60)) / 60; t += dt; tn.step(dt, ms); } };
  go(60, 8); assert.ok(tn.at > 0); go(8, 200); assert.equal(tn.at, 0); n = 0; go(18, 300); assert.ok(n < 12, `${n} changes`);
});
test('a chosen lower quality is never exceeded', () => { const r = run(2, 120, { first: 5 }); assert.equal(r.at, 5); });
test('no graphics card, 2 seconds a picture: last level after two pictures, then it says so', () => {
  const tn = createTuner(() => {}); tn.step(2); assert.equal(tn.at, 0); tn.step(2); assert.equal(tn.at, LAST); for (let i = 0; i < 4; i++) tn.step(2); assert.equal(tn.weak, true);
});
test('two long pauses with play in between are only hitches', () => { const tn = createTuner(() => assert.fail('changed')); tn.step(2); for (let i = 0; i < 100; i++) tn.step(1 / 60, 9); tn.step(2); });
