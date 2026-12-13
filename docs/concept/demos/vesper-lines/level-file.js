// The level file: how a Vesper level, with the saved formations and stamps it was built with, is written to a file,
// read back, and kept in the browser's storage. Everything that comes from outside (a file the player opens, a value
// found in localStorage) passes through the checks here before any other code looks at it. Nothing in a file is ever
// run: the checks build a fresh object from an allow-list, so unknown fields are dropped and tables are only ever
// indexed with keys that are own keys of a known table. Load it after play.js and monsters.js; the trial run also
// uses scene.js and play-art.js when they are loaded.
//
// File: {format:'vesper-level', version:1, name, level, formations:{id: formation}, stamps:{id: stamp}}. A level may have `top`, the y of
// its upper edge (a number from -2240 to 0; absent means 0, a level one stage high).
// A stamp is a clip with a name: {id, label, explain, width, height, base?, parts:[...], entities:[...]}; the parts and
// entities of a clip are like those of a level, with coordinates from the clip's top-left corner and an optional id.
(() => {
  'use strict';
  const version = 1, maxBytes = 2 * 1024 * 1024;
  const limits = Object.freeze({width: 60000, parts: 2000, entities: 1000, formations: 100, stamps: 100, members: 50, coord: 1e6, depth: 40, ticks: 6000, top: -2240});
  const idPattern = /^[A-Za-z0-9 _-]{1,60}$/;
  const forbidden = ['__proto__', 'constructor', 'prototype'];
  const keys = Object.freeze({autosave: 'vesper-builder-autosave', levels: 'vesper-builder-levels', stamps: 'vesper-builder-stamps',
    formations: 'vesper-builder-formations', last: 'vesper-builder-last'});
  // The tables a string in a file may be looked up in. Only own keys of these count.
  const kinds = Object.freeze({ground: true, shelf: true, block: true});
  const layers = Object.freeze({path: true, back: true, front: true});
  const looks = Object.freeze({lantern: Object.freeze({bell: true}), badge: Object.freeze({pilgrim: true, ringer: true})});
  const plainTypes = Object.freeze({lantern: true, badge: true, bell: true, ring: true});
  const has = (table, key) => typeof key === 'string' && Object.hasOwn(table, key);
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const cardOf = type => {
    const cards = globalThis.VesperMonsters;
    return cards && has(cards, type) && type !== 'kit' && cards[type].placement ? cards[type] : null;
  };
  const knownType = type => has(plainTypes, type) || !!cardOf(type);

  class Refusal extends Error {}
  const refuse = message => { throw new Refusal(message); };

  // ---- small checks, each refusing with a sentence for the player ----
  const num = (value, where, low = -limits.coord, high = limits.coord) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < low || value > high) refuse('The level is not valid: ' + where + ' must be a number' + (low > -limits.coord || high < limits.coord ? ' between ' + low + ' and ' + high : '') + '.');
    return value;
  };
  const ticks = (value, where) => {
    if (!Number.isInteger(value) || value < 0 || value > limits.ticks) refuse('The level is not valid: ' + where + ' must be a whole number of ticks.');
    return value;
  };
  const text = (value, where) => {
    if (typeof value !== 'string' || !idPattern.test(value)) refuse('The level is not valid: ' + where + ' must be 1 to 60 letters, digits, spaces, "_" or "-".');
    return value;
  };
  const face = (value, where) => {
    if (value !== 1 && value !== -1) refuse('The level is not valid: ' + where + ' must be 1 or -1.');
    return value;
  };
  const list = (value, where, max) => {
    if (!Array.isArray(value)) refuse('The level is not valid: ' + where + ' must be a list.');
    if (value.length > max) refuse('The level is not valid: ' + where + ' has more than ' + max + ' entries.');
    return value;
  };
  const plain = (value, where) => {
    if (!isObject(value)) refuse('The level is not valid: ' + where + ' is missing or not an object.');
    return value;
  };

  // The first forbidden key anywhere inside the value, or null. Too deep a nesting counts as hostile too.
  function scan(value) {
    const todo = [[value, 0]];
    while (todo.length) {
      const [node, depth] = todo.pop();
      if (node === null || typeof node !== 'object') continue;
      if (depth > limits.depth) return {deep: true};
      for (const key of Object.keys(node)) {
        if (forbidden.includes(key)) return {key};
        todo.push([node[key], depth + 1]);
      }
    }
    return null;
  }
  const scanError = found => found.deep ? 'This file is nested too deeply to be a level and was refused.'
    : 'This file contains the key "' + found.key + '", which is not allowed, and was refused.';

  // ---- parts and entities ----
  // A part: ground and block need no more than their box, a block may have a `bottom`. Fields that are not listed are dropped.
  // `ctx.width` bounds x1 and x2; `ctx.ids` is the set of ids taken so far (absent for a clip's items, which may have none).
  function part(raw, where, ctx, {extra = []} = {}) {
    plain(raw, where);
    if (!has(kinds, raw.kind)) refuse('The level is not valid: ' + where + ' has an unknown kind.');
    if (raw.layer !== undefined && !has(layers, raw.layer)) refuse('The level is not valid: ' + where + ' has an unknown layer.');
    const out = {};
    if (raw.id !== undefined || ctx.needId) out.id = claim(ctx, text(raw.id, where + '.id'), where);
    out.kind = raw.kind;
    if (raw.layer !== undefined) out.layer = raw.layer;
    out.x1 = num(raw.x1, where + '.x1', 0, ctx.width);
    out.x2 = num(raw.x2, where + '.x2', 0, ctx.width);
    if (!(out.x1 < out.x2)) refuse('The level is not valid: ' + where + ' must start left of where it ends.');
    out.y = num(raw.y, where + '.y');
    if (raw.kind === 'block' && raw.bottom !== undefined) {
      out.bottom = num(raw.bottom, where + '.bottom');
      if (!(out.bottom > out.y)) refuse('The level is not valid: ' + where + ' must end below where it starts.');
    }
    for (const key of extra) if (raw[key] !== undefined) out[key] = raw[key];
    return out;
  }
  function claim(ctx, id, where) {
    if (ctx.ids) {
      if (ctx.ids.has(id)) refuse('The level is not valid: the id "' + id + '" is used twice (' + where + ').');
      ctx.ids.add(id);
    }
    return id;
  }

  // An entity of a known type. The allow-list depends on the type.
  function entity(raw, where, ctx) {
    plain(raw, where);
    const type = raw.type, card = cardOf(type);
    const out = {};
    if (raw.id !== undefined || ctx.needId) out.id = claim(ctx, text(raw.id, where + '.id'), where);
    out.type = type;
    out.x = num(raw.x, where + '.x');
    out.y = num(raw.y, where + '.y');
    if (card) {
      if (raw.face !== undefined) out.face = face(raw.face, where + '.face');
      if (type === 'candle') for (const key of ['min', 'max']) if (raw[key] !== undefined) out[key] = num(raw[key], where + '.' + key);
      if (raw.group !== undefined) out.group = text(raw.group, where + '.group');
      for (const key of ['triggerDx', 'triggerDy']) if (raw[key] !== undefined) out[key] = num(raw[key], where + '.' + key);
      for (const key of ['delay', 'delayRight']) if (raw[key] !== undefined) out[key] = ticks(raw[key], where + '.' + key);
    }
    if (type === 'lantern' && raw.span !== undefined) out.span = text(raw.span, where + '.span');
    if (has(looks, type) && raw.look !== undefined) {
      if (!has(looks[type], raw.look)) refuse('The level is not valid: ' + where + ' has an unknown look.');
      out.look = raw.look;
    }
    return out;
  }
  // Entities of a list; those of an unknown type are left out and counted in `unknown`.
  function entityList(rawList, where, ctx, unknown) {
    const out = [];
    list(rawList, where, limits.entities).forEach((raw, i) => {
      const at = where + '[' + i + ']';
      plain(raw, at);
      if (!knownType(raw.type)) {
        const name = typeof raw.type === 'string' && idPattern.test(raw.type) ? raw.type : '?';
        unknown.set(name, (unknown.get(name) ?? 0) + 1);
        return;
      }
      out.push(entity(raw, at, ctx));
    });
    return out;
  }
  const unknownNotes = unknown => [...unknown].map(([type, n]) =>
    'Left out ' + n + (n === 1 ? ' item' : ' items') + ' of the unknown type "' + type + '": this builder does not know it.');

  // The typed set pieces of the crossing must look exactly like the built-in ones: the same keys, the same strings, finite numbers.
  function like(raw, tpl, where, ctx) {
    if (typeof tpl === 'number') return num(raw, where);
    if (typeof tpl === 'string') {
      if (raw !== tpl) refuse('The level is not valid: ' + where + ' is not what the set piece needs.');
      return raw;
    }
    if (Array.isArray(tpl)) {
      if (!Array.isArray(raw) || raw.length !== tpl.length) refuse('The level is not valid: ' + where + ' is not what the set piece needs.');
      return tpl.map((t, i) => like(raw[i], t, where + '[' + i + ']', ctx));
    }
    plain(raw, where);
    if (typeof tpl.kind === 'string' && 'x1' in tpl) {
      const out = part(raw, where, ctx, {extra: []});
      if (out.id !== tpl.id || out.kind !== tpl.kind) refuse('The level is not valid: ' + where + ' is not the part the set piece needs.');
      if (tpl.badge) {
        out.badge = like(raw.badge, tpl.badge, where + '.badge', ctx);
        claim(ctx, tpl.badge.id, where + '.badge');
      }
      const extra = Object.keys(raw).filter(key => !['id', 'kind', 'layer', 'x1', 'x2', 'y', 'bottom', 'badge'].includes(key));
      if (extra.length || (tpl.badge === undefined && raw.badge !== undefined)) refuse('The level is not valid: ' + where + ' has fields the set piece does not have.');
      return out;
    }
    const want = Object.keys(tpl), got = Object.keys(raw);
    if (got.length !== want.length || !want.every(key => has(raw, key))) refuse('The level is not valid: ' + where + ' does not have the fields of the set piece.');
    const out = {};
    for (const key of want) out[key] = like(raw[key], tpl[key], where + '.' + key, ctx);
    return out;
  }

  // ---- the level ----
  function shape(raw) {
    plain(raw, 'the level');
    const width = num(raw.width, 'width', 1, limits.width);
    const ctx = {width, ids: new Set(), needId: true}, notes = [], unknown = new Map();
    const level = {id: text(raw.id, 'id'), width};
    for (const key of ['capDepth', 'bodyHeight', 'crouchHeight', 'bodyHalfWidth']) level[key] = num(raw[key], key, 1, 10000);
    level.rearFloorY = num(raw.rearFloorY, 'rearFloorY');
    level.fallY = num(raw.fallY, 'fallY');
    // The height of the level: the y of its upper edge. Absent (or 0) is one stage high. play.js trusts it in a few places, so a value
    // that is not a finite number from limits.top to 0 never gets past here, whether it came in a file, an import or storage.
    if (raw.top !== undefined) {
      const top = num(raw.top, 'top', limits.top, 0);
      if (top < 0) level.top = top;
    }
    plain(raw.start, 'start');
    level.start = {x: num(raw.start.x, 'start.x'), y: num(raw.start.y, 'start.y')};
    const rawPlatforms = list(raw.platforms, 'platforms', limits.parts), rawShelves = list(raw.shelves, 'shelves', limits.parts);
    if (rawPlatforms.length + rawShelves.length > limits.parts) refuse('The level is not valid: it has more than ' + limits.parts + ' parts.');
    level.platforms = rawPlatforms.map((p, i) => {
      const out = part(p, 'platforms[' + i + ']', ctx);
      if (out.kind === 'shelf') refuse('The level is not valid: platforms[' + i + '] is a shelf.');
      return out;
    });
    level.shelves = rawShelves.map((p, i) => {
      const out = part(p, 'shelves[' + i + ']', ctx);
      if (out.kind !== 'shelf') refuse('The level is not valid: shelves[' + i + '] is not a shelf.');
      return out;
    });
    level.entities = entityList(raw.entities, 'entities', ctx, unknown);
    // The set pieces are optional, and each one is checked against the crossing's own.
    const crossing = globalThis.VesperLevels?.crossing;
    for (const feature of ['niche', 'watch', 'roost', 'belfry']) {
      if (raw[feature] === undefined) continue;
      if (!crossing?.[feature]) refuse('The level is not valid: ' + feature + ' cannot be checked here.');
      level[feature] = like(raw[feature], crossing[feature], feature, ctx);
    }
    notes.push(...unknownNotes(unknown));
    return {level, notes};
  }

  // The trial run: the level must compile, 120 ticks of an idle courier must not throw or break the player's numbers, and one
  // frame must draw (when the art is loaded). It runs on a copy, so the checked level is never touched.
  function trial(level) {
    const game = globalThis.VesperPlay;
    if (!game) refuse('The level could not be tested here.');
    try {
      const s = game.create({level: structuredClone(level)});
      for (let i = 0; i < 120; i++) game.step(s, {});
      if (!['x', 'y', 'vx', 'vy'].every(key => Number.isFinite(s.player[key]))) refuse('This level breaks the courier (a number is not valid after a short test run) and was refused.');
      const scene = globalThis.VesperScene;
      if (scene?.render && scene?.viewAt && globalThis.VesperPlayArt) {
        const surface = new Proxy({}, {get: () => () => {}});
        scene.render(surface, scene.viewAt(s.ticks / 60, {mode: 'play', playState: s, settings: scene.defaults, depth: true, glow: true}));
      }
    } catch (error) {
      if (error instanceof Refusal) throw error;
      refuse('This level could not be played: a short test run stopped with an error, so it was refused.');
    }
  }

  // For data that is already an object (storage, a built level): the shape checks, then the trial run.
  function checkLevel(level) {
    try {
      const found = scan(level);
      if (found) refuse(scanError(found));
      const checked = shape(level);
      trial(checked.level);
      return {ok: true, level: checked.level, notes: checked.notes};
    } catch (error) {
      if (error instanceof Refusal) return {ok: false, error: error.message};
      return {ok: false, error: 'This level could not be checked and was refused.'};
    }
  }

  // ---- clips (the body of a stamp) ----
  function clip(raw, where) {
    plain(raw, where);
    const width = num(raw.width, where + '.width', 1, limits.width), height = num(raw.height, where + '.height', 1, limits.width);
    const ctx = {width, needId: false}, unknown = new Map();
    const out = {width, height};
    if (raw.base !== undefined) out.base = num(raw.base, where + '.base', 0, limits.width);
    out.parts = list(raw.parts, where + '.parts', limits.parts).map((p, i) => part(p, where + '.parts[' + i + ']', ctx));
    out.entities = entityList(raw.entities, where + '.entities', ctx, unknown);
    return {clip: out, notes: unknownNotes(unknown)};
  }
  function checkClip(raw) {
    try {
      const found = scan(raw);
      if (found) refuse(scanError(found));
      const checked = clip(raw, 'the clip');
      return {ok: true, clip: checked.clip, notes: checked.notes};
    } catch (error) {
      if (error instanceof Refusal) return {ok: false, error: error.message};
      return {ok: false, error: 'This clip could not be checked and was refused.'};
    }
  }

  // ---- formations and stamps in a file: a bad entry is skipped with a note, the rest is kept ----
  const label = (value, where) => {
    if (typeof value !== 'string' || !idPattern.test(value)) refuse(where + ' needs a name of 1 to 60 letters, digits, spaces, "_" or "-".');
    return value;
  };
  const explain = value => typeof value === 'string' ? value.slice(0, 300) : '';
  function formation(raw, key) {
    plain(raw, 'a formation');
    if (raw.id !== key) refuse('a formation is filed under another id.');
    text(raw.id, 'a formation id');
    const members = list(raw.members, 'the members of a formation', limits.members);
    if (!members.length) refuse('a formation has no members.');
    return {id: raw.id, label: label(raw.label, 'a formation'), explain: explain(raw.explain), members: members.map(m => {
      plain(m, 'a formation member');
      if (!cardOf(m.card)) refuse('a formation member is of an unknown kind.');
      const out = {card: m.card, dx: num(m.dx, 'a member offset'), dy: num(m.dy, 'a member offset')};
      if (m.delay !== undefined) out.delay = ticks(m.delay, 'a member delay');
      if (m.delayRight !== undefined) out.delayRight = ticks(m.delayRight, 'a member delay');
      if (m.face !== undefined) out.face = face(m.face, 'a member face');
      return out;
    })};
  }
  // A formation out of the builder's own storage goes through the same check as one in a file: {ok, formation} or {ok: false}.
  function checkFormation(raw, key) {
    try { return {ok: true, formation: formation(raw, key)}; } catch (error) {
      if (error instanceof Refusal) return {ok: false};
      throw error;
    }
  }
  function stamp(raw, key) {
    plain(raw, 'a stamp');
    if (raw.id !== key) refuse('a stamp is filed under another id.');
    text(raw.id, 'a stamp id');
    const checked = clip(raw, 'a stamp');
    return {stamp: {id: raw.id, label: label(raw.label, 'a stamp'), explain: explain(raw.explain), ...checked.clip}, notes: checked.notes};
  }
  function collection(raw, what, max, check, notes) {
    if (raw === undefined) return {};
    if (!isObject(raw)) refuse('The ' + what + 's in this file are not a list.');
    const entries = Object.entries(raw);
    if (entries.length > max) refuse('This file has more than ' + max + ' ' + what + 's.');
    const out = {};
    let skipped = 0;
    for (const [key, value] of entries) {
      try {
        const {item, extra = []} = check(value, key);
        out[key] = item;
        notes.push(...extra);
      } catch (error) {
        if (!(error instanceof Refusal)) throw error;
        skipped++;
      }
    }
    if (skipped) notes.push(skipped + (skipped === 1 ? ' saved ' + what + ' was' : ' saved ' + what + 's were') + ' left out: not usable here.');
    return out;
  }

  // ---- the file ----
  function parse(input) {
    try {
      if (typeof input !== 'string') refuse('This file could not be read as text.');
      const tooBig = 'This file is larger than 2 MB, so it was not opened.';
      if (input.length > maxBytes || new TextEncoder().encode(input).length > maxBytes) refuse(tooBig);
      let raw;
      try { raw = JSON.parse(input); } catch { refuse('This file is not a level: it is damaged or not JSON.'); }
      const found = scan(raw);
      if (found) refuse(scanError(found));
      if (!isObject(raw) || raw.format !== 'vesper-level') refuse('This is not a Vesper level file.');
      if (!Number.isInteger(raw.version) || raw.version < 1) refuse('This file has no usable version number.');
      if (raw.version > version) refuse('This file comes from a newer version of the builder (version ' + raw.version + ') and cannot be opened here.');
      const name = text(raw.name, 'the name');
      const checked = shape(raw.level);
      trial(checked.level);
      const notes = [...checked.notes];
      const formations = collection(raw.formations, 'formation', limits.formations, (v, key) => ({item: formation(v, key)}), notes);
      const stamps = collection(raw.stamps, 'stamp', limits.stamps, (v, key) => { const r = stamp(v, key); return {item: r.stamp, extra: r.notes}; }, notes);
      return {ok: true, name, level: checked.level, formations, stamps, notes};
    } catch (error) {
      if (error instanceof Refusal) return {ok: false, error: error.message};
      return {ok: false, error: 'This file could not be opened and was refused.'};
    }
  }

  // Names that are written to a file are cleaned to what parse accepts, so a file the builder wrote always opens again.
  const cleanName = (value, fallback) => {
    const cleaned = String(value ?? '').replace(/[^A-Za-z0-9 _-]/g, '-').trim().slice(0, 60).trim();
    return cleaned || fallback;
  };
  const named = (map, fallback) => {
    if (!isObject(map)) return {};
    return Object.fromEntries(Object.entries(map).map(([key, value]) => [key, isObject(value) ? {...value, label: cleanName(value.label, fallback)} : value]));
  };
  function toFile({name, level, formations = {}, stamps = {}}) {
    return JSON.stringify({format: 'vesper-level', version, name: cleanName(name, 'Level'), level, formations: named(formations, 'Formation'), stamps: named(stamps, 'Stamp')}, null, 2);
  }

  // ---- storage ----
  // `storage` is localStorage-like, or missing. Nothing here throws: a store that cannot be used reads as empty and refuses writes.
  function store(storage) {
    const read = key => {
      try {
        const raw = storage.getItem(key);
        if (typeof raw !== 'string') return null;
        const value = JSON.parse(raw);
        return isObject(value) && !scan(value) ? value : null;
      } catch { return null; }
    };
    const probe = () => {
      try {
        storage.setItem('vesper-builder-probe', '1');
        storage.removeItem('vesper-builder-probe');
        return true;
      } catch { return false; }
    };
    const available = !!storage && typeof storage === 'object' && probe();
    return Object.freeze({
      available,
      read,
      // 'missing' (nothing under the key), 'ok', 'damaged' (something that read cannot use) or 'unreadable' (no storage, or it throws).
      status(key) {
        let raw;
        try { raw = storage.getItem(key); } catch { return 'unreadable'; }
        if (raw === null || raw === undefined) return 'missing';
        return read(key) === null ? 'damaged' : 'ok';
      },
      write(key, value) {
        try {
          const raw = JSON.stringify(value);
          if (typeof raw !== 'string') return false;
          storage.setItem(key, raw);
          return true;
        } catch { return false; }
      },
    });
  }

  globalThis.VesperLevelFile = Object.freeze({version, maxBytes, limits, keys, toFile, parse, checkLevel, checkClip, checkFormation, store, cleanName});
})();
