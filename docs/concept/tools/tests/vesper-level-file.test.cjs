// The level file module: write and read a level file, refuse a damaged or hostile one, and keep data in storage that may be missing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
for (const file of ['scene.js', 'scenery.js', 'cast.js', 'action.js', 'level-data.js', 'monsters.js', 'play.js', 'play-art.js', 'level-file.js']) {
  require('../../demos/vesper-lines/' + file);
}
const File = globalThis.VesperLevelFile;
const levels = globalThis.VesperLevels;
const builtIn = { crossing: levels.crossing, 'practice-yard': levels.practiceYard, 'monster-yard': levels.monsterYard };

const clone = value => structuredClone(value);
const fileOf = (patch = () => {}, level = levels.practiceYard) => {
  const data = JSON.parse(File.toFile({ name: 'Test level', level }));
  patch(data);
  return JSON.stringify(data);
};
const refused = (text, fragment) => {
  const r = File.parse(text);
  assert.equal(r.ok, false, 'refused: ' + fragment);
  assert.equal(typeof r.error, 'string');
  assert.match(r.error, fragment);
  assert.ok(r.error.length > 20, 'a sentence, not a code');
  return r;
};
const stampOf = () => ({ id: 'my-stair', label: 'My stair', explain: 'Two steps.', width: 200, height: 80, base: 80,
  parts: [{ kind: 'ground', layer: 'path', x1: 0, x2: 100, y: 80 }, { kind: 'ground', layer: 'path', x1: 100, x2: 200, y: 40 }],
  entities: [{ type: 'candle', x: 150, y: 40, face: -1 }] });

test('the module is frozen and names its limits', () => {
  assert.ok(Object.isFrozen(File));
  assert.equal(File.version, 1);
  assert.equal(File.maxBytes, 2 * 1024 * 1024);
  assert.equal(File.keys.autosave, 'vesper-builder-autosave');
  assert.equal(File.keys.formations, 'vesper-builder-formations');
});

test('every built-in level survives toFile and parse unchanged', () => {
  for (const [name, level] of Object.entries(builtIn)) {
    const text = File.toFile({ name, level });
    assert.equal(JSON.parse(text).format, 'vesper-level');
    assert.ok(text.includes('\n  "level"'), '2-space indent');
    const r = File.parse(text);
    assert.equal(r.ok, true, name + ': ' + r.error);
    assert.equal(r.name, name);
    assert.deepEqual(r.level, level, name);
    assert.deepEqual(r.notes, []);
    assert.deepEqual(r.formations, {});
    assert.deepEqual(r.stamps, {});
  }
});

test('formations and stamps travel in the file', () => {
  const formations = { ...globalThis.VesperFormations, 'saved-1': { id: 'saved-1', label: 'My pair', explain: '', members: [{ card: 'moth', dx: -10, dy: 0, face: 1 }, { card: 'moth', dx: 10, dy: 0, delay: 12, face: -1 }] } };
  const stamps = { 'my-stair': stampOf() };
  const r = File.parse(File.toFile({ name: 'With extras', level: levels.practiceYard, formations, stamps }));
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.formations, JSON.parse(JSON.stringify(formations)));
  assert.deepEqual(r.stamps, stamps);
  assert.deepEqual(r.notes, []);
});

test('a name with other characters is written cleaned, so the file opens again', () => {
  const r = File.parse(File.toFile({ name: "Level <b>one</b>!", level: levels.practiceYard }));
  assert.equal(r.ok, true, r.error);
  assert.match(r.name, /^[A-Za-z0-9 _-]+$/);
  assert.equal(File.cleanName('A<b>', 'x'), 'A-b-');
  assert.equal(File.cleanName('', 'Level'), 'Level');
  assert.equal(File.parse(File.toFile({ name: '', level: levels.practiceYard })).name, 'Level');
});

