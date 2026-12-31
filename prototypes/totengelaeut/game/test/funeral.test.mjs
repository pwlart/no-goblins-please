// The quarter's funerals: the lone pallbearer on his roof, the hearse that crosses the street twice, the Funeral Detail
// with its Tacker behind shut doors, and the hatch and the folding ruler that an egg switches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, hurt, DT } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { bot, fightCoffin, press } from '../src/sim/bot.js';
import { startAt } from '../src/sim/spot.js';
import { BOOT } from '../src/sim/boot.js';

const { quarter } = LEVELS;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = () => ({}), each) => { const ev = []; for (let i = 0; i < n; i++) { ev.push(...tick(G, inp(i))); each?.(i); } return ev; };
const of = (ev, type) => ev.filter(e => e.type === type);
const put = (G, x, y = 0, f = 1) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, inv: 0, f, ground: true }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); };
// Keys as an unsure player presses them: forth and back, stops, late jumps, throws in every direction.
const dice = seed => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const clumsy = (seed, lean = .5) => { const r = dice(seed); let k = {}; return i => { if (i % 12 === 0) { const a = r(); k = { r: a < lean, l: a > .8, u: r() < .25, d: r() < .2, jump: r() < .2, throw: r() < .3 }; } return k; }; };

// ---- the lone pallbearer

test('the lone pallbearer of the roof is a whole pallbearer and none of the Detail', () => {
  assert.deepEqual(quarter.SPAWN.filter(e => e.k === 'pall'), [{ k: 'pall', x: 196, y: 12.6, range: [184, 196] }]);
  const e = create({ area: 'quarter' }).en.find(e => e.k === 'pall');
  assert.deepEqual([e.w, e.h, e.hp, e.act, e.at, e.hit, e.cd, e.range, !!e.form], [1.6, 2.2, 3, 'walk', 0, 0, 1, [184, 196], false]);
});

test('the lone pallbearer never leaves 184 to 196 in 60 s, wherever the hero goes', () => {
  for (const seed of [1, 2, 3]) {
    const G = create({ area: 'quarter' }), keys = clumsy(seed), r = dice(seed + 99);
    G.en = G.en.filter(e => e.k === 'pall');
    const [e] = G.en; let lo = e.x, hi = e.x, shoves = 0;
    e.hp = 1e9; // beaten he would prove nothing for the rest of the minute
    put(G, 182, 12.6); G.p.inv = 9;
    run(G, 3600, keys, i => {
      assert.equal(G.p.dead, 0, 'a death would bring a new one and prove nothing about this one');
      lo = Math.min(lo, e.x); hi = Math.max(hi, e.x); if (e.act === 'shove') shoves++;
      assert.ok(e.x - e.w >= 184 - 1e-9 && e.x + e.w <= 196 + 1e-9, `at ${e.x} after ${i}`);
      assert.equal(e.y, 12.6);
      // near enough that he is awake: twenty seconds drawing him to the left, then to the right, and now and then anywhere on the roof
      if (i % 30 === 29 || G.p.y < 12) put(G, clamp(r() < .1 ? 180.5 + r() * 25 : e.x + (Math.floor(i / 1200) % 2 ? 1 : -1) * (3 + r() * 6), 180.5, 205.5), 12.6);
      G.p.inv = 9;
    });
    assert.ok(e.live && lo < 187 && hi > 193 && shoves > 0, `he walked from ${lo} to ${hi}`);
  }
});

// ---- the crossings

const crossing = { x: 0, x0: 5, x1: 13, y: 0, warn: 2.4, live: .5 };
const street = (o, keep) => { const G = create({ area: { id: 'street', SOLIDS: [box(-60, 60, -2, 0)], CHECK: [{ x: -4, y: 0 }], CROSSINGS: [crossing], ...o }, ...(keep && { keep }) }); put(G, -2); return G; };
// Over the trigger and then set down in the zone at height y.
const caught = (G, x = 9, y = 0) => { const ev = run(G, 30, () => ({ r: true })); assert.equal(of(ev, 'hooves').length, 1); put(G, x, y); return ev; };

test('the two crossings of the quarter', () => {
  assert.deepEqual(quarter.CROSSINGS, [{ x: 284, x0: 303, x1: 311, y: 8, warn: 2.4, live: .5 }, { x: 318, x0: 330, x1: 338, y: 8, warn: 2.4, live: .5 }]);
  assert.equal(create({ area: 'quarter' }).cross, null);
  const G = create(); assert.ok(!('cross' in G) && !('crossed' in G), 'no new field in the cemetery');
});

