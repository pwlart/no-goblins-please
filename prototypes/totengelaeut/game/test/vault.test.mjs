// The stretch under the bell tower: the coffin in the shaft, the vault with the safe, the chain hall, the coffin posts and
// the way up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, floorAt, travel, DT } from '../src/sim/sim.js';
import { bot } from '../src/sim/bot.js';
import { newKeep, pack, unpack, stamp, toSave } from '../src/sim/keep.js';
import { startAt } from '../src/sim/spot.js';
import { flood, traps } from './flood.mjs';
import { T, setLang } from '../src/texts.js';

const L = LEVELS.cemetery, { CHECK, SPIKES } = L;
const at = name => CHECK.findIndex(c => c.name === name);
const FAR = L.POSTS.find(o => o.id === 'start');
const IDLE = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const tick = (G, o) => { step(G, { ...IDLE, ...o }); return G.ev; };
const run = (G, n, o) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...tick(G, o)); return ev; };
const chained = () => ({ ...newKeep(), chain: true });
const put = (G, x, y) => { G.en = []; Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, inv: 99, ground: true }); Object.assign(G.s, { st: 'home', x, y: y + 1.3 }); return G; };
const shaft = G => G.lifts.find(l => l.sink);
// Plays until done, and tells where it ended if not.
function play(G, done, secs = 420) {
  let n = 0; const log = [], ev = [];
  for (; n < 60 * secs && !done(G); n++) {
    step(G, bot(G)); ev.push(...G.ev);
    for (const e of G.ev) if (e.type === 'die') log.push(`${e.why} ${e.x.toFixed(1)},${e.y.toFixed(1)}`);
  }
  return { n, ev, secs: n * DT, where: `at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)} check ${G.check}; died: ${log.join(' | ')}` };
}
// A run in which the bell has just run out.
function tolled(seed = 1) {
  const G = create({ seed, check: at('tower') }), r = play(G, G => G.ev.some(e => e.type === 'toll'));
  assert.equal(G.phase, 'toll', r.where);
  const ev = run(G, 60 * 9 + 2);
  return { G, ev };
}

test('the coffin in the shaft is the floor there and waits at the top until the blow', () => {
  const G = put(create({ check: at('tower') }), 359, 22.4), l = shaft(G);
  run(G, 180);
  assert.deepEqual([l.y1, G.p.y, G.p.on === l, l.st], [22.4, 22.4, true, 'wait']);
});

test('the bell runs out, the game goes on and a bill comes', () => {
  const { G, ev } = tolled();
  assert.equal(G.phase, 'play');
  assert.equal(ev.filter(e => e.type === 'bill').length, 1);
  assert.ok(!ev.some(e => e.type === 'end'));
  assert.ok(G.en.every(e => !e.loose || !e.live), 'what the ride brought is gone');
});

test('the coffin takes him down in about eight seconds, but only with his head on', () => {
  const { G } = tolled(), l = shaft(G);
  put(G, 359, 22.4); G.p.on = l;
  Object.assign(G.s, { st: 'back', idle: 0, x: 320, y: 40 });
  run(G, 45);
  assert.deepEqual([G.s.st, l.y1], ['back', 22.4], 'not without the head');
  for (let i = 0; i < 600 && l.y1 === 22.4; i++) tick(G, {});
  assert.equal(G.s.st, 'home');
  let n = 1; for (; n < 900 && l.y1 > -24; n++) tick(G, {});
  assert.ok(n * DT > 7.5 && n * DT < 8.5, `${n * DT} s`);
  run(G, 120);
  assert.deepEqual([l.y1, G.p.y, l.st], [-24, -24, 'bottom']);
});

// Half on the lid he holds it down. It used to rise with him, press him into the vault's roof and set him down 144 units away.
test('stepping half off the coffin at the bottom never gets him thrown through the vault', () => {
  for (const chain of [false, true]) for (let i = 0; i <= 20; i++) {
    const x = 360.3 + i * .05, G = put(create({ check: at('vault'), keep: { ...newKeep(), chain, eggs: ['toll'] } }), x, -24), l = shaft(G);
    Object.assign(l, { st: 'bottom', y1: l.low, y0: l.low - .5 });
    for (let n = 0; n < 600; n++) {
      const a = G.p.x, b = G.p.y; tick(G);
      assert.ok(Math.abs(G.p.x - a) < 1 && Math.abs(G.p.y - b) < 1, `at ${x.toFixed(2)}${chain ? ' with the chain' : ''}: from ${a.toFixed(2)},${b.toFixed(2)} to ${G.p.x.toFixed(2)},${G.p.y.toFixed(2)}`);
    }
    // As long as any part of him is over the lid it waits.
    if (x - G.p.w < l.x1) assert.deepEqual([l.st, l.y1, G.p.y], ['bottom', -24, -24], `at ${x.toFixed(2)}`);
  }
});

