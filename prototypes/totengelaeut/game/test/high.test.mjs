// The three high places of the cemetery (sim/high.js, part `high` of levels/secrets.js): what hangs at their rings and comes
// down, the clink without the chain, the bell, the empty frame and its likeness, the knight's visor and his tooth.
// flood-high.mjs searched the heights, high-hand.mjs flies the three places by a late hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, DT } from '../src/sim/sim.js';
import { grip } from '../src/sim/grip.js';
import { newKeep, pack, unpack, toSave } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { run as hand } from './high-hand.mjs';

const { PULLS, HIGH, EGGS, RINGS } = LEVELS.cemetery;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const BOXES = PULLS.flatMap(({ parts, ...o }) => (parts ? parts.map(q => ({ ...o, ...q })) : [o])).filter(o => ['wall', 'perch', 'arm'].includes(o.id));
// Where each pull is asked for, and what it brings.
const AT = { wall: { x: 83.4, y: 8.6, ring: 'over-cock', n: 1 }, perch: { x: 113.6, y: 8.4, ring: 'over-roof', n: 2 }, arm: { x: 250.4, y: 8.8, ring: 'over-purse', n: 3 } };

function at(x, y, { chain = true, keep, way = 3 } = {}) {
  const G = create({ keep: { ...(keep ?? newKeep()), chain }, grip: grip(way) });
  G.keep.chain = chain; G.en = []; G.form.st = 'done';
  put(G, x, y);
  return G;
}
function put(G, x, y, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, f, ground: true, on: null, build: 0, inv: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
}
function run(G, n, inp = {}) {
  const seen = [];
  for (let i = 0; i < n; i++) { step(G, { ...KEYS, ...(typeof inp === 'function' ? inp(i) : inp) }); seen.push(...G.ev.map(e => ({ ...e }))); }
  return seen;
}
const count = (seen, type) => seen.filter(e => e.type === type).length;
const throwIt = (G, keys = {}, n = 90) => run(G, n, i => (i < 2 ? { ...keys, throw: true } : {}));
// The pull, as played: bites the ring, then the press that reels in. Every event of it.
function pull(G, id, frames = 240) {
  const seen = run(G, 60, i => (i < 2 ? { u: true, throw: true } : {}));
  assert.equal(G.s.st, 'bite', `${id}: the ring is not bitten`);
  return [...seen, ...run(G, frames, i => (i < 2 ? { throw: true } : {}))];
}
const things = (G, id) => G.pulls.filter(o => o.id === id);

test('each pull comes down whole: its boxes from higher up to where the level says, one pull, one taut, one settle', () => {
  for (const [id, a] of Object.entries(AT)) {
    const G = at(a.x, a.y), want = BOXES.filter(o => o.id === id);
    assert.equal(things(G, id).length, a.n);
    for (const [i, o] of things(G, id).entries()) assert.deepEqual([o.st, o.y1], ['up', want[i].y1 + want[i].from]);
    const seen = pull(G, id);
    assert.deepEqual([count(seen, 'taut'), count(seen, 'pull'), count(seen, 'settle')], [1, 1, 1], id);
    for (const [i, o] of things(G, id).entries()) assert.deepEqual([o.st, o.x0, o.x1, o.y0, o.y1], ['down', want[i].x0, want[i].x1, want[i].y0, want[i].y1], id);
    assert.ok(G.pulls.filter(o => o.id !== id).every(o => o.st === 'up'), 'the others hang');
  }
});

// At the perch the blank wall beside the ring takes the ordinary throw while it stands, as it did before: up and throw, or the
// wall first. Bell and visor lie behind him there and take nothing.
test('the throw button alone bites the ring of each place from where the pull is asked for', () => {
  for (const [id, a] of Object.entries(AT)) {
    const G = at(a.x, a.y);
    if (id === 'perch') {
      run(G, 60, i => (i < 2 ? { throw: true } : {})); assert.equal(G.wall.hits, 1);
      Object.assign(G.wall, { hits: 3, open: 1 }); G.solids = G.solids.filter(s => s !== G.wall); run(G, 90); put(G, a.x, a.y);
    }
    run(G, 60, i => (i < 2 ? { throw: true } : {}));
    assert.deepEqual([G.s.st, G.s.ring?.id], ['bite', a.ring], id);
  }
});

