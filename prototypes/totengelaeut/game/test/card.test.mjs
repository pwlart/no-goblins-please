// The account on the end card of an area: the real run's time and deaths, as in the save. What the trial of the test mode took
// does not count.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, hurt } from '../src/sim/sim.js';
import { newKeep, stamp } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { moveOn } from '../src/areas.js';
import { account } from '../src/hud.js';
import { TX } from '../src/texts.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, seconds) => { for (let i = 0; i < seconds * 60; i++) step(G, KEYS); return G; };
const start = (area = 'cemetery', t = 100.5, deaths = 3) => create({ area, keep: { ...newKeep(), area, t, deaths } });
const card = G => { const a = account(G); return [a.t, a.d]; };
const die = G => { G.p.inv = 0; G.p.armour = 0; hurt(G, 1); return run(G, 4); };

test('without the test mode the card shows the run as it is', () => {
  const G = die(run(start(), 30));
  assert.deepEqual(card(G), ['2:14', 4]);
});

test('the card leaves out what the trial took, switched off again or still on', () => {
  const G = run(start(), 30); setGod(G, true); run(G, 500);
  assert.deepEqual(card(die(G)), ['2:10', 3], 'on: the run stands where it was switched on');
  setGod(G, false); run(G, 5);
  assert.deepEqual(card(G), ['2:15', 3]);
  setGod(G, true); run(G, 60); setGod(G, false); run(G, 65);
  assert.deepEqual(card(G), ['3:20', 3], 'and both trials when there were two');
});

test('nor after going on to the next area, in the test mode or out of it', () => {
  for (const on of [true, false]) {
    const G = run(start(), 30); setGod(G, true); run(G, 500); if (!on) setGod(G, false);
    const H = run(moveOn(G, 'quarter'), 20);
    assert.deepEqual(card(H), [on ? '2:10' : '2:30', 3], `${on}`);
    if (on) { setGod(H, false); assert.deepEqual(card(H), ['2:10', 3]); }
  }
});

test('the card and the save say the same, and reading the card writes nothing', () => {
  const G = run(start(), 30); setGod(G, true); run(G, 200); setGod(G, false); run(G, 1);
  const before = JSON.stringify(G.keep), a = account(G);
  assert.equal(JSON.stringify(G.keep), before);
  const k = stamp(G), s = Math.floor(k.t);
  assert.deepEqual([a.t, a.d], [`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, k.deaths]);
});

test('the account has every word the card asks for', () => {
  const a = account(start('quarter'));
  for (const line of TX.stats) for (const [, key] of line.matchAll(/\{(\w+)/g)) assert.ok(a[key] !== undefined, key);
});
