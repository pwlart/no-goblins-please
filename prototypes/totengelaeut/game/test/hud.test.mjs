import test from 'node:test';
import assert from 'node:assert/strict';
import { createHud, twice, SURE } from '../src/hud.js';
import { LEVELS } from '../src/render/tune.js';
import { lightly } from '../src/view/manifest.js';

function fake() {
  const on = new Set(), el = { innerHTML: '', classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)), remove: c => on.delete(c) }, get firstChild() { return el.innerHTML || null; } };
  return { el, shown: () => on.has('on') };
}
const run = () => ({ t: 10, phase: 'play', ev: [], keep: { coins: [], spent: 0, goods: [], given: [], teeth: [] } });
const numbers = html => [...html.matchAll(/<b>(\d+)<\/b>/g)].map(m => +m[1]);

test('the account shows the purse and the teeth, and grave goods by their pictures', () => {
  const { el } = fake(), hud = createHud(el), G = run(); hud.reset(G);
  G.keep.coins = ['a', 'b', 'c', 'd']; G.keep.spent = 1; hud.look(G); assert.deepEqual(numbers(el.innerHTML), [3]);
  G.keep.teeth = ['x', 'y']; G.keep.goods = ['eye']; hud.look(G); assert.deepEqual(numbers(el.innerHTML), [3, 2]); assert.ok(!el.innerHTML.includes('gone'));
  G.keep.goods = []; G.keep.given = ['eye']; hud.look(G); assert.ok(el.innerHTML.includes('gone'), 'a given one stays, crossed off');
  G.keep.spent = 4; hud.look(G); assert.deepEqual(numbers(el.innerHTML), [0, 2], 'an empty purse says so');
});

test('the account shows for three seconds of play after a change, and only then', () => {
  const { el, shown } = fake(), hud = createHud(el), G = run(); hud.reset(G);
  hud.look(G); hud.draw(G, true); assert.ok(!shown(), 'nothing has changed');
  G.keep.coins = ['a']; hud.look(G); hud.draw(G, true); assert.ok(shown());
  G.t = 12.9; hud.look(G); hud.draw(G, true); assert.ok(shown()); hud.draw(G, false); assert.ok(!shown(), 'not on the title');
  G.t = 13.1; hud.look(G); hud.draw(G, true); assert.ok(!shown());
  G.ev = [{ type: 'offer' }]; hud.look(G); hud.draw(G, true); assert.ok(shown(), 'a refused offering shows the reason');
});

test('start over needs two presses, and the pause counts from the last one', () => {
  let at = null, erased = 0; const press = now => { const r = twice(at, now); at = r.at; if (r.erase) erased++; return r; };
  assert.ok(press(1000).ask); for (let t = 1250; t <= 3000; t += 250) press(t); assert.equal(erased, 0, 'quick presses never erase');
  press(3000 + SURE[0]); assert.equal(erased, 1); assert.equal(at, null);
  assert.ok(press(10000).ask); assert.ok(press(10001 + SURE[1]).ask, 'too late: it asks again'); assert.equal(erased, 1);
});

test('a lowered picture loads the light files', () => {
  const names = ['safe'], light = ['safe.glb'];
  assert.equal(lightly(0, names, light), false);
  for (let i = 1; i < LEVELS.length; i++) assert.equal(lightly(i, names, light), LEVELS[i].tier !== 'high', `level ${i}`);
  assert.equal(lightly(LEVELS.length - 1, names, []), false, 'no light file, the full one');
});
