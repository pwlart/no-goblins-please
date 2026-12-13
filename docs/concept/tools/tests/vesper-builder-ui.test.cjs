// The builder's editor: pointer mapping, the drawing, selecting and erasing gestures, undo by gesture, palette placement,
// god mode and the world that grows. It drives the editor with world points, the way builder-ui.js does after mapping the mouse.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/level-file.js');
require('../../demos/vesper-lines/builder.js');
require('../../demos/vesper-lines/builder-ui.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const UI = globalThis.VesperBuilderUI;
const crossing = globalThis.VesperLevels.crossing;

function setup(level = structuredClone(crossing)) {
  const s = game.create({ level });
  s.god = true;
  const calls = { changed: 0, now: 1000 };
  const ed = UI.create({ world: () => s, changed: () => { calls.changed++; }, now: () => calls.now });
  return { s, ed, calls, st: ed.state };
}
const drag = (ed, from, to) => { ed.down(from); ed.move({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }); ed.move(to); ed.up(to); };
const p = (x, y) => ({ x, y });
const part = (s, id) => [...s.level.platforms, ...s.level.shelves].find(q => q.id === id);
const json = value => JSON.stringify(value);
const run = (s, ticks, input = {}) => { for (let i = 0; i < ticks; i++) game.step(s, input); return s; };

test('the pointer maps to the world through the camera at any CSS size', () => {
  const rect = { left: 40, top: 300, width: 1162, height: 508.4 };
  assert.deepEqual(UI.toWorld(rect, 0, 0, 40, 300), { x: 0, y: 0 });
  assert.deepEqual(UI.toWorld(rect, 380, 0, 40 + 1162, 300 + 508.4), { x: 380 + 1280, y: 560 });
  for (const size of [{ width: 640, height: 280 }, { width: 1000, height: 437.5 }, { width: 2560, height: 1120 }]) {
    const r = { left: 13.5, top: 77.25, ...size };
    for (const cam of [0, 380, 3580]) for (const w of [p(0, 0), p(100, 409), p(1279, 559), p(2500, 300)]) {
      const c = UI.toClient(r, cam, 0, w), back = UI.toWorld(r, cam, 0, c.x, c.y);
      assert.ok(Math.abs(back.x - w.x) < 1e-9 && Math.abs(back.y - w.y) < 1e-9, 'round trip ' + JSON.stringify([size, cam, w]));
    }
  }
  const half = UI.toWorld({ left: 0, top: 0, width: 640, height: 280 }, 100, 0, 320, 140);
  assert.deepEqual(half, { x: 740, y: 280 }, 'the middle of a half-size stage is the middle of the design stage');
});

test('ground, shelf and block are drawn by dragging, snapped, on the chosen layer, and undo takes each back', () => {
  const { s, ed, st } = setup();
  const start = structuredClone(s.level);
  ed.setTool('ground');
  drag(ed, p(533, 398), p(607, 402));
  assert.deepEqual(part(s, 'ground-1'), { id: 'ground-1', kind: 'ground', layer: 'path', x1: 530, x2: 610, y: 400 }, 'the line is horizontal: the first point sets the height');
  ed.setLayer('back'); ed.setTool('shelf');
  drag(ed, p(700, 300), p(640, 330));
  assert.deepEqual(s.level.shelves.at(-1), { id: 'shelf-1', kind: 'shelf', layer: 'back', x1: 640, x2: 700, y: 300 }, 'dragging left works too');
  ed.setLayer('front'); ed.setTool('block');
  drag(ed, p(700, 340), p(650, 300));
  assert.deepEqual(part(s, 'block-1'), { id: 'block-1', kind: 'block', layer: 'front', x1: 650, x2: 700, y: 300, bottom: 340 });
  assert.equal(st.history.records.length, 3);
  while (st.history.records.length) ed.undo();
  assert.equal(json(s.level), json(start), 'three undos give the crossing back');
});

test('a drag that is too small draws nothing and says so; nothing is recorded', () => {
  const { s, ed, st } = setup();
  ed.setTool('ground');
  drag(ed, p(500, 400), p(504, 400));
  assert.equal(s.level.platforms.length, crossing.platforms.length);
  assert.match(st.note, /further/);
  assert.equal(st.history.records.length, 0);
  ed.setTool('block');
  drag(ed, p(700, 300), p(780, 304));
  assert.equal(s.level.platforms.length, crossing.platforms.length, 'a block needs depth too');
});

test('a drawn part is stone at once: the running courier lands on a new ground and is stopped by a new block', () => {
  const { s, ed } = setup();
  const start = structuredClone(s.level);
  ed.setTool('ground');
  drag(ed, p(520, 380), p(620, 380));
  const p0 = s.player;
  game.placeCourier(s, p(560, 300));
  run(s, 30);
  assert.equal(p0.y, 380, 'he stands on the line the mouse drew; the courier was not reset');
  ed.undo();
  run(s, 90);
  assert.ok(s.player.y > 380, 'and falls when the line is taken back');
  assert.equal(json(s.level), json(start));
});

test('the eraser: one stroke is one undo step, and a fast stroke leaves no gap', () => {
  const { s, ed, st } = setup();
  ed.setTool('shelf');
  drag(ed, p(640, 380), p(680, 380));
  drag(ed, p(700, 380), p(740, 380));
  const before = structuredClone(s.level);
  ed.setTool('eraser');
  ed.down(p(600, 380));
  ed.move(p(760, 380));   // 160 px in one move: the shelves between are erased as well
  ed.up(p(760, 380));
  assert.deepEqual(s.level.shelves.map(q => q.id), ['first-shelf', 'casting-step', 'perch']);
  assert.equal(st.history.records.length, 3, 'two shelves and one stroke');
  ed.undo();
  assert.equal(json(s.level), json(before), 'one undo takes the whole stroke back');
});

test('select: click picks the part on top, drag moves by whole grid steps, one undo step per drag', () => {
  const { s, ed, st } = setup();
  ed.setTool('select');
  ed.down(p(300, 450)); ed.up(p(300, 450));
  assert.deepEqual(st.selection, ['west-bank']);
  assert.equal(st.history.records.length, 0, 'a click edits nothing');
  ed.down(p(1000, 100)); ed.up(p(1000, 100));
  assert.deepEqual(st.selection, [], 'a click on empty sky selects nothing');
  ed.down(p(700, 450));
  ed.move(p(723, 441)); ed.move(p(741, 433));
  ed.up(p(741, 433));
  assert.deepEqual(st.selection, ['raised-span']);
  assert.deepEqual([part(s, 'raised-span').x1, part(s, 'raised-span').y], [654, 359], 'moved by the dragged distance, snapped to the grid (40, -20)');
  assert.equal(st.history.records.length, 1);
  ed.undo();
  assert.deepEqual([part(s, 'raised-span').x1, part(s, 'raised-span').y], [614, 379]);
});

test('a drag that ends where it began leaves no undo record', () => {
  const { s, ed, st } = setup();
  ed.setTool('select');
  ed.down(p(700, 450)); ed.move(p(760, 450)); ed.move(p(700, 450)); ed.up(p(700, 450));
  assert.equal(st.history.records.length, 0);
  assert.equal(part(s, 'raised-span').x1, 614);
});

test('the right edge resizes the width, a block\'s bottom edge its height; both are single undo steps', () => {
  const { s, ed, st } = setup();
  ed.setTool('block');
  drag(ed, p(650, 300), p(720, 340));
  ed.setTool('select');
  ed.down(p(680, 320)); ed.up(p(680, 320));
  assert.deepEqual(st.selection, ['block-1']);
  assert.equal(ed.handleAt(p(720, 320)), 'width');
  assert.equal(ed.handleAt(p(684, 340)), 'height');
  assert.equal(ed.handleAt(p(684, 320)), null);
  assert.equal(ed.handleAt(p(680, 500)), null);
  const depth = st.history.records.length;
  drag(ed, p(720, 320), p(780, 325));
  assert.equal(part(s, 'block-1').x2, 780);
  drag(ed, p(684, 340), p(690, 400));
  assert.deepEqual([part(s, 'block-1').y, part(s, 'block-1').bottom], [300, 400]);
  assert.equal(st.history.records.length, depth + 2);
  // A ground line has a width handle but no height handle.
  ed.down(p(300, 450)); ed.up(p(300, 450));
  assert.equal(ed.handleAt(p(300, 409 + 20)), null);
  assert.equal(ed.handleAt(p(520, 450)), 'width');
});

test('Delete removes the selection; a set piece of the crossing stays and says why', () => {
  const { s, ed, st } = setup();
  ed.setTool('select');
  ed.down(p(905, 260)); ed.up(p(905, 260));
  assert.deepEqual(st.selection, ['niche']);
  assert.equal(ed.remove(), false);
  assert.ok(s.level.niche);
  assert.match(st.note, /cannot be deleted/);
  ed.down(p(1570, 380)); ed.up(p(1570, 380));
  assert.deepEqual(st.selection, ['candle-watch']);
  assert.equal(ed.remove(), true);
  assert.equal(s.candle, undefined, 'the candle is gone from the running state');
  assert.equal(s.level.entities.some(e => e.id === 'candle-watch'), false);
  assert.deepEqual(st.selection, []);
  run(s, 30);
  ed.undo();
  assert.ok(s.candle, 'undo brings it back');
});

test('a move that finds no stone is refused and the level shown is the one the drag began with', () => {
  const { s, ed, st } = setup();
  ed.setTool('select');
  ed.down(p(1570, 380));
  ed.move(p(1570, 380));
  ed.move(p(1570 + 180, 380)); // over the gap beyond the watch span: nothing to stand on there
  assert.equal(s.level.entities.find(e => e.id === 'candle-watch').x, 1570, 'refused: the candle shows where the drag began');
  ed.move(p(1570 + 40, 380));
  assert.equal(s.level.entities.find(e => e.id === 'candle-watch').x, 1610, 'the next step moves again');
  ed.up(p(1570 + 40, 380));
  assert.equal(st.history.records.length, 1);
});

test('the palette places an item on the path surface under the click and selects it; no stone, no item', () => {
  const { s, ed, st } = setup();
  ed.setItem({ kind: 'entity', type: 'candle' });
  ed.down(p(303, 380)); ed.up(p(303, 380));
  const candle = s.level.entities.find(e => e.id === 'candle-1');
  assert.deepEqual([candle.x, candle.y, candle.face], [300, 409, 1]);
  assert.deepEqual(st.selection, ['candle-1']);
  assert.equal(s.monsters.some(m => m.id === 'candle-1'), true, 'and the running level has the monster');
  assert.equal(st.tool, 'place', 'the item stays chosen for the next click');
  ed.setItem({ kind: 'entity', type: 'lantern' });
  const count = s.level.entities.length;
  ed.down(p(560, 300)); ed.up(p(560, 300)); // over the gap at 520..614 with nothing under it
  assert.equal(s.level.entities.length, count);
  assert.match(st.note, /Nothing to stand on/);
  ed.setItem({ kind: 'entity', type: 'ring' });
  ed.down(p(560, 300));
  assert.equal(s.level.entities.at(-1).type, 'ring', 'the ring hangs in the air');
  ed.setItem({ kind: 'formation', id: 'candle-watch' });
  ed.down(p(300, 380));
  const group = s.level.entities.filter(e => e.group);
  assert.equal(group.length, 2);
  assert.deepEqual(group.map(e => e.x), [240, 360]);
  assert.equal(st.history.records.length, 3, "candle, ring and formation; the refused lantern left no record");
});

test('the Layer buttons set the layer of new parts and of the selected part', () => {
  const { s, ed, st } = setup();
  ed.setTool('select');
  ed.down(p(700, 450)); ed.up(p(700, 450));
  ed.setLayer('front');
  assert.equal(part(s, 'raised-span').layer, 'front');
  assert.equal(st.layer, 'front');
  ed.undo();
  assert.equal(part(s, 'raised-span').layer, 'path');
  ed.down(p(1000, 100)); ed.up(p(1000, 100));
  ed.setLayer('back'); ed.setTool('ground');
  drag(ed, p(100, 200), p(200, 200));
  assert.equal(s.level.platforms.at(-1).layer, 'back');
  assert.equal(part(s, 'raised-span').layer, 'path', 'nothing was selected, so only new parts changed');
});

test('god mode: the courier takes no damage, and with it off the tools lock', () => {
  const { s, ed, st } = setup();
  ed.setItem({ kind: 'entity', type: 'candle' });
  ed.down(p(300, 380)); ed.up(p(300, 380));
  assert.equal(s.god, true);
  game.placeCourier(s, p(300, 380));
  run(s, 20);
  assert.equal(s.retries, 0, 'standing in a candle does no harm in god mode');
  ed.setGod(false);
  assert.equal(s.god, false);
  assert.equal(ed.down(p(100, 100)), false, 'the mouse does nothing');
  assert.equal(ed.undo(), false);
  assert.equal(ed.remove(), false);
  const level = json(s.level);
  ed.setLayer('front');
  assert.equal(json(s.level), level);
  game.placeCourier(s, p(s.monsters.find(m => m.id === 'candle-1').x, 380));
  run(s, 5);
  assert.equal(s.retries, 1, 'without god mode the candle catches him');
  ed.setGod(true);
  assert.equal(s.god, true);
  assert.equal(ed.undo(), true);
  assert.equal(st.history.records.length, 0);
});

test('god mode: a fall below the stage still sends the courier back', () => {
  const { s } = setup();
  s.player.y = 700; s.player.grounded = false;
  run(s, 2);
  assert.equal(s.retries, 1);
});

test('test from here puts the courier on the surface below the point and keeps the run', () => {
  const { s, ed } = setup();
  run(s, 10);
  const ticks = s.ticks;
  ed.testFrom(p(760, 300));
  assert.deepEqual([s.player.x, s.player.y, s.player.grounded], [760, 379, true]);
  assert.equal(s.ticks, ticks);
  assert.equal(s.retries, 0);
});

test('the world grows to the right when the courier is near its end, and undo never shrinks it', () => {
  const { s, ed, st } = setup();
  assert.equal(UI.needsRoom(s.level, { x: 4000 }), false);
  assert.equal(UI.needsRoom(s.level, { x: 4600 }), true);
  ed.tick();
  assert.equal(s.level.width, 4860, 'nothing happens far from the end');
  ed.setTool('ground');
  drag(ed, p(100, 200), p(200, 200));
  s.player.x = 4600;
  ed.tick();
  assert.equal(s.level.width, 5460);
  assert.equal(game.cameraX(s), 5460 - 1280, 'the camera can now go further right');
  assert.equal(st.history.records.length, 1, 'growing is not an edit');
  ed.undo();
  assert.equal(s.level.width, 5460, 'the width stays after an undo');
  assert.equal(s.level.platforms.length, crossing.platforms.length);
});

test('the cursor tells what a press would do', () => {
  const { ed } = setup();
  assert.equal(ed.cursor(p(300, 450)), 'move');
  assert.equal(ed.cursor(p(1000, 100)), '');
  ed.setTool('eraser');
  assert.equal(ed.cursor(p(300, 450)), 'crosshair');
  ed.setGod(false);
  assert.equal(ed.cursor(p(300, 450)), '');
});

test('boundsOf gives the box of a part or an entity for the selection outline', () => {
  const level = crossing, B = globalThis.VesperBuilder;
  assert.deepEqual(B.boundsOf(level, 'raised-span'), { what: 'part', kind: 'ground', x1: 614, x2: 1040, y1: 379, y2: 562 });
  assert.deepEqual(B.boundsOf(level, 'niche'), { what: 'part', kind: 'block', x1: 867, x2: 943, y1: 224, y2: 302 });
  assert.equal(B.boundsOf(level, 'candle-watch').what, 'entity');
  assert.equal(B.boundsOf(level, 'niche-badge').what, 'entity');
  assert.equal(B.boundsOf(level, 'nothing'), null);
});

test('the editor never changes the frozen level data and the state stays plain data', () => {
  const frozen = globalThis.VesperLevels.crossing;
  const s = game.create({ level: frozen });
  s.god = true;
  const ed = UI.create({ world: () => s });
  ed.setTool('ground'); drag(ed, p(520, 380), p(620, 380));
  ed.setItem({ kind: 'entity', type: 'candle' }); ed.down(p(300, 380));
  ed.setTool('select'); ed.down(p(700, 450)); ed.move(p(760, 450)); ed.up(p(760, 450));
  ed.remove();
  run(s, 60);
  assert.equal(Object.isFrozen(frozen), true);
  assert.equal(frozen.platforms.length, 8);
  assert.doesNotThrow(() => structuredClone(s));
  assert.equal(json(JSON.parse(json(s))), json(s));
});

// ---- carry-over fixes of the Task 6 review ----
test('keys: Ctrl+Z undoes and Delete removes, but not while the focus is in a form field', () => {
  const key = (props, tag = 'CANVAS') => UI.keyCommand({ key: 'z', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, target: { tagName: tag }, ...props });
  assert.equal(key({ ctrlKey: true }), 'undo');
  assert.equal(key({ metaKey: true, key: 'Z' }), 'undo');
  assert.equal(key({ key: 'Delete' }), 'remove');
  assert.equal(key({ key: 'Backspace' }), 'remove');
  for (const tag of ['INPUT', 'SELECT', 'TEXTAREA']) {
    assert.equal(key({ ctrlKey: true }, tag), null, 'Ctrl+Z in ' + tag);
    assert.equal(key({ key: 'Delete' }, tag), null, 'Delete in ' + tag);
  }
  assert.equal(key({ ctrlKey: true, shiftKey: true }), null);
  assert.equal(key({ ctrlKey: true, altKey: true }), null);
  assert.equal(key({ key: 'Delete', ctrlKey: true }), null);
  assert.equal(key({ key: 'a' }), null);
});

test('a drag keeps working from the grown world when the world grows in the middle of it', () => {
  const { s, ed, st } = setup();
  ed.setTool('select');
  ed.down(p(300, 450)); ed.move(p(320, 450));
  assert.equal(part(s, 'west-bank').x1, 20);
  s.player.x = 4700; ed.tick();
  assert.equal(s.level.width, 5460, 'the world grew during the drag');
  ed.move(p(340, 450));
  assert.equal(s.level.width, 5460, 'the next step of the drag does not give the old width back');
  assert.equal(part(s, 'west-bank').x1, 40);
  ed.up(p(340, 450));
  assert.equal(s.level.width, 5460);
  assert.equal(st.history.records.length, 1);
  ed.undo();
  assert.equal(part(s, 'west-bank').x1, 0);
  assert.equal(s.level.width, 5460, 'and undo keeps the width as before');
  // A drag that ends where it began still leaves no record, even after the world grew.
  ed.down(p(300, 450)); ed.move(p(340, 450)); s.player.x = 5300; ed.tick(); ed.move(p(300, 450)); ed.up(p(300, 450));
  assert.equal(st.history.records.length, 0);
  assert.equal(s.level.width, 6060);
});

test('cancelling a gesture (pointercancel) takes it back instead of committing it', () => {
  const { s, ed, st } = setup();
  const start = json(s.level);
  ed.setTool('select');
  ed.down(p(300, 450)); ed.move(p(360, 450));
  assert.notEqual(json(s.level), start);
  ed.cancel();
  assert.equal(json(s.level), start, 'a move is undone');
  assert.equal(st.drag, null);
  assert.equal(st.history.records.length, 0);
  ed.setTool('eraser');
  ed.down(p(580, 395)); ed.move(p(660, 395));
  assert.notEqual(json(s.level), start);
  ed.cancel();
  assert.equal(json(s.level), start, 'an erase stroke is undone');
  assert.equal(st.history.records.length, 0);
  ed.setTool('ground');
  ed.down(p(100, 200)); ed.move(p(200, 200)); ed.cancel();
  assert.equal(json(s.level), start, 'a half-drawn part is dropped');
  ed.cancel();
  assert.equal(st.history.records.length, 0, 'cancelling with nothing going on does nothing');
  // An earlier edit stays.
  drag(ed, p(100, 200), p(200, 200));
  ed.setTool('select');
  ed.down(p(300, 450)); ed.move(p(360, 450)); ed.cancel();
  assert.equal(st.history.records.length, 1);
  assert.ok(part(s, 'ground-1'));
});

test('the snapshot for the browser checks does not throw before a world exists', () => {
  const { ed, st } = setup();
  const empty = UI.snapshot(null, st, { camera: 0, tint: false, active: false });
  assert.equal(empty.level, null);
  assert.equal(empty.player, null);
  assert.deepEqual(empty.monsters, []);
  assert.equal(empty.tool, 'select');
  const { s } = setup();
  const full = UI.snapshot(s, st, { camera: 12, tint: true, active: true });
  assert.equal(full.level.id, 'crossing');
  assert.deepEqual(full.player, { x: 132, y: 409, grounded: true });
  assert.equal(full.camera, 12);
  assert.deepEqual(JSON.parse(json(full)), full, 'plain data');
});

// ---- the reach switch and the level check ----
test('the reach overlay is a switch of the editor, on at the start', () => {
  const { ed, st, calls } = setup();
  assert.equal(st.reach, true);
  const n = calls.changed;
  ed.setReach(false);
  assert.equal(st.reach, false);
  assert.ok(calls.changed > n);
  ed.setReach(true);
  assert.equal(st.reach, true);
});

test('the warnings follow the level and are worked out once for each level', () => {
  const { ed } = setup();
  assert.deepEqual(ed.warnings().map(w => w.id), ['spear:niche-badge']);
  const same = ed.warnings();
  assert.equal(ed.warnings(), same, 'the same level: the same list');
  ed.setTool('select');
  ed.down(p(4790, 380)); ed.up(p(4790, 380));
  assert.deepEqual(ed.state.selection, ['finish-bell']);
  ed.remove();
  assert.deepEqual(ed.warnings().map(w => w.id), ['no-bell', 'spear:niche-badge']);
  ed.undo();
  assert.deepEqual(ed.warnings().map(w => w.id), ['spear:niche-badge']);
});

test('Show moves the camera to a warning and marks the spot for about two seconds', () => {
  const { s, ed, st, calls } = setup();
  const w = { id: 'spear:niche-badge', severity: 'info', text: 'x.', x: 905, y: 224 };
  const near = game.cameraX(s);
  ed.show(w);
  assert.equal(game.cameraX(s), 905 - 640 > 0 ? 905 - 640 : 0, 'the warning is in the middle of the view');
  assert.deepEqual(st.mark && [st.mark.id, st.mark.x, st.mark.y], ['spear:niche-badge', 905, 224]);
  assert.equal(ed.markAge(), 0);
  calls.now += 1500;
  assert.equal(ed.marked(), true);
  calls.now += 700;
  assert.equal(ed.marked(), false, 'the ring is gone after two seconds');
  ed.show({ ...w, x: 3000 });
  assert.equal(game.cameraX(s), 3000 - 640);
  // The camera goes back by itself when the courier moves, or on request.
  ed.tick();
  assert.equal(game.cameraX(s), 3000 - 640, 'a courier who stands still keeps the view where it was sent');
  run(s, 3, { right: true }); ed.tick();
  assert.equal(game.cameraX(s), game.cameraX({ ...s, look: undefined }), 'he moved: the camera follows him again');
  assert.equal(s.look, undefined);
  ed.show(w);
  ed.backToCourier();
  assert.equal(s.look, undefined);
  assert.notEqual(near, undefined);
  // Far to the right the camera stops at the end of the world.
  ed.show({ ...w, x: 99999 });
  assert.equal(game.cameraX(s), s.level.width - 1280);
  ed.backToCourier();
});

test('Ungroup takes the selected piece out of its formation, is one undo step, and is locked without a group or god mode', () => {
  const { s, ed, st } = setup();
  ed.setItem({ kind: 'formation', id: 'candle-watch' });
  ed.down(p(300, 380)); ed.up(p(300, 380));
  const [first, second] = s.level.entities.filter(e => e.group);
  assert.deepEqual(st.selection, [first.id], 'the first member is selected');
  assert.equal(ed.canUngroup(), true);
  const before = json(s.level), depth = st.history.records.length;
  assert.equal(ed.ungroup(), true);
  assert.equal(s.level.entities.some(e => e.group === first.group), false, 'the group id is gone from every member');
  assert.equal(st.history.records.length, depth + 1, 'one undo step');
  assert.equal(ed.canUngroup(), false, 'nothing left to ungroup');
  assert.equal(ed.ungroup(), false);
  assert.equal(st.history.records.length, depth + 1, 'a refused ungroup leaves no record');
  // A piece that was never grouped has nothing to ungroup.
  ed.setTool('select'); ed.down(p(1570, 380)); ed.up(p(1570, 380));
  assert.deepEqual(st.selection, ['candle-watch']);
  assert.equal(ed.canUngroup(), false);
  assert.equal(ed.ungroup(), false);
  // Undo gives the group back, exactly.
  assert.equal(ed.undo(), true);
  assert.equal(json(s.level), before);
  assert.equal(s.level.entities.find(e => e.id === second.id).group, first.group);
  // With god mode off the tool is locked.
  st.selection = [first.id]; ed.setGod(false);
  assert.equal(ed.canUngroup(), false);
  assert.equal(ed.ungroup(), false);
  assert.equal(json(s.level), before);
});

test('a refused delete says it is a set piece of the level, in the crossing and in any other level', () => {
  const { st, ed } = setup();
  ed.setTool('select'); ed.down(p(905, 260)); ed.up(p(905, 260));
  assert.equal(ed.remove(), false);
  assert.equal(st.note, 'This piece is a set piece of the level and cannot be deleted.');
  assert.doesNotMatch(st.note, /crossing/i);
});

// ---- selecting several, Delete and drag for all, Save as formation (Task 5) ----
const shiftClick = (ed, at) => { ed.down(at, { shift: true }); ed.up(at); };
const click = (ed, at) => { ed.down(at); ed.up(at); };
// Two candles and a moth on the crossing's west bank, high enough that a drag of 40 px keeps all of them on stone.
function withMonsters(storage) {
  const r = setup();
  if (storage !== undefined) {
    r.ed = UI.create({ world: () => r.s, changed: () => { r.calls.changed++; }, now: () => r.calls.now, storage });
    r.st = r.ed.state;
  }
  const placed = [['candle', p(300, 380)], ['candle', p(380, 380)], ['moth', p(340, 250)]];
  r.ed.setTool('select');
  for (const [type, at] of placed) { r.ed.setItem({ kind: 'entity', type }); r.ed.down(at); r.ed.up(at); }
  r.ed.setTool('select');
  return r;
}
const fakeStore = (initial = {}) => {
  const data = { ...initial };
  return Object.assign({ data, writes: 0 }, { getItem(k) { return k in data ? data[k] : null; }, setItem(k, v) { this.writes++; data[k] = String(v); }, removeItem(k) { delete data[k]; } });
};

test('shift-click adds an item to the selection and removes it again; parts count too, empty air changes nothing', () => {
  const { ed, st } = withMonsters();
  click(ed, p(300, 360));
  assert.deepEqual(ed.selectedIds(), ['candle-1']);
  shiftClick(ed, p(340, 250));
  assert.deepEqual(ed.selectedIds().sort(), ['candle-1', 'moth-1']);
  shiftClick(ed, p(380, 360));
  assert.equal(ed.selectedIds().length, 3);
  shiftClick(ed, p(300, 360));
  assert.deepEqual(ed.selectedIds().sort(), ['candle-2', 'moth-1'], 'a second shift-click takes it out');
  const before = ed.selectedIds().sort();
  shiftClick(ed, p(100, 450)); // the west bank itself: a part
  assert.deepEqual(ed.selectedIds().sort(), [...before, 'west-bank'].sort(), 'a part joins the selection like an entity');
  shiftClick(ed, p(100, 450));
  assert.deepEqual(ed.selectedIds().sort(), before, 'and goes again');
  shiftClick(ed, p(40, 40));   // empty air
  assert.deepEqual(ed.selectedIds().sort(), before, 'empty air changes nothing');
  assert.equal(st.history.records.length, 3, 'selecting is no edit');
  click(ed, p(300, 360));
  assert.deepEqual(ed.selectedIds(), ['candle-1'], 'a plain click selects one again');
  click(ed, p(40, 40));
  assert.deepEqual(ed.selectedIds(), [], 'an empty click clears');
});

test('a shift-click while a part is selected adds the entity to it, and shift-click is a no-op out of god mode', () => {
  const { s, ed } = withMonsters();
  click(ed, p(100, 450));
  assert.equal(ed.selectedIds().length, 1);
  shiftClick(ed, p(300, 360));
  assert.deepEqual(ed.selectedIds().sort(), ['candle-1', 'west-bank'], 'a part and an entity are selected together');
  ed.setTool('eraser'); ed.setTool('select');
  s.god = false; ed.setGod(false);
  shiftClick(ed, p(340, 250));
  assert.deepEqual(ed.selectedIds(), [], 'with god mode off nothing is selected');
});

test('dragging one of several selected entities moves them all as one undo step, and a refused step moves none', () => {
  const { s, ed, st } = withMonsters();
  click(ed, p(300, 380)); shiftClick(ed, p(340, 250));
  const depth = st.history.records.length, at = id => s.level.entities.find(e => e.id === id);
  drag(ed, p(340, 250), p(360, 220));
  assert.deepEqual([at('candle-1').x, at('moth-1').x, at('moth-1').y], [320, 360, 220], 'both moved');
  assert.equal(at('candle-2').x, 380, 'the unselected one stayed');
  assert.equal(st.history.records.length, depth + 1, 'one drag is one undo step');
  assert.deepEqual(ed.selectedIds().sort(), ['candle-1', 'moth-1'], 'the selection stays');
  ed.undo();
  assert.deepEqual([at('candle-1').x, at('moth-1').x, at('moth-1').y], [300, 340, 250]);
  // A drag that takes one member off all stone changes nothing at the end.
  const before = json(s.level);
  drag(ed, p(340, 250), p(600, 250)); // the candle would land in the gap east of the west bank
  assert.equal(json(s.level), before, 'a refused drag moves none');
  assert.equal(st.history.records.length, depth, 'and records nothing');
});

test('dragging an entity that is not in the selection selects only it', () => {
  const { s, ed } = withMonsters();
  click(ed, p(300, 380)); shiftClick(ed, p(340, 250));
  drag(ed, p(380, 380), p(400, 380));
  assert.deepEqual(ed.selectedIds(), ['candle-2']);
  assert.equal(s.level.entities.find(e => e.id === 'candle-1').x, 300);
});

test('Delete removes the whole selection as one undo step', () => {
  const { s, ed, st } = withMonsters();
  click(ed, p(300, 380)); shiftClick(ed, p(340, 250));
  const depth = st.history.records.length;
  assert.equal(ed.remove(), true);
  assert.deepEqual(s.level.entities.map(e => e.id).filter(id => /^(candle|moth)-\d/.test(id)), ['candle-2']);
  assert.deepEqual(ed.selectedIds(), []);
  assert.equal(st.history.records.length, depth + 1);
  ed.undo();
  assert.equal(s.level.entities.filter(e => /^(candle|moth)-\d/.test(e.id)).length, 3, 'one undo brings both back');
});

test('undo drops selected ids that are gone', () => {
  const { ed } = withMonsters();
  click(ed, p(300, 380)); shiftClick(ed, p(340, 250));
  ed.undo(); // the moth placement goes
  assert.deepEqual(ed.selectedIds(), ['candle-1']);
});

test('Save as formation needs two monsters, names the group in the bar, and the list gains it with a remove', () => {
  const store = fakeStore(), { s, ed, st, calls } = withMonsters(store);
  assert.equal(ed.canSaveFormation(), false, 'nothing selected');
  click(ed, p(300, 380));
  assert.equal(ed.canSaveFormation(), false, 'one monster');
  assert.equal(ed.saveFormation('Solo'), null);
  shiftClick(ed, p(340, 250));
  assert.equal(ed.canSaveFormation(), true, 'two monsters');
  const depth = st.history.records.length, before = json(s.level), changed = calls.changed;
  const saved = ed.saveFormation('Pair');
  assert.equal(saved.label, 'Pair');
  assert.equal(saved.id, 'saved-1');
  assert.equal(saved.members.length, 2);
  assert.equal(json(s.level), before, 'saving a formation does not change the level');
  assert.equal(st.history.records.length, depth, 'and is no undo step');
  assert.ok(calls.changed > changed, 'the page is told');
  assert.deepEqual(Object.keys(JSON.parse(store.data['vesper-builder-formations'])), ['saved-1'], 'written under the key');
  const list = ed.formations();
  assert.deepEqual(list.map(f => f.id), [...Object.keys(globalThis.VesperFormations), 'saved-1'], 'built-in first, then saved');
  assert.equal(list.find(f => f.id === 'saved-1').saved, true);
  assert.ok(!list.find(f => f.id === 'candle-watch').saved);
  // The same name again gets a number; an empty name falls back.
  assert.equal(ed.saveFormation('Pair').label, 'Pair 2');
  assert.equal(ed.saveFormation('  ').label, 'Formation 1');
  // Place it from the palette: the group lands around the click, all members.
  ed.setItem({ kind: 'formation', id: 'saved-1', type: 'saved-1', formation: ed.formations().find(f => f.id === 'saved-1') });
  click(ed, p(700, 300));
  assert.equal(s.level.entities.filter(e => e.group).length, 2);
  // Remove from the list: gone from the key, the placing item is cleared, nothing in the level changes.
  const level = json(s.level);
  assert.equal(ed.removeFormation('saved-1'), true);
  assert.equal(st.item, null, 'the removed formation is no longer being placed');
  assert.ok(!ed.formations().some(f => f.id === 'saved-1'));
  assert.ok(!('saved-1' in JSON.parse(store.data['vesper-builder-formations'])));
  assert.equal(json(s.level), level);
  assert.equal(ed.removeFormation('candle-watch'), false, 'a built-in cannot be removed');
  assert.equal(ed.removeFormation('nope'), false);
});

test('a new editor loads the saved formations from storage, with the note about what it skipped', () => {
  const store = fakeStore();
  const a = withMonsters(store);
  click(a.ed, p(300, 380)); shiftClick(a.ed, p(340, 250));
  a.ed.saveFormation('Pair');
  const b = withMonsters(store);
  assert.deepEqual(b.ed.formations().filter(f => f.saved).map(f => f.label), ['Pair'], 'the second editor, as after a reload, has it');
  assert.equal(b.ed.formationNote(), '');
  const broken = withMonsters(fakeStore({ 'vesper-builder-formations': '{nope' }));
  assert.deepEqual(broken.ed.formations().filter(f => f.saved), []);
  assert.match(broken.ed.formationNote(), /could not be read/);
});

test('without storage or with storage that throws, saving works for the session and says so in one line', () => {
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  for (const storage of [null, throwing]) {
    const { ed, st } = withMonsters(storage);
    assert.match(ed.formationNote(), /session/i);
    click(ed, p(300, 380)); shiftClick(ed, p(340, 250));
    const saved = ed.saveFormation('Pair');
    assert.equal(saved.label, 'Pair', 'it is saved for the session');
    assert.ok(ed.formations().some(f => f.saved));
    assert.match(ed.formationNote(), /^[^\n]*session[^\n]*$/i);
    assert.equal(st.note.includes('\n'), false);
  }
  // A storage that works at first and then throws on write.
  const store = fakeStore();
  const { ed } = withMonsters(store);
  store.setItem = () => { throw new Error('quota'); };
  click(ed, p(300, 380)); shiftClick(ed, p(340, 250));
  assert.ok(ed.saveFormation('Pair'));
  assert.match(ed.formationNote(), /session/i);
});

test('the snapshot lists every selected id', () => {
  const { s, ed, st } = withMonsters();
  click(ed, p(300, 380)); shiftClick(ed, p(340, 250));
  const snap = UI.snapshot(s, st, { camera: 0, tint: false, active: true });
  assert.deepEqual(snap.selection.sort(), ['candle-1', 'moth-1']);
  assert.equal(snap.selected, undefined, 'one array, one name');
  snap.selection.push('x');
  assert.equal(ed.selectedIds().length, 2, 'the snapshot is a copy');
});

// ---- autosave, My levels, export and import ----
const File = globalThis.VesperLevelFile;
const key = { autosave: 'vesper-builder-autosave', levels: 'vesper-builder-levels', last: 'vesper-builder-last', stamps: 'vesper-builder-stamps', formations: 'vesper-builder-formations' };
function timers() {
  const t = { queue: [], calls: [] };
  t.schedule = (fn, ms) => { const h = { fn, ms, dead: false }; t.queue.push(h); t.calls.push(ms); return h; };
  t.unschedule = h => { h.dead = true; };
  t.fire = () => { for (const h of t.queue.splice(0)) if (!h.dead) h.fn(); };
  return t;
}
// An editor on a store, with a manual clock for the autosave and a record of the levels it was asked to open.
function on(storage, level = structuredClone(crossing)) {
  const s = game.create({ level });
  s.god = true;
  const t = timers(), opened = [];
  const ed = UI.create({ world: () => s, changed() {}, storage, schedule: t.schedule, unschedule: t.unschedule, open: o => opened.push(o) });
  return { s, ed, t, opened, st: ed.state };
}
const drawGround = (ed, from = p(533, 398), to = p(607, 402)) => { ed.setTool('ground'); drag(ed, from, to); };
const stored = (store, k) => JSON.parse(store.data[k]);

test('an edit is saved 500 ms after the last one, and a new editor opens the level as it was left', () => {
  const store = fakeStore(), { s, ed, t } = on(store);
  assert.equal(ed.start().key, 'crossing');
  drawGround(ed);
  assert.deepEqual(t.calls.at(-1), 500, 'the delay is 500 ms');
  assert.equal(key.autosave in store.data, false, 'nothing is written before the delay is over');
  drawGround(ed, p(700, 398), p(780, 398));
  assert.equal(t.queue.filter(h => !h.dead).length, 1, 'a later edit moves the single timer');
  t.fire();
  assert.deepEqual(Object.keys(stored(store, key.autosave)), ['crossing']);
  const again = on(store).ed.start();
  assert.equal(again.key, 'crossing');
  assert.equal(json(again.level), json(s.level), 'the level comes back as it was');
  assert.equal(on(store, again.level).s.level.platforms.length, crossing.platforms.length + 2);
});

test('leaving the builder writes what is waiting; with nothing changed nothing is written', () => {
  const store = fakeStore(), { ed, st } = on(store);
  ed.flush();
  assert.equal(key.autosave in store.data, false, 'an untouched level is not saved');
  drawGround(ed);
  ed.flush();
  assert.equal(stored(store, key.autosave).crossing.platforms.at(-1).id, 'ground-1');
  const writes = store.writes;
  ed.flush();
  assert.equal(store.writes, writes, 'flushing twice writes once');
  ed.undo();
  assert.equal(st.history.records.length, 0);
  ed.flush();
  assert.equal(stored(store, key.autosave).crossing.platforms.length, crossing.platforms.length, 'undo is an edit too');
});

test('Reset level asks once, Keep changes nothing, Reset throws the saved edits away and opens the built-in level', () => {
  const store = fakeStore(), { ed, st, opened } = on(store);
  drawGround(ed); ed.flush();
  assert.equal(ed.askReset(), true);
  assert.equal(ed.confirmText(), 'Reset and lose your edits?');
  ed.cancelConfirm();
  assert.equal(ed.confirmText(), '');
  assert.ok(stored(store, key.autosave).crossing, 'Keep keeps the edits');
  assert.equal(opened.length, 0);
  ed.askReset();
  assert.equal(ed.answerYes(), true);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].key, 'crossing');
  assert.equal(json(opened[0].level), json(crossing), 'the built-in level, without the edits');
  assert.equal('crossing' in stored(store, key.autosave), false, 'the saved edits are gone');
  assert.equal(st.history.records.length, 0, 'an opened level starts with an empty undo history');
  assert.equal(json(on(store).ed.start().level), json(crossing));
});

