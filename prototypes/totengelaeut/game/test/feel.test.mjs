// The throw, roll and recall of Kopflos are the thing to keep. Run both sets of rules side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { create, step, DT } from '../src/sim/sim.js';

function kopflos() {
  const html = readFileSync(new URL('../../../kopflos/kopflos.html', import.meta.url), 'utf8');
  const a = html.indexOf('const Sim = (() => {'), b = html.indexOf('return { create, step, bot', a);
  const end = html.indexOf('})();', b) + 5;
  const ctx = vm.createContext({ Math });
  return vm.runInContext(html.slice(a, end) + ';Sim', ctx);
}

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
// Far left of every trigger of either game.
const X = -500;
const FLOOR = () => [{ x0: X - 300, x1: X + 300, y0: -5, y1: 0, kind: 'earth' }];

function pair() {
  const K = kopflos(), a = K.create(), b = create();
  for (const G of [a, b]) {
    G.solids = FLOOR(); G.en = [];
    Object.assign(G.p, { x: X, y: 0 }); Object.assign(G.s, { x: X, y: 1.3 });
  }
  return { a, b, K };
}

const scripts = {
  'flat throw': i => ({ throw: i >= 60 && i < 63 }),
  'up throw': i => ({ u: i >= 55, throw: i >= 60 && i < 63 }),
  'low throw': i => ({ d: i >= 55, throw: i >= 60 && i < 63 }),
  'recall after 40 steps': i => ({ throw: (i >= 60 && i < 63) || (i >= 100 && i < 103) }),
  'run, jump and throw': i => ({ r: i > 50 && i < 150, l: i >= 150, jump: (i > 70 && i < 95) || (i > 120 && i < 124), throw: i >= 80 && i < 83 }),
};

for (const [name, script] of Object.entries(scripts)) {
  test(`feels like Kopflos: ${name}`, () => {
    const { a, b, K } = pair();
    assert.equal(DT, K.DT);
    let flew = false;
    for (let i = 0; i < 180; i++) {
      const inp = { ...KEYS, ...script(i) };
      K.step(a, inp); step(b, inp);
      for (const k of ['x', 'y']) {
        assert.ok(Math.abs(a.s[k] - b.s[k]) < 1e-6, `step ${i}: skull ${k} ${a.s[k]} / ${b.s[k]}`);
        assert.ok(Math.abs(a.p[k] - b.p[k]) < 1e-6, `step ${i}: hero ${k} ${a.p[k]} / ${b.p[k]}`);
      }
      assert.equal(b.s.st, a.s.st, `step ${i}: skull state`);
      flew ||= b.s.st === 'fly';
    }
    assert.ok(flew, 'the script must actually throw');
  });
}