test('standing on the rim of the shaft, he does not keep the coffin down', () => {
  for (const [x, y1] of [[356.95, -24], [361.05, -24], [356.95, 20]]) {
    const G = put(create({ check: at('vault'), keep: { ...newKeep(), eggs: ['toll'] } }), x, 22.4), l = shaft(G);
    Object.assign(l, { st: y1 > 0 ? 'down' : 'bottom', y1, y0: y1 - .5 });
    run(G, 600);
    assert.deepEqual([G.p.y, l.st, l.y1], [22.4, 'wait', 22.4], `at ${x} with the lid at ${y1}`);
  }
});

test('walking left from the coffin at the bottom ends at a wall, walking right leads out', () => {
  const G = put(create({ check: at('vault') }), 359, -24);
  run(G, 300, { l: true });
  assert.ok(G.p.x >= 357 + .29 && G.p.y === -24, `${G.p.x},${G.p.y}`);
  run(G, 120, { r: true });
  assert.ok(G.p.x > 368 && G.p.y === -24, `${G.p.x},${G.p.y}`);
});

test('a death after the blow leaves the bell struck and the coffin waiting at the top', () => {
  const { G } = tolled();
  G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; run(G, 200);
  assert.deepEqual([G.p.dead <= 0, G.bell.st, G.phase, shaft(G).y1], [true, 'struck', 'play', 22.4]);
  assert.ok(G.keep.eggs.includes('toll'), 'and a save knows it');
  const H = put(create({ check: at('tower'), keep: structuredClone(G.keep) }), 359, 22.4);
  run(H, 600);
  assert.equal(shaft(H).y1, -24, 'loaded after the blow, the coffin starts');
});

test('every pit of the vault deeper than three has spikes', () => {
  const G = create();
  for (let i = 0, x = 357.45; x < 544.6; x = 357.45 + .1 * ++i) if (floorAt(G, x, -23.9) < -27) assert.ok(SPIKES.some(k => x >= k.x0 - 1e-6 && x <= k.x1 + 1e-6 && k.y < -24), `no spikes at ${x}`);
});

test('a run from a checkpoint past the step of the chain hall has the chain', () => {
  assert.equal(create({ check: at('post') }).keep.chain, true);
  assert.equal(create({ check: at('chain') }).keep.chain, false);
});

test('four knocks on the safe give the chain', () => {
  const G = create({ check: at('vault') }), r = play(G, G => G.keep.chain, 60);
  assert.ok(G.keep.chain, r.where);
  assert.equal(r.ev.filter(e => e.type === 'knocksafe').length, 4);
  assert.equal(r.ev.filter(e => e.type === 'safe').length, 1);
});

