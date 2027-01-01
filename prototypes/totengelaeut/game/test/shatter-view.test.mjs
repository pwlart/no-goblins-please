// The fifth encore as a picture, without a browser: the bell's own file cut into its pieces, where they come to lie, every state
// draws finite numbers with and without models, he stands in front of all of it, the cheap bell and its end, and the view leaves
// the game alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, step, DT } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { SHATTER } from '../src/sim/shatter.js';
import { parseGLB, fitUnit } from '../src/render/glb.js';
import { AREA_KIT } from '../src/areas.js';
import { useAssets } from '../src/view/actors.js';
import { Q } from '../src/math.js';
import { createShatter, cutBell, lies, falling, BELL, CHEAP, PIECES, FRONT } from '../src/view/shatter.js';

const L = LEVELS.cemetery, B = L.MARKS.bell, FLOOR = 22.4;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const file = readFileSync(new URL('../assets/models/bell.glb', import.meta.url));
const bell = fitUnit(parseGLB(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)));
function cut() {
  const parts = [], out = {}; cutBell('bell', bell, { bell: 'bell' }, { addPart: (name, of, ix) => { parts.push({ name, of, ix }); return name; } }, out);
  return { parts, shards: out.shards };
}

test('the bell is cut into its nine pieces: every triangle once, nothing lost', () => {
  const { parts, shards } = cut();
  assert.equal(shards.length, PIECES); assert.equal(parts.length, PIECES);
  assert.equal(parts.reduce((n, p) => n + p.ix.length, 0), bell.index.length);
  for (const p of parts) assert.ok(p.ix.length >= 3 * 100, `${p.name}: a crumb, ${p.ix.length / 3} triangles`);
});

test('the splinter is with him in every area: each hit rings and glints there', () => {
  for (const id of Object.keys(LEVELS)) if (AREA_KIT[id]) {
    const G = create({ area: id }); assert.ok(!AREA_KIT[id].cues(G).splinter, id); G.keep.eggs.push('shatter'); assert.equal(AREA_KIT[id].cues(G).splinter, 1, id);
    let sparks = 0; const part = createShatter({ ids: {}, has: () => false }); G.ev = [{ type: 'kill', x: G.p.x, y: G.p.y }];
    part.events(G, { sparks: (x, y, n) => { sparks += n; }, puff() {} }); assert.ok(sparks > 0, id);
    const S = []; part.draw(G, { P: [], S, near: () => false }); assert.ok(S.length > 0, id);
  }
});

test('the pieces of either bell lie on the floor, and behind him', () => {
  const { shards } = cut();
  for (const H of [BELL.H, CHEAP.H]) shards.forEach((s, i) => {
    const { q, at } = lies(s, i, B.x, FLOOR, H), world = s.pts.map(v => Q.rot(q, v).map((c, k) => at[k] + c * H));
    assert.ok(Math.max(...world.map(w => w[2])) <= FRONT + 1e-6, `piece ${i} stands before him`);
    assert.ok(Math.abs(Math.min(...world.map(w => w[1])) - FLOOR) < .05, `piece ${i} hangs or sinks`);
    assert.ok(world.every(w => w[0] > B.x - 7 && w[0] < B.x + 6), `piece ${i} left the tower`);
  });
});

test('the fall starts where the bell hangs and ends on the floor, behind him', () => {
  for (const [H, top] of [[BELL.H, BELL.TOP], [CHEAP.H, CHEAP.TOP]]) {
    assert.ok(Math.abs(falling(0, B.x, FLOOR, H, top).o[1] - (top - BELL.hang * H)) < 1e-9);
    const down = falling(SHATTER.hit, B.x, FLOOR, H, top); assert.ok(Math.abs(down.o[1] - FLOOR) < 1e-9); assert.equal(down.o[2], BELL.land);
    let last = 1e9; for (let t = 0; t <= SHATTER.hit; t += DT) { const y = falling(t, B.x, FLOOR, H, top).o[1]; assert.ok(y <= last + 1e-9, 'it went up again'); last = y; }
  }
});

