// The level enhancer: one pure, deterministic function that dresses a level by fixed rules (lanterns, badges, candles, bellbats,
// thuribles, moths), each candidate put in with placeEntity and kept only if the level check says nothing new about it. It only
// adds. It is tested on the practice yard without its entities, on a bare level and on the odd ones: empty, one long flat floor,
// a monster every 300 px, four stages high.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/level-file.js');
require('../../demos/vesper-lines/builder.js');
require('../../demos/vesper-lines/enhance.js');
require('../../demos/vesper-lines/builder-ui.js');
const B = globalThis.VesperBuilder;
const E = globalThis.VesperEnhance;
const game = globalThis.VesperPlay;
const yard = globalThis.VesperLevels.practiceYard;

const kinds = ['lantern', 'badge', 'candle', 'bellbat', 'thurible', 'moth'];
const monsterTypes = ['candle', 'bellbat', 'thurible', 'moth', 'gargoyle'];
const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const deepFreeze = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(deepFreeze); } return v; };
// A plain level (no set pieces of the crossing) of the given parts.
function made({ platforms = [], shelves = [], entities = [], width = 4000, start = { x: 100, y: 409 }, top } = {}) {
  const l = structuredClone(yard);
  Object.assign(l, { id: 'made', width, start, platforms, shelves, entities });
  if (top !== undefined) l.top = top;
  return l;
}
const stripped = () => Object.assign(structuredClone(yard), { entities: [] });
const warns = level => new Map(B.checkLevel(level).map(w => [w.id, w.severity]));
// No new warning, except the info a badge on a spear-only stone is meant to bring ("needs a spear step").
function assertNoNewWarning(before, after, what = '') {
  const was = warns(before), now = warns(after);
  for (const [id, severity] of now) if (!was.has(id)) assert.ok(severity === 'info' && id.startsWith('spear:'), what + 'new warning ' + id + ' (' + severity + ')');
}
const typeCounts = level => Object.fromEntries(kinds.map(k => [k, level.entities.filter(e => e.type === k).length]));
const lightsOf = level => [level.start.x, ...level.entities.filter(e => e.type === 'lantern').map(e => e.x)];
const monstersOf = level => level.entities.filter(e => monsterTypes.includes(e.type));
function assertNoAmbush(level, ignore = () => false) {
  const lights = lightsOf(level);
  for (const m of monstersOf(level).filter(e => !ignore(e))) {
    for (const l of lights) assert.ok(!(m.x >= l && m.x <= l + 300), m.type + ' ' + m.id + ' at ' + m.x + ' stands within 300 px after the light at ' + l);
  }
}
const same = (a, b) => assert.deepEqual(a, b);

test('the practice yard without its entities: lanterns, no ambush, no new warning, `added` is the difference', () => {
  const before = stripped();
  deepFreeze(before);
  const r = E.enhance(before);
  assert.ok(r.undo, 'there was something to add');
  assert.ok(r.added.lantern >= 1, 'at least one lantern');
  assert.deepEqual(Object.keys(r.added).sort(), [...kinds].sort(), 'counts for the six things, nothing else (the gargoyle is not part of the rules)');
  assertNoAmbush(r.level);
  assertNoNewWarning(before, r.level);
  const diff = typeCounts(r.level);
  for (const k of kinds) assert.equal(r.added[k], diff[k] - typeCounts(before)[k], 'added.' + k + ' matches the entities the level gained');
  assert.equal(r.level.entities.length, kinds.reduce((n, k) => n + r.added[k], 0), 'nothing else was added');
  assert.equal(r.level.entities.filter(e => e.type === 'gargoyle').length, 0, 'the gargoyle card is not placed');
  assert.ok(r.added.badge >= 1, 'the spear wall and the high stone ask for a badge');
});

test('it only adds: the old level is not changed, every old entity and part is still there as it was', () => {
  const before = deepFreeze(structuredClone(yard));
  const r = E.enhance(before);
  for (const e of before.entities) same(r.level.entities.find(q => q.id === e.id), e);
  same(r.level.platforms, before.platforms);
  same(r.level.shelves, before.shelves);
  same(r.level.start, before.start);
  const bare = E.enhance(deepFreeze(stripped()));
  assert.ok(bare.level !== undefined);
});

