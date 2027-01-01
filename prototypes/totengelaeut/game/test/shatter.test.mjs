// The fifth encore (sim/shatter.js): the steps, the fall, what there is no more of while the bell is gone, and the cheap one that
// hangs there after. Blows are real throws of the head from the tower top, like in bill.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep, pack, unpack, toSave } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { purse, secrets } from '../src/sim/collect.js';
import { SHATTER, fallen, cheap, reached } from '../src/sim/shatter.js';
import { summonBailiff } from '../src/sim/bailiff.js';

const L = LEVELS.cemetery, B = L.MARKS.bell;
const ALL = [...L.COINS.map(c => c.id), ...L.EGGS.filter(e => e.gives?.k === 'coin').map(e => e.gives.id)];
const K = o => ({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...o });
const keep = o => ({ ...newKeep(), ...o }), purseKeep = (n, o) => keep({ coins: ALL.slice(0, n), eggs: ['toll'], ...o });
const run = (G, n, inp = {}, ev = []) => { for (let i = 0; i < n; i++) { step(G, K(typeof inp === 'function' ? inp(i) : inp)); ev.push(...G.ev.map(e => ({ ...e }))); } return ev; };
function put(G, x, y) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, ground: true, on: null, f: 1 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
  return G;
}
function at(x, y, k = keep(), check = 5) { const G = create({ check, keep: k }); G.en = []; G.form.st = 'done'; return put(G, x, y); }
const AT = [B.x - 3.2, 22.4];
const atBell = (k, chain = false) => at(...AT, Object.assign(k, { chain }));
function ring(G, rest = 1) {
  put(G, ...AT);
  const ev = run(G, Math.round(rest * 60));
  run(G, 60, i => ({ u: true, throw: i === 0 }), ev);
  return run(G, 60, i => ({ throw: i === 0 }), ev);
}
const of = (ev, type) => ev.filter(e => e.type === type);
const steps = ev => of(ev, 'encore').map(e => e.n);
const both = (name, f) => { for (const chain of [false, true]) test(`${name}${chain ? ', with the chain' : ''}`, () => f(chain)); };
const beaten = (o = {}, chain) => atBell(purseKeep(0, { eggs: ['toll', 'bailiff'], ...o }), chain);
// n free encores; returns everything that happened.
const encores = (G, n, ev = []) => { for (let i = 0; i < n; i++) ev.push(...ring(G)); return ev; };
const broken = (chain, o) => { const G = beaten(o, chain); encores(G, 5); assert.ok(fallen(G), 'it has not fallen'); return G; };
// The fall seen to its end: he stands and waits.
const waitOut = (G, ev = []) => { run(G, Math.round(SHATTER.end * 60), {}, ev); return ev; };
const far = G => { put(G, 200, 30); run(G, 1); return put(G, ...AT); };
const die = G => { G.p.dead = .01; run(G, 200); assert.ok(!G.p.dead); return G; };
const reload = (G, check = 5) => { const R = create({ check, keep: unpack(pack(G.keep)) }); R.en = []; R.form.st = 'done'; return put(R, ...AT); };
const toggle = G => { setGod(G, true); run(G, 5); setGod(G, false); return G; };
const BACK = { death: die, reload, 'walking off': far, 'the test mode on and off': toggle };

both('paid: each encore a step higher, the fifth brings the bell down', chain => {
  const G = atBell(purseKeep(100, { eggs: ['toll', 'clapper'] }), chain); ring(G);
  for (let n = 0; n < 5; n++) {
    assert.ok(!fallen(G), `fallen before blow ${n + 1}`); assert.equal(reached(G), n);
    const ev = ring(G); assert.deepEqual(steps(ev), [n]); assert.equal(of(ev, 'shatter').length, n === 4 ? 1 : 0, `blow ${n + 1}`);
  }
  assert.ok(fallen(G)); assert.equal(G.keep.spent, 25); assert.ok(!G.tab, 'a question about a bell that is not there');
});

both('free and golden blows count the same', chain => {
  const G = beaten({}, chain), ev = encores(G, 4); assert.deepEqual(steps(ev), [0, 1, 2, 3]); assert.equal(of(ev, 'shatter').length, 0);
  assert.deepEqual(steps(ring(G)), [4]); assert.ok(fallen(G));
  const H = atBell(purseKeep(100, { spent: 60 }), chain), first = ring(H); assert.equal(of(first, 'encore')[0]?.gold, true); assert.equal(first.find(e => e.type === 'encore').n, 0);
  ring(H); assert.deepEqual(steps(ring(H)), [1], 'the golden one was the first step');
});

