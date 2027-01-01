// The second area as a whole: what one gets to, what one cannot get out of, where nothing may happen to him, the ways from
// hoop to hoop, the letters of a tester's note, and random play over all of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flood, traps } from './flood.mjs';
import { hand } from './flood-hand.mjs';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { areaOf } from '../src/sim/spot.js';
import { bot } from '../src/sim/bot.js';
import { script, GOALS } from '../src/sim/scripts.js';
import { lessons } from '../src/view/hints.js';
import { T, setLang, forTouch } from '../src/texts.js';
import { check as checkNote } from '../notes.mjs';

// What is hollow is only drawn (flats.js).
const L = LEVELS.quarter, MASONRY = [...L.SOLIDS.filter(s => !s.hollow), ...L.CRUMBLES], KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const tick = (G, k) => { step(G, { ...KEYS, ...k }); return G.ev; };
const chained = o => ({ ...newKeep(), area: 'quarter', chain: true, ...o });
const sgn = v => (v < 0 ? -1 : 1), side = d => ({ l: d < 0, r: d > 0 });
const overSpikes = (x, y) => L.SPIKES.some(s => x >= s.x0 - .01 && x <= s.x1 + .01 && s.y < y);
const overNet = (x, y) => L.NETS.some(n => x >= n.x0 - .01 && x <= n.x1 + .01 && n.y < y); // a clothes line catches him there
// The highest masonry under a place, as wide as his feet or thinner. What an egg switches does not count.
const floorUnder = (x, y, w = .3) => Math.max(-Infinity, ...MASONRY.filter(s => s.kind !== 'void' && s.kind !== 'ceil' && !s.door && !s.grows && x + w > s.x0 && x - w < s.x1 && s.y1 <= y + .01).map(s => s.y1));
const standsOn = (x, y, w = 0) => MASONRY.some(s => !s.grows && Math.abs(s.y1 - y) < .01 && x - w >= s.x0 - .01 && x + w <= s.x1 + .01);

test('every goal of the quarter is reachable, from nowhere there is no way out, and the two secrets wait for their eggs', async () => {
  const url = new URL('./flood-quarter.mjs', import.meta.url).href, want = [
    ...L.COINS.map(c => `coin:${c.id}`), ...L.EGGS.map(e => `egg:${e.id}`), ...L.EGGS.filter(e => e.gives).map(e => `tooth:${e.gives.id}`),
    ...L.GOODS.map(g => `good:${g.id}`), ...L.GRAVES.map(g => `plea:${g.wants}`), ...L.CHECK.map(c => `check:${c.name}`), 'exit'];
  // Four workers in all: the open quarter, the same with nothing found yet, with the clothes pegs and with the iron boot.
  const [open, shut, peg, boot] = await Promise.all(['open', 'shut', 'peg', 'boot'].map(v => flood(`${url}?${v}`, { threads: 1 })));
  const places = (r, x0, x1, y0, y1) => [...r.nodes.values()].filter(n => n.x > x0 && n.x < x1 && n.y > y0 && n.y < y1).length;
  for (const [name, r] of Object.entries({ open, shut, peg, boot })) {
    assert.deepEqual(traps(r), [], `${name}: places with no way to the exit`);
    assert.ok(places(r, 595.5, 606.5, -3.3, -3.1) > 3, `${name}: the break room is reached from the front door, and by the line above has its way out`);
  }
  const without = r => want.filter(w => !r.got.has(w)).sort();
  // Found already, the flap's counterweight and the ruler have nothing more to say, nor have the two flats.
  const found = ['egg:collector', 'egg:hatch', 'egg:ruler', 'egg:wake'];
  assert.deepEqual(without(open), found);
  assert.deepEqual(without(peg), found);
  assert.deepEqual(without(boot), found);
  assert.deepEqual(without(shut), ['coin:coin-q-made-7', 'coin:coin-q-made-8', 'egg:angel', 'egg:cellar', 'egg:collector', 'egg:wake', 'tooth:quarter-1', 'tooth:quarter-2']);
  const cellar = r => places(r, 82, 100, -14, -4), niche = r => places(r, 436, 440, 12.3, 12.5);
  assert.deepEqual([cellar(shut), niche(shut)], [0, 0], 'cellar and niche before their eggs');
  assert.ok(cellar(open) > 5 && niche(open) > 2, `cellar ${cellar(open)}, niche ${niche(open)}`);
});

