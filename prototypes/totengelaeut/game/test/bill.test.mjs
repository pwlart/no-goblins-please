// What the bell costs after the first blow, and the counter in the office (sim/bill.js). The bailiff's own fight is tested with him:
// here he only comes and is gone. Every throw is made with the chain in the keep and without it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep, pack, unpack, toSave } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { purse, tally, PRICE } from '../src/sim/collect.js';
import { TOLL } from '../src/sim/bill.js';
import { fallen } from '../src/sim/shatter.js';
import { bot } from '../src/sim/bot.js';
import { play } from './golden.mjs';

const L = LEVELS.cemetery, B = L.MARKS.bell, C = L.DUE.counter, { CHECK } = L;
const IDS = L.COINS.map(c => c.id), ALL = [...IDS, ...L.EGGS.filter(e => e.gives?.k === 'coin').map(e => e.gives.id)];
const K = o => ({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...o });
const keep = o => ({ ...newKeep(), ...o }), purseKeep = (n, o) => keep({ coins: ALL.slice(0, n), eggs: ['toll'], ...o });
const run = (G, n, inp = {}, ev = []) => { for (let i = 0; i < n; i++) { step(G, K(typeof inp === 'function' ? inp(i) : inp)); assert.ok(purse(G.keep) >= 0, 'the purse is below 0'); ev.push(...G.ev.map(e => ({ ...e }))); } return ev; };
function put(G, x, y) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, ground: true, on: null, f: 1 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
  return G;
}
function at(x, y, k = keep(), check = 5) { const G = create({ check, keep: k }); G.en = []; G.form.st = 'done'; return put(G, x, y); }
const AT = [B.x - 3.2, 22.4];
const atBell = (k, chain) => at(...AT, Object.assign(k, { chain }));
// One throw up at the bell, after rest seconds of the key at rest; then the head is called back.
function ring(G, rest = 1) {
  put(G, ...AT);
  const ev = run(G, Math.round(rest * 60));
  run(G, 60, i => ({ u: true, throw: i === 0 }), ev);
  return run(G, 60, i => ({ throw: i === 0 }), ev);
}
const of = (ev, type) => ev.filter(e => e.type === type);
const came = ev => of(ev, 'bailiff').some(e => e.st === 'come');
const both = (name, f) => { for (const chain of [false, true]) test(`${name}${chain ? ', with the chain' : ''}`, () => f(chain)); };

both('the first blow asks nothing and takes nothing, and the bill comes', chain => {
  for (const n of [0, 40, 100]) for (const x of [B.x - 3.2, B.x - 2.6, B.x - 2]) {
    const G = at(x, 22.4, keep({ coins: ALL.slice(0, n), chain })), ev = run(G, 90, i => ({ u: true, throw: i === 0 }));
    run(G, 60, i => ({ throw: i === 0 }), ev); run(G, 600, {}, ev);
    assert.equal(of(ev, 'toll').length, 1, `rung from ${x}`); assert.equal(of(ev, 'bill').length, 1);
    for (const t of ['price', 'encore', 'settled', 'bailiff']) assert.equal(of(ev, t).length, 0, `${t} from ${x} with ${n}`);
    assert.equal(G.keep.spent, 0); assert.ok(!G.tab && !G.due && !G.keep.eggs.includes('clapper'));
  }
});

test('the recorded runs are the same', () => {
  const golden = JSON.parse(readFileSync(new URL('golden.json', import.meta.url)));
  for (const name of ['bot1', 'deaths']) assert.deepEqual(play(name), golden[name], name);
});

both('the second blow asks, the third pays 5, each further one 5', chain => {
  const G = atBell(purseKeep(40), chain);
  let ev = ring(G); assert.deepEqual([of(ev, 'price').length, of(ev, 'encore').length, G.keep.spent], [1, 0, 0]); assert.equal(of(ev, 'price')[0].credit, false);
  for (let i = 1; i <= 3; i++) { ev = ring(G); assert.equal(of(ev, 'encore')[0]?.paid, 5); assert.equal(G.keep.spent, 5 * i); }
});

