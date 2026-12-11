// The builder's editor: pointer mapping, the drawing, selecting and erasing gestures, undo by gesture, palette placement,
// god mode and the world that grows. It drives the editor with world points, the way builder-ui.js does after mapping the mouse.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
require('../../demos/vesper-lines/builder-ui.js');
const game = globalThis.VesperPlay;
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
  assert.deepEqual(UI.toWorld(rect, 0, 40, 300), { x: 0, y: 0 });
  assert.deepEqual(UI.toWorld(rect, 380, 40 + 1162, 300 + 508.4), { x: 380 + 1280, y: 560 });
  for (const size of [{ width: 640, height: 280 }, { width: 1000, height: 437.5 }, { width: 2560, height: 1120 }]) {
    const r = { left: 13.5, top: 77.25, ...size };
    for (const cam of [0, 380, 3580]) for (const w of [p(0, 0), p(100, 409), p(1279, 559), p(2500, 300)]) {
      const c = UI.toClient(r, cam, w), back = UI.toWorld(r, cam, c.x, c.y);
      assert.ok(Math.abs(back.x - w.x) < 1e-9 && Math.abs(back.y - w.y) < 1e-9, 'round trip ' + JSON.stringify([size, cam, w]));
    }
  }
  const half = UI.toWorld({ left: 0, top: 0, width: 640, height: 280 }, 100, 320, 140);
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
  assert.equal(st.selection, 'west-bank');
  assert.equal(st.history.records.length, 0, 'a click edits nothing');
  ed.down(p(1000, 100)); ed.up(p(1000, 100));
  assert.equal(st.selection, null, 'a click on empty sky selects nothing');
  ed.down(p(700, 450));
  ed.move(p(723, 441)); ed.move(p(741, 433));
  ed.up(p(741, 433));
  assert.equal(st.selection, 'raised-span');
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
  assert.equal(st.selection, 'block-1');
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
  assert.equal(st.selection, 'niche');
  assert.equal(ed.remove(), false);
  assert.ok(s.level.niche);
  assert.match(st.note, /cannot be deleted/);
  ed.down(p(1570, 380)); ed.up(p(1570, 380));
  assert.equal(st.selection, 'candle-watch');
  assert.equal(ed.remove(), true);
  assert.equal(s.candle, undefined, 'the candle is gone from the running state');
  assert.equal(s.level.entities.some(e => e.id === 'candle-watch'), false);
  assert.equal(st.selection, null);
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
  assert.equal(st.selection, 'candle-1');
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
  assert.equal(ed.state.selection, 'finish-bell');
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
  assert.equal(st.selection, first.id, 'the first member is selected');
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
  assert.equal(st.selection, 'candle-watch');
  assert.equal(ed.canUngroup(), false);
  assert.equal(ed.ungroup(), false);
  // Undo gives the group back, exactly.
  assert.equal(ed.undo(), true);
  assert.equal(json(s.level), before);
  assert.equal(s.level.entities.find(e => e.id === second.id).group, first.group);
  // With god mode off the tool is locked.
  st.selection = first.id; ed.setGod(false);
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
  return Object.assign({ data, writes: 0 }, { getItem(k) { return k in data ? data[k] : null; }, setItem(k, v) { this.writes++; data[k] = String(v); } });
};

test('shift-click adds an entity to the selection and removes it again; parts and empty air are ignored', () => {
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
  shiftClick(ed, p(40, 40));   // empty air
  assert.deepEqual(ed.selectedIds().sort(), before, 'parts stay single-select and empty air changes nothing');
  assert.equal(st.history.records.length, 3, 'selecting is no edit');
  click(ed, p(300, 360));
  assert.deepEqual(ed.selectedIds(), ['candle-1'], 'a plain click selects one again');
  click(ed, p(40, 40));
  assert.deepEqual(ed.selectedIds(), [], 'an empty click clears');
});

test('a shift-click while a part is selected starts a new selection with the entity, and shift-click is a no-op out of select mode or god mode', () => {
  const { s, ed } = withMonsters();
  click(ed, p(100, 450));
  assert.equal(ed.selectedIds().length, 1);
  shiftClick(ed, p(300, 360));
  assert.deepEqual(ed.selectedIds(), ['candle-1'], 'a part is never part of a selection of several');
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
  const snap = UI.snapshot(s, st, { camera: 0, tint: false, active: true, selected: ed.selectedIds() });
  assert.deepEqual(snap.selected.sort(), ['candle-1', 'moth-1']);
});
