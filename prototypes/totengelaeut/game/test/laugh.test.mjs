import test from 'node:test';
import assert from 'node:assert/strict';
import { create } from '../src/sim/sim.js';
import { laughing, jawAt, BEATS, LENGTH, LAUGHS, RARE } from '../src/laugh.js';

const at = (x, y, o = {}) => { const G = create({ check: 1 }); Object.assign(G.p, { x, y, vx: 0, vy: 0, ground: true }, o); return G; }, fresh = () => ({ t: -1, done: false, kind: 0 });
const wait = (s, G, sec, idle = 1) => { for (let i = 0; i < sec * 60; i++) laughing(s, G, idle, 1 / 60); return s; };

test('he laughs once, in front of the blank wall, and only after standing still', () => {
  const G = at(115.7, 8.4), s = fresh(); wait(s, G, .1, .3); assert.equal(s.done, false); wait(s, G, .5); assert.ok(s.t > .4);
  wait(s, G, LENGTH); assert.equal(s.t, -1); wait(s, G, 5); assert.equal(s.t, -1);
  for (const [x, y] of [[100, 6], [115.7, 0], [130, 8.4]]) assert.equal(wait(fresh(), at(x, y), 1).done, false);
});
test('anything he does ends it at once', () => {
  for (const o of [{ ground: false }, { thr: .2 }, { dead: 1 }]) { const G = at(115.7, 8.4), s = wait(fresh(), G, .3); assert.ok(s.t >= 0); Object.assign(G.p, o); laughing(s, G, 1, 1 / 60); assert.equal(s.t, -1, JSON.stringify(o)); }
  const s = wait(fresh(), at(115.7, 8.4), .3); laughing(s, at(115.7, 8.4), 0, 1 / 60); assert.equal(s.t, -1);
});
test('a head that lies still laughs where it is, a flying one does not', () => {
  const G = at(115.7, 8.4); Object.assign(G.s, { st: 'fly', vx: 8, vy: 0 }); assert.equal(wait(fresh(), G, 1).done, false); G.s.vx = 0; assert.ok(wait(fresh(), G, .3).t >= 0);
});
test('the jaw opens on every beat and is shut outside the laugh', () => { for (const b of BEATS) assert.ok(jawAt(b + .075) > .6); assert.equal(jawAt(-1), 0); assert.equal(jawAt(LENGTH + .1), 0); });
test('mostly the dry rattle, now and then the other laugh, each with its own jaw', () => {
  const start = r => { const s = fresh(), G = at(115.7, 8.4); laughing(s, G, 1, 1 / 60, () => r); return s; };
  assert.equal(start(RARE).kind, 0); assert.equal(start(.99).kind, 0); assert.equal(start(RARE - .01).kind, 1); assert.ok(RARE > 0 && RARE < .5);
  for (const [kind, L] of LAUGHS.entries()) { for (const [i, b] of L.beats.entries()) { assert.ok(jawAt(b + .04, kind) > .35, `${kind} ${b}`); if (i) assert.ok(jawAt(b - .005, kind) < .25, `shut before ${kind} ${b}`); } assert.equal(jawAt(L.length + .1, kind), 0); }
  const s = start(0), G = at(115.7, 8.4); wait(s, G, LAUGHS[1].length - .1); assert.ok(s.t > 0); wait(s, G, .2); assert.equal(s.t, -1);
});
