// The stone figure, his cloak, the ferry and the windows as pictures, without a browser: the whole view on a card that
// only keeps what it is given. One cloak in every picture, nothing broken, nothing of a place while he is far from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, DT } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { cloakOn } from '../src/sim/figure.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { createView } from '../src/view/view.js';
import { useAssets } from '../src/view/actors.js';
import { createFigure, DECK } from '../src/view/figure.js';
import { createBlinds, WINDOWS, CLOSE_AT, LAST } from '../src/view/blinds.js';

const L = LEVELS.cemetery, F = L.FIGURE, FLOOR = L.MARKS.relief.y;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const keep = o => ({ ...newKeep(), ...o });
function place(G, x, y = FLOOR, f = 1) {
  const p = G.p, s = G.s;
  Object.assign(p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 0, f });
  Object.assign(s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
  G.en = [];
  return G;
}
const snapshot = G => JSON.stringify(G, (k, v) => k === 'L' ? undefined : v);

// A card that takes anything and keeps the lists of the last picture and the last cloth.
globalThis.__ASSETS__ = { models: [], light: [], textures: [], planes: [] };
const anything = () => new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] ??= anything())), apply: () => anything() });
async function whole() {
  const card = { cloth: new Map(), cloths: new Set(), frame: null };
  let mesh = 40; // past the renderer's own shapes
  const own = {
    size: () => [1280, 720],
    lists: () => Array.from({ length: 400 }, () => []),
    frame: spec => { card.frame = spec; },
    addCloth: () => { card.cloths.add(mesh); return mesh++; }, addModel: () => mesh++, addPart: () => mesh++,
    setCloth: (id, data) => card.cloth.set(id, Float32Array.from(data)),
  };
  const rest = anything(), R = new Proxy(own, { get: (o, k) => k in o ? o[k] : rest[k] });
  globalThis.document ||= { createElement: () => anything() };
  const warn = console.warn; console.warn = () => {};
  const view = await createView(R, { fg: false, laugh: 0, level: L }); console.warn = warn;
  return { view, card };
}
// What went to the card: the lists, which hold the late ones too, and the walls.
const drawn = card => [card.frame.lists, card.frame.walls];
const cloakOf = card => drawn(card).flatMap(l => [...card.cloths].flatMap(m => Array.from({ length: l[m].length / 16 }, () => m)));

// One tick of the game and the view, as main.js runs them, and what was drawn.
function frame(v, G, inp = {}, look = false) {
  const keys = { ...KEYS, ...inp };
  v.view.remember(G); step(G, keys);
  const before = look && snapshot(G);
  v.view.events(G, keys); v.view.update(G, DT, false); v.view.draw(G, 1, {});
  if (look) assert.equal(snapshot(G), before, 'the view touched the game');
}
function sound(v, what) {
  for (const l of drawn(v.card)) l.forEach((a, m) => assert.ok(a.every(Number.isFinite), `${what}: a number that is none in ${m}`));
  assert.ok(v.card.frame.parts.every(Number.isFinite), `${what}: a spark that is not a number`);
}

function wild(n) {
  let a = n * 7919, k = {}, left = 0;
  const rand = () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648;
  return i => {
    if (left-- <= 0) { left = rand() * 30; const d = rand(); k = { l: d > .6, r: d < .6 && d > .08, u: rand() < .15, d: rand() < .2, jump: rand() < .25, throw: rand() < .4 }; }
    return i % 500 < 250 ? k : { ...k, l: k.r, r: k.l };
  };
}

