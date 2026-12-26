import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { secretScript } from '../src/sim/bot.js';

const { MARKS, SECRET, SOLIDS } = LEVELS.cemetery;

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, n, inp = {}) => { for (let i = 0; i < n; i++) step(G, { ...KEYS, ...inp }); };
function onLedge(x, y) {
  const G = create({ check: 1 });
  G.en = [];
  Object.assign(G.p, { x, y, base: y, build: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
  run(G, 2);
  return G;
}
const hit = (G, keys = {}) => { run(G, 1, { ...keys, throw: true }); run(G, 360); assert.equal(G.s.st, 'home'); };

for (const seed of [1, 2, 3, 4, 5]) {
  test(`the scripted run from checkpoint B reaches the secret and the tooth (seed ${seed})`, () => {
    const G = create({ check: 1, seed }), seen = [];
    let i = 0;
    for (; i < 60 * 90 && !G.teeth.length; i++) { step(G, secretScript(G)); seen.push(...G.ev.map(e => e.type)); }
    assert.ok(seen.includes('secret'), `no secret; hero at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}, wall ${G.wall.hits}`);
    assert.ok(seen.includes('tooth'), `no tooth; hero at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
    assert.deepEqual(G.teeth, [SECRET.tooth]);
    assert.equal(seen.filter(t => t === 'wallhit').length, 3);
    assert.ok(G.p.x > MARKS.blankWall.x && G.p.y === SECRET.top, 'he stands in the chamber');
  });
}

test('two hits do not open the wall, the third does', () => {
  const G = onLedge(113.5, SECRET.top);
  hit(G); hit(G);
  assert.equal(G.wall.hits, 2); assert.equal(G.wall.open, 0); assert.ok(!G.wall.off);
  const leap = F => { Object.assign(F.p, { x: 114.4, y: SECRET.top, vx: 6.2 }); run(F, 80, { r: true, jump: true }); return F.p.x > MARKS.blankWall.x && F.p.y === SECRET.top; };
  assert.ok(!leap(G), 'the wall still holds');
  const H = onLedge(113.5, SECRET.top);
  hit(H); hit(H); hit(H);
  assert.equal(H.wall.hits, 3); assert.equal(H.wall.open, 1); assert.ok(H.wall.off);
  assert.ok(leap(H), 'the same leap now lands in the chamber');
});

test('no throw from below the top ledge cracks the wall', () => {
  const spots = [[0, 96, 119], ...SOLIDS.filter(s => s.secret && s.kind === 'ledge' && s.y1 < SECRET.top).map(s => [s.y1, s.x0, s.x1])];
  for (const [y, x0, x1] of spots) for (let x = x0 + .2; x < x1; x += .5) for (const keys of [{}, { u: true }, { d: true }]) {
    const G = onLedge(x, y);
    hit(G, keys);
    assert.equal(G.wall.hits, 0, `from ${x},${y}`);
  }
});

test('the opened wall and the tooth stay after a death', () => {
  const G = create({ check: 1 });
  for (let i = 0; i < 60 * 90 && !G.teeth.length; i++) step(G, secretScript(G));
  G.p.armour = 0; G.p.inv = 0; G.p.y = LEVELS.cemetery.deathY - 1;
  run(G, 200);
  assert.equal(G.deaths, 1); assert.equal(G.p.x, 45.5);
  assert.equal(G.wall.open, 1); assert.ok(G.wall.off);
  assert.deepEqual(G.teeth, [SECRET.tooth]);
});