test('it warns for 2.4 s and is deadly for .5 s', () => {
  const G = street(), when = {}; let n = 0;
  run(G, 300, () => ({ r: G.p.x < 1 }), () => { for (const e of G.ev) when[e.type] = [n, e.i]; if (G.cross) when.last = n; n++; });
  assert.deepEqual([when.hooves[1], when.cross[1], G.cross], [0, 0, null]);
  assert.ok(Math.abs((when.cross[0] - when.hooves[0]) * DT - 2.4) < 2 * DT, `warning ${(when.cross[0] - when.hooves[0]) * DT}`);
  assert.ok(Math.abs((when.last - when.cross[0]) * DT - .5) < 2 * DT, `deadly ${(when.last - when.cross[0]) * DT}`);
});

test('a runner passes the first crossing untouched and is hit by the second; with a stop of 1.5 s he passes both', () => {
  for (const [stop, hits] of [[0, [1]], [1.5, []]]) {
    const G = create({ area: 'quarter', check: 5 }); G.en = []; put(G, 281, 8);
    let since = 1e9; const got = [], seen = [];
    for (let i = 0; i < 900 && G.p.x < 345; i++) {
      const ev = tick(G, { r: !(since >= .5 && since < .5 + stop) });
      since += DT; for (const e of ev) { if (e.type === 'hooves') since = 0; if (e.type === 'hooves' || e.type === 'cross') seen.push(`${e.type}${e.i}`); if (e.type === 'armour') got.push(G.cross.i); }
    }
    assert.ok(G.p.x >= 345, `he got to ${G.p.x}`);
    assert.deepEqual(got, hits, `stop of ${stop} s`);
    assert.deepEqual(seen.filter(s => s[0] === 'h'), ['hooves0', 'hooves1']);
  }
});

test('it reaches 4 units above the floor, not higher', () => {
  for (const [y, hit] of [[0, true], [3.9, true], [4.05, false], [6, false]]) {
    const G = street({ SOLIDS: [box(-60, 60, -2, 0), ...(y ? [box(7, 11, y - .3, y, 'ledge')] : [])] });
    caught(G, 9, y);
    assert.equal(of(run(G, 200), 'armour').length, hit ? 1 : 0, `at ${y}`);
  }
  for (const [x, hit] of [[4.6, false], [4.8, true], [13.2, true], [13.4, false]]) { const G = street(); caught(G, x); assert.equal(of(run(G, 200), 'armour').length, hit ? 1 : 0, `at x ${x}`); }
});

test('it comes once per life, only when he passes its place going right', () => {
  const G = street(), back = i => ({ r: i % 100 < 50, l: i % 100 >= 50 });
  assert.equal(of(run(G, 900, back), 'hooves').length, 1);
  G.p.armour = 0; G.p.inv = 0; hurt(G, 1);
  const ev = run(G, 200);
  assert.deepEqual([of(ev, 'respawn').length, G.cross, G.p.x], [1, null, -4]);
  assert.equal(of(run(G, 90, () => ({ r: true })), 'hooves').length, 1, 'again in the next life');
  // Begun or set down beyond it, it waits until he has been on the near side again.
  const H = street(); put(H, 3);
  assert.equal(of(run(H, 30, () => ({ r: true })), 'hooves').length, 0);
  assert.equal(of(run(H, 90, () => ({ l: true })), 'hooves').length, 0);
  assert.equal(of(run(H, 90, () => ({ r: true })), 'hooves').length, 1);
  // The checkpoint stands on the very place of the first crossing.
  const Q = create({ area: 'quarter', check: 5 }); Q.en = [];
  assert.equal(of(run(Q, 90), 'hooves').length, 0);
  assert.deepEqual(of(run(Q, 30, () => ({ r: true })), 'hooves').map(e => e.i), [0]);
});