test('exactly one cloak in every picture of twenty wild walks through the frieze', async () => {
  const v = await whole(), seen = new Set();
  let looked = 0;
  for (let n = 1; n <= 20; n++) {
    const G = place(create({ check: 3, seed: n, keep: keep({ chain: n % 2 === 0 }) }), F.x0 - 1 + (n * 2.3) % 27, FLOOR, n % 2 ? 1 : -1), keys = wild(n);
    v.view.clear(); v.view.snap();
    // some walks stand still for a while: the lantern and the ferry
    for (let i = 0; i < 700; i++) {
      G.p.inv = 0; G.god = true; G.en = [];
      const still = n % 4 === 0 && i > 260;
      if (still && i === 261) place(G, (F.x0 + F.x1) / 2);
      frame(v, G, still ? {} : keys(i), i % 23 === 0);
      if (G.half?.cloak) seen.add(G.half.cloak.st);
      if (G.phase === 'ferry') seen.add('ferry');
      const p = G.p;
      if (p.dead || p.build > 0) continue;
      sound(v, `walk ${n} tick ${i}`);
      assert.equal(cloakOf(v.card).length, 2, `walk ${n} tick ${i}: ${G.half?.cloak?.st} ${cloakOn(G)} at ${p.x.toFixed(1)}`);
      looked++;
    }
  }
  assert.ok(looked > 12000, `only ${looked} pictures`);
  for (const k of ['wait', 'taken', 'duck', 'slipped', 'flung', 'back', 'ferry']) assert.ok(seen.has(k), `never ${k}: ${[...seen]}`);
});

// Where the two tails of the cloth hang: the middle of their points.
function middle(card) {
  const sum = [0, 0, 0]; let n = 0;
  for (const data of card.cloth.values()) { const step = 8; for (let i = 0; i + step <= data.length; i += step) { for (let c = 0; c < 3; c++) sum[c] += data[i + c]; n++; } }
  return sum.map(q => q / n);
}
const taken = (v, G) => { for (let i = 0; i < 600 && !(G.half?.cloak?.st === 'taken' && G.half.cloak.t > 1.5); i++) { G.en = []; frame(v, G, G.half?.cloak?.st === 'taken' ? {} : { r: true }); } assert.equal(G.half?.cloak?.st, 'taken'); };

test('while the figure has it his neck is bare, and after a reload he wears it', async () => {
  const v = await whole(), G = place(create({ check: 3, keep: keep() }), 172);
  v.view.snap(); taken(v, G);
  assert.ok(!cloakOn(G));
  assert.equal(cloakOf(v.card).length, 2);
  const away = middle(v.card);
  assert.ok(away[1] > FLOOR + 1 && Math.abs(away[0] - G.half.cloak.x) < 2.5, `the cloth is not at the figure: ${away}`);
  const H = place(create({ check: 3, keep: G.keep }), 172);
  v.view.clear(); v.view.snap(); v.card.cloth.clear();
  for (let i = 0; i < 40; i++) frame(v, H);
  assert.ok(cloakOn(H));
  assert.equal(cloakOf(v.card).length, 2);
  const home = middle(v.card);
  assert.ok(Math.hypot(home[0] - H.p.x, home[1] - H.p.y - 1) < 1.6, `the cloth is not on him: ${home}`);
});

const bare = has => ({ has: () => has, ids: new Proxy({}, { get: (o, n) => has ? n : undefined }), size: {}, plane: {} });
function picture(part, G, { near = () => true, scarf = { draw: add => add('cloth', Array(16).fill(0)) } } = {}) {
  const seen = [], P = [], lights = [];
  const add = (mesh, d) => { assert.ok(mesh !== undefined, 'a mesh that is not there'); assert.ok(d.length === 16 && d.every(Number.isFinite), `${String(mesh)}: ${d}`); seen.push({ mesh, d: d.slice() }); };
  part.draw(G, { add, late: add, P, lights, near, t: G.t, scarf, a: 1 });
  assert.ok(P.every(Number.isFinite), 'a spark that is not a number');
  for (const l of lights) assert.ok([l.x, l.y, l.z, l.r, ...l.c].every(Number.isFinite), 'a light that is not a number');
  return { seen, P, lights };
}
const fx = new Proxy({}, { get: () => () => {} });

