// Parts carry a layer. Only path parts are stone for the simulation; back and front parts are scenery
// that the courier and the monsters pass through. The art draws each layer in its own place.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game = globalThis.VesperPlay;
const crossing = globalThis.VesperLevels.crossing;
const cards = globalThis.VesperMonsters;

const ground = (id, x1, x2, y, layer = 'path') => ({ id, kind: 'ground', layer, x1, x2, y });
const block = (id, x1, x2, y, bottom, layer = 'path') => ({ id, kind: 'block', layer, x1, x2, y, bottom });
const shelf = (id, x1, x2, y, layer = 'path') => ({ id, kind: 'shelf', layer, x1, x2, y });
// The crossing with its floor swapped for a long one, so the test parts stand on plain ground.
function yard(parts = [], shelves = [], entities = []) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', 0, 2000, 409), ground('toad-span', 2100, 2500, 389), ...parts];
  level.shelves = [shelf('perch', 2168, 2232, 284), ...shelves];
  level.entities = entities;
  level.belfry.lantern = 'none';
  return level;
}
const idle = {};
function run(s, ticks, input = idle, each = () => {}) {
  for (let i = 0; i < ticks; ++i) { game.step(s, input); each(s); }
  return s;
}
const stand = (s, x, y = 409) => Object.assign(s.player, { x, y, grounded: true, vy: 0 });

test('compile reads path parts only: back and front parts add nothing to collision', () => {
  const path = [block('wall', 700, 760, 300, 409), ground('hill', 800, 900, 350), shelf('board', 950, 1010, 330)];
  const scenery = ['back', 'front'].flatMap(layer => [
    block('wall-' + layer, 1100, 1160, 300, 409, layer), ground('hill-' + layer, 1200, 1300, 350, layer),
    block('floating-' + layer, 1350, 1400, 250, 300, layer)]);
  const sceneryShelves = ['back', 'front'].map(layer => shelf('board-' + layer, 1450, 1510, 330, layer));
  const plain = game.compile(yard(path.slice(0, 2), [path[2]]));
  const mixed = game.compile(yard([...path.slice(0, 2), ...scenery], [path[2], ...sceneryShelves]));
  assert.deepEqual(mixed, plain, 'the compiled lists are the same with or without the scenery');
  assert.equal(plain.solids.length, 5, 'floor, toad span, wall, hill and the niche');
  // The data keeps every part, and the art reads all of them: 10 platforms, 4 loose shelves, the watch gallery,
  // the 3 belfry boards and the niche.
  assert.equal(game.partsOf(yard([...path.slice(0, 2), ...scenery], [path[2], ...sceneryShelves])).length, 10 + 4 + 1 + 3 + 1);
});

test('a back or front wall does not stop the courier but a path wall does', () => {
  const walk = layer => {
    const s = game.create({ level: yard([block('wall', 700, 760, 300, 409, layer)]) });
    stand(s, 600);
    return run(s, 120, { right: true }).player.x;
  };
  assert.equal(walk('path'), 690, 'a path wall holds the courier at its face');
  for (const layer of ['back', 'front']) assert.ok(walk(layer) > 800, layer + ' wall: the courier walks through');
});

test('a back or front block overhead does not bump a jumping courier but a path block does', () => {
  const apex = layer => {
    const s = game.create({ level: yard([block('ceiling', 500, 700, 300, 330, layer)]) });
    stand(s, 600);
    let top = Infinity;
    run(s, 40, { jump: true }, () => { top = Math.min(top, s.player.y); });
    return top;
  };
  assert.ok(apex('path') >= 330 + 69, 'the head stops under a path block');
  for (const layer of ['back', 'front']) assert.ok(apex(layer) < 330 + 69 - 30, layer + ' block: the jump goes on up');
});