// ---- Review focus 1: a damaged or hostile file ----
test('a file that is not JSON, or not an object, is refused', () => {
  for (const text of ['', 'hello', '{"format":', 'NaN', '{"x1":NaN}', '[]', '5', 'null', '"text"']) refused(text, /not a level|not a Vesper level/);
  for (const nothing of [undefined, null, 5, {}, ['a']]) assert.equal(File.parse(nothing).ok, false);
});

test('JSON of the wrong format is refused', () => {
  refused(fileOf(d => { d.format = 'something-else'; }), /not a Vesper level file/);
  refused(fileOf(d => { delete d.format; }), /not a Vesper level file/);
  refused(JSON.stringify({ level: levels.practiceYard }), /not a Vesper level file/);
});

test('a newer or unusable version is refused with a sentence that says why', () => {
  refused(fileOf(d => { d.version = 2; }), /newer version/);
  refused(fileOf(d => { d.version = 99; }), /newer version/);
  for (const bad of [0, -1, 1.5, '1', null]) refused(fileOf(d => { d.version = bad; }), /version number/);
  refused(fileOf(d => { delete d.version; }), /version number/);
});

test('a file over 2 MB is refused before it is parsed', () => {
  refused('x'.repeat(3 * 1024 * 1024), /larger than 2 MB/);
  const ok = fileOf();
  assert.equal(File.parse(ok).ok, true);
  const padded = ok.slice(0, -1) + ' '.repeat(2 * 1024 * 1024) + '}';
  refused(padded, /larger than 2 MB/);
  // Multi-byte text counts in bytes, not characters.
  refused('é'.repeat(1.2 * 1024 * 1024), /larger than 2 MB/);
});

test('a number that is missing, null, a string or beyond range is refused', () => {
  refused(fileOf(d => { d.level.platforms[0].x1 = '5'; }), /platforms\[0\]\.x1 must be a number/);
  refused(fileOf(d => { d.level.platforms[0].y = null; }), /platforms\[0\]\.y must be a number/); // what JSON.stringify makes of NaN
  refused(fileOf(d => { delete d.level.platforms[1].x2; }), /platforms\[1\]\.x2/);
  refused(fileOf(d => { d.level.entities[0].x = [1]; }), /entities\[0\]\.x/);
  refused(fileOf(d => { d.level.width = true; }), /width/);
  refused(fileOf(d => { d.level.start.y = {}; }), /start\.y/);
  refused(fileOf(d => { d.level.fallY = 1e7; }), /fallY/);
  // 1e999 is valid JSON and reads as Infinity.
  const text = fileOf().replace('"fallY":630', '"fallY":1e999');
  assert.ok(text.includes('1e999'));
  refused(text, /fallY/);
  refused(fileOf(d => { d.level.entities[0].delay = 1.5; }), /delay|whole number/);
});

test('a part that does not start left of its end is refused', () => {
  refused(fileOf(d => { const p = d.level.platforms[0]; p.x1 = p.x2; }), /start left of where it ends/);
  refused(fileOf(d => { const p = d.level.platforms[0]; [p.x1, p.x2] = [p.x2, p.x1]; }), /start left of where it ends/);
  refused(fileOf(d => { d.level.shelves[0].x1 = d.level.shelves[0].x2 + 1; }), /shelves\[0\]/);
  const block = d => d.level.platforms.find(p => p.kind === 'block');
  refused(fileOf(d => { block(d).bottom = block(d).y; }), /end below/);
});

test('a part outside the world, of an unknown kind or layer, or in the wrong list is refused', () => {
  refused(fileOf(d => { d.level.platforms[0].x2 = d.level.width + 1; }), /platforms\[0\]\.x2 must be a number between/);
  refused(fileOf(d => { d.level.platforms[0].x1 = -1; }), /platforms\[0\]\.x1/);
  for (const kind of ['wall', 'constructor', 'toString', 'hasOwnProperty', '', 7]) refused(fileOf(d => { d.level.platforms[0].kind = kind; }), /unknown kind/);
  for (const layer of ['middle', 'constructor', 'toString', '', 5]) refused(fileOf(d => { d.level.platforms[0].layer = layer; }), /unknown layer/);
  refused(fileOf(d => { d.level.platforms[0].kind = 'shelf'; }), /is a shelf/);
  refused(fileOf(d => { d.level.shelves[0].kind = 'ground'; }), /not a shelf/);
});