test('a hearse hurts once, passes the dead and leaves nothing behind after a respawn', () => {
  // armour: one blow, though it stays for half a second
  const A = street(); caught(A);
  let ev = run(A, 200);
  assert.deepEqual([of(ev, 'armour').length, of(ev, 'die').length], [1, 0]);
  // no armour: one death, nothing on the way back
  const B = street(); caught(B); B.p.armour = 0;
  ev = run(B, 400);
  assert.deepEqual([of(ev, 'die').length, of(ev, 'respawn').length, of(ev, 'armour').length, B.deaths, B.cross, B.p.armour], [1, 1, 0, 1, null, 1]);
  // dead before it arrives: nothing
  const C = street(); caught(C); C.p.armour = 0; hurt(C, 1);
  ev = run(C, 400);
  assert.deepEqual([of(ev, 'die').length, of(ev, 'armour').length, C.deaths, C.cross], [0, 0, 1, null]);
  // back from the dead while it is still under way
  const D = street(); caught(D); run(D, 110); D.p.dead = DT / 2;
  const back = tick(D);
  assert.deepEqual([of(back, 'respawn').length, D.cross, D.crossed], [1, null, [1]], 'gone with the new life, not by running out');
  ev = run(D, 200);
  assert.deepEqual([of(ev, 'armour').length, D.cross, D.p.armour], [0, null, 1]);
});

test('a hearse knocks him off the chain once, hanging or standing on his skull', () => {
  // hanging under a high ring, or standing on his skull at a low one
  for (const onSkull of [false, true]) {
    const ring = { id: 'a', x: 9, y: onSkull ? 3 : 6 }, y = onSkull ? ring.y + .28 : 2;
    const G = street({ SOLIDS: [box(-60, 60, -12, -10), box(-60, 3, -2, 0)], RINGS: [ring] }, { ...newKeep(), chain: true });
    caught(G, 9, y);
    Object.assign(G.p, { ground: onSkull, hang: !onSkull, onSkull });
    Object.assign(G.s, { st: 'bite', ring, x: 9, y: ring.y, vx: 0, vy: 0, len: 4, free: onSkull, rise: 0, top: 0, fresh: true, held: true });
    G.p.tHeld = true; // the button stays down from the throw: no new press, so the head stays with either grip
    const ev = run(G, 175, () => ({ throw: true }));
    assert.deepEqual([of(ev, 'armour').length, of(ev, 'die').length, G.p.armour, G.p.hang, G.p.onSkull, G.s.st !== 'bite'], [1, 0, 0, false, false, true], onSkull ? 'on the skull' : `hanging at ${y}`);
  }
});

test('unsure play across both streets: never two blows from one hearse, never one on the way back', () => {
  let blows = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const G = create({ area: 'quarter', check: 5 }), keys = clumsy(seed, .66), hit = new Set(); G.en = [];
    for (let i = 0; i < 2400; i++) {
      for (const e of tick(G, keys(i))) {
        if (e.type === 'respawn') { hit.clear(); G.en = []; assert.equal(G.cross, null); }
        if (e.type !== 'armour' && e.type !== 'die' || !G.cross) continue;
        assert.ok(!hit.has(G.cross.i), `seed ${seed}: twice from hearse ${G.cross.i}`); hit.add(G.cross.i); blows++;
      }
    }
  }
  assert.ok(blows > 5, `${blows}`);
});

// ---- the Funeral Detail

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Set down before the yard, from the first checkpoint on, so that all who live in the quarter are there.
function yard(x = 449) { const G = create({ area: 'quarter' }); put(G, x, 8); return G; }
const open = (G, ev = run(G, 30, () => ({ r: true }))) => { assert.equal(G.form.st, 'enter'); return ev; };
const bearers = G => [G.en.find(e => e.k === 'pall' && e.form), G.en.find(e => e.k === 'tacker' && e.form)];

test('the yard of the Detail stands as the tables say', () => {
  assert.deepEqual([quarter.FORM, quarter.MARKS.arena, quarter.MARKS.procession], [{ who: 'detail', trigger: 450, y: 8 }, { x0: 446, x1: 474 }, { x: 472, y: 8 }]);
  assert.deepEqual(quarter.DOORS.yard.map(d => [d.x0, d.x1, d.y0, d.y1]), [[445, 446, 8, 17], [474, 475, 8, 17]]);
});

