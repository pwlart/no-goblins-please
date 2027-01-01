// The vault's two rings that bear weight (sim/weights.js), played with the game's keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { forgetHalf } from '../src/sim/secrets.js';
import { purse, HUSH } from '../src/sim/collect.js';
import { SLIDE, ROUND, PURSE } from '../src/sim/weights.js';
import { createAudio, SILENT } from '../src/audio.js';
import { createView } from '../src/view/view.js';
import { createRenderer } from '../src/render/renderer.js';
import { M } from '../src/math.js';

const L = LEVELS.cemetery, W = L.WEIGHTS, C = W.closet, IDLE = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const ring = id => L.RINGS.find(r => r.id === id);
const put = (G, x, y, f = 1) => { G.en = []; Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, inv: 99, ground: true, on: null, f }); Object.assign(G.s, { st: 'home', x, y: y + 1.3 }); return G; };
const game = (keep = { ...newKeep(), chain: true }) => create({ keep, check: 7 });
const run = (G, n, o = {}) => { const ev = []; for (let i = 0; i < n; i++) { step(G, { ...IDLE, ...(typeof o === 'function' ? o(i) : o) }); G.en = []; ev.push(...G.ev); } return ev; };
const states = (ev, type) => ev.filter(e => e.type === type).map(e => e.st);
// The side he comes from, and the way his jump goes.
const SIDE = { hall: [429, 1], bats: [491, -1] };

// Throws at the ring from the floor and climbs. top: all the way onto the head; else he stays hanging.
function climb(id, { keep, top = true } = {}) {
  const [x, d] = SIDE[id], G = put(game(keep), x, -24, d);
  run(G, 1, { u: true, throw: true });
  for (let i = 0; i < 40 && G.s.st !== 'bite'; i++) run(G, 1, { u: true });
  assert.equal(G.s.ring?.id, id, `the ${id} ring is caught`);
  if (!top) { run(G, 20, { u: true }); run(G, 90); return G; }
  for (let i = 0; i < 300 && !G.p.onSkull; i++) run(G, 1, { u: true });
  assert.ok(G.p.onSkull, 'on the head');
  run(G, 45);
  return G;
}
// Jumps off the head towards d. lead: ticks the direction is held before the jump (negative: after it).
function hop(G, d, lead, hold) {
  const t0 = Math.max(0, lead), t1 = Math.max(0, -lead);
  for (let i = 0; i < 150; i++) {
    run(G, 1, { l: d < 0 && i >= t1, r: d > 0 && i >= t1, jump: i >= t0 && i < t0 + hold });
    if (i > t0 + 6 && G.p.ground) break;
  }
  return G;
}
const onLedge = G => G.p.ground && G.p.on?.weight === 'hall' && G.p.y === W.ledge.y;
const onSill = G => G.p.ground && G.p.y === C.y0 && G.p.x > C.x1;
const toSill = () => { const G = hop(climb('bats'), -1, 4, 20); assert.ok(onSill(G), `on the sill, not ${G.p.x},${G.p.y}`); return G; };
// Into the closet, the head called home again, and at the door.
function inside() {
  const G = toSill(); run(G, 60, { l: true });
  if (G.s.st !== 'home') { run(G, 1, { throw: true }); run(G, 90); }
  run(G, 60, { l: true });
  assert.ok(G.s.st === 'home' && G.p.x < C.door + .6, `at the door, ${G.p.x} ${G.s.st}`);
  return G;
}
// One throw at the door, and the head called back.
function knock(G) {
  const ev = run(G, 1, { throw: true }); ev.push(...run(G, 50));
  if (G.s.st !== 'home') { ev.push(...run(G, 1, { throw: true })); ev.push(...run(G, 80)); }
  assert.equal(G.s.st, 'home');
  return ev;
}

test('each way is taken from the head with keys six ticks early and late, for short jumps and long ones', () => {
  for (const [id, there] of [['hall', onLedge], ['bats', onSill]]) for (const hold of [10, 16, 40]) for (let lead = -2; lead <= 10; lead++) {
    const G = hop(climb(id), SIDE[id][1], lead, hold);
    assert.ok(there(G), `${id}, jump ${hold}, lead ${lead}: at ${G.p.x.toFixed(2)},${G.p.y.toFixed(2)}`);
  }
});