test('duplicate ids are refused, whether two parts, a part and a monster, or a feature part', () => {
  refused(fileOf(d => { d.level.platforms[1].id = d.level.platforms[0].id; }), /used twice/);
  refused(fileOf(d => { d.level.entities[0].id = d.level.platforms[0].id; }), /used twice/);
  refused(fileOf(d => { d.level.entities[1].id = d.level.entities[0].id; }), /used twice/);
  refused(fileOf(d => { d.level.platforms[0].id = 'perch'; }, levels.crossing), /used twice/);
  refused(fileOf(d => { d.level.entities[0].id = 'niche-badge'; }, levels.crossing), /used twice/);
  refused(fileOf(d => { delete d.level.platforms[0].id; }), /id must be/);
});

test('a key named __proto__, constructor or prototype is refused at any depth', () => {
  const put = (target, key) => Object.defineProperty(target, key, { value: { polluted: true }, enumerable: true, configurable: true, writable: true });
  const spots = {
    top: d => d, level: d => d.level, part: d => d.level.platforms[0], entity: d => d.level.entities[0], start: d => d.level.start,
    formations: d => { d.formations = { x: {} }; return d.formations.x; }, deep: d => { d.level.entities[0].extra = { a: [{ b: {} }] }; return d.level.entities[0].extra.a[0].b; },
  };
  for (const key of ['__proto__', 'constructor', 'prototype']) for (const [where, get] of Object.entries(spots)) {
    const data = JSON.parse(File.toFile({ name: 'x', level: levels.practiceYard }));
    put(get(data), key);
    const text = JSON.stringify(data);
    assert.ok(text.includes('"' + key + '"'), where);
    refused(text, /not allowed/);
  }
  const raw = fileOf().replace('"format"', '"__proto__": {"polluted": true}, "format"');
  refused(raw, /"__proto__".*not allowed/);
  assert.equal({}.polluted, undefined, 'nothing leaked into Object.prototype');
});

test('too deep a nesting is refused', () => {
  let nest = {};
  const top = nest;
  for (let i = 0; i < 60; i++) nest = nest.a = {};
  refused(fileOf(d => { d.level.extra = top; }), /nested too deeply/);
});

test('an unknown entity type is left out with a note, a known one stays', () => {
  const r = File.parse(fileOf(d => {
    d.level.entities.push({ id: 'ghost-1', type: 'ghost', x: 100, y: 409 }, { id: 'ghost-2', type: 'ghost', x: 200, y: 409 },
      { id: 'odd', type: 'constructor', x: 1, y: 1 }, { id: 'odd-2', type: 7, x: 1, y: 1 });
  }));
  assert.equal(r.ok, true, r.error);
  assert.equal(r.level.entities.length, levels.practiceYard.entities.length);
  assert.ok(!r.level.entities.some(e => ['ghost', 'constructor'].includes(e.type)));
  assert.equal(r.notes.length, 3);
  assert.ok(r.notes.some(n => /2 items of the unknown type "ghost"/.test(n)), r.notes.join(' | '));
  assert.ok(r.notes.some(n => /unknown type "constructor"/.test(n)));
  assert.ok(r.notes.some(n => /unknown type "\?"/.test(n)), 'a type that is not a plain word is reported without echoing it');
  // A dropped entity claims no id, so reusing a real id for a ghost is not a duplicate.
  assert.equal(File.parse(fileOf(d => { d.level.entities.push({ id: 'candle-1', type: 'ghost', x: 1, y: 1 }); })).ok, true);
});

