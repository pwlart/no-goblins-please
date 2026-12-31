// The tomb, the water, the niche and the chain moment as pictures, without a browser: what is drawn from the state, what a
// loaded save shows, and that the view leaves the game alone. Literal test names: the runner cuts this file into parts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, DT } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { useAssets } from '../src/view/actors.js';
import { BOX } from '../src/render/renderer.js';
import { createSecrets } from '../src/view/secrets.js';
import { carve } from '../src/view/deep.js';
import { giftLinks, giftCamera, giftPose, giftSkull, LINKS } from '../src/view/gift.js';
import { GIFT } from '../src/sim/gift.js';

const L = LEVELS.cemetery, { tomb: T, board: BOARD, niche: NICHE } = L.DEEP, SAFE = L.SAFES[0], END = GIFT.at(-1)[1];
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const stub = has => ({ has: () => has, ids: new Proxy({}, { get: (o, n) => has ? n : undefined }), size: {} });
const A = stub(true), BARE = stub(false);
useAssets(A);

const place = (G, x, y = 0, f = 1) => { const p = G.p, s = G.s; Object.assign(p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 0, f }); Object.assign(s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); };
function at(x, y = 0, keep) { const G = create({ keep }); G.en = []; place(G, x, y); return G; }
const found = (...eggs) => ({ ...newKeep(), eggs });
const hollow = () => { const list = [{ m: 'box', d: [80, 2, 0, 1, 0, 0, 0, 1, 2, 2, .5, 0, .3, .3, .3, 0] }]; return { whole: list, open: list, front: list }; };

// One picture: everything that is pushed, with every number looked at. near: what the camera sees.
function picture(secrets, G, { near = () => true, a = 1, roofs = [], R, assets = A } = {}) {
  const seen = [], P = [], lights = [], flames = [];
  const add = (mesh, d) => { assert.ok(mesh !== undefined, 'a mesh that is not there'); assert.ok(Array.isArray(d) && d.length === 16 && d.every(Number.isFinite), `${String(mesh)}: ${d}`); seen.push({ mesh, d: d.slice() }); };
  // view.js' own helpers, for the parts that draw with them (high.js)
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .06) => add(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, 0, 0, 0, 1, x1 - x0, y1 - y0, z1 - z0, bev, ...c, 0]);
  const seg = (sink, u, w, d0, d1, c, mat = 1) => sink(BOX, [...u.map((q, i) => (q + w[i]) / 2), mat, 0, 0, 0, 1, d0, Math.hypot(...u.map((q, i) => w[i] - q)), d1, 0, ...c, 0]);
  const model = (n, x, y, z, h, q, c, em) => assets.has(n) && (add(assets.ids[n], [x, y, z, 10, ...(q || [0, 0, 0, 1]), h, h, h, 0, ...(c || [1, 1, 1]), em || 0]), true);
  secrets.draw(G, { jolt: null, box, seg, model, a, t: G.t, add, late: add, P, lights, near, roofs, R, flame: (...v) => flames.push(v), hollow: hollow(), cam: { x: G.p.x, y: G.p.y + 2, z: 9 } });
  assert.ok(P.every(Number.isFinite), 'a spark that is not a number');
  for (const l of lights) assert.ok([l.x, l.y, l.z, l.r, ...l.c].every(Number.isFinite), 'a light that is not a number');
  assert.ok(flames.flat().every(Number.isFinite));
  return { seen, P, lights, of: m => seen.filter(s => s.mesh === m) };
}
const fx = new Proxy({}, { get: () => () => {} });
// One step of the game and of the view, and its picture.
function frame(secrets, G, inp, o) { step(G, { ...KEYS, ...inp }); secrets.events(G, fx); secrets.update(DT, G); return picture(secrets, G, o); }
const snapshot = G => JSON.stringify(G, (k, v) => k === 'L' ? undefined : v);