test('hanging moves nothing; standing on the head does, once, and it stays for this visit', () => {
  for (const id of ['hall', 'bats']) {
    const G = climb(id, { top: false });
    assert.equal(G.half?.weights, undefined, `${id}: hanging`);
    const s = () => G.solids.find(o => o.weight === id);
    assert.equal(!s().off, id === 'bats', 'the slab stands, the ledge is not there');
    const ev = [];
    for (let i = 0; i < 300 && !G.p.onSkull; i++) ev.push(...run(G, 1, { u: true }));
    ev.push(...run(G, 90));
    assert.equal(ev.filter(e => e.type === 'weighed').length, 1);
    assert.equal(!s().off, id === 'hall');
    run(G, 1, { d: true, jump: true }); run(G, 240); // down and away again
    assert.equal(!s().off, id === 'hall', 'it stays');
  }
});

test('a missed jump costs only another climb', () => {
  const G = climb('hall'); hop(G, -1, 4, 30); assert.equal(G.p.y, -24);
  put(G, ...[429, -24]); run(G, 60);
  assert.ok(!G.solids.find(o => o.weight === 'hall').off, 'the coffin is still out');
});

test('the attendant brushes him, gives armour to whoever has none, once a life, and lies down', () => {
  const G = hop(climb('hall'), 1, 4, 20); assert.ok(onLedge(G));
  G.p.armour = 0;
  const ev = run(G, Math.ceil((ROUND.done + .5) * 60));
  assert.deepEqual(states(ev, 'valet'), ['up', 'brush', 'armour', 'down', 'shut']);
  assert.equal(G.p.armour, 1);
  assert.ok(G.keep.eggs.includes('cloak'));
  assert.equal(G.half.weights.cloak, undefined);
  G.p.armour = 0; run(G, 90, { jump: true }); run(G, 400);
  assert.deepEqual(states(run(G, 400), 'valet'), [], 'once a life');
  assert.equal(G.p.armour, 0);
});

test('gone between the brush and the armour, he gets none from afar, and the next landing starts over', () => {
  const G = hop(climb('hall'), 1, 4, 20); G.p.armour = 0;
  run(G, 110); assert.ok(G.keep.eggs.includes('cloak')); put(G, 442.7, -24, 1); run(G, 200); assert.equal(G.p.armour, 0);
  assert.ok(!G.half.weights.tended);
});

test('at the wooden door from outside, nothing opens by itself', () => {
  const G = inside(); run(G, 120, { l: true });
  assert.ok(!G.half.weights.privy && !G.solids.find(o => o.privy).off, `stands at ${G.p.x}`);
});

test('armour is not given to whoever wears some', () => {
  const G = hop(climb('hall'), 1, 4, 20); G.p.armour = 1;
  assert.deepEqual(states(run(G, Math.ceil((ROUND.done + .5) * 60)), 'valet'), ['up', 'brush', 'down', 'shut']);
});

test('gone before the brush he is let go, and the next landing starts over', () => {
  const G = hop(climb('hall'), 1, 4, 20); run(G, 30);
  put(G, 429, -24);
  assert.deepEqual(states(run(G, 200), 'valet'), ['down', 'shut']);
  assert.ok(!G.keep.eggs.includes('cloak'));
  put(G, 436, W.ledge.y); G.p.ground = false; const ev = run(G, 200);
  assert.deepEqual(states(ev, 'valet').slice(0, 3), ['lid', 'up', 'brush']);
});