test('what is down stays down over a death and hangs again after a reload', () => {
  const G = at(AT.wall.x, AT.wall.y); pull(G, 'wall');
  put(G, 60, -30); run(G, 240); assert.ok(!G.p.dead);
  assert.equal(things(G, 'wall')[0].st, 'down');
  assert.equal(create({ keep: unpack(pack(G.keep)), grip: grip(3) }).pulls.find(o => o.id === 'wall').st, 'up');
});

test('a death while it falls: it falls on and lies there in the next life', () => {
  const G = at(AT.arm.x, AT.arm.y);
  pull(G, 'arm', 30); assert.ok(things(G, 'arm').some(o => o.st === 'fall'));
  G.p.y = -40; G.p.ground = false; const seen = run(G, 400);
  assert.ok(count(seen, 'die') === 1 && count(seen, 'respawn') === 1 && things(G, 'arm').every(o => o.st === 'down'));
});

test('without the chain a head at a loaded ring clinks once a throw and flies as before', () => {
  for (const [id, a] of Object.entries(AT)) {
    const G = at(a.x, a.y, { chain: false, way: 1 }), bare = at(a.x, a.y, { chain: false, way: 1 }), ring = RINGS.find(r => r.id === a.ring);
    bare.solids = bare.solids.filter(o => !bare.pulls.includes(o)); bare.pulls = []; // nothing hangs: nothing can clink
    const seen = [];
    let near = 0;
    for (let n = 0; n < 2; n++) for (let i = 0; i < 300; i++) {
      const k = i < 2 ? { u: true, throw: true } : {};
      seen.push(...run(G, 1, k)); run(bare, 1, k);
      assert.deepEqual([G.s.x, G.s.y, G.s.st], [bare.s.x, bare.s.y, bare.s.st], `${id}: the flight changed at tick ${i}`);
      near += Math.hypot(G.s.x - ring.x, G.s.y - ring.y) < HIGH.clink;
    }
    if (!near) continue; // the ordinary head does not get there from here
    assert.equal(count(seen, 'throw'), 2, id);
    assert.deepEqual(seen.filter(e => e.type === 'clink').map(e => [e.id, e.x, e.y]), [[id, ring.x, ring.y], [id, ring.x, ring.y]], id);
  }
  const G = at(AT.wall.x, AT.wall.y); const seen = throwIt(G, { u: true });
  assert.equal(count(seen, 'clink'), 0, 'with the chain he bites instead');
});

// A ring is reached without the chain from below it: the pillar's, from its top.
test('the clink can be had at all', () => {
  let all = 0;
  for (const [, a] of Object.entries(AT)) {
    const ring = RINGS.find(r => r.id === a.ring);
    for (const dx of [-.5, -1.5, -2.5, -3.5, -4.5]) { const G = at(ring.x + dx, a.y, { chain: false, way: 1 }); all += count(throwIt(G, { u: true }), 'clink') + count(throwIt(G, {}), 'clink'); }
  }
  assert.ok(all > 0);
});

// The head as it is in mid air, on its way to a place.
function sendHead(G, x, y, vx = 6, vy = 0) { Object.assign(G.s, { st: 'fly', x: x - vx * DT, y: y - vy * DT, vx, vy, idle: 0 }); return run(G, 1); }
const BELL = EGGS.find(e => e.id === 'knell'), VISOR = EGGS.find(e => e.id === 'visor');

test('the bell knells at every strike and counts once', () => {
  const G = at(91, 15.3);
  G.pulls.forEach(o => { o.st = 'down'; });
  const seen = [...throwIt(G, {}, 120), ...throwIt(G, {}, 120)];
  assert.equal(count(seen, 'knell'), 2);
  assert.deepEqual(seen.filter(e => e.type === 'egg' && e.id === 'knell').length, 1);
  assert.ok(G.keep.eggs.includes('knell'));
});

