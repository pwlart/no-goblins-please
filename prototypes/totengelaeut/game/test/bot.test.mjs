import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, DT } from '../src/sim/sim.js';
import { bot } from '../src/sim/bot.js';
import { startAt } from '../src/sim/spot.js';
import { newKeep, trialKeep } from '../src/sim/keep.js';
import { runAll } from './through.mjs';

const { CHECK } = LEVELS.cemetery;

function play(opts) {
  const G = create(opts), log = [];
  let steps = 0;
  for (; steps < 60 * 420 && G.phase !== 'end'; steps++) {
    step(G, bot(G));
    for (const e of G.ev) if (e.type === 'die') log.push(`${e.why} ${e.x.toFixed(1)},${e.y.toFixed(1)}`);
  }
  return { G, log, secs: steps * DT, where: `at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)} check ${G.check}; died: ${log.join(' | ')}` };
}

for (const seed of [1, 2, 3, 4, 5]) {
  test(`the bot plays the whole route within the time window (seed ${seed})`, t => {
    const { G, secs, where } = play({ seed });
    t.diagnostic(`seed ${seed}: ${secs.toFixed(1)} s, ${G.deaths} deaths, ${where}`);
    assert.equal(G.phase, 'end', where);
    assert.ok(G.deaths <= 2, where);
    assert.ok(secs >= 95 && secs <= 240, `${secs.toFixed(1)} s`);
  });
  test(`the bot reaches the end from every checkpoint (seed ${seed})`, t => {
    for (let check = 1; check < CHECK.length; check++) {
      const { G, secs, where } = play({ seed, check });
      t.diagnostic(`seed ${seed} check ${check}: ${secs.toFixed(1)} s, ${G.deaths} deaths`);
      assert.equal(G.phase, 'end', `from ${check}: ${where}`);
      assert.ok(G.deaths <= 2, `from ${check}: ${where}`);
    }
  });
}

test('the same seed gives the same run twice', () => {
  const a = play({ seed: 2 }), b = play({ seed: 2 });
  assert.equal(a.secs, b.secs);
  assert.equal(JSON.stringify(a.G), JSON.stringify(b.G));
});