// Keys in quick succession are never a yes: three rhythms, 20 s each.
const RHYTHMS = [i => i % 8 < 4, i => i % 20 < 2, i => i % 34 < 17];
both('20 s of hammering costs nothing and calls nobody', chain => {
  // The quickest rhythm calls the head back before it is up there; the slower ones must get the question, or they prove nothing.
  for (const n of [0, 40]) for (const [r, rhythm] of RHYTHMS.entries()) {
    const G = atBell(purseKeep(n), chain), ev = run(G, 1200, i => ({ u: true, throw: rhythm(i) }));
    if (r) assert.ok(of(ev, 'price').length > 0, `rhythm ${r} never reached the bell`);
    assert.deepEqual([G.keep.spent, of(ev, 'encore').length, came(ev), !!G.due], [0, 0, false, false], `rhythm ${r} with ${n}`);
  }
});

both('100 coins with the golden clapper behind him: exactly 20 encores, then credit is asked', chain => {
  const G = atBell(purseKeep(100, { eggs: ['toll', 'clapper'] }), chain);
  ring(G);
  let n = 0, ev;
  for (; n < 30; n++) {
    if (fallen(G)) { put(G, 200, 30); run(G, 1); ev = ring(G); assert.equal(of(ev, 'price').length, 1); if (of(ev, 'price')[0].credit) break; } // every fifth brings the bell down (shatter.js): off, back, ask anew
    ev = ring(G); if (!of(ev, 'encore').length) break;
  }
  assert.equal(n, 20); assert.equal(purse(G.keep), 0); assert.equal(G.keep.spent, 100);
  assert.equal(of(ev, 'price')[0]?.credit, true); assert.ok(!G.due && !came(ev));
});

both('0 coins: one blow asks, only a second calls him; left alone the question goes after 8 s and nobody comes', chain => {
  const G = atBell(purseKeep(0), chain), ev = ring(G);
  assert.equal(of(ev, 'price')[0]?.credit, true); assert.ok(!G.due && !came(ev));
  assert.ok(came(ring(G)), 'the second blow'); assert.ok(G.due); assert.equal(G.keep.spent, 0);
  const H = atBell(purseKeep(0), chain);
  let asked = -1, gone = -1;
  for (let i = 0; i < 1200; i++) { const e = run(H, 1, { u: true, throw: i === 0 }); assert.ok(!came(e)); if (of(e, 'price').length) asked = i; if (asked >= 0 && gone < 0 && !H.tab) gone = i; }
  assert.ok(asked >= 0 && !H.due); assert.ok(Math.abs((gone - asked) / 60 - 8) < .05, `gone after ${(gone - asked) / 60} s`);
  assert.ok(!came(ring(H)), 'after it has gone, one blow only asks again');
});

both('5, 7 and 9 coins: after the encore credit is asked before anybody comes', chain => {
  for (const n of [5, 7, 9]) {
    const G = atBell(purseKeep(n), chain); ring(G); assert.equal(of(ring(G), 'encore').length, 1, `${n}`);
    const ev = ring(G); assert.equal(of(ev, 'price')[0]?.credit, true, `${n}`); assert.ok(!G.due && !came(ev), `${n}: he comes unasked`);
    assert.ok(came(ring(G)), `${n}`); assert.equal(G.keep.spent, 5);
  }
});

both('a coin found while the question of credit stands: asked anew', chain => {
  const G = atBell(purseKeep(4), chain); assert.equal(of(ring(G), 'price')[0]?.credit, true);
  G.keep.coins.push(ALL[4]);
  const ev = ring(G); assert.equal(of(ev, 'price')[0]?.credit, false); assert.equal(of(ev, 'encore').length, 0); assert.equal(G.keep.spent, 0);
  assert.equal(of(ring(G), 'encore').length, 1);
});