test('the courier falls through back and front grounds, blocks and shelves but lands on path ones', () => {
  const landing = (part, shelves) => {
    const level = shelves ? yard([], [part]) : yard([part]);
    const s = game.create({ level });
    Object.assign(s.player, { x: 700, y: 250, grounded: false, vy: 0 });
    run(s, 80);
    return s.player.y;
  };
  const cases = {
    ground: layer => landing(ground('g', 640, 800, 349, layer), false),
    block: layer => landing(block('b', 640, 800, 349, 380, layer), false),
    shelf: layer => landing(shelf('s', 640, 800, 349, layer), true),
  };
  for (const [kind, land] of Object.entries(cases)) {
    assert.equal(land('path'), 349, kind + ' on the path carries the courier');
    for (const layer of ['back', 'front']) assert.equal(land(layer), 409, kind + ' on ' + layer + ' lets it through to the floor');
  }
});

test('a candle turns at a path wall but walks through back and front walls, and needs a path surface', () => {
  const candle = { id: 'c', type: 'candle', x: 550, y: 409, face: 1 };
  const reach = layer => {
    const s = game.create({ level: yard([block('wall', 700, 760, 300, 409, layer)], [], [candle]) });
    stand(s, 100);
    let hi = 0;
    run(s, 420, idle, () => { hi = Math.max(hi, s.monsters[0].x); });
    return hi;
  };
  assert.equal(reach('path'), 681);
  for (const layer of ['back', 'front']) assert.ok(reach(layer) > 900, layer + ': the candle passes the wall');
  const on = layer => cards.candle.check(yard([ground('ledge', 300, 520, 232, layer)]), { id: 'c', type: 'candle', x: 400, y: 232 });
  assert.deepEqual(on('path'), []);
  for (const layer of ['back', 'front']) assert.equal(on(layer)[0]?.code, 'off-surface', 'scenery is not a surface to stand on');
});

test('the gargoyle is spent when the belfry lantern was reached, whatever number that lantern has', () => {
  // Two lanterns lie west of the belfry one, so it is checkpoint 3 and 2 is not enough.
  const level = structuredClone(crossing);
  level.entities.push({ id: 'extra', type: 'lantern', x: 300, y: 409 });
  assert.deepEqual(game.compile(level).lanterns.map(l => l.id), ['extra', 'lantern-raised', 'lantern-belfry']);
  const fall = checkpoint => {
    const s = game.create({ level });
    s.checkpoint = checkpoint; s.player.y = level.fallY + 1;
    game.step(s, idle);
    return s.toad.phase;
  };
  assert.equal(fall(2), 'statue', 'the raised lantern is not the belfry');
  assert.equal(fall(3), 'spent', 'the belfry lantern was reached');
  // The crossing as it was: lantern number 2 is the belfry one.
  const old = game.create();
  old.checkpoint = 2; old.player.y = crossing.fallY + 1; game.step(old, idle);
  assert.equal(old.toad.phase, 'spent');
  // A level whose belfry names no lantern never has a spent gargoyle from respawning.
  const none = structuredClone(crossing); none.belfry.lantern = 'missing';
  const t = game.create({ level: none }); t.checkpoint = 1; t.player.y = none.fallY + 1; game.step(t, idle);
  assert.equal(t.toad.phase, 'statue');
});