test('Reset level is for built-in levels only, with god mode on or off', () => {
  const store = fakeStore(), { ed } = on(store);
  ed.setGod(false);
  assert.equal(ed.canReset(), true);
  ed.setGod(true);
  ed.saveAs('Mine');
  assert.equal(ed.canReset(), false);
  assert.equal(ed.askReset(), false);
  assert.equal(ed.confirmText(), '');
});

test('Save as copies the current state into My levels, opens the copy, and its edits go to its own entry', () => {
  const store = fakeStore(), { s, ed, st } = on(store);
  drawGround(ed); ed.flush();
  const autosaved = store.data[key.autosave];
  const made = ed.saveAs('My yard');
  assert.deepEqual(made, { id: 'l1', name: 'My yard' });
  assert.equal(st.levelKey, 'own:l1');
  assert.equal(st.history.records.length, 0, 'the copy starts with an empty undo history');
  assert.deepEqual(stored(store, key.levels).l1.name, 'My yard');
  assert.equal(stored(store, key.levels).l1.level.platforms.length, crossing.platforms.length + 1, 'the edits were copied');
  assert.deepEqual(stored(store, key.last), { key: 'own:l1' });
  drawGround(ed, p(700, 398), p(780, 398));
  ed.flush();
  assert.equal(stored(store, key.levels).l1.level.platforms.length, crossing.platforms.length + 2, 'later edits go into the entry');
  assert.equal(store.data[key.autosave], autosaved, 'the built-in level\'s autosave stays as it was');
  assert.equal(json(s.level.platforms), json(stored(store, key.levels).l1.level.platforms));
  const again = on(store).ed;
  assert.equal(again.start().key, 'own:l1', 'the level opened last is opened on entering');
  assert.deepEqual(again.choices().own, [{ id: 'l1', key: 'own:l1', name: 'My yard' }]);
  assert.deepEqual(again.choices().builtin.map(c => c.key), ['crossing', 'yard', 'monsters', 'tower', 'crypt', 'beetle'], 'built-in first, from data');
  assert.equal(ed.saveAs('My yard').name, 'My yard 2', 'a name that is taken gets a number');
  assert.equal(ed.saveAs('  ').name, 'My level');
  assert.equal(ed.saveAs('<b>x</b>').name, '-b-x--b-', 'characters a file would refuse are cleaned');
});