const fromCheck = (name, keep) => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const G = create({ seed, check: at(name), keep: keep() }), r = play(G, G => G.phase === 'end');
    assert.equal(G.phase, 'end', `seed ${seed}: ${r.where}`);
    assert.ok(G.deaths <= 2, `seed ${seed}: ${r.where}`);
  }
};
// He climbs out of the coffin in the vault, and nobody waits there to bite him.
test('no bat wakes at the coffin post in the vault while he only stands there', () => {
  const G = create({ check: at('post'), keep: chained() }), home = L.POSTS.find(o => o.id === 'vault'); travel(G, FAR);
  assert.deepEqual([G.p.x, G.p.y], [home.x, home.y], 'he is in the vault');
  assert.equal(G.en.filter(e => e.k === 'bat' && e.live && e.x > 480).length, 2, 'both bats are back');
  const ev = run(G, 60 * 10, {});
  assert.ok(!G.p.dead && G.p.armour === 1 && !ev.some(e => e.type === 'screech'));
});
// The first spikes under a ring test the swing alone: with the skull biting he has no weapon.
test('he can swing over the pit as long as he likes, and the bats still wait for him beyond it', () => {
  const ring = L.RINGS.find(o => o.id === 'pit'); let far = 0;
  // [chain length at the bite, ticks of Up, ticks of Down, in every so many]: plain pumping, and climbing that widens it.
  for (const [len, up, down, per] of [[3, 0, 0, 60], [4, 0, 0, 60], [5, 0, 0, 60], [6, 0, 0, 60], [8, 0, 0, 60], [2, 20, 40, 90], [2, 10, 40, 150], [4, 10, 20, 90]]) {
    const G = create({ check: at('chain'), keep: chained() }), p = G.p;
    Object.assign(p, { x: ring.x, y: ring.y - len - 1.3, ground: false, coyote: 0, hang: true, tHeld: true, build: 0, inv: 0, vx: 1 });
    Object.assign(G.s, { st: 'bite', ring, x: ring.x, y: ring.y, len, held: true, fresh: true, free: false, rise: 0, top: 0 });
    for (let n = 0; n < 60 * 30; n++) {
      const ev = tick(G, { throw: true, u: n % per < up, d: n % per >= per / 2 && n % per < per / 2 + down, r: p.vx >= 0, l: p.vx < 0 }); far = Math.max(far, p.x);
      assert.ok(G.s.st === 'bite' && !p.dead && p.armour === 1 && !ev.some(e => e.type === 'screech'), `length ${len}, ${(n * DT).toFixed(1)} s, at ${p.x.toFixed(2)},${p.y.toFixed(2)}`);
    }
  }
  assert.ok(far > 480.5, `the swing is a wide one: ${far}`);
  // Whatever hangs beyond the pit is out of earshot even at the chain's full length straight out.
  const bats = L.SPAWN.filter(e => e.k === 'bat' && e.x > ring.x && e.x < L.POSTS.find(o => o.id === 'vault').x);
  assert.equal(bats.length, 2);
  assert.ok(bats.every(e => e.x - 7.5 >= ring.x + 8), bats.map(e => e.x).join());
  const G = put(create({ check: at('chain'), keep: chained() }), 479, -24);
  G.en = create({ check: at('chain'), keep: chained() }).en;
  const ev = run(G, 240, { r: true });
  assert.equal(ev.filter(e => e.type === 'screech').length, 2, 'both come for him on the way to the post');
});

test('the bot finishes from the vault checkpoint', () => fromCheck('vault', newKeep));
test('the bot finishes from the chain hall checkpoint', () => fromCheck('chain', chained));
test('the bot finishes from the chain hall checkpoint also without the chain', () => fromCheck('chain', newKeep));
test('the bot finishes from the post checkpoint', () => fromCheck('post', chained));

// Stands at a post and holds Up.
const board = (G, n = 40) => run(G, n, { u: true });
const atPost = (G, id) => { const o = L.POSTS.find(o => o.id === id); put(G, o.x, o.y); return o; };
const die = G => { G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; return run(G, 200); };

test('the post in the vault takes him to the start, and only with his head on', () => {
  const G = create({ check: at('post') });
  atPost(G, 'vault'); Object.assign(G.s, { st: 'back', idle: 0, x: 460, y: 0 });
  const no = board(G, 30);
  assert.deepEqual([no.filter(e => e.type === 'post').map(e => e.ok), G.p.x], [[false], 500], 'refused once');
  run(G, 150);
  const ev = board(G);
  assert.deepEqual(ev.filter(e => e.type === 'post').map(e => e.ok), [true]);
  assert.deepEqual([G.p.x, G.p.y, G.away, G.s.st], [FAR.x, 0, { x: FAR.x, y: 0 }, 'home']);
  assert.ok(G.en.filter(e => e.live).length >= 25, 'the old monsters are back');
  board(G, 120);
  assert.equal(G.p.x, FAR.x, 'Up still held does not send him back');
  run(G, 30); board(G);
  assert.deepEqual([G.p.x, G.p.y, G.away], [500, -24, null]);
});

test('the posts at the start and before the yard stay shut until the vault one has been used', () => {
  for (const id of ['start', 'yard']) {
    const G = create({ check: id === 'yard' ? at('procession') : 0 });
    const o = atPost(G, id);
    assert.ok(!board(G, 120).some(e => e.type === 'post'), id);
    assert.equal(G.p.x, o.x);
    G.keep.eggs.push('post'); run(G, 2); board(G);
    assert.deepEqual([G.p.x, G.p.y, G.away], [500, -24, null], id);
  }
});

