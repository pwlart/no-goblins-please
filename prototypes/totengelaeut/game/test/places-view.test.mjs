// The picture of the roofs, the office and the cabin (view/roofs.js, office.js, cabin.js), through the whole of view.js:
// the game from sim/, a renderer that only takes note of what a picture is made of.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createView } from '../src/view/view.js';
import { doorAngle } from '../src/view/office.js';
import { openSky } from '../src/view/world.js';
import { create, step } from '../src/sim/sim.js';
import { grip } from '../src/sim/grip.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { SECRETS } from '../src/view/manifest.js';

const LEVEL = LEVELS.cemetery, { OFFICE, CABIN, ROOFTOPS, MARKS } = LEVEL;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
globalThis.__ASSETS__ = { models: [], light: [], textures: [], planes: [] };
const anything = () => new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] ??= anything())), apply: () => anything() });

async function picture({ models = false } = {}) {
  const R = anything(), warn = console.warn; let frame = null;
  R.size = () => [1280, 720]; R.lists = () => Array.from({ length: 600 }, () => []); R.frame = f => { frame = f; };
  globalThis.document ||= { createElement: () => anything() };
  console.warn = () => {}; const v = await createView(R, { fg: anything(), laugh: anything(), level: LEVEL }); console.warn = warn;
  if (models) [...SECRETS, 'breastplate', 'coin'].forEach((n, i) => { v.A.ids[n] = 300 + i; });
  // A step of the game with what the view hears of it, as the loop does it.
  const run = (G, n, inp = {}) => { for (let i = 0; i < n; i++) { const k = { ...KEYS, ...(typeof inp === 'function' ? inp(i) : inp) }; step(G, k); v.events(G, k); v.update(G, 1 / 60); } };
  const shoot = G => { const before = JSON.stringify(G); v.draw(G, 1); assert.equal(JSON.stringify(G), before, 'the view writes nothing into the game'); return read(frame); };
  return { v, run, shoot };
}
// Everything a picture is made of, checked for numbers on the way.
function read(f) {
  const items = [];
  for (const lists of [f.lists, f.walls]) lists.forEach((l, m) => { assert.equal(l.length % 16, 0, `mesh ${m}: sixteen numbers each`); for (let i = 0; i < l.length; i += 16) items.push({ m, d: l.slice(i, i + 16) }); });
  for (const { m, d } of items) assert.ok(d.every(Number.isFinite), `mesh ${m}: ${d}`);
  assert.ok(f.parts.every(Number.isFinite), 'particles'); assert.ok([...f.lp, ...f.lc, ...f.eye, ...f.at, ...f.moon].every(Number.isFinite), 'lights and eye');
  const dots = []; for (let i = 0; i < f.parts.length; i += 8) dots.push(f.parts.slice(i, i + 8));
  return { ...f, items, dots, near: (x, y, r = 1.5) => items.filter(({ d }) => Math.abs(d[0] - x) < r && Math.abs(d[1] - y) < r) };
}
function put(G, x, y, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, f, ground: true, on: null, build: 0, inv: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
}
function at(x, y, keep = newKeep()) {
  const G = create({ keep: { ...keep, chain: true }, grip: grip(3) });
  G.keep.chain = true; G.en = []; G.form.st = 'done';
  put(G, x, y); return G;
}
const ALOFT = { basket: [105.4, 60], tiles: [114, 60], climb: [171, 72], top: [119, 78], office: [566, 50] };
const GROUND = { start: [3, 0], underTiles: [105, 0], underOffice: [215, 3], door: [325.5, 3] };

test('over the clouds and in the office the ground is not drawn, and from the ground nothing of up there', async () => {
  for (const models of [false, true]) {
    const s = await picture({ models });
    for (const [name, [x, y]] of Object.entries(ALOFT)) {
      s.v.snap(); const G = at(x, y); s.run(G, 30); const f = s.shoot(G);
      const low = f.items.filter(i => i.d[1] < 40 && i.d[3] !== 13), dots = f.dots.filter(d => d[1] < 40);
      assert.deepEqual(low.slice(0, 3), [], `${name}: ${low.length} things of the ground`); assert.equal(dots.length, 0, `${name}: particles of the ground`);
      assert.ok(f.items.length > 40, `${name}: something is there`);
    }
    for (const [name, [x, y]] of Object.entries(GROUND)) {
      s.v.snap(); const G = at(x, y); s.run(G, 30); const f = s.shoot(G);
      const high = f.items.filter(i => i.d[1] > 45);
      assert.deepEqual(high.slice(0, 3), [], `${name}: ${high.length} things from up there`);
    }
  }
});