test('one undo record takes the whole enhancement back', () => {
  const before = stripped();
  const r = E.enhance(before);
  assert.ok(r.undo && r.undo.before);
  const taken = B.undo(B.record(B.history(), r.undo));
  same(taken.level, before);
  assert.equal(taken.history.records.length, 0, 'one record, one undo');
});

test('a second press adds nothing and gives no undo', () => {
  for (const level of [stripped(), structuredClone(yard), structuredClone(globalThis.VesperLevels.monsterYard)]) {
    const first = E.enhance(level), second = E.enhance(first.level);
    assert.equal(second.undo, null, level.id + ': no undo');
    for (const k of kinds) assert.equal(second.added[k], 0, level.id + ': nothing of ' + k);
    same(second.level, first.level);
  }
});

test('the same level always gives the same enhancement', () => {
  const a = E.enhance(stripped()), b = E.enhance(stripped());
  same(a, b);
  const c = E.enhance(deepFreeze(stripped()));
  same(c, a);
});

test('a Bellbat fits under exactly one ceiling and gets exactly one', () => {
  // Three short stones (no candle or censer fits), a ceiling 159 px over the middle one and one 60 px over the last.
  const level = made({
    platforms: [ground('a', 0, 300, 409), ground('b', 400, 700, 409), ground('c', 800, 1000, 409), block('roof', 450, 650, 150, 250), block('low', 810, 990, 300, 349)],
    entities: [{ id: 'bell', type: 'bell', x: 950, y: 409 }],
    width: 1100,
  });
  const r = E.enhance(level);
  assert.equal(r.added.bellbat, 1);
  const bat = r.level.entities.find(e => e.type === 'bellbat');
  assert.equal(bat.y, 250, 'it hangs from the underside of the roof');
  assert.ok(bat.x >= 450 && bat.x <= 650);
  assertNoNewWarning(level, r.level);
  assert.equal(E.enhance(r.level).added.bellbat, 0, 'at most one per ceiling');
  // A ceiling that already has a bat (from anywhere along it) gets none.
  const had = made({ platforms: level.platforms, entities: [...level.entities, { id: 'mine', type: 'bellbat', x: 640, y: 250, face: 1 }], width: 1100 });
  assert.equal(E.enhance(had).added.bellbat, 0);
});

test('lanterns come at fair distances on one long flat floor, and nothing stands within 300 px after one', () => {
  const level = made({ platforms: [ground('floor', 0, 5000, 409)], entities: [{ id: 'bell', type: 'bell', x: 4800, y: 409 }], width: 5000 });
  const r = E.enhance(level);
  const lights = lightsOf(r.level).sort((a, b) => a - b);
  assert.ok(lights.length >= 4);
  for (let i = 1; i < lights.length; i++) assert.ok(lights[i] - lights[i - 1] <= 900, 'no 900 px without a light: ' + lights);
  assert.ok(Math.max(...lights) <= 4800 - 200 + 1, 'no lantern crowds the bell');
  assertNoAmbush(r.level);
  assertNoNewWarning(level, r.level);
  assert.equal(r.added.badge, 0, 'a flat floor has no place that takes effort');
  assert.equal(E.enhance(r.level).undo, null);
  assert.ok(r.added.candle >= 1, 'a flat stretch gets a guard');
  const guard = r.level.entities.find(e => e.type === 'candle');
  assert.ok(Number.isFinite(guard.min) && Number.isFinite(guard.max), 'its patrol is bounded, so it never walks into a respawn');
});

test('an empty level takes nothing and breaks nothing', () => {
  const level = made({});
  const r = E.enhance(level);
  assert.equal(r.undo, null);
  same(r.level, level);
  for (const k of kinds) assert.equal(r.added[k], 0);
  const noStone = made({ platforms: [ground('far', 2000, 2600, 409)], width: 3000 });
  assert.equal(E.enhance(noStone).undo, null, 'no stone under the start: nothing to reason about, nothing added');
});

test('a level that already has a monster every 300 px gets no monster', () => {
  const entities = [{ id: 'bell', type: 'bell', x: 4800, y: 409 }];
  for (let x = 500, n = 0; x <= 4600; x += 300, n++) entities.push({ id: 'c' + n, type: 'candle', x, y: 409, face: 1, min: x - 40, max: x + 40 });
  const level = made({ platforms: [ground('floor', 0, 5000, 409)], entities, width: 5000 });
  const r = E.enhance(level);
  for (const k of ['candle', 'bellbat', 'thurible', 'moth']) assert.equal(r.added[k], 0, 'no ' + k);
  assertNoNewWarning(level, r.level);
  for (const e of r.level.entities.filter(e => e.type === 'lantern')) {
    assert.ok(!level.entities.some(m => m.type === 'candle' && Math.abs(m.x - e.x) < 300), 'a lantern ' + e.x + ' never lands next to an old guard');
  }
  assert.equal(E.enhance(r.level).undo, null);
});

