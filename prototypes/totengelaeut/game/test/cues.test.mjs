import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step } from '../src/sim/sim.js';
import { bot } from '../src/sim/bot.js';
import { cues } from '../src/cues.js';
import { newKeep } from '../src/sim/keep.js';
import { at as atPlace, drive, trial, K } from './below-play.mjs';

// One run of the bot through the whole game, with the cues of every step.
const run = (() => { const G = create({ check: 0 }), a = []; for (let i = 0; i < 60 * 600 && G.phase !== 'end'; i++) { step(G, bot(G)); a.push({ ...cues(G), x: G.p.x, y: G.p.y, form: G.form.st, phase: G.phase, lift: G.lifts.find(l => l.ride).st, dead: !!G.p.dead }); } return a; })();

test('the choir swells with the procession and stops when the fight begins', () => {
  const hill = run.filter(r => r.form === 'wait' && r.x > 210 && r.x < 258), near = hill.filter(r => r.x > 250), far = hill.filter(r => r.x < 222);
  assert.ok(near.length && far.length); assert.ok(Math.min(...near.map(r => r.choir)) > .7); assert.ok(Math.max(...far.map(r => r.choir)) < .25);
  assert.ok(run.filter(r => r.form !== 'wait').every(r => r.choir === 0)); assert.ok(run.filter(r => r.x > 60 && r.x < 200 && r.form === 'wait').every(r => r.choir === 0));
  assert.ok(run[0].choir > 0 && run[0].choir < .2, 'far away at the start');
});
test('the countdown begins after the arena, climbs with the ride and breaks off before the blow', () => {
  assert.ok(run.filter(r => r.form !== 'done' || r.x < 298).every(r => r.knell === 0));
  const up = run.filter(r => r.lift === 'up' && r.knell); assert.ok(up.length > 100); assert.ok(up.at(-1).knell > .95 && up[0].knell < .45);
  for (let i = 1; i < up.length; i++) assert.ok(up[i].knell >= up[i - 1].knell || Math.abs(up[i].x - up[i - 1].x) > 1 || up[i].knell <= .4, 'never falls back while riding');
  const last = run.findLastIndex(r => r.knell), blow = run.findIndex(r => r.phase === 'toll'); assert.ok(blow > 0 && (blow - last) / 60 > 1, `only ${(blow - last) / 60} s of quiet before the blow`);
  assert.ok(run.slice(last + 1, blow).every(r => r.hush === 1)); assert.ok(run.slice(blow).every(r => !r.knell && !r.choir && !r.hush));
});
test('down in the vault, and once the bell is struck, there is nothing to sing or to count', () => {
  const G = create({ check: 0 }); for (let i = 0; i < 60; i++) step(G, bot(G));
  const quiet = { choir: 0, knell: 0, hush: 0 };
  G.p.x = 255; assert.ok(cues(G).choir > .5, 'the procession sings on the hill');
  G.p.y = -24; assert.deepEqual(cues(G), quiet, 'not heard under the ground');
  G.p.x = 468; assert.deepEqual(cues(G), quiet);
  G.p.y = 0; G.p.x = 255; G.bell.st = 'struck'; assert.deepEqual(cues(G), quiet);
});

test('a pit with something below drips from the rim, the deadly ones are silent', () => {
  const G = create({ check: 0 }), at = (x, y = 0) => { Object.assign(G.p, { x, y }); return cues(G); };
  assert.ok(at(41.3).drip > .99); assert.ok(at(45).drip > 0 && at(45).drip < at(43).drip); assert.equal(at(41.3 + 9.5).drip, undefined);
  for (const [x0, x1] of G.L.SPIKES.map(k => [k.x0, k.x1])) for (let x = x0 - 1.5; x <= x1 + 1.5; x += .5) assert.equal(at(x).drip, undefined, `drip at ${x}`);
  G.p.dead = 1; assert.equal(at(41.3).drip, undefined);
});

test('down there: snore, drip, stones, a rolling and a sunken head; all of it gone with death and on the way out', () => {
  const G = atPlace(39, -20.1), seen = new Set(), snores = []; let porter = false, after = false;
  assert.ok(cues(G).below && cues(G).drip && cues(G).heart);
  const r = drive(G, trial(G), 90, () => {
    const c = cues(G); if (G.below) assert.deepEqual([c.choir, c.knell], [0, 0]); for (const k of Object.keys(c)) if (c[k]) seen.add(k);
    if (G.keep.eggs.includes('porter')) assert.equal(c.snore, undefined, 'awake, he snores no more'); else if (c.snore) snores.push([Math.abs(G.p.x - 34.6), c.snore]);
    if (G.below) assert.equal(!!c.stones, G.below.glow > 0);
  });
  assert.ok(r.ok, r.why);
  for (const k of ['below', 'heart', 'drip', 'snore', 'stones', 'bubble', 'wade']) assert.ok(seen.has(k), `never ${k}`);
  snores.sort((a, b) => a[0] - b[0]); assert.ok(snores[0][1] > snores.at(-1)[1], 'louder towards him');
  for (let i = 0; i < 60; i++) step(G, K()); assert.equal(G.below, undefined); assert.equal(cues(G).below, undefined);
  const H = atPlace(39, -20.1); H.p.dead = 2; assert.deepEqual(cues(H), { choir: 0, knell: 0, hush: 0 });
});

test('the black water is left to the rinse: no second splash of the body', () => {
  const G = atPlace(30, -19.2, { ...newKeep(), eggs: ['porter'] }); let rinsed = 0;
  for (let n = 0; n < 240; n++) { step(G, K({ l: true })); rinsed += G.ev.some(e => e.type === 'rinse'); assert.equal(cues(G).wade, undefined); }
  assert.ok(rinsed > 0);
});

test('a head rolling on the floor below is heard, one at rest is not', () => {
  const G = atPlace(19, -19.2); Object.assign(G.s, { st: 'fly', x: 19, y: -19, vx: 5, vy: 0 });
  assert.ok(cues(G).roll > .5); G.s.vx = .1; assert.equal(cues(G).roll, undefined); Object.assign(G.s, { vx: 5, vy: -3 }); assert.equal(cues(G).roll, undefined, 'in the air');
});
