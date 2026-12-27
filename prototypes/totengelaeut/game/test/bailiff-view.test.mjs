// The bailiff, the price board, the clapper and the counter as pictures, without a browser: every act draws finite numbers, nothing of
// him without him, cross and wave stand where the rules say, the models may all be missing and the view leaves the game alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, DT } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { DUE, summonBailiff } from '../src/sim/bailiff.js';
import { useAssets } from '../src/view/actors.js';
import { BOX, TOR } from '../src/render/renderer.js';
import { createBailiff, doorOf, roundOf } from '../src/view/bailiff.js';
import { createBill } from '../src/view/bill.js';
import { createSecrets } from '../src/view/secrets.js';

const L = LEVELS.cemetery, A0 = L.DUE.arena, BELL = L.MARKS.bell, C = L.DUE.counter;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const stub = has => ({ has: () => has, ids: new Proxy({}, { get: (o, n) => has ? n : undefined }), size: {}, plane: {} });
const fx = new Proxy({}, { get: () => () => {} });
const snapshot = G => JSON.stringify(G, (k, v) => k === 'L' ? undefined : v);
const found = (...eggs) => ({ ...newKeep(), eggs: ['toll', ...eggs] });

function game(x = 345, y = A0.y, keep = found()) {
  const G = create({ keep }); G.en = [];
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 0, f: 1 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
  return G;
}
function summoned(o, x) { const G = game(x); summonBailiff(G); G.ev.length = 0; Object.assign(G.due, o); return G; }

// One picture: everything that is pushed, with every number looked at.
function picture(part, G, near = () => true) {
  const seen = [], P = [], lights = [];
  const add = (mesh, d) => { assert.ok(mesh !== undefined, 'a mesh that is not there'); assert.ok(Array.isArray(d) && d.length === 16 && d.every(Number.isFinite), `${String(mesh)}: ${d}`); seen.push({ mesh, d }); };
  // view.js' own helpers, which other parts of secrets.js draw with
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .06) => add(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, 0, 0, 0, 1, x1 - x0, y1 - y0, z1 - z0, bev, ...c, 0]);
  const seg = (sink, u, w, d0, d1, c, mat = 1) => sink(BOX, [...u.map((q, i) => (q + w[i]) / 2), mat, 0, 0, 0, 1, d0, Math.hypot(...u.map((q, i) => w[i] - q)), d1, 0, ...c, 0]);
  part.draw(G, { box, seg, model: () => false, flame: () => {}, hollow: { whole: [], open: [], front: [] }, roofs: [], jolt: null, a: 1, t: G.t, add, late: add, P, lights, near, cam: { x: G.p.x, y: G.p.y + 3, z: 17 }, px: G.p.x, py: G.p.y });
  assert.ok(P.every(Number.isFinite), 'a spark that is not a number');
  for (const l of lights) assert.ok([l.x, l.y, l.z, l.r, ...l.c].every(Number.isFinite), 'a light that is not a number');
  return { seen, P, lights };
}
// The part has looked at the game for a few ticks without the game moving on; then its picture.
function shown(part, G, n = 1, near) { for (let i = 0; i < n; i++) { part.events(G, fx); part.update(DT, G); G.ev.length = 0; } return picture(part, G, near); }

const OPEN = ['stamp', 'magnet', 'call'];
const ACTS = [
  { act: 'come', at: .5 }, { act: 'come', at: 1.9 }, { act: 'walk', at: .3, goal: 344 }, { act: 'mark', at: 0, from: 338, mark: 345 }, { act: 'mark', at: DUE.stamp.mark * .8, from: 338, mark: 345, y: 1.4 },
  { act: 'stuck', at: .4, mark: 345 }, { act: 'warm', at: .4, hp: 2 }, { act: 'pull', at: 1, hp: 2 }, { act: 'breath', at: 2, hp: 1 }, { act: 'shout', at: .3, hp: 1, wave: 3 },
  ...OPEN.map((why, i) => ({ act: 'open', why, at: .7, hp: 3 - i, mark: 345 })), { act: 'hurt', at: .2, seals: 1 }, { act: 'rest', at: .2, seals: 2 }, { act: 'walk', at: .1, goal: 340, tired: true },
  { st: 'lost', act: 'rest', at: .3, seals: 3 }, { st: 'lost', act: 'rest', at: 2, seals: 3, tired: true }, { st: 'won', act: 'hurt', at: .4, hp: 0 }, { st: 'won', act: 'hurt', at: 2.2, hp: 0 },
];

