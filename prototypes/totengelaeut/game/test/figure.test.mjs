// The stone figure of the frieze (sim/figure.js): the cloak it takes from the third step on, and the ferry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, travel, enter } from '../src/sim/sim.js';
import { newKeep, pack, unpack, stamp, toSave } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { cloakOn } from '../src/sim/figure.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { DT } from '../src/sim/core.js';
import { trial } from './late-figure.mjs';

const L = LEVELS.cemetery, F = L.FIGURE, FLOOR = L.MARKS.relief.y, MID = (F.x0 + F.x1) / 2;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const keep = o => ({ ...newKeep(), ...o });
function place(G, x, y = FLOOR, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 9, freeze: 0, f, coyote: 0, buf: 0, on: null });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
  return G;
}
function at(x, { y = FLOOR, f = 1, k, foes, area } = {}) { const G = create({ check: 3, keep: k, area }); if (!foes) G.en = []; return place(G, x, y, f); }
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); return seen; };
const until = (G, f, inp = {}, max = 900) => { const seen = []; for (let i = 0; !f(); i++) { assert.ok(i < max, `waited in vain: ${f}, at ${G.p.x}, ${JSON.stringify(G.half)}`); seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); } return seen; };
const cloaks = seen => seen.filter(e => e.type === 'cloak').map(e => e.st);
const C = G => G.half?.cloak, st = G => C(G)?.st;
const R = { r: true }, LEFT = { l: true }, way = d => (d > 0 ? R : LEFT);
// Walking from x in direction d until it has the cloak.
function taken(x = 172, d = 1, o = {}) { const G = at(x, { f: d, ...o }); until(G, () => st(G) === 'taken', way(d)); return G; }
// Walking until it has the cloak, then standing until it is out in front of him.
function inFront(x = 172, d = 1, o = {}) { const G = taken(x, d, o); until(G, () => (C(G).x - G.p.x) * d > 2); return G; }
// One throw, flat unless said, and the head home again.
function toss(G, k = {}) { const seen = run(G, 2, k); seen.push(...run(G, 2, { ...k, throw: true })); seen.push(...run(G, 90)); return seen; }
function slipped(o) { const G = inFront(172, 1, o); toss(G); assert.equal(st(G), 'slipped'); return G; }
// The state of the cloak, made by playing.
const STATES = {
  wait: () => { const G = at(178); run(G, 10, R); return G; }, taken: () => taken(),
  duck: () => { const G = inFront(); until(G, () => st(G) === 'duck', i => ({ throw: i % 30 === 1 })); return G; },
  slipped: () => slipped(),
  flung: () => { const G = taken(178, -1); until(G, () => st(G) === 'flung', LEFT); return G; },
  back: () => { const G = taken(178, -1); until(G, () => st(G) === 'back', LEFT); return G; },
  still: () => { const G = taken(180); run(G, 100); assert.ok(G.half.stand > 1); return G; },
  ferry: () => { const G = taken(180); until(G, () => G.phase === 'ferry'); run(G, 60); return G; },
};
const own = (G, what) => { assert.ok(cloakOn(G), `${what}: no cloak`); assert.ok(!G.half?.cloak && !G.half?.stand && !G.half?.ferry, `${what}: ${JSON.stringify(G.half)}`); assert.notEqual(G.phase, 'ferry', what); };

for (const [d, x] of [[1, 172], [-1, 194]]) test(`at his third step along the frieze it takes the cloak, walking ${d > 0 ? 'right' : 'left'}`, () => {
  const G = at(x, { f: d }); let steps = 0, seen = [];
  for (let i = 0; i < 90 && !seen.length; i++) { const ev = tick(G, way(d)); steps += ev.filter(e => e.type === 'step').length; seen = cloaks(ev); if (!seen.length) assert.ok(cloakOn(G)); }
  assert.deepEqual(seen, ['taken']); assert.equal(steps, 3); assert.ok(!cloakOn(G));
});

test('steps before the frieze do not count, and standing does not either', () => {
  const G = at(164); until(G, () => G.p.x > F.x0, R); assert.ok(C(G).steps === 0 && st(G) === 'wait', `${C(G).steps}`);
  const H = at(172); run(H, 14, R); run(H, 100); assert.equal(st(H), 'wait'); assert.ok(cloakOn(H));
});

