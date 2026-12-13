// The level check: warnings about a level, each with a severity and a world position. It is a pure function of the
// level data. The reach numbers it uses (the widest running jump, the height of a jump and of a spear step) come from
// the reach simulation, so the tests cross-check them with scripted jumps in step().
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const B = globalThis.VesperBuilder;
const R = globalThis.VesperReach;
const crossing = globalThis.VesperLevels.crossing;

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const deepFreeze = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(deepFreeze); } return v; };
const bell = { id: 'bell', type: 'bell', x: 50, y: 409 };
// A level of the given parts. The crossing's set pieces stay in the data but move to the back layer, so they are no stone,
// and its drawbridge is a one-pixel board inside the floor.
function level(platforms, shelves = [], entities = [bell]) {
  const l = structuredClone(crossing);
  [...l.platforms, ...l.shelves, l.watch.gallery, ...l.belfry.gallery, l.niche].forEach(p => { p.layer = 'back'; });
  delete l.niche.badge;
  l.belfry.bridge = { x1: 0, x2: 1, y: 409 };
  l.platforms = [...l.platforms, ...platforms];
  l.shelves = [...l.shelves, ...shelves];
  l.entities = entities;
  l.belfry.lantern = 'none';
  l.start = { x: 100, y: 409 };
  return deepFreeze(l);
}
const codes = warnings => warnings.map(w => w.id.split(':')[0]);
const half = crossing.bodyHalfWidth;

test('every warning has an id, a severity, a sentence and a world position', () => {
  const warnings = B.checkLevel(level([ground('a', 0, 1000, 409)], [], []));
  assert.ok(warnings.length);
  for (const w of warnings) {
    assert.equal(typeof w.id, 'string');
    assert.ok(['warn', 'info'].includes(w.severity));
    assert.match(w.text, /^[A-Z].*\.$/, 'a sentence in sentence case');
    assert.ok(Number.isFinite(w.x) && Number.isFinite(w.y));
  }
  assert.equal(new Set(warnings.map(w => w.id)).size, warnings.length, 'ids are unique');
});

test('the crossing as it ships has no warnings, and only its niche badge needs a spear step', () => {
  const warnings = B.checkLevel(crossing);
  assert.deepEqual(warnings.map(w => [w.severity, w.id]), [['info', 'spear:niche-badge']]);
  assert.deepEqual([warnings[0].x, warnings[0].y], [905, 224]);
});

test('a level without a finish bell is told so, at the far end of the stone', () => {
  const noBell = level([ground('a', 0, 1000, 409), ground('b', 1100, 2000, 409)], [], []);
  const [w] = B.checkLevel(noBell).filter(x => x.id === 'no-bell');
  assert.ok(w, 'a warning');
  assert.equal(w.severity, 'warn');
  assert.match(w.text, /finish bell/i);
  assert.ok(w.x > 1500 && w.x <= 2000 && w.y === 409, 'the right-most stone: ' + [w.x, w.y]);
  assert.deepEqual(codes(B.checkLevel(level([ground('a', 0, 2000, 409)]))), [], 'with a bell there is nothing to say');
  // Deleting the bell of the crossing brings the warning, and nothing else changes about the other warnings.
  const removed = B.removeItem(crossing, 'finish-bell').level;
  assert.ok(B.checkLevel(removed).some(x => x.id === 'no-bell'));
});

test('a gap wider than a running jump is told, and the width comes from the simulation', () => {
  const env = R.envelope(), widest = env.running.gap;
  const gap = width => B.checkLevel(level([ground('a', 0, 1000, 409), ground('b', 1000 + width, 2500, 409)]));
  assert.deepEqual(codes(gap(Math.floor(widest) - 3)), [], 'a gap just inside the widest running jump');
  const wide = gap(Math.ceil(widest) + 3);
  assert.deepEqual(codes(wide), ['gap']);
  assert.equal(wide[0].severity, 'warn');
  assert.ok(wide[0].x > 1000 && wide[0].x < 1000 + widest + 10 && wide[0].y === 409, 'the position is in the gap: ' + [wide[0].x, wide[0].y]);
  assert.match(wide[0].text, /gap/i);
  // The very same numbers, by scripted jumps in step(): the first gap is crossed, the second is not.
  const crosses = width => {
    let landed = false;
    for (let hold = 4; hold <= 40; hold++) for (const late of [0, 5]) {
      const s = game.create({ level: level([ground('a', 0, 1000, 409), ground('b', 1000 + width, 2500, 409)], [], []) });
      game.placeCourier(s, { x: 1000, y: 409 });
      while (s.player.grounded) game.step(s, { right: true });
      for (let i = 0; i < late && s.player.coyote > 1; i++) game.step(s, { right: true });
      for (let t = 0; t < 120 && !s.player.grounded && s.player.y < 600; t++) game.step(s, { right: true, jump: t < hold });
      if (s.player.grounded && s.player.x > 1000 + half) landed = true; // stone beyond the end of the first floor: the second one
    }
    return landed;
  };
  assert.equal(crosses(Math.floor(widest) - 3), true, 'a scripted jump crosses the gap the check lets pass');
  assert.equal(crosses(Math.ceil(widest) + 3), false, 'and none crosses the gap it warns about');
});

