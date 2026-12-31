// The end of the test mode where one cannot do without the chain: he keeps it for real, and nothing else of the trial.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep, pack, unpack, stamp } from '../src/sim/keep.js';
import { setGod, needsChain, bequeath, owed } from '../src/sim/spot.js';
import { moveOn } from '../src/areas.js';
import { TX, T, setLang } from '../src/texts.js';
import { flood, traps } from './flood.mjs';
import { starts } from './flood-free.mjs';

const L = LEVELS.cemetery, { CHECK, SAFES: [SAFE] } = L, at = name => CHECK.findIndex(c => c.name === name);
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, n, inp = {}, seen = []) => { for (let i = 0; i < n; i++) { step(G, { ...KEYS, ...inp }); seen.push(...G.ev); } return seen; };
const place = (G, x, y = -24) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, on: null, ground: true, build: 0 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3 }); };
// A run that has come down into the vault, the test mode on.
function trial(check = 'vault', keep = { ...newKeep(), eggs: ['toll'] }) {
  const G = create({ check: at(check), keep });
  G.en = []; setGod(G, true);
  return G;
}
// What the tester gathers on his way: the chain, a coin, a tooth, a reward, a grave good, an egg, a purchase.
const gather = G => { Object.assign(G.keep, { chain: true, spent: 15 }); G.keep.coins.push('coin-wait-1'); G.keep.teeth.push('cemetery-1'); G.keep.perks.push('boot'); G.keep.goods.push('shoe'); G.keep.given.push('eye'); G.keep.eggs.push('post'); };

test('the chain is needed behind the safe and in every area that is nothing but chain', () => {
  assert.equal(needsChain(L, SAFE.x1 + .3), true);
  assert.equal(needsChain(L, SAFE.x0 - .3), false);
  assert.equal(needsChain(L, (SAFE.x0 + SAFE.x1) / 2), false, 'on the lid he can still step down in front');
  assert.equal(needsChain(L, 0), false);
  assert.equal(needsChain(LEVELS.quarter, 3), true);
});

test('switched off behind the safe he keeps the chain, and only the chain', () => {
  for (const x of [SAFE.x1 + 6, 460, 516]) {
    const keep = { ...newKeep(), eggs: ['toll'] }, G = trial('vault', keep), was = structuredClone(keep);
    gather(G); place(G, x);
    assert.equal(setGod(G, false), true, `at ${x}`);
    assert.equal(G.keep, keep);
    assert.deepEqual(keep, { ...was, chain: true, lent: true }, 'lent: the checkpoint is before the safe');
    assert.deepEqual([G.p.hang, G.p.onSkull, G.p.fling], [false, false, false]);
    run(G, 30); assert.equal(G.keep.chain, true);
  }
});

test('switched off anywhere else nothing of the trial stays, the chain neither', () => {
  for (const [check, x, y] of [['vault', SAFE.x0 - 4, -24], ['grave', 20, 0], ['tower', 340, 22.4]]) {
    const keep = newKeep(), G = trial(check, keep);
    gather(G); place(G, x, y);
    assert.equal(setGod(G, false), false, `at ${x}`);
    assert.deepEqual(G.keep, newKeep());
  }
});

test('a checkpoint behind the safe counts too: that is where a death leads', () => {
  const G = trial('chain'); place(G, SAFE.x0 - 4);
  assert.equal(setGod(G, false), true);
});

test('who has the chain for real is told nothing', () => {
  const G = trial('vault', { ...newKeep(), chain: true, eggs: ['toll'] }); place(G, 430);
  assert.equal(setGod(G, false), false);
  assert.equal(setGod(create(), false), false, 'the mode was never on');
});

test('the armour of the trial stays behind as well', () => {
  const G = create({ check: at('vault'), keep: newKeep() }); G.p.armour = 0; setGod(G, true);
  G.p.armour = 1; setGod(G, false);
  assert.equal(G.p.armour, 0);
});

test('when the way is left with the mode still on, the real keep gets the chain', () => {
  const keep = newKeep(), G = trial('vault', keep);
  gather(G); place(G, 430);
  assert.equal(bequeath(G), true);
  assert.deepEqual(keep, { ...newKeep(), chain: true, lent: true });
  assert.equal(bequeath(G), false, 'once');
  assert.ok(G.god && G.own === keep, 'the mode goes on');
  const here = trial(); place(here, SAFE.x0 - 4);
  assert.equal(bequeath(here), false);
});

test('in an area that is all chain he keeps it too, also after going there with the mode on', () => {
  const keep = newKeep(), G = trial('post', keep); keep.chain = false; G.phase = 'end';
  const H = moveOn(G, 'quarter');
  assert.equal(H.own, keep);
  assert.equal(setGod(H, false), true);
  assert.equal(H.keep.chain, true);
});

test('a save whose checkpoint lies behind the safe gets the chain on loading', () => {
  for (const [name, gets] of [['grave', false], ['tower', false], ['vault', false], ['chain', true], ['post', true]]) {
    const keep = unpack(pack({ ...newKeep(), check: at(name) }));
    assert.equal(owed(keep), gets, name);
    assert.deepEqual(keep, { ...newKeep(), check: at(name), chain: gets });
    assert.equal(owed(keep), false, 'once');
  }
});