test('boarding a coffin post is saved on the tick he goes', () => {
  const G = create({ check: at('post') });
  atPost(G, 'vault'); run(G, 2);
  let text = null;
  for (let i = 0; i < 40 && !text; i++) if (tick(G, { u: true }).some(e => e.type === 'post')) text = toSave(G);
  assert.equal(G.p.x, FAR.x, 'he went');
  assert.ok(unpack(text)?.eggs.includes('post'), String(text));
});

test('a death while away brings him back to the post end, until a coffin takes him back', () => {
  const G = create({ check: at('post') });
  atPost(G, 'vault'); run(G, 2); board(G);
  run(G, 90); put(G, 60, 0); run(G, 30);
  die(G);
  assert.deepEqual([G.p.x, G.p.y, G.check, G.deaths], [FAR.x, 0, at('post'), 1]);
  assert.ok(G.en.length >= 25);
  run(G, 90); board(G);
  assert.equal(G.p.x, 500);
  die(G);
  assert.deepEqual([G.p.x, G.p.y, G.away], [497, -24, null]);
});

test('the coffin in the shaft brings him home too', () => {
  const G = create({ check: at('post') });
  atPost(G, 'vault'); run(G, 2); board(G);
  put(G, 359, -24); run(G, 5);
  assert.equal(G.away, null);
});

test('a coffin post ends hanging and standing on the skull', () => {
  const G = create({ check: at('post') }), ring = L.RINGS.find(r => r.id === 'bats');
  for (const free of [false, true]) {
    atPost(G, 'vault');
    Object.assign(G.s, { st: 'bite', ring, x: ring.x, y: ring.y, len: 4, free, held: true });
    Object.assign(G.p, { hang: !free, onSkull: free });
    travel(G, L.POSTS.find(o => o.id === 'vault'));
    assert.deepEqual([G.s.st, G.p.hang, G.p.onSkull, G.p.on, G.p.x], ['home', false, false, null, FAR.x]);
    run(G, 5);
    assert.deepEqual([G.s.st, G.s.x === G.p.x + .05], ['home', true]);
  }
});

test('a save made while away loads where the vault post is near', () => {
  const G = create({ check: at('post') });
  atPost(G, 'vault'); run(G, 2); board(G);
  const keep = unpack(pack(stamp(G))), H = create({ area: keep.area, check: keep.check, keep });
  assert.deepEqual([H.p.x, H.p.y, H.away, H.keep.chain, H.keep.eggs.includes('post')], [497, -24, null, true, true]);
});

test('a run started at a spot gets the checkpoint of its own storey, and the chain where it cannot do without', () => {
  // Past the step of the chain hall he has the chain, short of it the safe is still to be opened.
  for (const [x, y, check, chain] of [[455, -24, 'chain', true], [468, -26.8, 'chain', true], [500, -24, 'post', true], [420, -24, 'vault', false], [359, -24, 'vault', false], [364, 46, 'tower', false], [356, 22.4, 'tower', false]]) {
    const G = startAt({ x, y });
    assert.deepEqual([G.check, G.keep.chain], [at(check), chain], `at ${x},${y}`);
    die(G);
    assert.ok(Math.abs(G.p.y - L.CHECK[at(check)].y) < .01, `back at ${G.p.y} from ${x},${y}`);
  }
});

test('with the chain taken back past the step he can always get home: by the pit or by the post', () => {
  const G = create({ check: at('post') });
  G.keep.chain = false;
  atPost(G, 'vault'); run(G, 2); board(G);
  assert.equal(G.p.x, FAR.x);
});

// From every place he gets to with the chain (vault, niche, galleries), is there still a way out alive?
test('no place below the tower or up on the galleries traps him', async () => {
  const f = await flood(new URL('./flood-chain.mjs', import.meta.url), { threads: 3 }), stuck = traps(f);
  assert.ok(f.done.size > 0, 'no way out is ever found');
  assert.deepEqual(stuck.slice(0, 20), [], `${stuck.length} of ${f.nodes.size} places are traps`);
});

// Only the test mode can leave him there without it: it gives its finds back when it is switched off.
test('who comes back to a checkpoint past the step has the chain again', () => {
  const G = create({ check: at('post') });
  G.keep.chain = false;
  die(G);
  assert.deepEqual([G.p.x, G.keep.chain, G.p.onSkull], [497, true, false]);
});