test('a gap is measured at the height of the floors: down is longer, up is shorter, a stepping stone fills it', () => {
  const widest = R.envelope().running.gap, near = w => ({ x: 1000 + w });
  const check = (ys, w, extra = []) => B.checkLevel(level([ground('a', 0, 1000, 409), ground('b', near(w).x, 2500, ys), ...extra]));
  assert.deepEqual(codes(check(409, widest + 40)), ['gap']);
  assert.deepEqual(codes(check(540, widest + 40)), [], 'a floor lower down can be farther');
  assert.deepEqual(codes(check(360, widest - 12)), ['gap'], 'a floor higher up must be closer');
  // A path part in the gap is something to stand on: two short gaps instead of one long.
  assert.deepEqual(codes(check(409, widest + 80, [ground('stone', 1000 + (widest + 80) / 2 - 30, 1000 + (widest + 80) / 2 + 30, 409)])), []);
  // The edge of the world and the open drawbridge are no gap: the crossing's own long gaps are bridged by its deck.
  assert.deepEqual(codes(B.checkLevel(crossing)).filter(c => c === 'gap'), []);
});

test('a monster or marker that does not stand on a path surface is told, with its own position', () => {
  const l = level([ground('a', 0, 1000, 409), ground('back', 1100, 1300, 409)], [], [
    bell,
    { id: 'candle-1', type: 'candle', x: 500, y: 409, face: 1 },          // fine
    { id: 'candle-2', type: 'candle', x: 500, y: 300, face: 1 },          // floating candle
    { id: 'lantern-1', type: 'lantern', x: 1200, y: 409 },               // fine
    { id: 'lantern-2', type: 'lantern', x: 1500, y: 409 },               // nothing under it
    { id: 'badge-1', type: 'badge', x: 600, y: 409 },                    // fine
    { id: 'ring-1', type: 'ring', x: 700, y: 200 }]);                    // hangs in the air by design
  const w = B.checkLevel(l);
  assert.deepEqual(w.map(x => x.id).sort(), ['off-surface:candle-2', 'off-surface:lantern-2']);
  assert.deepEqual(w.find(x => x.id === 'off-surface:candle-2'), { id: 'off-surface:candle-2', severity: 'warn', text: 'A candle guard is not standing on a path surface.', x: 500, y: 300 });
  assert.match(w.find(x => x.id === 'off-surface:lantern-2').text, /lantern/i);
  // A part on the back layer is no surface.
  const back = structuredClone(l); back.platforms.find(p => p.id === 'back').layer = 'back';
  assert.ok(B.checkLevel(back).some(x => x.id === 'off-surface:lantern-1'));
});

test('a badge on a high shelf that no jump, even with a spear step, can reach is told', () => {
  const l = level([ground('floor', 0, 2000, 409)], [shelf('high', 400, 600, 100)], [bell, { id: 'badge-1', type: 'badge', x: 500, y: 100 }]);
  const w = B.checkLevel(l);
  assert.deepEqual(w.map(x => [x.id, x.severity, x.x, x.y]), [['unreachable:badge-1', 'warn', 500, 100]]);
  assert.match(w[0].text, /badge/i);
  // The same badge on a shelf a jump reaches is fine.
  const ok = level([ground('floor', 0, 2000, 409)], [shelf('low', 400, 600, 330)], [bell, { id: 'badge-1', type: 'badge', x: 500, y: 330 }]);
  assert.deepEqual(B.checkLevel(ok), []);
});