test('the frame: a curtain as he walks in, half a second later the flash, and his likeness kept', () => {
  const { x, y } = HIGH.frame, G = at(x - 1.5, y);
  let t = 0, curtain, flash, egg;
  for (let i = 0; i < 120; i++) {
    const before = G.p.x;
    for (const e of run(G, 1, { r: true })) { if (e.type === 'curtain') curtain = t; if (e.type === 'flash') flash = t; if (e.type === 'egg' && e.id === 'still') egg = t; }
    assert.ok(G.p.x > before || i < 2 || G.p.x > 128.5, 'the frame does not stop him');
    t += DT;
  }
  assert.ok(flash - curtain > HIGH.flash - DT && flash - curtain < HIGH.flash + 2 * DT, `${flash - curtain}`);
  assert.equal(egg, flash);
  const [f, motion, , away] = G.keep.pose;
  assert.deepEqual([G.keep.pose.length, f, motion, away], [7, 1, 1, 0]);
  // Once and for all.
  const old = [...G.keep.pose];
  put(G, x - 1.5, y, 1);
  const again = run(G, 120, { r: true });
  assert.ok(!again.some(e => e.type === 'curtain' || e.type === 'flash'));
  assert.deepEqual(G.keep.pose, old);
});

test('the likeness: standing, facing left, in the air, without his head, with what armour he has', () => {
  const { x, y } = HIGH.frame;
  const stand = at(x, y); stand.p.f = -1; run(stand, 60);
  assert.deepEqual(stand.keep.pose.slice(0, 4), [-1, 0, 1, 0]);
  const bare = at(x, y); bare.p.armour = 0; run(bare, 60);
  assert.equal(bare.keep.pose[2], 0);
  const air = at(x, y); run(air, 2); // the curtain
  run(air, 16); run(air, 6, { jump: true }); // he leaps just before the flash
  for (let i = 0; i < 20 && !air.keep.pose; i++) run(air, 1, { jump: true });
  assert.equal(air.keep.pose?.[1], 2);
  const headless = at(x, y); run(headless, 1); // in
  for (let i = 0; i < 60 && !headless.keep.pose; i++) run(headless, 1, i === 20 || i === 21 ? { u: true, throw: true } : {});
  const [, , , away, dx, dy] = headless.keep.pose;
  assert.equal(away, 1); assert.ok(dy > 1.5 && Math.abs(dx) < 2, `${dx},${dy}`);
});

test('a death in the half second takes the picture with it; the next visit takes it', () => {
  const { x, y } = HIGH.frame, G = at(x, y);
  run(G, 5); G.p.y = -40; G.p.ground = false;
  const seen = run(G, 400);
  assert.ok(count(seen, 'die') === 1 && !count(seen, 'flash') && !G.keep.eggs.includes('still') && !G.keep.pose);
  put(G, x, y); G.pulls.forEach(o => { o.st = 'down'; });
  assert.equal(count(run(G, 60), 'flash'), 1);
});

test('pose through pack and unpack: sound kept, broken dropped without a word, missing is no field', () => {
  const keep = { ...newKeep(), pose: [1, 2, 1, 1, -.5, 2.1, 1.15] };
  assert.deepEqual(unpack(pack(keep)).pose, keep.pose);
  assert.ok(!('pose' in newKeep()));
  assert.ok(!('pose' in unpack(pack(newKeep()))));
  for (const pose of ['x', 7, null, {}, [], [1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0], [1, 3, 0, 0, 0, 0, 0], [1, 0, 3, 0, 0, 0, 0], [1, 0, 0, 2, 0, 0, 0], [1, 0, 0, 0, null, 0, 0], [1, 0, 0, 0, 0, 1e9, 0], ['1', 0, 0, 0, 0, 0, 0]]) {
    const out = unpack(JSON.stringify({ ...newKeep(), pose }));
    assert.ok(out && !('pose' in out), JSON.stringify(pose));
  }
  // A save of the old way with it loads as any other.
  assert.deepEqual(unpack(JSON.stringify(keep)).pose, keep.pose);
});

