// The Polisher and the Buffing Line: the head against his brush in every act, the turns and the belt of the line, and
// whether the line can be won by hand and not by standing about.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, hurt, DT } from '../src/sim/sim.js';
import { POL, LINE } from '../src/sim/polisher.js';
import { newKeep } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { aim } from '../src/sim/bot.js';
import { K, side, sgn, seed, hand, keepOf, walk, liner, drive } from './works-hand.mjs';

const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
const tick = (G, inp = {}) => { step(G, K(inp)); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = () => ({}), each) => { const ev = []; for (let i = 0; i < n; i++) { ev.push(...tick(G, inp(i))); each?.(i); } return ev; };
const of = (ev, type) => ev.filter(e => e.type === type);
const put = (G, x, y, f = 1) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, inv: 0, f, ground: true }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); };
// A hall with one Polisher at 0; he wakes to nobody at 13, who is still near enough for him to live.
function hall({ range = [-8, 8], floor = [-40, 40], walls = [], keep = {} } = {}) {
  const G = create({ area: { id: 'room', SOLIDS: [box(floor[0], floor[1], -2, 0), ...walls], CHECK: [{ x: -30, y: 0 }], SPAWN: [{ k: 'polisher', x: 0, y: 0, range }] }, keep: { ...newKeep(), ...keep } });
  put(G, 13, 0, -1); return [G, G.en[0]];
}
// The head on its way, from his front (from = 1) or from behind (-1), a step off him.
const send = (G, e, from = 1) => Object.assign(G.s, { st: 'fly', x: e.x + e.d * from, y: e.y + 1.1, vx: -e.d * from * 13.5, vy: 0, idle: 0, low: false });
const recall = (G, e) => Object.assign(G.s, { st: 'back', x: e.x - e.d, y: e.y + 1.3, vx: 0, vy: 0, idle: 0 });
const set = (e, act) => Object.assign(e, { act, at: 0, hit: 0, d: 1 });
const until = (G, what, n = 900, inp) => { for (let i = 0; i < n; i++) { if (what()) return i; tick(G, inp?.(i)); } assert.fail(`never: ${what}`); };

// The Buffing Line in the works, from checkpoint `line`.
const yard = (o = {}, check = 6) => create({ area: 'works', check, keep: keepOf(o) });
const two = G => G.en.filter(e => e.line);
const belt = G => G.solids.find(s => s.id === 'line').belt;
const doors = G => G.yard.every(d => !d.off);
// Into the fight, by the middle, with no blow landing on him.
function fight(o, x = 238) {
  const G = yard(o); put(G, 238, 14); G.p.inv = 1e9; tick(G);
  put(G, x, 14); G.p.inv = 1e9;
  until(G, () => G.form.st === 'fight'); return G;
}
const turn = (G, act, i) => until(G, () => G.form.act === act && (i === undefined || G.form.turn === i), 1500);
const winder = G => two(G)[1 - G.form.turn], spinner = G => two(G)[G.form.turn];
const felled = (G, e) => { Object.assign(e, { hp: 1, safe: false, hit: 0 }); recall(G, e); return until(G, () => !e.live, 30); };

test('a flat throw in each act: it falls off the brush, is thrown back from the spinning one, and kills in the pause', () => {
  for (const [act, result] of [['idle', 'drop'], ['rev', 'drop'], ['spin', 'back'], ['wind', 'kill']]) {
    const [G, e] = hall(); set(e, act); send(G, e); let ev = [];
    for (let i = 0; i < 6 && !of(ev, 'brush').length && !of(ev, 'kill').length; i++) ev = tick(G);
    assert.equal(e.act, act, act);
    assert.equal(e.live, result !== 'kill', act);
    if (result === 'kill') { assert.equal(of(ev, 'kill').length, 1, act); continue; }
    assert.deepEqual(of(ev, 'brush').map(b => b.spin), [result === 'back'], act);
    if (result === 'back') assert.ok(G.s.vx >= 7 && G.s.vy >= 4.5, `thrown back: ${G.s.vx} ${G.s.vy}`);
    else assert.ok(G.s.vx > 0 && G.s.vx <= 2 && G.s.vy <= 2, `drops: ${G.s.vx} ${G.s.vy}`);
  }
  // The same by the button, from 4.5 away.
  for (const [act, live] of [['rev', true], ['spin', true], ['wind', false]]) {
    const [G, e] = hall(); put(G, 4.5, 0, -1); G.p.inv = 1e9;
    until(G, () => e.act === act);
    const ev = [...tick(G, { throw: true }), ...run(G, 25)];
    assert.equal(e.live, live, `thrown in ${act}`);
    assert.equal(of(ev, 'brush').length > 0, live, `thrown in ${act}`);
  }
});