test('every act draws finite numbers, with and without its models, and the game is left alone', () => {
  for (const has of [true, false]) {
    const A = stub(has); useAssets(A);
    for (const o of ACTS) for (const d of [1, -1]) {
      const part = createBailiff(A), G = summoned({ x: 340, d, ...o }), was = snapshot(G);
      const pic = shown(part, G, 3); assert.ok(pic.seen.length > 20, `${o.act}: nothing drawn`);
      part.camera(G, 16 / 9); part.camera(G, 4 / 3); part.tug(G); part.tremble(G, 1.23);
      assert.equal(snapshot(G), was, `${o.act}: the view changed the game`);
    }
  }
});

test('a whole run of throws and jumps under the view: nothing that is not a number', () => {
  const A = stub(true); useAssets(A);
  const secrets = createSecrets(A), G = summoned({}, 350);
  let s = 7; const dice = () => (s = (s * 16807) % 2147483647) / 2147483647; let k = { ...KEYS };
  for (let i = 0; i < 60 / DT && G.due; i++) {
    if (i % 20 === 0) k = { ...KEYS, l: dice() < .35, r: dice() < .35, jump: dice() < .3, throw: dice() < .3 };
    step(G, k); secrets.events(G, fx); secrets.update(DT, G); if (i % 6 === 0) picture(secrets, G); secrets.camera(G, 1.78);
  }
});

test('nothing of him without him, after a reload, or while he is far away', () => {
  const A = stub(true); useAssets(A);
  const part = createBailiff(A);
  assert.equal(shown(part, game(), 3).seen.length, 0); assert.equal(part.camera(game(), 1.78), null); assert.equal(part.tug(game()), null); assert.equal(part.tremble(game(), 1), 0);
  const G = summoned({ act: 'pull', at: 1, x: 340, hp: 2 }); shown(part, G, 3);
  assert.equal(shown(part, G, 1, () => false).seen.length, 0);
  // a new life and a loaded save: G.due is never saved, and the part keeps nothing of him
  const again = game(345, A0.y, JSON.parse(JSON.stringify(G.keep)));
  assert.equal(shown(part, again, 3).seen.length, 0); assert.equal(shown(createBailiff(A), again, 3).seen.length, 0);
});

test('the door is shut in every act but open, and the three rounds are told apart', () => {
  const G = summoned({});
  for (const act of ['come', 'walk', 'mark', 'stuck', 'warm', 'pull', 'breath', 'shout', 'rest']) assert.equal(doorOf({ ...G.due, act, at: 1 }), 0, act);
  for (const why of OPEN) assert.equal(doorOf({ ...G.due, act: 'open', why, at: .5 }), 1, why);
  assert.deepEqual([3, 2, 1].map(hp => roundOf({ ...G.due, hp })), OPEN);
});