test('an entity without a usable id or position is refused', () => {
  refused(fileOf(d => { delete d.level.entities[0].id; }), /id must be/);
  refused(fileOf(d => { d.level.entities[0].id = '<img src=x onerror=alert(1)>'; }), /id must be/);
  refused(fileOf(d => { d.level.entities[0].id = 'x'.repeat(61); }), /id must be/);
  refused(fileOf(d => { d.level.entities[0].y = 'high'; }), /entities\[0\]\.y/);
  refused(fileOf(d => { d.level.entities = {}; }), /entities must be a list/);
  refused(fileOf(d => { d.level.entities[0] = 'candle'; }), /entities\[0\]/);
});

test('every string that names a table entry must be an own key of that table', () => {
  const lantern = d => d.level.entities.find(e => e.type === 'lantern');
  for (const look of ['toString', 'constructor', 'pilgrim']) refused(fileOf(d => { lantern(d).look = look; }), /unknown look/);
  refused(fileOf(d => { d.level.entities.find(e => e.type === 'badge').look = 'bell'; }), /unknown look/);
  refused(fileOf(d => { d.level.entities[0].face = 2; }), /face/);
  refused(fileOf(d => { lantern(d).span = '../etc'; }), /span/);
  refused(fileOf(d => { d.level.entities.find(e => e.group).group = '<x>'; }), /group/);
  refused(fileOf(d => { d.level.id = '<script>'; }), /id must be/);
  refused(fileOf(d => { d.name = '<script>alert(1)</script>'; }), /name must be/);
  refused(fileOf(d => { d.name = 7; }), /name must be/);
});

test('unknown fields are dropped from parts, entities and the level', () => {
  const r = File.parse(fileOf(d => {
    d.level.hacked = { run: 'code' }; d.level.platforms[0].onclick = 'alert(1)'; d.level.entities[0].script = 'x'; d.level.shelves[0].bottom = 400;
  }));
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.level, levels.practiceYard);
});

test('size limits: the width, the number of parts, entities, formations and stamps', () => {
  refused(fileOf(d => { d.level.width = 60001; }), /width/);
  assert.equal(File.parse(fileOf(d => { d.level.width = 60000; })).ok, true);
  const many = (d, n) => { for (let i = 0; i < n; i++) d.level.platforms.push({ id: 'p' + i, kind: 'ground', layer: 'back', x1: 0, x2: 10, y: 300 }); };
  const base = levels.practiceYard.platforms.length + levels.practiceYard.shelves.length;
  assert.equal(File.parse(fileOf(d => many(d, 2000 - base))).ok, true);
  refused(fileOf(d => many(d, 2001 - base)), /more than 2000/);
  const entities = (d, n) => { for (let i = 0; i < n; i++) d.level.entities.push({ id: 'e' + i, type: 'ring', x: 10, y: 10 }); };
  refused(fileOf(d => entities(d, 1001)), /entities has more than 1000/);
  const formation = i => ({ id: 'f' + i, label: 'F' + i, members: [{ card: 'moth', dx: 0, dy: 0 }] });
  const crowd = (n, make) => Object.fromEntries(Array.from({ length: n }, (_, i) => [make(i).id, make(i)]));
  assert.equal(File.parse(fileOf(d => { d.formations = crowd(100, formation); })).ok, true);
  refused(fileOf(d => { d.formations = crowd(101, formation); }), /more than 100 formations/);
  const stamp = i => ({ ...stampOf(), id: 's' + i });
  assert.equal(File.parse(fileOf(d => { d.stamps = crowd(100, stamp); })).ok, true);
  refused(fileOf(d => { d.stamps = crowd(101, stamp); }), /more than 100 stamps/);
  refused(fileOf(d => { d.formations = []; }), /formations in this file are not a list/);
  refused(fileOf(d => { d.stamps = 'none'; }), /stamps in this file are not a list/);
});

