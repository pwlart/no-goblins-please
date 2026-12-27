import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrillView, signSpot, goalSpot, wrap } from '../src/view/trainer.js';
import { createView } from '../src/view/view.js';
import { useAssets } from '../src/view/actors.js';
import { createAudio } from '../src/audio.js';
import { create, step, target, path } from '../src/sim/sim.js';
import { pulling } from '../src/sim/pull.js';
import { drawHero, Rig } from '../src/view/actors.js';
import { grip } from '../src/sim/grip.js';
import { trialKeep, newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { BOX, CYL, TOR, SPH } from '../src/render/renderer.js';
import { setLang } from '../src/texts.js';

const L = LEVELS.trainer, A = { ids: {}, has: () => false };
useAssets(A);
const none = () => ({ l: false, r: false, u: false, d: false, jump: false, throw: false });
const game = (check = 0, way = 2, more) => create({ area: 'trainer', check, keep: trialKeep(L), grip: grip(way, more) });
const settle = (G, n = 90) => { for (let i = 0; i < n; i++) step(G, none()); return G; };
const trainerStub = (o = {}) => ({ way: 2, touch: false, data: { own: { 1: {}, 2: {}, 3: {} } }, ghost: null, press: null, input: none(), words(id) { return [id, `way ${this.way}`, 'second line']; }, ...o });
function view(trainer = trainerStub()) {
  const painted = [];
  const v = createDrillView({}, A, { trainer, letter: (R, name) => { painted.push(name); return 100 + L.DRILLS.findIndex(d => name === `drill_${d.id}`); } });
  return { v, painted, trainer };
}
// One picture: what went into the two lists, the particles and the lights.
function shoot(v, G, o = {}) {
  const add = [], late = [], P = [], lights = [], put = (m, d) => add.push({ m, d });
  // What view.js hands on: a box, a rod and a candle flame.
  const box = (x0, x1, y0, y1, z0, z1, c, mat = 1) => put(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, 0, 0, 0, 1, x1 - x0, y1 - y0, z1 - z0, .06, ...c, 0]);
  const seg = (sink, u, w, d0, d1, c, mat) => sink(CYL, [...u.map((q, i) => (q + w[i]) / 2), mat, 0, 0, 0, 1, d0, 1, d0, d1 / d0, ...c, 0]);
  v.letters(G); v.draw(G, { t: 1, a: 1, add: put, late: (m, d) => late.push({ m, d }), P, lights, near: () => true, box, seg, flame: () => 1, ...o });
  return { add, late, P, lights, all: [...add, ...late] };
}
const around = (list, x, y, r = .6) => list.filter(i => Math.hypot(i.d[0] - x, i.d[1] - y) < r);

test('a sign is painted once a station and again only when its words change', () => {
  const { v, painted, trainer } = view(), G = game();
  shoot(v, G); assert.equal(painted.length, L.DRILLS.length);
  shoot(v, G); shoot(v, G); assert.equal(painted.length, L.DRILLS.length, 'nothing changed');
  trainer.way = 3; shoot(v, G); assert.equal(painted.length, 2 * L.DRILLS.length, 'another way');
  setLang(false); trainer.words = id => [id, 'english', 'line']; shoot(v, G); setLang(true); assert.equal(painted.length, 3 * L.DRILLS.length, 'another language');
});

test('a sign stands beside its start, on the side he does not go, clear of the masonry there', () => {
  for (const d of L.DRILLS) {
    const s = signSpot(L, d);
    assert.ok(s.x1 <= d.start.x && s.x0 >= d.start.x - 4.5, `${d.id}: ${s.x0}..${s.x1}`);
    assert.ok(s.x1 - s.x0 >= 2.3 && s.y1 - s.y0 >= 1.8, `${d.id}: large enough to read`);
    assert.ok(s.y1 <= 2.6, `${d.id}: under the card`);
  }
});

test('a long line of a sign is broken where both halves come out shortest', () => {
  const fits = s => s.length <= 15;
  assert.deepEqual(wrap('J to climb.', fits), ['J to climb.']);
  assert.deepEqual(wrap('Swinging forward: Space.', fits), ['Swinging', 'forward: Space.']);
  assert.equal(wrap('one two three four five six seven', fits).join(' '), 'one two three four five six seven');
});