test('rename keeps the level and its place; delete asks once and opens a built-in level when the open one goes', () => {
  const store = fakeStore(), { ed, opened, st } = on(store);
  ed.saveAs('One'); ed.saveAs('Two');
  assert.equal(ed.startRename('l1'), true);
  assert.equal(st.renaming, 'l1');
  assert.equal(ed.rename('l1', 'Uno'), true);
  assert.equal(st.renaming, null);
  assert.deepEqual(ed.choices().own.map(o => o.name), ['Uno', 'Two']);
  assert.equal(ed.rename('l1', 'Two'), true);
  assert.deepEqual(ed.choices().own.map(o => o.name), ['Two 2', 'Two'], 'a taken name gets a number');
  assert.equal(ed.rename('nope', 'x'), false);
  // Delete l1 while l2 is open: no level is opened.
  assert.equal(ed.askDelete('l1'), true);
  assert.equal(ed.confirmText(), 'Delete "Two 2" for good?');
  ed.cancelConfirm();
  assert.equal(ed.choices().own.length, 2);
  ed.askDelete('l1'); ed.answerYes();
  assert.deepEqual(ed.choices().own.map(o => o.id), ['l2']);
  assert.deepEqual(Object.keys(stored(store, key.levels)), ['l2']);
  assert.equal(opened.length, 0);
  assert.equal(st.levelKey, 'own:l2');
  // Delete the open one: the crossing is opened.
  ed.askDelete('l2'); ed.answerYes();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].key, 'crossing');
  assert.equal(st.levelKey, 'crossing');
  assert.deepEqual(stored(store, key.levels), {});
  assert.equal(on(store).ed.start().key, 'crossing', 'a deleted level is not opened again');
});

test('opening a level from the choice saves the one left, starts a run and an empty history', () => {
  const store = fakeStore(), { ed, st, opened } = on(store);
  drawGround(ed);
  assert.equal(st.history.records.length, 1);
  assert.equal(ed.openLevel('yard'), true);
  assert.equal(opened.at(-1).key, 'yard');
  assert.equal(json(opened.at(-1).level), json(globalThis.VesperLevels.practiceYard));
  assert.equal(st.history.records.length, 0);
  assert.equal(st.levelKey, 'yard');
  assert.equal(stored(store, key.autosave).crossing.platforms.at(-1).id, 'ground-1', 'the level left was saved first');
  ed.openLevel('crossing');
  assert.equal(opened.at(-1).level.platforms.at(-1).id, 'ground-1', 'and comes back with its edits');
  assert.equal(ed.openLevel('own:nope'), false);
  assert.match(st.note, /not available/);
  assert.equal(st.levelKey, 'crossing');
});

const sampleFile = (name = 'Imported yard') => File.toFile({ name, level: globalThis.VesperLevels.practiceYard,
  formations: { 'saved-1': { id: 'saved-1', label: 'Pair', explain: 'x', members: [{ card: 'candle', dx: -30, dy: 0, delay: 0, face: 1 }, { card: 'candle', dx: 30, dy: 0, delay: 0, face: 1 }] } },
  stamps: { 'stamp-1': { id: 'stamp-1', label: 'Step', explain: '', width: 80, height: 40, parts: [{ kind: 'shelf', layer: 'path', x1: 0, x2: 80, y: 20 }], entities: [] } } });

test('importing a valid file adds it to My levels, opens it, and merges its formations and stamps once', () => {
  const store = fakeStore(), { ed, st, opened } = on(store);
  drawGround(ed);
  assert.equal(ed.importText(sampleFile()), true);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].key, 'own:l1');
  assert.equal(json(opened[0].level), json(globalThis.VesperLevels.practiceYard));
  assert.equal(st.levelKey, 'own:l1');
  assert.equal(st.history.records.length, 0, 'undo after an import has nothing to take back');
  assert.match(st.note, /Opened "Imported yard"/);
  assert.equal(stored(store, key.levels).l1.name, 'Imported yard');
  assert.deepEqual(Object.values(stored(store, key.formations)).map(f => f.label), ['Pair']);
  assert.deepEqual(Object.values(stored(store, key.stamps)).map(f => f.label), ['Step']);
  assert.deepEqual(Object.keys(ed.savedStamps()), ['stamp-1']);
  // The same file again: a second level, but the formation and the stamp are not doubled.
  ed.importText(sampleFile());
  assert.deepEqual(ed.choices().own.map(o => o.name), ['Imported yard', 'Imported yard 2']);
  assert.equal(Object.keys(stored(store, key.formations)).length, 1);
  assert.equal(Object.keys(stored(store, key.stamps)).length, 1);
  assert.equal(ed.formations().filter(f => f.saved).length, 1);
  // A formation with the same name and other content is added under a new id and a numbered label.
  const other = JSON.parse(sampleFile());
  other.formations['saved-1'].members[0].dx = -50;
  other.stamps['stamp-1'].width = 90;
  ed.importText(JSON.stringify(other));
  assert.deepEqual(Object.values(stored(store, key.formations)).map(f => f.label), ['Pair', 'Pair 2']);
  assert.deepEqual(Object.values(stored(store, key.stamps)).map(f => f.label), ['Step', 'Step 2']);
  assert.deepEqual(new Set(Object.keys(stored(store, key.stamps))).size, 2);
});

