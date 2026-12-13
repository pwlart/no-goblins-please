// The builder core: pure edit operations on level data. Each edit returns a new level and an undo record,
// the inputs are deep-frozen VesperLevels data and are never touched, and undo gives the previous level back
// exactly. rebuild() and placeCourier() in play.js apply an edited level to a running state.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/level-file.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const crossing = globalThis.VesperLevels.crossing;

const ground = (id, x1, x2, y, layer = 'path') => ({ id, kind: 'ground', layer, x1, x2, y });
const block = (id, x1, x2, y, bottom, layer = 'path') => ({ id, kind: 'block', layer, x1, x2, y, bottom });
const shelf = (id, x1, x2, y, layer = 'path') => ({ id, kind: 'shelf', layer, x1, x2, y });
const deepFreeze = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(deepFreeze); } return v; };
// A small frozen level: a long floor, the crossing's roost span and perch, and whatever the test adds.
function yard(parts = [], shelves = [], entities = []) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', 0, 2000, 409), ground('toad-span', 2100, 2500, 389), ...parts];
  level.shelves = [shelf('perch', 2168, 2232, 284), ...shelves];
  level.entities = entities;
  level.belfry.lantern = 'none';
  return deepFreeze(level);
}
const json = v => JSON.stringify(v);
const idle = {};
const run = (s, ticks, input = idle, each = () => {}) => { for (let i = 0; i < ticks; ++i) { game.step(s, input); each(s); } return s; };
const partIds = level => game.partsOf(level).map(p => p.id);
const byId = (level, id) => game.partsOf(level).find(p => p.id === id);
const entity = (level, id) => game.compile(level).monsters.concat(level.entities).find(e => e.id === id);

// Every edit must undo exactly and leave its input alone.
function exact(level, edit) {
  const before = json(level), copy = structuredClone(level);
  const r = edit(level);
  assert.ok(r.undo, 'the edit changed something');
  assert.equal(json(level), before, 'the input level is untouched');
  assert.notEqual(r.level, level, 'a new level');
  assert.notDeepEqual(r.level, copy, 'the edit changed the level');
  assert.deepEqual(B.undo(B.record(B.history(), r.undo)).level, copy, 'undo restores the previous level exactly');
  game.compile(r.level);
  return r;
}

test('snap puts a point on the 10 px grid and never returns negative zero', () => {
  assert.deepEqual(B.snap({ x: 14, y: 16 }), { x: 10, y: 20 });
  assert.deepEqual(B.snap({ x: 25, y: 405 }), { x: 30, y: 410 });
  assert.deepEqual(B.snap({ x: 3, y: -4 }), { x: 0, y: 0 });
  assert.ok(Object.is(B.snap({ x: -3, y: -4 }).x, 0));
  assert.equal(B.grid, 10);
});

test('addPart adds ground and blocks to the platforms and shelves to the shelves, with fresh ids', () => {
  const level = yard();
  const g = exact(level, l => B.addPart(l, { kind: 'ground', x1: 600, x2: 800, y: 350 }));
  assert.deepEqual(byId(g.level, g.id), { id: g.id, kind: 'ground', layer: 'path', x1: 600, x2: 800, y: 350 });
  assert.ok(g.level.platforms.some(p => p.id === g.id));
  const s = B.addPart(g.level, { kind: 'shelf', layer: 'back', x1: 900, x2: 800, y: 300 });
  assert.deepEqual(byId(s.level, s.id), { id: s.id, kind: 'shelf', layer: 'back', x1: 800, x2: 900, y: 300 }, 'swapped ends are put in order');
  assert.ok(s.level.shelves.some(p => p.id === s.id));
  const b = B.addPart(s.level, { kind: 'block', layer: 'front', x1: 1000, x2: 1100, y: 330, bottom: 380 });
  assert.deepEqual(byId(b.level, b.id), { id: b.id, kind: 'block', layer: 'front', x1: 1000, x2: 1100, y: 330, bottom: 380 });
  const again = B.addPart(b.level, { kind: 'ground', x1: 600, x2: 800, y: 350 });
  assert.equal(new Set(partIds(again.level)).size, partIds(again.level).length, 'ids stay unique');
  assert.equal(B.addPart(level, { kind: 'block', x1: 1000, x2: 1100, y: 330 }).level.platforms.at(-1).bottom, 330 + crossing.capDepth,
    'a block without a bottom is as deep as a cap');
});

test('addPart refuses what is not a part, and keeps parts inside the world', () => {
  const level = yard();
  for (const bad of [{ kind: 'wall', x1: 0, x2: 100, y: 100 }, { kind: 'ground', x1: 100, x2: 104, y: 100 },
    { kind: 'ground', layer: 'sky', x1: 100, x2: 200, y: 100 }, { kind: 'ground', x1: NaN, x2: 200, y: 100 },
    { kind: 'block', x1: 100, x2: 200, y: 100, bottom: 103 }]) {
    const r = B.addPart(level, bad);
    assert.equal(r.undo, null, JSON.stringify(bad));
    assert.equal(r.level, level, 'a refused edit returns the same level');
  }
  const wide = B.addPart(level, { kind: 'ground', x1: -50, x2: crossing.width + 50, y: 300 });
  assert.deepEqual([byId(wide.level, wide.id).x1, byId(wide.level, wide.id).x2], [0, crossing.width]);
});

test('hitTest picks entities first, then front, path and back parts', () => {
  const level = yard([ground('low', 100, 400, 350), block('mid', 150, 250, 300, 380, 'front'), ground('far', 100, 400, 340, 'back')],
    [shelf('board', 120, 220, 290)], [{ id: 'c1', type: 'candle', x: 500, y: 409, face: 1 }]);
  assert.deepEqual(B.hitTest(level, { x: 500, y: 400 }), { what: 'entity', id: 'c1', item: level.entities[0] });
  assert.equal(B.hitTest(level, { x: 200, y: 360 }).id, 'mid', 'front before path and back');
  assert.equal(B.hitTest(level, { x: 350, y: 360 }).id, 'low', 'path before back');
  assert.equal(B.hitTest(level, { x: 380, y: 345 }).id, 'far', 'back where nothing else is');
  assert.equal(B.hitTest(level, { x: 170, y: 293 }).id, 'board', 'a shelf is a thin board you can still click');
  assert.equal(B.hitTest(level, { x: 170, y: 270 }), null);
  assert.equal(B.hitTest(level, { x: 5000, y: 360 }), null);
  const r = B.hitTest(level, { x: 200, y: 360 });
  assert.equal(r.what, 'part');
  assert.equal(r.item, byId(level, 'mid'));
  // Ground fills down to the stage floor. A block is solid only to its bottom.
  assert.equal(B.hitTest(level, { x: 120, y: 500 }).id, 'low');
  assert.equal(B.hitTest(yard([block('b', 100, 200, 300, 330)]), { x: 150, y: 340 }), null);
  // The crossing's own things can be found: its candle, its lantern and its niche badge.
  assert.equal(B.hitTest(crossing, { x: 1570, y: 380 }).id, 'candle-watch');
  assert.equal(B.hitTest(crossing, { x: 795, y: 350 }).id, 'lantern-raised');
  assert.equal(B.hitTest(crossing, { x: 905, y: 205 }).id, 'niche-badge');
  assert.equal(B.hitTest(crossing, { x: 905, y: 260 }).id, 'niche');
});

test('erase cuts a part in two where the point is inside it', () => {
  const level = yard([ground('hill', 600, 1000, 350, 'back')]);
  const r = exact(level, l => B.erase(l, { x: 800, y: 380 }, 20));
  const left = byId(r.level, 'hill'), right = r.level.platforms.at(-1);
  assert.deepEqual(left, { id: 'hill', kind: 'ground', layer: 'back', x1: 600, x2: 780, y: 350 }, 'the left piece keeps the id');
  assert.deepEqual(right, { ...right, kind: 'ground', layer: 'back', x1: 820, x2: 1000, y: 350 });
  assert.notEqual(right.id, 'hill');
  assert.equal(game.partsOf(r.level).length, game.partsOf(level).length + 1);
  // Blocks and shelves are cut the same way; slivers narrower than a grid cell are dropped.
  const mixed = yard([block('b', 100, 300, 300, 340)], [shelf('s', 500, 620, 300)]);
  const b = B.erase(mixed, { x: 105, y: 320 }, 20).level;
  assert.deepEqual([byId(b, 'b').x1, byId(b, 'b').x2], [125, 300], 'a cut at the edge trims');
  const s = B.erase(mixed, { x: 560, y: 302 }, 70).level;
  assert.equal(byId(s, 's'), undefined, 'a cut wider than the part removes it');
});

test('erase trims a part the circle only touches, and takes entities before parts', () => {
  const level = yard([block('b', 100, 200, 300, 340), ground('hill', 600, 1000, 350, 'front')],
    [], [{ id: 'c1', type: 'candle', x: 650, y: 350, face: 1 }]);
  // The first rule said "cuts a part in two when the point is inside it, else removes it". Dragging an eraser along a ground
  // line took the whole neighbouring piece with the second step, so the rule is refined: only what the circle covers goes.
  const touch = exact(level, l => B.erase(l, { x: 220, y: 320 }, 25));
  assert.deepEqual([byId(touch.level, 'b').x1, byId(touch.level, 'b').x2], [100, 195], 'cut back to where the circle reaches');
  assert.ok(byId(touch.level, 'hill'));
  const far = B.erase(level, { x: 300, y: 320 }, 25);
  assert.equal(far.undo, null, 'nothing under the eraser');
  // The candle stands on the hill: the eraser takes the candle and leaves the stone.
  const c = exact(level, l => B.erase(l, { x: 650, y: 330 }, 10));
  assert.deepEqual(c.level.entities, []);
  assert.ok(byId(c.level, 'hill'));
  assert.deepEqual(byId(c.level, 'hill'), byId(level, 'hill'));
});

test('erase removes a part whole only when the circle covers all of it or the part is smaller than the eraser', () => {
  const level = yard([ground('small', 700, 720, 350), block('inside', 300, 330, 300, 340), ground('long', 1200, 1600, 350)]);
  // Smaller than the eraser (20 px against a 20 px radius): a touch takes it.
  assert.equal(byId(exact(level, l => B.erase(l, { x: 735, y: 360 }, 20)).level, 'small'), undefined);
  // Fully inside the circle.
  assert.equal(byId(exact(level, l => B.erase(l, { x: 315, y: 320 }, 20)).level, 'inside'), undefined);
  // A long part is not: the circle on its end shortens it.
  const end = exact(level, l => B.erase(l, { x: 1195, y: 360 }, 20)).level;
  assert.deepEqual([byId(end, 'long').x1, byId(end, 'long').x2], [1215, 1600]);
  // Above or beside the part at a distance of the radius, the chord is a point: nothing is cut.
  assert.equal(B.erase(level, { x: 1400, y: 330 }, 20).undo, null);
});

test('an erase stroke along a ground line cuts one stretch out of it and leaves the rest', () => {
  const level = yard([ground('line', 600, 1400, 350)]);
  let now = level;
  const stroke = [];
  for (let x = 800; x <= 840; x += 8) { const r = B.erase(now, { x, y: 350 }, 12); now = r.level; stroke.push(r.undo); }
  assert.ok(stroke.every(Boolean), 'every step takes something');
  const pieces = now.platforms.filter(p => p.y === 350).sort((a, b) => a.x1 - b.x1);
  assert.deepEqual(pieces.map(p => [p.x1, p.x2]), [[600, 788], [852, 1400]], 'the stretch the circle crossed, and nothing more');
  // Undone step by step, the line is exactly as it was.
  let back = now;
  for (const rec of stroke.reverse()) back = B.undo({ limit: 9, records: [rec] }).level;
  assert.equal(json(back), json(level));
});

test('erase never breaks the crossing: set pieces survive, ordinary parts and entities go', () => {
  const noBadge = B.erase(crossing, { x: 905, y: 215 }, 6).level;
  const { badge, ...nicheOnly } = crossing.niche;
  assert.ok(badge);
  assert.deepEqual(noBadge.niche, nicheOnly, 'the niche badge is an entity and can be erased');
  assert.equal(B.erase(crossing, { x: 905, y: 260 }, 5).undo, null, 'the niche is a feature and stays');
  assert.equal(B.erase(crossing, { x: 3600, y: 316 }, 5).undo, null, 'so does the belfry gallery');
  assert.equal(B.erase(crossing, { x: 1500, y: 324 }, 5).undo, null, 'and the watch gallery');
  // The roost span can be cut but never lost, even by a huge eraser.
  const cut = B.erase(crossing, { x: 2200, y: 400 }, 30).level;
  assert.ok(byId(cut, 'toad-span'));
  const bare = B.erase(crossing, { x: 2200, y: 400 }, 3000).level;
  assert.deepEqual(bare.entities, [], 'the first sweep takes the entities');
  const swept = B.erase(bare, { x: 2200, y: 400 }, 3000).level;
  assert.ok(game.compile(swept).toadSpan && byId(swept, 'toad-span') && byId(swept, 'perch') && byId(swept, 'niche'));
  assert.equal(byId(swept, 'west-bank'), undefined, 'the second sweep takes the ordinary parts');
  game.step(game.create({ level: swept }));
  // A lantern is erased as an entity; a cut moves its span to the piece it stands on.
  assert.equal(B.erase(crossing, { x: 795, y: 360 }, 5).level.entities.some(e => e.id === 'lantern-raised'), false);
  const cutSpan = B.erase(crossing, { x: 760, y: 400 }, 20).level;
  const right = cutSpan.platforms.find(p => p.x1 === 780 && p.y === 379);
  assert.ok(right, 'the right piece of the raised span');
  assert.equal(cutSpan.entities.find(e => e.id === 'lantern-raised').span, right.id, 'the lantern follows its stone');
  assert.equal(byId(cutSpan, 'raised-span').x2, 740);
});