test('it struts 2.4 ahead of him, turns when he turns, never faster than 9 a second and never off its field', () => {
  const G = taken(172), seen = []; let was = { ...C(G) };
  const go = (n, inp) => { for (let i = 0; i < n; i++) { seen.push(...tick(G, inp)); const c = C(G); assert.ok(Math.hypot(c.x - was.x, c.y - was.y) <= F.speed * DT + 1e-9, 'it jumps'); assert.ok(c.x >= F.x0 && c.x <= F.x1, `${c.x}`); was = { ...c }; } };
  go(140, R); assert.ok(Math.abs(C(G).x - G.p.x - F.ahead) < .2, `${C(G).x - G.p.x}`); assert.equal(C(G).f, 1);
  go(90, LEFT); assert.ok(Math.abs(G.p.x - C(G).x - F.ahead) < .2, `${C(G).x - G.p.x}`); assert.equal(C(G).f, -1);
  go(110, R); assert.ok(C(G).x > G.p.x + 2);
  assert.deepEqual(cloaks(seen), [], 'turning round is not leaving');
  const H = inFront(180); place(H, F.x1 - .5); run(H, 100); assert.equal(C(H).x, F.x1); assert.equal(st(H), 'taken');
});

test('jumping along the frieze is not leaving it', () => {
  const G = taken(172), seen = run(G, 120, i => ({ r: true, jump: i % 40 < 30 }));
  assert.deepEqual(cloaks(seen), []); assert.equal(st(G), 'taken'); assert.ok(!cloakOn(G));
});

for (const [d, x] of [[1, 188], [-1, 179]]) test(`who walks on gets it thrown after him at the ${d > 0 ? 'right' : 'left'} end, and .6 s later it is on his neck`, () => {
  const G = taken(x, d); const a = until(G, () => st(G) === 'flung', way(d));
  assert.deepEqual(cloaks(a), ['flung']); assert.ok(d > 0 ? G.p.x > F.x1 : G.p.x < F.x0); assert.ok(!cloakOn(G));
  let n = 0; for (; st(G) === 'flung'; n++) { assert.ok(!cloakOn(G)); tick(G, way(d)); }
  assert.equal(n, Math.round(F.fling / DT)); assert.equal(st(G), 'back'); assert.ok(cloakOn(G));
});

test('running through: taken, thrown after him, back, in one run', () => {
  for (const [x, d] of [[167, 1], [199, -1]]) { const G = at(x, { f: d }), seen = run(G, 400, way(d)); assert.deepEqual(cloaks(seen), ['taken', 'flung', 'back'], `${d}`); assert.ok(cloakOn(G)); }
});

test('leaving upward counts too', () => {
  const G = taken(); Object.assign(G.p, { y: FLOOR + F.up + .2, ground: false, vy: 8 });
  assert.deepEqual(cloaks(tick(G, R)), ['flung']);
});

for (const [name, k] of [['flat', {}], ['low', { d: true }]]) test(`a ${name} throw at it: it ducks, the cloak slips to the floor, he picks it up by touching it`, () => {
  const G = inFront(); const eggs = G.keep.eggs.length, armour = G.p.armour;
  const seen = toss(G, k); assert.deepEqual(cloaks(seen), ['duck', 'slipped']); assert.ok(!cloakOn(G));
  const { cx, cy } = C(G); assert.equal(cy, FLOOR); assert.ok(cx >= F.x0 && cx <= F.x1);
  assert.equal(C(G).x, cx, 'it stays where it ducked');
  assert.ok(Math.abs(G.p.x - cx) > 1, `${G.p.x} ${cx}`);
  const got = until(G, () => cloakOn(G), () => way(Math.sign(cx - G.p.x)));
  assert.deepEqual(cloaks(got), ['back']); assert.ok(Math.abs(G.p.x - cx) < F.ahead);
  assert.equal(G.keep.eggs.length, eggs); assert.equal(G.p.armour, armour);
});

test('a head thrown up counts as well where it reaches its body', () => {
  const G = inFront(); C(G).x = G.p.x + .3;
  assert.ok(cloaks(tick(G, { u: true, throw: true })).includes('duck'));
});

test('the head flies on as if nothing had been there', () => {
  for (const k of [{}, { d: true }, { u: true }]) {
    const G = inFront(), H = at(G.p.x, { area: { ...L, FIGURE: null } }); Object.assign(H.p, G.p); Object.assign(H.s, G.s);
    for (let i = 0; i < 120; i++) { const inp = { ...k, throw: i === 2 || i === 3 }; tick(G, inp); tick(H, inp); assert.deepEqual([G.s.st, G.s.x, G.s.y], [H.s.st, H.s.x, H.s.y]); }
  }
});

