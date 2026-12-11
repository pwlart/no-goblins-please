// The level builder's core: pure edit operations on level data (level-data.js). Nothing here touches
// the DOM or the simulation state. Load it after play.js and monsters.js.
//
// Every edit takes a level and returns {level, undo, ...extras}. The level is a new structural copy;
// the input is never changed, so deep-frozen VesperLevels data is safe to pass in. `undo` is a plain record
// {op, label, before} that holds the previous level, so undoing gives that level back exactly. An edit that
// would change nothing (or is refused) returns the same level and `undo: null`.
//
// Items are found by id. Parts (ground, shelf, block) and entities share one id space, so the same calls
// move or delete either. The set pieces of the crossing are parts and entities too, with limits:
// the niche, the watch gallery and the belfry gallery can be moved, resized and recoloured but not cut or deleted,
// and the roost's span and perch can be cut but never deleted, so the level always compiles.
(() => {
  'use strict';
  const grid = 10, minSize = 10, stageFloor = 562, layers = ['path', 'back', 'front'];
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
    {part: level.watch.gallery, list: null},
    ...level.belfry.gallery.map(part => ({part, list: null})),
    {part: level.niche, list: null},
  ];
  const entityEntries = level => [
    ...level.entities.map(entity => ({entity, list: level.entities})),
    ...(level.niche.badge ? [{entity: level.niche.badge, list: null}] : []),
  ];
  const findPart = (level, id) => partEntries(level).find(e => e.part.id === id);
  const findEntity = (level, id) => entityEntries(level).find(e => e.entity.id === id);
  // The roost needs its span and its perch, so they may be cut but not removed.
  const keepsWhole = (level, part) => part.id === level.roost.span || part.id === level.roost.perch;
  const layerOf = part => part.layer ?? 'path';

  // The area a click hits. Ground fills down to the floor of the stage, a block to its bottom, a shelf is a thin board.
  function bodyOf(level, part) {
    const {x1, x2, y} = part;
    if (part.kind === 'ground') return {x1, x2, y1: y, y2: Math.max(stageFloor, y + level.capDepth)};
    if (part.kind === 'block') return {x1, x2, y1: y, y2: part.bottom ?? y + level.capDepth};
    return {x1, x2, y1: y - boardAbove, y2: y + boardBelow};
  }
  // Entities that are not monster cards. Boxes reach from the feet (y) up, except the air-borne ring around its centre.
  const bodies = {lantern: {half: 14, up: 56}, badge: {half: 14, up: 40}, bell: {half: 16, up: 56}, ring: {half: 16, up: 16, down: 16}};
  const placements = {lantern: 'ground', badge: 'ground', bell: 'ground', ring: 'air'};
  const placementOf = type => cards()[type]?.placement ?? placements[type];
  function boxOf(level, e) {
    const card = cards()[e.type], box = card?.hitBox(card.create(e, level));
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
  // Where a thing of this placement ends up when put at the point, or null when a standing thing has no stone to stand on.
  function settle(level, placement, point) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
    if (placement === 'air') return {x: clamp(point.x, 0, level.width), y: point.y};
    if (point.x < 0 || point.x > level.width) return null;
    const surface = surfaceUnder(level, point);
    return surface ? {x: point.x, y: surface.y} : null;
  }

  // ---- making edits ----
  const noop = level => ({level, undo: null});
  // The edit changed the level or it did not: an edit that leaves the data as it was has nothing to undo.
  function finish(op, label, before, after, extra = {}) {
    return json(before) === json(after) ? noop(before) : {level: after, undo: {op, label, before}, ...extra};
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
  // The eraser. Entities under it go first, and only they. Otherwise every part it touches is cut in two where its centre
  // is inside the part, and removed whole where only its edge reaches.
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
        if (within(bodyOf(next, entry.part), point)) cut(next, entry, point.x, reach); else drop(next, entry);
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
    const {entity} = found, mates = entityEntries(next).map(e => e.entity).filter(e => entity.group ? e.group === entity.group : e === entity);
    const spots = mates.map(e => settle(next, placementOf(e.type), {x: e.x + dx, y: e.y + dy}));
    if (spots.includes(null)) return noop(level);
    mates.forEach((e, i) => {
      const along = spots[i].x - e.x;
      for (const key of ['min', 'max']) if (e[key] !== undefined) e[key] += along;
      e.x = spots[i].x; e.y = spots[i].y;
    });
    return finish('movePart', 'Move', level, next);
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

  const baseEntity = (level, type, id, spot) => ({id, type, x: spot.x, y: spot.y, ...(cards()[type] ? {face: 1} : {})});
  // Put a monster, marker or goody at the click. Standing types snap onto the path surface under it; air types stay put.
  // A standing thing with no stone under the click is refused. A lantern gets no span; it counts once the courier passes it.
  function placeEntity(level, type, point) {
    const placement = placementOf(type), spot = placement && settle(level, placement, point);
    if (!spot) return noop(level);
    const next = clone(level), id = freshId(next, type);
    next.entities.push(baseEntity(next, type, id, spot));
    return finish('placeEntity', 'Place ' + type, level, next, {id});
  }

  // Place the members of a formation as one group around the click. Every member must find stone to stand on, or none is placed.
  function placeFormation(level, formationId, point) {
    const formation = formations()[formationId];
    if (!formation) return noop(level);
    const spots = formation.members.map(m => settle(level, placementOf(m.card), {x: point.x + m.dx, y: point.y + m.dy}));
    if (spots.includes(null)) return noop(level);
    const next = clone(level), group = freshId(next, formationId), ids = [];
    formation.members.forEach((m, i) => {
      const id = freshId(next, m.card);
      next.entities.push({...baseEntity(next, m.card, id, spots[i]), face: m.face ?? 1, ...(m.delay ? {delay: m.delay} : {}), group});
      ids.push(id);
    });
    return finish('placeFormation', 'Place ' + formation.label, level, next, {group, ids});
  }

  function ungroup(level, group) {
    const next = clone(level);
    for (const {entity} of entityEntries(next)) if (entity.group === group) delete entity.group;
    return finish('ungroup', 'Ungroup', level, next);
  }

  function extendRight(level, amount) {
    if (!finite(amount) || !(amount > 0)) return noop(level);
    const next = clone(level);
    next.width += amount;
    return finish('extendRight', 'Extend the world', level, next);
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

  globalThis.VesperBuilder = Object.freeze({grid, minSize, snap, addPart, erase, hitTest, boundsOf, movePart, resizePart, setLayer, removeItem,
    placeEntity, placeFormation, ungroup, extendRight, history, record, undo});
})();