test('a head flying home from behind kills him in every act', () => {
  for (const act of ['idle', 'rev', 'spin', 'wind']) {
    const [G, e] = hall(); set(e, act); recall(G, e);
    const ev = run(G, 20);
    assert.equal(e.live, false, act);
    assert.deepEqual(of(ev, 'kill').map(k => k.k), ['polisher'], act);
  }
});

test('the brush is one blow, before him only, and never sooner than .6 s after the sign', () => {
  const [G, e] = hall({ range: [0, 0] }); // he stays where he is
  put(G, 1.2, 0, -1);
  let t = 0, rev = null, waits = [], blows = 0;
  run(G, 60 * 30, () => ({}), () => {
    t++; const ev = G.ev;
    if (ev.some(v => v.type === 'rev')) rev = t;
    if (ev.some(v => v.type === 'armour')) { blows++; waits.push((t - rev) * DT); assert.equal(e.act, 'spin'); }
    // Steps away after a blow, and stands there again, whole, for the next round.
    if (ev.some(v => v.type === 'armour')) put(G, 13, 0, -1);
    else if (G.p.x > 5 && e.act !== 'spin') { put(G, 1.2, 0, -1); G.p.armour = 1; }
  });
  assert.ok(blows >= 5, `blows ${blows}`);
  assert.ok(Math.min(...waits) >= POL.rev - 1e-6, `shortest warning ${Math.min(...waits)}`);
  // Behind his back the same distance is safe through a whole spin, and he does not walk backwards after him.
  const [H, f] = hall(); set(f, 'spin'); put(H, -1.5, 0);
  assert.equal(of(run(H, 60), 'armour').length, 0); assert.equal(f.x, 0);
});

// Decided so: his body hurts in every act, as every enemy's does and as all the measured numbers were taken. The table's
// "nothing" is about the brush.
test('walking into him costs the armour in the acts without the brush too', () => {
  for (const act of ['idle', 'rev', 'wind']) { const [G, e] = hall(); set(e, act); put(G, -.6, 0); assert.equal(of(tick(G), 'armour').length, 1, act); }
});

test('he wakes within 11, takes sign, spin and pause in turn, and keeps to range and floor for 60 s', () => {
  // A gap from 4 to 6: the floor ends before his range does.
  const G = create({ area: { id: 'room', SOLIDS: [box(-40, 4, -2, 0), box(6, 40, -2, 0)], CHECK: [{ x: -30, y: 0 }], SPAWN: [{ k: 'polisher', x: 0, y: 0, range: [-4, 9] }] } }), e = G.en[0];
  put(G, 12, 0); run(G, 60); assert.equal(e.act, 'idle');
  put(G, 3, 3); run(G, 2); assert.equal(e.act, 'idle', 'nobody that high wakes him');
  const seen = []; let min = 0, max = 0;
  run(G, 60 * 60, i => { if (i % 720 === 0) put(G, [8, -7, 3.5][i / 720 % 3], 0); G.p.inv = 1e9; return {}; }, () => {
    min = Math.min(min, e.x); max = Math.max(max, e.x);
    if (seen.at(-1) !== e.act) { seen.push(e.act); if (e.act !== 'idle') assert.ok(G.ev.some(v => v.type === e.act), `no event ${e.act}`); }
    assert.ok(e.x >= -4 && e.x <= 9 && e.y > -.01, `at ${e.x} ${e.y}`);
  });
  assert.ok(min < -3.5 && max > 2.8 && max < 4, `walked ${min} to ${max}`);
  for (let i = 1; i < seen.length; i++) assert.ok({ idle: ['rev'], rev: ['spin'], spin: ['wind'], wind: ['rev', 'idle'] }[seen[i - 1]].includes(seen[i]), seen.join());
});

test('a kick in his back counts, with the iron boot as well', () => {
  for (const perks of [[], ['boot']]) for (const act of ['rev', 'spin']) {
    const [G, e] = hall({ keep: { perks } }); put(G, -3.5, 0); G.p.inv = 1e9; set(e, act); e.d = 1;
    const ev = [...tick(G, { d: true, throw: true }), ...run(G, 30)];
    assert.equal(of(ev, 'kick').length, 1);
    assert.equal(e.live, false, `${act} ${perks}`);
  }
});