test('a badge that needs a spear step is an info, and only where a wall can hold the spear', () => {
  const env = R.envelope();
  const height = Math.round((env.rise + env.spear.rise) / 2);       // between a jump and a spear step
  assert.ok(height > env.rise + 5 && height < env.spear.rise - 5);
  const shelfY = 409 - height, badge = { id: 'badge-1', type: 'badge', x: 450, y: shelfY };
  const wall = block('wall', 600, 700, shelfY - 80, 380);
  const withWall = B.checkLevel(level([ground('floor', 0, 2000, 409), wall], [shelf('ledge', 400, 560, shelfY)], [bell, badge]));
  assert.deepEqual(withWall.map(x => [x.id, x.severity, x.x, x.y]), [['spear:badge-1', 'info', 450, shelfY]]);
  assert.match(withWall[0].text, /spear/i);
  const without = B.checkLevel(level([ground('floor', 0, 2000, 409)], [shelf('ledge', 400, 560, shelfY)], [bell, badge]));
  assert.deepEqual(without.map(x => x.id), ['unreachable:badge-1'], 'with no wall to stick a spear in, it is out of reach');
  // A wall too far away from the floor under the ledge does not help either.
  const far = B.checkLevel(level([ground('floor', 0, 300, 409), ground('far', 1500, 2000, 409), wall], [shelf('ledge', 400, 560, shelfY)], [bell, badge]));
  assert.ok(far.some(x => x.id === 'unreachable:badge-1'));
});

test('the check is pure: the level is not touched and the same level gives the same answer', () => {
  const l = level([ground('a', 0, 1000, 409), ground('b', 1600, 2500, 409)], [], [{ id: 'candle-2', type: 'candle', x: 500, y: 300, face: 1 }]);
  const before = JSON.stringify(l);
  const a = B.checkLevel(l), b = B.checkLevel(l);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(l), before);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a, 'plain data');
  // An envelope can be given instead of being simulated.
  const env = R.envelope(), shorter = arc => arc.map(q => ({ ...q, dx: q.dx - 250 }));
  const fake = { ...env, running: { ...env.running, arc: shorter(env.running.arc), edge: shorter(env.running.edge) } };
  assert.ok(B.checkLevel(level([ground('a', 0, 1000, 409), ground('b', 1100, 2500, 409)]), { envelope: fake }).some(x => x.id.startsWith('gap')));
});

test('one check of the crossing is fast', () => {
  R.envelope();
  const t0 = process.hrtime.bigint(), n = 20;
  for (let i = 0; i < n; i++) B.checkLevel(crossing);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / n;
  console.log('checkLevel of the crossing: ' + ms.toFixed(2) + ' ms');
  assert.ok(ms < 25, 'cheap enough to run after every edit: ' + ms);
});

test('a level of 150 surfaces gives the same answer as before the jump numbers were memoised, and is not slow', () => {
  // A deterministic scatter of shelves above a floor, with a badge on every 12th one. The expected lists were taken from
  // the check before it memoised the jump width per height difference and the wall test per surface.
  function sprawl(count, slots, step) {
    const l = structuredClone(crossing);
    [...l.platforms, ...l.shelves, l.watch.gallery, ...l.belfry.gallery, l.niche].forEach(p => { p.layer = 'back'; });
    delete l.niche.badge;
    l.belfry.bridge = { x1: 0, x2: 1, y: 409 };
    l.platforms.push(ground('floor', 0, 600, 409));
    let seed = 7;
    const r = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    l.shelves = l.shelves.filter(s => s.id === 'perch');
    for (let i = 0; i < count - 1; i++) {
      const x = Math.floor(r() * slots) * step;
      l.shelves.push(shelf('s' + i, x, x + 30 + Math.floor(r() * 40), Math.floor(60 + r() * 340)));
    }
    l.entities = [bell];
    for (let i = 0; i < 12; i++) { const s = l.shelves[i * 12 + 1]; l.entities.push({ id: 'b' + i, type: 'badge', x: s.x1 + 5, y: s.y }); }
    l.belfry.lantern = 'none'; l.start = { x: 100, y: 409 };
    return deepFreeze(l);
  }
  const summary = l => B.checkLevel(l).map(w => [w.id, w.severity, w.x, w.y]);
  const sparse = sprawl(150, 400, 20), dense = sprawl(150, 160, 25);
  assert.equal(game.compile(sparse).surfaces.length, 150, 'the floor and 149 shelves');
  assert.deepEqual(summary(sparse), [['unreachable:b0', 'warn', 4765, 244], ['unreachable:b4', 'warn', 5145, 370], ['unreachable:b7', 'warn', 7325, 358],
    ['unreachable:b2', 'warn', 7445, 223], ['unreachable:b10', 'warn', 7585, 119], ['unreachable:b11', 'warn', 7645, 292]]);
  assert.deepEqual(summary(dense), []);
  const t0 = process.hrtime.bigint();
  B.checkLevel(sparse);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log('checkLevel of 150 surfaces: ' + ms.toFixed(1) + ' ms');
  assert.ok(ms < 2000, 'it completes');
});