test('the Detail starts at x 450, shuts both doors and leaves the lone pallbearer alone', () => {
  const G = yard(449.8), lone = G.en.find(e => e.k === 'pall'), was = { ...lone };
  assert.equal(of(run(G, 3), 'formation').length, 0);
  assert.ok(G.yard.every(d => d.off));
  const n = G.en.length; let at;
  const ev = run(G, 30, () => ({ r: true }), () => { if (G.ev.some(e => e.type === 'formation')) at = G.p.x; });
  assert.ok(at >= 450 && at < 450.2, `${at}`);
  assert.deepEqual([of(ev, 'formation').map(e => e.st), of(ev, 'gate').map(e => [e.x, e.open]), G.yard.map(d => d.off)], [['enter'], [[446, false]], [false, false]]);
  assert.equal(G.en.length, n + 2, 'a pallbearer and a Tacker, nothing else');
  const [pall, tk] = bearers(G);
  assert.deepEqual([G.en.indexOf(pall), G.en.indexOf(tk)], [n, n + 1], 'pushed, so the places in the list stay');
  assert.deepEqual([pall.hp, pall.act, pall.y, tk.y, tk.x], [3, 'enter', 8, 8, 473.5]);
  assert.deepEqual({ ...lone }, was);
  for (let i = 0; i < 200 && G.form.st === 'enter'; i++) { G.p.inv = 9; tick(G); }
  assert.equal(G.form.st, 'fight');
  assert.ok(Math.abs(pall.x - 466) < .4, `the bearer stands at ${pall.x}`);
});

test('the doors hold him in', () => {
  for (const [keys, x] of [[{ l: true }, 446.3], [{ r: true }, 473.7]]) {
    const G = yard(); open(G); G.p.god = true;
    run(G, 600, i => ({ ...keys, jump: i % 50 < 20 }), () => { G.p.inv = 9; });
    assert.ok(Math.abs(G.p.x - x) < .05, `${G.p.x}`);
  }
});

test('the Tacker stays 3 behind his pallbearer, inside the doors, and holds his fire while they march in', () => {
  for (const seed of [1, 2, 3, 4]) {
    const G = yard(), keys = clumsy(seed); open(G);
    const [pall, tk] = bearers(G); let shots = 0, turned = new Set();
    for (let i = 0; i < 1800 && pall.live && tk.live; i++) {
      G.p.inv = 9;
      const ev = tick(G, keys(i)); shots += of(ev, 'tack').length; turned.add(pall.d);
      if (i < 100) assert.equal(of(ev, 'tackwind').length, 0, `aimed after ${i}`);
      if (pall.live && tk.live && !(tk.stun > 0) && !tk.push) assert.ok(Math.abs(tk.x - clamp(pall.x - pall.d * 3, 446.5, 473.5)) < 1e-9, `Tacker ${tk.x}, bearer ${pall.x} facing ${pall.d}`);
      assert.ok(tk.x >= 446.5 - 1e-9 && tk.x <= 473.5 + 1e-9 && pall.x >= 447.6 - 1e-9 && pall.x <= 472.4 + 1e-9);
      for (const n of G.nails) assert.equal(G.en[n.of], tk);
    }
    assert.ok(shots > 0, `seed ${seed}`);
  }
});

test('stunned or shoved, the Tacker takes his place again only with the way clear: never onto the hero or through him', () => {
  const knocks = [['stun', e => { e.stun = BOOT.stun; }], ['shove', e => { e.push = { v: .01, t: .3 }; }]];
  // where the hero stands, measured from the new place towards the bearer
  const spots = [['on the new place', 0], ['halfway there', -3], ['right beside it', 1]];
  for (const [how, knock] of knocks) for (const d of [-1, 1]) for (const [where, off] of spots) {
    const G = yard(), name = `${how}, bearer facing ${d}, hero ${where}`; open(G);
    for (let i = 0; i < 200 && G.form.st === 'enter'; i++) { G.p.inv = 9; tick(G); }
    const [pall, tk] = bearers(G), from = 460 - d * 3;
    // the bearer stands still, his man in his place behind him and not aiming
    Object.assign(pall, { x: 460, d, act: 'rest', at: -99 }); Object.assign(tk, { x: from, act: 'watch', at: -99 });
    put(G, 450, 8); tick(G); knock(tk); tick(G);
    // while he is out of it the bearer gets 6 further, so there is a long step to a new place
    const to = 460 + d * 3; pall.x = to + d * 3;
    put(G, to + d * off, 8); G.p.armour = 0;
    const ev = run(G, 120);
    assert.deepEqual([tk.stun > 0, !!tk.push, of(ev, 'die').length, G.p.dead], [false, false, 0, 0], name);
    assert.ok(Math.abs(tk.x - from) < .1, `${name}: the Tacker went to ${tk.x}`);
    put(G, 450, 8); tick(G);
    assert.equal(tk.x, to, `${name}: with the way clear he is back in his place`);
  }
});

