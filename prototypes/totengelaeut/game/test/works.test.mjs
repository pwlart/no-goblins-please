// The third area as a place: its ids, its checkpoints and the save, what leads in, what one gets to and cannot get out of,
// the ways through it by a slow hand, starts from the address, and hesitant play all over it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flood, traps } from './flood.mjs';
import { create, step, drive, K, sgn, keepOf, hand, seed } from './works-hand.mjs';
import { standing } from '../src/sim/sim.js';
import * as chase from './chase-hand.mjs';
import { mainWay, SIDE, sideWay } from './works-way.mjs';
import { wander, goesOn, STARTS } from './works-wander.mjs';
import { LEVELS } from '../src/sim/levels/index.js';
import { newKeep, trialKeep, pack, unpack, stamp } from '../src/sim/keep.js';
import { startAt, safeGround } from '../src/sim/spot.js';
import { onward, moveOn } from '../src/areas.js';
import { T, TX } from '../src/texts.js';

const L = LEVELS.works, Q = LEVELS.quarter;
const idle = (G, n) => { for (let i = 0; i < n; i++) step(G, K()); return G; };
// As main.js carries a save on.
const load = text => { const k = unpack(text); assert.ok(k, 'the save is read'); return create({ area: k.area, check: k.check, keep: k }); };

test('the ids of all areas are unique, and the works has its own', () => {
  const seen = { coins: [], teeth: [], goods: [], eggs: [] };
  for (const l of Object.values(LEVELS).filter(l => !l.trial && l.id !== 'test')) {
    seen.coins.push(...l.COINS.map(c => c.id)); seen.goods.push(...l.GOODS.map(g => g.id)); seen.eggs.push(...l.EGGS.map(e => e.id), ...(l.CHASE ? ['hen', 'chase', 'hen-1'] : []));
    seen.teeth.push(...l.EGGS.filter(e => e.gives).map(e => e.gives.id), ...(l.SECRET?.tooth ? [l.SECRET.tooth] : []));
  }
  for (const [kind, ids] of Object.entries(seen)) assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], `${kind} twice`);
  assert.equal(L.id, 'works');
  assert.deepEqual(L.EGGS.filter(e => e.gives).map(e => e.gives.id), ['works-1', 'works-2']);
  assert.ok(L.COINS.length === 41 && L.COINS.every(c => c.id.startsWith('coin-w-')));
  assert.deepEqual([L.CHECK.length, L.chain, L.MARKS.exit, Q.MARKS.exit.to], [12, true, { x: 473, y: 14 }, 'works']);
  for (const key of ['area_works', 'plea_hobnails', 'thanks_hobnails']) assert.ok(TX[key] && T(key), key);
});

test('every checkpoint stands on firm floor, and a start there finds no foe near', () => {
  for (const [i, c] of L.CHECK.entries()) {
    assert.ok(L.SOLIDS.some(s => !['void', 'ceil', 'belt', 'trap', 'shutgate', 'ledge'].includes(s.kind) && s.y1 === c.y && c.x - .3 >= s.x0 && c.x + .3 <= s.x1), `${c.name}: firm floor`);
    const G = idle(create({ area: 'works', check: i, keep: trialKeep(L) }), 90);
    assert.ok(!G.p.dead && G.p.ground && Math.abs(G.p.y - c.y) < .05, `${c.name}: stands, at ${G.p.x.toFixed(2)},${G.p.y.toFixed(2)}`);
    assert.deepEqual(G.en.filter(e => e.live && Math.abs(e.x - c.x) < 8 && Math.abs(e.y - c.y) < 4).map(e => e.x), [], `${c.name}: a foe near`);
  }
});

test('a save at each of the twelve checkpoints says works and carries on there, the chase rounds too', () => {
  for (const [i, c] of L.CHECK.entries()) {
    const G = idle(create({ area: 'works', check: i, keep: trialKeep(L) }), 30), text = pack(stamp(G));
    assert.ok(text.includes('"area":"works"') && text.includes(`"check":${i},`), `${c.name}: ${text}`);
    const H = load(text);
    assert.deepEqual([H.L.id, H.check, H.p.x, H.p.y, H.keep.chain], ['works', i, c.x, c.y, true], c.name);
    assert.equal(H.chase?.r, typeof c.chase === 'number' ? c.chase : undefined, c.name);
    idle(H, 60); assert.ok(H.p.ground && !H.p.dead, c.name);
  }
});

// test/save-works.json: what stood in the save when the chase was just won, kept for the tests of later parts.
test('the kept save of the eleventh checkpoint carries on with the head home and the gates open', () => {
  const text = readFileSync(new URL('./save-works.json', import.meta.url), 'utf8').trim(), G = load(text);
  assert.deepEqual([G.L.id, G.check, L.CHECK[G.check].name, G.keep.chain, G.chase], ['works', 11, 'head', true, undefined]);
  assert.ok(['hen', 'chase', 'hen-1'].every(id => G.keep.eggs.includes(id)) && G.solids.filter(s => s.kind === 'shutgate').every(s => s.off));
  assert.equal(pack(G.keep), text.replace(/}$/, ',"lent":false}'), 'the form of a save is as it was, but for the loan it always states');
});

