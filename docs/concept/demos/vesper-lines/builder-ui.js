// The level builder's interface. create() is the editor: tools, the selection and a pointer gesture machine over the
// pure edit operations in builder.js, working on a running state (VesperPlay.create) and nothing else. mount() wires one
// editor to the page: toolbar, palette, the overlay with ghosts, handles and the reach of a jump, the level check list and
// the mouse and keyboard. Load it after builder.js and reach.js. Nothing here runs until the shell starts the builder tool (mount), and Node can load the file to test the editor.
(() => {
  'use strict';
  const W = 1280, H = 560;            // the stage's design size; the canvas shows it at any pixel size
  const reach = 8, eraser = 12;       // how close to an edge a handle grabs, and the eraser's radius (world px)
  const nearEnd = 350, growBy = 600;  // the world grows by growBy when the courier is nearEnd from its right end
  const nearTop = 200, growUpBy = 280; // and upwards by growUpBy when his head or a new part comes within nearTop of its top
  const B = () => globalThis.VesperBuilder, P = () => globalThis.VesperPlay;
  const clone = value => structuredClone(value);
  const trailEvery = 4, trailMax = 1500, trailFade = 120, markNear = 40;  // the run trail: a point every 4 ticks, at most 1500, a finished one fades for 120 ticks; marks within 40 px of each other are one
  const markTime = 2000;              // how long the ring around a spot from the level check stays, in ms
  const layerColour = {path: '#4a86ff', back: '#a0a0a0', front: '#b070f0'};

  // The stage canvas shows world x from `cam` across 1280 design pixels and world y from `camY` (0 or negative) across 560, whatever its CSS size.
  const toWorld = (rect, cam, camY, clientX, clientY) => ({x: (clientX - rect.left) / rect.width * W + cam, y: (clientY - rect.top) / rect.height * H + camY});
  const toClient = (rect, cam, camY, p) => ({x: rect.left + (p.x - cam) / W * rect.width, y: rect.top + (p.y - camY) / H * rect.height});
  const needsRoom = (level, player) => level.width - player.x < nearEnd;
  // Is his head within nearTop of the top of the level? (`bodyHeight` is his height standing; the feet are at player.y.)
  const needsHeadroom = (level, player) => Number.isFinite(player?.y) && player.y - (level.bodyHeight ?? 0) < P().topOf(level) + nearTop;
  // Points from a to b, at most 8 px apart, so a fast eraser stroke leaves no gaps. a itself is left out.
  function along(a, b) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
    return Array.from({length: n}, (_, i) => ({x: a.x + (b.x - a.x) * (i + 1) / n, y: a.y + (b.y - a.y) * (i + 1) / n}));
  }

  // What a key press means to the editor, or null: Ctrl+Z (Cmd+Z) undoes, Ctrl+C copies, Ctrl+V pastes, Ctrl+D duplicates, Delete and
  // Backspace remove the selection. None of them does anything while the focus is in a form field, where the same keys belong to the field.
  const modified = {z: 'undo', c: 'copy', v: 'paste', d: 'duplicate'};
  function keyCommand(e) {
    if (e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return null;
    const modifier = e.ctrlKey || e.metaKey;
    if (modifier && !e.shiftKey && Object.hasOwn(modified, e.key.toLowerCase())) return modified[e.key.toLowerCase()];
    return (e.key === 'Delete' || e.key === 'Backspace') && !modifier ? 'remove' : null;
  }
  const autosaveDelay = 500;
  const defer = (fn, ms) => { const handle = setTimeout(fn, ms); handle?.unref?.(); return handle; };
  const ownId = /^[A-Za-z0-9_-]{1,60}$/;
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const contentOf = ({id, label, explain, ...rest}) => JSON.stringify(rest);   // what makes two saved formations or stamps the same
  // A small read-only view of an editor and its world for the browser checks. `s` is null until a world exists.
  function snapshot(s, st, {camera, cameraY = 0, tint, active, reachDrawn = null, warnings = [], marked = !!st.mark, aids = {trail: 0, fading: 0, marks: []}}) {
    return clone({level: s?.level ?? null, player: s ? {x: s.player.x, y: s.player.y, grounded: s.player.grounded} : null,
      retries: s?.retries ?? 0, ticks: s?.ticks ?? 0, speed: st.speed, camera, cameraY, monsters: s ? s.monsters.map(m => ({id: m.id, x: m.x, y: m.y})) : [],
      levelKey: st.levelKey, confirm: st.confirm?.kind ?? null, tool: st.tool, layer: st.layer, god: st.god, selection: st.selection, clip: st.clip ? st.clip.parts.length + st.clip.entities.length : 0, undoDepth: st.history.records.length, tint,
      note: st.note, active, reach: st.reach, reachDrawn, trailOn: st.trailOn, trail: aids.trail, fading: aids.fading, marks: aids.marks, warnings: warnings.map(w => w.id),
      look: s?.look ? {x: s.look.x, ...(s.look.y === undefined ? {} : {y: s.look.y})} : null, mark: st.mark && marked ? {id: st.mark.id, x: st.mark.x, y: st.mark.y} : null});
  }

  // `world()` returns the running state the editor works on; `changed()` is called after anything the page should redraw,
  // `hovered()` (default: the same) when only the pointer moved; `now()` is the clock for the ring around a spot;
  // `storage` is where everything is kept (a localStorage-like object, or none for this session only); `open({key, level})` is
  // called when another level is opened and the page has to start a run on it; `schedule(fn, ms)` and `unschedule(handle)` time the autosave.
  // All level changes go through VesperBuilder and VesperPlay.rebuild; the courier is never reset.
  function create({world, changed = () => {}, hovered = changed, now = () => performance.now(), storage = null, open = () => {}, schedule = defer, unschedule = clearTimeout, jumped = () => {}}) {
    // `selection` is the list of selected ids, parts and entities, in the order they were picked; empty when nothing is selected.
    // `clip` is what Copy took (this page only, no system clipboard); `pointer` is the last place the pointer was on the stage, kept as
    // its distance from the left and top edges of the view, so a paste lands under it even when the view has moved since.
    // `jumped()` tells the page that the view is sent somewhere (Test from here, Show, the minimap, Back to courier): it snaps there.
    const ed = {levelKey: 'crossing', confirm: null, renaming: null, tool: 'select', item: null, layer: 'path', god: true, reach: true, selection: [], clip: null, pointer: null, note: '', history: B().history(), gestures: 0, drag: null, hover: null, mark: null, speed: 1, headTop: 0, trailOn: true};
    const selectedIds = () => [...ed.selection];
    // Drop selected ids the level no longer has (after an undo).
    function prune() { ed.selection = ed.selection.filter(id => B().boundsOf(level(), id)); }
    const rememberPointer = p => { const s = world(); if (s) ed.pointer = {dx: p.x - P().cameraX(s), y: p.y - P().cameraY(s)}; };
    // ---- the run trail and the fall marks: aids of the builder, kept here and nowhere else ----
    // They are not part of the level, the play state, an autosave, a saved level, a stamp or an exported file, and an edit or an undo does not touch them.
    // `trail` is the courier's feet every 4 ticks since the last respawn, lantern or Test from here; `fading` is the trail before that, for 120 ticks.
    // `marks` are the places of a fall or a catch, {x, y, kind, count}. `seen` is what the last tick() saw of the state: the courier's place and what a respawn would change.
    let trail = [], fading = null, marks = [], seen = null;
    const restartTrail = ticks => { if (trail.length) fading = {points: trail, until: ticks + trailFade}; trail = []; };
    function mark(x, y, kind) {
      const near = marks.find(m => m.kind === kind && Math.hypot(m.x - x, m.y - y) <= markNear);
      if (near) near.count++; else marks.push({x, y, kind, count: 1});
    }
    // Called from tick(). The play state does not say why a respawn happened; what can be seen is the place one tick before it. He counts as
    // fallen when that place was within six fastest fall steps of `fallY` (the page can step up to six ticks between two calls; the only way down there is the fall); anything else (a monster's
    // touch, a hit) is a catch. With god mode on only a fall can respawn him.
    function watch(s) {
      if (!seen || seen.state !== s || s.ticks < seen.ticks) { trail = []; fading = null; seen = {state: s, ticks: s.ticks, quarter: Math.floor(s.ticks / trailEvery), retries: s.retries, checkpoint: s.checkpoint, at: null}; }
      else if (s.retries > seen.retries) {
        const at = seen.at ?? s.player, fell = at.y + 6 * 1400 / P().hz > s.level.fallY;
        mark(at.x, at.y, fell ? 'fall' : 'caught');
        restartTrail(s.ticks); seen.quarter = Math.floor(s.ticks / trailEvery);
      } else if (s.checkpoint > seen.checkpoint) { restartTrail(s.ticks); seen.quarter = Math.floor(s.ticks / trailEvery); }
      else if (Math.floor(s.ticks / trailEvery) > seen.quarter) {
        seen.quarter = Math.floor(s.ticks / trailEvery);
        trail.push({x: s.player.x, y: s.player.y});
        if (trail.length > trailMax) trail.shift();
      }
      if (fading && s.ticks >= fading.until) fading = null;
      seen.ticks = s.ticks; seen.retries = s.retries; seen.checkpoint = s.checkpoint; seen.at = {x: s.player.x, y: s.player.y};
    }
    const aids = () => ({trail: trail.length, fading: fading?.points.length ?? 0, marks: clone(marks)});
    const clearAids = () => { trail = []; fading = null; marks = []; seen = null; };
    function clearMarks() { marks = []; changed(); }
    function setTrail(on) { ed.trailOn = !!on; changed(); }
    const L = () => globalThis.VesperLevelFile, file = L().store(storage), keys = L().keys;
    // The keys whose last write failed: the "nothing is saved" line shows while any is left, and goes when a write of it works again.
    const failedKeys = new Set();
    const put = (key, value) => { if (file.write(key, value)) failedKeys.delete(key); else failedKeys.add(key); };
    // Saved formations: {id: formation}, read once from storage. `formNote` is the one line the bar shows about them.
    const loaded = B().loadFormations(file);
    let saved = loaded.formations, formNote = loaded.note;
    const level = () => world().level;
    const clean = (value, fallback) => L().cleanName(value, fallback);

    // ---- what is kept: autosaved edits of the built-in levels, My levels, saved stamps, the level opened last ----
    // Maps, so that no id out of storage can ever be a special key of an object.
    const builtins = () => {
      const l = globalThis.VesperLevels ?? {};
      return [['crossing', 'The crossing', l.crossing, ''], ['yard', 'Practice yard', l.practiceYard, 'A short level with a lesson in every stretch: jump, crouch, sneak, throw, spear'],
        ['monsters', 'Monster yard', l.monsterYard, 'Three monsters and two formations, one stretch each, with a lantern before every stretch: bellbat, thurible, moth, bat ceiling, moth trio'],
        ['tower', 'Bell tower', l.bellTower, 'A climb three stages high over ledges, shelves and blocks: a thurible, a Bat ceiling and a gargoyle on the way, a lantern at each stage, and on top the Bell Warden that guards the finish bell'],
        ['crypt', 'Crypt walk', l.cryptWalk, 'One of each of the six newest monsters, one stretch each, with a lantern before every stretch: guardian, mimic, hollow, thief, ember censer, spire fiend'],
        ['beetle', 'Beetle road', l.beetleRoad, 'The scarab, the small scarab and their escort, one stretch each, with a lantern before every stretch: a lone scarab, a small scarab between two walls, a scarab at a gap, the escort']]
        .filter(entry => entry[2]).map(([key, label, base, title]) => ({key, label, base, title}));
    };
    const builtin = key => builtins().find(entry => entry.key === key);
    const entriesOf = raw => isObject(raw) ? Object.entries(raw) : [];
    const auto = new Map(entriesOf(file.read(keys.autosave)));
    const own = new Map(), stamps = new Map();
    // Entries that fail the check (a level from a newer builder, one past today's limits) are kept as they were and written back with the rest.
    const skippedRaw = {levels: {}, stamps: {}};
    let skippedOwn = 0;
    for (const [id, entry] of entriesOf(file.read(keys.levels))) {
      const checked = ownId.test(id) && isObject(entry) && typeof entry.name === 'string' && L().checkLevel(entry.level);
      if (checked?.ok) own.set(id, {name: clean(entry.name, 'My level'), level: checked.level, saved: Number.isFinite(entry.saved) ? entry.saved : 0});
      else { skippedOwn++; skippedRaw.levels[id] = entry; }
    }
    for (const [id, entry] of entriesOf(file.read(keys.stamps))) {
      const checked = ownId.test(id) && !Object.hasOwn(globalThis.VesperLevels?.stamps ?? {}, id) && isObject(entry) && entry.id === id && L().checkClip(entry);
      if (checked?.ok && typeof entry.label === 'string') stamps.set(id, {id, label: clean(entry.label, 'Stamp'), explain: typeof entry.explain === 'string' ? entry.explain.slice(0, 300) : '', ...checked.clip});
      else skippedRaw.stamps[id] = entry;
    }
    const writeOwn = () => put(keys.levels, {...skippedRaw.levels, ...Object.fromEntries(own)});
    const writeStamps = () => put(keys.stamps, {...skippedRaw.stamps, ...Object.fromEntries(stamps)});
    const writeAuto = () => put(keys.autosave, Object.fromEntries(auto));
    const ownKey = id => 'own:' + id;
    const ownOf = key => typeof key === 'string' && key.startsWith('own:') && own.has(key.slice(4)) ? key.slice(4) : null;
    const known = key => !!builtin(key) || ownOf(key) !== null;
    const levelName = () => ownOf(ed.levelKey) !== null ? own.get(ownOf(ed.levelKey)).name : builtin(ed.levelKey)?.label ?? 'Level';
    const taken = (name, except) => [...own].some(([id, entry]) => id !== except && entry.name.toLowerCase() === name.toLowerCase());
    // A name that is free among My levels: "Name", then "Name 2", "Name 3" and so on.
    function freeName(name, except = null) {
      const base = clean(name, 'My level');
      for (let n = 1; ; n++) {
        const candidate = n === 1 ? base : (base.slice(0, 56).trim() + ' ' + n);
        if (!taken(candidate, except)) return candidate;
      }
    }
    const freeId = (map, prefix, aside) => { for (let n = 1; ; n++) if (!map.has(prefix + n) && !Object.hasOwn(aside, prefix + n)) return prefix + n; };

    // Autosave: the current level is written 500 ms after the last edit, and when the builder is left. A built-in level goes under its
    // key in the autosave table; an own level into its own entry. Nothing is written when nothing changed.
    let dirty = false, timer = null;
    function flush() {
      if (timer !== null) { unschedule(timer); timer = null; }
      if (!dirty || !world()) return;
      dirty = false;
      const copy = clone(level()), id = ownOf(ed.levelKey);
      if (id !== null) { own.set(id, {...own.get(id), level: copy, saved: Date.now()}); writeOwn(); }
      else { auto.set(ed.levelKey, copy); writeAuto(); }
      changed();
    }
    function touch() {
      dirty = true;
      if (timer !== null) unschedule(timer);
      timer = schedule(() => { timer = null; flush(); }, autosaveDelay);
    }
    // The line the bar shows when nothing is being kept: storage that is missing or blocked, or a write that failed.
    const storageNote = () => file.available && !failedKeys.size ? '' : 'Nothing is being saved in this browser. Export your level to keep it.';
    // The world only grows: a level from before keeps the width the courier has already reached.
    // The same goes for the height he has reached: the level never gets lower than where his head made it grow (`headTop`). The height a
    // drawn part made it grow by goes back with that part, so an edit and its undo are exact.
    const keepWidth = back => {
      const top = Math.min(P().topOf(back), ed.headTop);
      return {...back, ...(back.width < level().width ? {width: level().width} : {}), ...(top < P().topOf(back) ? {top} : {})};
    };
    // The level after growing upwards, 280 px at a time, as far as his head needs (`head`) and as far as a part just drawn needs (`part`);
    // null if it does not need to grow. Parts that are moved, pasted or stamped never ask for height: only the draw tools do. His head asks
    // only in a level that is already taller than the stage: the top of a level one stage high is the camera's limit, not a wall, and the
    // crossing's courier on his highest stone must not make the level grow (a part drawn up there does, and from then on his head does too).
    function grownUp(next, {part = null, head = true} = {}) {
      const s = world();
      let level = next;
      for (;;) {
        const top = P().topOf(level);
        if (!((head && top < 0 && needsHeadroom(level, s.player)) || (part && part.y < top + nearTop))) break;
        const result = B().extendUp(level, growUpBy);
        if (!result.undo) break;
        level = result.level;
      }
      return level === next ? null : level;
    }
    // A drag in progress goes on from the grown level, so its next step does not give the old size back.
    function showGrown(next) {
      show(next);
      if (ed.drag?.start) ed.drag.start = {...ed.drag.start, ...(next.top === undefined ? {} : {top: next.top})};
    }
    function show(next) { // put an edited level on the state
      const s = world();
      if (s.level === next) return false;
      s.level = next; P().rebuild(s);
      return true;
    }
    // A pure edit's result: show its level (an edit refused part way through a drag shows the level the drag began with)
    // and keep its undo record. Edits of one gesture share an id, so one undo takes the whole gesture back.
    function edit(result, gesture) {
      const moved = show(result.level);
      if (moved && result.undo?.op === 'addPart') {
        const grown = grownUp(result.level, {part: P().partsOf(result.level).find(q => q.id === result.id), head: false});
        if (grown) showGrown(grown);
      }
      if (result.undo) ed.history = B().record(ed.history, result.undo, {gesture});
      if (moved) { prune(); touch(); changed(); }   // an edit can take selected things away (an eraser stroke, a cut)
      return !!result.undo;
    }
    const finish = () => {ed.drag = null; changed();};

    function setTool(tool) {ed.tool = tool; ed.item = null; ed.drag = null; ed.note = ''; changed();}
    function setItem(item) {ed.tool = 'place'; ed.item = item; ed.drag = null; ed.note = ''; changed();}
    function setGod(on) {
      ed.god = on; world().god = on; ed.note = '';
      if (!on) {ed.drag = null; ed.selection = []; ed.hover = null;}
      changed();
    }
    function setReach(on) {ed.reach = on; changed();}
    function reset() {ed.history = B().history(); ed.selection = []; ed.pointer = null; ed.drag = null; ed.note = ''; ed.mark = null; ed.confirm = ed.renaming = null; ed.headTop = 0;}

    // The handle of the selected part under the point: its right edge resizes the width, a block's bottom edge its height.
    const soleId = () => ed.selection.length === 1 ? ed.selection[0] : null;
    function handleAt(p) {
      const box = soleId() && B().boundsOf(level(), soleId());
      if (!box || box.what !== 'part') return null;
      const r = Math.min(reach, (box.x2 - box.x1) / 3);
      if (box.kind === 'block' && Math.abs(p.y - box.y2) <= r && p.x >= box.x1 && p.x < box.x2 - r) return 'height';
      return Math.abs(p.x - box.x2) <= r && p.y >= box.y1 - r && p.y <= box.y2 + r ? 'width' : null;
    }
    function place(p) {
      const at = B().snap(p), {item} = ed;
      if (item.kind === 'stamp') { placeStamp(item, at); return; }
      const result = item.kind === 'formation' ? B().placeFormation(level(), item.formation ?? item.id, at) : B().placeEntity(level(), item.type, at);
      if (edit(result)) {ed.selection = [result.id ?? result.ids[0]]; ed.note = '';}
      else ed.note = result.refused ?? 'Nothing to stand on there. Click on or above a path surface.';
      changed();
    }

    // The mouse. down() returns true when it took the press.
    // Shift-click on a part or an entity adds it to the selection or takes it out.
    function toggle(id) {
      ed.selection = ed.selection.includes(id) ? ed.selection.filter(other => other !== id) : [...ed.selection, id];
    }
    // A box smaller than this (world px, each way) is a click, not an area.
    const clickSize = 4;
    function down(p, {shift = false} = {}) {
      if (!ed.god || ed.drag) return false;
      const gesture = ++ed.gestures;
      ed.note = ''; ed.hover = p; rememberPointer(p);
      if (ed.tool === 'place') {place(p); return true;}
      if (ed.tool === 'eraser') {
        ed.drag = {kind: 'erase', gesture, last: p};
        edit(B().erase(level(), p, eraser), gesture);
      } else if (ed.tool === 'select') {
        const handle = shift ? null : handleAt(p), hit = handle ? null : B().hitTest(level(), p);
        if (shift && hit) toggle(hit.id);
        else if (!handle && !hit) {
          // Empty stage: a box. Shift keeps what is selected and adds the area to it.
          ed.drag = {kind: 'box', from: p, to: p, gesture, keep: shift ? [...ed.selection] : []};
          ed.selection = [...ed.drag.keep];
        } else {
          // Pressing one of several selected items keeps the selection, so a drag moves them all.
          if (!handle && !ed.selection.includes(hit.id)) ed.selection = [hit.id];
          ed.drag = {kind: handle ?? 'move', id: soleId() ?? ed.selection[0], ids: selectedIds(), from: p, start: level(), gesture};
        }
      } else ed.drag = {kind: 'draw', from: B().snap(p), to: B().snap(p), gesture};
      changed();
      return true;
    }
    function move(p) {
      ed.hover = p; rememberPointer(p);
      const d = ed.drag;
      if (d?.kind === 'draw') d.to = B().snap(p);
      else if (d?.kind === 'box') d.to = p;
      else if (d?.kind === 'erase') {
        for (const q of along(d.last, p)) edit(B().erase(level(), q, eraser), d.gesture);
        d.last = p;
      } else if (!d) {
        hovered(); return;
      } else {
        // Every step starts again from the level the drag began with, so a refused step shows that level, never a half move.
        const by = B().snap({x: p.x - d.from.x, y: p.y - d.from.y}), at = B().snap(p), box = B().boundsOf(d.start, d.id);
        edit(d.kind === 'move' ? B().moveItems(d.start, d.ids, by.x, by.y)
          : d.kind === 'width' ? B().resizePart(d.start, d.id, {width: at.x - box.x1})
          : B().resizePart(d.start, d.id, {height: at.y - box.y1}), d.gesture);
      }
      changed();
    }
    function up(p) {
      const d = ed.drag;
      if (!d) return;
      move(p);
      if (d.kind === 'draw') {
        const {from, to} = d, spec = ed.tool === 'block' ? {kind: 'block', x1: from.x, x2: to.x, y: from.y, bottom: to.y} : {kind: ed.tool, x1: from.x, x2: to.x, y: from.y};
        const result = B().addPart(level(), {...spec, layer: ed.layer});
        if (!edit(result)) ed.note = result.refused ?? 'Drag a little further to draw a part.';
      } else if (d.kind === 'box') {
        // A click on empty stage selects nothing (with Shift it changes nothing); a box takes what lies fully inside it.
        const big = Math.abs(d.to.x - d.from.x) >= clickSize || Math.abs(d.to.y - d.from.y) >= clickSize;
        if (big) ed.selection = [...new Set([...d.keep, ...B().itemsIn(level(), {x1: d.from.x, y1: d.from.y, x2: d.to.x, y2: d.to.y})])];
      } else if (d.start && d.start === level() && ed.history.records.at(-1)?.gesture === d.gesture) {
        ed.history = {...ed.history, records: ed.history.records.slice(0, -1)}; // the drag ended where it began: nothing to undo
      }
      finish();
    }
    // The gesture is abandoned (pointercancel): a drawing is dropped, an edit made so far is taken back and not recorded.
    function cancel() {
      const d = ed.drag;
      if (!d) return;
      const rec = ed.history.records.at(-1);
      if (d.kind === 'box') ed.selection = [...d.keep];
      else if (d.kind !== 'draw' && rec?.gesture === d.gesture) {
        ed.history = {...ed.history, records: ed.history.records.slice(0, -1)};
        show(keepWidth(rec.before));
        prune(); touch();
      }
      finish();
    }
    const leave = () => {ed.hover = null; changed();};

    function undo() {
      if (!ed.god) return false;
      const taken = B().undo(ed.history);
      if (!taken) return false;
      ed.history = taken.history;
      const back = keepWidth(taken.level);
      show(back);
      prune(); touch();
      ed.note = '';
      finish();
      return true;
    }
    function remove() {
      if (!ed.god || !ed.selection.length) return false;
      const ids = selectedIds(), result = ids.length > 1 ? B().removeItems(level(), ids) : B().removeItem(level(), ids[0]);
      if (edit(result)) ed.selection = []; else ed.note = ids.length > 1 ? 'A set piece of the level is in the selection and cannot be deleted.' : 'This piece is a set piece of the level and cannot be deleted.';
      changed();
      return !!result.undo;
    }
    // The group of the first selected entity that has one. Ungroup lets the members of a formation be moved and deleted one by one.
    const groupOfSelection = () => level().entities.find(e => ed.selection.includes(e.id) && e.group !== undefined)?.group;
    const canUngroup = () => ed.god && groupOfSelection() !== undefined;
    function ungroup() {
      if (!canUngroup()) return false;
      const done = edit(B().ungroup(level(), groupOfSelection()));
      ed.note = ''; changed();
      return done;
    }
    // ---- saved formations ----
    const formationId = {id: '_', label: '_'};
    const canSaveFormation = () => ed.god && Object.keys(saved).length < L().limits.formations && !!B().formationFrom(level(), selectedIds(), formationId);
    // Save the selected monsters as a formation under this name (see VesperBuilder.nameFormation for the fallbacks). Not an edit of the level.
    function saveFormation(name) {
      if (ed.god && Object.keys(saved).length >= L().limits.formations) { say('There is room for ' + L().limits.formations + ' saved formations. Remove one first.'); return null; }
      if (!canSaveFormation()) return null;
      const formation = B().formationFrom(level(), selectedIds(), B().nameFormation(saved, name));
      saved = {...saved, [formation.id]: formation};
      persist();
      ed.note = ''; changed();
      return formation;
    }
    const persist = () => {if (B().saveFormations(file, saved)) { formNote = ''; failedKeys.delete(B().formationKey); } else { failedKeys.add(B().formationKey); formNote = B().loadFormations(null).note; }};
    function removeFormation(id) {
      if (!Object.hasOwn(saved, id)) return false;
      const {[id]: gone, ...rest} = saved;
      saved = rest; persist();
      if (ed.item?.id === id) {ed.item = null; ed.tool = 'select';}
      changed();
      return true;
    }
    // The built-in formations, then the saved ones (marked `saved`), each as {id, label, explain, members, saved}.
    const formations = () => [...Object.values(globalThis.VesperFormations).map(f => ({...f, saved: false})), ...Object.values(saved).map(f => ({...f, saved: true}))];
    // ---- stamps: built-in ones from the level data, saved ones from storage; both are clips ----
    const builtinStamps = () => Object.values(globalThis.VesperLevels?.stamps ?? {});
    // Every stamp as {id, label, explain, clip, saved}; `clip` is the stamp itself (it carries its own base line when it has one).
    const stampList = () => [...builtinStamps().map(t => ({id: t.id, label: t.label, explain: t.explain, clip: t, saved: false})),
      ...[...stamps.values()].map(t => ({id: t.id, label: t.label, explain: t.explain, clip: t, saved: true}))];
    // A stamp is placed like a paste: one undo step, and what was placed is selected. Its base line lands on the stone under the click.
    function placeStamp(item, at) {
      putClip(item.clip, at, 'Place ' + item.label);
    }
    const canSaveStamp = () => ed.god && stamps.size < L().limits.stamps && !!(ed.selection.length && B().copyItems(level(), ed.selection));
    // The selection as a saved stamp under this name; a name that is taken (by a saved or a built-in stamp) gets a number. Not an edit
    // of the level. The clip goes through the same check as a stamp in a file, so what is kept always opens again.
    function saveStamp(name) {
      if (ed.god && stamps.size >= L().limits.stamps) { say('There is room for ' + L().limits.stamps + ' stamps. Remove one first.'); return null; }
      if (!canSaveStamp()) return null;
      const clip = B().copyItems(level(), ed.selection);
      // The base line of a saved stamp is the lowest stone or foot in it (not the stage floor a ground's body runs to), so that it lands
      // on the surface under the pointer like the built-in ones.
      clip.base = Math.max(0, ...clip.parts.map(q => q.bottom ?? q.y), ...clip.entities.map(e => e.y));
      const checked = L().checkClip(clip);
      if (!checked.ok) { say('This selection cannot be saved as a stamp: ' + checked.error); return null; }
      const labels = new Set(stampList().map(t => t.label.toLowerCase()));
      const base = clean(name, 'Stamp');
      let label = base;
      for (let n = 2; labels.has(label.toLowerCase()); n++) label = base.slice(0, 56).trim() + ' ' + n;
      const count = clip.parts.length + clip.entities.length;
      const stamp = {id: freeId(stamps, 'stamp-', skippedRaw.stamps), label, explain: 'Your selection: ' + count + (count === 1 ? ' item.' : ' items.'), ...checked.clip};
      stamps.set(stamp.id, stamp); writeStamps();
      say('Saved the stamp "' + label + '".');
      return stamp;
    }
    function removeStamp(id) {
      if (typeof id !== 'string' || !stamps.has(id)) return false;
      stamps.delete(id); writeStamps();
      if (ed.item?.id === id) {ed.item = null; ed.tool = 'select';}
      changed();
      return true;
    }
    // The Layer buttons: the layer of new parts, and of every selected part, as one undo step.
    function setLayer(layer) {
      ed.layer = layer;
      if (ed.god && ed.selection.length) edit(B().setLayerOf(level(), ed.selection, layer));
      changed();
    }
    // ---- copy, paste, duplicate: inside this page only ----
    // Where a paste goes: under the last place the pointer was on the stage, else the centre of the view.
    function pastePoint() {
      const s = world(), cam = P().cameraX(s), camY = P().cameraY(s);
      return ed.pointer ? {x: cam + ed.pointer.dx, y: camY + ed.pointer.y} : {x: cam + W / 2, y: camY + H / 2};
    }
    const say = text => { ed.note = text; changed(); };
    function copy() {
      if (!ed.god) return false;
      const clip = ed.selection.length ? B().copyItems(level(), ed.selection) : null;
      if (!clip) { say(ed.selection.length ? 'Set pieces of the level cannot be copied.' : 'Select something to copy first.'); return false; }
      ed.clip = clip;
      say('Copied ' + (clip.parts.length + clip.entities.length) + (clip.parts.length + clip.entities.length === 1 ? ' item.' : ' items.'));
      return true;
    }
    // A paste is one undo step and its items become the selection. What found no place is named in the note.
    function putClip(clip, point, label, gesture) {
      const result = B().pasteItems(level(), clip, point, {label});
      if (!edit(result, gesture)) { say(result.notes.join(' ') || 'There was nothing to paste.'); return false; }
      ed.selection = result.ids;
      say(result.notes.join(' '));
      return true;
    }
    function paste(point = pastePoint()) {
      if (!ed.god) return false;
      if (!ed.clip) { say('Copy something first.'); return false; }
      return putClip(ed.clip, point, 'Paste');
    }
    // Duplicate: the selection once more, 40 px to the right. The copy is selected; what Copy took stays as it was.
    function duplicate() {
      if (!ed.god) return false;
      const clip = ed.selection.length ? B().copyItems(level(), ed.selection) : null, corner = clip && B().cornerOf(level(), ed.selection);
      if (!clip) { say(ed.selection.length ? 'Set pieces of the level cannot be copied.' : 'Select something to duplicate first.'); return false; }
      return putClip(clip, {x: corner.x + 40, y: corner.y}, 'Duplicate');
    }
    // Enhance level: the rules of VesperEnhance dress the level, as one undo step. The note says what came and what did not.
    const nouns = {lantern: ['lantern', 'lanterns'], badge: ['badge', 'badges'], candle: ['candle guard', 'candle guards'], bellbat: ['Bellbat', 'Bellbats'], thurible: ['Thurible', 'Thuribles'], moth: ['Moth', 'Moths']};
    function enhance() {
      if (!ed.god) return false;
      const done = globalThis.VesperEnhance.enhance(level());
      if (!done.undo) { say('Nothing to add: the rules find nothing more to put in this level.'); return false; }
      edit(done);
      const told = Object.entries(done.added).filter(([, n]) => n).map(([type, n]) => n + ' ' + nouns[type][n === 1 ? 0 : 1]);
      say('Added ' + told.join(', ') + '.');
      return true;
    }
    // "Test from here": the courier stands on the surface below the point. The run goes on as it was.
    // Slow motion: the game speed of the builder, 1, 1/2 or 1/4. The simulation keeps its fixed 60 Hz step; the page feeds the step loop
    // `speed` of each frame's time, so every second or fourth frame steps once. Leaving the builder sets it back to 1.
    const speeds = [1, 0.5, 0.25];
    const cycleSpeed = () => {ed.speed = speeds[(speeds.indexOf(ed.speed) + 1) % speeds.length]; changed(); return ed.speed;};
    const resetSpeed = () => {ed.speed = 1;};
    function testFrom(p) {const s = world(); restartTrail(s.ticks); P().placeCourier(s, p); if (seen?.state === s) seen.at = {x: s.player.x, y: s.player.y}; jumped(); changed();}
    // Called once per frame while the game runs: the world grows to the right as the courier nears its end.
    // A drag in progress goes on from the grown level, so its next step does not give the old width back.
    // A view sent to a warning goes back to the courier as soon as he moves.
    function tick() {
      const s = world();
      watch(s);
      if (needsRoom(s.level, s.player) && s.level.width < L().limits.width) {
        show(B().extendRight(s.level, growBy).level);
        if (ed.drag?.start) ed.drag.start = {...ed.drag.start, width: level().width};
      }
      const up = grownUp(s.level);
      if (up) { showGrown(up); ed.headTop = Math.min(ed.headTop, P().topOf(up)); }
      if (s.look && !s.look.held && (Math.abs(s.player.x - s.look.fromX) > 2 || Math.abs(s.player.y - s.look.fromY) > 2)) backToCourier();
    }
    // ---- the level check: warnings of the level, and a way to look at one ----
    let checked = null;
    function warnings() {
      const l = level();
      if (checked?.level !== l) checked = {level: l, list: B().checkLevel(l)};
      return checked.list;
    }
    // Put the camera on a warning and ring the spot. The view stays until the courier moves or "Back to courier".
    function showWarning(w) {
      const s = world();
      // The warning goes where the courier's own feet would be: two thirds down the stage (the camera clamps it to the level).
      s.look = {x: w.x, y: w.y - 373, fromX: s.player.x, fromY: s.player.y};
      ed.mark = {id: w.id, x: w.x, y: w.y, at: now()};
      jumped(); changed();
    }
    // A view set from the minimap: centred on a world x (and, in a level taller than the stage, on a world y), and held. The courier moving
    // does not end it; "Back to courier" or a movement key does. A level one stage high has no height to look at, so it gets no y.
    function setView(x, y) {
      const s = world();
      if (!s || !Number.isFinite(x)) return;
      s.look = {x: Math.min(Math.max(x, 0), s.level.width), held: true};
      const top = P().topOf(s.level);
      if (top < 0 && Number.isFinite(y)) s.look.y = Math.min(Math.max(y - H / 2, top), 0);
      jumped(); changed();
    }
    const movementKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'KeyZ']);
    function movementKey(code) {
      if (movementKeys.has(code) && world()?.look?.held) backToCourier();
    }
    function backToCourier() {
      const s = world();
      if (s?.look) {delete s.look; jumped(); changed();}
    }
    const markAge = () => ed.mark ? now() - ed.mark.at : Infinity;
    const marked = () => markAge() < markTime;
    function cursor(p) {
      if (!ed.god) return '';
      if (ed.tool !== 'select') return ed.tool === 'place' ? 'copy' : 'crosshair';
      const handle = handleAt(p);
      return handle === 'width' ? 'ew-resize' : handle === 'height' ? 'ns-resize' : B().hitTest(level(), p) ? 'move' : '';
    }

    // ---- which level is open, My levels, export and import ----
    // The level to open for a key, from the autosave (built-in levels) or from My levels, or {error}. `fresh` ignores the autosave.
    function resolve(key, fresh = false) {
      const id = ownOf(key);
      if (id !== null) return {level: clone(own.get(id).level), note: ''};
      const entry = builtin(key);
      if (!entry) return {error: 'That level is not available.'};
      if (!fresh && auto.has(key)) {
        const checked = L().checkLevel(auto.get(key));
        if (checked.ok) return {level: checked.level, note: ''};
        return {level: clone(entry.base), note: 'The saved edits of ' + entry.label + ' could not be read and were left out.'};
      }
      return {level: clone(entry.base), note: ''};
    }
    // What the builder shows on entering: the level opened last, as it was left. Does not call `open`; the page starts the run itself.
    function start() {
      const last = file.read(keys.last)?.key;
      const key = known(last) ? last : builtins()[0]?.key ?? 'crossing';
      const got = resolve(key);
      ed.levelKey = got.error ? 'crossing' : key;
      ed.note = [got.note, skippedOwn && skippedOwn + (skippedOwn === 1 ? ' saved level was' : ' saved levels were') + ' left out: not usable here.'].filter(Boolean).join(' ');
      skippedOwn = 0;
      return {key: ed.levelKey, level: got.level ?? clone(builtin('crossing')?.base)};
    }
    // Open a level and start a run on it, with an empty undo history. `note` is shown in the bar afterwards.
    function openLevel(key, {fresh = false, note = ''} = {}) {
      flush();
      const got = resolve(key, fresh);
      if (got.error) { ed.note = got.error; changed(); return false; }
      reset(); clearAids();
      ed.levelKey = key; ed.note = note || got.note;
      put(keys.last, {key});
      open({key, level: got.level});
      changed();
      return true;
    }
    // The level choice, built from data: the built-in levels, then My levels by name.
    const choices = () => ({current: ed.levelKey, builtin: builtins().map(({key, label, title}) => ({key, label, title})),
      own: [...own].map(([id, entry]) => ({id, key: ownKey(id), name: entry.name}))});
    const canReset = () => !!builtin(ed.levelKey);
    // Reset level and Delete ask once, in the bar, before they do anything.
    function askReset() { if (!canReset()) return false; ed.confirm = {kind: 'reset'}; changed(); return true; }
    function askDelete(id) { if (!own.has(id)) return false; ed.confirm = {kind: 'delete', id}; changed(); return true; }
    const confirmText = () => ed.confirm?.kind === 'reset' ? 'Reset and lose your edits?' : ed.confirm?.kind === 'delete' && own.has(ed.confirm.id) ? 'Delete "' + own.get(ed.confirm.id).name + '" for good?' : '';
    function cancelConfirm() { if (ed.confirm) { ed.confirm = null; changed(); } }
    function answerYes() {
      const c = ed.confirm;
      ed.confirm = null;
      if (c?.kind === 'reset' && builtin(ed.levelKey)) {
        dirty = false; if (timer !== null) { unschedule(timer); timer = null; }
        auto.delete(ed.levelKey); writeAuto();
        return openLevel(ed.levelKey, {fresh: true});
      }
      if (c?.kind === 'delete' && own.has(c.id)) {
        const wasOpen = ed.levelKey === ownKey(c.id);
        own.delete(c.id); writeOwn();
        if (wasOpen) { dirty = false; if (timer !== null) { unschedule(timer); timer = null; } return openLevel(builtins()[0]?.key ?? 'crossing', {note: 'Deleted.'}); }
        ed.note = 'Deleted.'; changed();
        return true;
      }
      changed();
      return false;
    }
    // Save as: the current level, as it is now, goes into My levels under a fresh id and becomes the open level. The run goes on;
    // the undo history starts empty, as for any opened level. A built-in level's autosave stays as it is.
    function saveAs(name) {
      if (!world()) return null;
      flush();
      const id = freeId(own, 'l', skippedRaw.levels), label = freeName(name);
      own.set(id, {name: label, level: clone(level()), saved: Date.now()}); writeOwn();
      reset();
      ed.levelKey = ownKey(id); put(keys.last, {key: ed.levelKey});
      ed.note = 'Saved as "' + label + '".';
      changed();
      return {id, name: label};
    }
    function startRename(id) { if (!own.has(id)) return false; ed.renaming = id; changed(); return true; }
    function stopRename() { if (ed.renaming !== null) { ed.renaming = null; changed(); } }
    function rename(id, name) {
      if (!own.has(id)) return false;
      const label = freeName(name, id);
      own.set(id, {...own.get(id), name: label}); writeOwn();
      ed.renaming = null; ed.note = 'Renamed to "' + label + '".'; changed();
      return true;
    }
    // Export: the file text and a file name for the open level, with the saved formations and stamps. The text goes through parse
    // before it is offered, so a level that would not open again is never downloaded; the reason is shown in the bar instead.
    function exportFile() {
      if (!world()) return null;
      const name = levelName();
      try {
        const text = L().toFile({name, level: clone(level()), formations: saved, stamps: Object.fromEntries(stamps)});
        const back = L().parse(text);
        if (!back.ok) { ed.note = 'This level cannot be exported: ' + back.error; changed(); return null; }
        ed.note = back.notes.join(' ');
        changed();
        return {text, name, filename: (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'level') + '.vesper.json'};
      } catch {
        ed.note = 'This level cannot be exported.'; changed();
        return null;
      }
    }
    // What an imported file brings besides the level: its formations and stamps are added to the saved ones. One that equals a saved
    // one is skipped; any other gets a fresh id, and a label that is taken gets a number.
    function mergeExtras(formations, imported) {
      const notes = [];
      let changedFormations = false, skippedFormations = 0, skippedStamps = 0;
      for (const [, f] of Object.entries(formations)) {
        if (Object.values(saved).some(have => contentOf(have) === contentOf(f))) continue;
        if (Object.keys(saved).length >= L().limits.formations) { skippedFormations++; continue; }
        const named = B().nameFormation(saved, f.label);
        saved = {...saved, [named.id]: {...f, id: named.id, label: named.label}}; changedFormations = true;
      }
      if (changedFormations) persist();
      let changedStamps = false;
      for (const [, t] of Object.entries(imported)) {
        if ([...stamps.values()].some(have => contentOf(have) === contentOf(t))) continue;
        if (stamps.size >= L().limits.stamps) { skippedStamps++; continue; }
        const id = freeId(stamps, 'stamp-', skippedRaw.stamps), labels = new Set(stampList().map(have => have.label.toLowerCase()));
        let label = t.label;
        for (let n = 2; labels.has(label.toLowerCase()); n++) label = t.label.slice(0, 56).trim() + ' ' + n;
        stamps.set(id, {...t, id, label}); changedStamps = true;
      }
      if (changedStamps) writeStamps();
      if (skippedFormations) notes.push(skippedFormations + (skippedFormations === 1 ? ' formation was' : ' formations were') + ' not added: there is room for ' + L().limits.formations + ' saved formations.');
      if (skippedStamps) notes.push(skippedStamps + (skippedStamps === 1 ? ' stamp was' : ' stamps were') + ' not added: there is room for ' + L().limits.stamps + ' saved stamps.');
      return notes;
    }
    // Import: the text of a file. A refused file changes nothing and the reason goes to the note line; an accepted one is added to
    // My levels and opened, and its notes are shown.
    function importText(text) {
      const got = L().parse(text);
      if (!got.ok) { ed.note = got.error; changed(); return false; }
      flush();
      const id = freeId(own, 'l', skippedRaw.levels), label = freeName(got.name);
      own.set(id, {name: label, level: got.level, saved: Date.now()}); writeOwn();
      const notes = [...got.notes, ...mergeExtras(got.formations, got.stamps)];
      return openLevel(ownKey(id), {note: notes.length ? notes.join(' ') : 'Opened "' + label + '".'});
    }
    return {state: ed, start, openLevel, choices, canReset, askReset, askDelete, confirmText, cancelConfirm, answerYes, saveAs, startRename, stopRename, rename,
      exportFile, importText, say, flush, storageNote, savedStamps: () => Object.fromEntries(stamps), levelName, setTool, setItem, setGod, setLayer, setReach, reset, down, move, up, cancel, leave, undo, remove, canUngroup, ungroup,
      selectedIds, copy, paste, duplicate, enhance, canSaveFormation, saveFormation, removeFormation, formations, stamps: stampList, canSaveStamp, saveStamp, removeStamp, formationNote: () => formNote, testFrom, tick, cycleSpeed, resetSpeed, speed: () => ed.speed, cursor, handleAt,
      warnings, show: showWarning, aids, trail: () => ({points: trail.map(q => ({...q})), fading: fading && {points: fading.points.map(q => ({...q})), until: fading.until}}), clearMarks, setTrail, setView, movementKey, backToCourier, markAge, marked};
  }

  // Palette items beyond the monster cards and formations, which come from their registries.
  const goodies = [
    {kind: 'entity', type: 'badge', label: 'Pilgrim’s badge', explain: 'A keepsake the courier collects on foot. It is counted at the finish bell.'},
    {kind: 'entity', type: 'ring', label: 'Bronze ring', explain: 'A target marker that hangs in the air where you put it. It does not react to a throw yet.'},
  ];
  const markers = [
    {kind: 'entity', type: 'lantern', label: 'Lantern', explain: 'A checkpoint. Once the courier has passed it, a fall or a hit brings him back here.'},
    {kind: 'entity', type: 'bell', label: 'Finish bell', explain: 'Ends the run when the courier reaches it. You can keep building past it.'},
  ];

  // Wire an editor to the page; this is the body of the builder tool. `services` is what the shell offers (see VesperShell.services):
  // `world()` is the running state, `run(state)` starts a run on a new state, `redraw()` asks for a repaint when the game is not running
  // by itself, `snapCamera()` sends the view where it is told to look. Every listener takes `signal`, so aborting it takes them all
  // away, and stop() puts back everything else the builder set on the page and on the running state. Each mount builds a fresh editor
  // from storage, so a stopped builder can mount again.
  function mount({id, canvas, world, run, redraw: changed, snapCamera: jumped = () => {}}, signal) {
    const bar = id('builder-bar'), palette = id('builder-palette'), overlay = id('stage-overlay'), ctx = overlay.getContext('2d');
    let active = false, last = null, tint = false, cam = 0, camY = 0, drawn = null;
    const storage = (() => {try {return globalThis.localStorage ?? null;} catch {return null;}})(); // reading it can throw where storage is blocked
    // Opening a level (from the level choice, a reset, a deletion or an import) starts a run on it.
    const editor = create({world, changed: () => {sync(); changed();}, hovered: changed, storage, jumped,
      open: ({level}) => {last = null; run(newWorld(level)); sync();}}), st = editor.state;
    const checkBox = id('level-check'), checkList = id('check-list'), checkSummary = id('check-summary'), lookBack = id('look-back');
    // The first world of the builder is the level that was open last, with the edits kept for it; after that, the level as it was left.
    const newWorld = level => {
      const s = P().create({level: level ?? last ?? editor.start().level});
      s.god = st.god;
      return s;
    };
    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      node.className = className; if (text) node.textContent = text;
      return node;
    };

    const items = [];
    const paletteButton = item => {
      const button = el('button', 'palette-item');
      button.type = 'button'; button.id = 'palette-' + item.type; button.setAttribute('aria-pressed', 'false');
      button.append(el('span', 'name', item.label), el('span', 'explain', item.explain));
      button.addEventListener('click', () => editor.setItem(item), {signal});
      return button;
    };
    const groups = [['Monsters', Object.values(globalThis.VesperMonsters).filter(c => c.id).map(c => ({kind: 'entity', type: c.id, label: c.label, explain: c.explain}))],
      ['Goodies', goodies], ['Markers', markers]];
    for (const [title, list] of groups) {
      const group = el('div', 'palette-group');
      group.append(el('h3', 'eyebrow', title));
      for (const item of list) {const button = paletteButton(item); items.push({button, item}); group.append(button);}
      palette.append(group);
    }
    // The Formations group is built again whenever a formation is saved or removed. A saved one has a Remove button, and an item keeps
    // its identity while its formation stays the same, so the pressed state of the palette survives.
    const dropItems = kind => { for (let i = items.length - 1; i >= 0; i--) if (items[i].item.kind === kind) items.splice(i, 1); };
    const formationGroup = el('div', 'palette-group'), formationItems = new Map();
    let shownFormations = '';
    palette.append(formationGroup);
    function renderFormations() {
      const list = editor.formations(), key = JSON.stringify(list.map(f => [f.id, f.label]));
      if (key === shownFormations) return;
      shownFormations = key;
      dropItems('formation');
      formationGroup.replaceChildren(el('h3', 'eyebrow', 'Formations'));
      for (const f of list) {
        const known = formationItems.get(f.id);
        const item = known?.members === f.members ? known.item : {kind: 'formation', id: f.id, type: f.id, label: f.label, explain: f.explain, ...(f.saved ? {formation: f} : {})};
        formationItems.set(f.id, {members: f.members, item});
        const button = paletteButton(item);
        items.push({button, item});
        if (!f.saved) {formationGroup.append(button); continue;}
        const remove = el('button', 'choice', 'Remove');
        remove.type = 'button'; remove.id = 'remove-' + f.id; remove.setAttribute('aria-label', 'Remove formation ' + f.label);
        remove.addEventListener('click', () => editor.removeFormation(f.id), {signal});
        const row = el('div', 'palette-row');
        row.append(button, remove); formationGroup.append(row);
      }
    }
    renderFormations();
    // The Stamps group: the built-in stamps, then the saved ones with a Remove button. Built again when the list changes; an item keeps
    // its identity while its stamp is the same object, so the pressed state of the palette survives.
    const stampGroup = el('div', 'palette-group'), stampItems = new Map();
    let shownStamps = '';
    palette.append(stampGroup);
    function renderStamps() {
      const list = editor.stamps(), key = JSON.stringify(list.map(t => [t.id, t.label]));
      if (key === shownStamps) return;
      shownStamps = key;
      dropItems('stamp');
      stampGroup.replaceChildren(el('h3', 'eyebrow', 'Stamps'));
      for (const t of list) {
        const known = stampItems.get(t.id);
        const item = known?.clip === t.clip ? known.item : {kind: 'stamp', id: t.id, type: t.id, label: t.label, explain: t.explain, clip: t.clip};
        stampItems.set(t.id, {clip: t.clip, item});
        const button = paletteButton(item);
        items.push({button, item});
        if (!t.saved) {stampGroup.append(button); continue;}
        const remove = el('button', 'choice', 'Remove');
        remove.type = 'button'; remove.id = 'remove-' + t.id; remove.setAttribute('aria-label', 'Remove stamp ' + t.label);
        remove.addEventListener('click', () => editor.removeStamp(t.id), {signal});
        const row = el('div', 'palette-row');
        row.append(button, remove); stampGroup.append(row);
      }
    }
    renderStamps();

    // ---- the level choice: the built-in levels, then My levels by name. Every name is set with textContent. ----
    const levelChoice = id('level-choice'), ownRow = id('own-row'), ownList = id('own-levels');
    let shownLevels = '';
    function renderLevels() {
      const c = editor.choices(), renaming = st.renaming, key = JSON.stringify([c, renaming]);
      if (key === shownLevels) return;
      shownLevels = key;
      const button = (text, buttonId, onClick, className = 'choice') => {
        const b = el('button', className, text);
        b.type = 'button'; b.id = buttonId; b.addEventListener('click', onClick, {signal});
        return b;
      };
      levelChoice.replaceChildren(...c.builtin.map(level => {
        const b = button(level.label, 'level-' + level.key, () => editor.openLevel(level.key));
        b.setAttribute('aria-pressed', String(c.current === level.key));
        if (level.title) b.title = level.title;
        return b;
      }));
      ownRow.hidden = !c.own.length;
      let field = null;
      ownList.replaceChildren(...c.own.map(own => {
        const group = el('span', 'builder-group');
        if (renaming === own.id) {
          field = el('input', 'field');
          field.type = 'text'; field.id = 'own-rename-field'; field.maxLength = 60; field.value = own.name; field.autocomplete = 'off';
          field.setAttribute('aria-label', 'New name for ' + own.name);
          field.addEventListener('keydown', e => {
            if (e.key === 'Enter') {e.preventDefault(); editor.rename(own.id, field.value);}
            else if (e.key === 'Escape') {e.preventDefault(); editor.stopRename();}
          }, {signal});
          group.append(field, button('OK', 'own-rename-ok', () => editor.rename(own.id, field.value)), button('Cancel', 'own-rename-cancel', () => editor.stopRename()));
          return group;
        }
        const open = button(own.name, 'own-open-' + own.id, () => editor.openLevel(own.key));
        open.setAttribute('aria-pressed', String(c.current === own.key));
        const rename = button('Rename', 'own-rename-' + own.id, () => editor.startRename(own.id)), remove = button('Delete', 'own-delete-' + own.id, () => editor.askDelete(own.id));
        rename.setAttribute('aria-label', 'Rename ' + own.name); remove.setAttribute('aria-label', 'Delete ' + own.name);
        group.append(open, rename, remove);
        return group;
      }));
      if (field) queueMicrotask(() => {field.focus(); field.select();});
    }

    function sync() {
      const on = st.god;
      renderFormations();
      renderStamps();
      for (const b of bar.querySelectorAll('[data-tool]')) {b.setAttribute('aria-pressed', String(st.tool === b.dataset.tool)); b.disabled = !on;}
      for (const b of bar.querySelectorAll('[data-layer]')) {b.setAttribute('aria-pressed', String(st.layer === b.dataset.layer)); b.disabled = !on;}
      for (const {button, item} of items) {button.setAttribute('aria-pressed', String(st.item === item)); button.disabled = !on;}
      id('undo-edit').disabled = !on || !st.history.records.length;
      id('delete-item').disabled = !on || !st.selection.length;
      id('copy-item').disabled = !on || !st.selection.length;
      id('paste-item').disabled = !on || !st.clip;
      id('duplicate-item').disabled = !on || !st.selection.length;
      id('enhance-level').disabled = !on;
      id('save-formation').disabled = !editor.canSaveFormation();
      id('save-stamp').disabled = !editor.canSaveStamp();
      id('ungroup-item').disabled = !editor.canUngroup();
      id('god-mode').setAttribute('aria-pressed', String(on));
      const slowBtn = id('slow-motion'); slowBtn.setAttribute('aria-pressed', String(st.speed !== 1)); slowBtn.textContent = 'Speed ' + (st.speed === 1 ? '1' : st.speed === 0.5 ? '1/2' : '1/4');
      id('tint-layers').setAttribute('aria-pressed', String(tint));
      id('reach-toggle').setAttribute('aria-pressed', String(st.reach));
      id('trail-toggle').setAttribute('aria-pressed', String(st.trailOn));
      lookBack.hidden = !world()?.look;
      scheduleChecks();
      renderLevels();
      id('level-reset').hidden = st.levelKey.startsWith('own:');
      id('level-reset').disabled = !editor.canReset();
      const question = editor.confirmText();
      id('confirm-row').hidden = !question;
      if (id('confirm-text').textContent !== question) id('confirm-text').textContent = question;
      id('confirm-yes').textContent = st.confirm?.kind === 'delete' ? 'Delete' : 'Reset';
      const kept = editor.storageNote();
      if (id('storage-note').textContent !== kept) id('storage-note').textContent = kept;
      if (id('formation-note').textContent !== (kept ? '' : editor.formationNote())) id('formation-note').textContent = kept ? '' : editor.formationNote();
      if (id('builder-note').textContent !== st.note) id('builder-note').textContent = st.note;
      alertMore();
    }

    // ---- fullscreen: the page tells the tool (layout) and the three toggles open and close what the compact layout folds away ----
    // The drawer is open, the bar's lower rows ("More") and the check list are closed whenever the screen changes and when the tool stops.
    // The state is not kept. The toggles exist for fullscreen only: the page hides them while it is off.
    const paletteToggle = id('palette-toggle'), moreToggle = id('bar-more'), checkToggle = id('check-toggle');
    const folds = {drawer: true, more: false, list: false};
    let fsMode = 'off';
    // A storage or formation note that sits in a closed panel is not invisible: the More button shows a mark.
    function alertMore() {
      if (fsMode !== 'off' && (id('storage-note').textContent || id('formation-note').textContent) && !folds.more) moreToggle.dataset.alert = '';
      else delete moreToggle.dataset.alert;
    }
    function showFolds() {
      // The lower rows open as lines of the bar below its own: the bar keeps the height of its two kept lines, so they lie over the stage and take no room from it.
      if (folds.more !== bar.classList.contains('fs-more')) bar.style.height = folds.more ? bar.getBoundingClientRect().height + 'px' : '';
      palette.classList.toggle('fs-shut', !folds.drawer); paletteToggle.setAttribute('aria-expanded', String(folds.drawer));
      bar.classList.toggle('fs-more', folds.more); moreToggle.setAttribute('aria-expanded', String(folds.more));
      checkBox.classList.toggle('fs-list', folds.list); checkToggle.setAttribute('aria-expanded', String(folds.list));
      alertMore();
    }
    function resetFolds() { folds.drawer = true; folds.more = folds.list = false; showFolds(); }
    paletteToggle.addEventListener('click', () => {folds.drawer = !folds.drawer; showFolds();}, {signal});
    moreToggle.addEventListener('click', () => {folds.more = !folds.more; showFolds();}, {signal});
    checkToggle.addEventListener('click', () => {folds.list = !folds.list; showFolds();}, {signal});

    // ---- the level check list under the stage ----
    // Worked out again after an edit, at most every 120 ms, so a drag never waits for it.
    let checkTimer = 0, checkedLevel = null, shownKey = '';
    function renderChecks() {
      checkTimer = 0;
      const s = world();
      if (!s) return;
      checkedLevel = s.level;
      const list = editor.warnings(), key = JSON.stringify(list);
      if (key === shownKey) return;
      shownKey = key;
      checkList.replaceChildren(...list.map(w => {
        const item = el('li', 'check-item'), sign = el('span', 'sev ' + w.severity, w.severity === 'warn' ? '!' : 'i');
        sign.setAttribute('aria-hidden', 'true');
        const button = el('button', 'choice', 'Show');
        button.type = 'button'; button.setAttribute('aria-label', 'Show where: ' + w.text);
        button.addEventListener('click', () => editor.show(w), {signal});
        item.append(sign, el('span', 'sr', w.severity === 'warn' ? 'Warning: ' : 'Note: '), el('span', 'text', w.text), button);
        return item;
      }));
      const warns = list.filter(w => w.severity === 'warn').length, notes = list.length - warns;
      checkSummary.textContent = !list.length ? 'No problems found by these checks.' :
        [warns && warns + (warns === 1 ? ' warning' : ' warnings'), notes && notes + (notes === 1 ? ' note' : ' notes')].filter(Boolean).join(', ') + '.';
    }
    function scheduleChecks() {
      if (!active || !world() || checkTimer || world().level === checkedLevel) return;
      checkTimer = setTimeout(renderChecks, 120);
    }

    // ---- the reach overlay: where a jump from his feet can land. Worked out from the simulation, at most every 120 ms ----
    let reachAt = -Infinity, later = 0;
    function reachNow(s) {
      const R = globalThis.VesperReach;
      if (R.valid(s) || !s.player.grounded) return R.reach(s);
      const wait = 120 - (performance.now() - reachAt);
      if (wait > 0) {
        if (!later) later = setTimeout(() => {later = 0; changed();}, wait + 5);
        return R.cached(s);
      }
      reachAt = performance.now();
      return R.reach(s);
    }
    function drawReach(s, line) {
      const r = st.reach ? reachNow(s) : null;
      drawn = r && {spans: r.spans.length, spear: !!r.spear};
      if (!r) return;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(123,224,195,.4)'; ctx.lineWidth = 2; ctx.setLineDash([2, 6]);
      for (const arc of r.arcs) {
        ctx.beginPath();
        arc.points.forEach((q, i) => i ? ctx.lineTo(q.x - cam, q.y) : ctx.moveTo(q.x - cam, q.y));
        ctx.stroke();
      }
      ctx.setLineDash([]); ctx.strokeStyle = '#7be0c3'; ctx.lineWidth = 5;
      for (const sp of r.spans) line(sp.x1 - cam, sp.y - 2, sp.x2 - cam, sp.y - 2);
      if (r.spear) {
        ctx.strokeStyle = ctx.fillStyle = '#8fd0ff'; ctx.lineWidth = 2; ctx.setLineDash([10, 6]);
        line(r.origin.x - 170 - cam, r.spear.y, r.origin.x + 170 - cam, r.spear.y);
        ctx.setLineDash([]); ctx.font = '600 12px ui-monospace, monospace'; ctx.textAlign = 'left';
        ctx.fillText('Spear step', r.origin.x - 170 - cam, r.spear.y - 6);
      }
      ctx.restore();
    }
    // The run trail (dots of the last run, the one before it fading out) and the marks of a fall or a catch with a count when several are close.
    // In world coordinates under the camera's translation; a mark below the view (a fall is below the stage) is drawn at its lower edge.
    function drawTrail(s) {
      if (!st.trailOn) return;
      const t = editor.trail(), lastTick = s.ticks;
      ctx.save();
      const dots = (points, alpha) => {
        ctx.globalAlpha = alpha; ctx.fillStyle = '#a5eddc';
        for (const q of points) {ctx.beginPath(); ctx.arc(q.x - cam, q.y - 3, 2.5, 0, Math.PI * 2); ctx.fill();}
      };
      if (t.fading) dots(t.fading.points, Math.max(0, Math.min(1, (t.fading.until - lastTick) / 120)) * .45);
      dots(t.points, .8);
      ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.font = '700 13px ui-monospace, monospace'; ctx.textAlign = 'left';
      for (const m of editor.aids().marks) {
        const x = m.x - cam, y = Math.min(m.y, camY + H - 16) - 3, r = 7;
        ctx.strokeStyle = ctx.fillStyle = m.kind === 'fall' ? '#ff7f7f' : '#ffb86b';
        ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
        if (m.count > 1) ctx.fillText('×' + m.count, x + r + 3, y + 4);
      }
      ctx.restore();
    }
    // A pulsing ring around the spot of a warning for about two seconds.
    let ringFrame = 0;
    function drawMark() {
      if (!editor.marked()) return;
      const age = editor.markAge(), m = st.mark, r = 22 + 6 * Math.sin(age / 110);
      ctx.save(); ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3; ctx.globalAlpha = Math.min(1, (2000 - age) / 400);
      ctx.beginPath(); ctx.arc(m.x - cam, m.y - 24, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(m.x - cam, m.y - 24, r + 9, 0, Math.PI * 2); ctx.globalAlpha *= .4; ctx.stroke();
      ctx.restore();
      if (!ringFrame) ringFrame = requestAnimationFrame(() => {ringFrame = 0; changed();});
    }

    // ---- the overlay: what the editor shows on top of the stage, in world coordinates shifted by the camera ----
    // `viewY` is the height of the top of the view the page is showing (its eased camera); without it, the target of the camera.
    function draw(viewY) {
      if (!active) return;
      const s = world(), level = s.level, boxes = editor.selectedIds().map(sel => B().boundsOf(level, sel)).filter(Boolean);
      const box = boxes.length === 1 ? boxes[0] : null, others = box ? [] : boxes;
      cam = P().cameraX(s); camY = viewY ?? P().cameraY(s);
      if (overlay.width !== canvas.width || overlay.height !== canvas.height) {overlay.width = canvas.width; overlay.height = canvas.height;}
      ctx.setTransform(overlay.width / W, 0, 0, overlay.height / H, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const line = (x1, y1, x2, y2) => {ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();};
      // Where the world ends. It grows when the courier comes near.
      const end = level.width - cam;
      if (end <= W + 1) {
        ctx.strokeStyle = ctx.fillStyle = '#f5d490'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
        line(Math.min(end, W - 2), 0, Math.min(end, W - 2), H);
        ctx.setLineDash([]); ctx.font = '600 12px ui-monospace, monospace'; ctx.textAlign = 'right';
        ctx.fillText('World end', Math.min(end, W - 2) - 8, 18);
      }
      // Where a taller level ends at the top. It grows when the courier or a new part comes near; a level one stage high shows no line.
      const topEdge = P().topOf(level) - camY;
      if (P().topOf(level) < 0 && topEdge >= 0 && topEdge <= H) {
        const y = Math.max(topEdge, 1);
        ctx.strokeStyle = ctx.fillStyle = '#f5d490'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
        line(0, y, W, y);
        ctx.setLineDash([]); ctx.font = '600 12px ui-monospace, monospace'; ctx.textAlign = 'left';
        ctx.fillText('World top', 8, y + 18);
      }
      // Everything from here on is in world coordinates: the view's top is at camY.
      ctx.translate(0, -camY);
      drawReach(s, line);
      drawTrail(s);
      if (box) {
        const x1 = box.x1 - cam, x2 = box.x2 - cam, y2 = Math.min(box.y2, H);
        ctx.strokeStyle = '#ffd98a'; ctx.fillStyle = '#ffd98a'; ctx.lineWidth = 2; ctx.setLineDash([6, 3]);
        ctx.strokeRect(x1, box.y1, x2 - x1, y2 - box.y1);
        ctx.setLineDash([]);
        if (box.what === 'part') {
          const handle = (x, y) => {ctx.fillRect(x - 6, y - 6, 12, 12); ctx.strokeStyle = '#10182b'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 6, y - 6, 12, 12);};
          handle(x2, box.y1 + Math.min(y2 - box.y1, 40) / 2);
          if (box.kind === 'block') handle((x1 + x2) / 2, box.y2);
        }
      }
      // The members of a selection of several: the same dashed box, thinner.
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
      for (const b of others) ctx.strokeRect(b.x1 - cam, b.y1, b.x2 - b.x1, Math.min(b.y2, H) - b.y1);
      ctx.setLineDash([]);
      const d = st.drag, colour = layerColour[st.layer];
      ctx.lineWidth = 2; ctx.strokeStyle = ctx.fillStyle = colour;
      if (d?.kind === 'box') {
        // The box being dragged on empty stage.
        const x1 = Math.min(d.from.x, d.to.x) - cam, y1 = Math.min(d.from.y, d.to.y), w = Math.abs(d.to.x - d.from.x), h = Math.abs(d.to.y - d.from.y);
        ctx.strokeStyle = ctx.fillStyle = '#ffd98a'; ctx.globalAlpha = .12; ctx.fillRect(x1, y1, w, h); ctx.globalAlpha = 1;
        ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.strokeRect(x1, y1, w, h); ctx.setLineDash([]);
      } else if (d?.kind === 'draw') {
        const x1 = Math.min(d.from.x, d.to.x) - cam, w = Math.abs(d.to.x - d.from.x);
        if (st.tool === 'block') {
          const y1 = Math.min(d.from.y, d.to.y), h = Math.abs(d.to.y - d.from.y);
          ctx.globalAlpha = .3; ctx.fillRect(x1, y1, w, h); ctx.globalAlpha = 1;
          ctx.setLineDash([6, 4]); ctx.strokeRect(x1, y1, w, h);
        } else if (st.tool === 'ground') {
          // A ground at the base stage fills down to the floor of the stage; one above it is a ledge, 160 px deep.
          ctx.globalAlpha = .18; ctx.fillRect(x1, d.from.y, w, d.from.y < 0 ? 160 : H - d.from.y); ctx.globalAlpha = 1;
          ctx.lineWidth = 3; line(x1, d.from.y, x1 + w, d.from.y);
        } else ctx.fillRect(x1, d.from.y - 2, w, 5);
        ctx.setLineDash([]);
      } else if (st.hover && st.god && (st.tool === 'eraser' || st.tool === 'place')) {
        ctx.strokeStyle = st.tool === 'eraser' ? '#ff9a9a' : '#a5eddc';
        ctx.beginPath(); ctx.arc(st.hover.x - cam, st.hover.y, st.tool === 'eraser' ? eraser : 6, 0, Math.PI * 2); ctx.stroke();
      }
      drawMark();
      drawMinimap();
    }

    // ---- the minimap: the whole level on a strip above the level check; a click or drag looks there ----
    const strip = id('minimap'), stripCtx = strip.getContext('2d');
    const stripColours = {path: '#a89070', monster: '#e0644c', marker: '#8fd0a0', bell: '#f5d490', courier: '#ffffff'};
    // A level taller than the stage is drawn at one scale in both directions, so the strip grows taller with it (at most four times as high),
    // and shows the level at the width it would have had. The canvas is shown at 0.8 of its pixel height, as the one at the base size is.
    const stripBase = strip.height;
    function fitStrip(level) {
      const top = P().topOf(level), want = top < 0 ? Math.min(stripBase * 4, Math.max(stripBase, Math.ceil(strip.width * (630 - top) / Math.max(1, level.width)))) : stripBase;
      if (strip.height === want) return;
      strip.height = want;
      strip.style.height = want === stripBase ? '' : want * 0.8 + 'px';
    }
    const stripModel = s => globalThis.VesperMinimap.model(s.level, s, {width: strip.width, height: strip.height, camera: cam, cameraY: camY, viewWidth: W, viewHeight: H});
    function drawMinimap() {
      const s = world();
      if (!s || checkBox.hidden) return;
      fitStrip(s.level);
      stripCtx.clearRect(0, 0, strip.width, strip.height);
      for (const item of stripModel(s).items) {
        if (item.kind === 'view') {
          stripCtx.fillStyle = 'rgba(255,217,138,.16)'; stripCtx.fillRect(item.x, item.y, item.w, item.h);
          stripCtx.strokeStyle = '#ffd98a'; stripCtx.lineWidth = 2; stripCtx.strokeRect(item.x + 1, item.y + 1, Math.max(0, item.w - 2), Math.max(0, item.h - 2));
        } else {stripCtx.fillStyle = stripColours[item.kind]; stripCtx.fillRect(item.x, item.y, item.w, item.h);}
      }
    }
    function lookFromStrip(e) {
      const s = world(), rect = strip.getBoundingClientRect();
      if (!s || !rect.width) return;
      const at = globalThis.VesperMinimap.toWorld(stripModel(s), (e.clientX - rect.left) * strip.width / rect.width, (e.clientY - rect.top) * strip.height / rect.height);
      editor.setView(at.x, at.y);
    }
    let looking = false;
    // A press on the strip must not take the keyboard away from the courier, as with the Show buttons.
    strip.addEventListener('mousedown', e => e.preventDefault(), {signal});
    strip.addEventListener('pointerdown', e => {if (e.button !== 0) return; looking = true; strip.setPointerCapture?.(e.pointerId); lookFromStrip(e);}, {signal});
    strip.addEventListener('pointermove', e => {if (looking) lookFromStrip(e);}, {signal});
    strip.addEventListener('pointerup', () => {looking = false;}, {signal});
    strip.addEventListener('pointercancel', () => {looking = false;}, {signal});
    strip.addEventListener('lostpointercapture', () => {looking = false;}, {signal});

    // ---- the page ----
    const at = e => toWorld(canvas.getBoundingClientRect(), cam, camY, e.clientX, e.clientY);
    canvas.addEventListener('pointerdown', e => {
      if (active && e.button === 0 && editor.down(at(e), {shift: e.shiftKey})) canvas.setPointerCapture?.(e.pointerId);
    }, {signal});
    canvas.addEventListener('pointermove', e => {
      if (!active) return;
      const p = at(e);
      editor.move(p);
      if (!st.drag) canvas.style.cursor = editor.cursor(p);
    }, {signal});
    canvas.addEventListener('pointerup', e => {if (active) editor.up(at(e));}, {signal});
    canvas.addEventListener('pointercancel', () => {if (active) editor.cancel();}, {signal});
    canvas.addEventListener('pointerleave', () => {if (active && !st.drag) editor.leave();}, {signal});
    canvas.addEventListener('contextmenu', e => {
      if (!active) return;
      e.preventDefault(); editor.testFrom(at(e));
    }, {signal});
    // A movement key ends a view set from the minimap (not while typing in a field, nor with a command modifier).
    document.addEventListener('keydown', e => {
      if (active && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !e.target.closest?.('input, textarea, select')) editor.movementKey(e.code);
    }, {signal});
    document.addEventListener('keydown', e => {
      const command = active && keyCommand(e);
      if (!command) return;
      e.preventDefault();
      if (command === 'undo') editor.undo(); else if (command === 'copy') editor.copy(); else if (command === 'paste') editor.paste();
      else if (command === 'duplicate') editor.duplicate(); else editor.remove();
    }, {signal});
    // A mouse press on a button must not take the keyboard away from the courier. Tab still reaches every button.
    for (const root of [bar, palette, checkBox, paletteToggle]) root.addEventListener('mousedown', e => {if (e.target.closest('button')) e.preventDefault();}, {signal});
    for (const b of bar.querySelectorAll('[data-tool]')) b.addEventListener('click', () => editor.setTool(b.dataset.tool), {signal});
    for (const b of bar.querySelectorAll('[data-layer]')) b.addEventListener('click', () => editor.setLayer(b.dataset.layer), {signal});
    id('undo-edit').addEventListener('click', () => editor.undo(), {signal});
    id('delete-item').addEventListener('click', () => editor.remove(), {signal});
    id('copy-item').addEventListener('click', () => editor.copy(), {signal});
    id('paste-item').addEventListener('click', () => editor.paste(), {signal});
    id('duplicate-item').addEventListener('click', () => editor.duplicate(), {signal});
    id('enhance-level').addEventListener('click', () => {editor.enhance(); canvas.focus();}, {signal});
    id('ungroup-item').addEventListener('click', () => editor.ungroup(), {signal});
    // Save as formation: the name comes from the text field in the bar; Enter in the field saves too. The keyboard goes back to the stage.
    const nameField = id('formation-name');
    function saveFormation() {
      if (!editor.saveFormation(nameField.value)) return;
      nameField.value = ''; canvas.focus();
    }
    id('save-formation').addEventListener('click', saveFormation, {signal});
    nameField.addEventListener('keydown', e => {if (e.key === 'Enter') {e.preventDefault(); saveFormation();}}, {signal});
    // Save as stamp: the same way, with its own name field.
    const stampField = id('stamp-name');
    function saveStamp() {
      if (!editor.saveStamp(stampField.value)) return;
      stampField.value = ''; canvas.focus();
    }
    id('save-stamp').addEventListener('click', saveStamp, {signal});
    stampField.addEventListener('keydown', e => {if (e.key === 'Enter') {e.preventDefault(); saveStamp();}}, {signal});
    id('god-mode').addEventListener('click', () => editor.setGod(!st.god), {signal});
    id('slow-motion').addEventListener('click', () => {editor.cycleSpeed(); canvas.focus();}, {signal});
    id('tint-layers').addEventListener('click', () => {tint = !tint; sync(); changed();}, {signal});
    id('reach-toggle').addEventListener('click', () => editor.setReach(!st.reach), {signal});
    id('trail-toggle').addEventListener('click', () => editor.setTrail(!st.trailOn), {signal});
    id('clear-marks').addEventListener('click', () => editor.clearMarks(), {signal});
    lookBack.addEventListener('click', () => editor.backToCourier(), {signal});
    id('level-reset').addEventListener('click', () => editor.askReset(), {signal});
    id('confirm-yes').addEventListener('click', () => editor.answerYes(), {signal});
    id('confirm-no').addEventListener('click', () => editor.cancelConfirm(), {signal});
    // Save as: the name comes from the field in the bar; Enter in the field saves too.
    const levelName = id('level-name');
    function saveAs() {
      if (!editor.saveAs(levelName.value)) return;
      levelName.value = ''; canvas.focus();
    }
    id('save-as').addEventListener('click', saveAs, {signal});
    levelName.addEventListener('keydown', e => {if (e.key === 'Enter') {e.preventDefault(); saveAs();}}, {signal});
    // Export: a download from a temporary link. Nothing is offered when the file would not open again.
    id('export-level').addEventListener('click', () => {
      const out = editor.exportFile();
      if (!out) return;
      const url = URL.createObjectURL(new Blob([out.text], {type: 'application/json'}));
      const link = document.createElement('a');
      link.href = url; link.download = out.filename; link.hidden = true;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, {signal});
    // Import: a hidden file input. Its text goes to the editor, which checks it before anything else looks at it.
    const importFile = id('import-file');
    id('import-level').addEventListener('click', () => importFile.click(), {signal});
    importFile.addEventListener('change', async () => {
      const picked = importFile.files?.[0];
      try {
        if (!picked) return;
        if (picked.size > globalThis.VesperLevelFile.maxBytes) {editor.say('This file is larger than 2 MB, so it was not opened.'); return;}
        let text;
        try {text = await picked.text();} catch {editor.say('This file could not be read.'); return;}
        if (!active) return;
        editor.importText(text);
      } finally {importFile.value = '';}
    }, {signal});
    // What is not yet written is kept when the page goes away.
    window.addEventListener('pagehide', () => editor.flush(), {signal});
    document.addEventListener('visibilitychange', () => {if (document.hidden) editor.flush();}, {signal});

    // A small read-only view of the builder for the browser checks.
    globalThis.__builder = Object.freeze({
      state: () => snapshot(world(), st, {camera: cam, cameraY: camY, tint, active, reachDrawn: drawn, warnings: world() ? editor.warnings() : [], marked: editor.marked(), aids: editor.aids()}),
    });
    const visible = on => {
      active = on;
      for (const node of [bar, palette, overlay, checkBox, paletteToggle]) node.hidden = !on;
      canvas.parentElement.classList.toggle('building', on);
      canvas.style.cursor = '';
    };
    let stopped = false;
    // Everything the builder put on the page and on the running state goes back: what is not yet written is saved once, timers and the
    // ring's animation frame are cancelled, the lists it filled are emptied, and the courier is no longer in god mode or looking away.
    function stop() {
      if (stopped) return;
      stopped = true;
      editor.flush();
      fsMode = 'off'; resetFolds();   // what the tool marked goes with it, the note or not
      clearTimeout(checkTimer); checkTimer = 0;
      clearTimeout(later); later = 0;
      if (ringFrame) { cancelAnimationFrame(ringFrame); ringFrame = 0; }
      visible(false);
      for (const list of [palette, formationGroup, stampGroup, levelChoice, ownList, checkList]) list.replaceChildren();
      items.length = 0;
      checkSummary.textContent = '';
      lookBack.hidden = true;
      delete globalThis.__builder;
      const s = world();
      if (s) { delete s.look; s.god = false; }
    }
    return {
      newWorld, draw, stop,
      tick: () => { if (active) editor.tick(); },
      speed: () => active ? editor.speed() : 1,
      view: () => ({tint: active && tint}),
      layout(mode) { fsMode = mode; resetFolds(); },
      enter() {editor.resetSpeed(); visible(true); cam = P().cameraX(world()); camY = P().cameraY(world()); renderChecks(); sync();},
      leave(key, s) {editor.flush(); editor.resetSpeed(); if (s) last = s.level; st.drag = st.hover = null; visible(false);},
    };
  }

  // The builder as a tool of the page. Its scene is the playable level under the mouse; the first world of a run is
  // the level that was open last. `mounted` is the editor of the running tool, or null while the tool is stopped.
  const intro = 'Build while you play. The keyboard drives the courier, the mouse edits the level, and every change applies at once.';
  const stage = 'Level builder. The courier plays on the level while the mouse draws, places, moves and erases. Right-click to test from a spot.';
  const hint = 'Arrow keys play while the mouse builds. Right-click the stage to test from there. Drag on empty stage to select an area. Ctrl+Z undoes, Delete removes the selection, Ctrl+C, Ctrl+V and Ctrl+D copy, paste and duplicate it.';
  let mounted = null;
  const scenes = {builder: {kind: 'play', intro, stage, opponent: 'Candle guard', hint, restart: 'Restart run', track: 'action', world: from => mounted.newWorld(from?.level)}};
  function start(services, signal) {
    const {newWorld, ...hooks} = mount(services, signal);
    mounted = {newWorld};
    return {...hooks, stop() { mounted = null; hooks.stop(); }};
  }
  globalThis.VesperShell?.register({name: 'builder', scenes, start});

  globalThis.VesperBuilderUI = Object.freeze({create, mount, toWorld, toClient, needsRoom, needsHeadroom, keyCommand, snapshot});
})();