both('the golden clapper can be the fifth', chain => {
  const G = atBell(purseKeep(99, { eggs: ['toll'] }), chain); ring(G);
  for (let i = 0; i < 4; i++) ring(G);
  G.keep.coins.push(ALL[99]); // the last coin found, then up again: the golden blow is the fifth
  const ev = ring(G); assert.equal(of(ev, 'encore')[0]?.gold, true); assert.equal(of(ev, 'encore')[0]?.n, 4); assert.ok(fallen(G) && !G.tab);
});

both('blows during the fight ring with the step reached, count nothing and break nothing', chain => {
  for (const reachedSteps of [0, 2, 4]) {
    const G = atBell(purseKeep(100, { eggs: ['toll', 'clapper'] }), chain);
    if (reachedSteps) { ring(G); for (let i = 0; i < reachedSteps; i++) ring(G); }
    assert.equal(reached(G), reachedSteps); delete G.tab; summonBailiff(G); G.god = { t: 0 }; // no seal in the way
    const ev = encores(G, 6); assert.ok(of(ev, 'encore').length >= 3, 'the head never got there'); assert.equal(of(ev, 'shatter').length, 0);
    for (const e of of(ev, 'encore')) assert.deepEqual([e.fight, e.n], [true, Math.max(0, reachedSteps - 1)]);
    assert.ok(!fallen(G)); assert.equal(reached(G), reachedSteps);
  }
});

both('while it is gone: no price, no question, no blow, nothing paid, nobody comes', chain => {
  for (const n of [0, 40, 100]) {
    const G = broken(chain); G.keep.eggs = G.keep.eggs.filter(e => e !== 'bailiff'); G.keep.coins = ALL.slice(0, n);
    const ev = []; for (let i = 0; i < 4; i++) ev.push(...ring(G, i ? 1 : 0));
    for (const t of ['price', 'encore', 'bailiff', 'shatter', 'toll']) assert.equal(of(ev, t).length, 0, `${t} with ${n} coins`);
    assert.ok(!G.tab && !G.due); assert.equal(G.keep.spent, 0);
  }
});

both('the fall takes nothing from him: he walks, throws and is never held', chain => {
  const G = broken(chain), armour = G.p.armour, x = G.p.x, ev = run(G, 90, { l: true });
  assert.equal(G.phase, 'play'); assert.ok(x - G.p.x > 4, `walked ${x - G.p.x}`); assert.equal(G.p.armour, armour); assert.ok(!G.p.dead && !G.p.freeze);
  assert.equal(of(ev, 'hurt').length, 0); assert.ok(!G.solids.some(s => s.peal), 'the pieces are no solids');
});

both('the parts of it come in order, each once, and the splinter is left at his feet', chain => {
  const G = beaten({}, chain); encores(G, 4); put(G, ...AT);
  const seen = []; let tick = -1;
  for (let i = 0; i < 900; i++) {
    step(G, K({ u: i >= 60 && i < 120, throw: i === 60 || i === 120 }));
    for (const e of G.ev) { if (e.type === 'shatter') tick = i; if (['shatter', 'bellcrash', 'towncall', 'soulrise', 'tribute'].includes(e.type) || e.type === 'egg') seen.push([e.type === 'egg' ? `egg ${e.id}` : e.type, (i - tick) / 60, e]); }
  }
  assert.deepEqual(seen.map(s => s[0]), ['shatter', 'bellcrash', 'towncall', 'soulrise', 'egg shatter', 'tribute']);
  for (const [name, k] of [['bellcrash', SHATTER.hit], ['towncall', SHATTER.town], ['soulrise', SHATTER.souls], ['tribute', SHATTER.gift]]) {
    const t = seen.find(s => s[0] === name)[1]; assert.ok(Math.abs(t - k) < .05, `${name} at ${t}`);
  }
  const gift = seen.find(s => s[0] === 'tribute')[2]; assert.ok(Math.hypot(gift.x - G.p.x, gift.y - G.p.y) < .1, 'at his feet');
  assert.ok(G.keep.eggs.includes('shatter')); assert.ok(fallen(G), 'it lies there as long as he stays');
  assert.ok(secrets(G.keep, L).found > 0); assert.ok(L.EGGS.some(e => e.id === 'shatter' && e.k === 'own'));
});