test('a save of the quarter leads in, with all it holds', () => {
  const was = { ...newKeep(), area: 'quarter', check: Q.CHECK.length - 1, deaths: 3, t: 900, teeth: ['cemetery-1'], coins: ['coin-riser'], goods: ['eye'], given: ['shoe'], perks: ['boot', 'peg'], chain: true, eggs: ['toll', 'post', 'splint'] };
  const G = load(pack(was)), { x, y } = Q.MARKS.exit;
  Object.assign(G.p, { x, y, base: y }); Object.assign(G.s, { x, y: y + 1.3 }); G.boss.st = 'done';
  idle(G, 30); assert.deepEqual([G.phase, onward(G)], ['end', 'works']);
  const H = moveOn(G, onward(G)), k = unpack(pack(stamp(H)));
  assert.deepEqual([H.L.id, H.check, H.p.x, H.p.y], ['works', 0, L.CHECK[0].x, L.CHECK[0].y]);
  assert.deepEqual([k.area, k.check, k.deaths, k.teeth, k.coins, k.perks, k.chain], ['works', 0, 3, ['cemetery-1'], ['coin-riser'], ['boot', 'peg'], true]);
});

test('a checkpoint beyond the list is no save', () => {
  const at = check => unpack(pack({ ...newKeep(), area: 'works', check, chain: true }));
  assert.equal(at(L.CHECK.length - 1).check, 11);
  assert.equal(at(L.CHECK.length), null);
  assert.equal(at(99), null);
});

// The flood is the whole proof, in two halves: from the door to the foot of the buffing line, and from there to the way out.
// Hesitant play from the checkpoints and places of a half is held against it: never in masonry, no chase left that cannot be
// won, and wherever in this half he came to stand, the flood has a place there with a way on. (A run that strays into the
// other half is not held against the flood there.) More seeds were run once, by hand.
async function half(part, ids) {
  const r = await flood(new URL(`./flood-works.mjs?${part}`, import.meta.url).href, { threads: 4 }), N = [...r.nodes.values()], stuck = traps(r);
  const mine = x => (part === 'front' ? x < 214 : x >= 214), shut = new Set(stuck), open = N.filter(n => !shut.has(`${n.x.toFixed(1)},${n.y.toFixed(1)}`));
  const bad = []; let inside = 0;
  for (const at of STARTS.filter(([x]) => mine(x))) for (let s = 0; s < 3; s++) {
    const w = wander(at, s); inside += w.inside; if (w.why) bad.push(`${at}#${s}: ${w.why}`);
    const no = goesOn(w.G, s + 1); if (no) bad.push(`${at}#${s}: ${no}`);
    const lost = w.stood.find(([x, y]) => mine(x) && !open.some(n => Math.abs(n.x - x) <= 1.5 && Math.abs(n.y - y) < .25));
    if (lost) bad.push(`${at}#${s}: stands at ${lost[0].toFixed(1)},${lost[1].toFixed(1)}, no way on from there`);
  }
  assert.deepEqual([inside, bad.slice(0, 8)], [0, []], 'hesitant play');
  assert.deepEqual(stuck, [], 'no way out from');
  // In the second half walking back counts as a way on, so the door itself is asked for too.
  const end = part === 'front' ? () => true : n => Math.abs(n.x - L.MARKS.exit.x) < 1 && Math.abs(n.y - L.MARKS.exit.y) < 1;
  assert.ok([...r.done].some(k => end(r.nodes.get(k))), 'the far end is reached');
  assert.deepEqual(L.COINS.filter(c => mine(c.x) && !r.got.has(`coin:${c.id}`)).map(c => c.id), [], 'coins nobody gets');
  assert.deepEqual(ids.filter(id => !r.got.has(id)), [], 'not got');
  assert.deepEqual(L.CHECK.filter(c => mine(c.x) && !N.some(n => Math.abs(n.x - c.x) <= 1.3 && Math.abs(n.y - c.y) < .2)).map(c => c.name), [], 'checkpoints nobody stands at');
}
test('from the door to the buffing line all is reachable, and neither the flood nor hesitant play finds a trap', () => half('front', ['good:hobnails', 'tooth:works-1', 'egg:cellar-w', 'tooth:works-2', 'egg:reliquary']));
test('from the buffing line to the way out all is reachable, and neither the flood nor hesitant play finds a trap', () => half('back', []));