test('an invalid file changes nothing and says why; unknown monsters load without them and say so', () => {
  const store = fakeStore(), { ed, st, opened } = on(store);
  drawGround(ed);
  const before = { levels: ed.choices(), data: JSON.stringify(store.data), level: st.levelKey, depth: st.history.records.length };
  const bad = [['not json', /not a level|damaged/], [JSON.stringify({ format: 'vesper-level', version: 2 }), /newer/], ['x'.repeat(3 * 1024 * 1024), /2 MB/],
    ['{"format":"vesper-level","version":1,"name":"a","level":{"__proto__":{}}}', /__proto__/]];
  for (const [text, message] of bad) {
    assert.equal(ed.importText(text), false);
    assert.match(st.note, message);
  }
  assert.equal(opened.length, 0);
  assert.equal(st.levelKey, before.level);
  assert.equal(st.history.records.length, before.depth, 'the undo history is kept');
  assert.equal(JSON.stringify(ed.choices()), JSON.stringify(before.levels));
  assert.equal(JSON.stringify(store.data), before.data, 'nothing was written');
  const withDragon = JSON.parse(sampleFile());
  withDragon.level.entities.push({ id: 'dragon-1', type: 'dragon', x: 300, y: 300 });
  assert.equal(ed.importText(JSON.stringify(withDragon)), true);
  assert.match(st.note, /dragon/);
});

test('export gives a file that opens again, with the saved formations and stamps; a level that would not open is not offered', () => {
  const store = fakeStore(), first = on(store);
  first.ed.importText(sampleFile());
  const { ed } = on(store, first.opened[0].level);
  assert.equal(ed.start().key, 'own:l1');
  const out = ed.exportFile();
  assert.equal(out.name, 'Imported yard');
  assert.equal(out.filename, 'imported-yard.vesper.json');
  const back = File.parse(out.text);
  assert.equal(back.ok, true, back.error);
  assert.equal(json(back.level), json(globalThis.VesperLevels.practiceYard));
  assert.deepEqual(Object.values(back.formations).map(f => f.label), ['Pair']);
  assert.deepEqual(Object.values(back.stamps).map(f => f.label), ['Step']);
  // A built-in level is named by its label.
  ed.openLevel('crossing');
  assert.equal(ed.exportFile().filename, 'the-crossing.vesper.json');
  // A level toFile writes but parse refuses (NaN becomes null in JSON): no file, and the reason in the note line.
  const here = on(store);
  here.s.level = { ...here.s.level, width: NaN };
  assert.equal(here.ed.exportFile(), null);
  assert.match(here.st.note, /cannot be exported/);
  assert.ok(!here.st.note.includes('\n'));
});

test('Review focus 3: the world widened while building and the courier stands beyond the original width; autosave keeps the width', () => {
  const store = fakeStore(), { s, ed, t } = on(store);
  const original = s.level.width;
  game.placeCourier(s, p(original - 100, 300));
  s.player.x = original - 100;
  ed.tick();
  assert.ok(s.level.width > original, 'the world grew');
  s.player.x = original + 200;
  drawGround(ed, p(original + 100, 398), p(original + 180, 398));
  assert.equal(part(s, 'ground-1').x1, original + 100, 'a part drawn in the new stretch');
  t.fire();
  const got = on(store).ed.start();
  assert.equal(got.level.width, s.level.width, 'the width comes back with the edits');
  assert.ok(got.level.width > original);
  const again = game.create({ level: got.level });
  game.placeCourier(again, p(original + 140, 300));
  run(again, 60);
  assert.equal(again.player.y, 400, 'a courier put beyond the old width stands on the part drawn there');
  const open = on(store, got.level);
  open.ed.undo();
  assert.equal(open.s.level.width, got.level.width, 'undo never shrinks it');
});

test('Review focus 2: no storage, blocked storage and a full one: building goes on, and the bar says once that nothing is saved', () => {
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
  const full = fakeStore(); full.setItem = () => { throw new Error('quota'); };
  const late = fakeStore();
  for (const storage of [null, undefined, throwing, full, {}]) {
    const { ed, st, t } = on(storage);
    assert.match(ed.storageNote(), /Nothing is being saved/, String(storage));
    assert.equal(ed.start().key, 'crossing');
    drawGround(ed); t.fire();
    assert.equal(st.history.records.length, 1);
    assert.ok(ed.saveAs('Mine'), 'Save as still works for the session');
    assert.equal(ed.choices().own.length, 1);
    assert.ok(ed.exportFile().text, 'and so does Export');
    assert.match(ed.storageNote(), /^[^\n]+$/);
  }
  // A storage that works at first and then refuses a write: the line appears when it happens.
  const { ed, t } = on(late);
  assert.equal(ed.storageNote(), '');
  late.setItem = () => { throw new Error('quota'); };
  drawGround(ed); t.fire();
  assert.match(ed.storageNote(), /Nothing is being saved/);
  // Within the session an edited level is kept in memory when another is opened and left again.
  const mem = on(null);
  drawGround(mem.ed);
  mem.ed.openLevel('yard'); mem.ed.openLevel('crossing');
  assert.equal(mem.opened.at(-1).level.platforms.at(-1).id, 'ground-1');
});

test('damaged storage from an older version: the level opens as built, the line says what was left out, the page keeps working', () => {
  const bad = fakeStore({ [key.autosave]: JSON.stringify({ crossing: { width: 'wide' }, yard: 5 }), [key.last]: JSON.stringify({ key: 'own:gone' }),
    [key.levels]: JSON.stringify({ l1: { name: 'Broken', level: { id: 'x' } }, 'bad id!': { name: 'x', level: crossing }, l3: 5 }) });
  const { ed, st } = on(bad);
  const got = ed.start();
  assert.equal(got.key, 'crossing', 'an unknown last level falls back to the crossing');
  assert.equal(json(got.level), json(crossing));
  assert.match(st.note, /saved edits of The crossing could not be read/, 'edits that cannot be read are dropped with a sentence');
  assert.match(st.note, /3 saved levels were left out/);
  assert.deepEqual(ed.choices().own, []);
  assert.equal(ed.openLevel('crossing'), true);
  assert.equal(json(on(bad).ed.start().level), json(crossing));
  for (const raw of ['{nope', '[1]', 'null', '7']) {
    const r = on(fakeStore({ [key.autosave]: raw, [key.levels]: raw, [key.last]: raw, [key.stamps]: raw }));
    assert.equal(r.ed.start().key, 'crossing', raw);
    assert.deepEqual(r.ed.choices().own, []);
  }
});

test('ids that are special on a plain object are ordinary ids here', () => {
  const store = fakeStore();
  const a = on(store);
  a.ed.saveAs('Mine');
  const raw = stored(store, key.levels);
  store.data[key.levels] = JSON.stringify({ toString: raw.l1, hasOwnProperty: { ...raw.l1, name: 'Second' } });
  store.data[key.last] = JSON.stringify({ key: 'own:toString' });
  const b = on(store);
  assert.equal(b.ed.start().key, 'own:toString');
  assert.deepEqual(b.ed.choices().own.map(o => o.id), ['toString', 'hasOwnProperty']);
  b.ed.rename('toString', 'Renamed');
  assert.deepEqual(Object.keys(stored(store, key.levels)), ['toString', 'hasOwnProperty']);
  b.ed.askDelete('hasOwnProperty'); b.ed.answerYes();
  assert.deepEqual(Object.keys(stored(store, key.levels)), ['toString']);
  assert.equal(Object.hasOwn(stored(store, key.levels), 'constructor'), false);
});

test('the snapshot names the open level and the question in the bar', () => {
  const { s, ed, st } = on(fakeStore());
  ed.askReset();
  const snap = UI.snapshot(s, st, { camera: 0, tint: false, active: true });
  assert.deepEqual([snap.levelKey, snap.confirm], ['crossing', 'reset']);
});

// ---- select an area, copy and paste (tools A, Task 3) ----
const B3 = globalThis.VesperBuilder;
const partIdsOf = s => [...s.level.platforms, ...s.level.shelves].map(q => q.id);
const key3 = (props, tag = 'CANVAS') => UI.keyCommand({ key: 'z', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, target: { tagName: tag }, ...props });
// The crossing with twenty small shelves in a row high above the courier, to select and move at once.
function withShelves() {
  const level = structuredClone(crossing);
  for (let i = 0; i < 20; i++) level.shelves.push({ id: 'row' + i, kind: 'shelf', layer: 'path', x1: 100 + i * 50, x2: 130 + i * 50, y: 100 + (i % 3) * 20 });
  return setup(level);
}
const rowIds = Array.from({ length: 20 }, (_, i) => 'row' + i);

test('selection is a list of ids: empty when nothing is selected, one id for a click, many after a shift-click', () => {
  const { ed, st } = setup();
  assert.deepEqual(st.selection, []);
  click(ed, p(300, 450));
  assert.deepEqual(st.selection, ['west-bank']);
  assert.deepEqual(ed.selectedIds(), st.selection);
  assert.notEqual(ed.selectedIds(), st.selection, 'selectedIds is a copy');
});

test('a box dragged on empty stage selects what lies fully inside, never a set piece, and is no edit', () => {
  const { ed, st } = setup();
  ed.setTool('select');
  ed.down(p(600, 360)); ed.move(p(800, 460)); ed.move(p(1060, 560));
  assert.equal(st.drag.kind, 'box');
  assert.deepEqual(st.selection, [], 'nothing is selected while the box is being drawn');
  ed.up(p(1060, 560));
  assert.equal(st.drag, null);
  assert.ok(st.selection.includes('raised-span'), 'the ground that the box reaches down to the stage floor with');
  assert.ok(!st.selection.includes('west-bank'), 'a part only half inside is not selected');
  assert.ok(!st.selection.includes('niche'));
  assert.equal(st.history.records.length, 0);
  // A box around the niche takes nothing: set pieces are never part of an area.
  click(ed, p(1000, 100));
  ed.down(p(850, 200)); ed.move(p(960, 320)); ed.up(p(960, 320));
  assert.deepEqual(st.selection, []);
  // A box dragged up and to the left is the same box.
  ed.down(p(1060, 560)); ed.move(p(600, 360)); ed.up(p(600, 360));
  assert.ok(st.selection.includes('raised-span'));
});

test('a click on empty stage clears the selection; Shift with a box adds to it; with god mode off no box is drawn', () => {
  const { ed, st } = withMonsters();
  click(ed, p(300, 380));
  assert.deepEqual(st.selection, ['candle-1']);
  ed.down(p(320, 200), { shift: true }); ed.move(p(400, 300)); ed.up(p(400, 300));
  assert.deepEqual(st.selection.sort(), ['candle-1', 'moth-1'], 'the moth in the box joined the candle');
  click(ed, p(40, 40));
  assert.deepEqual(st.selection, []);
  ed.setGod(false);
  assert.equal(ed.down(p(320, 200)), false);
});

test('a box move of twenty items is one undo step and undo gives the level back exactly', () => {
  const { s, ed, st } = withShelves();
  const start = json(s.level);
  ed.setTool('select');
  ed.down(p(90, 60)); ed.move(p(600, 150)); ed.move(p(1120, 200)); ed.up(p(1120, 200));
  assert.deepEqual(rowIds.filter(id => !st.selection.includes(id)), [], 'all twenty are in the box');
  assert.equal(st.history.records.length, 0);
  ed.down(p(115, 102)); ed.move(p(135, 102)); ed.move(p(155, 102)); ed.up(p(155, 102));
  assert.equal(part(s, 'row0').x1, 140, 'moved by 40, snapped');
  assert.equal(part(s, 'row19').x1, 1090);
  assert.equal(st.history.records.length, 1, 'one drag, one record');
  assert.equal(st.selection.length >= 20, true, 'the selection stays');
  ed.undo();
  assert.equal(json(s.level), start);
});

test('a drag that starts on one of several selected parts and entities moves them all', () => {
  const { s, ed, st } = withMonsters();
  click(ed, p(300, 380)); shiftClick(ed, p(340, 250)); shiftClick(ed, p(100, 450));
  assert.deepEqual(st.selection.sort(), ['candle-1', 'moth-1', 'west-bank']);
  const before = json(s.level);
  drag(ed, p(340, 250), p(340, 230));
  assert.equal(part(s, 'west-bank').y, 389, 'the bank went up with them');
  assert.equal(st.history.records.length, 4, 'three placements and one drag');
  ed.undo();
  assert.equal(json(s.level), before);
});

test('Copy keeps the selection as a clip; Paste puts it at the last pointer position, each paste is one undo step and the selection', () => {
  const { s, ed, st } = withShelves();
  const start = json(s.level);
  assert.equal(ed.copy(), false, 'nothing selected');
  assert.match(st.note, /select/i);
  assert.equal(ed.paste(), false, 'nothing copied');
  ed.setTool('select');
  ed.down(p(90, 60)); ed.move(p(1120, 200)); ed.up(p(1120, 200));
  assert.equal(ed.copy(), true);
  assert.equal(st.history.records.length, 0, 'copying edits nothing');
  assert.equal(json(s.level), start);
  ed.move(p(1603, 207));
  assert.equal(ed.paste(), true);
  assert.equal(st.history.records.length, 1);
  assert.equal(st.history.records[0].label, 'Paste');
  const first = ed.selectedIds();
  assert.equal(first.length, 20);
  assert.ok(first.every(id => !rowIds.includes(id)), 'new ids');
  assert.deepEqual([part(s, first[0]).x1, part(s, first[0]).y], [1600 + 0, 210 + (100 - B3.cornerOf(s.level, rowIds).y)], 'the first shelf sits at the snapped pointer plus its place in the clip');
  assert.equal(ed.paste(), true, 'and again at the same place');
  const second = ed.selectedIds();
  assert.equal(second.length, 20);
  assert.ok(second.every(id => !first.includes(id)));
  assert.equal(st.history.records.length, 2);
  assert.equal(part(s, rowIds[0]).x1, 100, 'the originals stay');
  ed.undo(); ed.undo();
  assert.equal(json(s.level), start, 'two undos take both pastes back');
  assert.deepEqual(st.selection, [], 'the pasted items are gone from the selection too');
  assert.ok(s.level.width >= 1600 + 1000, 'the world stays wide after undo, as it only ever grows');
});

test('without a pointer a paste lands at the centre of the view', () => {
  const { s, ed, st } = setup();
  st.selection = ['west-bank'];
  assert.equal(ed.copy(), true);
  const cam = game.cameraX(s);
  assert.equal(ed.paste(), true);
  const pasted = part(s, st.selection[0]);
  assert.deepEqual([pasted.x1, pasted.y], [B3.snap({ x: cam + 640, y: 0 }).x, 280 + (409 - 400)], 'the corner is at the middle of the view');
  assert.equal(pasted.x2 - pasted.x1, 520);
});

test('a paste where nothing can settle is refused with a note that names what was left out', () => {
  const { ed, st } = withMonsters();
  click(ed, p(300, 380));
  assert.equal(ed.copy(), true);
  ed.move(p(1750, 200));   // over the gap beyond the watch span: nothing to stand on
  const depth = st.history.records.length;
  assert.equal(ed.paste(), false);
  assert.equal(st.history.records.length, depth);
  assert.match(st.note, /Left out 1 candle: nothing to stand on there\./);
  assert.deepEqual(st.selection, ['candle-1'], 'the selection stays');
});