test('a lantern comes before an old monster group, and not within 300 px of it', () => {
  const level = made({ platforms: [ground('floor', 0, 5000, 409)], width: 5000,
    entities: [{ id: 'g1', type: 'candle', x: 2600, y: 409, face: 1, min: 2550, max: 2650 }, { id: 'bell', type: 'bell', x: 4800, y: 409 }] });
  const r = E.enhance(level);
  const before = r.level.entities.filter(e => e.type === 'lantern' && e.x < 2600).map(e => e.x);
  assert.ok(before.some(x => x <= 2300 && x >= 1700), 'a lantern 300 to 900 px ahead of the group: ' + before);
  assertNoAmbush(r.level, e => e.id === 'g1');
  assert.ok(!r.level.entities.some(e => e.type === 'lantern' && e.x > 2300 && e.x < 2900), 'none right at the group');
});

test('a level four stages high: nothing harmful, nothing in a ceiling or an ambush, and a second press adds nothing', () => {
  // A climb of ledges up to y -1680 (four stages in all), a wide floor and a few narrow steps.
  const platforms = [ground('floor', 0, 1300, 409)];
  const shelves = [];
  for (let i = 0; i < 12; i++) platforms.push(ground('ledge-' + i, 1180 + (i % 2) * 120 + i * 40, 1180 + (i % 2) * 120 + i * 40 + 240, 409 - (i + 1) * 90));
  platforms.push(ground('top', 1900, 2900, -690));
  for (let i = 0; i < 6; i++) shelves.push(shelf('s' + i, 2000 + i * 60, 2100 + i * 60, 409 - (i + 1) * 40));
  const level = made({ platforms, shelves, entities: [{ id: 'bell', type: 'bell', x: 2800, y: -690 }], width: 3000, top: -1680 });
  const r = E.enhance(deepFreeze(level));
  assertNoNewWarning(level, r.level);
  assertNoAmbush(r.level);
  assert.ok(r.undo && kinds.reduce((n, k) => n + r.added[k], 0) >= 3, 'the tall level gets dressed too: ' + JSON.stringify(r.added));
  const second = E.enhance(r.level);
  assert.equal(second.undo, null);
  same(second.level, r.level);
  assert.equal(r.level.top, -1680, 'the height is kept');
  for (const e of r.level.entities.filter(e => e.type === 'lantern' || e.type === 'badge')) {
    assert.ok(game.compile(r.level).surfaces.some(f => f.y === e.y && e.x >= f.x1 && e.x <= f.x2), e.id + ' stands on a stone');
  }
});

test('badges: one on a stone that needs a spear step, one on the highest stone of a stretch, at most six, and no crowding', () => {
  const r = E.enhance(stripped());
  const badges = r.level.entities.filter(e => e.type === 'badge');
  assert.ok(badges.length >= 1 && badges.length <= 6);
  assert.ok(badges.some(b => b.y === 224), 'on top of the spear yard wall, as the hand-built level has it');
  // Many such stones: more than six are never added, and a second press stays quiet.
  const platforms = [ground('floor', 0, 8000, 409)];
  for (let i = 0; i < 10; i++) platforms.push(block('wall-' + i, 600 + i * 700, 680 + i * 700, 224, 302));
  const level = made({ platforms, width: 8000, entities: [{ id: 'bell', type: 'bell', x: 7900, y: 409 }] });
  const many = E.enhance(level);
  assert.ok(many.added.badge <= 6, 'at most six badges in the level: ' + many.added.badge);
  assertNoNewWarning(level, many.level);
  assert.equal(E.enhance(many.level).undo, null);
});

test('candle guards and censers: only on flat stretches, with room, never in the way of a respawn', () => {
  const r = E.enhance(stripped());
  assertNoAmbush(r.level);
  for (const e of r.level.entities.filter(e => e.type === 'thurible')) {
    assert.ok(game.compile(r.level).surfaces.some(f => f.y - 180 === e.y && e.x >= f.x1 && e.x <= f.x2), 'a thurible hangs 180 px above a stone');
  }
  const all = monstersOf(r.level);
  for (const a of all) for (const b of all) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= 400, a.id + ' and ' + b.id + ' are closer than 400 px');
});