// One picture: everything that is pushed, with every number looked at.
function picture(part, G) {
  const seen = [], P = [], S = [], lights = [];
  const add = (mesh, d) => { assert.ok(mesh !== undefined, 'a mesh that is not there'); assert.ok(Array.isArray(d) && d.length === 16 && d.every(Number.isFinite), `${String(mesh)}: ${d}`); seen.push({ mesh, d }); };
  part.draw(G, { t: G.t, add, late: add, P, S, lights, near: () => true, cam: { x: G.p.x, y: 27, z: 15 }, R: null });
  assert.ok(P.every(Number.isFinite), 'a spark that is not a number'); assert.equal(P.length % 8, 0);
  assert.ok(S.every(Number.isFinite), 'a streak that is not a number'); assert.equal(S.length % 16, 0);
  for (const l of lights) assert.ok([l.x, l.y, l.z, l.r, ...l.c].every(Number.isFinite), 'a light that is not a number');
  return { seen, P, S, lights };
}
const stub = (has, shards) => ({ has: () => has, ids: new Proxy({}, { get: (o, n) => has ? n : undefined }), size: {}, plane: {}, shards, more: () => {} });
const fx = new Proxy({}, { get: () => () => {} });
const snapshot = G => JSON.stringify(G, (k, v) => k === 'L' ? undefined : v);
function game(...eggs) {
  const G = create({ check: 5, keep: { ...newKeep(), eggs: ['toll', ...eggs], chain: false } }); G.en = []; G.form.st = 'done';
  const x = B.x - 3.2; Object.assign(G.p, { x, y: FLOOR, base: FLOOR, vx: 0, vy: 0, ground: true, build: 0, f: 1 }); Object.assign(G.s, { st: 'home', x, y: FLOOR + 1.3, vx: 0, vy: 0 });
  return G;
}
// the peal as the rules leave it after n blows, the fall t seconds old
const peal = (G, n, t, given) => { G.half = { ...G.half, peal: { n, ...(t !== undefined && { t }), ...(given && { given: true }) } }; return G; };
const TIMES = [0, .2, .5, .9, 1, 1.2, 1.8, 2.7, 3.4, 4.75, 5.2, 6, 6.8, 7.2, 8, 9, 10, 11, 12.5, 30];

test('every state of it draws finite numbers, with and without its models, and the game is left alone', () => {
  for (const has of [true, false]) {
    const A = stub(has, has ? cut().shards : undefined); useAssets(A);
    for (const eggs of [[], ['shatter'], ['shatter', 'clapper']]) {
      const states = [...[0, 1, 2, 3, 4].map(n => peal(game(...eggs), n)), ...TIMES.map(t => peal(game(...eggs), 5, t, t >= SHATTER.gift))];
      for (const G of states) {
        const part = createShatter(A), was = snapshot(G);
        G.ev.push({ type: 'shatter', x: B.x, y: B.y }, { type: 'bellcrash', x: B.x, y: B.y }, { type: 'tribute', x: G.p.x, y: G.p.y }, { type: 'kill', x: 3, y: 4 });
        part.events(G, fx); G.ev.length = 0;
        for (let i = 0; i < 3; i++) { part.update(DT, G); picture(part, G); }
        part.camera(G, 16 / 9); part.camera(G, 4 / 3); part.sky(G); part.town(G); part.tug(G); part.gone(G);
        assert.equal(snapshot(G), was, 'the view changed the game');
      }
    }
  }
});

test('before the third blow nothing is added; then cracks, more with every blow', () => {
  const A = stub(true); useAssets(A);
  const count = n => picture(createShatter(A), peal(game(), n)).seen.length;
  assert.equal(count(0), 0); assert.equal(count(1), 0);
  assert.ok(count(2) > 0); assert.ok(count(3) > count(2)); assert.ok(count(4) > count(3));
});

test('view.js hangs no bell while it lies or after it was broken once; the cheap one is drawn in its place', () => {
  const A = stub(true); useAssets(A); const part = createShatter(A);
  assert.equal(part.gone(game()), false); assert.equal(part.gone(peal(game(), 4)), false);
  assert.equal(part.gone(peal(game(), 5, 0)), true); assert.equal(part.gone(game('shatter')), true);
  assert.ok(picture(part, game('shatter')).seen.some(s => s.mesh === 'bell'), 'no cheap bell');
});

test('nothing of it at rest: no camera, no sky, no town, no wind', () => {
  const A = stub(true); useAssets(A); const part = createShatter(A), G = game('shatter');
  assert.equal(part.camera(G, 1.78), null); assert.equal(part.sky(G), null); assert.equal(part.town(G), null); assert.equal(part.tug(G), null);
});

test('a whole fifth encore with real throws under the view', () => {
  const A = stub(true, cut().shards); useAssets(A);
  const part = createShatter(A), G = game('bailiff'); let drawn = 0; // free of charge
  const run = (n, inp = {}) => { for (let i = 0; i < n; i++) { step(G, { ...KEYS, ...(typeof inp === 'function' ? inp(i) : inp) }); part.events(G, fx); part.update(DT, G); if (i % 6 === 0) drawn += picture(part, G).seen.length; part.camera(G, 1.78); } };
  const x = G.p.x;
  for (let i = 0; i < 5; i++) { Object.assign(G.p, { x, y: FLOOR, base: FLOOR, vx: 0, vy: 0, ground: true }); Object.assign(G.s, { st: 'home', x, y: FLOOR + 1.3, vx: 0, vy: 0 }); run(60); run(60, k => ({ u: true, throw: k === 0 })); run(60, k => ({ throw: k === 0 })); }
  assert.ok(G.half?.peal?.t !== undefined, 'it did not fall');
  run(Math.round((SHATTER.end + 4) / DT));
  assert.ok(drawn > 1000); assert.ok(G.keep.eggs.includes('shatter'));
});