test('back at the safe with the chain in hand, a row of knocks does nothing', () => {
  const G = create({ check: at('chain'), keep: { ...newKeep(), chain: true, eggs: ['toll'] } });
  G.en = []; place(G, SAFE.x0 - 2.5); G.p.f = 1;
  const seen = [];
  for (let k = 0; k < SAFE.knocks; k++) { run(G, 4, { throw: true }, seen); run(G, 90, {}, seen); }
  run(G, 300, {}, seen);
  assert.ok(seen.some(e => e.type === 'knock'), 'the head does hit it');
  assert.ok(!seen.some(e => e.type === 'safe' || e.type === 'knocksafe'));
  assert.equal(G.keep.chain, true); assert.equal(G.knocking, undefined);
});

test('the line about it is there in both languages', () => {
  setLang(true); assert.equal(T('keepChain'), 'Die Kette darfst du behalten. Der Rest war nur Test.');
  setLang(false); assert.equal(T('keepChain'), 'Keep the chain. The rest was only a test.');
  setLang(true); assert.equal(TX.keepChain.length, 2);
  assert.equal(T('lentChain'), 'Die Kette ist nur geliehen. Der Rest war nur Test.');
  setLang(false); assert.equal(T('lentChain'), 'The chain is only on loan. The rest was only a test.'); setLang(true);
});

// ---- the trial's checkpoints and seconds never reach the real keep
const saves = G => { const k = stamp(G); return [k.area, k.check, Math.round(k.t), k.chain]; };
const to = (G, name, secs = 1) => { const c = CHECK[at(name)]; G.en = []; place(G, c.x, c.y); run(G, secs * 60); };
function later() { const G = create({ check: at('row'), keep: { ...newKeep(), check: at('row'), t: 100, eggs: ['toll'] } }); G.en = []; setGod(G, true); to(G, 'tower', 60); return G; }

test('switched off where the trial lit a checkpoint: it counts neither at once nor on a jump there, only walked up to again', () => {
  const G = later();
  assert.deepEqual(saves(G), ['cemetery', at('row'), 100, false], 'while it is on');
  setGod(G, false);
  run(G, 30); run(G, 40, { jump: true }); run(G, 120);
  assert.equal(G.check, at('row')); assert.equal(stamp(G).check, at('row'));
  to(G, 'row'); to(G, 'sunken');
  assert.equal(G.check, at('sunken'));
  to(G, 'tower');
  assert.deepEqual(saves(G).slice(0, 2), ['cemetery', at('tower')], 'walked up to, it is as good as any');
  assert.equal(G.stale, undefined);
});

test('switched off high in a jump there: landing does not save the trial checkpoint either', () => {
  const G = later(), floor = G.p.y;
  for (let n = 0; n < 60 && G.p.y - floor < 1.8; n++) run(G, 1, { jump: true });
  assert.ok(!G.p.ground && G.p.y - floor >= 1.8, `high up: ${G.p.y - floor}`);
  setGod(G, false); run(G, 120);
  assert.ok(G.p.ground && Math.abs(G.p.y - floor) < .1, 'down again');
  assert.deepEqual(saves(G).slice(0, 2), ['cemetery', at('row')]);
});

test('switched off on a ledge far above or below it: the step onto its level does not save it', () => {
  for (const up of [2.5, -2.5]) {
    const G = later(), c = CHECK[at('tower')];
    place(G, c.x, c.y + up); setGod(G, false);
    place(G, c.x + .5, c.y); run(G, 60);
    assert.deepEqual([G.check, saves(G)[1]], [at('row'), at('row')], `${up}`);
    to(G, 'sunken'); to(G, 'tower');
    assert.equal(saves(G)[1], at('tower'), 'walked up to from behind, it counts');
  }
});

test('the coffin the trial travelled to is forgotten too: a death leads where it led before', () => {
  const G = later(); G.away = { x: 400, y: 3 }; setGod(G, false);
  assert.equal(G.away, null);
  const H = create({ check: at('row') }); H.away = { x: 30, y: 0 }; setGod(H, true); H.away = null; setGod(H, false);
  assert.deepEqual(H.away, { x: 30, y: 0 });
});

test('on and off again and again adds up no time', () => {
  const G = later(); setGod(G, false); to(G, 'row', 5); setGod(G, true); run(G, 600); setGod(G, false); run(G, 120);
  assert.equal(saves(G)[2], 107);
});

test('switched off in an area only the trial has been to: the save stays behind until he stands somewhere there for real', () => {
  const keep = { ...newKeep(), check: at('vault'), t: 100, eggs: ['toll'] }, G = create({ check: at('vault'), keep }); G.en = []; setGod(G, true); run(G, 600); G.phase = 'end';
  const H = moveOn(G, 'quarter'); H.en = []; run(H, 600);
  assert.equal(setGod(H, false), true);
  assert.deepEqual(saves(H), ['cemetery', at('vault'), 100, true]);
  run(H, 60); assert.equal(stamp(H).area, 'cemetery', 'the way in is not a checkpoint');
  const c = LEVELS.quarter.CHECK[1]; place(H, c.x, c.y); H.en = []; run(H, 1);
  assert.deepEqual([stamp(H).area, stamp(H).check, Math.round(stamp(H).t)], ['quarter', 1, 101]);
});

test('going on by the exit after switching off is real, and takes only the real time with it', () => {
  const G = later(); setGod(G, false); to(G, 'post', 2); G.phase = 'end';
  const H = moveOn(G, 'quarter');
  assert.deepEqual([stamp(H).area, stamp(H).check, Math.round(stamp(H).t)], ['quarter', 0, 102]);
});

test('from every place outside the rule he gets on without the chain: no traps', { timeout: 600000 }, async () => {
  assert.ok(starts().length > 100);
  const f = await flood(new URL('./flood-free.mjs', import.meta.url), { threads: 3 }), stuck = traps(f);
  assert.deepEqual(stuck, []);
});