test('a lantern that names a span it cannot light from is told', () => {
  assert.ok(!B.checkLevel(crossing).some(w => w.id.startsWith('unlit:')), 'the crossing is fine');
  // A span shorter than the lantern's place leaves a lantern that cannot light.
  const cut = B.resizePart(crossing, 'raised-span', { width: 100 }).level;
  const w = B.checkLevel(cut).find(x => x.id === 'unlit:lantern-raised');
  assert.deepEqual([w.severity, w.x, w.y], ['warn', 795, 379]);
  assert.match(w.text, /lantern/i);
  // A lantern at another height than its span, or one whose span is gone.
  const higher = structuredClone(crossing); higher.entities.find(e => e.id === 'lantern-raised').y = 300;
  assert.ok(B.checkLevel(higher).some(x => x.id === 'unlit:lantern-raised'));
  const nameless = structuredClone(crossing); nameless.entities.find(e => e.id === 'lantern-raised').span = 'missing';
  assert.ok(B.checkLevel(nameless).some(x => x.id === 'unlit:lantern-raised'));
  // A moved lantern follows its stone, so it is never told for the move itself.
  const moved = B.movePart(crossing, 'lantern-raised', 800, 30).level;
  assert.ok(!B.checkLevel(moved).some(x => x.id.startsWith('unlit:')));
});

test('checkLevel passes a card check severity on and lists an info after all warnings', () => {
  const noisy = { ...globalThis.VesperMonsters.candle, id: 'noisy', check: (l, e) => [{ code: 'hint', entity: e.id, x: 10, y: 10, message: 'Only a hint.', severity: 'info' }] };
  const before = globalThis.VesperMonsters;
  globalThis.VesperMonsters = Object.freeze({ ...before, noisy });
  try {
    const l = level([ground('floor', 0, 2000, 409)], [], [{ id: 'n1', type: 'noisy', x: 5, y: 409, face: 1 }]);
    const found = B.checkLevel(l);
    const hint = found.find(w => w.id === 'hint:n1');
    assert.equal(hint.severity, 'info');
    assert.ok(found.some(w => w.severity === 'warn'), 'there is also a warning (no bell)');
    assert.equal(found.at(-1).id, 'hint:n1', 'the info comes after every warning');
  } finally { globalThis.VesperMonsters = before; }
});

// ---- a ledge that nothing reaches ----
const ledgeIds = warnings => warnings.filter(w => w.id.startsWith('unreachable-ledge')).map(w => w.id);
test('a ledge 500 px above everything is reported, once, where it hangs', () => {
  const l = level([ground('floor', 0, 2000, 409)], [shelf('float', 800, 960, -91)]);
  const w = B.checkLevel(l);
  assert.deepEqual(w.map(x => [x.severity, x.x, x.y]), [['warn', 880, -91]]);
  assert.match(w[0].id, /^unreachable-ledge:/);
  assert.match(w[0].text, /^This ledge cannot be reached/);
  assert.equal(new Set(w.map(x => x.id)).size, 1);
  // The same on a ground part and on a block, and a ledge far below the floor line of the base stage is a ledge too.
  assert.equal(ledgeIds(B.checkLevel(level([ground('floor', 0, 2000, 409), ground('float', 800, 960, -600)]))).length, 1);
  assert.equal(ledgeIds(B.checkLevel(level([ground('floor', 0, 2000, 409), block('float', 800, 960, -300, -200)]))).length, 1);
  // Plain data and stable: the same level gives the same id after an unrelated edit elsewhere.
  const again = B.checkLevel(level([ground('floor', 0, 2000, 409), ground('far', 1900, 2000, 409)], [shelf('float', 800, 960, -91)]));
  assert.deepEqual(ledgeIds(again), ledgeIds(w));
});

