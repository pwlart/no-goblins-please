import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { LEVELS } from '../src/sim/levels/index.js';
import { grip } from '../src/sim/grip.js';
import { create, step, standing } from '../src/sim/sim.js';
import { bot } from '../src/sim/bot.js';
import { areaOf, parseAt, safeGround, startAt, setGod } from '../src/sim/spot.js';

const { CHECK, SPIKES, SOLIDS, LIFTS, DOORS } = LEVELS.cemetery;

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, n, inp = {}, seen = []) => { for (let i = 0; i < n; i++) { step(G, { ...KEYS, ...inp }); seen.push(...G.ev); } return seen; };
function at(x, y, { check = 0, god = true, keep = false } = {}) {
  const G = create({ check });
  Object.assign(G.p, { x, y, base: y, build: 0, inv: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
  if (!keep) G.en = [];
  if (god) setGod(G, true);
  return G;
}

// Full state of whole runs, recorded before god mode existed (the clumsy player dies some 30 times on the way).
// A change of the rules or the level changes these: record them again then.
// Recorded again for the boot: the state gained G.kicks, G.boot and every enemy's stun. With those three left out, all these
// runs are tick for tick what they were before (no stun happens in any of them).
// Recorded again for part 2a's level data: more masonry, a fourth coffin, two bats in the vault, the tower cut in two for the
// shaft, and G.away, G.grave and G.s.knocked in the state. With those left out, every run is tick for tick what it was up to
// the blow of the bell, after which the game now goes on.
// Recorded again for the fixes to part 2a: the coffin in the shaft now counts him aboard with any part over the lid (only the
// bot runs differ, and only in that coffin's own away, height and state once he has walked off it), and the two bats of the
// vault stand further on (every run: their x and hx; up to x 440 nothing else differs).
// Once more for the second bat alone, now at x 491.5, out of earshot of the coffin post (again only x and hx before x 440).
// Recorded again for the trial pit below the cemetery: G.solids lists its masonry. With G.solids left out, every run is state for
// state what it was. The record is of way 1's chain: these runs are flown with that grip.
// Recorded again for the high places of the cemetery: G.pulls is new there and G.solids lists what hangs and the two new
// ledges. With G.solids and G.pulls left out, every run is state for state what it was.
// Recorded again for the deep secrets: G.solids lists the hollow tomb, its door and lid and the board; a flat throw over the
// sunken steps knocks on the gutter (one event, clumsy 7 from 2); and the safe now holds the bot for the 4.8 s of the chain
// moment. With G.solids, G.half, G.gift, the solid he stands on and that event left out, the clumsy runs are state for state
// what they were; the bot runs too up to the safe, and after it differ only in the events of that tick and in three clocks
// that skip it (giant, form, gargoyle).
// Recorded again for the office, the cabin, the roofs, the figure and the window. With the 77 new solids and what the figure and
// the window note in G.half left out, all seven sums are the ones recorded before, those of the high places too (plan/n2/proof-hashes.mjs). What is in the keep,
// the fifteen moved coins too, is not part of these sums.
// Recorded again for the bill: G.solids lists the two bars on the tower. With these left out all seven are the ones recorded before (plan/n3/proof-hashes.mjs).
// Recorded again for the bigger chain moment (6.4 s in place of 4.8): only the two bot runs, which open the safe, differ;
// with the old beat table in sim/gift.js all seven sums are still the old ones.
// Recorded again for the two rings that bear weight: the lowered roof of the vault is now five solids with a room between
// them, and two ledges. With that one block left out of the old solids and the seven new ones out of the new, all seven sums
// are the same on both sides (plan/notes31/proof-rings.mjs).
const clumsy = (G, n) => ({ l: false, r: n % 400 < 340, u: false, d: false, jump: n % 97 < 20, throw: n % 131 < 3 });
const BEFORE = [['bot', 1, 0, '41f7f9066e64c94d'], ['bot', 4, 4, '19ed00c3d806f506'], ['clumsy', 7, 0, 'b1ab5d3464d53a8e'], ['clumsy', 7, 1, '9639759c7d310c0c'],
  ['clumsy', 7, 2, '5382dca4a4dee9dd'], ['clumsy', 7, 3, '30375bb9ef5f2d4f'], ['clumsy', 7, 4, '1200c699cd387c31']];
test('with the mode off every run is the same as before, state for state', () => {
  for (const [who, seed, check, want] of BEFORE) {
    const h = createHash('sha256'), G = create({ seed, check, grip: grip(1) }), max = who === 'bot' ? 60 * 420 : 3600;
    setGod(G, false);
    for (let n = 0; n < max && G.phase !== 'end'; n++) { step(G, who === 'bot' ? bot(G) : clumsy(G, n)); standing(G); if (n % 30 === 0) h.update(JSON.stringify(G)); }
    h.update(JSON.stringify(G));
    assert.equal(h.digest('hex').slice(0, 16), want, `${who} seed ${seed} from ${check}`);
  }
});

test('switching the mode off again leaves no trace in the state', () => {
  const G = create(), H = create();
  setGod(H, true); setGod(H, false);
  assert.equal(JSON.stringify(H), JSON.stringify(G));
});

for (const k of ['candle', 'beetle', 'bat', 'rock', 'pall']) {
  test(`god mode: a ${k} cannot hurt him`, () => {
    for (const armour of [1, 0]) {
      // The coffin lives in the yard; with the yard's checkpoint already lit, nothing hands the armour back.
      const [X, Y, check] = k === 'pall' ? [272, 3, 4] : [20, 0, 0], there = o => { const G = at(X, Y, { check, ...o }); G.form.st = 'done'; return G; };
      const G = there();
      G.p.armour = armour;
      const e = { k, x: X + .1, y: Y + (k === 'rock' ? .5 : 0), hx: X, hy: Y, vx: 0, vy: 0, d: -1, t: 1, st: 1, hp: 3, live: true, w: .6, h: 1.2, act: 'rest', at: -99, cd: 99, hit: 0 };
      // A plain game is hurt by the very same thing.
      const P = there({ god: false }); P.p.armour = armour; P.en = [{ ...e }]; run(P, 1);
      assert.ok(armour ? P.p.armour === 0 : P.deaths === 1, `${k} does not reach him even without god mode`);
      G.en = [{ ...e }];
      const ev = run(G, 1);
      assert.deepEqual([G.deaths, G.p.dead, G.p.armour, G.p.freeze], [0, 0, armour, 0]);
      assert.ok(Math.abs(G.p.vx) < 1e-9 && G.p.x === X, 'not knocked back');
      assert.ok(!ev.some(v => v.type === 'armour' || v.type === 'die'));
    }
  });
}

test('god mode: every pit puts him back on the last safe ground, with no death and no reload', () => {
  for (const [i, k] of SPIKES.entries()) {
    // The floor he came from: the static one that ends at the pit's left side.
    const from = SOLIDS.filter(s => !['void', 'ceil', 'ledge'].includes(s.kind) && Math.abs(s.x1 - k.x0) < 1e-6 && s.y1 > k.y).sort((a, b) => b.y1 - a.y1)[0];
    assert.ok(from, `pit ${i} has a floor before it`);
    const G = at(from.x1 - 1.2, from.y1);
    G.en = [{ k: 'candle', x: 1, y: 0, hx: 1, hy: 0, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: false, w: .42, h: 1.2 }];
    const en = G.en, ev = run(G, 2);
    Object.assign(G.p, { x: (k.x0 + k.x1) / 2, y: k.y + .5, vx: 0, ground: false });
    run(G, 1, {}, ev);
    assert.ok(ev.some(v => v.type === 'rescue'), `pit ${i} at ${k.x0}: not put back (${G.p.x},${G.p.y})`);
    run(G, 30, {}, ev);
    assert.equal(G.deaths, 0); assert.equal(G.p.dead, 0);
    assert.equal(G.en, en, 'the enemies were not loaded again');
    assert.ok(G.p.ground && G.p.y === from.y1 && G.p.x < k.x0 + .31 && G.p.x > k.x0 - 3, `pit ${i}: back at ${G.p.x},${G.p.y}`);
    assert.equal(G.s.st, 'home');
    assert.ok(!ev.some(v => v.type === 'die' || v.type === 'respawn'));
  }
});

test('god mode: walking into the first grave ends on its near side', () => {
  const G = at(12, 0), seen = [];
  for (let n = 0; n < 600 && !seen.some(v => v.type === 'rescue'); n++) run(G, 1, { r: true }, seen);
  assert.ok(seen.some(v => v.type === 'rescue'));
  run(G, 30);
  assert.ok(G.p.ground && G.p.y === 0 && G.p.x > 12 && G.p.x < 14.31, `${G.p.x},${G.p.y}`);
  assert.equal(G.deaths, 0);
});

test('god mode: falling out of the world is undone too, and a ride or crumbling step is never the safe ground', () => {
  const G = at(20, 0);
  run(G, 3);
  Object.assign(G.p, { x: 30, y: LEVELS.cemetery.deathY - 7 }); run(G, 1);
  assert.deepEqual([G.p.x, G.p.y, G.deaths], [20, 0, 0]);
  const l = G.lifts[0];
  Object.assign(G.p, { x: (l.x0 + l.x1) / 2, y: l.y1, on: l, ground: true });
  assert.equal(standing(G), null, 'a coffin lift is no safe ground');
  const c = G.crumbles[0];
  Object.assign(G.p, { x: (c.x0 + c.x1) / 2, y: c.y1, on: c });
  assert.equal(standing(G), null, 'a crumbling step neither');
});

test('god mode switched on in mid-air over a pit still has somewhere to put him', () => {
  const G = create();
  G.en = [];
  Object.assign(G.p, { x: 15, y: 1, base: 0, ground: false, build: 0 });
  setGod(G, true);
  run(G, 200);
  assert.equal(G.deaths, 0);
  assert.ok(G.p.ground && G.p.y === 0 && (G.p.x <= 14.3 || G.p.x >= 16.3), `${G.p.x},${G.p.y}`);
});

test('a given safe spot is used and stays the hero\'s own copy', () => {
  const spot = { x: 5, y: 0 }, G = create();
  setGod(G, true, spot);
  run(G, 90, { r: true });
  assert.deepEqual(spot, { x: 5, y: 0 });
  assert.ok(G.god.x > 0);
});

test('the areas A to G follow the level', () => {
  for (const [x, a] of [[-3, 'A'], [0, 'A'], [30, 'A'], [45.5, 'B'], [90, 'B'], [97, 'C'], [124.5, 'C'], [130, 'D'], [190, 'D'], [201, 'E'], [240, 'E'], [256, 'F'], [298, 'F'], [302, 'G'], [354, 'G']]) assert.equal(areaOf(x), a, `x ${x}`);
});

test('?at is read strictly; bad values are ignored', () => {
  assert.deepEqual(parseAt('45.5,0'), { x: 45.5, y: 0 });
  assert.deepEqual(parseAt('150,-6'), { x: 150, y: -6 });
  assert.deepEqual(parseAt(' 12 , 3.5 '), { x: 12, y: 3.5 });
  for (const bad of [null, undefined, '', '1', '1,', ',2', '1,2,3', 'a,b', '1;2', 'NaN,0', 'Infinity,0', '1e3,0', '0x10,0', '1000,0', '-100,0', '10,500', '10,-50', '10,0<script>']) assert.equal(parseAt(bad), null, String(bad));
});

test('?at puts him on the spot, or on the next safe ground from the air, a wall or a pit', () => {
  const cases = [
    ['on a floor', 45.5, 0, 45.5, 0], ['in the air', 20, 7, 20, 0], ['over a roof in the air', 80, 12, 80, 8.6], ['inside a tomb', 23, .5, 23, 1.2], ['deep in the earth', 5, -5, 5, 0],
    ['in the tower', 340, 10, 340, 22.4], ['over a pit, near its left side', 14.4, 0, 13.7, 0], ['over a pit, near its right side', 16.2, 1, 16.9, 0], ['on a coffin lift', 210.5, -3, 207.7, -6],
    ['high on the ride', 325, 18, 325, 3], ['on a ledge', 72, 6, 72, 5.3],
  ];
  for (const [what, x, y, wx, wy] of cases) {
    const G = startAt({ x, y });
    assert.ok(Math.abs(G.p.x - wx) < .11 && G.p.y === wy, `${what}: ${G.p.x},${G.p.y}`);
    G.en = [];
    run(G, 90);
    assert.ok(G.p.ground && G.p.y === wy && G.deaths === 0, `${what}: does not stay, ${G.p.x},${G.p.y}`);
  }
  assert.equal(safeGround(create(), 15, 0).y, 0);
});

test('?at brings the checkpoint and the state of its area with it', () => {
  CHECK.forEach((c, i) => assert.equal(startAt(c).check, i, c.name));
  assert.equal(startAt({ x: 100, y: 0 }).check, 1);
  const early = startAt({ x: 150, y: -6 });
  assert.equal(early.gate.lever, false, 'the lever is still to be pulled before the portcullis');
  const past = startAt({ x: 180, y: -6 });
  assert.deepEqual([past.check, past.gate.lever, past.gate.open], [2, true, 1]);
  assert.equal(startAt({ x: 280, y: 3 }).form.st, 'wait');
  assert.equal(startAt({ x: 300, y: 3 }).form.st, 'done');
  const tea = startAt({ x: 121, y: 8.4 });
  assert.ok(tea.wall.off && tea.wall.open === 1, 'inside the walled chamber the wall is broken');
  assert.ok(!startAt({ x: 113, y: 8.4 }).wall.off);
  // Enemies behind the checkpoint stay away, as after any respawn there.
  assert.ok(startAt({ x: 100, y: 0 }).en.every(e => e.x > CHECK[1].x + 3));
  const G = startAt({ x: 100, y: 0 }); G.p.armour = 0; G.p.inv = 0; G.p.y = LEVELS.cemetery.deathY - 1; run(G, 200);
  assert.equal(G.p.x, CHECK[1].x, 'a death there leads back to that checkpoint');
});