// A pit is where nothing fills the depth: a ledge, a crumbling step or the bridge over it is no floor. Every other low
// stretch has a floor he walks on (the flood proves he gets out).
test('every pit deeper than 3 has spikes or a clothes line', () => {
  let pits = 0, was = false;
  for (let x = -3.95; x < 735.9; x += .1) {
    const empty = !MASONRY.some(s => s.kind !== 'void' && s.y0 <= -14 && x > s.x0 && x < s.x1);
    if (empty) assert.ok(overSpikes(x, Infinity) || overNet(x, Infinity), `no spikes at x ${x.toFixed(2)}`);
    if (empty && !was) pits++; was = empty;
  }
  assert.equal(pits, L.SPIKES.length + 1); // the first netted gap; under the second lies the laundry cellar
});

// What the plan calls a blind drop, read as: no way on, and no way down into a room, falls more than 6 onto ground that could
// not be expected. Perches (ledges, the lintel of the first doorway, on which the flood finds nobody) are climbed by choice.
test('no drop on the way is deeper than 6', () => {
  const deep = [];
  for (const s of MASONRY) {
    if (s.kind === 'void' || s.kind === 'ceil' || s.kind === 'ledge' || s.door || s.grows || (s.x0 === 64 && s.y1 === 6.4)) continue;
    for (const [x, d] of [[s.x0 - .35, -1], [s.x1 + .35, 1]]) {
      if (x < -4 || x > 736 || MASONRY.some(o => x + .3 > o.x0 && x - .3 < o.x1 && o.y0 < s.y1 + 1.5 && o.y1 > s.y1 - .01) || overSpikes(x, s.y1) || overNet(x, s.y1)) continue;
      const fall = s.y1 - floorUnder(x, s.y1); if (fall > 6) deep.push(`${d > 0 ? 'on' : 'back'} at ${d > 0 ? s.x1 : s.x0}: ${+fall.toFixed(1)}`);
    }
  }
  // The first two lead back to ground he has just climbed from; the last is the shaft from the collector's flat down into the
  // laundry cellar, which has its own steps up.
  assert.deepEqual(deep.sort(), ['back at 117: 8', 'back at 152: 7.6', 'on at 201.6: 8']);
  // The rooms below: the cellar under the hatch, the break room under the bridge.
  assert.ok(0 - floorUnder(89.5, -1) <= 6 && 2.6 - floorUnder(601, 1) <= 6);
});

test('checkpoints, foes and spikes keep apart', () => {
  assert.equal(L.CHECK.length, 13);
  for (const c of L.CHECK) {
    assert.ok(standsOn(c.x, c.y, .3), `checkpoint ${c.name} stands on a floor`);
    for (const s of L.SPIKES) assert.ok(c.y - s.y > 3 || c.x < s.x0 - 1.5 || c.x > s.x1 + 1.5, `spikes by checkpoint ${c.name}`);
    for (const e of L.SPAWN) assert.ok(Math.abs(e.x - c.x) >= 5 || Math.abs(e.y - c.y) >= 3, `a ${e.k} at ${e.x} by checkpoint ${c.name}`);
  }
  for (const e of L.SPAWN) {
    assert.ok(standsOn(e.x, e.y), `the ${e.k} at ${e.x},${e.y} stands on a floor`);
    assert.ok(!MASONRY.some(s => s.kind !== 'ledge' && s.kind !== 'crumble' && e.x > s.x0 + .01 && e.x < s.x1 - .01 && e.y + .5 > s.y0 + .01 && e.y + .5 < s.y1 - .01), `the ${e.k} at ${e.x} is inside masonry`);
    assert.ok(!L.SPIKES.some(s => e.x > s.x0 && e.x < s.x1 && Math.abs(e.y - s.y) < 1), `the ${e.k} at ${e.x} stands in spikes`);
  }
});

test('ten seconds of waiting at any of the thirteen checkpoints cost nothing', () => {
  for (const [i, c] of L.CHECK.entries()) {
    const G = create({ area: 'quarter', check: i }), { armour } = G.p, seen = new Set();
    for (let n = 0; n < 600; n++) for (const e of tick(G)) seen.add(e.type);
    assert.deepEqual([G.p.x, G.p.y, G.p.armour, G.p.dead, seen.has('die'), seen.has('hurt')], [c.x, c.y, armour, 0, false, false], c.name);
  }
});