test('the cloak left lying is thrown after him when he leaves', () => {
  const G = slipped(), { cx } = C(G);
  // Back the way he came, away from it.
  const seen = until(G, () => st(G) === 'back', LEFT);
  assert.deepEqual(cloaks(seen), ['flung', 'back']); const e = seen.find(e => e.type === 'cloak'); assert.deepEqual([e.x, e.y], [cx, FLOOR]);
  // And over it by the far end: a jump high enough not to touch it does not pick it up, leaving does the rest.
  const H = slipped(); const all = run(H, 400, i => ({ r: true, jump: H.p.x > C(H)?.cx - 1.6 && H.p.x < C(H)?.cx })); assert.deepEqual(cloaks(all), ['flung', 'back']); assert.ok(cloakOn(H));
});

test('leaving while it still ducks: thrown after him as well', () => {
  const G = STATES.duck(); place(G, F.x0 - 1); assert.deepEqual(cloaks(tick(G)), ['flung']);
});

test('once a visit: not again until he has been more than 8 away from the frieze', () => {
  const G = taken(178, -1); until(G, () => st(G) === 'back', LEFT);
  assert.deepEqual(cloaks(run(G, 90, R)), []); assert.equal(st(G), 'back'); assert.ok(cloakOn(G));
  place(G, F.x0 - F.away + .5); tick(G); assert.equal(st(G), 'back'); place(G, 172); assert.deepEqual(cloaks(run(G, 60, R)), []);
  place(G, F.x0 - F.away - .5); tick(G); assert.equal(C(G), undefined); place(G, 172); assert.deepEqual(cloaks(run(G, 60, R)), ['taken']);
  // Off the far end too.
  const H = taken(188); until(H, () => H.p.x > F.x1 + F.away + .5, R); assert.equal(C(H), undefined); assert.deepEqual(cloaks(run(H, 300, LEFT)), ['taken']);
});

test('before the third step it is the old copy: a second behind, and frozen while he looks', () => {
  // A frieze that never takes anything, and one that has given it back: the same figure.
  const never = () => at(172, { area: { ...L, FIGURE: { ...F, steps: 1e9 } } }), back = () => { const G = taken(178, -1); until(G, () => st(G) === 'back', LEFT); return place(G, 174); };
  for (const make of [never, back]) {
    const G = make(); run(G, 110, R); assert.ok(C(G).x <= G.p.x - 1.7 && C(G).x >= F.x0, `${C(G).x} ${G.p.x}`);
    // He turns round and looks at it.
    place(G, C(G).x + 3, FLOOR, -1); tick(G); assert.ok(C(G).froz > 0); const x = C(G).x; run(G, 30); assert.ok(C(G).froz > .45 && C(G).x === x && G.half.stand > .4, 'it moves under his eye'); assert.ok(cloakOn(G));
    // His back to it: it creeps up.
    place(G, C(G).x + 3, FLOOR, 1); run(G, 90); assert.ok(!C(G).froz && C(G).x > x + 1, `${C(G).x} ${x}`);
  }
});

test('it dances behind the back of one who has stood a moment and will not be taken along', () => {
  const G = taken(188); until(G, () => st(G) === 'back', R); G.keep.eggs.push('rowed', 'rowed2', 'ticket'); place(G, 176, FLOOR, -1); run(G, 90, LEFT); (G.half ||= {}).rode = true;
  assert.ok(C(G).x > G.p.x, `${C(G).x} ${G.p.x}`); run(G, 200); assert.ok(C(G).dance > .5 && !G.half.stand, `${C(G).dance} ${C(G).x} ${G.p.x}`);
});

test('standing still with it: it creeps close with the cloak on, the ride comes, and the cloak is flung after him', () => {
  const G = inFront(180), gap = () => Math.abs(C(G).x - G.p.x);
  run(G, 40); const a = gap(); run(G, 100); assert.ok(gap() < a && G.half.stand > 1); assert.equal(st(G), 'taken'); assert.ok(!cloakOn(G));
  until(G, () => G.phase === 'ferry'); assert.ok(gap() < 1, `${gap()}`); assert.ok(!cloakOn(G));
  const ride = until(G, () => G.phase === 'play'); assert.deepEqual(cloaks(ride), ['flung']); assert.ok(ride.some(e => e.type === 'landed' && e.n === 'rowed'));
  assert.deepEqual(cloaks(until(G, () => st(G) === 'back')), ['back']); assert.ok(cloakOn(G));
  assert.deepEqual(cloaks(run(G, 60, R)), [], 'taken twice in one visit');
});

