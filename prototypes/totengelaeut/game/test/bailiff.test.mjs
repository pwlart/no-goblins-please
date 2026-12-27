// The bailiff (package N3): the fight as a late hand and as naive ones play it, what he may never take, what he announces, the bars and
// the head at every place, his end in each of his acts, and wild keys. Contains the answers to his three rounds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, enter, standing, DT } from '../src/sim/sim.js';
import { newKeep, pack, unpack, stamp, toSave } from '../src/sim/keep.js';
import { setGod, startAt } from '../src/sim/spot.js';
import { moveOn } from '../src/areas.js';
import { DUE, summonBailiff } from '../src/sim/bailiff.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { A, BACK, BELL, FOOT, K, NAIVE, side, tick, put, dice, top, fight, play, keys, cell } from './bailiff-hand.mjs';

const L = LEVELS.cemetery, BARS = L.SOLIDS.filter(s => s.due), of = (ev, type) => ev.filter(e => e.type === type);
const run = (G, n, inp = () => K()) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); return ev; };
const open = G => G.solids.filter(s => s.due).every(s => s.off), inside = (b, s, e = .001) => b.x + b.w > s.x0 + e && b.x - b.w < s.x1 - e && b.y + b.h > s.y0 + e && b.y < s.y1 - e;
const buried = (G, b) => G.solids.some(s => !s.off && s.kind !== 'ledge' && s.kind !== 'void' && inside(b, s));
const last = keep => pack({ ...keep, t: 0 }); // all that lasts, but for the clock
// In the middle of each of his acts, as the fight brings it about.
const ACTS = {
  come: {}, walk: { x: 345 }, mark: { from: 340, x: 340, mark: 344 }, stuck: { x: 344 }, warm: { hp: 2, x: 330.5 }, pull: { hp: 2, x: 330.5 }, breath: { hp: 1, x: 341 },
  shout: { hp: 1, x: 341, wave: 1 }, open: { why: 'stamp', x: 344 }, hurt: { hp: 2, x: 344 }, rest: { x: 344 }, won: { st: 'won', act: 'hurt', hp: 0 }, lost: { st: 'lost', act: 'stuck', seals: 3 },
};
const during = (act, o) => { const G = fight({ x: 350, ...o }); Object.assign(G.due, { act, at: .1, ...ACTS[act] }); tick(G, K()); return G; };
const gone = (G, what) => { assert.ok(!G.due, `${what}: he is still there`); assert.ok(open(G), `${what}: the bars are shut`); };

// ---- 1, 2: the hand and those who have not understood him

for (const chain of [false, true]) for (const [late, won, clean] of [[0, 20, 19], [24, 19, 0], [40, 18, 0]]) test(`the hand, ${late} late, ${chain ? 'with' : 'without'} the chain`, () => {
  const c = cell(20, late, { chain }); assert.ok(c.won >= won, `won ${c.won} of 20`); assert.ok(c.untouched >= clean, `untouched ${c.untouched} of 20`);
});

test('six naive players win nothing; who stands still has lost after about 15 s', () => {
  for (const [name, way] of Object.entries(NAIVE)) for (let seed = 1; seed <= 6; seed++) {
    const r = play(fight(), { seed, way, secs: 90 }); assert.ok(!r.won, `${name} wins`); assert.equal(r.end, 'back', name); assert.ok(r.secs <= 75, `${name}: held for ${r.secs} s`);
    if (name === 'stands still') assert.ok(r.secs > 12 && r.secs < 18, `${r.secs} s`);
  }
});