// The tomb from the open door to the lodger and out again; the two knocks on the gutter until the board stands.
function tour(assets) {
  const secrets = createSecrets(assets), seen = [];
  let G = at(75);
  const play = (n, inp = {}) => { for (let i = 0; i < n; i++) { const before = frame(secrets, G, typeof inp === 'function' ? inp(i) : inp, { assets }); seen.push(before); } };
  play(30, { r: true }); play(60); G.half.tomb.t = 39.9; play(60); // shut, then the lid lifts out of mercy
  place(G, 80.2); play(6, { d: true, throw: true }); play(420);
  assert.ok(G.keep.eggs.includes('tenant'), 'the lever was not reached');
  G = at(126.5); play(60); play(3, { throw: true });
  for (let i = 0; i < 400 && G.s.st !== 'home'; i++) play(1);
  place(G, 126.5); play(3, { throw: true }); play(400);
  assert.ok(G.keep.eggs.includes('board'), 'the board did not come');
  G = at(NICHE.x - 2.4, NICHE.y); G.p.armour = 0; play(30); play(50, { r: true });
  return { seen, secrets, G };
}

test('the tomb, the water and the niche draw nothing that is not a number, with every model and with none', () => {
  for (const assets of [A, BARE]) { useAssets(assets); const { seen } = tour(assets); assert.ok(seen.some(p => p.seen.length > 100)); }
  useAssets(A);
});

test('the chain moment draws nothing that is not a number, with every model and with none', () => {
  for (const assets of [A, BARE]) {
    useAssets(assets);
    const secrets = createSecrets(assets), G = at(SAFE.x0 - 2.4, SAFE.y0);
    G.knocking = { i: 0, n: SAFE.knocks, t: 2.5 - 2 / 60 };
    let most = 0;
    for (let i = 0; i < 60 * (END + 2); i++) most = Math.max(most, frame(secrets, G).seen.length);
    assert.equal(G.phase, 'play'); assert.ok(most >= LINKS, `${most}`);
  }
  useAssets(A);
});

test('nothing is drawn while he is far away', () => {
  const secrets = createSecrets(A);
  for (const eggs of [[], ['tenant', 'board']]) {
    const G = at(20, 0, found(...eggs)); frame(secrets, G);
    const p = picture(secrets, G, { near: () => false });
    assert.deepEqual([p.seen.length, p.P.length, p.lights.length], [0, 0, 0]);
  }
});

test('a loaded save shows the finished state at once, and it does not move on', () => {
  const G = at(80, 0, found('tenant', 'board')), secrets = createSecrets(A);
  const still = () => { const p = picture(secrets, G); return { tenant: p.of('tenant-body').length + p.of('tenant').length, board: Math.min(...p.seen.filter(s => Math.abs(s.d[1] - (BOARD.y - .14)) < .01 && Math.abs(s.d[9] - .26) < .01).map(s => s.d[0] - s.d[8] / 2)) }; };
  secrets.update(DT, G); const first = still();
  assert.equal(first.tenant, 0);
  assert.ok(Math.abs(first.board - (BOARD.x + .7 - BOARD.out + .07)) < .03, `the board starts at ${first.board}`); // the planks, behind the iron edge
  for (let i = 0; i < 200; i++) frame(secrets, G);
  assert.deepEqual(still(), first);
});

test('the lodger shows himself after the latch and only then, and a later visit finds him gone', () => {
  const body = p => p.of('tenant-body').length + p.of('tenant').length;
  const { seen, secrets, G } = tour(A);
  assert.ok(seen.some(p => body(p) > 0));
  const H = at(80, 0, G.keep); secrets.reset();
  for (let i = 0; i < 400; i++) assert.equal(body(frame(secrets, H)), 0);
});

test('while the room lies open the rain stays out, and only then', () => {
  const secrets = createSecrets(A), G = at(75), roofs = [{ x0: 1, x1: 2, y0: 3, y1: 4 }];
  let set = null; const R = { setRoofs: r => { set = r; } }, look = () => frame(secrets, G, {}, { roofs, R });
  look(); assert.equal(set.length, 1);
  place(G, 80); for (let i = 0; i < 60; i++) look(); assert.equal(set.length, 2);
  place(G, 40); for (let i = 0; i < 60; i++) look(); assert.equal(set.length, 1);
});