test('the armour of the bell pushes him, never out of his range, and aim() finds him', () => {
  for (const [at, range] of [[1, [-8, 8]], [-6, [-7, 8]]]) {
    const [G, e] = hall({ range, keep: { perks: ['bell'] } }); e.x = at; put(G, at + 1.5, 0);
    hurt(G, 1); run(G, 30, () => ({}), () => assert.ok(e.x >= range[0] && e.x <= range[1], `out of range at ${e.x}`));
    assert.ok(at - e.x > (at > 0 ? 3.5 : .9), `pushed from ${at} to ${e.x}`);
    assert.equal(e.live, true);
  }
  const [G, e] = hall(); put(G, 5, 0, -1);
  assert.equal(aim(G, e), 'flat');
  const [H, f] = hall({ walls: [box(2, 3, 0, 6)] }); put(H, 5, 0, -1);
  assert.equal(aim(H, f), null);
});

test('the line starts beyond 236 and not in the air, and comes down where nothing touches it', () => {
  const G = yard();
  put(G, 235.6, 14); run(G, 30); assert.equal(G.form.st, 'wait');
  put(G, 240, 14.5); G.p.ground = false; tick(G); assert.equal(G.form.st, 'wait', 'not in the air');
  assert.equal(doors(G), false);
  // Jumping in from before the line: it waits until he lands.
  const J = yard(); put(J, 234.5, 14); let flew = 0;
  until(J, () => J.form.st !== 'wait', 120, i => { if (J.p.x > 236 && !J.p.ground) flew++; return { r: true, jump: i < 30 }; });
  assert.ok(flew > 5 && J.p.ground && J.p.y === 14, `flew ${flew}, started at ${J.p.x} ${J.p.y}`);
  put(G, 236.1, 14);
  const ev = tick(G);
  assert.equal(G.form.st, 'enter'); assert.equal(two(G).length, 2); assert.equal(doors(G), true);
  assert.deepEqual(of(ev, 'gate').map(g => g.open), [false]);
  assert.deepEqual(two(G).map(e => [e.x, e.hp, e.act]), [[229, 2, 'drop'], [253, 2, 'drop']]);
  // Neither from before nor from behind: a head flying home through them, right on them.
  for (const e of two(G)) {
    recall(G, e); G.s.x = e.x - e.d * .5;
    const got = run(G, 3);
    assert.equal(G.form.st, 'enter'); assert.equal(e.hp, 2, 'hit while coming down'); assert.equal(of(got, 'polhit').length + of(got, 'brush').length, 0);
  }
  // Nor does the one above him touch him, down to the last tick before the fight.
  for (const x of [229, 253]) {
    const H = yard(); put(H, 238, 14); tick(H); put(H, x, 14); let n = 1;
    for (;; n++) { const got = tick(H); if (H.form.st !== 'enter') break; assert.equal(of(got, 'armour').length, 0, `touched at ${x} after ${n * DT} s`); }
    assert.ok(n * DT >= LINE.drop - .1, `came down in ${n * DT} s`);
    assert.ok(two(H).every(e => e.y === 14 && e.hp === 2 && !e.safe));
  }
});