test('three thrown heads at the door: a cough, a word, the door falls, and ten coins of hush money', () => {
  const G = inside(), had = purse(G.keep), coins = G.keep.coins.length;
  assert.deepEqual(states(knock(G), 'privy'), ['cough']);
  assert.deepEqual(states(knock(G), 'privy'), ['busy']);
  const third = knock(G); third.push(...run(G, Math.ceil(PURSE * 60)));
  assert.deepEqual(states(third, 'privy'), ['fall', 'purse']);
  assert.ok(G.keep.eggs.includes('closet'));
  assert.equal(purse(G.keep), had + HUSH);
  assert.equal(G.keep.coins.length, coins, 'no coin of the hundred');
  assert.ok(G.solids.find(o => o.privy).off);
  run(G, 90, { l: true }); assert.ok(G.p.x < C.door - .3, 'the doorway is free');
  assert.deepEqual(states(knock(G), 'privy'), [], 'he says nothing more');
  run(G, 140, { r: true }); assert.ok(G.p.x > C.x1, 'and out again');
});

test('the egg is kept: the purse with it, over a save and into the next visit', () => {
  const keep = { ...newKeep(), chain: true, eggs: ['closet'] };
  const back = unpack(pack(keep));
  assert.ok(back.eggs.includes('closet'));
  assert.equal(purse(back), HUSH);
  assert.equal(purse(unpack(pack(newKeep()))), 0, 'a save from before has its own money');
  const G = game(back); run(G, 2);
  assert.ok(G.solids.find(o => o.privy).off, 'the door lies');
  assert.ok(!G.solids.find(o => o.weight === 'bats').off, 'the slab is down again');
});

test('forgotten while he is in it (test mode, another life), nobody is shut in', () => {
  // In the closet, before and behind the door: the slab opens again round him.
  for (const [x, knocks] of [[481, 0], [480.3, 2], [480.1, 3], [480, 3], [479.9, 3], [479, 3]]) {
    const G = inside(); for (let i = 0; i < knocks; i++) knock(G);
    put(G, x, C.y0, -1); forgetHalf(G); run(G, 60);
    assert.ok(!G.p.dead && G.p.y === C.y0, `stands at ${x}`);
    run(G, 150, { r: true }); assert.ok(G.p.x > C.x1, `out from ${x}, not ${G.p.x}`);
  }
  // On the coffin: it goes back, and he comes down on the floor.
  const G = hop(climb('hall'), 1, 4, 20); forgetHalf(G); run(G, 120); assert.equal(G.p.y, -24);
  // In the doorway, under the slab.
  const H = inside(); put(H, C.x1 - .2, C.y0, -1); forgetHalf(H); run(H, 60); run(H, 120, { r: true }); assert.ok(H.p.x > C.x1);
});

test('a door that lies only because he is behind it pays nothing: leaving the test mode in there is no find', () => {
  const G = inside(), had = purse(G.keep); put(G, C.door - 1, C.y0, -1); forgetHalf(G); const ev = run(G, 400);
  assert.ok(G.solids.find(o => o.privy).off, 'the door lies');
  assert.ok(!G.keep.eggs.includes('closet')); assert.equal(purse(G.keep), had);
  assert.deepEqual(states(ev, 'privy'), []);
});

// ---- picture and sound, without a browser
const anything = () => new Proxy(function () { }, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] ??= anything())), apply: () => anything() });
function card() {
  const names = new Map(), call = {
    getExtension: () => null, getShaderParameter: () => true, getProgramParameter: (p, q) => (q === gl.ACTIVE_UNIFORMS ? 1 : true),
    getActiveUniform: () => ({ name: 'uMesh', type: 0 }), getParameter: () => 16, isContextLost: () => false,
  }, any = () => ({});
  const gl = new Proxy({}, { get: (_, k) => (typeof k !== 'string' ? undefined : /^[A-Z][A-Z0-9_]*$/.test(k) ? names.get(k) ?? names.set(k, names.size + 1).get(k) : call[k] || any) });
  return { width: 1920, height: 1080, clientWidth: 1920, clientHeight: 1080, style: {}, getContext: () => gl, addEventListener() { } };
}
async function picture(w, h) {
  globalThis.__ASSETS__ = { models: [], light: [], textures: [], planes: [] };
  globalThis.document ||= { createElement: () => anything() };
  const R = createRenderer(card(), 'high'), warn = console.warn; console.warn = () => { };
  R.setTiles = () => { }; R.resize(w, h);
  const v = await createView(R, { fg: true, laugh: anything(), level: L }); console.warn = warn;
  let last; const hand = R.frame; R.frame = o => { last = o; return hand(o); };
  // Where a point of the play plane is in the picture, in -1..1 both ways.
  return (G, ticks = 150) => {
    v.snap(); for (let i = 0; i < ticks; i++) v.update(G, 1 / 60); v.draw(G, 1);
    const VP = M.mul(M.persp(last.fov, w / h, 1, 200), M.look(last.eye, last.at, [0, 1, 0]));
    return (x, y, z = 0) => { const q = i => VP[i] * x + VP[i + 4] * y + VP[i + 8] * z + VP[i + 12]; return [q(0) / q(3), q(1) / q(3)]; };
  };
}