test('the typed set pieces of the crossing must have exactly the built-in shape', () => {
  const crossing = levels.crossing;
  const r = File.parse(fileOf(() => {}, crossing));
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.level, crossing);
  refused(fileOf(d => { d.level.roost.extra = 1; }, crossing), /roost/);
  refused(fileOf(d => { delete d.level.roost.wakeTicks; }, crossing), /roost/);
  refused(fileOf(d => { d.level.roost.perch = 'other'; }, crossing), /roost.perch/);
  refused(fileOf(d => { d.level.roost.triggerX = 'x'; }, crossing), /roost.triggerX/);
  refused(fileOf(d => { d.level.belfry.lantern = 'elsewhere'; }, crossing), /belfry.lantern/);
  refused(fileOf(d => { d.level.belfry.bridge = [1, 2]; }, crossing), /belfry.bridge/);
  refused(fileOf(d => { d.level.belfry.gallery.pop(); }, crossing), /belfry.gallery/);
  refused(fileOf(d => { d.level.belfry.gallery[0].id = 'renamed'; }, crossing), /belfry.gallery\[0\]/);
  refused(fileOf(d => { d.level.watch.gallery.kind = 'ground'; }, crossing), /watch.gallery/);
  refused(fileOf(d => { d.level.watch.chime.x = Infinity; }, crossing), /watch.chime.x/);
  refused(fileOf(d => { d.level.niche.badge.type = 'candle'; }, crossing), /niche.badge/);
  refused(fileOf(d => { d.level.niche.run = 'code'; }, crossing), /niche/);
  refused(fileOf(d => { d.level.niche = 5; }, crossing), /niche/);
  // A set piece the built-in crossing does not know is refused, not carried along.
  refused(fileOf(d => { d.level.roost = { perch: 'perch' }; }), /roost/);
  // Moved and resized set pieces are fine, so are recoloured ones.
  assert.equal(File.parse(fileOf(d => { d.level.niche.x1 += 10; d.level.niche.x2 += 10; d.level.niche.layer = 'back'; d.level.belfry.bridge.x1 += 5; }, crossing)).ok, true);
});

// ---- the trial run ----
test('a level that makes the simulation throw is refused', () => {
  // The roost needs its span and its perch; without them compile throws.
  refused(fileOf(d => { d.level.platforms = d.level.platforms.filter(p => p.id !== 'toad-span'); }, levels.crossing), /could not be played/);
  refused(fileOf(d => { d.level.shelves = d.level.shelves.filter(p => p.id !== 'perch'); }, levels.crossing), /could not be played/);
});

test('a level whose step throws, breaks the courier or fails to draw is refused', () => {
  const text = fileOf();
  const game = globalThis.VesperPlay, scene = globalThis.VesperScene;
  try {
    globalThis.VesperPlay = { ...game, step: () => { throw new Error('boom'); } };
    refused(text, /could not be played/);
    globalThis.VesperPlay = { ...game, step: (s, input) => { game.step(s, input); s.player.x = NaN; } };
    refused(text, /breaks the courier/);
    globalThis.VesperPlay = { ...game, step: (s, input) => { game.step(s, input); s.player.vy = Infinity; } };
    refused(text, /breaks the courier/);
    globalThis.VesperPlay = game;
    globalThis.VesperScene = { ...scene, render: () => { throw new TypeError('no art'); } };
    refused(text, /could not be played/);
  } finally { globalThis.VesperPlay = game; globalThis.VesperScene = scene; }
  assert.equal(File.parse(text).ok, true, 'and the page works again afterwards');
});

test('the trial runs on a copy: the returned level is not touched by it', () => {
  const r = File.parse(fileOf(() => {}, levels.monsterYard));
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.level, levels.monsterYard);
});

