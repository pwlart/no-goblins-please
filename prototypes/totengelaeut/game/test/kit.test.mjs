// The shell and view side of the change of area: when it happens, what goes along, and what each area is dressed with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AREA_KIT, kitOf, createAreas, onward, due, moveOn, FADE, LIMIT } from '../src/areas.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep, stamp, pack, unpack, trialKeep } from '../src/sim/keep.js';
import { setGod } from '../src/sim/spot.js';
import { createKit } from '../src/render/kit.js';
import { quiet, lessons } from '../src/view/hints.js';
import { MOVING } from '../src/view/quarter.js';
import { LIT } from '../src/view/world.js';
import { createHud } from '../src/hud.js';
import { T, TX, setLang } from '../src/texts.js';

const { cemetery, quarter } = LEVELS;
const vaulted = () => ({ ...newKeep(), check: 8, deaths: 2, t: 400, teeth: ['cemetery-1'], coins: ['coin-riser'], goods: ['eye'], given: ['shoe'], perks: ['boot'], chain: true, eggs: ['toll', 'post'] });
const atExit = keep => Object.assign(create({ check: 8, keep }), { phase: 'end' });
const assets = () => ({ ids: {}, size: {}, plane: {}, has: () => false, more: () => Promise.resolve() });

test('only an end at an exit that names an area goes on there; every other end is an end card', () => {
  const G = create();
  assert.equal(onward(G), null);
  G.phase = 'end'; assert.equal(onward(G), 'quarter');
  assert.equal(onward(Object.assign(create({ area: 'quarter', keep: trialKeep(quarter) }), { phase: 'end' })), 'works');
  assert.equal(onward(Object.assign(create({ area: 'test', keep: trialKeep(LEVELS.test) }), { phase: 'end' })), null);
});

test('the change waits for the dark and for the files, but not for ever', () => {
  assert.ok(!due({ t: FADE - .1, ready: true }));
  assert.ok(due({ t: FADE, ready: true }));
  assert.ok(!due({ t: LIMIT - .1, ready: false }));
  assert.ok(due({ t: LIMIT, ready: false }));
  assert.ok(LIMIT <= 5);
});

test('the same keep goes on to the first checkpoint, with time and deaths of the run so far', () => {
  const G = atExit(vaulted()); G.t = 431; G.deaths = 5;
  const H = moveOn(G, 'quarter');
  assert.equal(H.keep, G.keep);
  assert.deepEqual([H.L.id, H.check, H.t, H.deaths, H.keep.area, H.keep.check], ['quarter', 0, 431, 5, 'quarter', 0]);
  assert.equal(unpack(pack(stamp(H))).area, 'quarter');
});

test('in god mode the finds of the tester go along and the real keep stays as it was', () => {
  const real = vaulted(), G = atExit(real); G.t = 431;
  setGod(G, true); G.keep.teeth.push('tester'); const before = structuredClone(real);
  const H = moveOn(G, 'quarter');
  assert.ok(H.god);
  assert.deepEqual([H.L.id, H.t, H.keep.teeth, H.teeth], ['quarter', 431, ['cemetery-1', 'tester'], ['cemetery-1', 'tester']]);
  assert.notEqual(H.keep, real);
  assert.deepEqual(real, before);
  setGod(H, false);
  assert.equal(H.keep, real);
  assert.deepEqual(real, before);
});

test('each area has a builder, and the quarter lays a pale top on every solid that stands still', () => {
  for (const [id, kit] of Object.entries(AREA_KIT)) {
    assert.ok(LEVELS[id], id);
    for (const name of ['models', 'planes', 'build', 'backdrop', 'music', 'cues']) assert.ok(name in kit, `${id}: ${name}`);
  }
  const once = () => { const k = createKit(5, {}); return { list: k.list, ...kitOf('quarter').build(k, assets(), quarter) }; }, a = once();
  assert.deepEqual(a, once(), 'dressed again it looks the same');
  for (const s of quarter.SOLIDS.filter(s => s.kind !== 'void' && !MOVING.includes(s.kind)))
    assert.ok(a.list.some(({ d }) => Math.abs(d[0] - (s.x0 + s.x1) / 2) < .001 && Math.abs(d[1] + d[9] / 2 - s.y1) < .001 && d[12] === LIT[0]), `${s.kind} at ${s.x0}`);
  assert.equal(a.lamps.length, quarter.CHECK.length + 1);
});