test('removeItem deletes the selected part or entity, keeps references valid and refuses set pieces', () => {
  const level = yard([ground('hill', 600, 1000, 350)], [], [
    { id: 'lamp', type: 'lantern', x: 700, y: 350, span: 'hill' }, { id: 'c1', type: 'candle', x: 650, y: 350, face: 1 }]);
  const r = exact(level, l => B.removeItem(l, 'hill'));
  assert.equal(byId(r.level, 'hill'), undefined);
  assert.equal(r.level.entities.find(e => e.id === 'lamp').span, undefined, 'the lantern lost its span');
  const e = exact(level, l => B.removeItem(l, 'c1'));
  assert.equal(e.level.entities.length, 1);
  assert.equal(exact(crossing, l => B.removeItem(l, 'niche-badge')).level.niche.badge, undefined);
  for (const id of ['niche', 'watch-gallery', 'bell-gallery-2', 'toad-span', 'perch', 'nothing'])
    assert.equal(B.removeItem(crossing, id).undo, null, id);
  // A level that lost its lantern still respawns: no checkpoint beyond the lanterns left.
  const rebuilt = game.create({ level: crossing });
  rebuilt.checkpoint = 2; rebuilt.level = B.removeItem(crossing, 'lantern-raised').level; game.rebuild(rebuilt);
  assert.equal(rebuilt.checkpoint, 1);
});

test('movePart moves parts, the niche with its badge, and refuses to leave the world', () => {
  const level = yard([ground('hill', 600, 1000, 350), block('b', 100, 200, 300, 340)]);
  const hill = exact(level, l => B.movePart(l, 'hill', 40, -20));
  assert.deepEqual(byId(hill.level, 'hill'), ground('hill', 640, 1040, 330));
  const b = exact(level, l => B.movePart(l, 'b', -20, 30));
  assert.deepEqual(byId(b.level, 'b'), block('b', 80, 180, 330, 370), 'a block keeps its depth');
  const edge = B.movePart(level, 'hill', 5000, 0);
  assert.equal(byId(edge.level, 'hill').x2, crossing.width, 'moved no further than the end of the world');
  assert.equal(byId(B.movePart(level, 'hill', -5000, 0).level, 'hill').x1, 0);
  assert.equal(B.movePart(level, 'hill', 0, 0).undo, null);
  assert.equal(B.movePart(level, 'nothing', 10, 0).undo, null);
  const niche = exact(crossing, l => B.movePart(l, 'niche', 30, -10));
  assert.deepEqual([niche.level.niche.x1, niche.level.niche.y, niche.level.niche.bottom], [897, 214, 292]);
  assert.deepEqual([niche.level.niche.badge.x, niche.level.niche.badge.y], [935, 214], 'the badge goes with its niche');
  // Set pieces can be moved like any part.
  exact(crossing, l => B.movePart(l, 'watch-gallery', 0, -20));
  exact(crossing, l => B.movePart(l, 'bell-gallery-1', 10, 0));
  exact(crossing, l => B.movePart(l, 'toad-span', 20, 0));
});

test('resizePart changes the width of any part and the depth of a block', () => {
  const level = yard([block('b', 100, 200, 300, 340), ground('hill', 600, 1000, 350)], [shelf('s', 400, 450, 300)]);
  assert.deepEqual(byId(exact(level, l => B.resizePart(l, 'b', { width: 150 })).level, 'b'), block('b', 100, 250, 300, 340));
  assert.deepEqual(byId(exact(level, l => B.resizePart(l, 'b', { height: 90 })).level, 'b'), block('b', 100, 200, 300, 390));
  assert.deepEqual(byId(exact(level, l => B.resizePart(l, 's', { width: 90 })).level, 's'), shelf('s', 400, 490, 300));
  assert.equal(B.resizePart(level, 'hill', { height: 90 }).undo, null, 'only a block has a height');
  assert.equal(byId(B.resizePart(level, 'b', { width: 1 }).level, 'b').x2, 110, 'never narrower than a grid cell');
  assert.equal(byId(B.resizePart(level, 'b', { height: 2 }).level, 'b').bottom, 310);
  assert.equal(byId(B.resizePart(level, 'hill', { width: 99999 }).level, 'hill').x2, crossing.width, 'never past the end of the world');
  assert.equal(B.resizePart(level, 'b', { width: 100 }).undo, null, 'same size: nothing to undo');
  exact(crossing, l => B.resizePart(l, 'niche', { width: 100, height: 100 }));
  assert.equal(B.resizePart(crossing, 'candle-watch', { width: 100 }).undo, null, 'entities have no size');
});

test('setLayer changes the layer of a part and nothing else', () => {
  const level = yard([ground('hill', 600, 1000, 350)]);
  const r = exact(level, l => B.setLayer(l, 'hill', 'front'));
  assert.deepEqual(byId(r.level, 'hill'), ground('hill', 600, 1000, 350, 'front'));
  assert.equal(B.setLayer(level, 'hill', 'path').undo, null, 'already on that layer');
  assert.equal(B.setLayer(level, 'hill', 'sky').undo, null);
  assert.equal(B.setLayer(crossing, 'candle-watch', 'back').undo, null, 'entities have no layer');
  // A path part turned into back scenery no longer collides.
  const s = game.create({ level: r.level });
  Object.assign(s.player, { x: 500, y: 409, grounded: true });
  assert.equal(run(s, 200, { right: true }).player.x > 1100, true);
});

test('placeEntity snaps standing types onto the path surface under the click and ignores back and front parts', () => {
  const level = yard([ground('hill', 600, 1000, 350), ground('ghost', 100, 300, 300, 'back'), block('veil', 320, 420, 200, 240, 'front')],
    [shelf('board', 1100, 1200, 330)]);
  for (const type of ['candle', 'lantern', 'badge', 'bell']) {
    const r = exact(level, l => B.placeEntity(l, type, { x: 700, y: 300 }));
    const e = r.level.entities.at(-1);
    assert.deepEqual([e.type, e.x, e.y], [type, 700, 350], type + ' lands on the hill under the click');
    assert.equal(e.id, r.id);
  }
  const candle = B.placeEntity(level, 'candle', { x: 700, y: 300 }).level.entities.at(-1);
  assert.deepEqual(candle, { id: candle.id, type: 'candle', x: 700, y: 350, face: 1 });
  assert.equal(B.placeEntity(level, 'candle', { x: 1150, y: 100 }).level.entities.at(-1).y, 330, 'a shelf is a surface');
  assert.equal(B.placeEntity(level, 'candle', { x: 200, y: 100 }).level.entities.at(-1).y, 409, 'not on the back ground above the floor');
  assert.equal(B.placeEntity(level, 'candle', { x: 370, y: 100 }).level.entities.at(-1).y, 409, 'not on the front block');
  assert.equal(B.placeEntity(level, 'candle', { x: 800, y: 380 }).level.entities.at(-1).y, 350, 'a click inside stone stands on top of it');
  assert.equal(B.placeEntity(level, 'candle', { x: 1800, y: 100 }).level.entities.at(-1).y, 409);
  // Nothing under the click: standing types are refused.
  assert.equal(B.placeEntity(level, 'candle', { x: 700, y: 580 }).undo, null, 'below the stage floor there is nothing');
  assert.equal(B.placeEntity(level, 'candle', { x: 2300, y: 450 }).level.entities.at(-1).y, 389, 'inside the roost span: on top of it');
  assert.equal(B.placeEntity(level, 'candle', { x: 2600, y: 100 }).undo, null, 'beyond every surface');
  assert.equal(B.placeEntity(level, 'bell', { x: 700, y: 351 }).level.entities.at(-1).y, 350, 'just inside the stone');
  // Air types stay where they are put (and inside the world).
  const ring = B.placeEntity(level, 'ring', { x: 700, y: 120 });
  assert.deepEqual(ring.level.entities.at(-1), { id: ring.id, type: 'ring', x: 700, y: 120 });
  assert.equal(B.placeEntity(level, 'ring', { x: -40, y: 120 }).level.entities.at(-1).x, 0);
  assert.equal(B.placeEntity(level, 'dragon', { x: 700, y: 300 }).undo, null);
  assert.equal(new Set(B.placeEntity(ring.level, 'ring', { x: 700, y: 120 }).level.entities.map(e => e.id)).size, 2, 'ids are fresh');
});

test('a placed candle patrols the stone it stands on', () => {
  const level = B.placeEntity(yard([ground('hill', 600, 800, 350)]), 'candle', { x: 700, y: 100 }).level;
  const s = game.create({ level });
  Object.assign(s.player, { x: 100, y: 409, grounded: true });
  run(s, 400);
  const c = s.monsters[0];
  assert.ok(c.x >= 619 && c.x <= 781 && c.y === 350, 'between its ends: ' + c.x);
});

test('placeFormation places the members as one group on the stone below', () => {
  const level = yard([ground('hill', 600, 1000, 350)]);
  const r = exact(level, l => B.placeFormation(l, 'candle-watch', { x: 800, y: 300 }));
  const [a, b] = r.level.entities;
  assert.deepEqual([a.type, a.x, a.y, a.face], ['candle', 740, 350, -1]);
  assert.deepEqual([b.type, b.x, b.y, b.face], ['candle', 860, 350, 1]);
  assert.ok(a.group && a.group === b.group && a.group === r.group, 'one shared group id');
  assert.notEqual(a.id, b.id);
  assert.equal(B.placeFormation(level, 'candle-watch', { x: 2700, y: 300 }).undo, null, 'no stone under the members');
  assert.equal(B.placeFormation(level, 'candle-watch', { x: 1990, y: 300 }).undo, null, 'one member would hang over nothing: all or none');
  assert.equal(B.placeFormation(level, 'no-such-formation', { x: 800, y: 300 }).undo, null);
  // Two formations get two groups.
  const two = B.placeFormation(r.level, 'candle-watch', { x: 800, y: 300 });
  assert.notEqual(two.group, r.group);
  assert.equal(new Set(two.level.entities.map(e => e.id)).size, 4);
  assert.equal(game.compile(r.level).monsters.length, 2);
});

test('moving a grouped member moves the group; ungroup sets the members free', () => {
  const level = B.placeFormation(yard([ground('hill', 600, 1000, 350)]), 'candle-watch', { x: 800, y: 300 }).level;
  const [a, b] = level.entities;
  const m = exact(level, l => B.movePart(l, a.id, -30, 0));
  assert.deepEqual(m.level.entities.map(e => e.x), [710, 830], 'both members moved');
  const edge = B.movePart(level, a.id, 1200, 0);
  assert.equal(edge.undo, null, 'one member would be over nothing: the group stays');
  const u = exact(level, l => B.ungroup(l, a.group));
  assert.deepEqual(u.level.entities.map(e => e.group), [undefined, undefined]);
  assert.deepEqual(B.movePart(u.level, a.id, -30, 0).level.entities.map(e => e.x), [710, 860], 'now only the selected one moves');
  assert.equal(B.ungroup(u.level, a.group).undo, null);
  assert.equal(B.ungroup(level, 'nothing').undo, null);
  assert.deepEqual(b.group, a.group);
});

test('movePart on a standing entity lands it on the stone under it; explicit patrol limits go with it', () => {
  const level = yard([ground('hill', 600, 1000, 350)], [], [{ id: 'c1', type: 'candle', x: 800, y: 350, face: 1, min: 700, max: 900 },
    { id: 'ring', type: 'ring', x: 700, y: 200 }]);
  const r = exact(level, l => B.movePart(l, 'c1', 50, 10));
  assert.deepEqual(entity(r.level, 'c1'), { id: 'c1', type: 'candle', x: 850, y: 350, face: 1, min: 750, max: 950 });
  assert.equal(B.movePart(level, 'c1', 0, -100).undo, null, 'moved straight up: still on the hill, nothing changes');
  assert.equal(B.movePart(level, 'c1', 2000, 0).undo, null, 'nothing under it there: stays');
  const down = B.movePart(level, 'c1', -300, 100).level;
  assert.deepEqual([entity(down, 'c1').x, entity(down, 'c1').y], [500, 409], 'dragged left of the hill, down to the floor');
  const air = exact(level, l => B.movePart(l, 'ring', 30, -40));
  assert.deepEqual([entity(air.level, 'ring').x, entity(air.level, 'ring').y], [730, 160]);
  const badge = exact(crossing, l => B.movePart(l, 'niche-badge', 20, 0));
  assert.equal(badge.level.niche.badge.x, 925);
  exact(crossing, l => B.movePart(l, 'candle-watch', -80, 0));
});