test('checkLevel checks an object the same way and returns a clean copy', () => {
  for (const level of Object.values(builtIn)) {
    const r = File.checkLevel(level);
    assert.equal(r.ok, true, r.error);
    assert.deepEqual(r.level, level);
    assert.notEqual(r.level, level);
    assert.deepEqual(r.notes, []);
  }
  const dirty = clone(levels.practiceYard);
  dirty.platforms[0].x1 = 'NaN'; assert.match(File.checkLevel(dirty).error, /x1/);
  const ghost = clone(levels.practiceYard); ghost.entities.push({ id: 'g', type: 'ghost', x: 1, y: 1 });
  const g = File.checkLevel(ghost);
  assert.equal(g.ok, true); assert.equal(g.notes.length, 1);
  const proto = JSON.parse('{"__proto__": {"x": 1}}');
  assert.equal(File.checkLevel(Object.assign(clone(levels.practiceYard), proto, { constructor: 1 })).ok, false);
  for (const nothing of [undefined, null, 5, 'level', []]) assert.equal(File.checkLevel(nothing).ok, false);
});

// ---- formations and stamps inside a file ----
test('a damaged formation or stamp is skipped with a note and the level still opens', () => {
  const r = File.parse(fileOf(d => {
    d.formations = {
      good: { id: 'good', label: 'Good one', members: [{ card: 'candle', dx: 0, dy: 0, face: 1 }] },
      empty: { id: 'empty', label: 'Empty', members: [] },
      wrongId: { id: 'other', label: 'Mismatch', members: [{ card: 'moth', dx: 0, dy: 0 }] },
      unknownCard: { id: 'unknownCard', label: 'Unknown', members: [{ card: 'ghost', dx: 0, dy: 0 }] },
      nan: { id: 'nan', label: 'Not a number', members: [{ card: 'moth', dx: null, dy: 0 }] },
      html: { id: 'html', label: '<b>x</b>', members: [{ card: 'moth', dx: 0, dy: 0 }] },
      notObject: 7,
    };
  }));
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(Object.keys(r.formations), ['good']);
  assert.ok(r.notes.some(n => /6 saved formations were left out/.test(n)), r.notes.join(' | '));
});

test('a stamp whose clip is not valid is skipped with a note; a good one is kept', () => {
  const bad = (id, patch) => { const s = stampOf(); s.id = id; patch(s); return s; };
  const r = File.parse(fileOf(d => {
    d.stamps = {
      'my-stair': stampOf(),
      flat: bad('flat', s => { s.parts[0].x2 = s.parts[0].x1; }),
      far: bad('far', s => { s.parts[0].x2 = s.width + 1; }),
      ugly: bad('ugly', s => { s.parts[0].kind = 'constructor'; }),
      huge: bad('huge', s => { s.width = 1e9; }),
      lonely: bad('lonely', s => { delete s.parts; }),
      renamed: bad('other-id', () => {}),
    };
  }));
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(Object.keys(r.stamps), ['my-stair']);
  assert.ok(r.notes.some(n => /6 saved stamps were left out/.test(n)), r.notes.join(' | '));
  // An unknown entity inside a good clip is left out with a note, the clip stays.
  const g = File.parse(fileOf(d => { const s = stampOf(); s.entities.push({ type: 'ghost', x: 1, y: 1 }); d.stamps = { 'my-stair': s }; }));
  assert.equal(g.ok, true);
  assert.equal(g.stamps['my-stair'].entities.length, 1);
  assert.equal(g.notes.length, 1);
});

test('checkClip: a clip is checked like the parts of a level', () => {
  const ok = File.checkClip(stampOf());
  assert.equal(ok.ok, true, ok.error);
  assert.equal(ok.clip.parts.length, 2);
  assert.equal(File.checkClip({ width: 10, height: 10, parts: [{ kind: 'ground', x1: 5, x2: 5, y: 1 }], entities: [] }).ok, false);
  assert.equal(File.checkClip({ width: 10, height: 10, parts: [{ id: 'a', kind: 'ground', x1: 0, x2: 5, y: 1 }, { id: 'b', kind: 'ground', x1: 0, x2: 5, y: 1 }], entities: [] }).ok, true, 'clip ids are not required to be unique');
  assert.equal(File.checkClip(JSON.parse('{"width":10,"height":10,"parts":[],"entities":[],"__proto__":{"a":1}}')).ok, false);
  assert.equal(File.checkClip(null).ok, false);
});