test('Moths hang over wide gaps', () => {
  const level = made({ platforms: [ground('a', 0, 600, 409), ground('b', 750, 2100, 409)], width: 2200, entities: [{ id: 'bell', type: 'bell', x: 2050, y: 409 }] });
  const r = E.enhance(level);
  assert.ok(r.added.moth >= 1);
  const moth = r.level.entities.find(e => e.type === 'moth');
  assert.ok(moth.x > 600 && moth.x < 750, 'over the gap');
  assert.ok(moth.y < 409);
  assertNoNewWarning(level, r.level);
});

test('the editor button path: Enhance level is one undo step with counts in the note, and a second press says nothing was added', () => {
  const s = game.create({ level: stripped() });
  s.god = true;
  const ed = globalThis.VesperBuilderUI.create({ world: () => s, changed: () => {}, now: () => 1000 });
  const first = JSON.stringify(s.level);
  assert.equal(ed.enhance(), true);
  assert.match(ed.state.note, /^Added \d+ /, ed.state.note);
  assert.match(ed.state.note, /lantern/);
  assert.equal(ed.state.history.records.length, 1);
  assert.equal(ed.enhance(), false);
  assert.equal(ed.state.history.records.length, 1, 'a second press records nothing');
  assert.match(ed.state.note, /Nothing/);
  ed.undo();
  assert.equal(JSON.stringify(s.level), first, 'one undo takes it all back');
});

// A small seeded generator (no Math.random: the same seeds give the same levels on every run).
function seeded(seed) { let n = seed >>> 0; return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; }; }
function hand(seed) {
  const rnd = seeded(seed), pick = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const platforms = [], shelves = [], entities = [];
  let x = 0, y = 409;
  for (let i = 0; i < pick(4, 14); i++) {
    const w = pick(8, 60) * 10, gap = i ? pick(0, 14) * 10 : 0;
    y = Math.min(409, Math.max(160, y + pick(-3, 3) * 30));
    x += gap;
    platforms.push(ground('g' + i, x, x + w, y));
    if (rnd() < 0.3) platforms.push(block('r' + i, x + 20, x + w - 20, y - 200, y - 150));
    if (rnd() < 0.2) shelves.push(shelf('h' + i, x, x + w, y - 90));
    if (rnd() < 0.25) entities.push({ id: 'old' + i, type: ['candle', 'moth', 'thurible'][pick(0, 2)], x: x + w / 2, y: y - (rnd() < 0.5 ? 0 : 150), face: 1 });
    x += w;
  }
  for (const e of entities) if (e.type === 'candle') e.y = platforms.find(p => p.id === 'g' + e.id.slice(3)).y;
  entities.push({ id: 'end', type: 'bell', x: x - 30, y: platforms.at(-1).y });
  return made({ platforms, shelves, entities, width: x + 100, start: { x: 60, y: platforms[0].y } });
}
test('on forty hand-made levels: no new warning, no new monster within 300 px after a light, deterministic, and a second press adds nothing', () => {
  let dressed = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const level = hand(seed), r = E.enhance(deepFreeze(structuredClone(level))), again = E.enhance(structuredClone(level));
    same(again, r);
    assertNoNewWarning(level, r.level, 'seed ' + seed + ': ');
    assertNoAmbush(r.level, e => level.entities.some(o => o.id === e.id));
    for (const o of level.entities) same(r.level.entities.find(e => e.id === o.id), o);
    const second = E.enhance(r.level);
    assert.equal(second.undo, null, 'seed ' + seed + ' second press: ' + JSON.stringify(second.added));
    if (r.undo) dressed++;
  }
  assert.ok(dressed >= 20, 'most of them get something: ' + dressed);
});

