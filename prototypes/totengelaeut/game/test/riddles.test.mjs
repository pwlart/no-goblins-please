// The safe and the offering box explain themselves: late, dry, and only to one who has tried.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, DT } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { PRICE, QUIET } from '../src/sim/collect.js';
import { riddles, STUCK } from '../src/view/hints.js';
import { TX, T, setLang, forTouch } from '../src/texts.js';

const L = LEVELS.cemetery, { CHECK, SAFES: [SAFE], BOXES } = L, at = name => CHECK.findIndex(c => c.name === name), BOX = BOXES[0];
const IDLE = { l: false, r: false, u: false, d: false, jump: false, throw: false };
function setup(x, { chain = false, coins = 0 } = {}) {
  const G = create({ check: at('vault'), keep: { ...newKeep(), chain, eggs: ['toll'], coins: Array.from({ length: coins }, (_, i) => `c${i}`) } });
  G.en = []; place(G, x); return G;
}
const place = (G, x, y = -24) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, on: null, ground: true, build: 0, inv: 99, f: 1 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); };
// Plays secs; returns the hints said, as [second, hint].
function watch(help, G, secs, inp = {}) {
  const said = [];
  for (let n = 0; n < Math.round(secs / DT); n++) { step(G, { ...IDLE, ...inp }); G.en.length = 0; const h = help(G); if (h) said.push([(n + 1) * DT, h]); }
  return said;
}
const keys = said => said.map(([, h]) => h.key);
// One blow of the thrown head on the safe, then quiet long enough for the next one to be its own row, if asked.
function blows(help, G, n, quiet = true) {
  const said = [];
  for (let i = 0; i < n; i++) { said.push(...watch(help, G, .1, { throw: true }), ...watch(help, G, 1)); }
  if (quiet) said.push(...watch(help, G, QUIET + .5));
  return said;
}
const atSafe = o => setup(SAFE.x0 - 2.5, o);

test('the throws of these tests are real knocks: four of them open the safe', () => {
  const G = atSafe();
  blows(riddles(), G, SAFE.knocks);
  assert.equal(G.keep.chain, true);
});

test('three failed rows bring half the answer, three more the whole of it, then never again', () => {
  const help = riddles(), G = atSafe();
  assert.deepEqual(keys(blows(help, G, 1)), []);
  assert.deepEqual(keys(blows(help, G, 2)), []);
  let said = blows(help, G, 5);
  assert.equal(G.keep.chain, false);
  assert.deepEqual(keys(said), ['safeHint1']);
  assert.deepEqual(said[0][1].vars, { n: SAFE.knocks });
  assert.deepEqual(keys([...blows(help, G, 1), ...blows(help, G, 1)]), []);
  said = blows(help, G, 1);
  assert.deepEqual(keys(said), ['safeHint2']);
  assert.deepEqual(said[0][1].vars, { n: SAFE.knocks, s: QUIET });
  for (let i = 0; i < 6; i++) assert.deepEqual(keys(blows(help, G, 1)), []);
  assert.deepEqual(keys(watch(help, G, STUCK.safe + 5)), []);
});

test('40 seconds beside the safe bring the first hint, but only after a blow', () => {
  const idle = riddles();
  assert.deepEqual(keys(watch(idle, atSafe(), STUCK.safe * 3)), [], 'never before he has tried');
  const help = riddles(), G = atSafe();
  blows(help, G, 1);
  const said = watch(help, G, STUCK.safe);
  assert.deepEqual(keys(said), ['safeHint1']);
  assert.ok(said[0][0] > STUCK.safe - 6 && said[0][0] < STUCK.safe, `${said[0][0]}`);
});

test('far from the safe the seconds do not count', () => {
  const help = riddles(), G = atSafe();
  blows(help, G, 1);
  place(G, SAFE.x0 - 20);
  assert.deepEqual(keys(watch(help, G, STUCK.safe + 10)), []);
});

test('who has the chain gets no hint; a blow on the open safe says it is empty, once a visit', () => {
  const help = riddles(), G = atSafe({ chain: true });
  let said = [...blows(help, G, 1), ...blows(help, G, 1), ...blows(help, G, 1), ...watch(help, G, STUCK.safe + 5)];
  assert.deepEqual(keys(said), ['safeEmpty']);
  place(G, SAFE.x0 - 20); watch(help, G, 1); place(G, SAFE.x0 - 2.5);
  assert.deepEqual(keys(blows(help, G, 2)), ['safeEmpty']);
});