test('Duplicate pastes the selection 40 px to the right as one undo step and selects the copy; the clipboard stays', () => {
  const { s, ed, st } = withShelves();
  click(ed, p(115, 102));
  assert.deepEqual(st.selection, ['row0']);
  const start = json(s.level);
  assert.equal(ed.duplicate(), true);
  assert.equal(st.history.records.length, 1);
  assert.equal(st.history.records[0].label, 'Duplicate');
  const copy = part(s, st.selection[0]);
  assert.deepEqual([copy.x1, copy.x2, copy.y], [140, 170, 100]);
  assert.equal(st.clip, null, 'duplicating does not fill the clipboard');
  ed.undo();
  assert.equal(json(s.level), start);
});

test('Layer changes every selected part as one undo step; entities in the selection are not touched', () => {
  const { s, ed, st } = withMonsters();
  click(ed, p(100, 450)); shiftClick(ed, p(300, 360));
  const depth = st.history.records.length;
  ed.setLayer('front');
  assert.equal(part(s, 'west-bank').layer, 'front');
  assert.equal(st.history.records.length, depth + 1);
  ed.setTool('select'); click(ed, p(1000, 100));
  ed.down(p(580, 360), { shift: true }); ed.move(p(1060, 560)); ed.up(p(1060, 560));
  const more = st.selection.filter(id => id !== 'west-bank');
  ed.setLayer('back');
  assert.ok(more.every(id => !partIdsOf(s).includes(id) || part(s, id).layer === 'back'));
  assert.equal(st.history.records.length, depth + 2, 'one record for all of them');
  ed.undo();
  assert.ok(more.every(id => !partIdsOf(s).includes(id) || part(s, id).layer !== 'back'));
});

test('Delete, Copy, Paste and Duplicate do nothing with god mode off', () => {
  const { s, ed } = withShelves();
  click(ed, p(115, 102));
  ed.copy();
  ed.setGod(false);
  const before = json(s.level);
  assert.equal(ed.paste(), false); assert.equal(ed.duplicate(), false); assert.equal(ed.copy(), false);
  assert.equal(json(s.level), before);
});

test('keys: Ctrl+C, Ctrl+V and Ctrl+D (or Cmd) are commands; none of them works while the focus is in a form field', () => {
  assert.equal(key3({ key: 'c', ctrlKey: true }), 'copy');
  assert.equal(key3({ key: 'v', ctrlKey: true }), 'paste');
  assert.equal(key3({ key: 'd', ctrlKey: true }), 'duplicate');
  assert.equal(key3({ key: 'V', metaKey: true }), 'paste');
  for (const tag of ['INPUT', 'SELECT', 'TEXTAREA']) for (const k of ['c', 'v', 'd']) assert.equal(key3({ key: k, ctrlKey: true }, tag), null, k + ' in ' + tag);
  assert.equal(key3({ key: 'c' }), null, 'a plain letter is not a command');
  assert.equal(key3({ key: 'c', ctrlKey: true, shiftKey: true }), null);
  assert.equal(key3({ key: 'v', ctrlKey: true, altKey: true }), null);
  assert.equal(key3({ ctrlKey: true }), 'undo', 'Ctrl+Z still undoes');
});

test('the snapshot lists the selection as one array and tells how much is copied', () => {
  const { s, ed, st } = withMonsters();
  click(ed, p(300, 380)); shiftClick(ed, p(340, 250));
  assert.equal(UI.snapshot(s, st, { camera: 0, tint: false, active: true }).clip, 0);
  ed.copy();
  const snap = UI.snapshot(s, st, { camera: 0, tint: false, active: true });
  assert.deepEqual(snap.selection.sort(), ['candle-1', 'moth-1']);
  assert.equal(snap.clip, 2);
});

// ---- fix round 1: a selection never keeps ids the level has lost ----
test('erasing one of two selected shelves drops it from the selection; the other still drags, copies and duplicates', () => {
  const { s, ed, st } = setup();
  ed.setTool('shelf');
  drag(ed, p(700, 100), p(760, 100)); drag(ed, p(900, 100), p(960, 100));
  ed.setTool('select');
  click(ed, p(730, 102)); shiftClick(ed, p(930, 102));
  assert.deepEqual(st.selection, ['shelf-1', 'shelf-2']);
  ed.setTool('eraser'); click(ed, p(730, 100));
  assert.equal(part(s, 'shelf-1'), undefined, 'the stroke took the first shelf');
  ed.setTool('select');
  assert.deepEqual(st.selection, ['shelf-2'], 'the lost id left the selection');
  const depth = st.history.records.length;
  drag(ed, p(930, 102), p(970, 102));
  assert.equal(part(s, 'shelf-2').x1, 940, 'the drag moved the one that is left');
  assert.equal(st.history.records.length, depth + 1);
  assert.equal(ed.copy(), true, 'copy works');
  assert.equal(ed.duplicate(), true, 'duplicate works');
});

test('key commands from a form field never reach the editor', () => {
  const { s, ed } = withShelves();
  click(ed, p(115, 102));
  const before = json(s.level), run = { copy: () => ed.copy(), paste: () => ed.paste(), duplicate: () => ed.duplicate(), undo: () => ed.undo(), remove: () => ed.remove() };
  for (const k of ['c', 'v', 'd', 'z']) for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
    const cmd = key3({ key: k, ctrlKey: true }, tag);
    if (cmd) run[cmd]();
  }
  assert.equal(json(s.level), before);
  assert.equal(ed.state.clip, null, 'nothing was copied');
});

// ---- stamps ----
const stampItem = (ed, id) => { const t = ed.stamps().find(x => x.id === id); return { kind: 'stamp', id, type: id, label: t.label, clip: t.clip }; };
// The crossing's west bank with a shelf and a moth drawn on it, selected: something worth saving as a stamp.
function withShelf(storage) {
  const r = on(storage);
  r.ed.setTool('shelf'); drag(r.ed, p(300, 330), p(400, 330));
  r.ed.setItem({ kind: 'entity', type: 'moth' }); click(r.ed, p(350, 250));
  r.ed.setTool('select');
  drag(r.ed, p(280, 200), p(420, 345));
  return r;
}

test('the palette lists the three built-in stamps; placing one is one undo step on the path surface under the click', () => {
  const { s, ed, st } = on(fakeStore());
  assert.deepEqual(ed.stamps().map(x => [x.id, x.saved]), [['stair', false], ['shelf-ladder', false], ['drop-gap', false]]);
  for (const t of ed.stamps()) assert.ok(t.label && t.explain && t.clip.parts.length, t.id + ' has a label, an explanation and parts');
  const before = json(s.level);
  ed.setItem(stampItem(ed, 'stair'));
  click(ed, p(150, 380));
  const stair = s.level.platforms.filter(q => /^ground-\d+$/.test(q.id));
  assert.equal(stair.length, 3);
  assert.deepEqual(stair.map(q => q.y), [409 - 60, 409 - 120, 409 - 180], 'the base line is the west bank, 409');
  assert.equal(st.history.records.length, 1);
  assert.deepEqual(ed.selectedIds(), stair.map(q => q.id), 'the placed parts are selected');
  assert.equal(st.tool, 'place', 'the stamp stays the item, so it can be placed again');
  ed.undo();
  assert.equal(json(s.level), before, 'one undo takes the whole stamp back');
  // The crossing's west bank ends at 520: a click over the pit has no stone, so the base line is at the click.
  ed.setItem(stampItem(ed, 'shelf-ladder'));
  click(ed, p(560, 300));
  assert.equal(s.level.shelves.at(-1).y, 300 - 210 + 0, 'no stone: the base line is at the click, the top shelf the clip height above');
  assert.equal(st.history.records.length, 1);
  // Nothing is a "Nothing to stand on" refusal: a stamp always places.
  assert.ok(!/stand on/.test(st.note));
});

test('Save as stamp takes the selection, names it, lists it with a remove, writes it, and a reload places it', () => {
  const store = fakeStore(), { s, ed, st } = withShelf(store);
  assert.deepEqual(ed.selectedIds().length, 2);
  assert.equal(ed.canSaveStamp(), true);
  const depth = st.history.records.length, before = json(s.level);
  const made = ed.saveStamp('My bridge');
  assert.equal(made.label, 'My bridge');
  assert.equal(made.id, 'stamp-1');
  assert.equal(made.parts.length, 1);
  assert.equal(made.entities.length, 1);
  assert.equal(json(s.level), before, 'saving does not change the level');
  assert.equal(st.history.records.length, depth, 'and is no undo step');
  assert.deepEqual(Object.keys(stored(store, key.stamps)), ['stamp-1']);
  assert.deepEqual(ed.stamps().map(x => x.id), ['stair', 'shelf-ladder', 'drop-gap', 'stamp-1']);
  assert.equal(ed.stamps().at(-1).saved, true);
  // Names: the same name again, a built-in's name, an empty name.
  assert.equal(ed.saveStamp('my BRIDGE').label, 'my BRIDGE 2');
  assert.equal(ed.saveStamp('stair').label, 'stair 2', 'a built-in name counts as taken');
  assert.equal(ed.saveStamp('   ').label, 'Stamp');
  assert.equal(ed.canSaveStamp(), true);
  // A reload: a new editor on the same store lists and places it.
  const again = on(store);
  assert.deepEqual(again.ed.stamps().map(x => x.label), ['Stair', 'Shelf ladder', 'Drop gap', 'My bridge', 'my BRIDGE 2', 'stair 2', 'Stamp']);
  again.ed.setItem(stampItem(again.ed, 'stamp-1'));
  click(again.ed, p(100, 300));
  assert.equal(again.s.level.shelves.filter(q => q.layer === 'path').length, crossing.shelves.length + 1);
  assert.equal(again.s.level.entities.filter(e => e.type === 'moth').length, 1, 'the moth comes with the shelf it hung under or stood by');
  // Remove: gone from the list and the key; the placing item is cleared; the level is unchanged.
  const level = json(again.s.level);
  assert.equal(again.ed.removeStamp('stamp-1'), true);
  assert.equal(again.st.item, null);
  assert.ok(!('stamp-1' in stored(store, key.stamps)));
  assert.equal(json(again.s.level), level);
  assert.equal(again.ed.removeStamp('stair'), false, 'a built-in cannot be removed');
  assert.equal(again.ed.removeStamp('nope'), false);
  assert.equal(again.ed.removeStamp('__proto__'), false);
});

test('Save as stamp needs a selection that can be copied, a god-mode editor, and stays within the limit of stamps', () => {
  const { ed } = on(fakeStore());
  assert.equal(ed.canSaveStamp(), false, 'nothing selected');
  assert.equal(ed.saveStamp('x'), null);
  ed.setTool('select');
  click(ed, p(1000, 395));           // a part that is a set piece of the crossing (the niche's block is solid, but not loose)
  const piece = withShelf(fakeStore());
  assert.equal(piece.ed.canSaveStamp(), true);
  piece.ed.setGod(false);
  assert.equal(piece.ed.canSaveStamp(), false, 'not with god mode off');
  assert.equal(piece.ed.saveStamp('x'), null);
  piece.ed.setGod(true);
  const limit = File.limits.stamps;
  const crowded = fakeStore({ [key.stamps]: JSON.stringify(Object.fromEntries(Array.from({ length: limit }, (_, i) => ['stamp-' + (i + 1), { id: 'stamp-' + (i + 1), label: 'S ' + i, explain: '', width: 10, height: 10, parts: [{ kind: 'shelf', layer: 'path', x1: 0, x2: 10, y: 1 }], entities: [] }]))) });
  const full = withShelf(crowded);
  assert.equal(full.ed.stamps().filter(x => x.saved).length, limit);
  assert.equal(full.ed.canSaveStamp(), false, 'the 101st stamp would be refused in the file');
  assert.equal(full.ed.saveStamp('one more'), null);
  assert.match(full.st.note, /100/);
});

test('a damaged saved stamp, or one that takes a built-in id, is skipped when the page opens', () => {
  const good = { id: 'stamp-1', label: 'Kept', explain: '', width: 80, height: 40, parts: [{ kind: 'shelf', layer: 'path', x1: 0, x2: 80, y: 20 }], entities: [] };
  const store = fakeStore({ [key.stamps]: JSON.stringify({ 'stamp-1': good, 'stamp-2': { ...good, id: 'stamp-2', parts: [{ kind: 'shelf', x1: 9, x2: 3, y: 1 }] }, stair: { ...good, id: 'stair', label: 'Imposter' } }) });
  const { ed } = on(store);
  assert.deepEqual(ed.stamps().map(x => x.id), ['stair', 'shelf-ladder', 'drop-gap', 'stamp-1']);
  assert.equal(ed.stamps()[0].label, 'Stair');
});

test('export carries the saved stamps; an imported file adds its stamps, renaming a clash with a built-in or a saved one, and skips a clip that fails', () => {
  const store = fakeStore(), { ed, st } = withShelf(store);
  ed.saveStamp('Mine');
  const out = ed.exportFile();
  const back = File.parse(out.text);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(Object.values(back.stamps).map(x => x.label), ['Mine'], 'built-in stamps are not exported, only the saved ones');
  const file = JSON.parse(out.text);
  const clip = Object.values(file.stamps)[0];
  file.stamps = { 'stamp-1': { ...clip, label: 'Stair', width: 888 }, 'stamp-2': { ...clip, id: 'stamp-2', label: 'Mine', width: 999 }, 'stamp-3': { ...clip, id: 'stamp-3', label: 'Broken', parts: [{ kind: 'ground', x1: 50, x2: 10, y: 1 }] } };
  const fresh = on(store);
  assert.equal(fresh.ed.importText(JSON.stringify(file)), true);
  assert.match(fresh.st.note, /stamp/i, 'the skipped clip is named in the note: ' + fresh.st.note);
  assert.deepEqual(fresh.ed.stamps().filter(x => x.saved).map(x => x.label), ['Mine', 'Stair 2', 'Mine 2'], 'clashes are numbered, the failing clip is skipped');
  assert.equal(Object.keys(stored(store, key.stamps)).length, 3);
  void st;
});

test('a saved stamp names a base line, so it lands on the stone under the click, also after an export and an import', () => {
  const store = fakeStore(), { s, ed } = withShelf(store);
  const made = ed.saveStamp('Perch');
  // The selection is a shelf at 330 and a moth above it: the base line is the shelf, the lowest stone of the selection.
  assert.ok(Number.isFinite(made.base));
  assert.equal(made.base, made.parts[0].y, 'the lowest stone in the clip');
  assert.equal(stored(store, key.stamps)['stamp-1'].base, made.base, 'kept in storage');
  const clean = on(store);
  clean.ed.setItem(stampItem(clean.ed, 'stamp-1'));
  click(clean.ed, p(100, 300));
  assert.equal(clean.s.level.shelves.at(-1).y, 409, 'the shelf lies on the west bank under the click');
  // A selection with a ground: the base is the ground's surface, not the floor its body runs down to.
  const g = on(fakeStore());
  g.ed.setTool('ground'); drag(g.ed, p(600, 400), p(700, 400)); g.ed.setTool('select'); click(g.ed, p(650, 450));
  assert.deepEqual(g.ed.selectedIds(), ['ground-1']);
  const ground = g.ed.saveStamp('Step');
  assert.equal(ground.base, 0, 'a single ground: its top is the base line');
  // Export, then import in a fresh browser: the base line travels.
  const out = ed.exportFile(), back = File.parse(out.text);
  assert.equal(Object.values(back.stamps)[0].base, made.base);
  const other = on(fakeStore());
  assert.equal(other.ed.importText(out.text), true);
  assert.equal(other.ed.stamps().find(x => x.saved).clip.base, made.base);
  void s;
});

