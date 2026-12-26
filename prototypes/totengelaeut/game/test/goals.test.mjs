// Every goal off the path, by its own script, from a post end: with three seeds, at most two deaths each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, travel } from '../src/sim/sim.js';
import { script, GOALS } from '../src/sim/scripts.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';

const L = LEVELS.cemetery, post = L.CHECK.findIndex(c => c.name === 'post');
// The vault goals start at the vault post, the others at the far end of it, the start of the cemetery.
function begin(seed, name, { chain = true } = {}) {
  const keep = { ...newKeep(), chain, eggs: ['toll', 'post'], goods: name.startsWith('grave-') ? [name.slice(6)] : [], perks: name === 'alcove' ? ['boot'] : [] };
  const G = create({ seed, check: chain ? post : 0, keep });
  if (!['shoe', 'alcove', 'grave-shoe'].includes(name)) travel(G, L.POSTS[0]);
  return G;
}
function play(G, name, secs = 180) {
  const seen = [];
  for (let n = 0; n < 60 * secs && !GOALS[name].done(G); n++) { step(G, script(G, name)); seen.push(...G.ev); }
  return seen;
}
function reaches(name) {
  for (const seed of [1, 2, 3]) {
    const G = begin(seed, name); play(G, name);
    assert.ok(GOALS[name].done(G), `seed ${seed}: at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)} after ${G.t.toFixed(0)} s`);
    assert.ok(G.deaths <= 2, `seed ${seed}: ${G.deaths} deaths`);

  }
}

test('the script reaches the own grave', () => reaches('owngrave'));
test('the script jumps on the tomb that minds, three times', () => reaches('quiet'));
test('the script fetches the glass eye from the lychgate', () => reaches('eye'));
test('the script takes the coin of the early riser', () => reaches('riser'));
test('the script gets the tooth out of the weathercock', () => reaches('tooth3'));
test('the script gets the tooth on the roof of the tea chamber', () => reaches('tooth2'));
test('the script fetches the dentures from the crypt roof', () => reaches('dentures'));
test('the script empties the purse over the pillar', () => reaches('purse'));
test('the script fetches the left shoe out of the niche', () => reaches('shoe'));
test('the script breaks into the alcove with the iron boot', () => reaches('alcove'));
test('the script brings the dentures to their grave', () => reaches('grave-dentures'));
test('the script brings the glass eye to its grave', () => reaches('grave-eye'));
test('the script brings the left shoe to its grave', () => reaches('grave-shoe'));

test('the niche lets him out again: the shoe and then its grave in one run', () => {
  const G = begin(1, 'shoe'); play(G, 'shoe');
  assert.ok(G.keep.goods.includes('shoe'));
  play(G, 'grave-shoe');
  assert.deepEqual([G.keep.given, G.keep.perks, G.deaths], [['shoe'], ['boot'], 0]);
});

test('the weathercock crows once and the tooth lies on the gallery', () => {
  const G = begin(1, 'tooth3'), ev = play(G, 'tooth3');
  assert.deepEqual(ev.filter(e => e.type === 'egg').map(e => e.id), ['cock']);
  assert.deepEqual(ev.filter(e => e.type === 'tooth').map(e => e.id), ['cemetery-3']);
});

test('without the chain the gallery over the pillar stays out of reach of the script', () => {
  const G = begin(1, 'purse', { chain: false }); play(G, 'purse', 90);
  assert.ok(!GOALS.purse.done(G) && !G.keep.coins.some(id => id.startsWith('coin-purse')));
});

test('a hundred coins, all of them named once', () => {
  const ids = [...L.COINS.map(c => c.id), ...L.EGGS.filter(e => e.gives?.k === 'coin').map(e => e.gives.id)];
  assert.equal(ids.length, 100);
  assert.equal(new Set(ids).size, 100);
});