both('all 100 coins ever found, spent ones counted: the golden clapper, once and free', chain => {
  assert.equal(ALL.length, 100); assert.equal(tally(keep({ coins: ALL, spent: 60 }), L).coins, 100);
  const G = atBell(purseKeep(100, { spent: 60 }), chain), ev = ring(G);
  assert.equal(of(ev, 'encore')[0]?.gold, true); assert.ok(G.keep.eggs.includes('clapper')); assert.equal(G.keep.spent, 60);
  const next = ring(G); assert.equal(of(next, 'price').length, 1); assert.equal(of(next, 'encore').length, 0);
  const H = atBell(purseKeep(99), chain); assert.equal(of(ring(H), 'encore').length, 0); assert.ok(!H.keep.eggs.includes('clapper'));
});

both('all coins found: the golden clapper also straight after the first blow, in the same visit', chain => {
  const G = atBell(keep({ coins: [...ALL] }), chain), first = ring(G);
  assert.equal(of(first, 'toll').length, 1); assert.equal(of(first, 'encore').length, 0, 'the first blow itself');
  run(G, 600);
  const ev = ring(G); assert.equal(of(ev, 'encore')[0]?.gold, true); assert.equal(G.keep.spent, 0);
});

both('the bailiff beaten: free for good, also with 0 coins', chain => {
  const G = atBell(purseKeep(0, { eggs: ['toll', 'bailiff'] }), chain);
  for (let i = 0; i < 3; i++) { const ev = ring(G); assert.equal(of(ev, 'encore')[0]?.free, true); assert.equal(of(ev, 'price').length, 0); }
  assert.equal(G.keep.spent, 0); assert.ok(!G.due);
});

// The counter.
const counter = (n, eggs = ['toll']) => at(C.x, C.y, keep({ coins: ALL.slice(0, n), eggs }));
const paid = (G, ev) => [G.keep.spent, of(ev, 'settled').length, of(ev, 'short').length];
test('the counter takes 5 once, only while up is held, only from who has them and has rung', () => {
  const go = (G, k = { u: true }, n = 240) => paid(G, run(G, n, k));
  assert.equal(C.x, 565);
  assert.deepEqual(go(counter(7)), [5, 1, 0]);
  assert.deepEqual(go(counter(40)), [5, 1, 0]);
  assert.deepEqual(go(counter(4)), [0, 0, 1], 'short is said once a pressing');
  assert.deepEqual(go(counter(40), {}), [0, 0, 0]);
  assert.deepEqual(go(counter(40, [])), [0, 0, 0], 'no bill before the bell has been rung');
  assert.deepEqual(go(counter(40, ['toll', 'bailiff'])), [0, 0, 0], 'the bill is void');
  assert.deepEqual(go(counter(40, ['toll', 'settled'])), [0, 0, 0]);
  const G = counter(4), ev = run(G, 60, { u: true }); run(G, 30, {}, ev); run(G, 60, { u: true }, ev);
  assert.ok(G.half.short, 'the shutter is down while he holds'); assert.equal(of(ev, 'short').length, 2); run(G, 30); assert.ok(!G.half?.pay && !G.half?.short, 'let go, nothing is left of it');
});
test('nobody pays in passing', () => {
  const G = at(561, C.y, keep({ eggs: ['toll'], coins: ALL.slice(0, 40) })), ev = run(G, 120, { r: true });
  assert.ok(G.p.x > 568); assert.deepEqual(paid(G, ev), [0, 0, 0]);
  // Nor by a tap, by a throw upwards, or running past with up held all the way.
  const tap = counter(40), t = run(tap, 12, { u: true }); run(tap, 60, {}, t); assert.deepEqual(paid(tap, t), [0, 0, 0], 'a tap');
  const up = counter(40), u = run(up, 6, { u: true, throw: true }); run(up, 90, {}, u); assert.deepEqual(paid(up, u), [0, 0, 0], 'a throw upwards');
  const past = at(555, C.y, keep({ eggs: ['toll'], coins: ALL.slice(0, 40) })), p = run(past, 200, { r: true, u: true }); assert.ok(past.p.x > 568); assert.deepEqual(paid(past, p), [0, 0, 0], 'up held in passing');
  const held = counter(40), h = run(held, 24, { u: true }); assert.deepEqual(paid(held, h), [5, 1, 0], 'held');
});
both('he gets there by the turning door, with two low throws, and pays', chain => {
  const F = L.OFFICE, G = at(F.x - 2.5, F.y, keep({ eggs: ['toll'], coins: ALL.slice(0, 12), chain }));
  const ev = run(G, 1, { d: true, throw: true });
  const home = () => { for (let i = 0; i < 300 && G.s.st !== 'home'; i++) run(G, 1, { throw: G.s.st === 'fly' && i % 20 === 19 }, ev); assert.equal(G.s.st, 'home'); };
  run(G, 45, {}, ev); home(); run(G, 10, {}, ev);
  run(G, 1, { d: true, throw: true }, ev); run(G, 30, {}, ev); assert.ok(G.half?.turn, 'the door turns');
  for (let i = 0; i < 100 && G.p.x < 500; i++) run(G, 1, { r: true }, ev);
  assert.ok(of(ev, 'inside').length, `outside at ${G.p.x}`);
  for (let i = 0; i < 200 && Math.abs(G.p.x - C.x) > .4; i++) run(G, 1, { r: G.p.x < C.x, l: G.p.x > C.x }, ev);
  run(G, 30, {}, ev); assert.equal(G.keep.spent, 0);
  run(G, 30, { u: true }, ev); assert.equal(G.keep.spent, 5); assert.ok(G.keep.eggs.includes('settled'));
});