test('opening it ends the matter', () => {
  const help = riddles(), G = atSafe();
  assert.deepEqual(keys(blows(help, G, SAFE.knocks)), []);
  assert.deepEqual(keys(watch(help, G, STUCK.safe + 5)), []);
});

test('two touches of the box without a throw bring its hint, once', () => {
  const help = riddles(), G = setup(BOX.x - 3);
  const go = x => { place(G, x); return watch(help, G, .2); };
  assert.deepEqual(keys([...go(BOX.x), ...watch(help, G, 1)]), [], 'one touch, however long it lasts for now');
  go(BOX.x - 3);
  const said = go(BOX.x);
  assert.deepEqual(keys(said), ['boxHint']); assert.deepEqual(said[0][1].vars, { p: PRICE });
  go(BOX.x - 3); assert.deepEqual(keys(go(BOX.x)), []);
});

test('20 seconds beside the box do too, but not for one who has never touched it', () => {
  assert.deepEqual(keys(watch(riddles(), setup(BOX.x - 2), STUCK.box * 3)), []);
  const help = riddles(), G = setup(BOX.x);
  watch(help, G, .2); place(G, BOX.x - 2);
  const said = watch(help, G, STUCK.box);
  assert.deepEqual(keys(said), ['boxHint']); assert.ok(said[0][0] > STUCK.box - 1, `${said[0][0]}`);
});

test('who has thrown at the box needs no telling', () => {
  for (const coins of [0, PRICE]) {
    const help = riddles(), G = setup(BOX.x - 2, { coins });
    const seen = watch(help, G, .1, { throw: true }); seen.push(...watch(help, G, 1));
    assert.ok(G.s.paid, 'the head met the box');
    for (let i = 0; i < 3; i++) { place(G, BOX.x); seen.push(...watch(help, G, 1)); place(G, BOX.x - 3); seen.push(...watch(help, G, 1)); }
    place(G, BOX.x - 2); seen.push(...watch(help, G, STUCK.box + 5));
    assert.deepEqual(keys(seen), [], `${coins} coins`);
  }
});

test('a stray throw through the box, refused, does not end its hint', () => {
  const help = riddles(), G = setup(BOX.x - 6);
  const seen = watch(help, G, .1, { throw: true }); seen.push(...watch(help, G, 1));
  assert.ok(G.s.paid, 'the head met the box');
  for (let i = 0; i < 2; i++) { place(G, BOX.x); seen.push(...watch(help, G, 1)); place(G, BOX.x - 3); seen.push(...watch(help, G, 1)); }
  assert.deepEqual(keys(seen), ['boxHint']);
});

test('money taken from afar ends it, and so does a question from the box', () => {
  for (const e of [{ ok: true }, { ok: false, why: 'ask' }]) {
    const help = riddles(), G = setup(BOX.x - 6);
    G.ev = [{ type: 'offer', x: BOX.x, y: BOX.y, ...e }]; help(G);
    place(G, BOX.x);
    assert.deepEqual(keys(watch(help, G, STUCK.box + 5)), [], JSON.stringify(e));
  }
});

test('the rules of the cemetery are not touched: watching changes nothing', () => {
  const G = atSafe(), H = atSafe(), help = riddles();
  for (let n = 0; n < 900; n++) { const inp = { ...IDLE, throw: n % 90 < 4 }; step(G, inp); step(H, inp); help(H); }
  assert.equal(JSON.stringify(H), JSON.stringify(G));
});

test('the hints say the numbers of the code, in both languages', () => {
  const says = (key, vars) => [true, false].map(de => { setLang(de); return T(key, vars); });
  for (const s of says('safeHint1', { n: SAFE.knocks })) { assert.match(s, new RegExp(`\\b${SAFE.knocks}\\b`)); assert.doesNotMatch(s, /Sekunde|second/); }
  const [de, en] = says('safeHint2', { n: SAFE.knocks, s: QUIET });
  for (const s of [de, en]) assert.match(s, new RegExp(`\\b${SAFE.knocks}\\b`));
  assert.ok(de.includes(`${String(QUIET).replace('.', ',')} Sekunden`), de);
  assert.ok(en.includes(`${QUIET} seconds`), en);
  for (const s of says('boxHint', { p: PRICE })) assert.match(s, new RegExp(`\\b${PRICE}\\b`));
  for (const k of ['safeHint1', 'safeHint2', 'safeEmpty', 'boxHint']) {
    assert.equal(TX[k].length, 2); assert.ok(TX[k][0] !== TX[k][1]);
    for (const s of says(k, { n: 4, s: 2.5, p: 15 })) assert.equal(forTouch(s), s, `${k} names no key`);
  }
  setLang(true);
});