test('a goal lantern stands where the station is done: on its block, or under its ring', () => {
  for (const d of L.DRILLS) {
    const g = goalSpot(L, d);
    if (d.done.hang) { const r = L.RINGS.find(r => r.id === d.done.hang); assert.ok(Math.abs(g.x - r.x) < 2 && g.y === 0, d.id); }
    else assert.ok(g.x > d.done.x0 && g.x < d.done.x1 && g.y === d.done.y, d.id);
  }
});

test('the goal lantern lights when its station is done and stays lit', () => {
  const { v } = view(), G = game(1), spot = goalSpot(L, L.DRILLS[1]);
  const lit = () => shoot(v, G).lights.filter(l => Math.abs(l.x - spot.x) < 1 && l.y > spot.y + 1).length;
  assert.equal(lit(), 0);
  G.drill.done.push('climb'); assert.equal(lit(), 1);
  G.drill.at = 4; assert.equal(lit(), 1);
});

const chains = (s, o) => s.add.filter(i => i.m === TOR && i.d[3] === 4 && i.d[0] > o.x0 - 3 && i.d[0] < o.x1 + 3);
const reaches = (l, x, y) => l.some(i => Math.hypot(i.d[0] - x, i.d[1] - y) < .35);

test('what hangs at a ring hangs from above on two chains, one short chain to its ring, the ring marked while it is loaded', () => {
  const { v } = view(), G = game(3), o = G.pulls[0], ring = L.RINGS.find(r => r.id === o.ring), x = [o.x0 + .18, o.x1 - .18];
  const mark = () => around(shoot(v, G).late.filter(i => i.m === TOR), ring.x, ring.y, .05).length;
  const up = chains(shoot(v, G), o);
  for (const q of x) for (const h of [.2, 3, 8]) assert.ok(reaches(up, q, o.y1 + h), `carried from above at ${q}, ${h} over it`);
  assert.ok(reaches(up, ring.x, ring.y) && reaches(up, x[0], o.y0) && reaches(up, (ring.x + x[0]) / 2, (ring.y + o.y0) / 2), 'a taut chain to its ring');
  assert.ok(!reaches(up, (ring.x + x[1]) / 2, (ring.y + o.y0) / 2), 'only one');
  assert.equal(mark(), 1);
  o.st = 'down'; o.y1 -= 4.5; o.y0 -= 4.5;
  const down = chains(shoot(v, G), o);
  assert.ok(reaches(down, x[0], o.y1) && reaches(down, x[1], o.y1), 'down it lies on two chains from the ring');
  assert.ok(down.every(i => i.d[1] <= ring.y + .1), 'nothing above any more');
  assert.equal(mark(), 0);
});

test('under a roof the carrying chains end at it', () => {
  const { v } = view(), G = game(3), o = G.pulls[0], roof = o.y1 + 2;
  const roofed = Object.create(G, { L: { value: { ...L, SOLIDS: [...L.SOLIDS, { x0: o.x0 - 1, x1: o.x1 + 1, y0: roof, y1: roof + 1, kind: 'ceil' }] } } });
  const up = chains(shoot(v, roofed), o);
  assert.ok(reaches(up, o.x0 + .18, roof) && reaches(up, o.x1 - .18, roof));
  assert.ok(up.every(i => i.d[1] <= roof + .1));
});

test('a level without stations or hung things is left alone', () => {
  const { v, painted } = view(), G = create({ area: 'cemetery' });
  const s = shoot(v, G);
  assert.equal(s.all.length + s.P.length + s.lights.length + painted.length, 0);
  assert.deepEqual(v.frame(G, 1.88, 7.1, 4, 16 / 9), { x: 4, y: 1.88, z: 7.1 });
});

test('it lands with dust and a small shake', () => {
  const { v } = view(), G = game(3), o = G.pulls[0]; let puffs = 0;
  const fx = { puff: () => puffs++, sparks() {} };
  assert.equal(v.event(G, { type: 'jump', x: 0, y: 0 }, fx), 0); assert.equal(puffs, 0);
  const shake = v.event(G, { type: 'settle', x: (o.x0 + o.x1) / 2, y: 2.2, id: o.id }, fx);
  assert.ok(shake > 0 && shake < .3 && puffs > 0);
});