test('exactly one spins, after a sign by the other side first, and the belt runs to him', () => {
  for (const x of [232, 250]) {
    const G = fight({}, x); assert.equal(G.form.turn, x > 241 ? 0 : 1, 'the first sign is where he is not');
    const order = []; let t = 0, rev = 0; // the first sign was given with the last tick
    run(G, 60 * 40, i => { if (i % 97 === 0) { put(G, 227 + i % 2800 / 100, 14); G.p.inv = 1e9; } return {}; }, () => {
      t++; const spinning = two(G).filter(e => e.act === 'spin');
      assert.equal(spinning.length, G.form.act === 'spin' ? 1 : 0);
      if (G.form.act === 'sign') assert.equal(belt(G), 0);
      // (he moves on after the belt has been set: in the tick in which they pass each other it is still the other way)
      else { assert.equal(spinning[0], spinner(G)); if (Math.abs(spinning[0].x - G.p.x) > .1) assert.equal(belt(G), sgn(spinning[0].x - G.p.x) * LINE.belt); }
      if (G.ev.some(v => v.type === 'rev')) rev = t;
      if (G.ev.some(v => v.type === 'spin')) { assert.ok(rev !== null && (t - rev) * DT >= LINE.sign - 1e-6, `spin ${(t - rev) * DT} s after the sign`); rev = null; order.push(G.form.turn); }
    });
    assert.ok(order.length >= 9 && order.every((v, i) => !i || v !== order[i - 1]), order.join(''));
  }
  // Left of them, between them, right of them: carried towards the one who spins.
  for (const i of [0, 1]) for (const x of [227, 241, 255]) {
    const G = fight(); turn(G, 'spin', i); const e = spinner(G);
    put(G, x, 14); G.p.inv = 1e9; run(G, 5);
    assert.equal(belt(G), sgn(e.x - G.p.x) * LINE.belt);
    if (x === 241) assert.equal(belt(G), i ? 3 : -3);
    else assert.equal(belt(G), x < 241 ? 3 : -3);
    assert.ok((G.p.x - x) * belt(G) > 0 || G.p.x < 231 || G.p.x > 251, `carried from ${x} to ${G.p.x}`);
  }
});

test('a hit on the winding one pushes him 2.5, and no second one counts until his own spin', () => {
  for (const i of [0, 1]) {
    const G = fight(); turn(G, 'spin', 1 - i); const e = two(G)[i]; e.x = i ? 248 : 234;
    const x = e.x, d = e.d; send(G, e);
    const ev = run(G, 40);
    assert.equal(e.hp, 1); assert.equal(e.safe, true); assert.equal(of(ev, 'polhit').length, 1);
    assert.ok(Math.abs((x - e.x) * d - LINE.back) < .15, `pushed ${(x - e.x) * d}`);
    // Again from the front and from behind, through the sign before his turn: nothing.
    let n = 0;
    until(G, () => G.form.act === 'spin' && G.form.turn === i, 600, () => { if (n++ % 20 === 0 && !(G.form.act === 'sign' && G.form.at > LINE.sign - .2)) (n % 40 === 1 ? send : recall)(G, e); return {}; });
    assert.equal(e.hp, 1, 'no second one'); assert.equal(e.safe, false);
    recall(G, e); run(G, 20); assert.equal(e.live, false, 'from behind it counts again');
  }
});

test('a hit spinner stops and the turn goes on', () => {
  for (const [i, alone] of [[0, false], [1, false], [0, true], [1, true]]) {
    const G = fight(); if (alone) { turn(G, 'spin'); felled(G, two(G)[1 - i]); turn(G, 'sign'); }
    turn(G, 'spin', i); const e = spinner(G); run(G, 30);
    Object.assign(e, { x: i ? 248 : 234, d: i ? -1 : 1 }); recall(G, e); // facing him, between them
    const ev = run(G, 12);
    assert.equal(e.hp, 1); assert.equal(e.act, 'wind'); assert.equal(G.form.act, 'sign'); assert.equal(G.form.turn, alone ? i : 1 - i); assert.equal(belt(G), 0);
    assert.equal(of(ev, 'rev').length, 1, 'the next sign is given');
    const x = e.x; run(G, 30); assert.ok((e.x - x) * e.d <= 0, 'he comes no further');
  }
});

test('both can be felled in either order, and both in one tick', () => {
  for (const first of [0, 1]) {
    const G = fight(); turn(G, 'spin', 0);
    felled(G, two(G)[first]); tick(G); assert.equal(G.form.st, 'fight'); assert.equal(doors(G), true);
    const e = two(G)[1 - first]; const ev = [];
    Object.assign(e, { hp: 1, safe: false, hit: 0 }); recall(G, e); for (let i = 0; i < 30 && G.form.st === 'fight'; i++) ev.push(...tick(G));
    assert.equal(G.form.st, 'done'); assert.equal(belt(G), 0); assert.equal(doors(G), false);
    assert.deepEqual(of(ev, 'gate').map(g => g.open), [true]);
    run(G, 300); assert.equal(G.form.st, 'done'); assert.equal(G.en.filter(o => o.line && o.live).length, 0);
  }
  const G = fight(); turn(G, 'spin', 0); const [a, b] = two(G);
  for (const e of [a, b]) Object.assign(e, { hp: 1, safe: false, hit: 0, x: 241, act: 'wind' });
  G.form.act = 'sign'; G.form.at = 0; recall(G, a); G.s.x = 241 - a.d * .5; a.d = 1; b.d = 1; G.s.x = 240.5;
  const ev = tick(G);
  assert.equal(of(ev, 'kill').length, 2); assert.equal(G.form.st, 'done'); assert.equal(belt(G), 0); assert.equal(doors(G), false);
});