test('up there is no rain, no lightning and no night, and in the office neither', async () => {
  const s = await picture();
  for (const [name, [x, y]] of Object.entries(ALOFT)) {
    s.v.snap(); const G = at(x, y); s.run(G, 10); G.ev.push({ type: 'lightning', x, y }); s.v.events(G, KEYS); s.v.update(G, .02); const f = s.shoot(G);
    assert.equal(openSky(MARKS, G.p), 0, `${name}: no rain heard`); assert.equal(f.rain, 0, name); assert.equal(f.flash, 0, name); assert.equal(f.lightning.k, 0, name); assert.equal(f.wet, 0, name);
    const e = s.v.ears(G); assert.equal(e.rain, 0); assert.ok(!e.vaultNear, `${name}: no vault`);
  }
  s.v.snap(); const G = at(...GROUND.underOffice); s.run(G, 10); assert.ok(s.shoot(G).rain > .5, 'below it rains as ever');
});

test('the office holds the camera, not the tower\'s view at the same x', async () => {
  const s = await picture();
  for (const x of [561, 566, 571]) {
    s.v.snap(); const G = at(x, 50); s.run(G, 120);
    assert.ok(s.v.cam.y > 50 && s.v.cam.y < 55, `${x}: ${s.v.cam.y}`); assert.ok(Math.abs(s.v.cam.x - 566) < 1.5, `${x}: ${s.v.cam.x}`);
  }
});

test('the door stands shut, rocks and comes to rest at the first knock, and goes half round at the second', async () => {
  assert.equal(doorAngle(undefined, OFFICE), 0); assert.equal(doorAngle({}, OFFICE), 0);
  const rock = t => Math.abs(doorAngle({ stone: { t } }, OFFICE));
  const early = Math.max(...Array.from({ length: 60 }, (_, i) => rock(i / 60)));
  assert.ok(early > .6, `plainly: ${early}`); assert.ok(rock(3) > .1, 'still ajar while the second knock counts'); assert.ok(rock(OFFICE.again) < .02, 'shut when it no longer does');
  assert.ok(Math.abs(doorAngle({ turn: { t: OFFICE.t } }, OFFICE) + Math.PI) < 1e-9);
  const s = await picture(), G = at(326, 3), doorAt = f => f.near(328.4, 4.3, .8).map(i => i.d.join()).join();
  s.run(G, 30); const shut = doorAt(s.shoot(G));
  G.half.stone = { t: .35 }; const open = s.shoot(G); assert.notEqual(doorAt(open), shut, 'it moves');
  delete G.half.stone; G.half.turn = { t: .9 }; assert.notEqual(doorAt(s.shoot(G)), doorAt(open));
});

test('tiles are still without the head, crack under him with it, and are gone while broken', async () => {
  const s = await picture(), tileOf = G => G.solids.find(o => o.tile && o.x0 <= 114 && o.x1 >= 114);
  const G = at(114, 60); G.s.st = 'fly'; Object.assign(G.s, { x: 108, y: 64, vx: 0, vy: 0 });
  const t = tileOf(G), mid = (t.x0 + t.x1) / 2, shown = f => f.near(mid, t.y1 - .25, (t.x1 - t.x0) / 2 + .1).filter(i => Math.abs(i.d[1] - t.y1 + .25) < .4 && i.d[2] > -1) /* not the roof behind */;
  const still = shown(s.shoot(G)); assert.ok(still.length > 3, 'a tile is there');
  put(G, mid, t.y1); G.p.on = t; G.half = { roof: { x: 110, y: 60, t: 1, falls: 0, h: .2 } }; const cracked = shown(s.shoot(G));
  assert.ok(cracked.length > still.length, 'cracks');
  put(G, 107, 60); t.off = true; t.gone = 2; assert.ok(shown(s.shoot(G)).length < 2, 'nothing where it broke');
});

test('the shroud hangs under the gap before anyone has fallen', async () => {
  const s = await picture(), G = at(114, 60); s.run(G, 5);
  assert.ok(s.shoot(G).items.filter(i => i.d[0] > 111 && i.d[0] < 118 && i.d[1] < 57 && i.d[1] > 55).length > 6);
});

// Where he is drawn: the ember between his ribs, which the picture without models shows (view/actors.js, drawHero).
const ember = f => f.items.find(i => i.d[3] === 5 && Math.abs(i.d[8] - .09) < .02 && i.d[12] === 1 && Math.abs(i.d[13] - .5) < 1e-6 && Math.abs(i.d[15] - 1.6) < 1e-6)?.d;