test('the view leaves the game as it found it', () => {
  const secrets = createSecrets(A);
  for (const [x, y, keys] of [[75, 0, { r: true }], [126.5, 0, { throw: true }], [NICHE.x, NICHE.y, {}], [SAFE.x0 - 2.4, SAFE.y0, {}]]) {
    const G = at(x, y); if (x === SAFE.x0 - 2.4) G.knocking = { i: 0, n: SAFE.knocks, t: 2.5 - 2 / 60 };
    for (let i = 0; i < 90; i++) {
      step(G, { ...KEYS, ...keys });
      const before = snapshot(G);
      secrets.events(G, fx); secrets.update(DT, G); picture(secrets, G, { a: .5 }); giftCamera(G); giftPose(G); giftSkull(G);
      assert.equal(snapshot(G), before);
    }
  }
});

test('the chain: never too many links, none across his face, none that leaps', () => {
  for (const [x, f] of [[SAFE.x0 - 2.4, 1], [SAFE.x1 + 1.8, -1], [SAFE.x0 - 11, 1]]) {
    const G = at(x, SAFE.y0); G.p.f = f; G.gift = { t: 0, x: (SAFE.x0 + SAFE.x1) / 2, f };
    let last = new Map(), worst = 0;
    for (let i = 0; i <= END * 60; i++) {
      G.gift.t = i / 60;
      const { links, skull, nape, m } = giftLinks(G, G.gift.t);
      const sources = [m.d > 7.5 ? [G.p.x + f * 7.5, G.p.y + 2.3] : m.mouth, nape]; // out of the safe (or from that way), or out of his neck
      assert.ok(links.length <= 90);
      for (const l of links) {
        assert.ok(!(Math.abs(l.p[0] - skull[0]) < .4 && Math.abs(l.p[1] - skull[1]) < .38 && l.p[2] > -.3), `a link across his face at ${G.gift.t.toFixed(2)}`);
        const was = last.get(l.i); if (was) worst = Math.max(worst, Math.hypot(l.p[0] - was[0], l.p[1] - was[1]));
      }
      for (const l of links) if (!last.has(l.i)) assert.ok(sources.some(q => Math.hypot(l.p[0] - q[0], l.p[1] - q[1]) < .8), `link ${l.i} out of nowhere at ${G.gift.t.toFixed(2)}`);
      last = new Map(links.map(l => [l.i, l.p]));
    }
    assert.ok(worst < .75, `a link leaps ${worst.toFixed(2)} in one tick`);
    assert.equal(last.size, 0, 'the last links slip into his collar: at the end none is left to fall');
  }
});

test('ended early by a key, the links fall and are gone within a second and a half', () => {
  const secrets = createSecrets(A), G = at(SAFE.x0 - 2.4, SAFE.y0), links = p => p.of('link').length;
  G.knocking = { i: 0, n: SAFE.knocks, t: 2.5 - 2 / 60 };
  const o = { near: x => x > SAFE.x0 - 20 }; // the chain on the bucket is out of sight
  for (let i = 0; i < 150; i++) frame(secrets, G, {}, o);
  assert.equal(G.phase, 'gift');
  frame(secrets, G, { jump: true }, o);
  assert.equal(G.gift, undefined);
  assert.ok(links(frame(secrets, G, {}, o)) > 40, 'gone at once');
  for (let i = 0; i < 90; i++) frame(secrets, G, {}, o);
  assert.equal(links(frame(secrets, G, {}, o)), 0);
  assert.equal(giftCamera(G), null); assert.equal(giftPose(G), null); assert.equal(giftSkull(G), null);
});

test('carving the big tomb takes nothing away from him who stands outside', () => {
  const box = (x0, x1, y0, y1, z0, z1) => ({ m: BOX, d: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 1, 0, 0, 0, 1, x1 - x0, y1 - y0, z1 - z0, .1, 1, 1, 1, 0] });
  const list = [box(0, 1, 0, 1, 0, 1), box(T.door.x0, T.room.x1 + 1, 0, 8, -2, .5)];
  const out = carve(list, 1, T);
  assert.equal(list.length, 1);
  assert.ok(out.front.length && out.open.length && out.whole.length);
  const volume = set => set.reduce((s, p) => s + p.d[8] * p.d[9] * p.d[10], 0);
  assert.ok(Math.abs(volume(out.open) + volume(out.front) - volume(out.whole)) < 1e-6);
});