test('the ferry with and without its model, and nothing of the figure or the windows while he is far away', () => {
  for (const has of [false, true]) {
    useAssets(bare(has));
    const figure = createFigure(bare(has)), G = place(create({ check: 3, keep: keep() }), 178);
    const play = (inp = {}) => { G.en = []; step(G, { ...KEYS, ...inp }); figure.events(G, fx); figure.update(DT, G); figure.cloak(G, [G.p.x, G.p.y + 1.2, 0], G.p.f, DT); return picture(figure, G); };
    let most = 0;
    for (let i = 0; i < 1500 && G.phase !== 'ferry'; i++) play();
    assert.equal(G.phase, 'ferry');
    let high = 0;
    while (G.phase === 'ferry') { most = Math.max(most, play().seen.length); high = Math.max(high, figure.lift(G)); }
    assert.equal(high, DECK, 'he does not stand on the deck');
    assert.ok(most > 20, 'no boat');
    for (let i = 0; i < 90; i++) play();
    assert.equal(figure.lift(G), 0);
  }
  useAssets(bare(false));
  const figure = createFigure(bare(false)), blinds = createBlinds(bare(false)), G = place(create({ check: 3, keep: keep() }), 40);
  step(G, KEYS); figure.events(G, fx); blinds.events(G, fx); figure.update(DT, G); blinds.update(DT, G);
  for (const part of [figure, blinds]) { const s = picture(part, G, { near: () => false }); assert.deepEqual([s.seen.length, s.P.length, s.lights.length], [0, 0, 0]); }
});

// How far down the blind of one window is drawn: its lowest point, or none.
const lowest = (seen, x, y) => Math.min(y + 10, ...seen.filter(s => Math.abs(s.d[0] - x) < .7 && s.d[1] > y - .5 && s.d[1] < y + 3.2).map(s => s.d[1] - s.d[9] / 2));

test('the windows close one after another by the lift\'s height, and after the find the frame hangs open', () => {
  useAssets(bare(false));
  const blinds = createBlinds(bare(false)), ride = L.LIFTS.find(l => l.ride), G = create({ check: 5, keep: keep() });
  G.en = [];
  const lift = G.lifts.find(l => l.ride), at = h => { lift.y1 = h; for (let i = 0; i < 40; i++) { G.ev = []; G.t += DT; blinds.update(DT, G); } return picture(blinds, G).seen; };
  assert.equal(at(ride.low).length, 0, 'closed before the lift came');
  const shut = WINDOWS.y.map((y, j) => {
    assert.ok(lowest(at(CLOSE_AT[j] - .05), WINDOWS.x[0], y) > y + 3, `window ${j} closed too soon`);
    return lowest(at(CLOSE_AT[j] + .01), WINDOWS.x[0], y);
  });
  shut.forEach((low, j) => assert.ok(Math.abs(low - WINDOWS.y[j]) < .5, `window ${j} is not shut: ${low}`));
  const open = at(ride.high).length;
  assert.equal(at(ride.high).length, open, 'something moves with the clock only');
  // somebody peeps, then it is found
  G.ev = [{ type: 'peep', x: LAST.x, y: LAST.y }]; blinds.events(G, fx);
  G.ev = []; for (let i = 0; i < 20; i++) blinds.update(DT, G);
  const peeped = picture(blinds, G).seen;
  assert.ok(peeped.some(s => s.d[8] > 2), 'nobody peeps');
  G.keep.eggs.push('blinds');
  for (let i = 0; i < 300; i++) blinds.update(DT, G);
  const left = picture(blinds, G).seen;
  assert.ok(!left.some(s => s.d[8] > 2.5), 'he is still there');
  assert.ok(left.some(s => s.d[1] < LAST.y - 1 && Math.abs(s.d[0] - LAST.x) < .2), 'no board');
  // a game just loaded stands as it is
  const fresh = createBlinds(bare(false)); fresh.update(DT, G);
  assert.equal(picture(fresh, G).seen.length, left.length);
});