test('nobody is held for more than 75 s: the sum of the longest there is, and the test mode', () => {
  const { stamp: s, magnet: m, call: c, open: o, hurt, walk, shift } = DUE, fast = walk * 1.7;
  const rounds = 1.6 + s.mark + s.stuck + o.stamp + hurt + (A.x1 - 1 - A.x0 - 2.4) / fast + m.warm + m.pull + o.magnet + hurt + (A.x1 - 1 - A.call) / fast + c.breath + Math.max(o.call, (A.x1 - A.x0) / c.wave, c.after);
  assert.ok(shift + rounds <= 75, `${shift + rounds}`);
  // stands about until his time is nearly up, then hits him once or twice at the very end of what is open, and stops
  for (const [from, stop] of [[0, 3], [shift - 3, 2], [shift - 3, 1], [shift - 1, 0]]) {
    const G = top(); setGod(G, true); summonBailiff(G); let shut = 0;
    const r = play(G, { secs: 90, way: (G, b, plan) => { const d = G.due; plan.on ||= d.age >= from && d.hp > stop; return !plan.on || d.hp <= stop || d.act === 'open' && d.at < o[d.why] - 1 ? K() : keys(G, b); }, each: G => { if (!open(G)) shut += DT; } });
    assert.ok(!G.due && r.end, `from ${from}`); assert.ok(shut <= 75, `from ${from}: shut for ${shut} s`); assert.equal(open(G), true);
    assert.equal(G.own.eggs.includes('bailiff'), false);
  }
});

test('a coin chokes the magnet from the first turn of the crank, not before', () => {
  for (const [act, why] of [['warm', 'magnet'], ['pull', 'magnet'], ['rest', undefined], ['stuck', undefined]]) {
    const G = during(act), b = G.due; Object.assign(b.coins[0], { st: 'go', at: b.x + 1, v: -DUE.magnet.coin, t: 1.5 }); run(G, 8);
    assert.equal(b.act === 'open' ? b.why : undefined, why, act);
  }
});

test('the magnet reaches whoever stands about at the far end', () => {
  const G = during('pull', { x: A.x1 - 9 }); G.due.at = 0; assert.equal(of(run(G, Math.ceil(DUE.magnet.pull / DT)), 'seal').length, 1);
});

// ---- 3: nothing that lasts

test('twenty defeats with armour 0, 1, 2 take nothing', () => {
  const ways = Object.values(NAIVE), coins = L.COINS.slice(0, 3).map(c => c.id);
  for (let i = 0; i < 20; i++) {
    const armour = i % 3, G = top({ x: A.x0 + .6 + dice(i)() * 27, armour, chain: i % 2 > 0, keep: { coins, eggs: ['toll', 'cock'], perks: armour > 1 ? ['gold', 'peg'] : ['peg'] } }), was = last(G.keep);
    assert.equal(G.p.armour, armour); summonBailiff(G); const r = play(G, { seed: i + 1, way: ways[i % 6], secs: 90 }); run(G, 30);
    assert.equal(r.end, 'back', `${i}`); assert.equal(last(G.keep), was, `${i}`); assert.equal(G.p.armour, armour); assert.equal(G.deaths, 0); gone(G, i);
    assert.equal(G.s.st, 'home'); assert.equal(G.p.y, A.y); assert.ok(Math.abs(G.p.x - BACK) < .01); assert.equal(G.boot.st, 'on');
  }
});

// ---- 4: everything is announced

test('every blow is announced for at least .6 s', () => {
  const least = {}; let blows = 0;
  for (let seed = 1; seed <= 24; seed++) {
    let told = null, n0 = 0; const hp = 3 - seed % 3, G = fight({ x: A.x0 + 1 + dice(seed)() * 26 }); G.due.hp = hp;
    play(G, { seed, secs: 25, way: seed % 2 ? NAIVE['runs, jumps, throws anything'] : NAIVE['stands still'], each: (G, ev, n) => {
      for (const e of ev) if (e.type === 'tool') { told = e.k; n0 = n; } else if (e.type === 'seal') { const s = (n - n0) * DT; least[told] = Math.min(least[told] ?? 99, s); blows++; }
    } });
  }
  assert.deepEqual(Object.keys(least).sort(), ['call', 'magnet', 'stamp']); assert.ok(blows > 24);
  for (const [k, s] of Object.entries(least)) assert.ok(s >= .6, `${k}: ${s}`);
  assert.ok(Math.min(DUE.stamp.mark, DUE.magnet.warm, DUE.call.breath) >= .6);
});