const through = late => {
  for (let n = 1; n <= 3; n++) {
    const r = mainWay(n, late);
    assert.deepEqual([r.failed, r.stuck, r.G.phase], [[], undefined, 'end'], `seed ${n}`);
    assert.deepEqual(r.checks, L.CHECK.map((c, i) => i).slice(1), 'every checkpoint is lit and saved on the way');
    const k = unpack(r.text); assert.deepEqual([k.area, k.check], ['works', 11]);
  }
};
test('the main way goes from the front door to the door at the end, on time', () => through(0));
test('the main way goes from the front door to the door at the end, with a hand 24 ticks late', () => through(24));
test('the main way goes from the front door to the door at the end, with a hand 40 ticks late', () => through(40));

const beside = late => {
  for (const [i, [name]] of SIDE.entries()) for (let n = 1; n <= 3; n++) { const r = sideWay(i, n, late); assert.ok(r.ok, `${name}, seed ${n}: ${r.why}`); }
};
test('cellar, hobnails, their grave and both teeth reach the save, on time', () => beside(0));
test('cellar, hobnails, their grave and both teeth reach the save, with a hand 24 ticks late', () => beside(24));
test('cellar, hobnails, their grave and both teeth reach the save, with a hand 40 ticks late', () => beside(40));

// ?at= puts him anywhere in the stretch of the chase: from there the chase can be won and the door reached.
function* onwards(G) {
  if (!G.chase && !G.keep.eggs.includes('chase') && !G.keep.eggs.includes('hen') && G.p.x > L.CHASE.hen.x - 1) while (!G.keep.eggs.includes('hen')) yield K({ [G.p.x > L.CHASE.hen.x ? 'l' : 'r']: true });
  if (!G.keep.eggs.includes('chase')) { const why = yield* chase.chaser(G); if (why) return why; }
  const walk = chase.legs(); while (G.phase === 'play') yield walk(G, sgn(L.MARKS.exit.x - G.p.x));
}
const inRoom = G => { if (!G.chase) return true; const g = L.SOLIDS.filter(s => s.kind === 'shutgate'), r = G.chase.r; return G.p.x - G.p.w >= g[r - 1].x1 && G.p.x + G.p.w <= g[r].x0; };
const everyX = (x0, x1) => {
  const bad = []; hand.late = chase.hand.late = 0;
  for (let x = x0; x <= x1; x++) {
    seed(x); chase.seed(x);
    const G = startAt({ x, y: 14 }, 'works', trialKeep(L)), at = `${x}: check ${G.check}, round ${G.chase?.r ?? '-'}`;
    // On the floor, never on a gate, and in the room of its round: another hand than this one would be stuck there.
    if (G.p.y > 20 || !inRoom(G)) bad.push(`${at}: starts at ${G.p.x.toFixed(1)},${G.p.y}`);
    const r = drive(G, onwards(G), 300);
    if (G.phase !== 'end') bad.push(`${at}: ${r.why} now ${G.p.x.toFixed(1)}`);
  }
  assert.deepEqual(bad, []);
};
test('wherever ?at= puts him from the plinth to the second room, he can go on', () => everyX(268, 369));
test('wherever ?at= puts him from the third room to the door, he can go on', () => everyX(370, 472));

test('a start behind a gate starts the round of its room', () => {
  for (const [x, check, r] of [[275, 7, undefined], [330, 8, 1], [332, 9, 2], [339, 9, 2], [368, 9, 2], [370, 10, 3], [373, 10, 3], [465, 11, undefined], [470, 11, undefined]]) {
    const G = startAt({ x, y: 14 }, 'works', trialKeep(L));
    assert.deepEqual([G.check, G.chase?.r], [check, r], `x ${x}`);
  }
});

test('neither ?at= nor the test mode takes the top of a gate for a floor', () => {
  for (const x of [331, 331.4, 331.5, 331.9, 369, 369.5, 369.9]) for (const y of [14, 20, 24, 30]) {
    const G = startAt({ x, y }, 'works', trialKeep(L));
    assert.ok(G.p.y === 14 && G.chase && inRoom(G), `?at=${x},${y}: ${G.p.x},${G.p.y}, round ${G.chase?.r}`);
  }
  // Held right from there he never gets behind the gate of his round, and the chase can still be won.
  for (const x of [331, 369]) {
    const G = startAt({ x, y: 14 }, 'works', trialKeep(L)); for (let i = 0; i < 150; i++) step(G, K({ r: true }));
    assert.ok(inRoom(G), `${x}: ${G.p.x.toFixed(1)}`); chase.seed(x); chase.hand.late = 0;
    const r = drive(G, chase.chaser(G), 300); assert.ok(G.keep.eggs.includes('chase'), `${x}: ${r.why}`);
  }
  const G = create({ area: 'works', check: 8, keep: trialKeep(L) }), gate = G.solids.find(s => s.kind === 'shutgate' && s.x0 === 331);
  Object.assign(G.p, { x: 331.5, y: gate.y1, ground: true, on: gate });
  assert.equal(standing(G), null);
  assert.equal(safeGround(G, 331.5, 30).y, 14);
});