test('the cross lies where the mark is from its first tick, and the wave stands where it takes, as high', () => {
  const A = stub(true); useAssets(A);
  const red = s => (s.mesh === BOX || s.mesh === TOR) && s.d[3] === 5 && s.d[12] === 1 && s.d[13] < .1;
  const G = summoned({ act: 'mark', at: 0, x: 338, from: 338, mark: 345.3 });
  const paint = shown(createBailiff(A), G).seen.filter(s => red(s) && s.d[0] === 345.3 && s.d[1] < A0.y + .3), rings = paint.filter(s => s.mesh === TOR), bars = paint.filter(s => s.mesh === BOX);
  assert.equal(rings.length, 1, 'one ring at the mark'); assert.equal(bars.length, 2, 'two strokes of the X');
  const rim = rings[0].d[8] * (.5 + rings[0].d[11]); // the torus mesh: ring radius .5, tube as thick as its bevel
  assert.ok(Math.abs(rim - DUE.stamp.reach) < .02, `the ring as wide as the stamp takes: ${rim}`);
  for (const bar of bars) { const wide = bar.d[8] * Math.abs(Math.cos(2 * Math.atan2(bar.d[5], bar.d[7]))); assert.ok(wide > DUE.stamp.reach && wide < 2 * DUE.stamp.reach, `the X inside its ring: ${wide}`); }
  for (const wave of [2, 4.5, 7]) {
    const W = summoned({ act: 'shout', at: .3, x: 341, hp: 1, wave });
    const crest = shown(createBailiff(A), W).seen.filter(s => s.mesh === BOX && s.d[3] === 5 && Math.abs(s.d[13] - .84) < 1e-9);
    for (const x of [341 - wave, 341 + wave]) {
      if (x < A0.x0 || x > A0.x1) continue;
      assert.ok(crest.some(s => Math.abs(s.d[0] - x) < 1e-9), `no front at ${x}`);
      const top = Math.max(...crest.filter(s => Math.abs(s.d[0] - x) < .6).map(s => s.d[1] + Math.hypot(s.d[8], s.d[9]) / 2));
      assert.ok(Math.abs(top - A0.y - DUE.call.high) < .2, `top ${top - A0.y}, rule ${DUE.call.high}`);
    }
  }
});

test('the board, the bill, the clapper and the counter: finite, with and without models, after a load, and only looked at', () => {
  for (const has of [true, false]) {
    const A = stub(has); useAssets(A);
    for (const eggs of [[], ['clapper'], ['settled'], ['bailiff'], ['clapper', 'bailiff', 'settled']]) for (const [x, y] of [[BELL.x - 3, A0.y], [C.x, C.y]]) for (const tab of [null, { t: 8, wait: 0, credit: false }, { t: 8, wait: 0, credit: true }]) {
      const part = createBill(A), G = game(x, y, found(...eggs)); if (tab) G.tab = tab; const was = snapshot(G);
      assert.ok(shown(part, G, 40).seen.length > 3, `${eggs} ${x}: nothing drawn`);
      assert.equal(snapshot(G), was, 'the view changed the game');
    }
  }
});

test('the pinned bill goes with the receipt or the victory; the coins, the stamp, the shutter and the tear are finite', () => {
  const A = stub(true); useAssets(A);
  const bill = G => shown(createBill(A), G).seen.filter(s => s.mesh === 'bill').length;
  assert.equal(bill(game(BELL.x - 3)), 1); assert.equal(bill(game(BELL.x - 3, A0.y, found('settled'))), 0); assert.equal(bill(game(BELL.x - 3, A0.y, found('bailiff'))), 0);
  assert.equal(bill(game(BELL.x - 3, A0.y, newKeep())), 0, 'no bill before the first blow');
  const coins = createBill(A), G = game(BELL.x - 3); G.ev.push({ type: 'encore', x: BELL.x, y: BELL.y, paid: 5 }, { type: 'egg', x: BELL.x, y: BELL.y, id: 'clapper' }, { type: 'bailiff', x: BELL.x, y: A0.y, st: 'won' });
  coins.events(G, fx); G.ev.length = 0; for (let i = 0; i < 30; i++) coins.update(DT, G);
  assert.equal(picture(coins, G).seen.filter(s => s.mesh === 'coin').length > 0, true, 'coins on their way');
  const counter = createBill(A), O = game(C.x, C.y); const calm = shown(counter, O, 2).seen.length; O.half = { ...O.half, short: true };
  assert.ok(shown(counter, O, 40).seen.length > calm, 'the shutter came down');
  O.ev.push({ type: 'settled', x: C.x, y: C.y }); shown(counter, O, 15);
});

test('events that others send too are not taken for his: the press in the works, a blow turned aside in another fight', () => {
  const A = stub(true); useAssets(A); let n = 0; const count = new Proxy({}, { get: () => () => { n++; } });
  const G = game(BELL.x - 3), part = createBailiff(A); G.ev.push({ type: 'stamp', x: 0, y: 0 }, { type: 'block', x: 0, y: 0 });
  assert.equal(part.events(G, count), 0); assert.equal(n, 0);
  summonBailiff(G); G.ev.push({ type: 'block', x: 0, y: 0 }); part.events(G, count); assert.ok(n > 0);
});