test('the painted pictures are hung once; the quarter shows the far ones only', async () => {
  const planes = [], log = [];
  const R = { setStatic: l => log.push(l.length), setRoofs() {}, addPlane: o => planes.push({ n: o.image, on: true }) - 1, addMist: () => planes.push({ n: 'mist', on: true }) - 1, setPlane: (id, o) => Object.assign(planes[id], o) };
  const A = assets(); for (const n of ['mountains', 'city-cathedral', 'city-low', 'hill-ruins', 'hill-path', 'treeline']) A.plane[n] = n;
  const areas = createAreas(R, A), shown = () => [...new Set(planes.filter(p => p.on).map(p => p.n))].sort();
  await areas.load('cemetery'); const first = areas.dress('cemetery'), all = shown(), count = planes.length;
  await areas.load('quarter'); const second = areas.dress('quarter');
  assert.deepEqual(shown(), ['city-cathedral', 'city-low', 'mist', 'mountains']);
  assert.equal(second.back, first.back);
  second.back.show(false); assert.deepEqual(shown(), []);
  second.back.show(true); areas.dress('cemetery'); assert.deepEqual(shown(), all);
  assert.equal(planes.length, count);
  assert.equal(log[0], log[2], 'the cemetery comes back as it was');
});

test('the cemetery keeps its hints, lessons and songs to itself', () => {
  const G = create({ area: 'quarter', keep: trialKeep(quarter) }), said = [], lesson = lessons();
  G.t = 20; G.p.x = 8;
  quiet(G, id => said.push(id));
  const r = quarter.RINGS[0]; Object.assign(G.p, { x: r.x, y: r.y - 3 });
  for (let i = 0; i < 200; i++) assert.equal(lesson(G), null);
  assert.deepEqual(said, []);
  assert.deepEqual(kitOf('quarter').cues(G), { choir: 0, knell: 0, hush: 0 });
});

test('the account at the top is that of the area', () => {
  let html = ''; const el = { get innerHTML() { return html; }, set innerHTML(v) { html = v; }, get firstChild() { return html || null; }, classList: { toggle() {}, remove() {} } };
  const G = create({ area: 'quarter', keep: { ...vaulted(), area: 'quarter', check: 0 } }), hud = createHud(el), numbers = () => [...html.matchAll(/<b>(\d+)<\/b>/g)].map(m => +m[1]);
  hud.reset(G); G.keep.coins.push('coin-q-made-1'); step(G, {}); hud.look(G);
  assert.deepEqual(numbers(), [2], 'the purse goes along, the teeth and grave goods of the cemetery do not');
  assert.equal(html.match(/<span/g).length, 1);
  G.keep.teeth.push('quarter-1'); hud.look(G);
  assert.deepEqual(numbers(), [2, 1]);
});

test('the quarter has its own end card and counts its own', () => {
  const counts = { t: '1:00', d: 0, z: 1, c: 2, n: 60, g: 2, zn: 3, gn: 2 };
  assert.equal(T('end_quarter'), 'Madame Splint ruht. Die Pferde haben Feierabend.');
  assert.equal(T('stats', counts), 'Zeit 1:00 · auseinandergefallen: 0× · Zähne 1 von 3 · Münzen 2 von 60 · Tote bedient: 2 von 2');
  assert.deepEqual([T('move'), T('area_quarter')], ['Umzug. Bitte Kopf festhalten.', 'Totengräberviertel']);
  setLang(false);
  assert.equal(T('stats', counts), 'Time 1:00 · fell apart: 0× · Teeth 1 of 3 · Coins 2 of 60 · Dead served: 2 of 2');
  assert.deepEqual([T('move'), T('area_quarter')], ['Moving house. Please hold on to your head.', 'Undertakers’ Quarter']);
  setLang(true);
  for (const id of ['cemetery', 'quarter']) assert.ok(TX[`area_${id}`], id);
});