both('ordered from the sinking coffin: asked again, nobody comes, he is not lifted', chain => {
  for (const x of [357.6, 359, 360.5]) for (const w of [0, 6, 12]) {
    const G = atBell(purseKeep(0), chain); ring(G); put(G, x, 22.4); G.p.f = -1; run(G, w);
    let y = G.p.y, asked = 0;
    for (let i = 0; i < 150; i++) { const ev = run(G, 1, { u: i < 20, throw: i === 0 }); assert.ok(!G.due && !came(ev), `${x} ${w}`); asked += of(ev, 'price').length; assert.ok(G.p.y <= y + .01, `${x} ${w}: lifted`); y = G.p.y; }
    if (w < 12) assert.ok(asked > 0, `the head from ${x} ${w} never reached the bell`); // later the coffin has sunk too far
  }
});

both('test mode on or off, a death or a reload while the question stands: nothing paid, nothing left over', chain => {
  for (const n of [0, 40]) {
    const fresh = () => { const G = atBell(purseKeep(n), chain); ring(G); assert.ok(G.tab); return G; };
    const clean = G => { assert.ok(!G.tab && !G.due, 'left over'); assert.equal(G.keep.spent, 0); };
    const asksAnew = G => { const ev = ring(G); assert.equal(of(ev, 'price').length, 1); assert.equal(of(ev, 'encore').length, 0); assert.ok(!came(ev)); assert.equal(G.keep.spent, 0); };
    let G = fresh(); setGod(G, true); clean(G); run(G, 10); setGod(G, false); clean(G); asksAnew(G);
    G = fresh(); setGod(G, true); setGod(G, false); clean(G); asksAnew(G);
    // Paid in the test mode: the real purse does not know of it.
    G = fresh(); const real = G.keep, was = pack(real); setGod(G, true); ring(G); ring(G); ring(G); assert.equal(pack(real), was); setGod(G, false); clean(G); assert.equal(G.keep, real); assert.equal(pack(real), was); asksAnew(G);
    G = fresh(); G.p.dead = .01; run(G, 1); clean(G); run(G, 200); assert.ok(!G.p.dead); clean(G); asksAnew(G);
    G = fresh(); const R = create({ check: 5, keep: unpack(pack(G.keep)) }); R.en = []; R.form.st = 'done'; clean(R); assert.ok(!('tab' in R) && !('due' in R)); asksAnew(R);
  }
});