test('wherever he can stand here he is in the picture, at 16:9 and at 4:3', async () => {
  for (const [w, h] of [[1920, 1080], [1440, 1080]]) {
    const show = await picture(w, h);
    const places = [[W.ledge.x0, W.ledge.y], [436, W.ledge.y], [W.ledge.x1, W.ledge.y], [C.x0 + .3, C.y0], [479.2, C.y0], [481, C.y0], [483.8, C.y0], [485.6, C.y0],
      ...['hall', 'bats'].map(id => [ring(id).x, ring(id).y + .28])];
    for (const [x, y] of places) {
      const G = put(game(), x, y); G.keep.eggs.push('closet'); (G.half ||= {}).weights = { hall: SLIDE, bats: SLIDE };
      run(G, 1); Object.assign(G.p, { x, y, base: y });
      const at = show(G);
      assert.ok(Math.abs(at(x + 25, y)[0]) > 1 && Math.abs(at(x, y + 16)[1]) > 1, 'the measure tells what is outside');
      for (const [px, py] of [at(x - .3, y), at(x + .3, y + 1.5)]) assert.ok(Math.abs(px) < .97 && Math.abs(py) < .97, `${w}x${h}: at ${x},${y} he is at ${px.toFixed(2)},${py.toFixed(2)} of the picture`);
    }
  }
});

test('every event of the two rings has a sound or a reason to be silent', async () => {
  const sources = [], node = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : o[k] = k === 'start' || k === 'stop' ? () => { } : k === 'connect' ? to => to : typeof k === 'string' && /gain|frequency|playbackRate|Q|pan|detune|threshold|knee|ratio|attack|release|delayTime/.test(k) ? param() : () => node() });
  const param = () => ({ value: 0, setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { }, setTargetAtTime() { }, cancelScheduledValues() { }, setValueCurveAtTime() { } });
  const source = () => { const n = node(); sources.push(n); return n; };
  const ctx = new Proxy({ currentTime: 0, sampleRate: 48000, destination: {}, createBufferSource: source, createOscillator: source, createBuffer: (c, len) => ({ getChannelData: () => new Float32Array(len) }), decodeAudioData: async () => ({ duration: 1 }), resume: async () => { } },
    { get: (o, k) => k in o ? o[k] : typeof k === 'string' && k.startsWith('create') ? node : undefined });
  const a = createAudio({ base: '', context: ctx }); a.start(); await a.ready;
  const events = [['weighed', { id: 'hall' }], ['weighed', { id: 'bats' }], ...['lid', 'up', 'brush', 'armour', 'down', 'shut'].map(st => ['valet', { st }]), ...['cough', 'busy', 'fall', 'purse'].map(st => ['privy', { st }]), ['egg', { id: 'cloak' }], ['egg', { id: 'closet' }]];
  for (const [type, e] of events) {
    ctx.currentTime += 5; const n = sources.length; a.play(type, { x: 436, y: -17, ...e });
    const why = type === 'egg' && SILENT[`egg ${e.id}`];
    if (why) assert.equal(sources.length, n, `${type} ${e.id} is listed as silent`);
    else assert.ok(sources.length > n, `${type} ${JSON.stringify(e)} is silent`);
  }
});