test('one left: a sign of his own before every spin, even if the other fell in his own sign, and both ends of the line', () => {
  for (const dies of ['sign', 'spin']) for (const who of ['signer', 'other']) {
    const G = fight(); turn(G, 'spin', 0);
    let rev = null, spins = 0, gone, left;
    const watch = n => { for (let i = 0; i < n; i++) { tick(G);
      if (G.ev.some(v => v.type === 'rev')) rev = G.t;
      // Alone he takes the longer sign.
      if (G.ev.some(v => v.type === 'spin')) { spins++; const sign = two(G).filter(e => e.live).length > 1 ? LINE.sign : LINE.solo; assert.ok(rev !== null && G.t - rev >= sign - 1e-6, `${who} fell in the ${dies}: spin ${rev === null ? 'without a sign' : `${G.t - rev} s after it`}`); rev = null; } } };
    if (dies === 'sign') { while (G.form.act !== 'sign') watch(1); watch(20); }
    gone = who === 'signer' ? spinner(G) : winder(G); left = two(G).find(e => e !== gone);
    if (dies === 'sign' && who === 'signer') rev = null; // his sign falls with him
    Object.assign(gone, { hp: 1, safe: false, hit: 0 }); recall(G, gone);
    for (let i = 0; gone.live; i++) { assert.ok(i < 30); watch(1); }
    const before = spins; watch(60 * 6);
    assert.ok(spins > before || left.act === 'spin');
  }
  for (const gone of [0, 1]) {
    const G = fight(); turn(G, 'spin', 0); felled(G, two(G)[gone]); const e = two(G)[1 - gone];
    let min = 999, max = 0;
    for (const x of [227, 255, 227]) { put(G, x, 14); G.p.inv = 1e9; run(G, 60 * 25, () => ({}), () => { put(G, x, 14); G.p.inv = 1e9; if (G.form.act === 'sign') assert.equal(belt(G), 0); min = Math.min(min, e.x); max = Math.max(max, e.x); }); }
    assert.ok(min < 228.2 && max > 253.8, `the survivor went from ${min} to ${max}`);
    assert.ok(min >= 227.6 - 1e-6 && max <= 254.4 + 1e-6);
  }
});

test('death in every state opens the doors and empties the line; past it the line counts as done', () => {
  const states = {
    wait: G => put(G, 232, 14),
    enter: G => { put(G, 238, 14); run(G, 40); },
    sign: G => { put(G, 238, 14); G.p.inv = 1e9; until(G, () => G.form.act === 'sign'); },
    spin: G => { put(G, 238, 14); G.p.inv = 1e9; until(G, () => G.form.act === 'spin'); run(G, 20); },
    // While a hit is being counted.
    hit: G => { put(G, 238, 14); G.p.inv = 1e9; until(G, () => G.form.act === 'spin'); send(G, winder(G)); until(G, () => winder(G).hit > 0, 20); },
    'one left, in his sign': G => { put(G, 238, 14); G.p.inv = 1e9; until(G, () => G.form.act === 'spin'); felled(G, two(G)[0]); until(G, () => G.form.act === 'sign'); run(G, 20); },
    'one left, spinning': G => { put(G, 238, 14); G.p.inv = 1e9; until(G, () => G.form.act === 'spin'); felled(G, two(G)[1]); until(G, () => G.form.act === 'spin'); run(G, 20); },
    done: G => { put(G, 238, 14); G.p.inv = 1e9; until(G, () => G.form.act === 'spin'); felled(G, two(G)[0]); felled(G, two(G)[1]); tick(G); },
  };
  for (const [name, reach] of Object.entries(states)) {
    const G = yard(); reach(G);
    const shut = doors(G); G.p.armour = 0; G.p.inv = 0; hurt(G, 1); assert.ok(G.p.dead, name);
    const ev = run(G, 200);
    assert.equal(G.p.dead, 0, name); assert.equal(G.form.st, 'wait', name); assert.equal(doors(G), false, name);
    assert.equal(two(G).length, 0, name); assert.equal(belt(G), 0, name);
    assert.equal(of(ev, 'gate').some(g => g.open), shut, name);
    // And it starts again, whole.
    put(G, 238, 14); tick(G); assert.deepEqual(two(G).map(e => [e.hp, e.safe, e.hit <= 0]), [[2, undefined, true], [2, undefined, true]], name);
  }
  for (const check of [7, 8]) {
    const G = yard({}, check); assert.equal(G.form.st, 'done');
    put(G, 245, 14); run(G, 60); assert.equal(G.form.st, 'done'); assert.equal(two(G).length, 0); assert.equal(doors(G), false);
  }
});