test('the stamp hits on the cross and nowhere else, from however far he leaps', () => {
  for (const from of [331, 336, 341, 345.8, 355]) for (const [d, hit] of [[-1.5, 0], [-1.4, 1], [0, 1], [1.4, 1], [1.5, 0]]) {
    const G = fight(); put(G, 350 + d, A.y); Object.assign(G.due, { act: 'mark', at: 0, x: from, from, mark: 350 });
    assert.equal(of(run(G, 62), 'seal').length, hit, `from ${from}, ${d} beside it`);
  }
});

test('on his way to the magnet he shoves nobody, and the bell can be reached past him while he breathes in', () => {
  for (const x of [333, 336, 339, 342]) { const G = put(fight(), x, A.y); Object.assign(G.due, { act: 'walk', at: 0, x: 330.5, hp: 2 }); while (G.due.act === 'walk') tick(G, K()); assert.equal(G.p.x, x); assert.ok(G.due.x > 353); }
  const G = put(fight(), 336, A.y); Object.assign(G.due, { act: 'breath', at: 0, x: 341, hp: 1 }); run(G, 90, () => side(1)); assert.equal(G.due.act, 'breath'); assert.ok(G.p.x > 343, `${G.p.x}`);
});

test('a head rolls through under his leap, and comes back off him on the ground', () => {
  const at = act => { const G = put(fight(), 353, A.y); Object.assign(G.due, act); Object.assign(G.s, { st: 'fly', x: 346, y: A.y + .3, vx: -3, vy: 0, idle: 0, low: true }); return of(run(G, 12), 'block').length; };
  assert.equal(at({ act: 'mark', at: .6, x: 343, from: 341, mark: 349 }), 0); assert.equal(at({ act: 'rest', at: 0, x: 344.8 }), 1);
});

// ---- 5: the bars, and the head wherever it is

// Two real blows: the first asks, the second orders.
function order(G) {
  const blow = () => { const ev = run(G, 60); ev.push(...run(G, 45, i => K({ u: true, throw: i === 0 }))); return ev; }, back = () => { run(G, 60, i => K({ throw: i === 0 })); };
  put(G, FOOT, A.y); const a = blow(); back(); assert.ok(of(a, 'price').length, 'the board does not ask'); assert.ok(!G.due); const b = blow(); assert.ok(of(b, 'bailiff').length, 'he does not come'); return b;
}
test('ordered by two real blows, beaten by the hand, and saved in the very tick he is beaten', () => {
  for (const chain of [false, true]) {
    const G = top({ chain }); order(G); assert.ok(!open(G)); let text = null, at = null;
    const r = play(G, { each: (G, ev) => { if (of(ev, 'bailiff').some(e => e.st === 'won')) { at = true; text = toSave(G); assert.ok(open(G), 'the bars'); } } });
    assert.ok(r.won && at); const k = unpack(text); assert.ok(k?.eggs.includes('bailiff')); assert.equal(k.spent, 0); assert.ok(!text.includes('due')); gone(G, 'won');
  }
});

