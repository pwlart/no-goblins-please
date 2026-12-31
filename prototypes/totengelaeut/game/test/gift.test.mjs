// The chain moment (sim/gift.js): what happens once the safe in the vault has given the chain.
import test from 'node:test';
import { trial } from './late-deep.mjs';
import { through } from './bot-through.mjs';
import assert from 'node:assert/strict';
import { create, step } from '../src/sim/sim.js';
import { pack, unpack, toSave } from '../src/sim/keep.js';
import { GIFT } from '../src/sim/gift.js';
import { setGod, startAt } from '../src/sim/spot.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { giftLinks, giftSkull, giftSkullAt } from '../src/view/gift.js';

const L = LEVELS.cemetery, SAFE = L.SAFES[0];
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); return seen; };
const of = (seen, type) => seen.filter(e => e.type === type);
const gifts = seen => of(seen, 'gift').map(e => e.k);
const ALL = GIFT.map(([k]) => k);
function place(G, x, y = SAFE.y0, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 9, freeze: 0, f, coyote: 0, buf: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
}
const fresh = o => { const G = create(o); G.en = []; place(G, SAFE.x0 - 4); return G; };
// The fourth knock is in: the safe is silent for its moment. Returns the game one tick before it answers.
function knocked(G = fresh()) { G.knocking = { i: 0, n: SAFE.knocks, t: 2.5 - 2 / 60 }; tick(G); assert.equal(G.phase, 'play'); return G; }
// The safe has just answered.
function opened(G, inp) { knocked(G ??= fresh()); const seen = tick(G, inp); return { G, seen }; }

test('the safe opens and the moment begins: he owns the chain from that event on, and a save then is right', () => {
  const { G, seen } = opened();
  assert.equal(of(seen, 'safe')[0].open, true);
  assert.deepEqual([G.phase, G.keep.chain, G.gift.t, G.gift.x, G.gift.f], ['gift', true, 0, (SAFE.x0 + SAFE.x1) / 2, 1]);
  assert.ok(toSave(G));
  const H = create({ keep: unpack(pack(G.keep)), check: G.check }), after = run(H, 600);
  assert.ok(H.keep.chain && H.phase === 'play' && !of(after, 'gift').length && !of(after, 'safe').length, 'not again after a reload');
});

test('6.4 s, nine events in their order and on time', () => {
  const { G } = opened(), at = {};
  let n = 0;
  for (; G.phase === 'gift' && n < 600; n++) for (const e of of(tick(G), 'gift')) at[e.k] = n / 60;
  assert.deepEqual(Object.keys(at), ALL);
  for (const [k, t] of GIFT) assert.ok(Math.abs(at[k] - t) < .02, `${k} at ${at[k]}`);
  assert.deepEqual([G.phase, G.gift, G.s.st], ['play', undefined, 'home']);
});

test('play time and everything that could touch him stand still', () => {
  const G = create(); place(G, SAFE.x0 - 4);
  opened(G);
  const foe = { k: 'beetle', x: G.p.x + .3, y: G.p.y, hx: G.p.x, hy: G.p.y, vx: 0, vy: 0, d: -1, t: 0, st: 0, hp: 1, live: true, stun: 0, w: .42, h: .7 };
  G.en.push(foe);
  const was = JSON.stringify([G.t, G.p.x, G.p.y, G.p.armour, G.en, G.lifts, G.crumbles]);
  const seen = run(G, 250, { r: true });
  assert.equal(JSON.stringify([G.t, G.p.x, G.p.y, G.p.armour, G.en, G.lifts, G.crumbles]), was);
  assert.equal(of(seen, 'hurt').length, 0);
});

for (const key of ['l', 'r', 'u', 'd', 'jump', 'throw']) {
  test(`a new press of ${key} after 1 s ends it, and does nothing else; one before does not`, () => {
    const { G } = opened(), early = run(G, 40, i => ({ [key]: i % 8 < 4 }));
    assert.ok(G.phase === 'gift' && !gifts(early).includes('done'));
    run(G, 30);
    const seen = tick(G, { [key]: true });
    assert.deepEqual([G.phase, gifts(seen)], ['play', ['done']]);
    assert.deepEqual(seen.map(e => e.type), ['gift']);
    const next = tick(G, { [key]: key === 'jump' || key === 'throw' });
    assert.ok(!of(next, 'jump').length && !of(next, 'throw').length);
  });

  test(`${key} held since before does not end it`, () => {
    const { G } = opened(fresh(), { [key]: true });
    const seen = run(G, 200, { [key]: true });
    assert.ok(G.phase === 'gift' && !gifts(seen).includes('done'));
  });
}