test('the two practice rings hang over a floor where nobody stands', () => {
  const rings = L.RINGS.filter(r => r.id === 'try1' || r.id === 'try2'), way = L.HOOPS[0];
  assert.deepEqual([rings.length, way.rings], [2, ['try1', 'try2']]);
  assert.ok(rings.every(r => r.x > way.x1 && r.x < way.to.x0));
  for (let x = way.x0; x <= way.to.x0; x += .25) assert.ok(!overSpikes(x, way.y) && way.y - floorUnder(x, way.y) <= 3, `no floor near under x ${x}`);
  for (const e of L.SPAWN) assert.ok(e.x <= way.x1 || e.x >= way.to.x0, `a ${e.k} at ${e.x} under the rings`);
});

// The recipe the positions were proved with: walk to the spot, throw up, climb onto the head, jump towards the next ring, let
// go at once, kick low 14 ticks after the jump and hold; off the last one with a leap to the floor behind it.
function cross(G, way, late) {
  const p = G.p, s = G.s, ring = id => L.RINGS.find(r => r.id === id), d = sgn(ring(way.rings.at(-1)).x - way.at), to = way.to;
  const go = k => { p.inv = 99; assert.ok(!tick(G, k).some(e => e.type === 'die'), `died at ${p.x.toFixed(1)},${p.y.toFixed(1)}`); };
  for (let i = 0; i < 1500 && !(p.ground && Math.abs(p.vx) < .01 && Math.abs(p.x - way.at) < .25); i++) go(Math.abs(way.at - p.x) > .2 ? side(sgn(way.at - p.x)) : {});
  if (p.f !== d) { go(side(d)); for (let i = 0; i < 30; i++) go({}); }
  assert.ok(p.ground && Math.abs(p.y - way.y) < .05 && Math.abs(p.x - way.at) < .6, `not at the spot: ${p.x},${p.y}`);
  for (let i = 0; i < 70 && s.st !== 'bite'; i++) go({ u: true, throw: true });
  for (const [n, id] of way.rings.entries()) {
    for (let i = 0; !p.onSkull; i++) { assert.ok(s.st === 'bite' && s.ring.id === id && i <= 400, `never stood on ${id}`); go({ throw: true, u: i > 2 && s.fresh || i > 4 }); }
    for (let i = 0; i < 6 + late; i++) go({ throw: true });
    const next = way.rings[n + 1] && ring(way.rings[n + 1]);
    if (!next) break;
    const f = sgn(next.x - p.x);
    for (let i = 0; i < 14 + late; i++) go({ ...side(f), jump: true, throw: i < 3 });
    for (let i = 0; i < 90 && !(s.st === 'bite' && s.ring.id === next.id); i++) go({ ...side(f), d: true, throw: true });
    assert.ok(s.st === 'bite' && s.ring.id === next.id, `missed ${next.id}`);
  }
  go({ ...side(d), jump: true, throw: true }); go({ ...side(sgn((to.x0 + to.x1) / 2 - p.x)), jump: true, throw: true });
  for (let i = 0; i < 200 && !(p.ground && Math.abs(p.y - to.y) < .05); i++) { const x = Math.max(to.x0 + .6, Math.min(to.x1 - .6, p.x)); go({ ...side(Math.abs(x - p.x) < .2 ? 0 : sgn(x - p.x)), jump: p.vy > 0, throw: i < 6 }); }
  assert.ok(p.ground && Math.abs(p.y - to.y) < .05 && p.x > to.x0 - .35 && p.x < to.x1 + .35, `not on the far floor: ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
}

test('every way from hoop to hoop is walked as it is written down, also by a late hand and with what he brings along', () => {
  assert.equal(L.HOOPS.length, 5);
  for (const way of L.HOOPS) {
    for (const id of way.rings) assert.equal(L.RINGS.filter(r => r.id === id).length, 1, id);
    assert.ok(standsOn(way.at, way.y) && way.at >= way.x0 && way.at <= way.x1, `${way.rings[0]}: spot`);
    for (const x of [way.x0 + .6, way.x1 - .6]) assert.ok(standsOn(x, way.y), `${way.rings[0]}: from ${x}`);
    for (const x of [way.to.x0 + .6, way.to.x1 - .6]) assert.ok(standsOn(x, way.to.y), `${way.rings[0]}: to ${x}`);
    for (const perks of [[], ['boot'], ['peg'], ['boot', 'peg']]) for (const from of [way.x0 + .6, way.at - 3, way.x1 - .6]) for (const late of [0, 1, 2]) {
      const G = create({ area: 'quarter', keep: chained({ perks }) }), x = Math.max(way.x0 + .6, Math.min(way.x1 - .6, from));
      G.en = [];
      Object.assign(G.p, { x, y: way.y, base: way.y, build: 0, ground: true }); Object.assign(G.s, { x, y: way.y + 1.3 });
      try { cross(G, way, late); } catch (e) { assert.fail(`${way.rings[0]} from ${x}, ${late} late, perks ${perks}: ${e.message}`); }
    }
  }
});

test('with the iron boot a kick from the ground is fast in the quarter, a kick in the air is not', () => {
  const kick = air => {
    const G = create({ area: 'quarter', keep: chained({ perks: ['boot'] }) });
    G.en = []; G.p.build = 0; if (air) Object.assign(G.p, { y: 3, base: 3, ground: false });
    assert.ok(tick(G, { d: true, throw: true }).some(e => e.type === 'throw'));
    return [G.p.ground, G.s.vx];
  };
  assert.deepEqual([kick(false), kick(true)], [[true, 15], [false, 11]]);
});

test('a note written anywhere in the quarter carries a letter and is taken, as one from the cemetery is', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpXFAAAAABJRU5ErkJggg==';
  const note = (x, y, area, checkpoint) => Buffer.from(JSON.stringify({ text: 'Hier.', time: '2026-12-25T10:11:12.345Z', x, y, area, checkpoint, language: 'de', quality: { tier: 'high', level: 0 }, god: false, state: null, marked: PNG, clean: PNG }));
  const beats = [[-4, 'A'], [116.9, 'A'], [117, 'B'], [261.9, 'B'], [262, 'C'], [391.9, 'C'], [392, 'D'], [497.9, 'D'], [498, 'E'], [667.9, 'E'], [668, 'F'], [735, 'F']];
  for (const [x, area] of beats) { assert.equal(areaOf(x, L), area, `x ${x}`); assert.equal(checkNote(note(x, 0, areaOf(x, L), 3)).meta.area, area); }
  for (const [i, c] of L.CHECK.entries()) assert.ok(checkNote(note(c.x, c.y, areaOf(c.x, L), i)).meta.area);
  const cem = LEVELS.cemetery;
  assert.deepEqual([...new Set(cem.CHECK.map(c => areaOf(c.x, cem)))].filter(a => !'ABCDEFG'.includes(a) || !a), []);
  for (const [i, c] of cem.CHECK.entries()) assert.equal(checkNote(note(c.x, c.y, areaOf(c.x), i)).meta.area, areaOf(c.x, cem));
});

// No rule may move him far in one tick, put him into masonry or let him out of the level: the fault of this kind that a step
// of the second area had was found by nobody who played it as meant. Keys held for long, keys hammered, long pauses. Blind
// keys hardly ever get him onto the chain, so part of the runs aim: in the air near a ring, the head thrown at it, the throw
// then mostly held while the other keys change.
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const LIMIT = .75; // per axis; the fastest honest movement in all this play is about half a unit
const ONE_WAY = ['ledge', 'crumble', 'skull'];
const STARTS = [
  ...L.CHECK.map((c, i) => ({ x: c.x, y: c.y, check: i })),
  // Under the rings that have a floor near, and in the places with rules of their own.
  ...L.RINGS.flatMap(r => { const x = [0, -3, 3, -6, 6, -9, 9].map(d => r.x + d).find(x => floorUnder(x, r.y) > r.y - 12 && !overSpikes(x, r.y)); return x === undefined ? [] : [{ x, y: floorUnder(x, r.y), check: 0 }]; }),
  ...[[93, -4.2], [89.5, 0], [451, 8], [462, 8], [473, 8], [480, 8], [601, -3.2], [600, 2.6], [690, -8], [712, -8], [722, -8]].map(([x, y]) => ({ x, y, check: 0 })),
];
// seen: what the play came to on the chain, counted over all runs: bites, stands on the head (by ring) and swings.
function wander(o, seed, seen) {
  const r = rng(seed * 977 + Math.round(o.x * 10) + 1);
  const eggs = ['toll', ...L.EGGS.map(e => e.id), 'splint'].filter(() => r() < .5), perks = [...L.GRAVES.map(g => g.perk), 'cap', 'boot', 'bell'].filter(() => r() < .35);
  const G = create({ seed, area: 'quarter', check: o.check, keep: chained({ eggs, perks, coins: r() < .5 ? L.COINS.map(c => c.id) : [] }) }), p = G.p;
  // East of its yard one only comes past the Detail: it is gone, its doors are open. (Shutting them on him in the doorway
  // moves him out of it, a case no play reaches.)
  if (o.x > L.MARKS.arena.x1) G.form.st = 'done';
  const { ring } = o;
  let { x: x0, y: y0 } = o;
  // Somewhere below the ring, to either side, clear of all masonry.
  for (let i = 0; ring && i < 40; i++) {
    x0 = ring.x + r() * 5 - 2.5; y0 = ring.y - 1.5 - r() * 3;
    if (!G.solids.some(s => !s.off && x0 + p.w > s.x0 && x0 - p.w < s.x1 && y0 + p.h > s.y0 && y0 < s.y1)) break;
  }
  Object.assign(p, { x: x0, y: y0, base: y0, build: 0, ground: !ring }); Object.assign(G.s, { x: x0, y: y0 + 1.3 });
  const style = r(); let inp = {}, left = 0, swung = false;
  for (let n = 0; n < (ring ? 600 : 2400); n++) {
    if (ring && G.s.st !== 'bite') {
      // Aim: let go, then throw, up or flat, towards the ring.
      inp = inp.throw && G.s.st === 'home' ? {} : { ...side(sgn(ring.x - p.x)), u: ring.y - p.y - 1.3 > Math.abs(ring.x - p.x) * .6, throw: true }; left = 0;
    } else if (ring && left-- <= 0) {
      const u = r() < .55, d = r(); inp = { l: d < .3, r: d >= .3 && d < .6, u, d: !u && r() < .3, jump: r() < .2, throw: r() < .93 }; left = r() * 40;
    } else if (!ring && left-- <= 0) {
      if (style < .6 && r() < (style < .3 ? .5 : .15)) { inp = {}; left = r() * 180; }
      else {
        const d = r(); inp = { l: d < .4, r: d >= .4 && d < .8, u: r() < .3, d: r() < .15, jump: r() < (style < .3 ? .12 : .35), throw: r() < (style < .3 ? .15 : .55) };
        left = r() * (style < .3 ? 8 : style < .8 ? 45 : 140);
      }
    }
    const x = p.x, y = p.y, dead = p.dead, was = G.s.st, stood = p.onSkull, ev = tick(G, inp), at = () => `seed ${seed}, tick ${n}, from ${x.toFixed(2)},${y.toFixed(2)} to ${p.x.toFixed(2)},${p.y.toFixed(2)}, eggs ${eggs}, perks ${perks}`;
    if (![p.x, p.y, p.vx, p.vy, G.s.x, G.s.y, G.s.vx, G.s.vy].every(Number.isFinite)) return `not a number: ${at()}`;
    if (G.s.st === 'bite' && was !== 'bite') seen.bites++;
    if (p.onSkull && !stood) { seen.stands++; seen.on[G.s.ring.id] = (seen.on[G.s.ring.id] || 0) + 1; }
    if (p.hang && Math.abs(p.vx) > 3 && !swung) { seen.swings++; swung = true; } else if (!p.hang) swung = false;
    // A death ends a run at a ring: at a checkpoint there is nothing to aim at.
    if (ring && p.dead) break;
    if (dead || p.dead || ev.some(e => e.type === 'rescue' || e.type === 'respawn' || e.type === 'rinse')) continue; // black water carries him back
    if (Math.abs(p.x - x) > LIMIT || Math.abs(p.y - y) > LIMIT) return `a jump: ${at()}`;
    if (p.x < -4.01 || p.x > 736.01 || p.y < L.deathY - 1 || p.y > 40) return `out of the level: ${at()}`;
    // Off the clothes line he is thrown into the flat through its window.
    const s = G.phase !== 'line' && G.solids.find(s => !s.off && !ONE_WAY.includes(s.kind) && Math.min(p.x + p.w - s.x0, s.x1 - p.x + p.w, p.y + p.h - s.y0, s.y1 - p.y) > .02);
    if (s) return `in a ${s.kind} at ${s.x0}: ${at()}`;
    if (G.phase === 'end') break;
  }
  return null;
}

test('random play all over the quarter never moves him too far, into masonry or out of it', () => {
  const bad = [], seen = { bites: 0, stands: 0, swings: 0, on: {} };
  for (const o of STARTS) for (let seed = 0; seed < 6; seed++) { const why = wander(o, seed, seen); if (why) { bad.push(`from ${o.x},${o.y}: ${why}`); break; } }
  for (const ring of L.RINGS) for (let seed = 0; seed < 20; seed++) { const why = wander({ x: ring.x, y: ring.y, check: 0, ring }, seed, seen); if (why) { bad.push(`at ${ring.id}: ${why}`); break; } }
  assert.deepEqual(bad, []);
  // The play must have been where the rules of the chain are: about half of what it comes to now.
  const { bites, stands, swings, on } = seen, short = L.RINGS.filter(r => !(on[r.id] >= 5)).map(r => r.id);
  assert.ok(bites >= 400 && stands >= 200 && swings >= 400, `${bites} bites, ${stands} stands, ${swings} swings`);
  assert.deepEqual(short, [], 'rings hardly ever stood on');
});

// The bot, from a checkpoint to the end of the area (the boss included), with all foes, Detail and hearse: seeds 1 to 5, at
// most two deaths a run. Each seed has a clock of its own, so that the hearse and the foes are met at other moments.
function through(name, perks = [], seeds = [1, 2, 3, 4, 5]) {
  const check = L.CHECK.findIndex(c => c.name === name);
  assert.ok(check >= 0, name);
  for (const seed of seeds) {
    const G = create({ area: 'quarter', seed, check, keep: chained({ eggs: ['toll'], perks: [...perks], t: (seed - 1) * 97.31 }) });
    // Who stands in the way is met and beaten, not slipped past: the Detail (unless the checkpoint lies behind its yard) and her.
    const met = new Set(), ahead = L.CHECK[check].x < L.FORM.trigger;
    for (let n = 0; n < 60 * 400 && G.phase !== 'end' && G.deaths <= 2; n++) {
      step(G, bot(G));
      for (const e of G.ev) if (e.type === 'formation') met.add(`detail ${e.st}`);
      if (G.en.some(e => e.form && e.live && e.k === 'tacker') && G.en.some(e => e.form && e.live && e.k === 'pall')) met.add('both of the detail');
      if (G.boss.st === 'fight') met.add('boss fight');
    }
    assert.equal(G.phase, 'end', `${name} ${perks} seed ${seed}: at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)} after ${G.deaths} deaths`);
    assert.ok(G.deaths <= 2, `${name} ${perks} seed ${seed}: ${G.deaths} deaths`);
    assert.deepEqual([...met].sort(), [...(ahead ? ['both of the detail', 'detail done', 'detail enter', 'detail fight'] : []), 'boss fight'].sort(), `${name} ${perks} seed ${seed}`);
    assert.deepEqual([G.form.st, G.boss.st, G.keep.eggs.includes('pin'), G.en.filter(e => e.form && e.live).length], ['done', 'done', true, 0], `${name} ${perks} seed ${seed}`);
  }
}
test('the bot gets through from the checkpoint door', () => through('door'));
test('the bot gets through from the checkpoint washing', () => through('washing'));
test('the bot gets through from the checkpoint loft', () => through('loft'));
test('the bot gets through from the checkpoint roof', () => through('roof'));
test('the bot gets through from the checkpoint line', () => through('line'));
test('the bot gets through from the checkpoint funeral', () => through('funeral'));
test('the bot gets through from the checkpoint gutter', () => through('gutter'));
test('the bot gets through from the checkpoint market', () => through('market'));
test('the bot gets through from the checkpoint nib', () => through('nib'));
test('the bot gets through from the checkpoint eaves', () => through('eaves'));
test('the bot gets through from the checkpoint bridge', () => through('bridge'));
test('the bot gets through from the checkpoint last', () => through('last'));
test('the bot gets through from the checkpoint splint', () => through('splint'));
test('the bot gets through with the iron boot', () => through('door', ['boot']));
test('the bot gets through with the clothes pegs', () => through('door', ['peg']));
test('the bot gets through with the iron boot and the clothes pegs', () => through('door', ['boot', 'peg']));

// Every goal off the way, by its script, from the start post: three seeds, the last one with boot and pegs.
function goal(name) {
  for (const seed of [1, 2, 3]) {
    const G = create({ area: 'quarter', seed, keep: chained({ eggs: ['toll'], perks: seed === 3 ? ['boot', 'peg'] : [] }) });
    assert.ok(!GOALS[name].done(G), `${name}: not done at the start`);
    for (let n = 0; n < 60 * 300 && !GOALS[name].done(G) && G.deaths <= 2; n++) step(G, script(G, name));
    assert.ok(GOALS[name].done(G) && G.deaths <= 2, `${name} seed ${seed}: at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}, ${G.deaths} deaths`);
  }
}
test('the script hatch brings the tooth up out of the cellar', () => goal('hatch'));
test('the script pegs fetches the clothes pegs from the chimney ledge', () => goal('pegs'));
test('the script horseshoe fetches the horseshoe from above the awnings', () => goal('horseshoe'));
test('the script ruler fetches the tooth from the niche of the angel', () => goal('ruler'));
test('the script rope empties both bell ledges', () => goal('rope'));
test('the script break finds the break room under the bridge', () => goal('break'));

test('the hint at the hoops comes after two failed tries, not before, and goes for good at the next hoop', () => {
  const G = create({ area: 'quarter', check: 1, keep: chained({ eggs: ['toll'] }) }), lesson = lessons();
  G.en = [];
  let key = null;
  const as = hand(G), play = (k, secs) => { for (let i = 0; i < secs * 60; i++) { tick(G, as({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...k })); key = lesson(G); } };
  const fail = () => {
    for (let i = 0; i < 600 && !(G.p.ground && Math.abs(G.p.x - 137) < .2 && G.s.st === 'home'); i++) { tick(G, { ...side(Math.abs(137 - G.p.x) < .2 ? 0 : sgn(137 - G.p.x)) }); key = lesson(G); }
    if (G.p.f < 0) play({ r: true }, 1 / 60);
    for (let i = 0; i < 90 && G.s.st !== 'bite'; i++) play({ u: true, throw: true }, 1 / 60);
    assert.equal(G.s.ring?.id, 'try1');
    play({}, 1.5);
  };
  fail(); assert.equal(key, null, 'one try is no reason');
  fail(); assert.equal(key, 'hoopHint');
  for (let i = 0; i < 60 * 30 && G.s.ring?.id !== 'try2'; i++) { step(G, bot(G)); key = lesson(G); }
  assert.equal(G.s.ring?.id, 'try2'); assert.equal(key, null);
  play({}, 3); assert.equal(key, null);
  for (const de of [true, false]) { setLang(de); assert.match(forTouch(T('hoopHint')), /☠/, de ? 'de' : 'en'); assert.doesNotMatch(forTouch(T('hoopHint')), /▼/, de ? 'de' : 'en'); }
  setLang(true);
});

test('a ring still bitten when the run was left is no failed try in the next one', () => {
  const lesson = lessons(), run = () => create({ area: 'quarter', check: 1, keep: chained({ eggs: ['toll'] }) });
  const bite = G => { Object.assign(G.s, { st: 'bite', ring: { id: 'try1' } }); G.p.ground = false; return lesson(G); };
  const stand = (G, secs = 0) => { Object.assign(G.s, { st: 'home', ring: null }); G.p.ground = true; let key; for (let i = 0; i <= secs * 60; i++) key = lesson(G); return key; };
  bite(run());
  const G = run(), way = G.L.HOOPS.find(w => w.rings.length > 1);
  Object.assign(G.p, { x: way.at, y: way.y });
  stand(G); bite(G);
  assert.equal(stand(G, 2), null, 'one try so far');
  bite(G);
  assert.equal(stand(G, 2), 'hoopHint');
});