test('a bar comes up where he stands, on a coffin, or in the air at the edge: he is free, or nobody comes', () => {
  let came = 0, not = 0;
  for (let x = 322.6; x <= 361; x += .2) for (const up of [0, .4, 1.4, 2.6]) for (const v of [-6, 0, 6]) {
    if (up && (x > 332 && x < 352)) continue;
    const G = top(), lift = G.lifts.find(l => x > l.x0 && x < l.x1); if (lift?.ride) Object.assign(lift, { y0: A.y - .5, y1: A.y, st: 'top' });
    put(G, x, A.y + up); Object.assign(G.p, { vx: v, ground: !up, on: up ? null : lift ?? null }); if (buried(G, G.p)) continue;
    G.tab = { t: 5, wait: 0, credit: true }; Object.assign(G.s, { st: 'fly', x: BELL.x, y: BELL.y - 1, vx: 0, vy: 3, idle: .3, sure: true }); tick(G, K());
    if (!G.due) { not++; assert.ok(open(G)); continue; }
    came++; const at = `x ${x.toFixed(1)}, ${up} up, ${v}`; assert.ok(!buried(G, G.p), at);
    // away from the bar at once; where the bailiff has climbed over beside him, as soon as he has walked off
    const d = x < 342 ? 1 : -1, from = G.p.x; for (const [n, way] of [[Math.abs(G.p.x - G.due.x) < 1.5 ? 170 : 1, 0], [60, d]]) for (let i = 0; i < n; i++) { tick(G, side(way)); assert.ok(!buried(G, G.p) && G.p.y >= A.y && G.p.x > A.x0 && G.p.x < A.x1, at); }
    assert.ok((G.p.x - from) * d > 3, `${at}: stuck at ${G.p.x}`);
  }
  assert.ok(came > 100 && not > 40, `${came}, ${not}`);
});

test('the head where a bar comes up, outside the bars, on its way home or biting: he gets it again', () => {
  const back = (G, what) => { let i = 0; for (; G.s.st !== 'home' && i < 300; i++) tick(G, K({ throw: i > 30 && G.s.st !== 'back' && i % 20 === 0 })); assert.equal(G.s.st, 'home', what); assert.ok(i < 180, `${what}: after ${i} ticks`); };
  for (const p of [329, 342, 356]) for (const x of [320, 327.4, 327.8, 328.2, 342, 356.2, 356.7, 357.1, 359]) for (const y of [22.7, 26, 31.9, 34]) for (const v of [-13, 0, 13]) for (const st of ['fly', 'back']) {
    const G = put(top(), p, A.y); Object.assign(G.s, { st, x, y, vx: v, vy: 0, idle: 0 }); summonBailiff(G); back(G, `${st} at ${x}, ${y}, ${v}, he at ${p}`); assert.ok(!buried(G, G.p));
  }
  // No ring is within reach up there. If there were one, inside or outside: a second press, a seal and the end of the fight free the head.
  for (const x of [324, 330, 350]) for (const free of ['press', 'seal', 'end']) {
    const G = put(top({ chain: true }), Math.max(329, x), A.y), ring = { id: 'try', x, y: 26 }; G.rings = [ring]; summonBailiff(G); Object.assign(G.s, { st: 'fly', x, y: 26, vx: 0, vy: 0, idle: 0, held: true }); tick(G, K()); assert.equal(G.s.st, 'bite');
    if (free !== 'press') { Object.assign(G.due, { act: 'mark', at: DUE.stamp.mark - .001, from: G.p.x, x: G.p.x, mark: G.p.x, seals: free === 'end' ? 2 : 0 }); assert.equal(of(tick(G, K()), 'seal').length, 1); G.rings = []; }
    back(G, `${free} at ${x}`);
  }
});

test('no ring is in reach of the top: a throw there never bites', () => {
  for (const r of L.RINGS) assert.ok(r.x < A.x0 - 20 || r.x > A.x1 + 20 || r.y < A.y - 20, `${r.id}`);
});

// ---- 6: an end in each of his acts

