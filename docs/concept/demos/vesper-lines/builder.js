// The level builder's core: pure edit operations on level data (level-data.js). Nothing here touches
// the DOM or the simulation state. Load it after play.js and monsters.js.
//
// Every edit takes a level and returns {level, undo, ...extras}. The level is a new structural copy;
// the input is never changed, so deep-frozen VesperLevels data is safe to pass in. `undo` is a plain record
// {op, label, before} that holds the previous level, so undoing gives that level back exactly. An edit that
// would change nothing (or is refused) returns the same level and `undo: null`.
//
// Items are found by id. Parts (ground, shelf, block) and entities share one id space, so the same calls
// move or delete either. The set pieces of the crossing (a level may have none of them, like the practice yard)
// are parts and entities too, with limits:
// the niche, the watch gallery and the belfry gallery can be moved, resized and recoloured but not cut or deleted,
// and the roost's span and perch can be cut but never deleted, so the level always compiles.
//
// checkLevel(level) lists what is wrong with a level. It reads the widest jump and the height of a jump and of a spear
// step from VesperReach (reach.js), which finds them by running the simulation; load that before using it.
(() => {
  'use strict';
  const grid = 10, minSize = 10, stageFloor = 562, ledgeDepth = 160, layers = ['path', 'back', 'front'];
  // How far above and below a shelf's top edge a click still counts as the board.
  const boardAbove = 6, boardBelow = 10;
  const play = () => globalThis.VesperPlay, cards = () => globalThis.VesperMonsters, formations = () => globalThis.VesperFormations;
  const clone = value => structuredClone(value);
  const json = value => JSON.stringify(value);
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  // Every number an edit reads must be a real number; anything else (NaN, Infinity, a string) refuses the edit.
  const finite = (...numbers) => numbers.every(Number.isFinite);
  const snapValue = n => Math.round(n / grid) * grid + 0; // + 0 turns -0 into 0
  const snap = point => ({x: snapValue(point.x), y: snapValue(point.y)});

  // ---- finding things ----
  // Every part with the list it lives in. Parts of the typed features have no list: they cannot be added or dropped.
  // The order is the order of VesperPlay.partsOf, which is the order of drawing.
  const partEntries = level => [
    ...level.platforms.map(part => ({part, list: level.platforms})),
    ...level.shelves.map(part => ({part, list: level.shelves})),
    ...(level.watch ? [{part: level.watch.gallery, list: null}] : []),
    ...(level.belfry ? level.belfry.gallery : []).map(part => ({part, list: null})),
    ...(level.niche ? [{part: level.niche, list: null}] : []),
  ];
  const entityEntries = level => [
    ...level.entities.map(entity => ({entity, list: level.entities})),
    ...(level.niche?.badge ? [{entity: level.niche.badge, list: null}] : []),
  ];
  const findPart = (level, id) => partEntries(level).find(e => e.part.id === id);
  const findEntity = (level, id) => entityEntries(level).find(e => e.entity.id === id);
  // The roost needs its span and its perch, so they may be cut but not removed.
  const keepsWhole = (level, part) => part.id === level.roost?.span || part.id === level.roost?.perch;
  const layerOf = part => part.layer ?? 'path';

  // The area a click hits. Ground fills down to the floor of the stage, a block to its bottom, a shelf is a thin board.
  // A ground whose top is above the base stage (y < 0) is a ledge: it reaches ledgeDepth below its top, as the art draws it.
  function bodyOf(level, part) {
    const {x1, x2, y} = part;
    if (part.kind === 'ground') return {x1, x2, y1: y, y2: y < 0 ? y + ledgeDepth : Math.max(stageFloor, y + level.capDepth)};
    if (part.kind === 'block') return {x1, x2, y1: y, y2: part.bottom ?? y + level.capDepth};
    return {x1, x2, y1: y - boardAbove, y2: y + boardBelow};
  }
  // Entities that are not monster cards. Boxes reach from the feet (y) up, except the air-borne ring around its centre.
  const bodies = {lantern: {half: 14, up: 56}, badge: {half: 14, up: 40}, bell: {half: 16, up: 56}, ring: {half: 16, up: 16, down: 16}};
  const placements = {lantern: 'ground', badge: 'ground', bell: 'ground', ring: 'air'};
  // VesperMonsters.kit is a helper, not a card.
  const cardOf = type => type === 'kit' ? undefined : cards()[type];
  const placementOf = type => cardOf(type)?.placement ?? placements[type];
  function boxOf(level, e) {
    const card = cardOf(e.type);
    // A card that cannot always be hit (a sleeper, a grave) may name its own outline: {x, y, w, h}, y and x the top left.
    const own = card?.box?.(e), box = own ? {x1: own.x, y1: own.y, x2: own.x + own.w, y2: own.y + own.h} : card?.hitBox(card.create(e, level));
    if (box) return {x1: box.x1, y1: box.y1, x2: box.x2, y2: box.y2};
    const b = bodies[e.type] ?? {half: 12, up: 24};
    return {x1: e.x - b.half, y1: e.y - b.up, x2: e.x + b.half, y2: e.y + (b.down ?? 0)};
  }
  const within = (box, p) => p.x >= box.x1 && p.x <= box.x2 && p.y >= box.y1 && p.y <= box.y2;
  const distance = (box, p) => Math.hypot(Math.max(box.x1 - p.x, 0, p.x - box.x2), Math.max(box.y1 - p.y, 0, p.y - box.y2));

  // The box to draw a selection around: {what, kind, x1, y1, x2, y2} for the part or entity with this id, or null.
  function boundsOf(level, id) {
    const part = findPart(level, id), found = part ? null : findEntity(level, id);
    if (part) return {what: 'part', kind: part.part.kind, ...bodyOf(level, part.part)};
    return found ? {what: 'entity', kind: found.entity.type, ...boxOf(level, found.entity)} : null;
  }

  // What a click selects: entities first, then front parts, path parts and back parts. Within a layer, the part
  // that is drawn later wins. Returns {what:'entity'|'part', id, item} or null; `item` is the level's own object, read only.
  function hitTest(level, point) {
    if (!finite(point.x, point.y)) return null;
    const entity = entityEntries(level).reverse().find(({entity: e}) => within(boxOf(level, e), point));
    if (entity) return {what: 'entity', id: entity.entity.id, item: entity.entity};
    const entries = partEntries(level).reverse();
    for (const layer of ['front', 'path', 'back']) {
      const hit = entries.find(({part}) => layerOf(part) === layer && within(bodyOf(level, part), point));
      if (hit) return {what: 'part', id: hit.part.id, item: hit.part};
    }
    return null;
  }

  // The path part a standing thing is put on: the highest path part whose body holds the point (a click inside stone
  // stands on top of it), else the nearest path surface at or below the point. Back and front parts are no surface.
  function surfaceUnder(level, point) {
    const path = play().onPath(play().partsOf(level)).filter(f => point.x >= f.x1 && point.x <= f.x2);
    const top = list => list.reduce((best, f) => !best || f.y < best.y ? f : best, null);
    return top(path.filter(f => within(bodyOf(level, f), point))) ?? top(path.filter(f => f.y >= point.y));
  }
  // How far above the click a hanging thing still finds its ceiling.
  const ceilingReach = 240;
  // The underside of the nearest path block or shelf above the point: a block's bottom, a shelf's lower board edge. Ground has none.
  function undersideAbove(level, point) {
    const sides = play().onPath(play().partsOf(level))
      .filter(f => (f.kind === 'block' || f.kind === 'shelf') && point.x >= f.x1 && point.x <= f.x2)
      .map(f => bodyOf(level, f).y2).filter(y => y <= point.y && point.y - y <= ceilingReach);
    return sides.length ? Math.max(...sides) : null;
  }
  // Where a thing of this placement ends up when put at the point, or null when a standing thing has no stone to stand on
  // (or a hanging thing no underside to hang from).
  function settle(level, placement, point) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
    if (placement === 'air') return {x: clamp(point.x, 0, level.width), y: point.y};
    if (point.x < 0 || point.x > level.width) return null;
    if (placement === 'ceiling') {
      const y = undersideAbove(level, point);
      return y === null ? null : {x: point.x, y};
    }
    const surface = surfaceUnder(level, point);
    return surface ? {x: point.x, y: surface.y} : null;
  }

  // ---- making edits ----
  const noop = level => ({level, undo: null});
  // The edit changed the level or it did not: an edit that leaves the data as it was has nothing to undo.
  // An edit that adds parts or entities past what a level file can hold is refused: {level: before, undo: null, refused: reason}.
  const countOf = (level, key) => key === 'parts' ? level.platforms.length + level.shelves.length : level.entities.length;
  function overLimit(before, after) {
    const limits = globalThis.VesperLevelFile?.limits;
    if (!limits) return null;
    for (const key of ['parts', 'entities']) {
      if (countOf(after, key) > limits[key] && countOf(after, key) > countOf(before, key)) return 'A level can have at most ' + limits[key] + ' ' + key + ', so nothing was added.';
    }
    return null;
  }
  function finish(op, label, before, after, extra = {}) {
    if (json(before) === json(after)) return noop(before);
    const refused = overLimit(before, after);
    return refused ? {...noop(before), refused} : {level: after, undo: {op, label, before}, ...extra};
  }
  // A fresh id for a part, entity or group: base-1, base-2, ... whichever is still free.
  function freshId(level, base) {
    const used = new Set([...partEntries(level).map(e => e.part.id), ...entityEntries(level).flatMap(e => [e.entity.id, e.entity.group])]);
    for (let n = 1; ; n++) if (!used.has(base + '-' + n)) return base + '-' + n;
  }
  const dropFrom = (list, item) => list.splice(list.indexOf(item), 1);
  function removeEntity(level, entry) {
    if (entry.list) dropFrom(entry.list, entry.entity); else delete level.niche.badge;
  }
  // Lanterns may name the part the courier has to stand on. A part that goes takes the name away.
  function forgetSpan(level, id) {
    for (const {entity} of entityEntries(level)) if (entity.span === id) delete entity.span;
  }

  function addPart(level, spec) {
    const {kind} = spec, layer = spec.layer ?? 'path';
    if (!['ground', 'shelf', 'block'].includes(kind) || !layers.includes(layer)) return noop(level);
    if (!finite(spec.x1, spec.x2, spec.y) || (spec.bottom !== undefined && !finite(spec.bottom))) return noop(level);
    const x1 = clamp(Math.min(spec.x1, spec.x2), 0, level.width), x2 = clamp(Math.max(spec.x1, spec.x2), 0, level.width);
    if (!(x2 - x1 >= minSize)) return noop(level);
    const part = {id: null, kind, layer, x1, x2, y: spec.y};
    if (kind === 'block') {
      const edges = [spec.y, spec.bottom ?? spec.y + level.capDepth];
      part.y = Math.min(...edges); part.bottom = Math.max(...edges);
      if (!(part.bottom - part.y >= minSize)) return noop(level);
    }
    const next = clone(level);
    part.id = freshId(next, kind);
    (kind === 'shelf' ? next.shelves : next.platforms).push(part);
    return finish('addPart', 'Add ' + kind, level, next, {id: part.id});
  }

  // Cut the stretch [x - radius, x + radius] out of a part. Pieces narrower than a grid cell go. The first piece
  // keeps the id and a second one gets a new id; a lantern that named the part follows the piece it stands on.
  function cut(level, entry, x, radius) {
    const {part, list} = entry, lo = x - radius, hi = x + radius, pieces = [];
    if (lo - part.x1 >= minSize) pieces.push([part.x1, lo]);
    if (part.x2 - hi >= minSize) pieces.push([hi, part.x2]);
    if (!pieces.length) return drop(level, entry);
    const second = pieces[1] && {...part, id: freshId(level, part.kind), x1: pieces[1][0], x2: pieces[1][1]};
    [part.x1, part.x2] = pieces[0];
    if (second) {
      list.splice(list.indexOf(part) + 1, 0, second);
      for (const {entity} of entityEntries(level)) if (entity.span === part.id && entity.x >= second.x1) entity.span = second.id;
    }
  }
  function drop(level, {part, list}) {
    if (!list || keepsWhole(level, part)) return;
    dropFrom(list, part); forgetSpan(level, part.id);
  }
  // How wide a stretch of a part the eraser circle covers, as the half-width of the chord around the point: the full radius
  // when the point is level with the part, shorter the farther above or below it the point is.
  function chord(body, point, radius) {
    const outside = Math.max(body.y1 - point.y, 0, point.y - body.y2);
    return Math.sqrt(Math.max(0, radius * radius - outside * outside));
  }
  // The eraser. Entities under it go first, and only they. Otherwise every part it touches is trimmed by what the circle
  // covers: cut in two where it crosses the middle, shortened where it only reaches an end. A part goes whole only when
  // that leaves nothing, or when it is no wider than the eraser. So a stroke along a line cuts out one stretch of it.
  function erase(level, point, radius) {
    if (!finite(point.x, point.y, radius)) return noop(level);
    const next = clone(level), reach = Math.max(0, radius);
    const entities = entityEntries(next).filter(({entity}) => distance(boxOf(next, entity), point) <= reach);
    if (entities.length) entities.forEach(entry => removeEntity(next, entry));
    else {
      const touched = partEntries(next).filter(({part}) => distance(bodyOf(next, part), point) <= reach).map(({part}) => part.id);
      for (const id of touched) {
        const entry = findPart(next, id);
        if (!entry?.list) continue;
        const {part} = entry, half = chord(bodyOf(next, part), point, reach);
        if (part.x2 - part.x1 <= 2 * reach && !keepsWhole(next, part)) drop(next, entry);
        else if (half > 0) cut(next, entry, point.x, half);
      }
    }
    return finish('erase', 'Erase', level, next);
  }

  // The selected thing, part or entity. A grouped entity goes alone; its group mates stay.
  function removeItem(level, id) {
    const next = clone(level), part = findPart(next, id), entity = findEntity(next, id);
    if (part) drop(next, part); else if (entity) removeEntity(next, entity); else return noop(level);
    return finish('removeItem', 'Delete', level, next);
  }

  const shift = (part, dx, dy) => {
    part.x1 += dx; part.x2 += dx; part.y += dy;
    if (part.bottom !== undefined) part.bottom += dy;
  };
  // Move a part by a delta, no further than the ends of the world; the niche takes its badge along.
  // Move an entity by a delta: a standing one lands on the stone under its new place, or the move is refused;
  // an air one stays where it is put. A grouped entity moves its whole group, all or none. A candle's own patrol limits go with it.
  function movePart(level, id, dx, dy) {
    if (!finite(dx, dy)) return noop(level);
    const next = clone(level), entry = findPart(next, id);
    if (entry) {
      const {part} = entry, moveX = clamp(dx, -part.x1, next.width - part.x2);
      shift(part, moveX, dy);
      if (part === next.niche && part.badge) {part.badge.x += moveX; part.badge.y += dy;}
      return finish('movePart', 'Move', level, next);
    }
    const found = findEntity(next, id);
    if (!found) return noop(level);
    if (!moveEntities(next, groupOf(next, found.entity), dx, dy)) return noop(level);
    return finish('movePart', 'Move', level, next);
  }
  // The entity with its group mates (a grouped entity never moves alone).
  const groupOf = (level, entity) => entityEntries(level).map(e => e.entity).filter(e => entity.group ? e.group === entity.group : e === entity);
  // Put the entities (already in `level`, a working copy) by a delta, each settling as it would alone. False, with nothing changed, when one cannot.
  function moveEntities(level, mates, dx, dy) {
    const spots = mates.map(e => settle(level, placementOf(e.type), {x: e.x + dx, y: e.y + dy}));
    if (spots.includes(null)) return false;
    // A lantern that names a span follows the stone it lands on; when that is no span (the niche), it names none.
    const landed = mates.map((e, i) => e.span !== undefined && surfaceUnder(level, spots[i]));
    mates.forEach((e, i) => {
      const along = spots[i].x - e.x;
      for (const key of ['min', 'max']) if (e[key] !== undefined) e[key] += along;
      e.x = spots[i].x; e.y = spots[i].y;
      if (landed[i]) {
        const entry = findPart(level, landed[i].id);
        if (entry?.list) e.span = landed[i].id; else delete e.span;
      }
    });
    return true;
  }
  // Move several pieces by one delta as one undo step: parts as movePart does, entities with their groups, all or none.
  function moveItems(level, ids, dx, dy) {
    if (!finite(dx, dy) || !Array.isArray(ids) || !ids.length) return noop(level);
    const next = clone(level), parts = [], mates = new Set();
    for (const id of new Set(ids)) {
      const part = findPart(next, id), found = part ? null : findEntity(next, id);
      if (part) parts.push(part.part);
      else if (found) groupOf(next, found.entity).forEach(e => mates.add(e));
      else return noop(level);
    }
    // Parts stop together at the ends of the world, so a selection keeps its shape; the entities go the same way.
    const moveX = parts.length ? clamp(dx, Math.max(...parts.map(part => -part.x1)), Math.min(...parts.map(part => next.width - part.x2))) : dx;
    for (const part of parts) {
      shift(part, moveX, dy);
      if (part === next.niche && part.badge) {part.badge.x += moveX; part.badge.y += dy;}
    }
    if (mates.size && !moveEntities(next, [...mates], moveX, dy)) return noop(level);
    return finish('moveItems', 'Move', level, next);
  }
  // Delete several pieces as one undo step. A set piece that cannot go, or an unknown id, refuses the whole delete.
  function removeItems(level, ids) {
    if (!Array.isArray(ids) || !ids.length) return noop(level);
    const next = clone(level), uniq = [...new Set(ids)];
    for (const id of uniq) {
      const part = findPart(next, id), found = part ? null : findEntity(next, id);
      if (!part && !found) return noop(level);
      if (part && (!part.list || keepsWhole(next, part.part))) return noop(level);
    }
    for (const id of uniq) {
      const part = findPart(next, id);
      if (part) drop(next, part); else removeEntity(next, findEntity(next, id));
    }
    return finish('removeItems', 'Delete', level, next);
  }

  // Change the width of any part and the depth of a block: `{width, height}`, either one optional. Never narrower than a
  // grid cell, never past the end of the world.
  function resizePart(level, id, size) {
    if ((size.width !== undefined && !finite(size.width)) || (size.height !== undefined && !finite(size.height))) return noop(level);
    const next = clone(level), entry = findPart(next, id);
    if (!entry) return noop(level);
    const {part} = entry;
    if (size.width !== undefined) part.x2 = part.x1 + clamp(size.width, minSize, next.width - part.x1);
    if (size.height !== undefined && part.kind === 'block') part.bottom = part.y + Math.max(minSize, size.height);
    return finish('resizePart', 'Resize', level, next);
  }

  function setLayer(level, id, layer) {
    const next = clone(level), entry = findPart(next, id);
    if (!entry || !layers.includes(layer)) return noop(level);
    entry.part.layer = layer;
    return finish('setLayer', 'Layer ' + layer, level, next);
  }

  // The layer of every part in the list, as one undo step. Entities in the list are ignored; with no part in it nothing changes.
  function setLayerOf(level, ids, layer) {
    if (!Array.isArray(ids) || !layers.includes(layer)) return noop(level);
    const next = clone(level);
    for (const id of new Set(ids)) { const entry = findPart(next, id); if (entry) entry.part.layer = layer; }
    return finish('setLayerOf', 'Layer ' + layer, level, next);
  }

  const baseEntity = (level, type, id, spot) => ({id, type, x: spot.x, y: spot.y, ...(cardOf(type) ? {face: 1} : {})});
  // Put a monster, marker or goody at the click. Standing types snap onto the path surface under it; air types stay put.
  // A standing thing with no stone under the click is refused. A lantern gets no span; it counts once the courier passes it.
  function placeEntity(level, type, point) {
    const placement = placementOf(type), spot = placement && settle(level, placement, point);
    if (!spot) return noop(level);
    const next = clone(level), id = freshId(next, type);
    next.entities.push(baseEntity(next, type, id, spot));
    return finish('placeEntity', 'Place ' + type, level, next, {id});
  }

  // A formation is {id, label, explain, members: [{card, dx, dy, delay?, delayRight?, face?}]}. This is the shape a saved one must have to be placed:
  // every member a known card with a placement, finite offsets, and a non-negative whole number of ticks for each delay.
  const isTicks = n => n === undefined || (Number.isInteger(n) && n >= 0);
  const goodMember = m => m && typeof m === 'object' && typeof m.card === 'string' && !!cardOf(m.card)?.placement && finite(m.dx, m.dy)
    && isTicks(m.delay) && isTicks(m.delayRight) && (m.face === undefined || m.face === 1 || m.face === -1);
  const goodFormation = f => f && typeof f === 'object' && typeof f.id === 'string' && f.id !== '' && typeof f.label === 'string'
    && Array.isArray(f.members) && f.members.length > 0 && f.members.every(goodMember);
  // Place the members of a formation (an object, or the id of a built-in one) as one group around the click. Every member
  // must find a place to stand or hang, or none is placed. A formation that is not well formed places nothing.
  function placeFormation(level, which, point) {
    const formation = typeof which === 'string' ? formations()[which] : which;
    if (!goodFormation(formation) || !point) return noop(level);
    const spots = formation.members.map(m => settle(level, placementOf(m.card), {x: point.x + m.dx, y: point.y + m.dy}));
    if (spots.includes(null)) return noop(level);
    const next = clone(level), group = freshId(next, formation.id), ids = [];
    formation.members.forEach((m, i) => {
      const id = freshId(next, m.card);
      // The trigger offsets point from the placed member to the click, so every member shares the click as its anchor.
      // A delayRight of 0 is written: without it a member would wait out its `delay` from both sides.
      next.entities.push({...baseEntity(next, m.card, id, spots[i]), face: m.face ?? 1, ...(m.delay ? {delay: m.delay} : {}),
        ...(m.delayRight === undefined ? {} : {delayRight: m.delayRight}), group, triggerDx: point.x - spots[i].x, triggerDy: point.y - spots[i].y});
      ids.push(id);
    });
    return finish('placeFormation', 'Place ' + formation.label, level, next, {group, ids});
  }

  // A formation from the monsters among the given entities, or null for fewer than two. Offsets are from the middle of the members'
  // bounding box (their x and y), and the group trigger point of the new formation is that middle.
  function formationFrom(level, ids, {id, label} = {}) {
    const found = [...new Set(Array.isArray(ids) ? ids : [])].map(i => findEntity(level, i)?.entity).filter(e => e && cardOf(e.type)?.placement);
    if (found.length < 2 || typeof id !== 'string' || !id) return null;
    const xs = found.map(e => e.x), ys = found.map(e => e.y);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    return {id, label: typeof label === 'string' && label ? label : id, explain: 'Your own group of ' + found.length + ' monsters.',
      members: found.map(e => ({card: e.type, dx: e.x - mx, dy: e.y - my, delay: e.delay ?? 0, ...(e.delayRight === undefined ? {} : {delayRight: e.delayRight}), face: e.face ?? 1}))};
  }

  // ---- saved formations: one localStorage key holding {id: formation}. The functions take the storage object, so Node can test them ----
  const formationKey = 'vesper-builder-formations', maxName = 30;
  const sessionOnly = 'Saved formations last for this session only.';
  // `storage` is a localStorage-like object or a VesperLevelFile.store; either way the reads and writes go through the store.
  const fileStore = storage => typeof storage?.status === 'function' ? storage : globalThis.VesperLevelFile.store(storage);
  function loadFormations(storage) {
    const file = fileStore(storage), status = file.status(formationKey);
    if (status === 'unreadable') return {formations: {}, note: sessionOnly};
    if (status === 'missing') return {formations: {}, note: ''};
    const data = file.read(formationKey);
    if (!data) return {formations: {}, note: 'Saved formations could not be read and were ignored.'};
    const formationsOut = {};
    let skipped = 0;
    const L = globalThis.VesperLevelFile;
    for (const [key, f] of Object.entries(data)) {
      // The same check as a formation in a file (limits included); a label with odd characters is cleaned, not lost.
      const checked = f && typeof f === 'object' ? L.checkFormation({...f, label: typeof f.label === 'string' ? L.cleanName(f.label, 'Formation') : f.label}, key) : {ok: false};
      if (checked.ok && goodFormation(checked.formation)) formationsOut[key] = checked.formation;
      else skipped++;
    }
    return {formations: formationsOut, note: skipped ? skipped + (skipped === 1 ? ' saved formation was' : ' saved formations were') + ' skipped: not usable here.' : ''};
  }
  const saveFormations = (storage, map) => fileStore(storage).write(formationKey, map);
  // The id and label for a new saved formation. An empty name becomes "Formation N"; a name already taken (by a saved or a built-in
  // formation, ignoring case and spaces) gets the next free number. A saved formation's id is "saved-N", never a built-in id.
  function nameFormation(saved, name) {
    const taken = new Set([...Object.values(saved ?? {}), ...Object.values(formations())].map(f => f.label.trim().toLowerCase()));
    const clean = (typeof name === 'string' ? name : '').replace(/\s+/g, ' ').trim().slice(0, maxName).trim();
    const fit = base => {
      for (let n = 1; ; n++) {
        const label = clean && n === 1 ? base : base + ' ' + n;
        if (!taken.has(label.toLowerCase())) return label;
      }
    };
    const label = clean ? fit(clean) : fit('Formation');
    let n = 1;
    while ((saved && ('saved-' + n) in saved) || ('saved-' + n) in formations()) n++;
    return {id: 'saved-' + n, label};
  }

  function ungroup(level, group) {
    const next = clone(level);
    for (const {entity} of entityEntries(next)) if (entity.group === group) {
      for (const key of ['group', 'triggerDx', 'triggerDy', 'delayRight']) delete entity[key];
    }
    return finish('ungroup', 'Ungroup', level, next);
  }

  function extendRight(level, amount) {
    if (!finite(amount) || !(amount > 0)) return noop(level);
    const next = clone(level);
    next.width = Math.min(next.width + amount, maxWidth);
    return finish('extendRight', 'Extend the world', level, next);
  }

  // The world grows upwards as it grows to the right: `top`, the y of the upper edge (0 or less), goes down by `amount`, but never below
  // -2240, five stages high in all (the same limit the level file checks). A step that would pass it is cut short; at the limit nothing changes.
  const minTop = -2240;
  function extendUp(level, amount) {
    if (!finite(amount) || !(amount > 0)) return noop(level);
    const next = clone(level);
    next.top = Math.max(minTop, play().topOf(level) - amount);
    return finish('extendUp', 'Extend the world upwards', level, next);
  }

  // ---- selecting an area, copy and paste ----
  // The stage is 560 px high, and a box dragged on it cannot reach the 562 px floor a ground's body is drawn down to, so a
  // body that goes further counts as ending at the bottom of the stage.
  const stageHeight = 560, maxWidth = 60000;
  // What an area selects and a copy takes: ordinary parts and entities. The set pieces (the niche and its badge, the galleries,
  // the roost's span and perch) belong to the level and stay out.
  const loose = (level, id) => {
    const part = findPart(level, id);
    if (part) return !!part.list && !keepsWhole(level, part.part);
    return !!findEntity(level, id)?.list;
  };
  const gridDown = n => Math.floor(n / grid) * grid;

  // The ids of the loose parts and entities whose body lies fully inside the box {x1, y1, x2, y2} (any two opposite corners).
  // A grouped entity brings its whole group. Parts come first, in drawing order, then entities.
  function itemsIn(level, box) {
    if (!box || !finite(box.x1, box.y1, box.x2, box.y2)) return [];
    const area = {x1: Math.min(box.x1, box.x2), y1: Math.min(box.y1, box.y2), x2: Math.max(box.x1, box.x2), y2: Math.max(box.y1, box.y2)};
    const inside = b => b.x1 >= area.x1 && b.x2 <= area.x2 && b.y1 >= area.y1 && Math.min(b.y2, stageHeight) <= area.y2;
    const parts = partEntries(level).filter(({part, list}) => list && !keepsWhole(level, part) && inside(bodyOf(level, part))).map(({part}) => part.id);
    const hit = entityEntries(level).filter(({entity, list}) => list && inside(boxOf(level, entity))).map(({entity}) => entity);
    const groups = new Set(hit.map(e => e.group).filter(g => g !== undefined));
    return [...parts, ...level.entities.filter(e => hit.includes(e) || (e.group !== undefined && groups.has(e.group))).map(e => e.id)];
  }

  // The loose parts and entities named by the ids, in drawing order, with the mates of a formation (a group is one piece, as when moved).
  function pickItems(level, ids) {
    if (!Array.isArray(ids)) return {parts: [], entities: []};
    const wanted = new Set(ids.filter(id => loose(level, id)));
    const groups = new Set(level.entities.filter(e => wanted.has(e.id) && e.group !== undefined).map(e => e.group));
    return {parts: partEntries(level).filter(e => e.list && wanted.has(e.part.id)).map(e => e.part),
      entities: level.entities.filter(e => wanted.has(e.id) || (e.group !== undefined && groups.has(e.group)))};
  }
  const boxesOf = (level, {parts, entities}) => [...parts.map(p => bodyOf(level, p)), ...entities.map(e => boxOf(level, e))];
  // Where the clip of a selection starts: the top-left of its bounds, rounded down to the grid so that what was drawn on the grid
  // stays on it when pasted. Null when nothing in the list can be copied.
  function cornerOf(level, ids) {
    const boxes = boxesOf(level, pickItems(level, ids));
    return boxes.length ? {x: gridDown(Math.min(...boxes.map(b => b.x1))), y: gridDown(Math.min(...boxes.map(b => b.y1)))} : null;
  }

  // The selection as a clip: plain data {width, height, parts, entities} with coordinates from its corner (see cornerOf). Items
  // keep their ids inside the clip so that a lantern's span still names its stone; paste gives every item a new one. A span that
  // names a part outside the clip is dropped. Null when nothing in the list can be copied.
  function copyItems(level, ids) {
    const picked = pickItems(level, ids), corner = cornerOf(level, ids);
    if (!corner) return null;
    const boxes = boxesOf(level, picked), kept = new Set(picked.parts.map(p => p.id));
    return {width: Math.max(...boxes.map(b => b.x2)) - corner.x, height: Math.max(...boxes.map(b => b.y2)) - corner.y,
      parts: picked.parts.map(p => ({id: p.id, kind: p.kind, layer: layerOf(p), x1: p.x1 - corner.x, x2: p.x2 - corner.x, y: p.y - corner.y,
        ...(p.bottom === undefined ? {} : {bottom: p.bottom - corner.y})})),
      entities: picked.entities.map(e => {
        const c = {...clone(e), x: e.x - corner.x, y: e.y - corner.y};
        for (const key of ['min', 'max']) if (e[key] !== undefined) c[key] = e[key] - corner.x;
        if (e.span !== undefined && !kept.has(e.span)) delete c.span;
        return c;
      })};
  }

  // The placement of a type named by a clip, or undefined for one this builder does not place. Only own entries count.
  const knownPlacement = type => typeof type === 'string' && type !== 'kit' && Object.hasOwn(cards(), type) ? cards()[type].placement
    : typeof type === 'string' && Object.hasOwn(placements, type) ? placements[type] : undefined;
  const plainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const wholeTicks = n => Number.isInteger(n) && n >= 0;
  // Put a clip into the level with its corner at the point (snapped to the grid, never left of the world's start). Every item gets a
  // new id, a formation a new group id. Parts go where they were drawn relative to the corner, on their layers. A standing or hanging
  // entity settles by its placement rule against the level with the pasted parts already in; one that finds no place is left out and
  // named in `notes`. A group's trigger point stays at the same place relative to the corner for every member that is left. The world
  // widens to the right when the paste reaches past its end. A clip with a base line (a stamp) has that line put on the path surface
  // under the pointer, or at the pointer when there is none. Returns {level, undo, ids, notes}: the new ids, parts first.
  function pasteItems(level, clip, point, {label = 'Paste'} = {}) {
    const none = (notes = []) => ({...noop(level), ids: [], notes});
    if (!plainObject(clip) || !finite(clip.width, clip.height) || !Array.isArray(clip.parts) || !Array.isArray(clip.entities) || !plainObject(point) || !finite(point.x, point.y)) return none();
    let at = snap({x: Math.max(0, point.x), y: point.y});
    // A clip with a base line (a stamp) goes where that line lies on the path surface under the pointer, else at the pointer; the
    // height is not snapped, so the base line is exactly on the stone.
    if (finite(clip.base)) {
      const stone = surfaceUnder(level, {x: at.x, y: point.y});
      at = {x: at.x, y: (stone ? stone.y : at.y) - clip.base};
    }
    const right = at.x + clip.width;
    if (right > maxWidth) return none(['The paste would reach past the largest world, so it was not made.']);
    const next = clone(level), ids = [], parts = new Map(), groups = new Map(), left = new Map();
    if (right > next.width) next.width = Math.ceil(right / grid) * grid;
    for (const raw of clip.parts) {
      if (!plainObject(raw) || !['ground', 'shelf', 'block'].includes(raw.kind) || !finite(raw.x1, raw.x2, raw.y) || (raw.bottom !== undefined && !finite(raw.bottom))) continue;
      const x1 = clamp(at.x + Math.min(raw.x1, raw.x2), 0, next.width), x2 = clamp(at.x + Math.max(raw.x1, raw.x2), 0, next.width);
      if (!(x2 - x1 >= minSize)) continue;
      const part = {id: freshId(next, raw.kind), kind: raw.kind, layer: layers.includes(raw.layer) ? raw.layer : 'path', x1, x2, y: at.y + raw.y};
      if (raw.bottom !== undefined) part.bottom = at.y + raw.bottom;
      (raw.kind === 'shelf' ? next.shelves : next.platforms).push(part);
      ids.push(part.id);
      if (typeof raw.id === 'string') parts.set(raw.id, part.id);
    }
    for (const raw of clip.entities) {
      const placement = plainObject(raw) && finite(raw.x, raw.y) ? knownPlacement(raw.type) : undefined;
      if (!placement) continue;
      const want = {x: at.x + raw.x, y: at.y + raw.y}, spot = settle(next, placement, want);
      if (!spot) {
        const reason = placement === 'ceiling' ? 'nothing to hang from there' : 'nothing to stand on there';
        left.set(raw.type + ': ' + reason, (left.get(raw.type + ': ' + reason) ?? 0) + 1);
        continue;
      }
      const e = {id: freshId(next, raw.type), type: raw.type, x: spot.x, y: spot.y};
      if (cardOf(raw.type)) e.face = raw.face === -1 ? -1 : 1;
      for (const key of ['min', 'max']) if (finite(raw[key])) e[key] = at.x + raw[key] + spot.x - want.x;
      if (typeof raw.look === 'string' && /^[A-Za-z0-9_-]{1,30}$/.test(raw.look)) e.look = raw.look;
      for (const key of ['delay', 'delayRight']) if (wholeTicks(raw[key])) e[key] = raw[key];
      if (typeof raw.group === 'string') {
        if (!groups.has(raw.group)) groups.set(raw.group, freshId(next, raw.group.replace(/[^A-Za-z0-9_-]/g, '').replace(/-\d+$/, '').slice(0, 40) || 'group'));
        e.group = groups.get(raw.group);
      }
      // The trigger point is a place in the world: it moves with the corner, so a member that settled elsewhere gets other offsets.
      if (finite(raw.triggerDx, raw.triggerDy)) { e.triggerDx = want.x + raw.triggerDx - spot.x; e.triggerDy = want.y + raw.triggerDy - spot.y; }
      if (raw.type === 'lantern' && parts.has(raw.span)) {
        const stone = surfaceUnder(next, spot);
        if (stone && findPart(next, stone.id)?.list) e.span = stone.id;
      }
      next.entities.push(e); ids.push(e.id);
    }
    const notes = [...left].map(([what, n]) => {
      const [type, reason] = what.split(': ');
      return 'Left out ' + n + ' ' + type + (n === 1 ? '' : 's') + ': ' + reason + '.';
    });
    if (!ids.length) return none(notes);
    const done = finish('paste', label, level, next, {ids, notes});
    return done.refused ? none([done.refused]) : done;
  }

  // ---- the level check ----
  // Warnings about a level: [{id, severity: 'warn'|'info', text, x, y}], worst first, then from left to right. The ids are
  // stable (the same problem keeps its id when something else is edited). Every number about jumps comes from the
  // reach envelope, which the simulation produced; pass {envelope} to use another one.
  // Surfaces are the path stone the courier can stand on, and the open drawbridge, which the crossing's chime lowers.
  // The widest jump to stone `dy` lower, worked out once for each height difference within one check: many surfaces share heights.
  const gapMemo = env => {
    const known = new Map();
    return dy => {
      if (!known.has(dy)) known.set(dy, globalThis.VesperReach.gapAt(env, dy));
      return known.get(dy);
    };
  };
  const standsOn = (surfaces, e) => surfaces.some(f => f.y === e.y && e.x >= f.x1 && e.x <= f.x2);
  const markerNames = {lantern: 'A lantern', badge: 'A badge', bell: 'The finish bell'};
  const warning = (id, severity, text, x, y) => ({id, severity, text, x, y});
  const ceilingClearance = 240;   // how far above a stone a solid may hang and still be a ceiling, not a ledge

  // Stretches of the world with no stone at all, and the stone on either side of each: {x1, x2, left, right}.
  function gapsOf(surfaces) {
    const sorted = [...surfaces].sort((a, b) => a.x1 - b.x1), gaps = [];
    let end = sorted[0]?.x2;
    for (const f of sorted) {
      if (f.x1 > end) gaps.push({x1: end, x2: f.x1, left: sorted.filter(g => g.x2 === end), right: sorted.filter(g => g.x1 === f.x1)});
      end = Math.max(end, f.x2);
    }
    return gaps;
  }
  // Which surfaces can the courier get to from another? A surface can be reached from another when the jump's reach at their height difference spans the horizontal distance
  // between them. A spear step needs a wall for the spear to stick in, about as high as its foothold, near the stone he starts from.
  // LIMITS: this is a graph over surfaces, not a simulated path. Walls and ceilings in the way of a jump are not seen, so
  // it can only err towards "reachable"; a far stone higher than any jump is simply not linked. The level check says so.
  // The links between surfaces: `start` is the stone the courier starts on and `steps(a, b, withSpear)` says whether he can get from a to b.
  // Null when no stone lies under the start.
  function linksOf(level, compiled, surfaces, env, gapAt) {
    const {x, y} = level.start, floors = surfaces.filter(f => x >= f.x1 && x <= f.x2 && f.y >= y);
    const start = floors.reduce((best, f) => !best || f.y < best.y ? f : best, null);
    if (!start) return null;
    const apart = (a, b) => Math.max(0, a.x1 - b.x2, b.x1 - a.x2);
    const foothold = env.spear?.foothold ?? 0;
    // Whether a wall can hold the spear depends on the stone he starts from only.
    const walls = new Map();
    const wall = a => {
      if (!walls.has(a)) walls.set(a, !!env.spear && compiled.solids.some(f => {
        const at = a.y - foothold;
        return at >= f.y - 12 && at <= f.bottom + 12 && [f.x1, f.x2].some(face => face >= a.x1 - 60 && face <= a.x2 + 60);
      }));
      return walls.get(a);
    };
    const steps = (a, b, withSpear) => {
      const dy = b.y - a.y, d = apart(a, b), foot = gapAt(dy);
      if (foot !== null && d <= foot) return true;
      if (!withSpear || !wall(a)) return false;
      const up = gapAt(dy + foothold);
      return up !== null && d <= up;
    };
    return {start, steps};
  }
  // Which surfaces can be reached from his start: `foot` by walking and jumping, `spear` also with a spear step.
  function reachable(links, surfaces) {
    const {start, steps} = links;
    const search = withSpear => {
      const seen = new Set([start]), queue = [start];
      while (queue.length) {
        const a = queue.shift();
        for (const b of surfaces) if (!seen.has(b) && steps(a, b, withSpear)) {seen.add(b); queue.push(b);}
      }
      return seen;
    };
    return {foot: search(false), spear: search(true)};
  }

  // The surface graph the level check reasons over, for tools that place things by it (the enhancer): the stone he can stand on (`compiled`
  // holds the ordinary ones, `surfaces` also the open drawbridge), the stone he starts on, and which stone is reached on foot or only with a spear step.
  // Null when no stone lies under the start. Same limits as the level check: a graph, not a simulated path.
  function reachOf(level, {envelope = globalThis.VesperReach.envelope()} = {}) {
    const compiled = play().compile(level), surfaces = [...compiled.surfaces, ...compiled.decks.slice(-1).filter(Boolean)];
    const links = linksOf(level, compiled, surfaces, envelope, gapMemo(envelope));
    return links ? {compiled, surfaces, start: links.start, ...reachable(links, surfaces)} : null;
  }

  function checkLevel(level, {envelope = globalThis.VesperReach.envelope()} = {}) {
    const compiled = play().compile(level), found = [], gapAt = gapMemo(envelope);
    const surfaces = [...compiled.surfaces, ...compiled.decks.slice(-1).filter(Boolean)];
    const entities = entityEntries(level).map(e => e.entity);
    if (!entities.some(e => e.type === 'bell')) {
      const end = compiled.surfaces.reduce((far, f) => !far || f.x2 > far.x2 ? f : far, null);
      found.push(warning('no-bell', 'warn', 'There is no finish bell, so a run cannot end. Place one from Markers.',
        end ? Math.max(end.x1, end.x2 - 40) : level.start.x, end ? end.y : level.start.y));
    }
    for (const e of entities) {
      if (cardOf(e.type)) {
        for (const w of cardOf(e.type).check(level, e, {envelope})) found.push(warning(w.code + ':' + w.entity, w.severity ?? 'warn', w.message, w.x, w.y));
      } else if (placementOf(e.type) === 'ground' && !standsOn(surfaces, e)) {
        found.push(warning('off-surface:' + e.id, 'warn', (markerNames[e.type] ?? 'This item') + ' is not standing on a path surface.', e.x, e.y));
      }
      // A lantern that names a span lights only for the courier standing on it, at its height, at or past the lantern.
      const span = e.span === undefined ? null : [...level.platforms, ...level.shelves].find(p => p.id === e.span);
      if (e.type === 'lantern' && e.span !== undefined && (!span || span.y !== e.y || e.x > span.x2)) {
        found.push(warning('unlit:' + e.id, 'warn', 'This lantern can never light: the stone it names is gone, at another height or behind it.', e.x, e.y));
      }
    }
    const told = new Set();   // stone another warning already speaks of: the two sides of a gap, a stone holding a badge out of reach
    for (const gap of gapsOf(surfaces)) {
      const width = gap.x2 - gap.x1;
      const allowed = gap.left.flatMap(l => gap.right.map(r => gapAt(r.y - l.y))).filter(n => n !== null);
      if (allowed.length && width > Math.max(...allowed)) {
        found.push(warning('gap:' + Math.round(gap.x1), 'warn',
          'A gap of ' + Math.round(width) + ' px is wider than a running jump (' + Math.floor(Math.max(...allowed)) + ' px at most).',
          (gap.x1 + gap.x2) / 2, gap.left[0].y));
        gap.left.concat(gap.right).forEach(f => told.add(f));
      }
    }
    const links = linksOf(level, compiled, surfaces, envelope, gapAt);
    const badges = entities.filter(e => e.type === 'badge' && standsOn(surfaces, e)), got = badges.length && links && reachable(links, surfaces);
    for (const b of got ? badges : []) {
      const on = surfaces.filter(f => f.y === b.y && b.x >= f.x1 && b.x <= f.x2);
      if (on.some(f => got.foot.has(f))) continue;
      if (on.some(f => got.spear.has(f))) found.push(warning('spear:' + b.id, 'info', 'This badge needs a spear step to reach.', b.x, b.y));
      else { found.push(warning('unreachable:' + b.id, 'warn', 'This badge is out of reach, even with a spear step.', b.x, b.y)); on.forEach(f => told.add(f)); }
    }
    // A stone that no other stone reaches, on foot or with a spear step, and that does not hold the start: a ledge nobody can get to.
    // Whatever stone a jump can come from counts, so a stair of ledges is fine however high; a group of ledges that reach each other
    // but nothing else is not found here (that is the badge check's business). Left out, because something else says it already or
    // it is meant: a stone with an unreachable badge (told by the badge), the stone either side of a gap that is too wide (told by
    // the gap), and a ceiling, a solid whose underside hangs up to 240 px above a stone that lies under it (the bats' lintel).
    if (links) {
      const ids = new Set(), overlaps = (a, b) => Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > 0;
      const ceiling = f => f.bottom !== undefined && !f.oneWay && surfaces.some(a => a !== f && overlaps(a, f) && a.y > f.bottom && a.y - f.bottom <= ceilingClearance);
      for (const f of surfaces) {
        if (f === links.start || told.has(f) || surfaces.some(a => a !== f && links.steps(a, f, true)) || ceiling(f)) continue;
        const id = 'unreachable-ledge:' + Math.round(f.x1) + '@' + f.y;
        if (ids.has(id)) continue;
        ids.add(id);
        found.push(warning(id, 'warn', 'This ledge cannot be reached: no jump or spear step from any other stone gets up here.', (f.x1 + f.x2) / 2, f.y));
      }
    }
    return found.sort((a, b) => (a.severity === 'warn' ? 0 : 1) - (b.severity === 'warn' ? 0 : 1) || a.x - b.x);
  }

  // ---- undo ----
  // A history is plain data: {limit, records}. All its functions return a new history.
  const history = (limit = 100) => ({limit, records: []});
  // Add the undo record of an edit. A refused edit (null) is not recorded and changes nothing. Edits of one gesture (a drag,
  // an erase stroke) pass the same `gesture` id: an edit joins the last record only if that record carries the same id,
  // so one undo takes the whole gesture back, and a refused edit can never make a later edit join an older gesture.
  function record(h, rec, {gesture} = {}) {
    if (!rec) return h;
    if (gesture !== undefined && h.records.at(-1)?.gesture === gesture) return h;
    const entry = gesture === undefined ? rec : {...rec, gesture};
    return {...h, records: [...h.records, entry].slice(-h.limit)};
  }
  // The last edit taken back: {history, level, record}, or null when there is nothing to undo.
  function undo(h) {
    const rec = h.records.at(-1);
    return rec ? {history: {...h, records: h.records.slice(0, -1)}, level: rec.before, record: rec} : null;
  }

  globalThis.VesperBuilder = Object.freeze({grid, minSize, snap, addPart, erase, hitTest, boundsOf, movePart, resizePart, setLayer, setLayerOf, removeItem,
    itemsIn, cornerOf, copyItems, pasteItems, settle, placeEntity, placeFormation, formationFrom, moveItems, removeItems, formationKey, loadFormations, saveFormations, nameFormation, ungroup, extendRight, extendUp, minTop, checkLevel, reachOf, history, record, undo});
})();