test('caught in the air by the opening knock, he lands first and then stands for it', () => {
  const G = knocked();
  Object.assign(G.p, { y: SAFE.y0 + 1.6, vy: 6, vx: 4, ground: false });
  tick(G);
  assert.equal(G.phase, 'gift');
  let n = 0; while (!G.p.ground && n++ < 120) { assert.deepEqual(of(tick(G, { r: true }), 'gift'), []); }
  assert.ok(G.p.ground && Math.abs(G.p.y - SAFE.y0) < .01 && G.gift.t === 0);
  assert.deepEqual(gifts(run(G, 2)), ['klonk']);
});

test('it comes once: never again from a safe already open or a start point', () => {
  const { G } = opened(); run(G, 500);
  place(G, SAFE.x0 - 4);
  assert.equal(of(run(G, 600, i => ({ throw: i % 90 < 3 })), 'gift').length, 0);
  const H = startAt({ x: L.MARKS.vault.hall + 3, y: SAFE.y0 });
  assert.ok(H.keep.chain && !of(run(H, 120), 'gift').length && H.phase === 'play');
});

// The test mode's safe: the game with the mode on, the safe just answered.
const tried = () => { const G = fresh(); setGod(G, true); place(G, SAFE.x0 - 4); return opened(G); };

test('in the test mode the moment comes as well, whole, and leaves the real keep alone', () => {
  const { G, seen } = tried();
  assert.equal(of(seen, 'safe')[0].open, true);
  assert.deepEqual([G.phase, G.gift?.t, G.keep.chain, G.own.chain], ['gift', 0, true, false]);
  const rest = run(G, 500);
  assert.deepEqual([...gifts(seen), ...gifts(rest)], ALL);
  assert.deepEqual([G.phase, G.gift], ['play', undefined]);
  place(G, SAFE.x0 - 4);
  assert.equal(of(run(G, 600, i => ({ throw: i % 90 < 3 })), 'gift').length, 0, 'the safe stands open for the trial');
  setGod(G, false);
  assert.deepEqual([G.keep.chain, G.keep.lent, G.phase], [false, undefined, 'play']);
});

test('the test mode switched off in the middle of its moment: no moment, no chain, the safe shut, and it comes again', () => {
  const { G } = tried(); run(G, 150);
  setGod(G, false);
  assert.deepEqual([G.phase, G.gift, G.keep.chain, G.keep.lent], ['play', undefined, false, undefined]);
  assert.deepEqual(gifts(run(G, 120)), []);
  setGod(G, true); place(G, SAFE.x0 - 4);
  opened(G);
  assert.deepEqual([G.phase, gifts(tick(G))], ['gift', ['klonk']]);
});

test('neither test mode nor death can leave it behind', () => {
  const { G } = opened(); setGod(G, true);
  assert.deepEqual([G.phase, G.gift], ['play', undefined]);
  setGod(G, false);
  assert.deepEqual([G.phase, G.gift], ['play', undefined]);
  const { G: H } = opened(); Object.assign(H.p, { y: L.deathY - 1, dead: 1 });
  run(H, 400);
  assert.equal(H.gift, undefined);
  assert.equal(H.phase, 'play');
});

for (const late of [0, 24, 40]) test(`by hand, ${late} ticks late: knock the safe open, stand through it, press, walk on, 20 of 20`, () => {
  const bad = [];
  for (let i = 0; i < 20; i++) if (!trial('moment', late, i).ok) bad.push(i);
  assert.deepEqual(bad, []);
});

for (const seed of [1, 2]) test(`the bot goes on after it by itself, from the first grave to the end card of the works without a death, seed ${seed}`, () => {
  const r = through(seed);
  assert.deepEqual([r.phase, r.deaths, r.areas.at(-1), r.gift, r.chain], ['end', 0, 'works', 1, true]);
});

test('the skull in the air hangs on its chain, however he leans', () => {
  const { G } = opened(), at = Object.fromEntries(GIFT); let n = 0;
  while (G.phase === 'gift') {
    if (G.gift.t > at.throw + .1 && G.gift.t < at.home) {
      const { skull, links } = giftLinks(G, G.gift.t), worn = [G.p.x + .45, G.p.y + 1.1, 0], drawn = giftSkullAt(G, worn, giftSkull(G)), first = links.find(l => l.i === 100).p; n++;
      assert.ok(Math.hypot(drawn[0] - skull[0], drawn[1] - skull[1]) < 1e-6, `t ${G.gift.t}`); assert.ok(Math.hypot(drawn[0] - first[0], drawn[1] - first[1]) < .2, `t ${G.gift.t}`);
    }
    tick(G);
  }
  assert.ok(n > 40);
});