test('the third way: the ring the next press would reach glows, no other, and not in the second way', () => {
  const at = way => { const G = settle(game(0, way)); G.p.x = L.RINGS[0].x - .8; return settle(G, 2); };
  const G = at(3), ring = target(G, none()); assert.ok(ring, 'a ring in reach');
  const halo = g => { const { v } = view(); v.aim(g, none()); return shoot(v, g).late.filter(i => i.m === TOR && i.d[3] === 5 && i.d[13] > .5); }; // gold, not the red of a loaded ring
  assert.equal(halo(G).length, 1); assert.ok(around(halo(G), ring.x, ring.y, .05).length);
  assert.equal(halo(at(2)).length, 0);
});

test('the setting line: dots along the path and a mark where it ends, only while the head is at home', () => {
  const dots = (G, keys) => shoot(view(trainerStub({ input: keys })).v, G).late.filter(i => i.m === SPH && i.d[3] === 5 && i.d[8] < .1);
  const G = settle(game(1, 2, { line: true })), up = { ...none(), u: true, r: true };
  const { points } = path(G, up), d = dots(G, up);
  assert.ok(d.length > 5);
  for (const q of d) assert.ok(points.some(p => Math.hypot(p[0] - q.d[0], p[1] - q.d[1]) < .5), 'on the path');
  const flat = dots(G, { ...none(), r: true });
  assert.ok(Math.max(...flat.map(q => q.d[1])) < Math.max(...d.map(q => q.d[1])), 'it follows the keys held now');
  assert.equal(dots(settle(game(1, 2)), up).length, 0, 'not without the setting');
  G.s.st = 'fly'; assert.equal(dots(G, up).length, 0, 'not while the head is away');
});

test('the ghost is him once more, head and chain, in pale blue, throwing no shadow and making no light of the warm kind', () => {
  const ghost = settle(game(0, 2)); ghost.p.x += 3;
  const { v, trainer } = view(), G = settle(game(0, 2));
  const before = shoot(v, G);
  trainer.ghost = ghost; v.remember(G); v.update(G, 1 / 60);
  const with_ = shoot(v, G);
  assert.equal(with_.add.length, before.add.length, 'nothing that casts a shadow');
  const extra = with_.late.length - before.late.length; assert.ok(extra > 20, `${extra}`);
  const blue = around(with_.late, ghost.p.x, ghost.p.y + 1, 1.4).filter(i => i.d[14] > i.d[12] * 1.3);
  assert.ok(blue.length > 20, `${blue.length}`);
  assert.equal(with_.lights.length, before.lights.length);
});

test('between two rule steps the ghost is drawn between its two places', () => {
  const ghost = settle(game(0, 2)); const { v, trainer } = view(), G = settle(game(0, 2));
  trainer.ghost = ghost; ghost.p.x = 610; ghost.s.x = 610; v.remember(G); ghost.p.x = 610.4; ghost.s.x = 610.4; v.update(G, 1 / 60);
  const mid = a => { const l = around(shoot(v, G, { a }).late, 610.2, 1.2, 2).filter(i => i.d[14] > i.d[12] * 1.3); return l.reduce((s, i) => s + i.d[0], 0) / l.length; };
  assert.ok(Math.abs((mid(1) - mid(.5)) - .2) < .02, `${mid(1) - mid(.5)}`);
});

test('the camera keeps the ring of the station, and what hangs there, in the picture, and his feet', () => {
  const { v } = view();
  for (let i = 0; i < L.DRILLS.length; i++) {
    const G = settle(game(i)), r = L.RINGS.find(r => r.id === L.DRILLS[i].rings[0]);
    G.p.x = r.x - 3;
    const { y, z } = v.frame(G, 1.88, 7.1);
    assert.ok(y + z / 2 >= r.y + .8, `station ${i}: ring`); assert.ok(y - z / 2 <= G.p.y - 1, `station ${i}: feet`);
    const o = G.pulls.find(o => o.st === 'up' && o.ring === r.id); if (o) assert.ok(y + z / 2 >= o.y1, `station ${i}: what hangs`);
    assert.ok(z < 10);
  }
});