test('an import never takes the saved stamps or formations past their limits, and says what it left out', () => {
  const limit = File.limits.stamps, flimit = File.limits.formations;
  const stamp = i => ({ id: 'stamp-' + i, label: 'S ' + i, explain: '', width: 10, height: 10 + i, parts: [{ kind: 'shelf', layer: 'path', x1: 0, x2: 10, y: 1 }], entities: [] });
  const formation = i => ({ id: 'saved-' + i, label: 'F ' + i, explain: '', members: [{ card: 'candle', dx: i, dy: 0 }, { card: 'candle', dx: 40 + i, dy: 0 }] });
  const many = (n, make, prefix) => Object.fromEntries(Array.from({ length: n }, (_, i) => [prefix + (i + 1), make(i + 1)]));
  const store = fakeStore({ [key.stamps]: JSON.stringify(many(limit - 1, stamp, 'stamp-')), [key.formations]: JSON.stringify(many(flimit - 1, formation, 'saved-')) });
  const { ed, st } = on(store);
  assert.equal(ed.stamps().filter(x => x.saved).length, limit - 1);
  const file = JSON.parse(sampleFile());
  file.stamps = many(3, i => ({ ...stamp(i), height: 500 + i, label: 'New ' + i }), 'stamp-');
  file.formations = many(3, i => ({ ...formation(i), members: [{ card: 'moth', dx: 100 + i, dy: 0 }] }), 'saved-');
  assert.equal(ed.importText(JSON.stringify(file)), true);
  assert.equal(ed.stamps().filter(x => x.saved).length, limit, 'one stamp fitted, two were left out');
  assert.equal(Object.keys(stored(store, key.stamps)).length, limit);
  assert.equal(ed.formations().filter(f => f.saved).length, flimit);
  assert.match(st.note, /2 stamps were not added: there is room for 100 saved stamps/);
  assert.match(st.note, /2 formations were not added: there is room for 100 saved formations/);
  // What is kept can still be exported.
  assert.equal(ed.exportFile() !== null, true, 'the export is not refused');
});

test('a view set from the minimap holds while the courier moves and ends on Back to courier or a movement key', () => {
  const { s, ed } = setup();
  ed.setView(3000);
  assert.equal(s.look.x, 3000);
  assert.equal(game.cameraX(s), 3000 - 640);
  run(s, 30, { right: true }); ed.tick();
  assert.equal(game.cameraX(s), 3000 - 640, 'the courier ran, the view stayed');
  run(s, 60, {}); ed.tick();
  assert.equal(s.look?.x, 3000, 'and stays while he stands or falls');
  ed.setView(99999);
  assert.equal(game.cameraX(s), s.level.width - 1280, 'clamped to the end of the world');
  ed.setView(-500);
  assert.equal(game.cameraX(s), 0, 'and to the start');
  ed.setView(2000);
  ed.backToCourier();
  assert.equal(s.look, undefined);
  ed.setView(2000);
  ed.movementKey('KeyQ');
  assert.equal(s.look?.x, 2000, 'a key that does not move him leaves the view');
  ed.movementKey('ArrowRight');
  assert.equal(s.look, undefined, 'a movement key ends it');
  // The Show buttons keep their rule: the view goes back when the courier moves.
  ed.show({ id: 'x', severity: 'info', text: 'x.', x: 3000, y: 100 });
  ed.movementKey('ArrowRight');
  assert.equal(s.look?.x, 3000, 'a movement key does not end the view of a Show button; his moving does');
  run(s, 3, { right: true }); ed.tick();
  assert.equal(s.look, undefined);
});

test('slow motion cycles 1, 1/2, 1/4, back to 1, asks for a redraw and starts at 1', () => {
  const { ed, calls, st } = setup();
  assert.equal(ed.speed(), 1);
  const seen = [];
  const before = calls.changed;
  for (let i = 0; i < 4; i++) seen.push(ed.cycleSpeed());
  assert.deepEqual(seen, [0.5, 0.25, 1, 0.5]);
  assert.equal(calls.changed, before + 4);
  assert.equal(UI.snapshot(null, st, { camera: 0, tint: false, active: true }).speed, 0.5);
  ed.resetSpeed();
  assert.equal(ed.speed(), 1);
  assert.equal(UI.snapshot(null, st, { camera: 0, tint: false, active: true }).speed, 1);
});

test('the speed changes nothing in the game: a tick is the same step at any speed', () => {
  const a = setup(), b = setup();
  b.ed.cycleSpeed(); b.ed.cycleSpeed();
  run(a.s, 60); run(b.s, 60);
  assert.equal(json(a.s.player), json(b.s.player));
  assert.equal(a.s.ticks, 60);
  assert.equal(game.hz, 60);
});

// ---- final fix wave: nothing saved is lost, nothing past the limits is made ----
test('an own level or stamp that fails the check stays in storage untouched when others are written; new ids avoid it', () => {
  const badStamp = { id: 'stamp-1', label: 'Odd', parts: 'no' };
  const store = fakeStore({ [key.levels]: JSON.stringify({ l1: { name: 'Newer', level: { future: true } } }), [key.stamps]: JSON.stringify({ 'stamp-1': badStamp }) });
  const { ed } = withShelf(store);
  const saved = ed.saveAs('Fresh');
  assert.notEqual(saved.id, 'l1', 'a new id never takes the id of a level kept aside');
  assert.deepEqual(stored(store, key.levels).l1, { name: 'Newer', level: { future: true } }, 'the unreadable level is written back as it was');
  ed.rename(saved.id, 'Renamed');
  ed.askDelete(saved.id); ed.answerYes();
  assert.deepEqual(stored(store, key.levels).l1, { name: 'Newer', level: { future: true } }, 'through rename and delete too');
  ed.setTool('select'); drag(ed, p(280, 200), p(420, 345));
  const stamp = ed.saveStamp('Mine');
  assert.notEqual(stamp.id, 'stamp-1');
  assert.deepEqual(stored(store, key.stamps)['stamp-1'], badStamp, 'the unreadable stamp is written back as it was');
});

test('the unreadable autosave of a built-in level is kept until the user resets that level', () => {
  const store = fakeStore({ [key.autosave]: JSON.stringify({ crossing: { width: 'wide' } }) });
  const { ed } = on(store);
  ed.start();
  ed.flush();
  assert.deepEqual(stored(store, key.autosave).crossing, { width: 'wide' }, 'opening does not delete it');
  ed.askReset(); ed.answerYes();
  assert.equal(stored(store, key.autosave).crossing, undefined, 'a reset does');
});

test('the world stops growing at the widest level a file can hold', () => {
  const { s, ed } = setup();
  const max = globalThis.VesperLevelFile.limits.width;
  s.level = { ...s.level, width: max - 100 };
  s.player.x = max - 150;
  ed.tick();
  assert.equal(s.level.width, max);
  const kept = s.level;
  s.player.x = max - 50; ed.tick(); ed.tick();
  assert.equal(s.level.width, max);
  assert.equal(s.level, kept, 'and nothing is rebuilt once it is there');
});

test('an edit that would take the level past the parts or entities limit is refused with a note', () => {
  const lim = globalThis.VesperLevelFile.limits;
  const full = structuredClone(crossing);
  while (full.platforms.length + full.shelves.length < lim.parts) full.shelves.push({ id: 'pad-' + full.shelves.length, kind: 'shelf', layer: 'back', x1: 0, x2: 10, y: 10 });
  const a = setup(full);
  a.ed.setTool('ground'); drag(a.ed, p(533, 398), p(607, 402));
  assert.equal(a.s.level.platforms.length + a.s.level.shelves.length, lim.parts);
  assert.match(a.st.note, new RegExp(String(lim.parts)));
  assert.equal(a.st.history.records.length, 0);
  const crowd = structuredClone(crossing);
  while (crowd.entities.length < lim.entities) crowd.entities.push({ id: 'pad-' + crowd.entities.length, type: 'moth', x: 100, y: 100 });
  const b = setup(crowd);
  b.ed.setItem({ kind: 'entity', type: 'moth' }); click(b.ed, p(350, 250));
  assert.equal(b.s.level.entities.length, lim.entities);
  assert.match(b.st.note, new RegExp(String(lim.entities)));
  b.ed.setTool('select'); click(b.ed, p(100, 100));
  b.ed.copy();
  assert.equal(b.ed.paste(p(500, 250)), false);
  assert.equal(b.s.level.entities.length, lim.entities);
  assert.match(b.st.note, new RegExp(String(lim.entities)));
});

test('saved formations that are too long, too big or past the count limit are not loaded, placed or saved', () => {
  const member = { card: 'moth', dx: 0, dy: 0 };
  const f = (id, extra) => ({ id, label: id, explain: '', members: [member, { ...member, dx: 40 }], ...extra });
  const store = fakeStore({ [key.formations]: JSON.stringify({ 'saved-1': f('saved-1'), 'saved-2': f('saved-2', { members: [{ ...member, delay: 1e9 }] }),
    'saved-3': f('saved-3', { members: Array.from({ length: 51 }, () => member) }), 'saved-4': f('saved-4', { label: 5 }) }) });
  const { ed } = withMonsters(store);
  assert.deepEqual(ed.formations().filter(x => x.saved).map(x => x.id), ['saved-1']);
  const crowded = fakeStore({ [key.formations]: JSON.stringify(Object.fromEntries(Array.from({ length: File.limits.formations }, (_, i) => ['saved-' + (i + 1), f('saved-' + (i + 1))]))) });
  const r = withMonsters(crowded);
  click(r.ed, p(300, 380)); shiftClick(r.ed, p(340, 250));
  assert.equal(r.ed.canSaveFormation(), false, 'the 101st formation would make every export fail');
  assert.equal(r.ed.saveFormation('More'), null);
  assert.match(r.st.note, /100/);
  assert.equal(Object.keys(stored(crowded, key.formations)).length, File.limits.formations);
});

test('the "nothing is being saved" line goes away after a write works again', () => {
  const store = fakeStore();
  const { ed, t } = on(store);
  const good = store.setItem;
  store.setItem = () => { throw new Error('quota'); };
  drawGround(ed); t.fire();
  assert.match(ed.storageNote(), /Nothing is being saved/);
  store.setItem = good;
  drawGround(ed, p(700, 398), p(780, 398)); t.fire();
  assert.equal(ed.storageNote(), '');
});

// ---- the vertical camera ----
test('toWorld and toClient invert each other with the camera at y -500, at any CSS size', () => {
  const rect = { left: 40, top: 300, width: 1162, height: 508.4 };
  assert.deepEqual(UI.toWorld(rect, 0, -500, 40, 300), { x: 0, y: -500 }, 'the top of the stage is the camera y');
  assert.deepEqual(UI.toWorld(rect, 380, -500, 40 + 1162, 300 + 508.4), { x: 380 + 1280, y: 60 });
  for (const size of [{ width: 640, height: 280 }, { width: 1000, height: 437.5 }, { width: 2560, height: 1120 }]) {
    const r = { left: 13.5, top: 77.25, ...size };
    for (const [cam, camY] of [[0, -500], [380, -500], [3580, -1120], [0, 0], [200, -1]]) for (const w of [p(0, -400), p(100, -500), p(1279, -100), p(2500, 30), p(1500, 559)]) {
      const c = UI.toClient(r, cam, camY, w), back = UI.toWorld(r, cam, camY, c.x, c.y);
      assert.ok(Math.abs(back.x - w.x) < 1e-9 && Math.abs(back.y - w.y) < 1e-9, 'round trip ' + JSON.stringify([size, cam, camY, w]));
    }
  }
  const mid = UI.toClient({ left: 0, top: 0, width: 640, height: 280 }, 100, -500, p(740, -220));
  assert.deepEqual(mid, { x: 320, y: 140 }, 'a world point at the middle of the view is the middle of the canvas');
});

test('a part drawn high up lands at the world height under the pointer', () => {
  const level = structuredClone(crossing); level.top = -1120;
  const { s, ed } = setup(level);
  ed.setTool('shelf');
  drag(ed, p(533, -602), p(607, -598));
  const made = s.level.shelves.at(-1);
  assert.deepEqual([made.x1, made.x2, made.y], [530, 610, -600]);
});

test('Show, the minimap view, Test from here and Back to courier each tell the page the view jumped', () => {
  const s = game.create({ level: structuredClone(crossing) }); s.god = true;
  let jumps = 0;
  const ed = UI.create({ world: () => s, changed: () => {}, jumped: () => { jumps++; } });
  ed.show({ id: 'x', severity: 'info', text: 'x', x: 905, y: 224 }); assert.equal(jumps, 1);
  ed.setView(3000); assert.equal(jumps, 2);
  ed.testFrom(p(1000, 300)); assert.equal(jumps, 3);
  ed.backToCourier(); assert.equal(jumps, 4);
  ed.backToCourier(); assert.equal(jumps, 4, 'nothing to go back from');
});

test('a Show on a tall level puts the warning into the view at the courier\'s own line, and a short level keeps its view', () => {
  const tall = structuredClone(crossing); tall.top = -1680;
  const a = setup(tall);
  a.ed.show({ id: 'x', severity: 'info', text: 'x', x: 905, y: -900 });
  assert.equal(game.cameraY(a.s), -900 - 373);
  const flat = setup(), keep = game.cameraY(flat.s);
  flat.ed.show({ id: 'x', severity: 'info', text: 'x', x: 905, y: 224 });
  assert.ok(Object.is(game.cameraY(flat.s), keep) && keep === 0);
});

test('a paste lands under the pointer of the view, however high the view is', () => {
  const level = structuredClone(crossing); level.top = -1680;
  const pasteAt = (feet, pointer) => {
    const { s, ed, st } = setup(structuredClone(level));
    st.selection = ['west-bank']; assert.equal(ed.copy(), true);
    s.player.y = feet;
    const camY = game.cameraY(s);
    if (pointer) ed.move(p(700, camY + pointer));
    assert.equal(ed.paste(), true);
    return { camY, y: part(s, st.selection[0]).y };
  };
  const low = pasteAt(409, 200), high = pasteAt(-1207, 200);
  assert.equal(low.camY, 0);
  assert.equal(high.camY, -1580);
  assert.equal(high.y - low.y, -1580, 'the same place on the screen, 1580 px higher in the world');
  const lowMid = pasteAt(409), highMid = pasteAt(-1207);
  assert.equal(highMid.y - lowMid.y, -1580, 'with no pointer, the middle of the view');
});

test('the snapshot tells the camera y', () => {
  const { s, st } = setup();
  assert.equal(UI.snapshot(s, st, { camera: 12, cameraY: -300, tint: false, active: true }).cameraY, -300);
  assert.equal(UI.snapshot(s, st, { camera: 12, tint: false, active: true }).cameraY, 0);
});

// ---- growing upwards, the minimap at height, and what may come in as `top` ----
test('the world grows upwards when the courier\'s head is within 200 px of the top, by 280 each time, and only to -2240', () => {
  const { s, ed, st } = setup(structuredClone(globalThis.VesperLevels.practiceYard));
  assert.equal(UI.needsHeadroom(s.level, { y: 400 }), false);
  assert.equal(UI.needsHeadroom(s.level, { y: 270 }), false, 'a head at 201 px under the top: no');
  assert.equal(UI.needsHeadroom(s.level, { y: 260 }), true, 'a head at 191 px under the top: yes');
  ed.tick();
  assert.equal(game.topOf(s.level), 0, 'nothing happens far from the top');
  s.player.y = 200;                     // his head is at 200 - bodyHeight, well within 200 of the top
  ed.tick();
  assert.equal(game.topOf(s.level), 0, 'but a level one stage high does not grow for his head: the crossing\'s niche is that high');
  s.level = B.extendUp(s.level, 280).level; game.rebuild(s);       // a part drawn up there has made it a tall level
  assert.equal(s.level.top, -280);
  assert.equal(st.history.records.length, 0, 'growing is not an edit');
  ed.tick();
  assert.equal(s.level.top, -280, 'with 280 px over his head nothing more is needed');
  s.player.y = -100; ed.tick();
  assert.equal(s.level.top, -560, 'higher up, higher again');
  for (let i = 0; i < 20; i++) { s.player.y = s.level.top + 100; ed.tick(); }
  assert.equal(s.level.top, -2240, 'five stages high at most');
  s.player.y = -2200; ed.tick();
  assert.equal(s.level.top, -2240);
  assert.equal(game.cameraY(Object.assign({}, s, { player: { ...s.player, y: -2200 } })), -2240 , 'and the camera can follow him to the top');
});