// The rules hold him .35 s after the catch (sim/roofs.js): 22 steps. The picture may take its time only with whom presses
// nothing, and then under .6 s; a key that moves, throws or jumps ends the ride within .08 s, or with the hold.
test('after a fall he is drawn where the rules have him as soon as he can act, and the eye gets there without a jump', async () => {
  for (const [name, keys, from, by] of [['nothing pressed', {}, 0, 36], ['right held', { r: true }, 0, 22], ['jump held', { jump: true }, 0, 22], ['throw held', { throw: true }, 0, 22], ['left after he is free', { l: true }, 27, 32]]) {
    const s = await picture(), G = at(...ALOFT.top); s.run(G, 40); s.shoot(G);
    const off = () => { const d = ember(s.shoot(G)); assert.ok(d, `${name}: he is in the picture`); return [d[0] - G.p.x, d[1] - G.p.y]; }, home = off();
    Object.assign(G.p, { x: G.p.x + 11, y: G.half.roof.y - .5, vy: 0, ground: false, on: null }); // beside the chimney: he falls
    for (let i = 0; i < 90 && !G.ev.some(e => e.type === 'shroud'); i++) { s.run(G, 1, from ? {} : keys); s.shoot(G); } // the picture goes with him, held keys and all
    assert.ok(G.ev.some(e => e.type === 'shroud'), `${name}: caught`);
    const eye = [[s.v.cam.x, s.v.cam.y]];
    for (let i = 0; i <= 44; i++) { // i: steps since the catch
      if (i) s.run(G, 1, i >= from ? keys : {});
      const o = off(), far = Math.hypot(o[0] - home[0], o[1] - home[1]); eye.push([s.v.cam.x, s.v.cam.y]);
      if (i === 6) assert.ok(far > 1, `${name}: the cloth has him (${far})`);
      if (i >= by) assert.ok(far < .5, `${name}: step ${i}, drawn ${far} from his place`);
    }
    const steps = eye.slice(1).map((c, i) => Math.hypot(c[0] - eye[i][0], c[1] - eye[i][1])), way = steps.reduce((a, b) => a + b, 0);
    assert.ok(way > 4 && Math.max(...steps) < way * .3, `${name}: the eye went ${way}, at most ${Math.max(...steps)} a step`);
  }
});

test('on the roofs he and a head thrown far are both in the picture', async () => {
  const s = await picture(), G = at(170, 66); s.run(G, 60);
  Object.assign(G.s, { st: 'lie', x: 181, y: 66.3, vx: 0, vy: 0 });
  for (let i = 0; i < 120; i++) s.v.update(G, 1 / 60);
  const cam = s.v.cam, half = cam.z * 16 / 9 / 2;
  for (const x of [G.p.x, G.s.x]) assert.ok(Math.abs(x - cam.x) < half, `${x} from ${cam.x} +- ${half}`);
});

test('the cabin: boarded, then splinters, and after a reload broken without them', async () => {
  for (const models of [false, true]) {
    const s = await picture({ models }), G = at(218, 3), front = f => f.items.filter(i => i.d[0] > 212.2 && i.d[0] < 215.6 && i.d[1] > 5 && i.d[1] < 6 && i.d[2] > .8).length;
    s.run(G, 30); const shut = s.shoot(G); assert.ok(front(shut) > 6, 'planks over its front');
    G.solids.find(o => o.egg === 'boards').off = true; s.run(G, 6); const flying = s.shoot(G);
    assert.ok(front(flying) < 3); assert.ok(flying.items.filter(i => i.d[0] > 215.9 && i.d[0] < 219 && i.d[2] > .8 === false && i.d[13] > i.d[14] && i.d[1] > 4 && i.d[1] < 8 && i.d[8] < .8 && i.d[9] < .1).length > 5, 'splinters');
    const keep = unpack(pack({ ...G.keep, eggs: [...G.keep.eggs, 'boards'] })), H = at(214, 4.2, keep), again = await picture({ models });
    H.solids.find(o => o.egg === 'boards').off = true; again.run(H, 2); const f = again.shoot(H);
    assert.ok(front(f) < 3, 'stays broken'); assert.equal(f.items.filter(i => i.d[0] > 216.5 && i.d[1] > 4 && i.d[1] < 8 && i.d[9] < .1 && i.d[8] < .8).length, 0, 'no splinters on loading');
  }
});

test('right after a reload every place can be drawn, a basket and a shroud on the way too', async () => {
  const s = await picture({ models: true });
  for (const [x, y] of [...Object.values(ALOFT), ...Object.values(GROUND)]) { s.v.snap(); const G = at(x, y); s.shoot(G); }
  const G = at(...ALOFT.basket); G.half = { basket: { t: .7 } }; s.shoot(G);
  for (const e of [{ type: 'basket', x: 158, y: 1.2, from: 1 }, { type: 'shroud', x: 110, y: 60, n: 1 }, { type: 'tile', x: 114, y: 60 }, { type: 'crunch', x: 114, y: 60 }, { type: 'inside', x: 561, y: 50 }, { type: 'turn', x: 327.5, y: 3, n: 1 }, { type: 'egg', id: 'boards', x: 213, y: 4 }]) { G.ev.length = 0; G.ev.push(e); s.v.events(G, KEYS); s.v.update(G, 1 / 60); s.shoot(G); }
  assert.ok(ROOFTOPS.baskets.length === 3 && CABIN.room);
});