test('the doors open after the last of the Detail, in either order; the lone pallbearer lives on', () => {
  for (const first of [0, 1]) {
    const G = yard(); open(G); run(G, 200, () => ({}), () => { G.p.inv = 9; });
    const who = bearers(G);
    who[first].live = false;
    const ev = run(G, 30, () => ({}), () => { G.p.inv = 9; });
    assert.deepEqual([G.form.st, of(ev, 'formation').length, G.yard.map(d => d.off)], ['fight', 0, [false, false]]);
    const x = who[1].x;
    who[1 - first].live = false;
    const end = tick(G);
    assert.deepEqual([G.form.st, of(end, 'formation').map(e => e.st), of(end, 'gate').map(e => e.open), G.yard.map(d => d.off)], ['done', ['done'], [true], [true, true]]);
    if (first === 0) assert.equal(who[1].x, x, 'without his bearer the Tacker stands where he stood');
    assert.ok(G.en.find(e => e.k === 'pall' && !e.form).live);
    assert.equal(of(run(G, 200, () => ({ l: true })), 'formation').length, 0, 'it does not come again');
  }
});

test('the Detail can be beaten: throw over the coffin, jump the nails on the spot, untouched', () => {
  for (const x of [440, 441.3, 442.6]) {
    const G = create({ area: 'quarter' }); put(G, x, 8); G.en = [];
    let jump = 0, hits = 0, t = 0;
    for (; t < 3600 && !G.p.dead && G.form.st !== 'done'; t++) {
      const p = G.p, [pall, tk] = bearers(G);
      let k = !pall || pall.act === 'enter' ? { r: !pall } : pall.live ? fightCoffin(G, pall) : G.s.st !== 'home' ? { throw: G.s.idle > .8 && !p.tHeld }
        : press(G, Math.abs(tk.x - p.x) > 7 ? { go: Math.sign(tk.x - p.x) } : { shoot: 'flat', face: Math.sign(tk.x - p.x) });
      if (p.ground && jump <= 0 && G.nails?.some(n => (p.x - n.x) * n.d > 0 && Math.abs(n.x - p.x) < 3.7)) jump = 22;
      if (jump-- > 0) k = { jump: true, throw: k.throw && G.s.st === 'fly' };
      hits += of(tick(G, k), 'armour').length;
    }
    assert.deepEqual([G.form.st, hits, G.yard.every(d => d.off)], ['done', 0, true], `from ${x}, after ${t * DT} s`);
  }
});

test('a death in the yard opens the doors and the Detail waits again, with no nail left', () => {
  const G = yard(); open(G); run(G, 320, () => ({}), () => { G.p.inv = 9; });
  G.nails.push({ x: 460, y: 9.3, d: -1, go: 0 }); G.p.armour = 0; G.p.inv = 0; hurt(G, 1);
  const ev = run(G, 200);
  assert.deepEqual([of(ev, 'respawn').length, of(ev, 'gate').map(e => e.open), G.form.st, G.yard.map(d => d.off), G.nails, G.en.filter(e => e.form), G.p.x], [1, [true], 'wait', [true, true], [], [], 400]);
  put(G, 449, 8); open(G);
  assert.equal(G.en.filter(e => e.form && e.live).length, 2);
});

test('beyond the yard the Detail counts as done', () => {
  for (const G of [create({ area: 'quarter', check: 8 }), startAt({ x: 480, y: 8 }, 'quarter', newKeep())]) {
    assert.equal(G.form.st, 'done');
    put(G, 476, 8);
    assert.equal(of(run(G, 400, () => ({ l: true })), 'formation').length, 0);
    assert.ok(G.p.x < 450 && G.yard.every(d => d.off));
  }
  assert.equal(create({ area: 'quarter', check: 7 }).form.st, 'wait');
});