test('a part drawn within 200 px of the top grows the level, and undo takes the height back with it', () => {
  const { s, ed, st } = setup(structuredClone(globalThis.VesperLevels.practiceYard));
  ed.setTool('shelf');
  drag(ed, p(600, 300), p(700, 300));
  assert.equal(game.topOf(s.level), 0, 'a shelf at 300 is not near the top');
  ed.setTool('ground');
  drag(ed, p(800, 150), p(900, 150));
  assert.equal(s.level.top, -280, 'a ground at 150 is');
  assert.equal(st.history.records.length, 2);
  ed.undo();
  assert.equal(s.level.platforms.some(q => q.id === 'ground-1'), false, 'the ground is gone');
  assert.equal(game.topOf(s.level), 0, 'the height goes back with the part: the edit and its undo are exact');
  assert.equal('top' in s.level, false);
  drag(ed, p(800, 150), p(900, 150)); ed.setTool('block');       // redo by hand, as it was
  assert.equal(s.level.top, -280);
  drag(ed, p(1000, -40), p(1100, 20));
  assert.equal(s.level.top, -280, 'a block at -40 has 240 px to the new top: not near');
  drag(ed, p(1000, -120), p(1100, -80));
  assert.equal(s.level.top, -560, 'one at -120 is within 200 of -280 and the level grows again');
  ed.undo();
  assert.equal(s.level.top, -280, 'one undo takes back that block and its growth only');
  // What his head made the level grow by stays through an undo: he is up there.
  s.player.y = -100; ed.tick();
  assert.equal(s.level.top, -560);
  ed.undo(); ed.undo();
  assert.equal(s.level.top, -560, 'the head got it to -560 and no undo takes it lower than that');
});

test('a drag in progress goes on from the grown level when the courier\'s head makes it grow', () => {
  const { s, ed } = setup({ ...structuredClone(globalThis.VesperLevels.practiceYard), top: -280 });
  ed.setTool('ground');
  ed.down(p(800, 300)); ed.move(p(850, 300));
  s.player.y = -100; ed.tick();
  assert.equal(s.level.top, -560);
  ed.move(p(900, 300)); ed.up(p(900, 300));
  assert.equal(s.level.top, -560, 'the drag did not hand the old height back');
  assert.ok(s.level.platforms.some(q => q.x2 === 900));
});

test('the minimap look-away sets x and y: a tall level is looked at by height too, a level one stage high has no y', () => {
  const tallLevel = { ...structuredClone(globalThis.VesperLevels.practiceYard), top: -1120 };
  const a = setup(tallLevel);
  a.ed.setView(1500, -700);
  assert.equal(a.s.look.x, 1500);
  assert.equal(a.s.look.y, -700 - 280, 'centred on the point: the top of the view is half a stage above it');
  assert.equal(game.cameraY(a.s), -980);
  a.ed.setView(1500, 600);
  assert.equal(a.s.look.y, 0, 'clamped to the base stage');
  a.ed.setView(1500, -5000);
  assert.equal(a.s.look.y, -1120, 'and to the top');
  a.ed.setView(1500);
  assert.equal(a.s.look.y, undefined, 'a click with no height keeps the courier\'s own');
  a.ed.setView(1500, NaN);
  assert.equal(a.s.look.y, undefined);
  const flat = setup();
  flat.ed.setView(3000, -700);
  assert.equal(flat.s.look.y, undefined, 'one stage high: there is no height to look at');
  assert.equal(game.cameraY(flat.s), 0);
});

test('the autosave keeps the height, and the reopened level has it', () => {
  const store = fakeStore(), { s, ed, t } = on(store, structuredClone(globalThis.VesperLevels.practiceYard));
  ed.start();
  drawGround(ed, p(800, 150), p(900, 150));
  t.fire();
  assert.equal(stored(store, key.autosave).crossing.top, -280);
  const again = on(store);
  assert.equal(again.ed.openLevel('crossing'), true);
  assert.equal(again.opened.at(-1).level.top, -280);
});

// What can come in as `top` from storage, My levels and an import. play.js trusts it (its shot cull accepts NaN, a string or a positive
// number), so none of those may get past the check into a running state.
const badTops = [NaN, Infinity, 5, 1, '-100', null, -3000, [], {}, true];
test('a stored level with a top that is not between -2240 and 0 never reaches play, from the autosave, My levels or an import', () => {
  const yard = globalThis.VesperLevels.practiceYard;
  for (const top of badTops) {
    const raw = JSON.parse(JSON.stringify({ ...structuredClone(yard), top }));    // what storage and a file can hold: NaN and Infinity are null
    if (top !== top || top === Infinity) assert.equal(raw.top, null);
    const levels = { l1: { name: 'Tall', level: raw, saved: 1 } };
    const store = fakeStore({ [key.autosave]: JSON.stringify({ yard: raw }), [key.levels]: JSON.stringify(levels) });
    const { ed, opened, st } = on(store);
    ed.start();
    assert.deepEqual(ed.choices().own, [], 'the saved level with top ' + JSON.stringify(top) + ' is left out');
    assert.equal(ed.openLevel('yard'), true);
    assert.equal(game.topOf(opened.at(-1).level), 0, 'the autosave of the yard is not used');
    assert.equal(opened.at(-1).level.top, undefined);
    assert.match(st.note, /saved edits of Practice yard could not be read/);
    // An import.
    const text = JSON.stringify({ format: 'vesper-level', version: 1, name: 'Tall', level: raw, formations: {}, stamps: {} });
    const before = opened.length;
    assert.equal(ed.importText(text), false);
    assert.match(st.note, /top must be a number between -2240 and 0|The level is not valid: top/);
    assert.equal(opened.length, before, 'nothing was opened');
  }
  // A level object (not JSON) with NaN or Infinity goes through the same check.
  for (const top of [NaN, Infinity, -Infinity]) {
    const store = fakeStore({ [key.autosave]: '{}' });
    assert.equal(File.checkLevel({ ...structuredClone(yard), top }).ok, false);
    assert.ok(store);
  }
});

test('a good top comes in from the autosave, My levels and an import', () => {
  const yard = globalThis.VesperLevels.practiceYard, raw = { ...structuredClone(yard), top: -840 };
  const store = fakeStore({ [key.autosave]: JSON.stringify({ yard: raw }), [key.levels]: JSON.stringify({ l1: { name: 'Tall', level: raw, saved: 1 } }) });
  const { ed, opened } = on(store);
  ed.start();
  assert.equal(ed.choices().own.length, 1);
  ed.openLevel('yard');
  assert.equal(opened.at(-1).level.top, -840);
  ed.openLevel('own:l1');
  assert.equal(opened.at(-1).level.top, -840);
  assert.equal(ed.importText(JSON.stringify({ format: 'vesper-level', version: 1, name: 'Imported tall', level: raw })), true);
  assert.equal(opened.at(-1).level.top, -840);
});

test('stamps and formations carry no height: a `top` in one is dropped, and placing a stamp does not change the level\'s top', () => {
  const stamp = { id: 'stamp-1', label: 'Step', explain: '', width: 80, height: 40, top: -9999, parts: [{ kind: 'shelf', layer: 'path', x1: 0, x2: 80, y: 20 }], entities: [] };
  const checked = File.checkClip(stamp);
  assert.equal(checked.ok, true);
  assert.equal('top' in checked.clip, false);
  const store = fakeStore({ [key.stamps]: JSON.stringify({ 'stamp-1': stamp }) });
  const { s, ed } = on(store, structuredClone(globalThis.VesperLevels.practiceYard));
  const item = ed.stamps().find(t => t.id === 'stamp-1');
  assert.ok(item, 'the stamp is loaded');
  assert.equal('top' in item.clip, false);
  assert.equal(game.topOf(s.level), 0);
  const formation = File.checkFormation({ id: 'f1', label: 'F', explain: '', top: -9999, members: [{ card: 'candle', dx: 0, dy: 0 }] }, 'f1');
  assert.equal(formation.ok, true);
  assert.equal('top' in formation.formation, false);
});

// ---- the run trail and the fall marks (builder aids: never part of the level, the play state or a file) ----
const stepTick = (s, ed, ticks, input = {}) => { for (let i = 0; i < ticks; i++) { game.step(s, input); ed.tick(); } };
const flat = () => { const level = structuredClone(globalThis.VesperLevels.monsterYard); level.entities = level.entities.filter(e => e.type !== 'lantern'); return level; };   // a long walk without a gap or a lantern

test('400 ticks of walking leave 100 trail points, the newest at his feet', () => {
  const { s, ed } = setup(flat());
  ed.tick();
  stepTick(s, ed, 400, { right: true });
  assert.equal(ed.aids().trail, 100);
  const t = ed.trail();
  assert.equal(t.points.length, 100);
  assert.equal(t.fading, null);
  assert.ok(t.points[0].x < t.points.at(-1).x, 'the dots follow the run');
  assert.deepEqual(Object.keys(t.points[0]).sort(), ['x', 'y']);
  assert.equal(ed.state.trailOn, true, 'the trail is on by default');
});

test('the trail holds at most 1500 points, the oldest going first', () => {
  const { s, ed } = setup(flat());
  ed.tick();
  for (let i = 0; i < 1520; i++) { s.ticks += 4; s.player.x = 100 + i; ed.tick(); }
  const t = ed.trail();
  assert.equal(t.points.length, 1500);
  assert.equal(t.points[0].x, 100 + 20, 'the first twenty were dropped');
  assert.equal(t.points.at(-1).x, 100 + 1519);
});

test('Test from here starts a new trail and the old one fades for 120 ticks', () => {
  const { s, ed } = setup(flat());
  ed.tick();
  stepTick(s, ed, 80, { right: true });
  assert.equal(ed.aids().trail, 20);
  ed.testFrom(p(300, 300));
  assert.equal(ed.aids().trail, 0, 'a new trail');
  assert.equal(ed.aids().fading, 20, 'the old one fades');
  stepTick(s, ed, 119);
  assert.equal(ed.aids().fading, 20);
  stepTick(s, ed, 1);
  assert.equal(ed.aids().fading, 0, 'gone after 120 ticks');
  assert.equal(ed.aids().marks.length, 0, 'moving him by hand is no fall');
});

test('a lantern restarts the trail', () => {
  const { s, ed } = setup(flat());
  ed.tick();
  stepTick(s, ed, 40, { right: true });
  assert.ok(ed.aids().trail > 0);
  s.checkpoint++;
  stepTick(s, ed, 1, {});
  assert.equal(ed.aids().trail, 0);
  assert.ok(ed.aids().fading > 0);
});

test('a respawn leaves one mark at the place before it and restarts the trail', () => {
  const { s, ed } = setup(flat());
  ed.tick();
  stepTick(s, ed, 30, { right: true });
  const place = { x: s.player.x, y: s.player.y };
  s.player.grounded = false; s.player.y = s.level.fallY - 5; s.player.vy = 10;
  const before = { x: s.player.x, y: s.player.y };
  ed.tick();                                   // he is seen up there
  stepTick(s, ed, 1, {});                       // and falls below fallY: the game respawns him
  assert.equal(s.retries, 1);
  const marks = ed.aids().marks;
  assert.equal(marks.length, 1);
  assert.equal(marks[0].kind, 'fall');
  assert.equal(marks[0].count, 1);
  assert.ok(Math.abs(marks[0].x - before.x) < 1e-9 && Math.abs(marks[0].y - before.y) < 1e-9, 'at the place one tick before');
  assert.notEqual(marks[0].y, place.y);
  assert.equal(ed.aids().trail, 0);
  assert.ok(ed.aids().fading > 0);
  stepTick(s, ed, 3, {});
  assert.equal(ed.aids().marks.length, 1, 'one respawn, one mark');
});

test('a respawn far above the fall line is a catch', () => {
  const { s, ed } = setup(flat());
  s.god = false; ed.state.god = false;
  ed.tick();
  s.player.x += 5;
  ed.tick();
  const at = { x: s.player.x, y: s.player.y };
  s.retries++; s.player = { ...s.player, x: 132 };   // what a monster's touch does: respawn() raises retries and moves him
  ed.tick();
  const [m] = ed.aids().marks;
  assert.equal(m.kind, 'caught');
  assert.deepEqual([m.x, m.y], [at.x, at.y]);
});

test('two falls 20 px apart are one mark with a count of 2; a far one or another kind is its own', () => {
  const { s, ed } = setup(flat());
  const fall = x => { s.player.x = x; s.player.y = s.level.fallY - 5; s.player.grounded = false; ed.tick(); s.retries++; ed.tick(); };
  ed.tick();
  fall(500); fall(520);
  assert.equal(ed.aids().marks.length, 1);
  assert.equal(ed.aids().marks[0].count, 2);
  fall(560.5);
  assert.equal(ed.aids().marks.length, 2, '60 px from the first is a new mark');
  const grounded = { x: 520, y: 300 };
  s.player.x = grounded.x; s.player.y = grounded.y; ed.tick(); s.retries++; ed.tick();
  assert.deepEqual(ed.aids().marks.map(m => [m.kind, m.count]), [['fall', 2], ['fall', 1], ['caught', 1]]);
});

test('Clear marks removes them and keeps the trail; the trail toggle only hides', () => {
  const { s, ed } = setup(flat());
  ed.tick(); stepTick(s, ed, 40, { right: true });
  s.player.y = s.level.fallY - 5; s.player.grounded = false; ed.tick(); stepTick(s, ed, 1);
  stepTick(s, ed, 8);
  assert.equal(ed.aids().marks.length, 1);
  const kept = ed.aids().trail;
  ed.clearMarks();
  assert.equal(ed.aids().marks.length, 0);
  assert.equal(ed.aids().trail, kept);
  ed.setTrail(false);
  assert.equal(ed.state.trailOn, false);
  assert.equal(ed.aids().trail, kept, 'recording goes on while hidden');
});

test('the trail and the marks are not in the level, the play state, the autosave, My levels, a stamp or the exported file; undo and edits leave them be; Reset level clears them', () => {
  const store = fakeStore(), { s, ed, t } = on(store);
  ed.start();
  const levelBefore = json(s.level);
  ed.tick(); stepTick(s, ed, 60, { right: true });
  s.player.y = s.level.fallY - 5; s.player.grounded = false; ed.tick(); stepTick(s, ed, 1);
  stepTick(s, ed, 8, { right: true });
  const aids = ed.aids();
  assert.equal(aids.marks.length, 1);
  assert.ok(aids.trail > 0);
  assert.equal(json(s.level), levelBefore, 'the level did not change');
  assert.deepEqual(Object.keys(s).filter(k => /trail|mark/i.test(k)), [], 'nothing in the play state');
  assert.doesNotThrow(() => structuredClone(s));
  // An edit, a flush to the autosave, an undo: the aids stay as they were.
  drawGround(ed); t.fire(); ed.undo();
  assert.deepEqual(ed.aids().marks, aids.marks);
  assert.ok(ed.aids().trail >= aids.trail);
  ed.saveAs('Tested');
  const exported = ed.exportFile();
  const everything = Object.values(store.data).join('\n') + exported.text;
  assert.doesNotMatch(everything, /trail|"marks"|"fall"|"caught"|fading/i);
  assert.equal(JSON.stringify(File.parse(exported.text).level).includes('"count"'), false);
  assert.equal(ed.aids().marks.length, 1, 'Save as does not touch them');
  // Reset level clears both.
  ed.openLevel('crossing');
  assert.equal(ed.askReset(), true);
  ed.answerYes();
  assert.deepEqual(ed.aids(), { trail: 0, fading: 0, marks: [] });
});