test('he is in the air when the splinter is due: it waits for the ground, not past the end', () => {
  const G = broken(false); while (G.half.peal.t < SHATTER.gift - .15) run(G, 1); assert.ok(!G.keep.eggs.includes('shatter'));
  const ev = run(G, 24, { jump: true }); assert.ok(!G.p.ground && G.half.peal.t > SHATTER.gift, 'not in the air when due'); assert.equal(of(ev, 'tribute').length, 0);
  run(G, 200, {}, ev); assert.equal(of(ev, 'tribute').length, 1);
  assert.ok(Math.abs(of(ev, 'tribute')[0].y - 22.4) < .05, `left at ${of(ev, 'tribute')[0].y}`);
});

both('the splinter is saved at once and comes once', chain => {
  const G = broken(chain); let text = null; for (let i = 0; i < 700; i++) { step(G, K()); text = toSave(G) ?? text; }
  assert.ok(unpack(text)?.eggs.includes('shatter'), 'not saved');
  die(G); assert.ok(cheap(G)); const ev = encores(G, 5); assert.ok(fallen(G), 'the cheap one breaks too'); waitOut(G, ev);
  assert.equal(ev.filter(e => e.type === 'egg' && e.id === 'shatter').length, 0); assert.equal(G.keep.eggs.filter(e => e === 'shatter').length, 1);
});

for (const [way, back] of Object.entries(BACK)) both(`after ${way} a cheaper bell hangs there, and it works like the old one`, chain => {
  let G = broken(chain); waitOut(G); assert.ok(!cheap(G), 'while the pieces lie there');
  G = back(G); assert.ok(!fallen(G) && cheap(G), way); assert.equal(reached(G), 0); assert.ok(!G.half?.peal, 'left over');
  assert.deepEqual(steps(ring(G)), [0]);
  // The bailiff and the golden clapper are reachable again.
  G.keep.eggs = G.keep.eggs.filter(e => e !== 'bailiff'); G.keep.coins = []; run(G, 600);
  assert.equal(of(ring(G), 'price')[0]?.credit, true); assert.equal(of(ring(G), 'bailiff')[0]?.st, 'come'); assert.ok(G.due);
});

both('the golden clapper after the fall', chain => {
  let G = broken(chain); waitOut(G); G = far(G); G.keep.coins = [...ALL];
  const ev = ring(G); assert.equal(of(ev, 'encore')[0]?.gold, true); assert.ok(G.keep.eggs.includes('clapper'));
});

test('walking off in the middle of the fall leaves him the splinter', () => {
  const G = broken(false); run(G, 90); const ev = []; put(G, 200, 30); run(G, 1, {}, ev);
  assert.equal(of(ev, 'egg').filter(e => e.id === 'shatter').length, 1); assert.ok(!G.half?.peal && cheap(G));
});

test('near the tower the count stays', () => {
  const G = beaten(); encores(G, 3); put(G, B.x - SHATTER.far + 3, 22.4); run(G, 5); assert.equal(reached(G), 3);
});

for (const [way, back] of Object.entries({ death: die, reload, 'walking off': far, 'the test mode on and off': toggle })) both(`${way} forgets the count`, chain => {
  let G = beaten({}, chain); encores(G, 4); assert.equal(reached(G), 4);
  G = back(G); assert.equal(reached(G), 0); assert.ok(!cheap(G)); assert.deepEqual(steps(ring(G)), [0]);
});

test('death, reload and the test mode in the middle of the fall: the old bell hangs again, no splinter, and it can be broken', () => {
  for (const [way, back] of Object.entries({ death: die, reload, 'the test mode on and off': toggle })) {
    let G = broken(false); run(G, 120); G = back(G);
    assert.ok(!fallen(G) && !cheap(G) && !G.keep.eggs.includes('shatter'), way);
    const ev = waitOut(G); assert.equal(of(ev, 'tribute').length + of(ev, 'towncall').length, 0, `${way}: the rest of it came anyway`);
    encores(G, 5); assert.ok(fallen(G), way);
  }
});

test('broken in the test mode, the real keep knows nothing of it', () => {
  const G = beaten(), real = G.keep, was = pack(real); setGod(G, true); encores(G, 5); waitOut(G);
  assert.ok(G.keep.eggs.includes('shatter')); assert.equal(pack(real), was); setGod(G, false); assert.ok(!fallen(G) && !cheap(G));
});

test('an old save goes on: the old bell, no count', () => {
  for (const name of ['save-2a.json', 'save-works.json']) {
    const k = unpack(readFileSync(new URL(name, import.meta.url), 'utf8')); assert.ok(k, name);
    const G = create({ check: 5, keep: k }); assert.ok(!fallen(G) && !cheap(G) && !G.half, name); assert.equal(reached(G), 0);
  }
  const k = unpack(pack(keep({ check: 5, eggs: ['toll', 'shatter'] }))); assert.ok(k.eggs.includes('shatter'), 'the splinter is kept');
});