test('the bearer of the coffin is the one the procession and the bot go by, not a lone one', () => {
  const level = { id: 'two', SOLIDS: [box(-60, 90, -2, 0)], CHECK: [{ x: 0, y: 0 }], SPAWN: [{ k: 'pall', x: 6, y: 0, range: [2, 12] }], FORM: { trigger: 30, y: 0 }, MARKS: { arena: { x0: 20, x1: 60 }, procession: { x: 50, y: 0 } } };
  const G = create({ area: level }); put(G, 31);
  run(G, 200, () => ({}), () => { G.p.inv = 9; });
  const lone = G.en[0], bearer = G.en.find(e => e.k === 'pall' && e.form), candle = G.en.find(e => e.ride);
  assert.ok(lone.x < 13, `the lone one stays in his range: ${lone.x}`);
  assert.deepEqual([candle.x, candle.y], [bearer.x, bearer.y + bearer.h]);
  for (const e of G.en) if (e.escort !== undefined && !e.st) assert.ok(Math.abs(e.x - bearer.x) < 6, `beetle at ${e.x}`);
  G.en = [lone, bearer]; G.form.st = 'fight'; put(G, 30); bearer.x = 42; bearer.act = 'walk'; lone.x = 8;
  const k = bot(G);
  assert.deepEqual([k.l, k.r], [false, true]);
});

// ---- solids that an egg switches

test('the hatch is gone once found, the folding ruler is there only from then on', () => {
  const find = (G, door) => G.solids.find(s => s.door === door || s.grows === door);
  const G = create({ area: 'quarter' });
  assert.deepEqual([!!find(G, 'hatch').off, find(G, 'ruler').off], [false, true]);
  const H = create({ area: 'quarter', keep: { ...newKeep(), eggs: ['hatch', 'ruler'] } });
  assert.deepEqual([find(H, 'hatch').off, find(H, 'ruler').off], [true, false]);
  // the head thrown at the spot, standing on the hatch: it goes in the same tick and he drops into the cellar
  put(G, 89.5, 0); G.en = []; run(G, 30);
  assert.equal(G.p.y, 0);
  Object.assign(G.s, { st: 'fly', x: 98.2, y: .3, vx: 3, vy: 0, idle: 0 });
  assert.equal(of(tick(G), 'egg').length, 1);
  assert.equal(find(G, 'hatch').off, true);
  run(G, 90);
  assert.ok(G.p.y <= -2 && G.p.ground, `${G.p.y}`); // the step under the hatch is the way back up
  // the ruler: nothing to stand on before, a step after, and it stays over a death
  const R = create({ area: 'quarter' }); R.en = []; put(R, 434, 10.2); run(R, 40);
  assert.equal(R.p.y, 8);
  Object.assign(R.s, { st: 'fly', x: 431, y: 11.6, vx: 0, vy: 3, idle: 0 }); tick(R);
  assert.equal(find(R, 'ruler').off, false);
  put(R, 434, 10.2); run(R, 40);
  assert.equal(R.p.y, 10.2);
  R.p.armour = 0; R.p.inv = 0; hurt(R, 1); run(R, 200);
  assert.equal(find(R, 'ruler').off, false);
});

// ---- a stunned Tacker

test('stunned or shoved in his warning, the Tacker warns anew for the full .7 s', () => {
  for (const [how, knock] of [['stun', e => { e.stun = BOOT.stun; }], ['shove', e => { e.push = { v: .5, t: .3 }; }]]) {
    const G = create({ area: { id: 'hall', SOLIDS: [box(-60, 60, -2, 0)], CHECK: [{ x: -30, y: 0 }], SPAWN: [{ k: 'tacker', x: 8, y: 0 }] } }); put(G, 0);
    const [e] = G.en;
    for (let i = 0; i < 200 && !(e.act === 'wind' && e.at > .6); i++) { G.p.inv = 9; tick(G); }
    assert.equal(e.act, 'wind');
    knock(e);
    let woke, warned, shot;
    for (let i = 0; i < 300 && shot === undefined; i++) {
      G.p.inv = 9; const ev = tick(G);
      if (woke === undefined && !(e.stun > 0) && !e.push) woke = i;
      if (of(ev, 'tackwind').length) warned = i;
      if (of(ev, 'tack').length) shot = i;
    }
    assert.ok(warned !== undefined && woke !== undefined, `${how}: a new warning`);
    assert.ok((shot - warned) * DT >= .7 - 1e-9 && (shot - woke) * DT >= .7 - 1e-9, `${how}: warned ${(shot - warned) * DT} s before the shot`);
  }
});