// ---- storage ----
const fakeStorage = (data = {}, behave = {}) => ({
  data,
  getItem(key) { if (behave.get) throw new Error('blocked'); return Object.hasOwn(data, key) ? data[key] : null; },
  setItem(key, value) { if (behave.set) throw new Error('QuotaExceededError'); data[key] = String(value); },
  removeItem(key) { delete data[key]; },
});

test('store reads and writes JSON under a key and leaves no probe behind', () => {
  const backing = fakeStorage();
  const s = File.store(backing);
  assert.equal(s.available, true);
  assert.deepEqual(backing.data, {}, 'the probe key is removed');
  assert.equal(s.read('vesper-builder-autosave'), null, 'nothing saved yet');
  assert.equal(s.write('vesper-builder-autosave', { crossing: { a: 1 } }), true);
  assert.deepEqual(JSON.parse(backing.data['vesper-builder-autosave']), { crossing: { a: 1 } });
  assert.deepEqual(s.read('vesper-builder-autosave'), { crossing: { a: 1 } });
  assert.ok(Object.isFrozen(s));
});

test('store with a storage that throws on write: reads work, writes say false, nothing throws', () => {
  const backing = fakeStorage({ k: '{"a":1}' }, { set: true });
  const s = File.store(backing);
  assert.equal(s.available, false, 'the probe write failed');
  assert.deepEqual(s.read('k'), { a: 1 });
  assert.equal(s.write('k', { a: 2 }), false);
  assert.equal(backing.data.k, '{"a":1}');
});

test('store with a storage that throws on read, or damaged or odd values: read gives null', () => {
  assert.equal(File.store(fakeStorage({}, { get: true })).read('k'), null);
  for (const raw of ['{nope', '', 'null', '7', '"text"', '[1,2]', 'true', '{"__proto__":{"x":1}}', '{"a":{"constructor":{}}}']) {
    assert.equal(File.store(fakeStorage({ k: raw })).read('k'), null, raw);
  }
  assert.deepEqual(File.store(fakeStorage({ k: ' {"fine": true} ' })).read('k'), { fine: true });
});

test('store status tells missing, ok, damaged and unreadable apart', () => {
  const s = File.store(fakeStorage({ good: '{"a":1}', bad: '{nope', list: '[1]' }));
  assert.deepEqual(['nothing', 'good', 'bad', 'list'].map(k => s.status(k)), ['missing', 'ok', 'damaged', 'damaged']);
  assert.equal(File.store(fakeStorage({}, { get: true })).status('k'), 'unreadable');
  for (const nothing of [undefined, null, {}]) assert.equal(File.store(nothing).status('k'), 'unreadable');
});

test('store without a storage: unavailable, empty, and nothing throws', () => {
  for (const nothing of [undefined, null, 0, 'x']) {
    const s = File.store(nothing);
    assert.equal(s.available, false);
    assert.equal(s.read('k'), null);
    assert.equal(s.write('k', { a: 1 }), false);
  }
  const noMethods = File.store({});
  assert.equal(noMethods.available, false);
  assert.equal(noMethods.read('k'), null);
  assert.equal(noMethods.write('k', {}), false);
});

test('store write refuses what JSON cannot hold, without throwing', () => {
  const s = File.store(fakeStorage());
  assert.equal(s.write('k', undefined), false);
  const loop = {}; loop.self = loop;
  assert.equal(s.write('k', loop), false);
  assert.equal(s.write('k', () => {}), false);
});

