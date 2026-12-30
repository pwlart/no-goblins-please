// Blows with weight: the trail, the streaks, the hot wax, the light at a kill. Picture only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAST, KEEP, LIGHT, createBlow, hot } from '../src/view/blow.js';
import { fsStreak, vsStreak } from '../src/render/shaders.js';

const DT = 1 / 60, skull = (o = {}) => ({ st: 'fly', wet: false, x: 0, y: 1, vx: 18, vy: 0, ...o });
const fly = (b, s, n) => { for (let i = 0; i < n; i++) { s.x += s.vx * DT; s.y += s.vy * DT; b.update(s, DT); } };
const shot = (b, head = null) => { const S = [], P = [], lights = []; b.draw(S, P, lights, head); for (const l of [S, P]) assert.ok(l.every(Number.isFinite)); assert.equal(S.length % 16, 0); assert.equal(P.length % 8, 0); return { S, P, lights }; };

test('a fast skull leaves a trail that ends at the skull, a slow, wet or carried one leaves none', () => {
  for (const st of ['fly', 'back']) { const b = createBlow(), s = skull({ st }); fly(b, s, 8); const { S } = shot(b, [s.x, s.y]); assert.ok(S.length, st); assert.ok(S.some((v, i) => i % 16 === 0 && Math.abs(v - s.x) < 1e-9)); }
  for (const o of [{ vx: FAST - 1 }, { wet: true }, { st: 'home' }, { st: 'stolen' }]) { const b = createBlow(); fly(b, skull(o), 8); assert.equal(shot(b).S.length, 0, JSON.stringify(o)); }
});
test('the trail never grows without end, fades by itself, and is gone at once when he has his head back', () => {
  const b = createBlow(), s = skull(); fly(b, s, 30); const some = shot(b).S.length; fly(b, s, 300); assert.ok(shot(b).S.length <= some + 32);
  s.vx = 0; fly(b, s, Math.ceil(KEEP / DT) + 1); assert.equal(shot(b).S.length, 0);
  s.vx = 18; fly(b, s, 8); s.st = 'home'; b.update(s, DT); assert.equal(shot(b).S.length, 0);
});
test('no streak across the picture when the skull is suddenly elsewhere', () => {
  const b = createBlow(), s = skull(); fly(b, s, 5); s.x += 60; fly(b, s, 5);
  const { S } = shot(b, [s.x, s.y]); assert.ok(S.length); for (let i = 0; i < S.length; i += 16) assert.ok(Math.hypot(S[i] - S[i + 8], S[i + 1] - S[i + 9]) <= 2.5);
});
test('a kill lights the place for a moment only, and clear puts everything out', () => {
  const b = createBlow(), s = skull({ st: 'home' }); b.kill(3, 2); let { lights, P } = shot(b); assert.equal(lights.length, 1); assert.equal(P.length, 8); assert.ok(Math.abs(lights[0].x - 3) < 1e-9);
  const k = lights[0].c[0]; b.update(s, LIGHT / 2); assert.ok(shot(b).lights[0].c[0] < k); b.update(s, LIGHT); assert.equal(shot(b).lights.length, 0);
  b.kill(3, 2); fly(b, skull(), 5); b.clear(); const all = shot(b); assert.equal(all.lights.length + all.S.length + all.P.length, 0);
});
test('a spark is longer the faster it is, has an end, and rests without a division by nought', () => {
  const b = createBlow(), len = v => { const S = []; b.spark(S, { x: 0, y: 0, z: 0, vx: v, vy: 0, vz: 0, size: .05, c: [2, 1, .3] }, .8); assert.equal(S.length, 32); assert.ok(S.every(Number.isFinite)); const x = S.filter((_, i) => i % 8 === 0); return Math.max(...x) - Math.min(...x); };
  assert.equal(len(0), 0); assert.ok(len(8) > len(3)); assert.ok(len(500) < .7);
});
test('wax flies hot and cools', () => { const a = hot(0), z = hot(2.6); assert.ok(a[3] > .7 && z[3] < .02); for (let t = 0; t < 2.6; t += .1) assert.ok(hot(t + .1)[3] < hot(t)[3]); assert.ok(Math.abs(z[0] - .62) < .02); });
test('the streak shaders fit together', () => { for (const v of ['u', 'c']) { assert.match(vsStreak, new RegExp(`out vec\\d ${v};`)); assert.match(fsStreak, new RegExp(`in vec\\d ${v};`)); } });