test('standing still with the cloak lying: after the ride it comes after him from where it lay', () => {
  const G = slipped(); until(G, () => G.phase === 'ferry'); const seen = until(G, () => st(G) === 'back');
  assert.deepEqual(cloaks(seen), ['flung', 'back']);
});

test('standing with the head away: no creeping and no ride', () => {
  const G = taken(180);
  for (let i = 0; i < 400; i++) { Object.assign(G.s, { st: 'fly', x: 200, y: 0, vx: 0, vy: 0, idle: 0 }); tick(G); assert.ok(!G.half.stand && G.phase === 'play'); }
  assert.ok(Math.abs(Math.abs(C(G).x - G.p.x) - F.ahead) < .2);
});

test('a foe changes nothing about the cloak, and still keeps the ferry away', () => {
  const make = foe => { const G = at(172); if (foe) G.en = [{ k: 'beetle', x: 179, y: FLOOR, hx: 179, hy: FLOOR, vx: 0, vy: 0, d: -1, t: 1, st: 1, hp: 3, live: true, w: .4, h: .8, at: -99, cd: 99, hit: 0 }]; return G; };
  const G = make(false), H = make(true);
  for (let i = 0; i < 70; i++) { H.p.inv = 9; assert.deepEqual(cloaks(tick(G, R)), cloaks(tick(H, R))); }
  assert.equal(st(H), 'taken');
  for (let i = 0; i < 400; i++) { H.p.inv = 9; H.en[0].x = H.p.x + 3; H.en[0].hx = H.en[0].x; tick(H); assert.equal(H.phase, 'play'); }
});

test('death in every state: the cloak is on his neck at once', () => {
  for (const [name, make] of Object.entries(STATES)) {
    if (name === 'ferry') continue; // nothing can hit him on the ride
    const G = make(); G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; tick(G); assert.ok(G.p.dead > 0 && cloakOn(G), name); tick(G); own(G, name);
    run(G, 200); assert.ok(!G.p.dead && cloakOn(G), name);
  }
});

test('test mode on and off in every state: the cloak is on his neck at once, nothing is half done', () => {
  for (const [name, make] of Object.entries(STATES)) {
    let G = make(); setGod(G, true); own(G, `${name} on`); run(G, 200); assert.ok(!G.p.dead && (G.p.ground || G.phase === 'ferry'), name);
    G = make(); const eggs = G.keep.eggs.length; setGod(G, true); setGod(G, false); own(G, `${name} on and off`); assert.equal(G.keep.eggs.length, eggs);
    G = make(); setGod(G, true); run(G, 30); setGod(G, false); own(G, `${name} off`); run(G, 200); assert.ok(!G.p.dead, name);
  }
});

test('never saved: after a reload the cloak is on his neck in every state', () => {
  for (const [name, make] of Object.entries(STATES)) {
    const G = make(), text = pack(stamp(G)); assert.ok(!/cloak|ferry|still|rode/.test(text), text); assert.ok(!toSave(G) || !/cloak/.test(toSave(G)));
    const H = create({ keep: unpack(text), check: 3 }); own(H, name); run(H, 5); assert.ok(cloakOn(H), name);
  }
});

test('another area, and the coffin post away from here, in every state', () => {
  for (const [name, make] of Object.entries(STATES)) {
    let G = make(); own(enter(stamp(G), 'quarter'), name);
    if (name === 'ferry') continue; // no post takes him off the ride
    G = make(); travel(G, L.POSTS.find(o => o.home)); tick(G); assert.ok(cloakOn(G) && !G.half?.cloak, name);
  }
});

test('in every phase but play and ferry the cloak is on his neck', () => {
  for (const phase of ['toll', 'end', 'gift']) {
    const G = taken(); G.phase = phase; assert.ok(cloakOn(G), phase);
    if (phase !== 'gift') { tick(G); assert.equal(G.half?.cloak, undefined, phase); }
  }
});

test('no new field in the keep, and it is no find', () => {
  assert.deepEqual(Object.keys(newKeep()), ['v', 'area', 'check', 'deaths', 't', 'teeth', 'coins', 'goods', 'given', 'perks', 'chain', 'eggs', 'spent']);
  const G = slipped(); until(G, () => st(G) === 'back', LEFT); assert.deepEqual(G.keep.eggs, []);
});