// The whole view, on a renderer that takes anything: only its camera is read.
globalThis.__ASSETS__ = { models: [], light: [], textures: [], planes: [] };
const anything = () => new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] ??= anything())), apply: () => anything() });
async function camera({ level = L, G = game(3), trainer = trainerStub(), size = [1280, 720] } = {}) {
  const R = anything(), warn = console.warn; R.size = () => size; globalThis.document ||= { createElement: () => anything() };
  console.warn = () => {}; const v = await createView(R, { fg: anything(), laugh: anything(), level, trainer }); console.warn = warn;
  const c = { G, trainer, v, at: s => { for (let i = 0; i < Math.round(s * 60); i++) v.update(c.G, 1 / 60); return { ...v.cam }; } };
  c.at(2); return c;
}
const ghostAt = (check, x) => { const g = settle(game(check)); g.p.x = x; return g; };
const across = (cam, x, size = 16 / 9) => .5 + (x - cam.x) / (cam.z * size); // where x lies across the picture, 0 to 1

test('the camera goes to the ghost softly, stays with it, and comes softly back when it ends', async () => {
  const c = await camera(), home = c.at(1), far = c.G.p.x + 12;
  c.trainer.ghost = ghostAt(3, far);
  assert.ok(c.at(1 / 60).x - home.x < .2, 'not at a jump');
  const there = c.at(2.5);
  assert.ok(across(there, far) > .2 && across(there, far) < .8, `the ghost in the picture: ${across(there, far)}`);
  c.trainer.ghost = null;
  assert.ok(there.x - c.at(1 / 60).x < .2, 'not at a jump');
  assert.ok(Math.abs(c.at(2.5).x - home.x) < .1, 'back with him');
});

test('the first key brings the camera quickly back to him, and there it stays for that run of the ghost', async () => {
  for (const key of ['r', 'jump', 'throw']) {
    const c = await camera(), home = c.at(1), far = c.G.p.x + 12;
    c.trainer.ghost = ghostAt(3, far); c.at(2.5);
    c.trainer.input = { ...none(), [key]: true };
    assert.ok(Math.abs(c.at(.5).x - home.x) < .5, `${key}: quickly`);
    c.trainer.input = none();
    assert.ok(Math.abs(c.at(3).x - home.x) < .1, `${key}: stays`);
    c.trainer.ghost = ghostAt(3, far);
    assert.ok(c.at(2.5).x > home.x + 6, 'another run is watched again');
  }
});

test('a key while the camera is still coming softly back hurries it', async () => {
  const c = await camera(), home = c.at(1);
  c.trainer.ghost = ghostAt(3, c.G.p.x + 12); c.at(2.5);
  c.trainer.ghost = null; c.at(.1);
  c.trainer.input = { ...none(), r: true };
  assert.ok(Math.abs(c.at(.5).x - home.x) < .5);
});

test('in any other level the camera does not care about the trainer', async () => {
  const town = () => create({ area: 'cemetery' }), level = LEVELS.cemetery;
  const plain = await camera({ level, G: town(), trainer: null }), with_ = await camera({ level, G: town(), trainer: trainerStub({ ghost: ghostAt(3, 670), open: true }) });
  for (const c of [plain, with_]) c.G.p.x += 4;
  assert.deepEqual(with_.at(.3), plain.at(.3)); assert.deepEqual(with_.at(2), plain.at(2));
});

test('with the settings open, he and the ring of the station lie left of the panel', async () => {
  for (let i = 0; i < L.DRILLS.length; i++) {
    const c = await camera({ G: settle(game(i)) }), shut = c.at(1), ring = L.RINGS.find(r => r.id === L.DRILLS[i].rings[0]);
    c.trainer.open = true; const open = c.at(4);
    for (const [what, x] of [['he', c.G.p.x], ['ring', ring.x]]) assert.ok(across(open, x) > .04 && across(open, x) < .69, `station ${i} ${what}: ${across(open, x)}`);
    assert.ok(open.y + open.z / 2 > ring.y + .5 && open.y - open.z / 2 < c.G.p.y - .5, `station ${i}: ring and feet in height`);
    c.trainer.open = false; const again = c.at(5);
    assert.ok(Math.abs(again.x - shut.x) < .1 && Math.abs(again.z - shut.z) < .1, `station ${i}: back`);
  }
});