both('what is paid and found is saved at once', chain => {
  const saved = (G, inp, n) => { let text = null; for (let i = 0; i < n; i++) { step(G, K(inp(i))); text = toSave(G) ?? text; } return unpack(text); };
  let G = atBell(purseKeep(40), chain); ring(G); put(G, ...AT);
  assert.equal(saved(G, i => ({ u: true, throw: i === 60 }), 150)?.spent, 5);
  G = atBell(purseKeep(100), chain); put(G, ...AT);
  assert.ok(saved(G, i => ({ u: true, throw: i === 0 }), 90)?.eggs.includes('clapper'));
  G = counter(12); const k = saved(G, () => ({ u: true }), 30); assert.ok(k?.eggs.includes('settled')); assert.equal(k.spent, 5);
});

test('an old save goes on', () => {
  for (const name of ['save-2a.json', 'save-works.json', null]) {
    const k = name ? unpack(readFileSync(new URL(name, import.meta.url), 'utf8')) : unpack(pack(keep({ check: 5, eggs: ['toll'], coins: ALL.slice(0, 50), spent: 45 })));
    assert.ok(k?.eggs.includes('toll'), String(name));
    const G = create({ area: k.area, check: k.check, keep: k }); run(G, 60); assert.ok(!G.p.dead);
    const H = at(...AT, { ...k, area: 'cemetery', check: 5 }), ev = ring(H);
    assert.equal(of(ev, 'price').length, 1); assert.equal(H.keep.spent, k.spent);
  }
});

test('the bot and the demo never ring twice', () => {
  const quiet = (G, what) => {
    const seen = [];
    for (let i = 0; i < 60 * 420 && G.phase !== 'end'; i++) { step(G, bot(G)); seen.push(...G.ev.map(e => e.type)); assert.ok(!G.tab && !G.due, `${what}: a second blow at tick ${i}, ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`); }
    assert.equal(G.phase, 'end', what);
    for (const t of ['price', 'encore', 'settled']) assert.ok(!seen.includes(t), `${what}: ${t}`);
    return seen;
  };
  for (const chain of [false, true]) {
    assert.equal(quiet(create({ keep: keep({ chain }) }), `from the start ${chain}`).filter(t => t === 'toll').length, 1);
    for (let check = 4; check < CHECK.length; check++) quiet(create({ check, keep: keep({ eggs: ['toll'], coins: [...ALL], chain }) }), `rung before, from ${check} ${chain}`);
  }
});

test('who rings until nothing is left has 0 coins, and the way on needs none', () => {
  const G = atBell(purseKeep(100, { eggs: ['toll', 'clapper'] }), false);
  ring(G); for (let i = 0; i < 30 && purse(G.keep); i++) { if (fallen(G)) { put(G, 200, 30); run(G, 1); ring(G); } ring(G); } // the bell falls on every fifth
  assert.equal(purse(G.keep), 0);
  // All that sells: the box (PRICE), the stall's wares, the bell and the counter (TOLL). No door, gate or step among them.
  assert.deepEqual([PRICE, TOLL.price, ...LEVELS.quarter.WARES.map(w => w.price)], [15, 5, 15, 30]);
  for (const area of ['quarter', 'works']) {
    const H = create({ area, keep: { ...structuredClone(G.keep), area, check: 0 } });
    assert.equal(purse(H.keep), 0);
    for (let i = 0; i < 60 * 600 && H.phase !== 'end'; i++) step(H, bot(H));
    assert.equal(H.phase, 'end', `${area} at ${H.p.x.toFixed(1)},${H.p.y.toFixed(1)}`);
  }
});