test('the ride cannot kill, and puts him down where he can stand, with and without the chain', () => {
  for (const chain of [false, true]) for (const x of [172, 178, 184, 190, 194]) {
    const G = at(x, { k: keep({ chain }) }); let landed = false;
    for (let i = 0; !landed; i++) { assert.ok(i < 900, `${x}`); G.en = []; landed = tick(G).some(e => e.type === 'landed'); assert.ok(!G.p.dead); if (G.phase === 'ferry') assert.ok(G.p.x > F.x0 && G.p.x < F.x1); }
    assert.ok(Math.abs(Math.abs(G.p.x - x) - 8) < 1e-6, `${G.p.x} from ${x}`);
    run(G, 60); assert.ok(G.p.ground && G.p.y === FLOOR && !G.solids.some(s => !s.off && s.kind !== 'ledge' && G.p.x + .3 > s.x0 && G.p.x - .3 < s.x1 && G.p.y + 1.5 > s.y0 && G.p.y < s.y1 - .01), `${x}`);
  }
});

test('keys do nothing on the ride and nothing can hit him', () => {
  const G = STATES.ferry(), x = G.p.x, H = STATES.ferry();
  for (let i = 0; i < 60; i++) { tick(G); H.p.inv = 0; tick(H, { l: true, jump: i % 9 < 4, throw: i % 7 < 3, u: i % 5 < 2 }); assert.deepEqual([H.p.x, H.p.y, H.s.st], [G.p.x, G.p.y, 'home']); }
  assert.ok(G.p.x !== x);
});

test('with the ticket: once a visit, again after he has been away', () => {
  const G = at(184, { k: keep({ eggs: ['rowed', 'rowed2', 'ticket'] }) }), rides = (H, n) => run(H, n).filter(e => e.type === 'boarded').length;
  assert.equal(rides(G, 3600), 1); place(G, 160, 1.2); run(G, 10); place(G, 184); assert.equal(rides(G, 1800), 1);
  assert.ok(rides(at(184), 2400) >= 3, 'the way to the ticket');
});

test('late hand: the ticket, and the cloak by throwing and by walking on', () => {
  for (const name of ['ticket', 'throwing', 'walking']) for (const chain of [false, true]) { const r = trial(name, 40, 3, chain); assert.ok(r.ok, `${name} ${chain}: ${r.why}`); }
});

// Wild keys through the frieze: he runs, turns, hops and throws, never long enough still to be taken along.
function wild(n) {
  let a = n * 7919, k = {}, left = 0;
  const rand = () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648;
  return i => {
    if (left-- <= 0) { left = rand() * 30; const d = rand(); k = { l: d > .6, r: d < .6 && d > .08, u: rand() < .15, d: rand() < .2, jump: rand() < .25, throw: rand() < .4 }; }
    return i % 900 < 450 ? k : { ...k, l: k.r, r: k.l };
  };
}
const finite = (o, what) => { for (const [k, v] of Object.entries(o || {})) { if (typeof v === 'number') assert.ok(Number.isFinite(v), `${what}.${k} ${v}`); else if (v && typeof v === 'object') finite(v, `${what}.${k}`); } };
test('ten wild walks: his path, the head and the foes are tick for tick what they are without the rule; no NaN', () => {
  const seen = {};
  for (let n = 1; n <= 10; n++) {
    const make = area => { const G = create({ check: 3, seed: n, area, keep: keep({ chain: n % 2 === 0 }) }); return place(G, 169 + n * 2.6, FLOOR, n % 2 ? 1 : -1); };
    const G = make(), H = make({ ...L, FIGURE: null }), A = wild(n), B = wild(n);
    for (let i = 0; i < 2400; i++) {
      // Nothing hurts them, so that they stay on the frieze.
      G.p.inv = H.p.inv = 9;
      for (const e of tick(G, A(i))) if (e.type === 'cloak') seen[e.st] = (seen[e.st] || 0) + 1; else assert.ok(e.type !== 'boarded', 'taken along');
      tick(H, B(i));
      assert.deepEqual([G.p.x, G.p.y, G.p.vx, G.p.vy, G.p.armour, G.s.st, G.s.x, G.s.y, G.r], [H.p.x, H.p.y, H.p.vx, H.p.vy, H.p.armour, H.s.st, H.s.x, H.s.y, H.r], `walk ${n} tick ${i}`);
      if (i % 20 === 0) { assert.deepEqual(G.en, H.en); finite(G.half, 'half'); finite(G.p, 'p'); }
      const c = C(G); if (c) assert.ok(c.x >= F.x0 && c.x <= F.x1);
    }
  }
  for (const k of ['taken', 'duck', 'slipped', 'flung', 'back']) assert.ok(seen[k], `never ${k}: ${JSON.stringify(seen)}`);
});