test('no way out while the doors are shut, and the head finds nothing to bite in the yard', () => {
  for (const [x, dir] of [[229, -1], [253, 1]]) {
    const G = fight(); put(G, x, 14); let min = 999, max = 0, bit = false, shut = 0, i = 0;
    run(G, 60 * 30, () => { G.p.inv = 1e9; i++; return side(dir, { jump: i % 50 < 30, u: i % 90 < 45, throw: i % 45 < 3 }); }, () => { bit ||= G.s.st === 'bite'; if (doors(G)) { shut++; min = Math.min(min, G.p.x); max = Math.max(max, G.p.x); } });
    assert.ok(shut > 60 * 10, `shut for ${shut * DT} s`);
    assert.ok(min >= 226.29 && max <= 255.71, `from ${min} to ${max}`);
    assert.ok(dir < 0 ? min < 226.6 : max > 255.4, `never at the door: ${min} to ${max}`);
    assert.equal(bit, false);
  }
  for (let x = 227; x <= 255; x += 4) { const G = yard({}, 7); put(G, x, 14); const ev = [...tick(G, { u: true, throw: true }), ...run(G, 90, () => ({ u: true, throw: true }))]; assert.equal(of(ev, 'bite').length, 0, `at ${x}`); assert.notEqual(G.s.st, 'bite'); }
});

test('the test mode on and off inside the line: no blow lands, and the fight goes on', () => {
  const G = fight(); G.p.inv = 0; put(G, 232, 14);
  setGod(G, true);
  const e = two(G)[0];
  let ev = run(G, 60 * 12);
  assert.equal(of(ev, 'armour').length + of(ev, 'die').length, 0); assert.equal(G.form.st, 'fight'); assert.equal(doors(G), true);
  turn(G, 'spin', 1); send(G, e); run(G, 30); assert.equal(e.hp, 1, 'his head still counts');
  setGod(G, false);
  assert.equal(G.form.st, 'fight'); assert.equal(two(G).length, 2); assert.equal(doors(G), true); assert.equal(G.p.armour, 1);
  ev = run(G, 60 * 25);
  assert.ok(of(ev, 'armour').length >= 1 || of(ev, 'die').length >= 1, 'and blows land again');
});

test('a blow of the brush takes one layer, gold first, and never two', () => {
  const G = fight({ perks: ['gold'] }); assert.equal(G.p.armour, 2);
  turn(G, 'sign'); const e = spinner(G), at = () => { put(G, e.x + e.d * .7, 14); G.p.armour = 2; }; // body and brush at once
  turn(G, 'spin'); at(); G.keep.perks = ['gold'];
  let ev = tick(G); assert.equal(of(ev, 'armour').length, 1); assert.equal(G.p.armour, 1); assert.deepEqual(G.keep.perks, []);
  ev = run(G, 30); assert.equal(of(ev, 'armour').length, 0); assert.equal(G.p.armour, 1); assert.equal(G.p.dead, 0);
});

test('the bell in the line: they give way inside their halves and nobody jumps, and nobody is taken to another arena', () => {
  for (const i of [0, 1]) for (const off of [-1.5, 1.5]) {
    const G = fight({ perks: ['bell'] }); turn(G, 'spin', 1 - i); const e = two(G)[i], [lo, hi] = e.range;
    e.x = i ? 243 : 239; put(G, e.x + off, 14); G.p.armour = 1; hurt(G, 1); G.p.inv = 1e9;
    let prev = e.x;
    run(G, 500, () => ({}), () => { assert.ok(e.x >= lo - 1e-6 && e.x <= hi + 1e-6, `out of his half at ${e.x}`); assert.ok(Math.abs(e.x - prev) < .3, `jumped from ${prev} to ${e.x}`); prev = e.x; });
  }
  // A lone one of the works is not clamped to the yard.
  const G = create({ area: 'works', check: 1, keep: keepOf({ perks: ['bell'] }) }), e = G.en.find(e => e.x === 64);
  put(G, 62.5, 0); hurt(G, -1); run(G, 30);
  assert.ok(e.x > 66 && e.x <= 70, `pushed to ${e.x}`); assert.ok(G.p.x > 55 && G.p.x < 65);
});