test('death, test mode on and off, another area and a new start in each of his acts: gone, open, and nothing in the save', () => {
  for (const act of Object.keys(ACTS)) {
    let G = during(act), was = last(G.keep); assert.ok(G.due, act);
    setGod(G, true); assert.ok(!G.due, act); tick(G, K()); gone(G, `${act}, mode on`); summonBailiff(G); Object.assign(G.due, { act, at: .1, ...ACTS[act] }); tick(G, K()); setGod(G, false); gone(G, `${act}, mode off`); tick(G, K()); gone(G, act); assert.equal(last(G.keep), was, act);
    G = during(act); was = last(G.keep); G.p.dead = .05; tick(G, K()); gone(G, `${act}, dead`); run(G, 10); assert.ok(!G.p.dead); gone(G, `${act}, a new life`); assert.equal(last(G.keep), was);
    G = during(act); const text = pack(stamp(G)); assert.ok(!/due|seal/.test(text), act); const k = unpack(text), H = create({ area: k.area, check: k.check, keep: k }); tick(H, K()); gone(H, `${act}, loaded`); assert.ok(!k.eggs.includes('bailiff'));
    for (const area of ['quarter', 'works']) { const M = moveOn(during(act), area); tick(M, K()); assert.ok(!M.due && !M.keep.eggs.includes('bailiff'), `${act} to ${area}`); const T = create({ area, keep: undefined }); assert.ok(!T.due); }
    const S = startAt({ x: 344, y: A.y }); tick(S, K()); gone(S, 'a start by address');
  }
});

test('saving and a pause in each of his acts change nothing', () => {
  for (const act of Object.keys(ACTS)) {
    const G = during(act), H = during(act), way = i => K({ l: i % 50 < 20, r: i % 70 > 50, jump: i % 33 < 9, throw: i % 21 === 0 });
    const was = JSON.stringify(G); stamp(G); G.ev.push({ type: 'encore' }); assert.ok(!/due/.test(toSave(G))); G.ev.pop(); standing(G); assert.equal(JSON.stringify(G), was, act);
    run(G, 200, way); run(H, 200, way); assert.equal(JSON.stringify(G), JSON.stringify(H), act);
  }
});

test('beaten in the test mode he is not beaten', () => {
  const G = top(); setGod(G, true); summonBailiff(G); const r = play(G, { each: (G, ev) => assert.equal(toSave(G), null) }); assert.ok(r.won); assert.equal(r.seals, 0); setGod(G, false); assert.ok(!G.keep.eggs.includes('bailiff')); gone(G, 'off');
});

// ---- 7: wild keys

test('two hundred wild fights: neither falls, goes through the bars or stands in the bell or in a wall', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = dice(seed), G = fight({ x: A.x0 + .4 + r() * 27.5, chain: seed % 2 > 0 }), hold = 1 + Math.floor(r() * 25); let k = K(); G.due.hp = 1 + seed % 3; G.due.act = seed % 4 ? 'walk' : 'come';
    for (let i = 0; i < 480 && G.due?.st === 'fight'; i++) {
      if (i % hold === 0) k = K({ l: r() < .35, r: r() < .35, u: r() < .3, d: r() < .2, jump: r() < .5, throw: r() < .4 });
      tick(G, k); const p = G.p, b = G.due, at = `seed ${seed}, tick ${i}, ${b?.act}`; if (b?.st !== 'fight') break;
      assert.ok(!p.dead && p.y >= A.y - 1e-6 && p.x - p.w >= A.x0 - .001 && p.x + p.w <= A.x1 + .001, `${at}: he at ${p.x}, ${p.y}`); assert.ok(!buried(G, p), at);
      assert.ok(Number.isFinite(b.x) && b.x - DUE.w >= A.x0 && b.x + DUE.w <= A.x1 && (b.y ?? 0) >= 0, `${at}: the bailiff at ${b.x}, ${b.y}`);
      const y = A.y + (b.y || 0) + DUE.h, dx = Math.max(0, Math.abs(b.x - BELL.x) - DUE.w); assert.ok(Math.hypot(dx, Math.max(0, BELL.y - y)) >= L.BELL_R, `${at}: in the bell`); assert.ok(Math.hypot(Math.max(0, Math.abs(p.x - BELL.x) - p.w), Math.max(0, BELL.y - p.y - p.h)) >= L.BELL_R, `${at}: he is in the bell`);
    }
  }
});

test('the bars are the two the level names, and stand on the edges of the arena', () => { assert.deepEqual(BARS.map(s => [s.x0, s.x1]), [[A.x0 - .6, A.x0], [A.x1, A.x1 + .6]]); });