test('extendRight widens the level', () => {
  const r = exact(crossing, l => B.extendRight(l, 640));
  assert.equal(r.level.width, crossing.width + 640);
  assert.equal(game.cameraX({ player: { x: r.level.width }, level: r.level, compiled: game.compile(r.level) }), r.level.width - 1280);
  assert.equal(B.extendRight(crossing, 0).undo, null);
  assert.equal(B.extendRight(crossing, -10).undo, null);
  assert.equal(B.extendRight(crossing, NaN).undo, null);
});

test('history: records undo in order and a drag joins its edits into one step', () => {
  let level = yard([ground('hill', 600, 1000, 350)]);
  const start = structuredClone(level);
  let h = B.history(3);
  assert.equal(B.undo(h), null, 'nothing to undo');
  const steps = [l => B.movePart(l, 'hill', 10, 0), l => B.movePart(l, 'hill', 10, 0), l => B.setLayer(l, 'hill', 'back'), l => B.setLayer(l, 'hill', 'front')];
  const levels = [level];
  for (const edit of steps) { const r = edit(level); h = B.record(h, r.undo); level = r.level; levels.push(level); }
  assert.equal(h.records.length, 3, 'the oldest record is dropped at the limit');
  for (let i = 3; i >= 1; --i) {
    const u = B.undo(h); h = u.history; level = u.level;
    assert.deepEqual(level, levels[i]);
    assert.equal(typeof u.record.label, 'string');
  }
  assert.equal(B.undo(h), null);
  assert.deepEqual(level, levels[1]);
  // A refused edit (undo null) is not recorded.
  assert.equal(B.record(B.history(), null).records.length, 0);
  // A drag: three moves, one undo.
  let drag = B.history(); let cur = start;
  for (let i = 0; i < 3; ++i) { const r = B.movePart(cur, 'hill', 10, 0); drag = B.record(drag, r.undo, { gesture: 'drag-1' }); cur = r.level; }
  assert.equal(drag.records.length, 1);
  assert.deepEqual(B.undo(drag).level, start);
  assert.deepEqual(drag.records.length, 1, 'the history itself is not changed by undo');
  // History and records are plain data.
  assert.deepEqual(JSON.parse(json(drag)), drag);
});

test('every edit works on the crossing, undoes exactly, and the edited level still plays', () => {
  const edits = [
    l => B.addPart(l, { kind: 'ground', x1: 4000, x2: 4200, y: 300 }), l => B.addPart(l, { kind: 'shelf', x1: 100, x2: 200, y: 300, layer: 'back' }),
    l => B.addPart(l, { kind: 'block', x1: 300, x2: 360, y: 300, bottom: 360 }), l => B.erase(l, { x: 300, y: 420 }, 15),
    l => B.erase(l, { x: 1570, y: 380 }, 10), l => B.movePart(l, 'first-shelf', 10, 10), l => B.movePart(l, 'west-bank', 0, -30),
    l => B.resizePart(l, 'far-span', { width: 100 }), l => B.setLayer(l, 'casting-step', 'front'),
    l => B.placeEntity(l, 'lantern', { x: 3600, y: 300 }), l => B.placeFormation(l, 'candle-watch', { x: 300, y: 300 }),
    l => B.removeItem(l, 'finish-bell'), l => B.extendRight(l, 500)];
  for (const [i, edit] of edits.entries()) {
    const r = edit(crossing);
    if (!r.undo) { assert.fail('edit ' + i + ' did nothing'); }
    assert.deepEqual(B.undo(B.record(B.history(), r.undo)).level, crossing, 'edit ' + i);
    assert.equal(json(crossing), json(structuredClone(crossing)));
    const s = game.create({ level: r.level });
    run(s, 120, { right: true });
    JSON.parse(json(s)); // still plain data
  }
  // All the edits one after another, and then all the undos.
  let level = crossing, h = B.history();
  for (const edit of edits) { const r = edit(level); h = B.record(h, r.undo); level = r.level; }
  for (let u; (u = B.undo(h)); h = u.history, level = u.level);
  assert.deepEqual(level, crossing);
});

test('a gesture joins only its own edits: a refused first edit never merges two gestures', () => {
  const start = yard([ground('hill', 600, 1000, 350), ground('far', 1200, 1400, 350)]);
  let h = B.history(), level = start;
  const apply = (edit, gesture) => { const r = edit(level); h = B.record(h, r.undo, { gesture }); level = r.level; return r; };
  apply(l => B.movePart(l, 'hill', 10, 0), 'A');
  apply(l => B.movePart(l, 'hill', 10, 0), 'A');
  const afterA = structuredClone(level);
  assert.equal(h.records.length, 1, 'gesture A is one record');
  assert.equal(apply(l => B.movePart(l, 'nothing', 10, 0), 'B').undo, null, 'the first edit of B is refused');
  assert.equal(h.records.length, 1, 'a refused edit records nothing');
  apply(l => B.movePart(l, 'far', 10, 0), 'B');
  assert.equal(h.records.length, 2, 'B is its own record, not merged into A');
  apply(l => B.movePart(l, 'far', 10, 0), 'B');
  assert.equal(h.records.length, 2);
  const first = B.undo(h);
  assert.deepEqual(first.level, afterA, 'the first undo takes back only B');
  const second = B.undo(first.history);
  assert.deepEqual(second.level, start, 'the second undo takes back A');
  assert.equal(B.undo(second.history), null);
  // Edits without a gesture id never join, even next to a gesture.
  const plain = B.record(B.record(B.history(), B.movePart(start, 'hill', 10, 0).undo), B.movePart(start, 'hill', 20, 0).undo);
  assert.equal(plain.records.length, 2);
});

test('edits refuse numbers that are not finite', () => {
  const level = yard([ground('hill', 600, 1000, 350), block('b', 100, 200, 300, 340)], [], [{ id: 'c1', type: 'candle', x: 800, y: 350, face: 1 }]);
  const bad = [NaN, Infinity, -Infinity, '10', undefined, null];
  const refused = (r, what) => { assert.equal(r.undo, null, what); assert.equal(r.level, level, what); };
  for (const n of bad.slice(0, 5)) {
    refused(B.movePart(level, 'hill', n, 0), 'movePart dx ' + n);
    refused(B.movePart(level, 'hill', 0, n), 'movePart dy ' + n);
    refused(B.movePart(level, 'c1', n, 0), 'move entity ' + n);
    refused(B.extendRight(level, n), 'extendRight ' + n);
    refused(B.addPart(level, { kind: 'ground', x1: n, x2: 300, y: 100 }), 'addPart x1 ' + n);
    refused(B.addPart(level, { kind: 'ground', x1: 100, x2: n, y: 100 }), 'addPart x2 ' + n);
    refused(B.addPart(level, { kind: 'ground', x1: 100, x2: 300, y: n }), 'addPart y ' + n);
    refused(B.erase(level, { x: 150, y: n }, 10), 'erase point ' + n);
    refused(B.erase(level, { x: 150, y: 320 }, n), 'erase radius ' + n);
    refused(B.placeEntity(level, 'candle', { x: n, y: 300 }), 'placeEntity x ' + n);
    refused(B.placeEntity(level, 'ring', { x: 300, y: n }), 'placeEntity ring y ' + n);
    refused(B.placeFormation(level, 'candle-watch', { x: 800, y: n }), 'placeFormation ' + n);
  }
  for (const n of [NaN, Infinity, -Infinity, '10']) {
    refused(B.resizePart(level, 'hill', { width: n }), 'resize width ' + n);
    refused(B.resizePart(level, 'b', { height: n }), 'resize height ' + n);
    refused(B.addPart(level, { kind: 'block', x1: 100, x2: 300, y: 100, bottom: n }), 'addPart bottom ' + n);
    assert.equal(B.hitTest(level, { x: n, y: 300 }), null);
  }
});

test('respawn and create never put the courier inside stone', () => {
  // A block over the first lantern: the courier respawns there after a fall.
  const level = B.addPart(crossing, { kind: 'block', x1: 760, x2: 840, y: 340, bottom: 400 }).level;
  const s = game.create({ level });
  s.checkpoint = 1; s.player.y = level.fallY + 5; run(s, 2);
  assert.equal(s.retries, 1);
  assert.equal(inStone(s), false, 'not inside the block');
  assert.deepEqual([s.player.x, s.player.y, s.player.grounded], [795, 340, true], 'standing on top of the block');
  run(s, 60, idle, () => assert.equal(inStone(s), false));
  // The start itself, covered by a block, and the plain crossing, which is left alone.
  const covered = game.create({ level: B.addPart(crossing, { kind: 'block', x1: 100, x2: 200, y: 380, bottom: 420 }).level });
  assert.equal(inStone(covered), false);
  assert.equal(covered.player.y, 380);
  const plain = game.create({ level: crossing });
  assert.deepEqual([plain.player.x, plain.player.y, plain.player.grounded], [132, 409, true]);
});

// ---- play.js: rebuild and placeCourier ----

const inStone = s => {
  const { bodyHalfWidth: half } = s.level, p = s.player, head = p.y - p.bodyHeight;
  return s.compiled.solids.some(f => p.x + half > f.x1 && p.x - half < f.x2 && p.y > f.y && head < f.bottom);
};
const on = (s, x, y) => Object.assign(s.player, { x, y, grounded: true, vy: 0, vx: 0 });

test('rebuild: a block moved down onto the courier lifts him onto its top and he stays there', () => {
  const level = yard([block('slab', 400, 520, 300, 326)]);
  const s = game.create({ level });
  on(s, 450, 409); run(s, 5);
  const moved = B.movePart(level, 'slab', 0, 90).level; // now 390..416: over his feet and body
  s.level = moved; game.rebuild(s);
  assert.equal(inStone(s), false, 'not inside the slab');
  assert.deepEqual([s.player.y, s.player.grounded, s.player.vy], [390, true, 0], 'standing on top');
  run(s, 60, idle, () => assert.equal(inStone(s), false));
  assert.equal(s.player.y, 390);
});

test('rebuild: a block moved away from under the courier makes him fall', () => {
  const level = yard([block('slab', 400, 520, 300, 326)]);
  const s = game.create({ level }); on(s, 450, 300); run(s, 3);
  assert.equal(s.player.y, 300);
  s.level = B.movePart(level, 'slab', 0, 60).level; game.rebuild(s); // top at 360, courier at 300 now hangs
  assert.equal(s.player.grounded, false, 'nothing under his feet');
  run(s, 90, idle, () => assert.equal(inStone(s), false));
  assert.equal(s.player.y, 360, 'caught by the lowered slab');
  s.level = B.movePart(s.level, 'slab', 0, 5000).level; game.rebuild(s);
  run(s, 200, idle, () => assert.equal(inStone(s), false));
  assert.equal(s.player.y, 409, 'down to the floor');
});

test('rebuild: a block dropped over a crouching or jumping courier never leaves him inside stone', () => {
  const level = yard([block('slab', 400, 520, 200, 226)]);
  const setups = { jumping: s => { on(s, 450, 409); run(s, 13, { jump: true }); }, crouching: s => { on(s, 450, 409); run(s, 3, { down: true }); } };
  for (const [name, setup] of Object.entries(setups)) {
    for (const dy of [60, 120, 150, 180, 195, 205]) {
      const s = game.create({ level }); setup(s);
      s.level = B.movePart(level, 'slab', 0, dy).level; game.rebuild(s);
      assert.equal(inStone(s), false, name + ' dy ' + dy);
      run(s, 40, idle, () => assert.equal(inStone(s), false, name + ' dy ' + dy));
    }
  }
});

test('rebuild keeps the courier, the checkpoint progress, the events and the unchanged monsters', () => {
  const level = B.placeEntity(B.placeEntity(yard([ground('hill', 600, 1000, 350)]), 'candle', { x: 700, y: 300 }).level, 'candle', { x: 900, y: 300 }).level;
  const s = game.create({ level });
  on(s, 100, 409); run(s, 150);
  const [a, b] = s.monsters;
  const keep = { player: structuredClone(s.player), checkpoint: s.checkpoint, retries: s.retries, ticks: s.ticks, found: [...s.found], events: [...s.events] };
  a.hp = 1; a.x = a.x + 3;
  const aBefore = structuredClone(a), bBefore = structuredClone(b);
  // Move the second candle's ground: the second candle is rebuilt, the first is not.
  const edited = B.movePart(level, level.entities[1].id, -100, 0).level;
  s.level = edited; game.rebuild(s);
  assert.deepEqual(s.player, keep.player);
  assert.deepEqual([s.checkpoint, s.retries, s.ticks, s.found, s.events], [keep.checkpoint, keep.retries, keep.ticks, keep.found, keep.events]);
  assert.equal(s.monsters.length, 2);
  assert.deepEqual(s.monsters[0], aBefore, 'the unchanged candle keeps its state, hit points and place');
  assert.deepEqual([s.monsters[1].x, s.monsters[1].y, s.monsters[1].hp], [800, 350, 2], 'the moved candle starts again where it was put');
  assert.notDeepEqual(s.monsters[1], bBefore);
  assert.equal(s.candle, s.monsters[0], 'the old name is linked again');
  assert.deepEqual(s.compiled, game.compile(edited));
  // A removed candle goes, a new one appears, with no copy left over.
  const more = B.placeEntity(B.removeItem(edited, level.entities[0].id).level, 'candle', { x: 650, y: 300 });
  s.level = more.level; game.rebuild(s);
  assert.deepEqual(s.monsters.map(m => m.id), [level.entities[1].id, more.id]);
  run(s, 30);
});