test('an upright window is left as it is when the settings open', async () => {
  const c = await camera({ size: [600, 800] }), shut = c.at(2);
  c.trainer.open = true; assert.deepEqual(c.at(2), shut);
});

test('done rings a small bell, pull and settle are heard, a new try is silent', () => {
  let started = 0;
  const node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'start' ? () => { started++; } : (o[k] = node())), apply: () => node(), set: (o, k, v) => (o[k] = v, true) });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  for (const make of ['createOscillator', 'createBufferSource']) C[make] = () => node();
  C.createGain = () => { const g = node(); g.connect = to => to; return g; };
  const warn = console.warn; console.warn = () => {};
  const a = createAudio({ base: 'assets/audio', context: C }); a.start(); a.tick({ x: 0, y: 0 });
  const heard = (type, ev) => { const n = started; a.play(type, ev); return started - n; };
  assert.ok(heard('drill', { x: 0, y: 0, what: 'done' }) > 0);
  assert.equal(heard('drill', { x: 0, y: 0, what: 'again' }), 0);
  assert.ok(heard('pull', { x: 0, y: 5 }) > 0);
  assert.ok(heard('settle', { x: 0, y: 2 }) > 0);
  console.warn = warn;
});

// ---- the pull as one sees it
const act = (G, keys, n = 1) => { for (let i = 0; i < n; i++) step(G, { ...none(), ...keys }); };
// At the loaded ring of the station 'pull', the head bitten; want: the phase of pulling() the game is brought to.
function pulled(want, way = 3) {
  const G = settle(game(3, way)), o = G.pulls[0], ring = L.RINGS.find(r => r.id === o.ring), up = way < 3;
  G.p.x = ring.x - 2.5; act(G, {}, 30);
  act(G, { throw: true, u: up }); for (let i = 0; i < 90 && G.s.st !== 'bite'; i++) act(G, { throw: way === 1, u: up });
  act(G, { throw: way === 1 }, 20); assert.equal(pulling(G)?.phase, 'slack', 'bitten, the chain hangs slack');
  if (want !== 'slack') { if (way > 1) act(G, { throw: true }); for (let i = 0; i < 90 && pulling(G)?.phase !== want; i++) act(G, {}); }
  assert.equal(pulling(G)?.phase, want);
  return { G, o, ring };
}
const boards = (s, o) => s.add.filter(i => i.m === BOX && i.d[3] === 6 && Math.abs(i.d[0] - (o.x0 + o.x1) / 2) < .2);
const collar = (s, ring) => s.late.filter(i => i.m === TOR && i.d[3] === 5 && i.d[13] < .3 && Math.hypot(i.d[0] - ring.x, i.d[1] - ring.y) < .6);

test('while it holds tight, ring and ledge jerk a hand\'s breadth together, and dust trickles; slack and reeling they rest', () => {
  for (const want of ['slack', 'reel', 'taut']) {
    const { G, o, ring } = pulled(want), s = shoot(view().v, G, { t: 2 }), board = boards(s, o)[0], red = collar(s, ring)[0];
    const dy = board.d[1] - (o.y0 + o.y1) / 2, grains = s.add.filter(i => i.m === BOX && i.d[1] < o.y0 - .1 && i.d[1] > o.y0 - 2.5 && i.d[0] > o.x0 - .2 && i.d[0] < o.x1 + .2 && i.d[8] < .15);
    if (want !== 'taut') { assert.ok(Math.abs(dy) < 1e-6 && Math.abs(red.d[1] - ring.y) < 1e-6, `${want}: ${dy}`); assert.equal(grains.length, 0, want); continue; }
    assert.ok(dy < -.1 && dy > -.45, `${dy}`); assert.ok(Math.abs(red.d[1] - ring.y - dy) < .05, 'the ring with it');
    assert.ok(grains.length >= 4, `dust: ${grains.length}`);
    assert.equal(o.y1, L.PULLS[0].y1 + L.PULLS[0].from, 'the rules\' box stays where it is');
  }
});