test('a Thurible hangs 180 px above a flat stretch with room for it and no ceiling', () => {
  const level = made({ platforms: [ground('a', 0, 700, 409)], width: 800, entities: [{ id: 'bell', type: 'bell', x: 690, y: 409 }] });
  const r = E.enhance(level);
  assert.equal(r.added.thurible, 1);
  assert.equal(r.added.candle, 0, 'the free stretch is too short for a guard');
  const t = r.level.entities.find(e => e.type === 'thurible');
  assert.equal(t.y, 409 - 180);
  assert.ok(t.x > 400 && t.x < 700);
  assertNoNewWarning(level, r.level);
  const roofed = made({ platforms: [ground('a', 0, 700, 409), block('roof', 380, 700, 150, 250)], width: 800, entities: [{ id: 'bell', type: 'bell', x: 690, y: 409 }] });
  assert.equal(E.enhance(roofed).added.thurible, 0, 'no censer under a ceiling');
});

test('the highest stone of each 1200 px gets a badge, with no spear step needed', () => {
  const level = made({ platforms: [ground('floor', 0, 3000, 409), ground('ledge', 1300, 1500, 330)], width: 3000, entities: [{ id: 'bell', type: 'bell', x: 2900, y: 409 }] });
  assert.ok(!B.checkLevel(level).some(w => w.id.startsWith('spear:')));
  const r = E.enhance(level);
  const badges = r.level.entities.filter(e => e.type === 'badge');
  assert.equal(r.added.badge, 1);
  assert.equal(badges[0].y, 330, 'on the ledge');
  assert.ok(badges[0].x >= 1300 && badges[0].x <= 1500);
  assertNoNewWarning(level, r.level);
});

test('a level that already holds six badges gets no more, and a second press adds nothing', () => {
  const platforms = [ground('floor', 0, 8000, 409), block('wall', 3000, 3080, 224, 302), ground('ledge', 5000, 5200, 330)];
  const entities = [{ id: 'bell', type: 'bell', x: 7900, y: 409 }];
  for (let i = 0; i < 6; i++) entities.push({ id: 'b' + i, type: 'badge', x: 300 + i * 40, y: 409 });
  const level = made({ platforms, entities, width: 8000 });
  const r = E.enhance(level);
  assert.equal(r.added.badge, 0);
  assert.equal(E.enhance(r.level).undo, null);
});

test('an old candle with a patrol range counts by its whole range: no lantern within 300 px of it', () => {
  const level = made({ platforms: [ground('floor', 0, 5000, 409)], width: 5000,
    entities: [{ id: 'g', type: 'candle', x: 2000, y: 409, face: 1, min: 1700, max: 2300 }, { id: 'bell', type: 'bell', x: 4800, y: 409 }] });
  const r = E.enhance(level);
  for (const e of r.level.entities.filter(e => e.type === 'lantern')) assert.ok(e.x <= 1400 || e.x >= 2600, 'lantern at ' + e.x);
  assert.equal(E.enhance(r.level).undo, null);
});

test('a lantern Enhance adds never stands where a scarab can see a courier who idles on it', () => {
  for (const type of ['scarab', 'scarablet']) {
    const level = made({ platforms: [ground('floor', 0, 3200, 409)], entities: [{ id: 's1', type, x: 1500, y: 409, face: -1 }] });
    const r = E.enhance(level);
    const lanterns = r.level.entities.filter(e => e.type === 'lantern');
    assert.ok(lanterns.length > 0, type + ': Enhance added a lantern');
    for (const l of lanterns) {
      const s = game.create({ level: r.level });
      s.god = true;
      Object.assign(s.player, { x: l.x, y: l.y, grounded: true, vy: 0 });
      for (let i = 0; i < 900; i++) {
        Object.assign(s.player, { x: l.x, y: l.y, grounded: true, vy: 0 });
        game.step(s, {});
        const m = s.monsters.find(q => q.id === 's1');
        assert.equal(m.phase, 'walk', type + ' left walk at tick ' + i + ' for a courier idling on the lantern at ' + l.x);
      }
    }
  }
});

test('no lantern Enhance adds stands within 620 px west of a Bell Warden (its wake range)', () => {
  const level = made({ platforms: [ground('floor', 0, 3200, 409)], width: 3200,
    entities: [{ id: 'w', type: 'warden', x: 2000, y: 409, face: -1 }, { id: 'bell', type: 'bell', x: 3000, y: 409 }] });
  const r = E.enhance(level);
  const lanterns = r.level.entities.filter(e => e.type === 'lantern');
  assert.ok(lanterns.length > 0, 'Enhance added a lantern');
  for (const l of lanterns) assert.ok(!(l.x > 2000 - 620 && l.x < 2000), 'lantern at ' + l.x + ' is inside the wake range');
  assert.equal(E.enhance(r.level).undo, null);
});