// The art runs in a context of its own, the way the page loads it.
const demo = path.resolve(__dirname, '../../demos/vesper-lines');
function artBox(patch = () => {}) {
  const box = vm.createContext({});
  for (const file of ['scenery.js', 'cast.js', 'action.js', 'scene.js', 'level-data.js']) {
    vm.runInContext(fs.readFileSync(path.join(demo, file), 'utf8'), box, { filename: file });
  }
  patch(box);
  for (const file of ['monsters.js', 'play.js', 'play-art.js']) {
    vm.runInContext(fs.readFileSync(path.join(demo, file), 'utf8'), box, { filename: file });
  }
  return box;
}
function frame(box, s, tint) {
  const ops = [];
  const draw = Object.fromEntries(['poly', 'line', 'beam', 'disc'].map(kind => [kind, (...args) => {
    const circle = kind === 'disc', points = circle ? [[args[0], args[1]]] : args[0];
    for (const xy of points) assert.ok(xy.every(Number.isFinite), 'finite ' + kind);
    const alpha = args[circle ? 4 : kind === 'poly' ? 2 : 3] ?? 1;
    ops.push(JSON.stringify([kind, circle ? args : [Array.from(points, p => Array.from(p)), ...args.slice(1)]]).replace(/\s/g, '') + '|' + alpha);
  }]));
  const view = box.VesperScene.viewAt(s.ticks / 60, { mode: 'play', playState: s, settings: box.VesperScene.defaults, depth: true, glow: true, tint });
  box.VesperScene.render(draw, view);
  return ops.map(op => { const [json, alpha] = op.split('|'); return { op: json, alpha: Number(alpha), kind: json.slice(2, json.indexOf('"', 2)) }; });
}
// Colour of an op, as written in its JSON.
const colour = o => /"(#[0-9a-f]{6})"/i.exec(o.op)?.[1];
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function hue(o) {
  const [r, g, b] = rgb(colour(o));
  if (Math.abs(r - g) < 20 && Math.abs(g - b) < 20) return 'grey';
  return r > g + 30 && b > g + 30 ? 'violet' : b > r + 40 ? 'blue' : '?';
}
function created(box, level, x = 470, y = 409) {
  const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(level)) });
  Object.assign(s.player, { x, y, grounded: true });
  return s;
}
// The ops of `all` that are not in `base`, counting repeats, each with its index in `all`.
const without = (all, base) => {
  const count = new Map();
  for (const o of base) count.set(o.op, (count.get(o.op) ?? 0) + 1);
  return all.map((o, i) => ({ ...o, i })).filter(o => {
    const left = count.get(o.op) ?? 0;
    if (left > 0) { count.set(o.op, left - 1); return false; }
    return true;
  });
};

test('the art draws back parts behind the path, front parts after the courier and path parts as stone', () => {
  const box = artBox();
  const base = yard();
  const plain = frame(box, created(box, base), false);
  const draw = part => {
    const level = yard(); (part.kind === 'shelf' ? level.shelves : level.platforms).push(part);
    const ops = frame(box, created(box, level), false);
    return { ops, extra: without(ops, plain) };
  };
  const cam = Math.max(0, 470 - 380);
  // Back: darker scenery, drawn with the rear gallery's offset, no pale edge, in front of the sky and behind the paving.
  const back = draw(block('b', 300.5, 400.5, 200, 330, 'back'));
  assert.ok(back.extra.length > 0, 'a back block draws something');
  assert.ok(back.extra.every((o, k) => k === 0 || o.i === back.extra[k - 1].i + 1), 'its ops are one contiguous run');
  const left = Math.min(...back.extra.flatMap(o => JSON.parse(o.op)[1][0]?.map?.(p => p[0]) ?? []));
  assert.ok(Math.abs(left - (300.5 - cam * .72)) < 1e-6, 'drawn at the rear gallery offset, not the path offset: ' + left);
  assert.ok(back.extra.every(o => o.alpha === 1 && !['#c2c0a9', '#66616c'].includes(colour(o))), 'no pale top edge');
  const firstPaving = back.ops.findIndex(o => colour(o) === '#3e3d4d');
  assert.ok(back.extra.at(-1).i < firstPaving, 'behind the paving of the path');
  // Front: partly transparent and the very last thing drawn, after the courier.
  const front = draw(block('f', 300.5, 400.5, 200, 330, 'front'));
  assert.ok(front.extra.length > 0 && front.extra.every(o => o.alpha < 1), 'every op of a front part is partly transparent');
  assert.equal(front.extra[0].i, plain.length, 'drawn after everything else, the courier included');
  // Path block: the pale top edge and stone down to its bottom.
  const stone = draw(block('p', 300.5, 400.5, 200, 330, 'path'));
  assert.ok(stone.extra.some(o => colour(o) === '#c2c0a9'), 'a pale cut edge');
  const bottoms = stone.extra.filter(o => o.kind === 'poly').flatMap(o => JSON.parse(o.op)[1][0].map(p => p[1]));
  assert.equal(Math.max(...bottoms), 330, 'the stone ends at the bottom of the block, not at the stage floor');
  // Path ground: the paving reaches the floor of the stage.
  const hill = draw(ground('h', 300.5, 400.5, 250, 'path'));
  assert.ok(Math.max(...hill.extra.filter(o => o.kind === 'poly').flatMap(o => JSON.parse(o.op)[1][0].map(p => p[1]))) >= 560);
  // Shelves: the path one has its pale edge, a back one has none.
  assert.ok(draw(shelf('s', 300.5, 400.5, 250, 'path')).extra.some(o => colour(o) === '#c2c0a9'));
  const backShelf = draw(shelf('s', 300.5, 400.5, 250, 'back'));
  assert.ok(backShelf.extra.length > 0 && backShelf.extra.every(o => colour(o) !== '#c2c0a9'));
});