test('the bot gets going from the narrow slot and from any spot on a narrow ledge', () => {
  const spots = [];
  for (const x of [66.35, 66.5, 66.7]) spots.push([1, x, 0]);
  for (let x = 313; x <= 315.6; x += .1) spots.push([5, x, 6.6]);
  for (let x = 318; x <= 320.6; x += .2) spots.push([5, x, 8.4]);
  for (const [check, x, y] of spots) {
    const G = create({ check });
    G.en = [];
    Object.assign(G.p, { x, y, base: y, build: 0 }); Object.assign(G.s, { x, y: y + 1.3 });
    const goal = check === 1 ? () => G.p.x > 78 : () => G.p.y > 20;
    for (let i = 0; i < 60 * 30 && !goal(); i++) step(G, bot(G));
    assert.ok(goal(), `stuck from ${x.toFixed(1)},${y} at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
  }
});

// The dark below (package A: the trial pit).
const still = { l: false, r: false, u: false, d: false, jump: false, throw: false };
// Ticks until he stands on the ground again, or null if he dies or takes longer than 40 s.
function climbOut(G) {
  for (let n = 0; n < 60 * 40; n++) { step(G, bot(G)); if (G.p.dead) return null; if (G.p.ground && G.p.y > -.1 && !G.below) return n; }
  return null;
}

test('the bot finds its way out of the trial pit from six places, with and without the ladder', () => {
  const places = [[39, -20.1], [33, -19.2], [19, -19.2], [30, -15.4], [39, -15.4], [17, -17.3]];
  for (const eggs of [[], ['porter'], ['ladder-trial', 'porter']]) for (const [x, y] of places) for (let seed = 1; seed <= 20; seed++) {
    if (x < 34.7 && y < -16 && !eggs.includes('porter')) continue; // behind the closed grate: nobody gets there
    const G = startAt({ x, y }, 'cemetery', { ...newKeep(), eggs: [...eggs], chain: seed % 4 === 0 });
    for (let i = 0; i < seed * 7; i++) step(G, still); // another moment of the beetle's round
    assert.ok(climbOut(G) !== null, `from ${x},${y} [${eggs}] seed ${seed}: at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
  }
});

test('the bot gets out after a clumsy start: rinsed, the head called on a stone, in the basin, on a board, facing wrong', () => {
  const open = (x, y, eggs = ['porter']) => { const G = startAt({ x, y }, 'cemetery', { ...newKeep(), eggs: [...eggs] }); for (let i = 0; i < 3; i++) step(G, still); return G; };
  const out = (G, what) => assert.ok(climbOut(G) !== null, `${what}: at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
  const rinsed = open(32.6, -19.2); for (let i = 0; i < 200 && !rinsed.below.rinsed; i++) step(rinsed, { ...still, l: true }); assert.equal(rinsed.below.rinsed, 1); out(rinsed, 'rinsed');
  const stone = open(32.6, -19.2); for (let i = 0; i < 900 && !stone.p.on?.ghost; i++) step(stone, bot(stone)); assert.ok(stone.p.on?.ghost); step(stone, { ...still, throw: true }); out(stone, 'head called on a stone');
  out(open(42, -20.1), 'in the basin');
  const G = open(39, -20.1, ['ladder-trial']), board = G.solids.filter(s => s.grows === 'ladder-trial').map(s => s.y1).sort((a, b) => a - b);
  for (const y of board) { const B = open(39, -20.1, ['ladder-trial']); Object.assign(B.p, { x: 41.9, y, base: y }); Object.assign(B.s, { x: 41.9, y: y + 1.3 }); out(B, `on the board at ${y}`); }
  for (const x of [22, 30, 36]) { const U = open(x, -15.4); U.p.f = -1; out(U, `upper deck facing west at ${x}`); }
});

test('the bot falls into pit 40 once, gets out and goes on to the bell', t => {
  const G = create({ seed: 1 });
  let fell = false, below = false, out = false, secs = 0;
  for (let n = 0; n < 60 * 420 && G.phase !== 'end'; n++, secs += DT) {
    // At the near lip of the pit, once: on to the right without the jump.
    fell ||= G.p.ground && Math.abs(G.p.y) < .1 && G.p.x > 38 && G.p.x < 40;
    step(G, fell && !below ? { ...still, r: true } : bot(G));
    below ||= !!G.below; out ||= below && !G.below && G.p.ground && G.p.y > -.1;
    assert.ok(!G.ev.some(e => e.type === 'die' && e.why === 'spikes'), `into an open pit at ${G.p.x.toFixed(1)}`);
  }
  t.diagnostic(`${secs.toFixed(1)} s, ${G.deaths} deaths`);
  assert.ok(below && out, `below ${below}, out ${out}, at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
  assert.equal(G.phase, 'end', `at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
  assert.ok(G.deaths <= 2);
});

test('the bot does not stand off against the beetle for ever: the upper deck at many moments of its round', () => {
  for (const eggs of [['porter'], ['porter', 'ladder-trial']]) for (const x of [22.5, 23.5, 24, 30, 36]) for (const idle of [0, 46, 92, 138, 207, 276, 345, 414, 483, 552]) {
    const G = startAt({ x, y: -15.4 }, 'cemetery', { ...newKeep(), eggs: [...eggs] });
    for (let i = 0; i < idle; i++) step(G, still);
    if (G.p.dead || !G.p.armour || G.p.y < -15.5) continue; // the beetle had him while he stood there
    assert.ok(climbOut(G) !== null, `from ${x} after ${idle} [${eggs}]: at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
  }
});

test('the bot does not turn to and fro for ever at the edge of the place it throws from or looks from', () => {
  for (const [eggs, edge] of [[['porter'], 32.3], [[], 35.6]]) for (let i = -20; i <= 20; i++) for (const f of [-1, 1]) {
    const G = startAt({ x: edge, y: -19.2 }, 'cemetery', { ...newKeep(), eggs: [...eggs] });
    for (let n = 0; n < 60; n++) step(G, still);
    Object.assign(G.p, { x: edge + i * .002, f, vx: f * .5 }); // half a tick of walking: the pace at which it swung
    assert.ok(climbOut(G) !== null, `from ${G.p.x.toFixed(3)} facing ${f} [${eggs}]: at ${G.p.x.toFixed(3)},${G.p.y.toFixed(1)}`);
  }
});

// The Ossuary Works (ways-works.js).
const WORKS = LEVELS.works;
const worksKeep = () => ({ ...newKeep(), area: 'works', chain: true });
// The bot from here to the door at the end; a death is a failure.
function toTheDoor(G, what) {
  for (let n = 0; n < 60 * 300 && G.phase !== 'end'; n++) {
    step(G, bot(G));
    const d = G.ev.find(e => e.type === 'die');
    assert.ok(!d, `${what}: died (${d?.why}) at ${d?.x.toFixed(1)},${d?.y.toFixed(1)}`);
  }
  assert.equal(G.phase, 'end', `${what}: at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)} check ${G.check} round ${G.chase?.r ?? '-'} ${G.chase?.st ?? ''}`);
}
const mulberry = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

test('the bot goes through the works from the front door to the door at the end, ten seeds', () => {
  for (let seed = 1; seed <= 10; seed++) toTheDoor(create({ area: 'works', seed, keep: worksKeep() }), `seed ${seed}`);
});

test('the bot goes through the works from every checkpoint', () => {
  for (const seed of [1, 2, 3]) for (let check = 1; check < WORKS.CHECK.length; check++) toTheDoor(create({ area: 'works', seed, check, keep: worksKeep() }), `seed ${seed} check ${check}`);
});

test('the bot finds on in the works from twenty places on the way, at any moment of the wheels', () => {
  const r = mulberry(6);
  for (let i = 0; i < 20; i++) {
    const x = 3 + (i + r()) * 23.4, G = startAt({ x, y: x > 150 ? 14 : 3 }, 'works', trialKeep(WORKS));
    G.t += r() * 9;
    toTheDoor(G, `place ${x.toFixed(1)} (${G.p.x.toFixed(1)},${G.p.y})`);
  }
});

test('the bot finds on in the works from where falls and clumsy steps leave him', () => {
  const spots = [
    [48, -4.2], [47, -2.1], [48.9, -4.2], // in the cellar under the open hatch
    [153.5, 3], [165, 3], [177, 3], [153.5, 7.2], [140.5, 5.1], // under the first wheel, on its boards, on the crates
    [81.7, 0], [102.9, 3], [230.5, 14], // at a lip with no speed, at a seam of two floors
    [152, 10], [292.3, 12.5], [403.5, 12.5], [205, 30.2], [477, 14], // at a wheel's mark, in the chase's dips, at the reliquary, past the door
  ];
  for (const [x, y] of spots) {
    const keep = trialKeep(WORKS); if (y < 0) keep.eggs.push('chute');
    toTheDoor(startAt({ x, y }, 'works', keep), `from ${x},${y}`);
  }
  // Past the plinth without the chicken: he goes back for it.
  const G = create({ area: 'works', check: 7, keep: worksKeep() });
  Object.assign(G.p, { x: 290, y: 14, base: 14 }); Object.assign(G.s, { x: 290, y: 15.3 });
  toTheDoor(G, 'past the chicken');
  // The throw already held down when he comes to the wheel's mark.
  const H = create({ area: 'works', check: 4, keep: worksKeep() });
  Object.assign(H.p, { x: 151.8, y: 10, base: 10, tHeld: true }); Object.assign(H.s, { x: 151.8, y: 11.3 });
  toTheDoor(H, 'the throw held');
});

// Somebody else presses the keys in the middle of each round of the chase, for up to seven seconds; then the bot takes over.
test('the bot takes over in the middle of every round of the chase', () => {
  const still = { l: false, r: false, u: false, d: false, jump: false, throw: false };
  for (const round of [1, 2, 3]) {
    const check = WORKS.CHECK.findIndex(c => c.chase === round);
    for (let seed = 1; seed <= 8; seed++) {
      const r = mulberry(round * 100 + seed), G = create({ area: 'works', seed, check, keep: worksKeep() });
      for (let n = 60 + r() * 540; n > 0; n--) step(G, bot(G));
      let keys = {};
      for (let n = 0; n < 30 + seed * 50 && G.phase === 'play'; n++) {
        if (n % 20 === 0) keys = { l: r() < .4, r: r() < .4, jump: r() < .35, throw: r() < .4 };
        step(G, { ...still, ...keys });
      }
      // Let him come down before the bot is judged: a fall already under way is not its doing.
      for (let n = 0; n < 300 && (!G.p.ground || G.p.dead); n++) step(G, still);
      toTheDoor(G, `round ${round} seed ${seed}`);
    }
  }
});

// Five seeds side by side (through.mjs), with the game's grip: every area, the exits taken, not one death.
test('the bot plays from the first grave to the end card of the works, five seeds', async t => {
  for (const r of await runAll([1, 2, 3, 4, 5])) {
    t.diagnostic(`seed ${r.seed}: ${r.total} s (${r.secs.join(' + ')}), ${r.deaths} deaths`);
    assert.deepEqual([r.areas, r.phase, r.deaths], [['cemetery', 'quarter', 'works'], 'end', 0], `seed ${r.seed}: ${r.at}; died ${r.died.join(' | ')}`);
    // By single presses, and over the rings of the way out of the vault, in Splint's arena and on both wheels.
    assert.ok(r.held < .15, `seed ${r.seed}: throw held ${r.held.toFixed(2)} s on a biting head`);
    for (const id of ['exit1', 'exit2', 'exit3', 'try1', 'try2', 'arena']) assert.ok(r.bites.includes(id), `seed ${r.seed}: never bit ${id}`);
    for (const w of ['w1-', 'w2-']) assert.ok(r.bites.some(id => id.startsWith(w)), `seed ${r.seed}: no ring of ${w}`);
  }
});