// ---- the built-in stamps ----
test('the built-in stamps are frozen clips with a name, an explanation and a base line, and pass checkClip as they are', () => {
  const stamps = levels.stamps;
  assert.ok(Object.isFrozen(stamps));
  assert.deepEqual(Object.keys(stamps), ['stair', 'shelf-ladder', 'drop-gap']);
  for (const [id, s] of Object.entries(stamps)) {
    assert.ok(Object.isFrozen(s) && Object.isFrozen(s.parts), id + ' is frozen');
    assert.equal(s.id, id);
    assert.ok(typeof s.label === 'string' && s.label.length > 0 && s.label.length <= 60);
    assert.ok(typeof s.explain === 'string' && s.explain.length > 0 && s.explain.length <= 300);
    assert.ok(Number.isFinite(s.base), id + ' names its base line');
    const checked = File.checkClip(s);
    assert.equal(checked.ok, true, id + ': ' + checked.error);
    assert.deepEqual(checked.clip, { width: s.width, height: s.height, base: s.base, parts: s.parts, entities: s.entities }, id + ' is already what the check keeps');
    assert.equal(File.parse(File.toFile({ name: 'x', level: levels.practiceYard, stamps: { [id]: s } })).stamps[id].label, s.label, id + ' travels in a file');
  }
});

// ---- the height of a level: `top` ----
// What play.js does with `top` is not checked there (its shot cull accepts NaN, a string or a positive value), so nothing
// of that kind may come in through a file, an import or a stored level.
test('top: a file without it parses to a level whose topOf is 0, and a built-in level writes none', () => {
  const r = File.parse(fileOf());
  assert.equal(r.ok, true, r.error);
  assert.equal('top' in r.level, false);
  assert.equal(globalThis.VesperPlay.topOf(r.level), 0);
  assert.equal(File.toFile({ name: 'x', level: levels.crossing }).includes('"top"'), false);
});

test('top: a number from -2240 to 0 is kept, 0 is the same as none, version stays 1', () => {
  for (const top of [-280, -1120, -2240]) {
    const text = fileOf(d => { d.level.top = top; });
    assert.equal(JSON.parse(text).version, 1);
    const r = File.parse(text);
    assert.equal(r.ok, true, top + ': ' + r.error);
    assert.equal(r.level.top, top);
    assert.equal(globalThis.VesperPlay.topOf(r.level), top);
    assert.equal(File.parse(File.toFile({ name: 'again', level: r.level })).level.top, top, 'and it writes and reads again');
  }
  for (const zero of [0, -0]) assert.equal('top' in File.parse(fileOf(d => { d.level.top = zero; })).level, false, 'a top of ' + Object.is(zero, -0) + ' is no top');
  assert.equal(File.version, 1);
});

test('top: -5000, a positive number, NaN-like and non-numbers are refused with a sentence', () => {
  for (const top of [-5000, -2240.5, -2241, 1, 100, null, '-100', '', true, [], {}, 'NaN']) {
    refused(fileOf(d => { d.level.top = top; }), /top must be a number between -2240 and 0/);
  }
  // JSON cannot hold NaN or Infinity (they become null in a file); a level object can, and the check sees it.
  for (const top of [NaN, Infinity, -Infinity, 1e9]) {
    const r = File.checkLevel({ ...clone(levels.practiceYard), top });
    assert.equal(r.ok, false, String(top));
    assert.match(r.error, /top must be a number between -2240 and 0/);
  }
});

test('top: checkLevel (storage, My levels, the autosave) keeps a good one and refuses a bad one', () => {
  const good = File.checkLevel({ ...clone(levels.practiceYard), top: -560 });
  assert.equal(good.ok, true, good.error);
  assert.equal(good.level.top, -560);
  assert.equal(File.checkLevel({ ...clone(levels.practiceYard), top: 280 }).ok, false);
  assert.equal(File.limits.top, -2240);
});