test('the tint paints path blue, back grey and front violet over the parts that exist', () => {
  const box = artBox();
  const level = yard([ground('hill', 280, 420, 330, 'back'), block('lump', 500, 560, 300, 360, 'front')]);
  const s = created(box, level);
  const plain = frame(box, s, false), tinted = frame(box, s, true);
  assert.deepEqual(frame(box, s, false), plain, 'drawing is repeatable');
  const added = without(tinted, plain), hues = new Set();
  assert.equal(without(plain, tinted).length, 0, 'the tint only adds');
  for (const o of added) {
    assert.ok(o.alpha > 0 && o.alpha < 1, 'the tint lets the part show through');
    hues.add(hue(o));
  }
  assert.deepEqual([...hues].sort(), ['blue', 'grey', 'violet']);
  // Without a back part there is no grey tint.
  const noBack = created(box, yard([block('lump', 500, 560, 300, 360, 'front')]));
  const kinds = new Set(without(frame(box, noBack, true), frame(box, noBack, false)).map(hue));
  assert.deepEqual([...kinds].sort(), ['blue', 'violet']);
});

test('the art survives a niche without a badge and lights the belfry lantern, not just the last one', () => {
  const noBadge = structuredClone(crossing);
  delete noBadge.niche.badge;
  const box = artBox();
  const s = created(box, noBadge, 900, 379);
  assert.doesNotThrow(() => frame(box, s, false));
  assert.doesNotThrow(() => game.step(game.create({ level: noBadge }), idle));
  // The old view of the crossing is built when play.js loads; it must cope with the same level.
  const boxed = artBox(b => { b.VesperLevels = { crossing: JSON.parse(JSON.stringify(noBadge)), practiceYard: null }; });
  assert.ok(boxed.VesperPlay.level.niche && boxed.VesperPlay.level.niche.relicX === undefined);
  // A finished run lights the lantern named by the belfry. Here that is the raised one, not the last in x.
  const level = structuredClone(crossing);
  level.belfry.lantern = 'lantern-raised';
  level.entities.push({ id: 'late', type: 'lantern', x: 1000, y: 379 });
  const done = created(box, level, 900, 379);
  done.finished = true;
  const lit = frame(box, done, false).filter(o => colour(o) === '#ffd184');
  assert.equal(lit.length, 1, 'one plain lantern is lit');
  const screenX = 795 - Math.max(0, 900 - 380);
  assert.ok(Math.abs(JSON.parse(lit[0].op)[1][0][0][0] - screenX) < 12, 'and it is the raised one');
});

test('the art draws the practice yard all along, with its ring, though it has no set pieces', () => {
  const box = artBox(), level = JSON.parse(JSON.stringify(box.VesperLevels.practiceYard));
  const ring = level.entities.find(e => e.type === 'ring');
  const ringColour = '#c39977';
  for (const x of [132, 1000, 1590, 2100, 2750, 3410]) {
    const s = created(box, level, x, 409);
    let ops;
    assert.doesNotThrow(() => { ops = frame(box, s, true); }, 'x ' + x);
    assert.ok(ops.length > 50);
    // The ring is bronze, hangs at its own place on screen and is drawn only while it is in view.
    const cam = Math.max(0, Math.min(x - 380, level.width - 1280));
    const near = ops.filter(o => colour(o) === ringColour);
    assert.equal(near.length > 0, Math.abs(ring.x - cam - 640) < 640 + 40, 'the ring is drawn when it is in view (' + x + ')');
    if (near.length) {
      const xs = near.flatMap(o => JSON.parse(o.op)[1][0].map(p => p[0]));
      assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - (ring.x - cam)) < 3, 'centred on the ring at ' + x);
    }
  }
});
