// Three things the final review of package N2 found.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create } from '../src/sim/sim.js';
import { cues } from '../src/cues.js';
import { put } from '../src/sim/office.js';

test('the places above y 40 do not silence the music of the cemetery', () => {
  const G = create({ area: 'cemetery' }); G.form.st = 'done';
  const l = G.lifts.find(l => l.ride);
  Object.assign(G.p, { x: 561, y: 50 });
  assert.deepEqual([cues(G).hush, cues(G).knell], [0, 0]);
  Object.assign(G.p, { x: l.x1 + 2, y: l.high }); // the top of the tower stays as still as it was
  assert.equal(cues(G).hush, 1);
});

test('whoever is put somewhere has his boot on', () => {
  const G = create({ area: 'cemetery' });
  Object.assign(G.boot, { st: 'fly', x: 3, y: 2, vx: 9 });
  put(G, 561, 50);
  assert.equal(G.boot.st, 'on');
});
