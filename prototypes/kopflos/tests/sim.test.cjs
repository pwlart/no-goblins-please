const test = require('node:test'), assert = require('node:assert'), Sim = require('../src/sim.js');
const none = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const run = (G, n, inp = none, seen = []) => { for (let i = 0; i < n; i++) { Sim.step(G, typeof inp === 'function' ? inp(i) : inp); seen.push(...G.ev.map(e => ({ ...e, t: G.t }))); } return seen; };
const play = (seed, max = 60 * 400) => { const G = Sim.create(seed), ev = []; let n = 0; while (G.phase !== 'win' && n++ < max) { Sim.step(G, Sim.bot(G)); for (const e of G.ev) ev.push(`${G.t.toFixed(2)} ${e.type} ${e.x.toFixed(1)} ${e.why || e.k || ''}`); } return { G, ev }; };

test('the bot finishes the whole route with ordinary buttons', () => {
  for (const seed of [1, 2, 3, 7, 42]) { const { G, ev } = play(seed); if (process.env.LOG) console.log(seed, G.t.toFixed(1), 'deaths', G.deaths, ev.filter(e => /die|armour|check|steal|catch|lift|boss|win/.test(e)).join('\n')); assert.equal(G.phase, 'win', `seed ${seed} stuck at x ${G.p.x.toFixed(1)}`); }
});
test('the same seed gives the same run', () => assert.deepEqual(play(7).ev, play(7).ev));
test('a thrown skull leaves, lands and comes back by itself', () => {
  const G = Sim.create(); run(G, 60); const ev = run(G, 400, i => ({ ...none, throw: i < 3 })).map(e => e.type);
  for (const t of ['throw', 'knock', 'recall', 'home']) assert.ok(ev.includes(t), t); assert.equal(G.s.st, 'home');
});
test('the first hit costs the armour, the second the bones, then the hero stands up again', () => {
  const G = Sim.create(); run(G, 100); const c = G.en[0]; const put = () => { c.x = G.p.x + .3; c.hx = c.x; c.y = G.p.y; };
  put(); run(G, 2); assert.equal(G.p.armour, 0); assert.equal(G.deaths, 0);
  for (let i = 0; i < 200 && !G.deaths; i++) { put(); run(G, 1); } assert.equal(G.deaths, 1);
  run(G, 60 * 4); assert.equal(G.p.dead, 0); assert.equal(G.p.armour, 1);
});
test('Nib always gives the skull back at the closed door, even without the chicken', () => {
  const G = Sim.create(); G.check = 3; G.p.dead = .01; run(G, 2); G.en = [];
  for (let i = 0; i < 60 * 60 && G.nib.st === 'run'; i++) Sim.step(G, { ...Sim.bot(G), throw: false });
  assert.notEqual(G.nib.st, 'run'); assert.equal(G.door.open, 1);
});