test('a stair of reachable ledges is not reported, however high it climbs', () => {
  const env = R.envelope(), step = Math.floor(env.rise * 0.7 / 10) * 10;
  assert.ok(step >= 40, 'a usable step height: ' + step);
  const stair = [];
  for (let i = 0; i < 14; i++) stair.push(shelf('step-' + i, 300 + i * 120, 300 + i * 120 + 100, 409 - (i + 1) * step));
  assert.ok(stair.at(-1).y < -100, 'it climbs above the base stage');
  assert.deepEqual(ledgeIds(B.checkLevel(level([ground('floor', 0, 3000, 409)], stair))), []);
  // Take the third step away and everything above it is still reached from the one before it (a gap of one step is fine) ...
  assert.deepEqual(ledgeIds(B.checkLevel(level([ground('floor', 0, 3000, 409)], stair.filter(s => s.id !== 'step-2')))), []);
  // ... but a step moved 500 px up is on its own.
  const lifted = stair.map(s => s.id === 'step-5' ? { ...s, y: s.y - 500 } : s);
  assert.deepEqual(ledgeIds(B.checkLevel(level([ground('floor', 0, 3000, 409)], lifted))).length >= 1, true);
});

test('the stone the courier starts on is never reported, nor a level of one stone, nor a level that has none under the start', () => {
  assert.deepEqual(ledgeIds(B.checkLevel(level([ground('floor', 0, 2000, 409)]))), []);
  // He starts on a tower no jump from the floor reaches, but he is on it: it is not a ledge. The floor is below it, so he can drop to it.
  const tower = level([ground('floor', 0, 2000, 409), ground('tower', 100, 500, -400)]);
  assert.deepEqual(ledgeIds(B.checkLevel({ ...tower, start: { x: 300, y: -400 } })), []);
  const nothing = B.checkLevel({ ...level([ground('floor', 0, 2000, 409)]), start: { x: 5000, y: 409 } });
  assert.deepEqual(ledgeIds(nothing), [], 'with no stone under the start there is nothing to judge by');
});

test('a ceiling is not a ledge, a board that high is, and the two sides of a gap that is too wide are told by the gap only', () => {
  // A block whose underside hangs 133 px over the floor (the bats\' lintel), with its top out of any jump's reach.
  const ceiling = level([ground('floor', 0, 2000, 409), block('lintel', 800, 1100, 250, 276)]);
  assert.deepEqual(ledgeIds(B.checkLevel(ceiling)), []);
  // The same stone with nothing under it within 240 px is a floating block.
  assert.equal(ledgeIds(B.checkLevel(level([ground('floor', 0, 2000, 409), block('lintel', 800, 1100, -100, -74)]))).length, 1);
  // A board 200 px above the floor, too high to jump to, is a ledge; it is a board, not a ceiling.
  assert.equal(ledgeIds(B.checkLevel(level([ground('floor', 0, 2000, 409)], [shelf('board', 800, 960, 209)]))).length, 1);
  const wide = B.checkLevel(level([ground('a', 0, 1000, 409), ground('b', 1600, 2500, 409)]));
  assert.deepEqual(wide.map(x => x.id.split(':')[0]), ['gap']);
});

test('a ledge only a spear step reaches is not reported where a wall can hold the spear, and is where none can', () => {
  const env = R.envelope(), height = Math.round((env.rise + env.spear.rise) / 2), shelfY = 409 - height;
  const wall = block('wall', 600, 700, shelfY - 80, 380);
  assert.deepEqual(ledgeIds(B.checkLevel(level([ground('floor', 0, 2000, 409), wall], [shelf('ledge', 400, 560, shelfY)]))), []);
  assert.equal(ledgeIds(B.checkLevel(level([ground('floor', 0, 2000, 409)], [shelf('ledge', 400, 560, shelfY)]))).length, 1);
});

test('a ledge with an unreachable badge on it is told once, by the badge', () => {
  const l = level([ground('floor', 0, 2000, 409)], [shelf('high', 400, 600, 100)], [bell, { id: 'badge-1', type: 'badge', x: 500, y: 100 }]);
  assert.deepEqual(B.checkLevel(l).map(x => x.id), ['unreachable:badge-1']);
});

test('the shipped levels have no unreachable ledge', () => {
  for (const [name, l] of Object.entries({ crossing, yard: globalThis.VesperLevels.practiceYard, monsters: globalThis.VesperLevels.monsterYard, beetle: globalThis.VesperLevels.beetleRoad })) {
    assert.deepEqual(ledgeIds(B.checkLevel(l)), [], name);
  }
});