// The scripted player of the plan's checks, from checkpoint `line`, every press up to `late` ticks late.
function byHand(late) {
  const bad = [];
  hand.late = late;
  for (let s = 1; s <= 60; s++) {
    seed(s); const G = create({ area: 'works', check: 6, seed: s * 9973, keep: keepOf({}) });
    const r = drive(G, (function* () { yield* walk(G, 237, { tol: .8 }); return yield* liner(G); })(), 120);
    if (!r.ok || G.form.st !== 'done') bad.push(`${s}: ${r.why}`);
  }
  hand.late = 0;
  assert.deepEqual(bad, []);
}
test('by hand, up to 24 ticks late: the line is won 60 times of 60', () => byHand(24));
test('by hand, up to 40 ticks late: the line is won 60 times of 60', () => byHand(40));

// Somebody who walks to one place and throws there on a rhythm, at whoever is nearest or at the open one; or does nothing.
function stand(x, per, s, how) {
  seed(s); const G = create({ area: 'works', check: 6, seed: s * 9973, keep: keepOf({}) });
  let blows = 0;
  for (let i = 0; i < 60 * 70; i++) {
    const p = G.p; let k;
    if (G.form.st === 'wait') k = side(p.x < 237 ? 1 : 0);
    else if (Math.abs(x - p.x) > .5) k = side(sgn(x - p.x));
    else {
      const l = two(G).filter(e => e.live).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x)), e = how === 'open' && l.find(e => e.act !== 'spin') || l[0], d = e ? sgn(e.x - p.x) : 1;
      k = p.f === d ? K() : side(d); if (how) k.throw = (i + s * 7) % per < 4;
    }
    step(G, k); blows += G.ev.filter(e => e.type === 'armour' || e.type === 'die').length;
    if (p.dead) return { won: 0, clean: 0, secs: i / 60 };
    if (G.form.st === 'done') return { won: 1, clean: blows ? 0 : 1, secs: i / 60 };
  }
  return { won: 0, clean: 0, secs: 70 };
}
// 12 places, 6 rhythms, 5 seeds, two ways to aim, in six tests: four places each, good and bad ones mixed, and each held
// to the bounds of the whole line (45 % won, 3 % untouched), no place to more than 10 % untouched.
function safe(places, how) {
  const rhythms = [24, 30, 37, 45, 55, 70], each = rhythms.length * 5, n = places.length * each, list = [];
  let won = 0, clean = 0;
  for (const x of places) {
    let w = 0, u = 0;
    for (const per of rhythms) for (let s = 1; s <= 5; s++) { const r = stand(x, per, s, how); w += r.won; u += r.clean; }
    won += w; clean += u; list.push(`${x}:${w}/${u}`);
    assert.ok(u <= each * .1, `a safe place, at the ${how} one: ${list}`);
  }
  assert.ok(won <= n * .45 && clean <= n * .03, `at the ${how} one won/untouched ${list} | ${won}/${clean} of ${n}`);
}
test('no safe place: throwing at the nearest from 229, 237, 243, 249', () => safe([229, 237, 243, 249], 'near'));
test('no safe place: throwing at the nearest from 232, 239, 245, 251', () => safe([232, 239, 245, 251], 'near'));
test('no safe place: throwing at the nearest from 235, 241, 247, 253', () => safe([235, 241, 247, 253], 'near'));
test('no safe place: throwing at the open one from 229, 237, 243, 249', () => safe([229, 237, 243, 249], 'open'));
test('no safe place: throwing at the open one from 232, 239, 245, 251', () => safe([232, 239, 245, 251], 'open'));
test('no safe place: throwing at the open one from 235, 241, 247, 253', () => safe([235, 241, 247, 253], 'open'));
test('standing there and doing nothing is death within 25 s', () => {
  for (const x of [227, 233, 241, 249, 255]) { const r = stand(x, 1, 1, null); assert.ok(!r.won && r.secs <= 25, `${x}: ${r.secs} s`); }
});