test('the ghost shows the same: its pale copy of the thing jerks while its chain holds', () => {
  const { v, trainer } = view(), G = settle(game(3, 3)), { G: ghost, o } = pulled('taut');
  trainer.ghost = ghost; v.remember(G); v.update(G, 1 / 60);
  const pale = shoot(v, G, { t: 2 }).late.filter(i => i.m === BOX && Math.abs(i.d[0] - (o.x0 + o.x1) / 2) < .2 && i.d[8] > 1);
  assert.ok(pale.length > 0); assert.ok(pale.every(i => i.d[1] < (o.y0 + o.y1) / 2 + .2));
});

test('it goes tight: dust at the thing, and hardly a shake', () => {
  const { v } = view(), { G, o, ring } = pulled('taut'); let puffs = 0;
  const shake = v.event(G, { type: 'taut', x: ring.x, y: ring.y, id: o.id }, { puff: () => puffs++, sparks() {} });
  assert.ok(puffs > 0 && shake >= 0 && shake < .08, `${puffs} ${shake}`);
});

test('hauling he leans back, braced, both hands ahead of his chest toward the ring', () => {
  const bones = [], pose = { speed: 0, phase: 0, ground: true, vy: 0, thr: 0, armour: 0, t: 1, away: 1, idle: 0, land: 0, kick: -1 };
  const rig = () => new Rig(() => {}, [0, 0, 0], [0, 0, 0, 1], 1, 0);
  const free = drawHero(rig(), pose), haul = drawHero(rig(), { ...pose, haul: { k: .5, taut: false } });
  assert.ok(haul.neck[0] < free.neck[0] - .12, `${free.neck[0]} ${haul.neck[0]}`);
  assert.ok(haul.hands && haul.hands[0] > haul.chest[0] + .2, 'hands ahead');
});

// ---- the glowing ring, in every area
const halos = s => s.late.filter(i => i.m === TOR && i.d[3] === 5 && i.d[13] > .5);
function atHoop(chain = true) {
  const G = create({ area: 'quarter', grip: grip(3), keep: { ...newKeep(), chain } });
  G.en = []; G.keep.chain = chain; Object.assign(G.p, { x: 137, y: 8, base: 8, build: 0, inv: 99, f: 1 }); Object.assign(G.s, { x: 137, y: 9.3 });
  act(G, {}, 30); G.en = [];
  return G;
}

test('outside the trainer the ring the next press would reach glows, from the chain on; asked anew every third rule step', () => {
  const G = atHoop(), ring = target(G, none()); assert.ok(ring);
  const v = createDrillView({}, A, {});
  assert.equal(halos(shoot(v, G)).length, 0, 'nothing before a rule step');
  v.aim(G, none()); const h = halos(shoot(v, G)); assert.equal(h.length, 1); assert.ok(around(h, ring.x, ring.y, .05).length);
  G.p.x -= 40; assert.equal(halos(shoot(v, G)).length, 1, 'a picture asks nothing anew'); v.aim(G, none()); assert.equal(halos(shoot(v, G)).length, 0);
  const K = atHoop(), down = { ...none(), d: true }; v.clear(); v.aim(K, none()); v.aim(K, down); v.aim(K, down); assert.equal(halos(shoot(v, K)).length, 1, 'kept for two steps'); v.aim(K, down); assert.equal(halos(shoot(v, K)).length, 0);
  v.aim(atHoop(false), none()); assert.equal(halos(shoot(v, atHoop(false))).length, 0, 'not without the chain');
  const H = atHoop(); v.aim(H, none()); v.clear(); assert.equal(halos(shoot(v, H)).length, 0, 'gone with a new run');
  v.aim(H, { ...none(), d: true }); assert.equal(halos(shoot(v, H)).length, 0, 'with Down the throw is the ordinary one');
});

test('the glow follows a ring that moves', () => {
  const G = atHoop(); G.rings = G.L.RINGS.map(r => ({ ...r }));
  const v = createDrillView({}, A, {}); v.aim(G, none()); const ring = target(G, none());
  ring.x += .4; ring.y += .3; assert.ok(around(halos(shoot(v, G)), ring.x, ring.y, .05).length);
});