test('rebuild with no candle left does not throw and the run goes on', () => {
  const s = game.create({ level: crossing });
  run(s, 20, { right: true });
  let level = crossing;
  for (const e of crossing.entities.filter(e => e.type === 'candle')) level = B.removeItem(level, e.id).level;
  s.level = level; game.rebuild(s);
  assert.deepEqual(s.monsters, []);
  assert.equal(s.candle, undefined);
  run(s, 100, { right: true });
  // Falling still respawns.
  const retries = s.retries;
  s.player.y = s.level.fallY + 10; run(s, 2);
  assert.equal(s.retries, retries + 1);
  // And a candle comes back when the edit is undone.
  s.level = crossing; game.rebuild(s);
  assert.equal(s.monsters.length, 1);
  assert.equal(s.candle, s.monsters[0]);
  JSON.parse(json(s));
});

test('rebuild moves the sleeping gargoyle to a moved perch and leaves no function on the state', () => {
  const s = game.create({ level: crossing });
  s.level = B.movePart(crossing, 'perch', 40, -10).level; game.rebuild(s);
  assert.deepEqual([s.toad.x, s.toad.y], [(2168 + 40 + 2232 + 40) / 2, 274 - 18]);
  assert.deepEqual(s.toad, structuredClone(s.toad));
  const walk = v => { if (typeof v === 'function') assert.fail('function on the state'); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(s);
});

test('placeCourier puts the courier on the surface at or below the point, standing', () => {
  const level = yard([ground('hill', 600, 1000, 350)], [shelf('board', 1100, 1200, 330)]);
  const s = game.create({ level });
  Object.assign(s.player, { x: 50, y: 100, vx: 3, vy: 7, crouched: true, bodyHeight: 39, sneaking: true, grounded: false, buffer: 3, dropFromY: 330 });
  game.placeCourier(s, { x: 700, y: 200 });
  const p = s.player;
  assert.deepEqual([p.x, p.y, p.grounded, p.vx, p.vy, p.crouched, p.bodyHeight, p.sneaking], [700, 350, true, 0, 0, false, level.bodyHeight, false]);
  assert.equal(p.dropFromY, null);
  game.placeCourier(s, { x: 1150, y: 300 });
  assert.deepEqual([p.x, p.y, p.grounded], [1150, 330, true], 'on a shelf');
  game.placeCourier(s, { x: 1150, y: 331 });
  assert.equal(p.y, 409, 'a point under the shelf stands on what is below it');
  game.placeCourier(s, { x: 800, y: 380 });
  assert.equal(inStone(s), false, 'a point inside stone ends on top of it');
  assert.deepEqual([p.y, p.grounded], [350, true]);
  game.placeCourier(s, { x: 5, y: 380 });
  assert.equal(p.x, 10, 'kept inside the world');
  assert.equal(s.player.face, 1);
  run(s, 30, idle, () => assert.equal(inStone(s), false));
  assert.equal(s.retries, 0, 'not a respawn');
});

test('placeCourier with no surface below places him at the point to fall', () => {
  const s = game.create({ level: yard() });
  game.placeCourier(s, { x: 3000, y: 200 });
  assert.deepEqual([s.player.x, s.player.y, s.player.grounded, s.player.vy], [3000, 200, false, 0]);
  run(s, 200);
  assert.equal(s.retries, 1, 'he falls out of the world and respawns');
  // Placed on a bridge deck that is open.
  const c = game.create({ level: crossing });
  c.bridgeTicks = 48; game.placeCourier(c, { x: 3200, y: 300 });
  assert.deepEqual([c.player.y, c.player.grounded], [389, true]);
});

test('rebuilding an unchanged level changes nothing', () => {
  const a = game.create({ level: crossing }), b = game.create({ level: crossing });
  game.rebuild(b);
  for (let i = 0; i < 300; ++i) { const input = { right: i % 90 < 70, jump: i % 50 === 3 }; game.step(a, input); game.step(b, input); }
  assert.deepEqual(json(b.player), json(a.player));
  assert.deepEqual(json(b.monsters), json(a.monsters));
  assert.deepEqual(json(b.toad), json(a.toad));
});

// Checkpoints count lanterns in order of x, but an edit can add, delete or move one. rebuild() keeps the lantern the courier
// has reached (by id), not its number.
test('rebuild keeps the reached lantern when another lantern is deleted or placed before it', () => {
  const reached = () => { const s = game.create({ level: crossing }); s.god = true; game.placeCourier(s, { x: 800, y: 300 }); game.step(s, idle); assert.equal(s.checkpoint, 1); return s; };
  const fall = s => { s.player.y = s.level.fallY + 5; game.step(s, idle); };
  // The only lit lantern goes: nothing is lit, the courier restarts at the start and the toad is not spent.
  const gone = reached(); gone.level = B.removeItem(gone.level, 'lantern-raised').level; game.rebuild(gone);
  assert.equal(gone.checkpoint, 0);
  fall(gone);
  assert.deepEqual([gone.player.x, gone.player.y], [crossing.start.x, crossing.start.y]);
  assert.equal(gone.toad.phase, 'statue', 'the belfry lantern was never reached');
  // A lantern placed west of the lit one: the lit one is still where he restarts.
  const west = reached(), lit = crossing.entities.find(e => e.id === 'lantern-raised');
  const added = B.placeEntity(west.level, 'lantern', { x: 300, y: 300 });
  west.level = added.level; game.rebuild(west);
  fall(west);
  assert.equal(west.player.x, lit.x);
  assert.equal(west.compiled.lanterns[west.checkpoint - 1].id, 'lantern-raised');
  // A lantern placed east of the lit one stays unlit.
  const east = reached(); east.level = B.placeEntity(east.level, 'lantern', { x: 1500, y: 300 }).level; game.rebuild(east);
  assert.equal(east.checkpoint, 1);
  // The lit lantern moves past an unlit one: the lit one is still his checkpoint.
  const moved = game.create({ level: B.placeEntity(crossing, 'lantern', { x: 1500, y: 300 }).level }); moved.god = true;
  moved.checkpoint = 2; // lantern-raised and the new one
  moved.level = B.removeItem(moved.level, 'lantern-raised').level; game.rebuild(moved);
  assert.equal(moved.compiled.lanterns[moved.checkpoint - 1].id, 'lantern-1', 'the one he reached last');
  // The state stays plain data.
  assert.deepEqual(JSON.parse(json(west)).checkpoint, west.checkpoint);
});

test('a lantern that is moved lights where it lands', () => {
  const r = exact(crossing, l => B.movePart(l, 'lantern-raised', 800, 30));
  const lamp = r.level.entities.find(e => e.id === 'lantern-raised');
  assert.equal(lamp.span, 'watch-span', 'the lantern names the stone it landed on');
  const s = game.create({ level: r.level }); s.god = true; game.placeCourier(s, { x: 1400, y: 380 }); // below the watch gallery
  run(s, 60, { right: true });
  assert.equal(s.checkpoint, 1, 'he lights it by walking past');
  // Moved along its own span, it keeps the span.
  const along = B.movePart(crossing, 'lantern-raised', 40, 0).level.entities.find(e => e.id === 'lantern-raised');
  assert.equal(along.span, 'raised-span');
});

// ---- ceiling placement and the trigger offsets of formations (builder groundwork for air monsters) ----
// A test-only card that hangs from an underside, and a formation of two of them with different delays.
const hanger = {
  id: 'hanger', label: 'Hanger', explain: 'Test card.', placement: 'ceiling',
  create: e => globalThis.VesperMonsters.kit.base(e), step() {}, hitBox: () => null, hurt() {}, contact: () => false, draw() {}, check: () => [],
};
const withHanger = fn => {
  const cardsBefore = globalThis.VesperMonsters, formationsBefore = globalThis.VesperFormations;
  globalThis.VesperMonsters = Object.freeze({ ...cardsBefore, hanger: Object.freeze(hanger) });
  globalThis.VesperFormations = deepFreeze({ ...formationsBefore, 'hanger-pair': { id: 'hanger-pair', label: 'Hanger pair', explain: 'Test.', members: [
    { card: 'hanger', dx: -60, dy: 0, delay: 0, delayRight: 12, face: -1 }, { card: 'hanger', dx: 60, dy: 0, delay: 20, face: 1 }] } });
  try { fn(); } finally { globalThis.VesperMonsters = cardsBefore; globalThis.VesperFormations = formationsBefore; }
};
// A block hangs over the floor from y 100 to 200; a shelf board at y 250; the floor is ground.
const roofed = () => yard([block('roof', 600, 900, 100, 200), block('back-roof', 1000, 1200, 100, 200, 'back')], [shelf('board', 1300, 1500, 250)]);

test('settle with a ceiling is the underside of the nearest block or shelf above the click, within 240 px', () => {
  const level = roofed(), ceiling = p => B.settle(level, 'ceiling', p);
  assert.deepEqual(ceiling({ x: 700, y: 300 }), { x: 700, y: 200 }, 'under a block: its bottom');
  assert.deepEqual(ceiling({ x: 700, y: 440 }), { x: 700, y: 200 }, '240 px below is still in reach');
  assert.equal(ceiling({ x: 700, y: 441 }), null, '241 px below a block is out of reach');
  assert.deepEqual(ceiling({ x: 1400, y: 300 }), { x: 1400, y: 260 }, 'under a shelf: the lower edge of the board');
  assert.equal(ceiling({ x: 300, y: 300 }), null, 'ground has no underside');
  assert.equal(ceiling({ x: 1100, y: 300 }), null, 'a back-layer block is no ceiling');
  assert.equal(ceiling({ x: 700, y: 150 }), null, 'a click inside the block is above its underside');
  assert.equal(ceiling({ x: NaN, y: 300 }), null);
  assert.equal(ceiling({ x: 700, y: Infinity }), null);
});

test('a ceiling card is refused in open air and placed under a block; moving it to open air is refused', () => withHanger(() => {
  const level = roofed();
  assert.equal(B.placeEntity(level, 'hanger', { x: 300, y: 300 }).undo, null, 'open air');
  const r = exact(level, l => B.placeEntity(l, 'hanger', { x: 700, y: 300 }));
  const placed = r.level.entities.find(e => e.id === r.id);
  assert.deepEqual([placed.x, placed.y], [700, 200]);
  assert.equal(B.movePart(r.level, r.id, 0, 600).undo, null, 'down into open air');
  assert.equal(B.movePart(r.level, r.id, -500, 0).undo, null, 'sideways out from under the block');
  const along = B.movePart(r.level, r.id, 100, 30);
  assert.deepEqual(along.level.entities.find(e => e.id === r.id) && [along.level.entities.at(-1).x, along.level.entities.at(-1).y], [800, 200]);
}));

test('placeFormation writes the trigger offsets and delays so that both members share one anchor; ungroup removes them; undo restores', () => withHanger(() => {
  const level = roofed();
  const r = exact(level, l => B.placeFormation(l, 'hanger-pair', { x: 760, y: 300 }));
  const [a, b] = r.ids.map(id => r.level.entities.find(e => e.id === id));
  assert.deepEqual([a.x, a.y, b.x, b.y], [700, 200, 820, 200]);
  assert.deepEqual([a.triggerDx, a.triggerDy, b.triggerDx, b.triggerDy], [60, 100, -60, 100]);
  assert.deepEqual([a.x + a.triggerDx, a.y + a.triggerDy], [b.x + b.triggerDx, b.y + b.triggerDy], 'one anchor, the click point');
  assert.deepEqual([a.delay, a.delayRight, b.delay, 'delayRight' in b], [undefined, 12, 20, false]);
  const u = exact(r.level, l => B.ungroup(l, r.group));
  for (const e of u.level.entities.filter(e => r.ids.includes(e.id))) {
    for (const key of ['triggerDx', 'triggerDy', 'delayRight', 'group']) assert.ok(!(key in e), key + ' is gone');
  }
  assert.deepEqual(B.undo(B.record(B.history(), u.undo)).level, r.level, 'undo of ungroup restores the offsets');
}));

test('candle-watch entities come out as before, plus the two trigger offsets', () => {
  const r = B.placeFormation(yard(), 'candle-watch', { x: 800, y: 300 });
  const [a, b] = r.ids.map(id => r.level.entities.find(e => e.id === id));
  assert.deepEqual(a, { id: a.id, type: 'candle', x: 740, y: 409, face: -1, group: r.group, triggerDx: 60, triggerDy: -109 });
  assert.deepEqual([b.x, b.triggerDx, b.triggerDy], [860, -60, -109]);
});

// ---- formations, selecting several, saved formations (Task 5) ----
const { VesperFormations: builtIn } = globalThis;
const frozenYard = (roof, entities = []) => yard(roof ? [block('roof', roof[0], roof[1], 100, 200)] : [], [], entities);
// Walk a courier in by teleporting him a few pixels each tick, and note the tick each monster leaves its resting state.
function wakeTicks(level, from, to, resting) {
  const s = game.create({ level: structuredClone(level) }), woke = s.monsters.map(() => null), step = from < to ? 3 : -3;
  s.god = true; // a monster that reaches the courier must not send him back
  let entered = null;
  for (let x = from; (to - x) * step > 0; x += step) {
    Object.assign(s.player, { x, y: 409, grounded: true, vy: 0 });
    game.step(s, idle);
    s.monsters.forEach((m, i) => { if (woke[i] === null && m.state !== resting) woke[i] = s.ticks; });
    if (entered === null && woke.some(t => t !== null)) entered = Math.min(...woke.filter(t => t !== null));
    if (woke.every(t => t !== null)) break;
  }
  return { woke, entered, s };
}

test('Bat ceiling: four bellbats 70 px apart, delay 0/12/24/36 left to right and delayRight 36/24/12/0', () => {
  const f = builtIn['bat-ceiling'];
  assert.ok(f, 'the formation exists');
  assert.deepEqual(f.members.map(m => m.card), Array(4).fill('bellbat'));
  assert.deepEqual(f.members.map(m => m.dx), [-105, -35, 35, 105]);
  assert.deepEqual(f.members.map(m => m.delay ?? 0), [0, 12, 24, 36]);
  assert.deepEqual(f.members.map(m => m.delayRight), [36, 24, 12, 0]);
  assert.ok(f.label && f.explain.length > 10);
});

test('Bat ceiling under one wide block wakes left to right from the left and right to left from the right, 12 ticks apart', () => {
  const level = frozenYard([400, 1200]);
  const r = exact(level, l => B.placeFormation(l, 'bat-ceiling', { x: 800, y: 300 }));
  const bats = r.ids.map(id => r.level.entities.find(e => e.id === id));
  assert.deepEqual(bats.map(b => [b.x, b.y]), [[695, 200], [765, 200], [835, 200], [905, 200]]);
  assert.ok('delayRight' in bats[3] && bats[3].delayRight === 0, 'a delayRight of 0 is written, or the right bat would wait 36 from the right');
  const left = wakeTicks(r.level, 100, 800, 'hang');
  assert.ok(left.woke.every(t => t !== null), 'all four woke');
  assert.deepEqual(left.woke.map(t => t - left.woke[0]), [0, 12, 24, 36], 'left to right from the left');
  const right = wakeTicks(r.level, 1500, 800, 'hang');
  assert.deepEqual(right.woke.map(t => t - right.woke[3]), [36, 24, 12, 0], 'right to left from the right');
});

test('Bat ceiling under a ceiling that covers only three of the four places places nothing', () => {
  const level = frozenYard([650, 880]);
  const r = B.placeFormation(level, 'bat-ceiling', { x: 800, y: 300 });
  assert.equal(r.undo, null);
  assert.equal(r.level, level);
  assert.equal(B.placeFormation(frozenYard(null), 'bat-ceiling', { x: 800, y: 300 }).undo, null, 'no ceiling at all');
});

test('Moth trio: three moths at the relative places of the film, delays 0, 27 and 45', () => {
  const f = builtIn['moth-trio'];
  assert.ok(f, 'the formation exists');
  assert.deepEqual(f.members.map(m => m.card), ['moth', 'moth', 'moth']);
  const film = [[555, 331], [619, 290], [682, 344]], mx = 619, my = 317; // middle of the film's three moths, rounded
  assert.deepEqual(f.members.map(m => [m.dx, m.dy]), film.map(([x, y]) => [x - mx, y - my]));
  assert.deepEqual(f.members.map(m => m.delay ?? 0), [0, 27, 45]);
  assert.ok(f.label && f.explain.length > 10);
});

test('Moth trio wakes 0, 27 and 45 ticks after the courier enters the radius of the shared anchor', () => {
  const r = exact(frozenYard(null), l => B.placeFormation(l, 'moth-trio', { x: 900, y: 300 }));
  const moths = r.ids.map(id => r.level.entities.find(e => e.id === id));
  assert.deepEqual(new Set(moths.map(m => m.group)).size, 1);
  assert.deepEqual(moths.map(m => [m.x + m.triggerDx, m.y + m.triggerDy]), Array(3).fill([900, 300]), 'one shared anchor');
  const w = wakeTicks(r.level, 300, 900, 'sit');
  assert.deepEqual(w.woke.map(t => t - w.woke[0]), [0, 27, 45]);
  // The first wake is the tick the courier enters 260 px (chest height) of the anchor: the courier was outside the tick before.
  const s = game.create({ level: structuredClone(r.level) });
  s.god = true;
  let enter = null;
  for (let x = 300; enter === null && x < 900; x += 3) {
    Object.assign(s.player, { x, y: 409, grounded: true, vy: 0 });
    game.step(s, idle);
    if (s.monsters.some(m => m.triggerTick !== null)) enter = s.ticks;
  }
  assert.equal(enter, w.woke[0], 'the first moth wakes on the tick it is triggered');
  const near = Math.hypot(s.player.x - 900, s.player.y - s.player.bodyHeight / 2 - 300);
  assert.ok(near <= 260 && near > 255, 'that tick is the courier entering the radius: ' + near);
});

test('moveItems moves several entities as one undo step', () => {
  const level = yard([], [], [{ id: 'candle-1', type: 'candle', x: 300, y: 409, face: 1 }, { id: 'candle-2', type: 'candle', x: 400, y: 409, face: -1 },
    { id: 'moth-1', type: 'moth', x: 700, y: 250, face: 1 }]);
  const r = exact(level, l => B.moveItems(l, ['candle-1', 'moth-1'], 100, -20));
  const at = id => r.level.entities.find(e => e.id === id);
  assert.deepEqual([at('candle-1').x, at('candle-1').y], [400, 409], 'a standing member settles on stone');
  assert.deepEqual([at('moth-1').x, at('moth-1').y], [800, 230]);
  assert.deepEqual([at('candle-2').x, at('candle-2').y], [400, 409], 'the one not selected stays');
  assert.equal(r.undo.label, 'Move');
});

test('moveItems refuses as a whole when one member cannot settle', () => {
  const level = yard([], [], [{ id: 'candle-1', type: 'candle', x: 300, y: 409, face: 1 }, { id: 'moth-1', type: 'moth', x: 700, y: 250, face: 1 }]);
  for (const [dx, dy] of [[1750, 0], [-400, 0], [NaN, 0], [0, Infinity]]) {
    const r = B.moveItems(level, ['candle-1', 'moth-1'], dx, dy);
    assert.equal(r.undo, null, JSON.stringify([dx, dy]));
    assert.equal(r.level, level, 'nothing changed');
  }
  assert.equal(B.moveItems(level, ['candle-1', 'nope'], 10, 0).undo, null, 'an unknown id');
  assert.equal(B.moveItems(level, [], 10, 0).undo, null);
});

test('moveItems takes a whole group along, and a bat keeps to a ceiling', () => {
  const level = frozenYard([400, 1200]), placed = B.placeFormation(level, 'bat-ceiling', { x: 700, y: 300 });
  const moved = exact(placed.level, l => B.moveItems(l, [placed.ids[1]], 100, 0));
  assert.deepEqual(moved.level.entities.map(e => e.x), [695, 765, 835, 905], 'one selected member moves its group');
  assert.equal(B.moveItems(placed.level, [placed.ids[0]], 600, 0).undo, null, 'off the end of the roof: all or none');
});

test('removeItems removes several as one undo step and refuses as a whole when one cannot go', () => {
  const level = yard([], [], [{ id: 'candle-1', type: 'candle', x: 300, y: 409, face: 1 }, { id: 'moth-1', type: 'moth', x: 700, y: 250, face: 1 },
    { id: 'lantern-1', type: 'lantern', x: 500, y: 409 }]);
  const r = exact(level, l => B.removeItems(l, ['candle-1', 'moth-1']));
  assert.deepEqual(r.level.entities.map(e => e.id), ['lantern-1']);
  assert.equal(r.undo.label, 'Delete');
  assert.equal(B.removeItems(level, ['candle-1', 'nope']).undo, null, 'unknown id');
  assert.equal(B.removeItems(level, ['candle-1', 'perch']).undo, null, 'the roost perch is a set piece');
  assert.equal(B.removeItems(level, ['candle-1', 'candle-1']).level.entities.length, 2, 'a repeated id is taken once');
  assert.equal(B.removeItems(level, []).undo, null);
});

const sample = () => yard([], [], [{ id: 'candle-1', type: 'candle', x: 300, y: 409, face: -1 }, { id: 'candle-2', type: 'candle', x: 400, y: 409, face: 1 },
  { id: 'moth-1', type: 'moth', x: 350, y: 200, face: 1, delay: 12, delayRight: 4 }, { id: 'lantern-1', type: 'lantern', x: 500, y: 409 }]);

test('formationFrom lists the monsters with offsets from their middle, or null for fewer than two monsters', () => {
  const level = sample();
  const f = B.formationFrom(level, ['candle-1', 'candle-2', 'moth-1', 'lantern-1'], { id: 'saved-1', label: 'Mine' });
  assert.equal(f.id, 'saved-1'); assert.equal(f.label, 'Mine');
  assert.ok(typeof f.explain === 'string' && f.explain.length > 5);
  assert.deepEqual(f.members, [{ card: 'candle', dx: -50, dy: 104.5, delay: 0, face: -1 }, { card: 'candle', dx: 50, dy: 104.5, delay: 0, face: 1 },
    { card: 'moth', dx: 0, dy: -104.5, delay: 12, delayRight: 4, face: 1 }], 'the lantern is no monster and is left out');
  assert.equal(B.formationFrom(level, ['candle-1'], { id: 'x', label: 'x' }), null, 'one monster');
  assert.equal(B.formationFrom(level, ['candle-1', 'lantern-1'], { id: 'x', label: 'x' }), null, 'one monster and a marker');
  assert.equal(B.formationFrom(level, ['candle-1', 'nope'], { id: 'x', label: 'x' }), null, 'unknown ids do not count');
  assert.equal(B.formationFrom(level, ['candle-1', 'candle-1'], { id: 'x', label: 'x' }), null, 'one monster listed twice');
  assert.equal(level.entities.length, 4, 'the level is untouched');
});

test('formationFrom then placeFormation elsewhere reproduces the relative places, facings and delays in one group', () => {
  const level = sample(), f = B.formationFrom(level, ['candle-1', 'candle-2', 'moth-1'], { id: 'saved-1', label: 'Mine' });
  const r = exact(level, l => B.placeFormation(l, f, { x: 1000, y: 350 }));
  const got = r.ids.map(id => r.level.entities.find(e => e.id === id));
  assert.deepEqual(got.map(e => e.type), ['candle', 'candle', 'moth']);
  assert.deepEqual(got.map(e => [e.x - 1000, e.y]), [[-50, 409], [50, 409], [0, 350 - 104.5]]);
  assert.deepEqual(got.map(e => e.face), [-1, 1, 1]);
  assert.deepEqual([got[2].delay, got[2].delayRight, got[0].delay], [12, 4, undefined]);
  assert.equal(new Set(got.map(e => e.group)).size, 1, 'one group');
  assert.ok(got[0].group, 'a group exists');
  assert.deepEqual(got.map(e => [e.x + e.triggerDx, e.y + e.triggerDy]), Array(3).fill([1000, 350]), 'a shared anchor');
  assert.equal(r.level.entities.length, 7);
  // A second placement is a second group.
  const again = B.placeFormation(r.level, f, { x: 1500, y: 350 });
  assert.notEqual(again.group, r.group);
});

test('placeFormation takes a built-in id or a formation object, and refuses a broken object', () => {
  const level = yard();
  assert.ok(B.placeFormation(level, 'candle-watch', { x: 800, y: 300 }).undo);
  assert.ok(B.placeFormation(level, builtIn['candle-watch'], { x: 800, y: 300 }).undo);
  const bad = [null, 5, {}, { id: 'x', label: 'x', members: [] }, { id: 'x', label: 'x', members: [{ card: 'dragon', dx: 0, dy: 0 }] },
    { id: 'x', label: 'x', members: [{ card: 'moth', dx: NaN, dy: 0 }] }, { id: 'x', label: 'x', members: [{ card: 'kit', dx: 0, dy: 0 }] }];
  for (const f of bad) assert.equal(B.placeFormation(level, f, { x: 800, y: 300 }).undo, null, JSON.stringify(f));
});

// ---- saved formations: storage ----
const fakeStorage = (initial = {}) => {
  const data = { ...initial }, box = { data, writes: 0 };
  return Object.assign(box, { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { box.writes++; data[k] = String(v); }, removeItem: k => { delete data[k]; } });
};
const aFormation = (id = 'saved-1', label = 'Mine') => B.formationFrom(sample(), ['candle-1', 'candle-2', 'moth-1'], { id, label });

test('saved formations live under one key as {id: formation} and survive a round trip', () => {
  assert.equal(B.formationKey, 'vesper-builder-formations');
  const store = fakeStorage(), map = { 'saved-1': aFormation() };
  assert.equal(B.saveFormations(store, map), true);
  assert.deepEqual(JSON.parse(store.data[B.formationKey]), map);
  const back = B.loadFormations(store);
  assert.deepEqual(back.formations, map);
  assert.equal(back.note, '');
  assert.deepEqual(B.loadFormations(fakeStorage()), { formations: {}, note: '' }, 'nothing saved yet is not a problem');
});

test('loading survives corrupt JSON, a wrong shape, unknown cards and bad members, and says so in one line', () => {
  for (const raw of ['{nope', '[1,2]', '5', 'null', '"text"']) {
    const r = B.loadFormations(fakeStorage({ [B.formationKey]: raw }));
    assert.deepEqual(r.formations, {}, raw);
    if (raw !== 'null') assert.match(r.note, /^[^\n]{5,120}$/, raw);
  }
  const good = aFormation('saved-1', 'Good');
  const broken = { id: 'saved-2', label: 'Broken', explain: 'x', members: [{ card: 'dragon', dx: 0, dy: 0, delay: 0, face: 1 }] };
  const nan = { id: 'saved-3', label: 'Nan', explain: 'x', members: [{ card: 'moth', dx: 'a', dy: 0 }] };
  const mismatch = { ...aFormation('saved-9', 'Mismatch') };
  const r = B.loadFormations(fakeStorage({ [B.formationKey]: JSON.stringify({ 'saved-1': good, 'saved-2': broken, 'saved-3': nan, 'saved-4': 7, 'other-key': mismatch }) }));
  assert.deepEqual(Object.keys(r.formations), ['saved-1'], 'only the usable formation is kept');
  assert.match(r.note, /skipped|ignored/i);
  assert.ok(!r.note.includes('\n'));
});

test('storage that is absent or throws gives a session-only note and never an exception', () => {
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  for (const bad of [null, undefined, throwing]) {
    const r = B.loadFormations(bad);
    assert.deepEqual(r.formations, {});
    assert.match(r.note, /session/i);
    assert.equal(B.saveFormations(bad, { 'saved-1': aFormation() }), false);
  }
  const setThrows = fakeStorage();
  setThrows.setItem = () => { throw new Error('quota'); };
  assert.equal(B.saveFormations(setThrows, {}), false);
  assert.equal(B.loadFormations(setThrows).note, '', 'reading still works');
});

test('nameFormation: empty names become "Formation N", duplicates get a number, built-in names count', () => {
  const named = map => Object.values(map).map(f => f.label);
  const m = {};
  const add = name => { const n = B.nameFormation(m, name); m[n.id] = { id: n.id, label: n.label }; return n; };
  assert.equal(add('').label, 'Formation 1');
  assert.equal(add('   ').label, 'Formation 2');
  assert.equal(add(undefined).label, 'Formation 3');
  assert.equal(add('Pair').label, 'Pair');
  assert.equal(add('Pair').label, 'Pair 2');
  assert.equal(add(' pair ').label, 'pair 3', 'a name differing in case or spaces is a duplicate');
  assert.equal(add('Candle watch').label, 'Candle watch 2', 'a built-in name is taken too');
  assert.equal(new Set(Object.keys(m)).size, named(m).length, 'every id is different');
  for (const id of Object.keys(m)) assert.ok(!(id in builtIn), 'no id of a built-in formation is reused: ' + id);
  assert.ok(add('x'.repeat(100)).label.length <= 30, 'a long name is cut');
  assert.match(B.nameFormation({}, 'A\nB').label, /^A B$/, 'line breaks become spaces');
});

// ---- select an area, copy and paste (tools A, Task 3) ----
const area = (level, id, pad = 2) => { const b = B.boundsOf(level, id); return { x1: b.x1 - pad, y1: b.y1 - pad, x2: b.x2 + pad, y2: b.y2 + pad }; };
const around = (level, ids, pad = 2) => {
  const boxes = ids.map(id => area(level, id, pad));
  return { x1: Math.min(...boxes.map(b => b.x1)), y1: Math.min(...boxes.map(b => b.y1)), x2: Math.max(...boxes.map(b => b.x2)), y2: Math.max(...boxes.map(b => b.y2)) };
};
// A floor, a shelf, a back block, a candle on the floor, a moth in the air, a lantern on the shelf and naming it.
const furnished = () => yard([block('bk', 450, 520, 330, 380, 'back')], [shelf('sh', 300, 420, 300)],
  [{ id: 'candle-1', type: 'candle', x: 340, y: 409, face: -1, min: 300, max: 400 }, { id: 'moth-1', type: 'moth', x: 480, y: 250, face: 1 },
    { id: 'lantern-1', type: 'lantern', x: 360, y: 300, span: 'sh' }]);
const partAt = (level, id) => game.partsOf(level).find(p => p.id === id);
const entAt = (level, id) => level.entities.find(e => e.id === id);

test('itemsIn selects parts and entities that lie fully inside the box, and never half of one', () => {
  const level = furnished();
  assert.deepEqual(B.itemsIn(level, around(level, ['sh', 'bk', 'moth-1'])).sort(), ['bk', 'lantern-1', 'moth-1', 'sh'], 'the lantern on the shelf is inside too');
  const half = { x1: 290, y1: 280, x2: 360, y2: 330 };
  assert.deepEqual(B.itemsIn(level, half), [], 'a shelf cut by the box is not in it');
  const swapped = around(level, ['bk']);
  assert.deepEqual(B.itemsIn(level, { x1: swapped.x2, y1: swapped.y2, x2: swapped.x1, y2: swapped.y1 }), ['bk'], 'a box dragged up and left is the same box');
  assert.deepEqual(B.itemsIn(level, { x1: NaN, y1: 0, x2: 10, y2: 10 }), []);
  assert.deepEqual(B.itemsIn(level, null), []);
});

test('itemsIn counts the floor of a ground by the stage, so a box that reaches the bottom of the stage takes it', () => {
  const level = furnished();
  assert.ok(B.itemsIn(level, { x1: -5, y1: 380, x2: 2010, y2: 560 }).includes('floor'));
  assert.ok(!B.itemsIn(level, { x1: -5, y1: 380, x2: 2010, y2: 500 }).includes('floor'), 'a box that stops short of the stage floor leaves the ground out');
});

test('itemsIn never takes a set piece: the niche and its badge, the galleries, the roost span and perch', () => {
  const level = furnished();
  const all = { x1: -100, y1: -100, x2: 99999, y2: 99999 };
  const ids = B.itemsIn(level, all);
  for (const gone of ['niche', 'niche-badge', 'watch-gallery', 'toad-span', 'perch']) assert.ok(!ids.includes(gone), gone + ' is a set piece');
  assert.ok(ids.includes('floor') && ids.includes('sh') && ids.includes('candle-1'), 'ordinary things are taken');
  assert.deepEqual(B.itemsIn(level, around(level, ['niche', 'niche-badge'])), []);
});

test('itemsIn takes a whole formation group when one member is inside', () => {
  const placed = B.placeFormation(furnished(), 'candle-watch', { x: 1000, y: 300 });
  const [a, b] = placed.ids;
  const ids = B.itemsIn(placed.level, around(placed.level, [a], 1));
  assert.deepEqual(ids.sort(), [a, b].sort(), 'the other member is far outside the box and comes along');
});

test('cornerOf is the top-left of the selection on the 10 px grid, or null for nothing selectable', () => {
  const level = furnished();
  assert.deepEqual(B.cornerOf(level, ['sh', 'bk']), { x: 300, y: 290 }, 'the shelf board starts 6 px above its line');
  assert.equal(B.cornerOf(level, ['niche']), null);
  assert.equal(B.cornerOf(level, []), null);
  assert.equal(B.cornerOf(level, ['nope']), null);
});

test('copyItems makes plain data with coordinates from the corner, layers kept, and refuses set pieces and nothing', () => {
  const level = furnished();
  const clip = B.copyItems(level, ['sh', 'bk', 'candle-1', 'moth-1', 'lantern-1', 'niche', 'perch']);
  assert.deepEqual(Object.keys(clip).sort(), ['entities', 'height', 'parts', 'width']);
  assert.deepEqual(clip.parts.map(p => [p.kind, p.layer]), [['block', 'back'], ['shelf', 'path']], 'in drawing order, set pieces left out');
  const corner = B.cornerOf(level, ['sh', 'bk', 'candle-1', 'moth-1', 'lantern-1']);
  const sh = clip.parts.find(p => p.kind === 'shelf');
  assert.deepEqual([sh.x1, sh.x2, sh.y], [300 - corner.x, 420 - corner.x, 300 - corner.y]);
  const candle = clip.entities.find(e => e.type === 'candle');
  assert.deepEqual([candle.x, candle.y, candle.min, candle.max, candle.face], [340 - corner.x, 409 - corner.y, 300 - corner.x, 400 - corner.x, -1]);
  assert.equal(clip.entities.find(e => e.type === 'lantern').span, sh.id, 'a span inside the clip is kept by its clip id');
  assert.doesNotThrow(() => structuredClone(clip));
  assert.equal(JSON.parse(json(clip)).parts.length, 2, 'plain JSON');
  assert.ok(clip.width >= 220 && clip.height > 0);
  const lone = B.copyItems(level, ['lantern-1']);
  assert.equal('span' in lone.entities[0], false, 'a span that is not copied is dropped');
  assert.equal(B.copyItems(level, ['niche', 'perch']), null);
  assert.equal(B.copyItems(level, []), null);
  assert.equal(B.copyItems(level, ['nope']), null);
  assert.equal(B.copyItems(level, 'sh'), null);
});

test('copy then paste elsewhere reproduces relative places, layers and facings with new ids, as one undo step', () => {
  const level = furnished(), ids = ['sh', 'bk', 'candle-1', 'moth-1', 'lantern-1'];
  const clip = B.copyItems(level, ids), before = json(level);
  const r = exact(level, l => B.pasteItems(l, clip, { x: 1003, y: 207 }));
  assert.equal(json(level), before);
  assert.equal(r.undo.label, 'Paste');
  assert.equal(r.ids.length, 5);
  for (const id of r.ids) assert.ok(!ids.includes(id) && !partIds(level).includes(id) && !level.entities.some(e => e.id === id), id + ' is new');
  assert.equal(new Set(r.ids).size, 5);
  const [nsh, nbk] = [r.ids.find(i => i.startsWith('shelf')), r.ids.find(i => i.startsWith('block'))].map(id => partAt(r.level, id));
  const corner = B.cornerOf(level, ids), ox = 1000 - corner.x, oy = 210 - corner.y;   // the point snapped to the grid, the corner put on it
  assert.deepEqual([nsh.x1, nsh.y], [300 + ox, 300 + oy]);
  assert.deepEqual([nbk.x1, nbk.x2, nbk.y, nbk.bottom], [450 + ox, 520 + ox, 330 + oy, 380 + oy], 'the block kept its place relative to the shelf');
  assert.deepEqual([nsh.layer, nbk.layer], ['path', 'back']);
  const candle = r.level.entities.find(e => e.id === r.ids.find(i => i.startsWith('candle')));
  assert.deepEqual([candle.x, candle.face, candle.min, candle.max], [340 + ox, -1, 300 + ox, 400 + ox], 'the patrol limits go along');
  assert.equal(candle.y, 409, 'a standing monster settles on the floor under it');
  const moth = r.level.entities.find(e => e.id === r.ids.find(i => i.startsWith('moth')));
  assert.deepEqual([moth.x - 480, moth.y - 250], [ox, oy]);
  const lantern = r.level.entities.find(e => e.id === r.ids.find(i => i.startsWith('lantern')));
  assert.notEqual(lantern.span, 'sh');
  assert.equal(lantern.span, nsh.id, 'the lantern names the pasted shelf, not the old one');
  assert.deepEqual(r.notes, []);
  assert.equal(partAt(r.level, 'sh').x1, 300, 'the originals stay');
});

test('paste at the point snaps it, keeps the clip off the left edge, and refuses clips that are not clips', () => {
  const level = furnished(), clip = B.copyItems(level, ['sh']);
  const r = B.pasteItems(level, clip, { x: -300, y: 120 });
  assert.equal(partAt(r.level, r.ids[0]).x1, 0, 'the corner is kept inside the world');
  for (const bad of [null, undefined, 5, {}, { width: 10, height: 10 }, { width: 10, height: 10, parts: [], entities: [] }, { width: 10, height: 10, parts: 'x', entities: [] }]) {
    const n = B.pasteItems(level, bad, { x: 500, y: 100 });
    assert.equal(n.undo, null, JSON.stringify(bad)); assert.equal(n.level, level); assert.deepEqual(n.ids, []);
  }
  assert.equal(B.pasteItems(level, clip, { x: NaN, y: 100 }).undo, null);
  assert.equal(B.pasteItems(level, clip, null).undo, null);
  const hostile = { width: 100, height: 50, parts: [{ id: 'a', kind: 'ground', x1: 0, x2: 50, y: 10 }, { kind: '__proto__', x1: 0, x2: 50, y: 10 }, { kind: 'shelf', x1: NaN, x2: 50, y: 10 }],
    entities: [{ type: 'constructor', x: 5, y: 5 }, { type: 'dragon', x: 5, y: 5 }, { type: 'moth', x: 'a', y: 5 }] };
  const h = B.pasteItems(level, hostile, { x: 1000, y: 100 });
  assert.equal(h.ids.length, 1, 'only the sound part is pasted');
  assert.equal(h.level.entities.length, level.entities.length);
});

test('Review 4: a ground entity that cannot settle is left out with a note, the parts still paste', () => {
  const level = furnished(), clip = B.copyItems(level, ['sh', 'candle-1', 'moth-1']);
  const r = exact(level, l => B.pasteItems(l, clip, { x: 2020, y: 200 }));   // over the gap between the floor (to 2000) and the toad span (from 2100)
  assert.equal(r.ids.length, 2, 'the shelf and the moth');
  assert.ok(partAt(r.level, r.ids[0]));
  assert.equal(r.level.entities.some(e => e.type === 'candle' && e.id !== 'candle-1'), false);
  assert.equal(r.notes.length, 1);
  assert.match(r.notes[0], /candle/);
  assert.match(r.notes[0], /stand/);
  assert.ok(!r.notes[0].includes('\n'));
  // Everything left out and nothing else pasted: no edit, but the note is still given.
  const only = B.pasteItems(level, B.copyItems(level, ['candle-1']), { x: 2040, y: 200 });
  assert.equal(only.undo, null); assert.equal(only.level, level); assert.deepEqual(only.ids, []); assert.equal(only.notes.length, 1);
});

test('Review 4: a ceiling entity needs an underside above the paste, and is left out otherwise', () => withHanger(() => {
  const level = roofed(), placed = B.placeFormation(level, 'hanger-pair', { x: 760, y: 300 });
  const clip = B.copyItems(placed.level, placed.ids);
  assert.equal(clip.entities.length, 2);
  const open = B.pasteItems(placed.level, clip, { x: 100, y: 300 });
  assert.equal(open.undo, null, 'open air: nothing to hang from');
  assert.match(open.notes[0], /hang/);
  assert.equal(open.notes.length, 1, 'one note for the two');
}));

test('Review 4: a paste past the right end widens the world, undo gives the old level back, and nothing sticks out', () => {
  const level = furnished(), clip = B.copyItems(level, ['sh', 'bk']);
  const r = exact(level, l => B.pasteItems(l, clip, { x: 4800, y: 200 }));
  assert.ok(r.level.width >= 4800 + clip.width, 'the world reaches the right edge of the paste');
  assert.equal(r.level.width % 10, 0);
  assert.ok(r.level.width < 4800 + clip.width + 10, 'and no further than needed');
  for (const id of r.ids) assert.ok(partAt(r.level, id).x2 <= r.level.width);
  assert.equal(B.undo(B.record(B.history(), r.undo)).level.width, level.width);
  assert.equal(B.pasteItems(level, clip, { x: 4000, y: 200 }).level.width, level.width, 'a paste that fits leaves the width alone');
  assert.equal(B.pasteItems(level, clip, { x: 59990, y: 200 }).undo, null, 'the world has a limit');
  game.compile(r.level);
});

test('Review 4: pasting a formation renews its group id and keeps the trigger anchor shared and in the same place', () => {
  const placed = B.placeFormation(furnished(), 'candle-watch', { x: 1000, y: 300 });
  const level = placed.level, clip = B.copyItems(level, placed.ids), corner = B.cornerOf(level, placed.ids);
  const first = exact(level, l => B.pasteItems(l, clip, { x: 1400, y: 300 }));
  const second = B.pasteItems(first.level, clip, { x: 1700, y: 300 });
  const groupOf = (lv, ids) => new Set(ids.map(id => entAt(lv, id).group));
  const [g1, g2] = [groupOf(first.level, first.ids), groupOf(second.level, second.ids)];
  assert.equal(g1.size, 1); assert.equal(g2.size, 1);
  const [n1] = [...g1], [n2] = [...g2], old = placed.group;
  assert.ok(n1 && n2 && n1 !== old && n2 !== old && n1 !== n2, 'every paste is a group of its own');
  assert.equal(first.level.entities.filter(e => e.group === old).length, 2, 'the original group is unchanged');
  const members = first.ids.map(id => entAt(first.level, id));
  assert.deepEqual(members.map(m => [m.x + m.triggerDx, m.y + m.triggerDy]), Array(2).fill([1400 + (1000 - corner.x), 300 + (300 - corner.y)]), 'one shared anchor, at the same place relative to the corner');
  assert.ok(game.compile(first.level).monsters.length >= 4);
});

test('Review 4: a member of a pasted group that cannot settle is left out and the others keep the anchor', () => withHanger(() => {
  const level = roofed(), placed = B.placeFormation(level, 'hanger-pair', { x: 760, y: 300 });
  const clip = B.copyItems(placed.level, placed.ids), corner = B.cornerOf(placed.level, placed.ids);
  // The roof covers x 600..900 (the niche's underside reaches 867..943, so the second member must land past it): members at the
  // corner + 20 and + 140 land at 840 (under the roof) and 960 (past it).
  const r = B.pasteItems(placed.level, clip, { x: 820, y: 300 });
  assert.equal(r.ids.length, 1);
  assert.equal(r.notes.length, 1);
  const kept = entAt(r.level, r.ids[0]);
  assert.deepEqual([kept.x, kept.y], [840, 200]);
  assert.notEqual(kept.group, placed.group);
  const anchor = [820 + (760 - corner.x), 300 + (300 - corner.y)];
  assert.deepEqual([kept.x + kept.triggerDx, kept.y + kept.triggerDy], anchor, 'the trigger point is where the formation had it, relative to the corner');
}));

test('a pasted lantern whose span is not in the clip names none', () => {
  const level = furnished();
  const clip = B.copyItems(level, ['lantern-1', 'floor']);   // the span 'sh' is not in this clip
  const r = B.pasteItems(level, clip, { x: 100, y: 100 });
  const lantern = r.level.entities.find(e => e.id === r.ids.find(i => i.startsWith('lantern')));
  assert.equal(lantern.span, undefined, 'it named a stone outside the clip');
});

test('setLayerOf changes the layer of every part in the list as one undo step and ignores entities', () => {
  const level = furnished();
  const r = exact(level, l => B.setLayerOf(l, ['sh', 'bk', 'candle-1'], 'front'));
  assert.deepEqual([partAt(r.level, 'sh').layer, partAt(r.level, 'bk').layer], ['front', 'front']);
  assert.equal(r.undo.label, 'Layer front');
  assert.deepEqual(r.level.entities, level.entities);
  assert.equal(B.setLayerOf(level, ['candle-1'], 'back').undo, null, 'no part in the list');
  assert.equal(B.setLayerOf(level, ['sh'], 'path').undo, null, 'already there');
  assert.equal(B.setLayerOf(level, ['sh'], 'sky').undo, null, 'unknown layer');
  assert.equal(B.setLayerOf(level, [], 'back').undo, null);
  assert.equal(B.setLayerOf(level, 'sh', 'back').undo, null);
});

test('moveItems moves parts and entities together and rigidly, stopping at the world end for all of them', () => {
  const level = furnished();
  const r = exact(level, l => B.moveItems(l, ['sh', 'bk', 'moth-1'], 40, -20));
  assert.deepEqual([partAt(r.level, 'sh').x1, partAt(r.level, 'sh').y, partAt(r.level, 'bk').bottom, entAt(r.level, 'moth-1').x], [340, 280, 360, 520]);
  const left = B.moveItems(level, ['sh', 'bk'], -400, 0);
  assert.deepEqual([partAt(left.level, 'sh').x1, partAt(left.level, 'bk').x1], [0, 150], 'the leftmost part stops at 0 and the other keeps its distance');
  assert.equal(r.undo.label, 'Move');
});

test('Review 5: a box move of twenty items, a paste and a layer change are one undo record each', () => {
  const shelves = Array.from({ length: 20 }, (_, i) => shelf('s' + i, 100 + i * 60, 140 + i * 60, 200 + (i % 5) * 20));
  const level = yard([], shelves);
  const ids = B.itemsIn(level, { x1: 90, y1: 100, x2: 1300, y2: 400 });
  assert.equal(ids.filter(id => /^s\d+$/.test(id)).length, 20);
  let h = B.history();
  const moved = B.moveItems(level, ids, 40, 10); h = B.record(h, moved.undo);
  const pasted = B.pasteItems(moved.level, B.copyItems(moved.level, ids), { x: 1000, y: 100 }); h = B.record(h, pasted.undo);
  assert.equal(pasted.ids.length, 20);
  const layered = B.setLayerOf(pasted.level, pasted.ids, 'back'); h = B.record(h, layered.undo);
  assert.equal(h.records.length, 3);
  const a = B.undo(h), b = B.undo(a.history), c = B.undo(b.history);
  assert.deepEqual([json(a.level), json(b.level), json(c.level)], [json(pasted.level), json(moved.level), json(level)]);
  assert.equal(c.history.records.length, 0);
});

// ---- stamps: a clip with a base line ----
require('../../demos/vesper-lines/reach.js');
const stamps = globalThis.VesperLevels.stamps;
const practice = globalThis.VesperLevels.practiceYard;
// The practice yard's first bank alone (the gate), a start on it, and a finish bell on the same bank.
function firstBank() {
  const level = structuredClone(practice);
  level.platforms = level.platforms.filter(p => p.id === 'gate');
  level.shelves = [];
  level.entities = [{ id: 'yard-bell', type: 'bell', x: 480, y: 409 }];
  return deepFreeze(level);
}
// A badge on every pasted path surface, so that the level check's own reach analysis (the envelope of real jumps) says whether
// each one can be got to on foot. A surface it cannot reach on foot is a 'spear:' or 'unreachable:' warning.
function reachCheck(level, ids) {
  const surfaces = game.partsOf(level).filter(p => ids.includes(p.id));
  const marked = structuredClone(level);
  surfaces.forEach((p, i) => marked.entities.push({ id: 'mark-' + i, type: 'badge', x: (p.x1 + p.x2) / 2, y: p.y }));
  const found = B.checkLevel(marked).filter(w => /^(spear|unreachable|gap|off-surface):/.test(w.id));
  return { surfaces, found };
}

test('a stamp is placed with its base line on the path surface under the pointer, or at the pointer when there is none', () => {
  const level = firstBank();
  const onBank = B.pasteItems(level, stamps.stair, { x: 200, y: 380 });
  const first = byId(onBank.level, onBank.ids[0]), last = byId(onBank.level, onBank.ids[2]);
  assert.equal(first.y + (stamps.stair.base - stamps.stair.parts[0].y), 409, 'the base line is the bank, 409');
  assert.deepEqual([first.x1, last.y], [200, 409 - 180], 'the corner is at the pointer x; the top step is the clip height above the bank');
  // Pointer inside the stone body and far above it: still the bank under the pointer.
  assert.equal(byId(B.pasteItems(level, stamps.stair, { x: 200, y: 500 }).level, 'ground-1').y, 409 - 60);
  assert.equal(byId(B.pasteItems(level, stamps.stair, { x: 200, y: 100 }).level, 'ground-1').y, 409 - 60);
  // No stone under the pointer: the base line is at the pointer.
  const off = B.pasteItems(level, stamps.stair, { x: 900, y: 400 });
  assert.equal(byId(off.level, off.ids[0]).y, 400 - 60, 'the first step is 60 above the pointer line');
  assert.equal(byId(off.level, off.ids[2]).y, 400 - 180);
  // A clip without a base line (a copied one) keeps pasting by its corner.
  const plain = { width: 100, height: 40, parts: [{ id: 'a', kind: 'shelf', layer: 'path', x1: 0, x2: 100, y: 0 }], entities: [] };
  assert.equal(byId(B.pasteItems(level, plain, { x: 200, y: 300 }).level, 'shelf-1').y, 300);
  // A clip with a bad base line is placed by its corner too (never NaN into the level).
  for (const base of ['x', NaN, null]) assert.equal(byId(B.pasteItems(level, { ...plain, base }, { x: 200, y: 300 }).level, 'shelf-1').y, 300);
  assert.equal(B.pasteItems(level, stamps.stair, { x: 200, y: 380 }).undo.label, 'Paste');
  const frozen = JSON.stringify(stamps);
  B.pasteItems(level, stamps.stair, { x: 200, y: 380 });
  assert.equal(JSON.stringify(stamps), frozen, 'the built-in data is never touched');
});

test('each built-in stamp pasted onto the practice yard\'s first bank is reachable on foot, by the level check\'s own reach envelope', () => {
  const level = firstBank();
  assert.deepEqual(B.checkLevel(level).map(w => w.id), [], 'the bank alone has no warning');
  const spots = { stair: { x: 200, y: 380 }, 'shelf-ladder': { x: 200, y: 380 }, 'drop-gap': { x: 400, y: 380 } };
  for (const [id, point] of Object.entries(spots)) {
    const r = B.pasteItems(level, stamps[id], point);
    assert.equal(r.ids.length, stamps[id].parts.length, id + ': every part pasted');
    const { surfaces, found } = reachCheck(r.level, r.ids);
    assert.equal(surfaces.length, r.ids.length);
    assert.deepEqual(found.map(w => w.id), [], id + ': ' + JSON.stringify(found));
    game.compile(r.level);
  }
});

test('the reach check really fails for a stamp that is too steep: a stair of 150 px steps', () => {
  const level = firstBank();
  const steep = { ...stamps.stair, parts: stamps.stair.parts.map((p, i) => ({ ...p, y: 300 - i * 150 })), height: 450, base: 450 };
  const r = B.pasteItems(level, steep, { x: 200, y: 380 });
  assert.ok(reachCheck(r.level, r.ids).found.some(w => /^unreachable:/.test(w.id) || /^spear:/.test(w.id)), 'a jump of 150 px is not on the envelope');
});

test('the drop gap: too wide to jump, crossed on the shelf, a drop through it lands on the ledge, and both banks are reachable from the ledge', () => {
  const env = globalThis.VesperReach.envelope(), stamp = stamps['drop-gap'];
  const [west, shelfPart, east, ledge] = stamp.parts;
  assert.ok(east.x1 - west.x2 >= 340 && east.x1 - west.x2 > globalThis.VesperReach.gapAt(env, 0), 'at least 340 px, wider than the widest flat running jump');
  assert.ok(shelfPart.y <= west.y && shelfPart.x1 <= west.x2 && shelfPart.x2 >= east.x1, 'the shelf spans the gap at bank height or above');
  const r = B.pasteItems(firstBank(), stamp, { x: 400, y: 380 });
  const [wId, sId, eId, lId] = r.ids, at = id => byId(r.level, id);
  assert.deepEqual([at(wId).y, at(sId).y, at(eId).y, at(lId).y], [409, 409, 409, 489]);
  const onGraph = (level, ids, start) => {
    const marked = structuredClone(level);
    if (start) marked.start = start;
    ids.forEach((id, i) => { const q = byId(level, id); marked.entities.push({ id: 'mark-' + i, type: 'badge', x: (q.x1 + q.x2) / 2, y: q.y }); });
    return B.checkLevel(marked).filter(w => /^(spear|unreachable):/.test(w.id));
  };
  // The shelf is reached from the west bank by a running jump: it starts where the bank ends.
  assert.deepEqual(onGraph(r.level, [sId, eId]), [], 'from the west bank the shelf and then the east bank are reachable');
  // Without the shelf and the ledge the far bank is out of reach: the gap is too wide.
  const bare = structuredClone(r.level);
  bare.shelves = []; bare.platforms = bare.platforms.filter(q => q.id !== lId);
  assert.ok(onGraph(bare, [eId]).some(w => /^unreachable:/.test(w.id)), 'the gap alone cannot be jumped');
  // From the ledge both banks are reached by a jump up (the shelf is taken out so that nothing else helps).
  const ledgeStart = { x: (at(lId).x1 + at(lId).x2) / 2, y: at(lId).y };
  const noShelf = structuredClone(r.level);
  noShelf.shelves = [];
  assert.deepEqual(onGraph(noShelf, [wId, eId], ledgeStart), [], 'from the ledge both banks are within the jump envelope');
  assert.ok(ledge.y - west.y <= 80 && globalThis.VesperReach.gapAt(env, -(ledge.y - west.y)) >= 90, 'the jump up from the ledge is well inside the envelope');
  // Real rules: a courier on the shelf who drops through (Down and Jump) lands on the ledge, and never falls to the fall line.
  const simLevel = structuredClone(r.level);
  simLevel.entities = [];
  const s = game.create({ level: simLevel });
  s.god = true;
  game.placeCourier(s, { x: ledgeStart.x, y: 409 });
  for (let i = 0; i < 20; i++) game.step(s, idle);
  assert.ok(s.player.grounded && s.player.y === 409, 'he stands on the shelf');
  game.step(s, { down: true, jump: true });
  let low = 0;
  for (let i = 0; i < 120; i++) { game.step(s, idle); low = Math.max(low, s.player.y); }
  assert.ok(s.player.grounded && s.player.y === 489, 'he rests on the ledge: ' + s.player.y);
  assert.ok(low < r.level.fallY, 'and never went near the fall line');
  // A jump from the ledge, running to the west, gets back up onto the west bank or the shelf.
  let top = 489;
  for (let i = 0; i < 80; i++) { game.step(s, { left: true, jump: i < 30 }); top = Math.min(top, s.player.y); }
  assert.ok(top <= 409, 'a running jump from the ledge reaches the level of the banks and the shelf');
});

test('final fix wave: the world is capped, and edits past the parts or entities limit are refused with a reason', () => {
  const lim = globalThis.VesperLevelFile.limits;
  const wide = { ...yard(), width: lim.width - 100 };
  assert.equal(B.extendRight(wide, 600).level.width, lim.width);
  assert.equal(B.extendRight({ ...wide, width: lim.width }, 600).undo, null);
  const base = structuredClone(yard());
  while (base.platforms.length + base.shelves.length < lim.parts) base.shelves.push(shelf('pad-' + base.shelves.length, 0, 10, 10, 'back'));
  const full = deepFreeze(base);
  const added = B.addPart(full, { kind: 'ground', x1: 100, x2: 200, y: 409 });
  assert.equal(added.undo, null);
  assert.match(added.refused, new RegExp(String(lim.parts)));
  const crowd = structuredClone(yard());
  while (crowd.entities.length < lim.entities) crowd.entities.push({ id: 'pad-' + crowd.entities.length, type: 'moth', x: 100, y: 100 });
  deepFreeze(crowd);
  const placed = B.placeEntity(crowd, 'moth', { x: 300, y: 200 });
  assert.equal(placed.undo, null);
  assert.match(placed.refused, new RegExp(String(lim.entities)));
  const pasted = B.pasteItems(crowd, { width: 40, height: 40, parts: [], entities: [{ id: 'm', type: 'moth', x: 10, y: 10 }] }, { x: 300, y: 200 });
  assert.equal(pasted.undo, null);
  assert.match(pasted.notes.join(' '), new RegExp(String(lim.entities)));
  const form = B.placeFormation(crowd, 'moth-trio', { x: 300, y: 300 });
  assert.equal(form.undo, null);
});

test('final fix wave: a saved formation goes through the same check as one in a file', () => {
  const ok = { id: 'saved-1', label: 'Fine', explain: '', members: [{ card: 'moth', dx: 0, dy: 0, delay: 10, extra: 1 }] };
  const checked = globalThis.VesperLevelFile.checkFormation(ok, 'saved-1');
  assert.equal(checked.ok, true);
  assert.deepEqual(checked.formation.members[0], { card: 'moth', dx: 0, dy: 0, delay: 10 }, 'unknown member fields are dropped');
  assert.equal(globalThis.VesperLevelFile.checkFormation({ ...ok, id: 'other' }, 'saved-1').ok, false);
  assert.equal(globalThis.VesperLevelFile.checkFormation({ ...ok, members: [{ card: 'moth', dx: 0, dy: 0, delay: 1e9 }] }, 'saved-1').ok, false);
  const r = B.loadFormations(fakeStorage({ [B.formationKey]: JSON.stringify({ 'saved-1': { ...ok, label: "Bob's group" } }) }));
  assert.equal(r.formations['saved-1'].label, 'Bob-s group', 'an odd label is cleaned, not lost');
});

test('a ground at the base stage reaches the floor of the stage, a ledge above it 160 px below its top', () => {
  const level = yard([ground('low', 100, 300, 300), ground('ledge', 400, 600, -300), ground('edge', 700, 800, 0), ground('near', 900, 1000, -1)]);
  const box = id => B.boundsOf(level, id);
  assert.equal(box('low').y2, 562, 'a ground at y 300 still reaches 562');
  assert.equal(box('edge').y2, 562, 'a top at 0 keeps today\'s rule');
  assert.equal(box('ledge').y2, -140, 'a ground at y -300 reaches -140');
  assert.equal(box('near').y2, 159, 'one pixel above the base stage is a ledge');
  assert.equal(box('ledge').y1, -300);
  // A click inside a ledge hits it; one below it does not, and settles on the floor under it.
  assert.equal(B.hitTest(level, { x: 500, y: -200 }).id, 'ledge');
  assert.equal(B.hitTest(level, { x: 500, y: -100 })?.id, undefined, 'below a high ledge there is nothing to hit');
  assert.equal(B.hitTest(level, { x: 1500, y: 450 }).id, 'floor', 'the floor under the base ground, as before');
  // A box that encloses a ledge selects it.
  assert.ok(B.itemsIn(level, { x1: 390, y1: -320, x2: 610, y2: -130 }).includes('ledge'));
  assert.ok(!B.itemsIn(level, { x1: 390, y1: -320, x2: 610, y2: -150 }).includes('ledge'), 'a box that stops short of its bottom does not');
});

// ---- growing upwards ----
test('extendUp lowers top by the amount, is one undo step, and an input that is not a positive number changes nothing', () => {
  const r = exact(crossing, l => B.extendUp(l, 280));
  assert.equal(r.level.top, -280);
  assert.equal(game.topOf(r.level), -280);
  assert.equal(r.undo.op, 'extendUp');
  assert.equal('top' in crossing, false, 'the input is untouched');
  assert.deepEqual(B.undo(B.record(B.history(), r.undo)).level, crossing, 'one undo gives the level back, with no top at all');
  const again = exact(r.level, l => B.extendUp(l, 280));
  assert.equal(again.level.top, -560, 'top only goes down');
  for (const bad of [0, -10, NaN, Infinity, '280', null, undefined]) assert.equal(B.extendUp(crossing, bad).undo, null, String(bad));
});

test('extendUp stops at -2240: the last step is short and a level at the limit does not change', () => {
  let level = crossing;
  const tops = [];
  for (let i = 0; i < 12; i++) {
    const r = B.extendUp(level, 280);
    if (!r.undo) break;
    level = r.level; tops.push(level.top);
  }
  assert.deepEqual(tops, [-280, -560, -840, -1120, -1400, -1680, -1960, -2240]);
  assert.equal(B.extendUp(level, 280).undo, null, 'nothing above the limit');
  assert.equal(B.extendUp(level, 280).level, level, 'the same level comes back');
  const part = exact(crossing, l => B.extendUp(l, 5000));
  assert.equal(part.level.top, -2240, 'a big step is cut at the limit');
  const near = B.extendUp({ ...crossing, top: -2100 }, 280);
  assert.equal(near.level.top, -2240, 'a short step to the limit still counts');
  assert.equal(B.extendUp({ ...crossing, top: -2240 }, 1).undo, null);
  assert.equal(globalThis.VesperLevelFile.limits.top, -2240, 'the file format allows what the builder gives');
});

test('extendUp reads a top that is not a usable number as 0, so a bad value never spreads', () => {
  for (const top of [NaN, 'x', 5, Infinity, null]) {
    const r = B.extendUp({ ...crossing, top }, 280);
    assert.equal(r.level.top, -280, 'a top of ' + String(top) + ' counts as 0 and the result is a clean number');
  }
});

test('extendUp goes through the level file check, and its undo record rebuilds on a running state', () => {
  const r = B.extendUp(crossing, 280);
  assert.equal(globalThis.VesperLevelFile.checkLevel(r.level).ok, true);
  const s = game.create({ level: structuredClone(r.level) });
  game.rebuild(s);
  assert.equal(game.topOf(s.level), -280);
  assert.equal(game.cameraY(s), 0, 'the courier is low: the camera stays on the base stage');
});

// A card may name its own outline, for a monster that cannot always be hit (a sleeper, a grave): {x, y, w, h}, the top left corner.
test('a card with a box hook is outlined, selected and hit-tested by it, even when it has no hit box', () => {
  const probe = { id: 'probe', label: 'Probe', explain: 'A test card.', placement: 'ground', tuning: {}, create: e => ({ ...e, card: 'probe' }),
    step() {}, hitBox: () => null, hurt() {}, contact: () => false, draw() {}, check: () => [], box: e => ({ x: e.x - 20, y: e.y - 30, w: 40, h: 30 }) };
  const saved = globalThis.VesperMonsters;
  globalThis.VesperMonsters = Object.freeze({ ...saved, probe });
  try {
    const level = yard([], [], [{ id: 'p1', type: 'probe', x: 500, y: 409 }, { id: 'c1', type: 'bellbat', x: 900, y: 300 }]);
    const b = B.boundsOf(level, 'p1');
    assert.deepEqual([b.what, b.kind, b.x1, b.y1, b.x2, b.y2], ['entity', 'probe', 480, 379, 520, 409]);
    assert.equal(B.hitTest(level, { x: 500, y: 395 })?.id, 'p1', 'a click inside the outline selects it');
    assert.equal(B.hitTest(level, { x: 500, y: 370 })?.id, undefined, 'and one outside does not');
    // A card without the hook is outlined by its hit box as before.
    const bat = B.boundsOf(level, 'c1');
    assert.ok(bat.x2 - bat.x1 === 30 && bat.y2 - bat.y1 === 20);
  } finally {
    globalThis.VesperMonsters = saved;
  }
});