test('the end card counts teeth, coins and the dead served, and the first tooth explains itself', () => {
  const counts = { t: '12:05', d: 3, z: 2, c: 41, n: 100, g: 1 };
  assert.equal(T('stats', counts), 'Zeit 12:05 · auseinandergefallen: 3× · Zähne 2 von 3 · Münzen 41 von 100 · Tote bedient: 1 von 3');
  setLang(false);
  assert.equal(T('stats', counts), 'Time 12:05 · fell apart: 3× · Teeth 2 of 3 · Coins 41 of 100 · Dead served: 1 of 3');
  assert.deepEqual([T('tooth'), T('parcel'), T('bill'), T('quiet')], ['A tooth. Somebody collects these.', 'Complete parcels only.', 'Invoice. 1 toll of the bell, unauthorised. Due immediately. S. Mord', 'Quiet, please!']);
  setLang(true);
  assert.deepEqual([T('tooth'), T('parcel'), T('bill'), T('quiet')], ['Ein Zahn. Irgendwer sammelt die.', 'Nur vollständige Sendungen.', 'Rechnung. 1 Glockenschlag, unbefugt. Zahlbar sofort. S. Mord', 'Ruhezeit!']);
});

// A hand reaches from .3 under his feet to .3 over his head; every find lies so over some floor, clear of spikes.
test('every coin, good and tooth lies within reach over a floor', () => {
  const G = create(), floors = [...G.solids.filter(s => !['void', 'lift', 'safe'].includes(s.kind))];
  // What hangs at a ring is a floor where it comes down to (pull.js): the knight's tooth lies over his arm once that is down.
  for (const o of L.PULLS.flatMap(o => o.parts ?? [o])) floors.push({ ...o, kind: o.kind ?? 'ledge' });
  const gifts = L.EGGS.filter(e => e.gives).map(e => e.gives);
  for (const c of [...L.COINS, ...L.GOODS, ...gifts]) {
    const on = floors.some(s => c.x > s.x0 - .5 && c.x < s.x1 + .5 && c.y - s.y1 > -.3 && c.y - s.y1 < 1.8);
    assert.ok(on, `${c.id} at ${c.x},${c.y} hangs in the air`);
    assert.ok(!floors.some(s => !s.low && !['ledge', 'crumble'].includes(s.kind) && c.x > s.x0 && c.x < s.x1 && c.y > s.y0 && c.y < s.y1), `${c.id} is walled in`);
  }
});

test('the iron boot breaks no lift: a lift has a number as `low`, only masonry has `true`', () => {
  const K = { l: false, r: false, u: false, d: false, jump: false, throw: false };
  for (let wait = 0; wait < 60; wait += 7) {
    const G = create({ check: 3, keep: { ...newKeep(), perks: ['boot'] } });
    Object.assign(G.p, { x: 205, y: -6, base: -6, f: 1 }); Object.assign(G.s, { x: 205, y: -4.7 }); G.en = [];
    for (let i = 0; i < 60 + wait; i++) step(G, K);
    for (let i = 0; i < 60; i++) { G.en = []; step(G, { ...K, d: true, throw: i < 2 }); }
    assert.deepEqual(G.lifts.filter(l => l.off).map(l => l.x0), []);
  }
});

test('nowhere at a coffin post can a ring be bitten by an upward throw: Up means one thing there', () => {
  for (const o of L.POSTS) for (const f of [-1, 1]) for (let dx = -.75; dx <= .76; dx += .25) {
    const G = create({ check: 0, keep: chained() }); G.away = null;
    put(G, o.x + dx, o.y); G.p.f = f; run(G, 3); G.p.f = f;
    const ev = run(G, 90, { u: true, throw: true });
    assert.deepEqual(ev.filter(e => e.type === 'bite').map(e => e.id), [], `${o.id}, ${dx} beside it, looking ${f}`);
  }
});

test('what the ride brought and is still about goes when the bell has run out', () => {
  const G = create({ check: at('tower') }), r = play(G, G => G.ev.some(e => e.type === 'toll'));
  assert.equal(G.phase, 'toll', r.where);
  run(G, 60 * 9 - 30);
  assert.equal(G.phase, 'toll');
  const late = ['bat', 'rock'].map(kind => ({ kind, x: 320, y: 30, x0: 318, x1: 322, d: 1, st: 1, t: 0, vx: 0, vy: 0, hp: 1, live: true, loose: true }));
  G.en.push(...late); run(G, 60);
  assert.deepEqual([G.phase, late.map(e => e.live)], ['play', [false, false]]);
});