test('the snapshot tells the trail, the fading trail, the marks and the toggle', () => {
  const { s, ed, st } = setup(flat());
  ed.tick(); stepTick(s, ed, 40, { right: true });
  const snap = UI.snapshot(s, st, { camera: 0, tint: false, active: true, aids: ed.aids() });
  assert.equal(snap.trail, 10);
  assert.equal(snap.trailOn, true);
  assert.deepEqual(snap.marks, []);
  assert.equal(UI.snapshot(null, st, { camera: 0, tint: false, active: false }).trail, 0);
});

// ---- the builder as a tool: mount, stop, mount again, on a fake page ----
// The fake page keeps its listeners, honours an abort signal and lets a test press the canvas.
function fakePage() {
  const elements = new Map();
  const context = new Proxy({}, { get: (target, name) => name in target ? target[name] : () => {}, set: (target, name, value) => { target[name] = value; return true; } });
  const make = name => {
    const listeners = [], attributes = {};
    const classes = new Set();
    const node = {
      name, hidden: false, disabled: false, textContent: '', value: '', className: '', style: {}, dataset: {}, children: [], width: 1280, height: 560,
      classList: { toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); }, contains: c => classes.has(c) },
      addEventListener(type, fn, options) {
        if (options?.signal?.aborted) return;
        const entry = { type, fn };
        listeners.push(entry);
        options?.signal?.addEventListener('abort', () => { const i = listeners.indexOf(entry); if (i >= 0) listeners.splice(i, 1); });
      },
      fire(type, event = {}) { for (const l of [...listeners]) if (l.type === type) l.fn({ preventDefault() {}, target: node, ...event }); },
      listenerCount: () => listeners.length,
      append(...nodes) { node.children.push(...nodes); },
      replaceChildren(...nodes) { node.children = nodes; },
      setAttribute: (k, v) => { attributes[k] = v; }, getAttribute: k => attributes[k] ?? null,
      querySelectorAll: selector => name === 'builder-bar' ? (page.standIns[selector] ?? []) : [], closest: () => null, focus() {}, select() {}, setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 560 }), getContext: () => context,
    };
    return node;
  };
  const id = name => { if (!elements.has(name)) elements.set(name, make(name)); return elements.get(name); };
  const stage = id('stage');
  stage.parentElement = make('stage-box');
  const page = { elements, id, stage, box: stage.parentElement, document: make('document'), window: make('window') };
  // Stand-ins for the tool and layer buttons that index.html holds in the bar, and every node the builder creates, so that their listeners count too.
  page.standIns = { '[data-tool]': ['select', 'ground'].map(tool => Object.assign(make('tool-' + tool), { dataset: { tool } })), '[data-layer]': ['path', 'back'].map(layer => Object.assign(make('layer-' + layer), { dataset: { layer } })) };
  page.created = [];
  page.document.createElement = () => { const node = make('created'); page.created.push(node); return node; };
  page.document.hidden = false;
  page.listeners = () => [...elements.values(), page.document, page.window, ...page.created, ...Object.values(page.standIns).flat()].reduce((sum, node) => sum + node.listenerCount(), 0);
  return page;
}
const walk = (node, visit) => { visit(node); for (const child of node.children ?? []) walk(child, visit); };
const storageOf = () => { const data = new Map(), writes = []; return { writes, getItem: k => data.has(k) ? data.get(k) : null, setItem: (k, v) => { writes.push(k); data.set(k, String(v)); }, removeItem: k => data.delete(k) }; };

// Mounts the builder on a fake page with a running crossing, as the shell does; the fake globals are put back by `done`.
function mountOnPage({ storage = null } = {}) {
  const page = fakePage(), s = game.create({ level: structuredClone(crossing) });
  s.god = true;
  const saved = ['document', 'window', 'localStorage'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  Object.assign(globalThis, { document: page.document, window: page.window });
  Object.defineProperty(globalThis, 'localStorage', { value: storage ?? undefined, configurable: true, writable: true });
  const services = { id: page.id, canvas: page.stage, world: () => s, run: () => {}, redraw: () => {}, snapCamera: () => {} };
  const mountAgain = () => {
    const controller = new AbortController();
    const hooks = UI.mount(services, controller.signal);
    // What the dock does on switch-off: abort the signal, then call stop().
    return { ...hooks, halt() { controller.abort(); hooks.stop(); } };
  };
  const done = () => { for (const [name, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; } delete globalThis.__builder; };
  return { page, s, mountAgain, done };
}
const paletteButton = (page, type) => { let found; walk(page.id('builder-palette'), n => { if (n.id === 'palette-' + type) found = n; }); return found; };
const placeCandle = (page, hooks) => {
  hooks.enter();
  paletteButton(page, 'candle').fire('click');
  page.stage.fire('pointerdown', { button: 0, clientX: 303, clientY: 380, shiftKey: false, pointerId: 1 });
  page.stage.fire('pointerup', { button: 0, clientX: 303, clientY: 380, pointerId: 1 });
};

test('start, stop, start: one pointer press reaches the editor once', () => {
  const { page, s, mountAgain, done } = mountOnPage();
  try {
    const first = mountAgain();
    const count = page.listeners();
    assert.ok(count > 40, 'the builder listens on many elements: ' + count);
    first.halt();
    assert.equal(page.listeners(), 0, 'every listener went with the signal');
    assert.equal(page.stage.listenerCount('pointerdown'), 0);
    const second = mountAgain();
    assert.equal(page.listeners(), count, 'the same listeners as the first time, none doubled');
    const before = s.level.entities.length;
    placeCandle(page, second);
    assert.equal(s.level.entities.length, before + 1, 'one press, one candle');
    assert.equal(globalThis.__builder.state().undoDepth, 1);
    second.leave('builder', s);
  } finally { done(); }
});

test('Ctrl+Z undoes once after start, stop, start', () => {
  const { page, s, mountAgain, done } = mountOnPage();
  try {
    mountAgain().halt();
    const hooks = mountAgain(), before = s.level.entities.length;
    placeCandle(page, hooks);
    page.stage.fire('pointerdown', { button: 0, clientX: 183, clientY: 380, shiftKey: false, pointerId: 1 });
    page.stage.fire('pointerup', { button: 0, clientX: 183, clientY: 380, pointerId: 1 });
    assert.equal(s.level.entities.length, before + 2);
    page.document.fire('keydown', { key: 'z', ctrlKey: true, code: 'KeyZ', target: { tagName: 'BODY', closest: () => null } });
    assert.equal(s.level.entities.length, before + 1, 'one Ctrl+Z, one step');
  } finally { done(); }
});

test('while the signal is aborted the page is deaf: a press and Ctrl+Z change nothing', () => {
  const { page, s, mountAgain, done } = mountOnPage();
  try {
    const hooks = mountAgain();
    placeCandle(page, hooks);
    const after = structuredClone(s.level);
    hooks.halt();
    page.stage.fire('pointerdown', { button: 0, clientX: 600, clientY: 380, pointerId: 1 });
    page.document.fire('keydown', { key: 'z', ctrlKey: true, code: 'KeyZ' });
    assert.deepEqual(s.level, after);
  } finally { done(); }
});

test('stop clears look and god on the running state, the cursor, the building class, and takes its page globals away', () => {
  const { page, s, mountAgain, done } = mountOnPage();
  try {
    const hooks = mountAgain();
    hooks.enter();
    assert.equal(page.box.classList.contains('building'), true);
    assert.equal(page.id('builder-bar').hidden, false);
    page.stage.style.cursor = 'copy';
    s.look = { x: 500, held: true };
    assert.equal(s.god, true);
    assert.equal(typeof globalThis.__builder, 'object');
    hooks.halt();
    assert.equal('look' in s, false, 'look is deleted');
    assert.equal(s.god, false);
    assert.equal(page.stage.style.cursor, '');
    assert.equal(page.box.classList.contains('building'), false);
    for (const name of ['builder-bar', 'builder-palette', 'stage-overlay', 'level-check']) assert.equal(page.id(name).hidden, true, name);
    assert.equal(page.id('builder-palette').children.length, 0, 'the palette is empty');
    assert.equal(page.id('check-list').children.length, 0);
    assert.equal(page.id('level-choice').children.length, 0);
    assert.equal(globalThis.__builder, undefined);
    assert.deepEqual(hooks.view(), { tint: false });
    assert.equal(hooks.speed(), 1);
  } finally { done(); }
});

test('stop cancels the pending autosave timer after flushing once', async () => {
  const storage = storageOf(), { page, s, mountAgain, done } = mountOnPage({ storage });
  try {
    const hooks = mountAgain();
    placeCandle(page, hooks);
    const key = globalThis.VesperLevelFile.keys.autosave;
    assert.equal(storage.writes.filter(k => k === key).length, 0, 'the edit waits for the timer');
    hooks.halt();
    assert.equal(storage.writes.filter(k => k === key).length, 1, 'stop writes it once');
    const saved = JSON.parse(storage.getItem(key));
    assert.ok(saved.crossing.entities.some(e => e.id === 'candle-1'), 'and it is the edited level');
    await new Promise(resolve => setTimeout(resolve, 700));
    assert.equal(storage.writes.filter(k => k === key).length, 1, 'the cancelled timer does not write again');
    assert.equal(s.god, false);
  } finally { done(); }
});

test('each start builds a fresh editor from storage', () => {
  const storage = storageOf(), { page, s, mountAgain, done } = mountOnPage({ storage });
  try {
    const first = mountAgain();
    placeCandle(page, first);
    first.halt();
    assert.equal(globalThis.__builder, undefined);
    const second = mountAgain();
    second.enter();
    assert.equal(globalThis.__builder.state().undoDepth, 0, 'no undo history from before');
    assert.equal(globalThis.__builder.state().tool, 'select');
    assert.ok(second.newWorld().level.entities.some(e => e.id === 'candle-1'), 'the kept edit comes back from storage');
  } finally { done(); }
});

// ---- the builder in fullscreen: the page tells it (layout), three toggles fold and unfold what the compact layout collects ----
const foldsOf = page => ({
  shut: page.id('builder-palette').classList.contains('fs-shut'), more: page.id('builder-bar').classList.contains('fs-more'), list: page.id('level-check').classList.contains('fs-list'),
  expanded: ['palette-toggle', 'bar-more', 'check-toggle'].map(name => page.id(name).getAttribute('aria-expanded')),
});
const unfolded = { shut: false, more: false, list: false, expanded: ['true', 'false', 'false'] };
const foldEverything = page => { for (const name of ['palette-toggle', 'bar-more', 'check-toggle']) page.id(name).fire('click'); };

test('layout("screen") opens the palette and closes the panels', () => {
  const { page, mountAgain, done } = mountOnPage();
  try {
    const hooks = mountAgain();
    hooks.enter();
    foldEverything(page);
    assert.deepEqual(foldsOf(page), { shut: true, more: true, list: true, expanded: ['false', 'true', 'true'] }, 'the toggles fold and unfold');
    hooks.layout('screen');
    assert.deepEqual(foldsOf(page), unfolded, 'entering starts from the open drawer and closed panels');
    foldEverything(page); hooks.layout('window');
    assert.deepEqual(foldsOf(page), unfolded, 'the same in the window fallback');
    page.id('bar-more').fire('click'); page.id('bar-more').fire('click');
    assert.deepEqual(foldsOf(page), unfolded, 'a toggle is a switch: twice is nothing');
  } finally { done(); }
});

test('layout("off") clears every fullscreen class and the mark, though the note stands', () => {
  const { page, mountAgain, done } = mountOnPage();   // no storage: the note stands
  try {
    const hooks = mountAgain();
    hooks.enter(); hooks.layout('screen');
    assert.notEqual(page.id('storage-note').textContent, '');
    assert.equal('alert' in page.id('bar-more').dataset, true, 'marked in fullscreen');
    foldEverything(page);
    hooks.layout('off');
    assert.deepEqual(foldsOf(page), unfolded);
    assert.equal('alert' in page.id('bar-more').dataset, false, 'the mark goes with fullscreen');
    assert.equal(page.id('bar-more').getAttribute('aria-expanded'), 'false');
    assert.equal(page.id('builder-bar').style.height ?? '', '', 'the bar is not held at a height');
    page.id('bar-more').fire('click'); page.id('bar-more').fire('click');
    assert.equal('alert' in page.id('bar-more').dataset, false, 'and a later change does not bring it back');
  } finally { done(); }
});

test('stop() while in fullscreen clears them too, and the toggles are gone with the tool', () => {
  const { page, mountAgain, done } = mountOnPage();
  try {
    const hooks = mountAgain();
    hooks.enter(); hooks.layout('screen');
    assert.equal('alert' in page.id('bar-more').dataset, true, 'the note stands and More is marked');
    foldEverything(page);
    assert.equal(page.id('palette-toggle').hidden, false, 'the drawer tab shows with the builder');
    hooks.halt();
    assert.deepEqual(foldsOf(page), unfolded, 'nothing is left open or shut');
    assert.equal('alert' in page.id('bar-more').dataset, false);
    assert.equal(page.id('palette-toggle').hidden, true, 'the tab goes with the builder');
    for (const name of ['palette-toggle', 'bar-more', 'check-toggle']) assert.equal(page.id(name).listenerCount(), 0, name + ' keeps no listener');
    const again = mountAgain();
    again.layout('screen');
    assert.deepEqual(foldsOf(page), unfolded, 'a builder started in fullscreen starts unfolded');
    again.halt();
  } finally { done(); }
});

test('the drawer tab is shown by the builder scene only', () => {
  const { page, mountAgain, done } = mountOnPage();
  try {
    const hooks = mountAgain();
    hooks.enter();
    assert.equal(page.id('palette-toggle').hidden, false);
    hooks.leave('builder', null);
    assert.equal(page.id('palette-toggle').hidden, true, 'out of the builder scene the tab is hidden with the drawer');
    assert.equal(page.id('builder-palette').hidden, true);
  } finally { done(); }
});

test('data-alert follows the storage note while the panel is closed', () => {
  const { page, mountAgain, done } = mountOnPage();
  try {
    const hooks = mountAgain(), more = page.id('bar-more');
    hooks.enter();
    assert.notEqual(page.id('storage-note').textContent, '', 'without storage the bar says nothing is saved');
    assert.equal('alert' in more.dataset, false, 'out of fullscreen there is no mark');
    hooks.layout('screen');
    assert.equal('alert' in more.dataset, true, 'in fullscreen the More button is marked');
    more.fire('click');
    assert.equal('alert' in more.dataset, false, 'with the panel open the note is in sight and the mark goes');
    more.fire('click');
    assert.equal('alert' in more.dataset, true, 'closed again: marked again');
    hooks.layout('screen');
    assert.equal('alert' in more.dataset, true, 'a layout call keeps the mark while the note stands');
  } finally { done(); }
  const kept = mountOnPage({ storage: storageOf() });
  try {
    const hooks = kept.mountAgain();
    hooks.enter(); hooks.layout('screen');
    assert.equal(kept.page.id('storage-note').textContent, '');
    assert.equal('alert' in kept.page.id('bar-more').dataset, false, 'with working storage there is nothing to mark');
  } finally { kept.done(); }
});