test('the visor opens to a head from the shoulder, gives his only tooth, and that is picked up', () => {
  const G = at(247.4, 15.1);
  G.pulls.forEach((o, i) => { const b = BOXES.filter(q => q.id === o.id); if (o.id === 'arm') { o.st = 'down'; o.y1 = b[G.pulls.filter(q => q.id === o.id).indexOf(o)].y1; o.y0 = o.y1 - .3; } });
  G.p.f = -1;
  const seen = throwIt(G, {}, 100);
  assert.ok(G.keep.eggs.includes('visor'), 'the visor is shut');
  assert.equal(seen.find(e => e.type === 'egg' && e.id === 'visor')?.gives.k, 'tooth');
  run(G, 120, i => (G.p.x > VISOR.gives.x + .05 ? { l: true } : {}));
  run(G, 40);
  assert.ok(G.keep.teeth.includes('cemetery-4'));
  const keep = unpack(pack(G.keep));
  assert.ok(keep.teeth.includes('cemetery-4') && keep.eggs.includes('visor'));
});

test('the old eggs are as they were: the weathercock from the gallery, the plate on the roof', () => {
  const G = at(88.6, 13.2);
  G.pulls.forEach(o => { o.st = 'down'; });
  for (let dx = 0; dx <= 1 && !G.keep.eggs.includes('cock'); dx += .25) { put(G, 88 + dx, 13.2); throwIt(G, { u: true }, 120); }
  assert.ok(G.keep.eggs.includes('cock'), 'the weathercock');
  const P = at(120, 13.8);
  run(P, 180, { r: true }); run(P, 60);
  assert.ok(P.keep.eggs.includes('plate'), 'the plate');
});

test('test mode: whatever he finds in it stays out of the real keep, and its save', () => {
  const { x, y } = HIGH.frame, G = at(x, y);
  setGod(G, true);
  put(G, x, y); run(G, 60); put(G, 91, 15.3); G.pulls.forEach(o => { o.st = 'down'; }); throwIt(G, {}, 120);
  assert.ok(G.keep.eggs.includes('still') && G.keep.eggs.includes('knell') && G.keep.pose);
  assert.equal(toSave(G), null);
  setGod(G, false);
  assert.ok(!G.keep.eggs.includes('still') && !G.keep.eggs.includes('knell') && !G.keep.pose && !G.keep.teeth.includes('cemetery-4'));
});

test('test mode switched on in the half second: no picture for the real run', () => {
  const { x, y } = HIGH.frame, G = at(x, y);
  run(G, 5); setGod(G, true); run(G, 60); setGod(G, false); run(G, 5);
  assert.ok(!G.keep.pose && !G.keep.eggs.includes('still'));
});

test('a late hand gets through all three places, also one that stops and fumbles', () => {
  for (const place of ['A', 'B', 'C']) for (const late of [0, 24, 40]) for (const clumsy of [false, true]) {
    const o = hand(place, late, 3, { clumsy });
    assert.ok(o.ok, `${place} late ${late}${clumsy ? ' clumsy' : ''}: ${o.why}`);
  }
});

test('what the test mode has pulled down hangs again for one without the chain, and stays down for one who has it', () => {
  for (const chain of [false, true]) {
    const G = create({ keep: { ...newKeep(), chain }, grip: grip(3) }), up = G.pulls.map(o => o.y1), KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
    G.en = []; setGod(G, true); G.keep.chain = true;
    const put = () => { Object.assign(G.p, { x: 83.4, y: 8.6, base: 8.6, vx: 0, vy: 0, ground: true, build: 0, f: 1 }); Object.assign(G.s, { st: 'home' }); };
    put(); for (let i = 0; i < 60; i++) step(G, { ...KEYS, u: i < 2, throw: i < 2 });
    assert.equal(G.s.st, 'bite');
    for (let i = 0; i < 240; i++) step(G, { ...KEYS, throw: i < 2 });
    const wall = G.pulls.find(o => o.id === 'wall'); assert.equal(wall.st, 'down');
    setGod(G, false);
    assert.equal(G.keep.chain, chain); assert.equal(wall.st, chain ? 'down' : 'up');
    if (!chain) assert.deepEqual(G.pulls.map(o => o.y1), up);
    for (let i = 0; i < 60; i++) step(G, KEYS);
    assert.equal(G.p.dead, 0); assert.equal(G.p.ground, true);
  }
});
