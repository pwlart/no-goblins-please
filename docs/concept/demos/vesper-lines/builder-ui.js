// The level builder's interface. create() is the editor: tools, the selection and a pointer gesture machine over the
// pure edit operations in builder.js, working on a running state (VesperPlay.create) and nothing else. mount() wires one
// editor to the page: toolbar, palette, the overlay with ghosts, handles and the reach of a jump, the level check list and
// the mouse and keyboard. Load it after builder.js and reach.js. Nothing here runs until mount() is called, and Node can load the file to test the editor.
(() => {
  'use strict';
  const W = 1280, H = 560;            // the stage's design size; the canvas shows it at any pixel size
  const reach = 8, eraser = 12;       // how close to an edge a handle grabs, and the eraser's radius (world px)
  const nearEnd = 350, growBy = 600;  // the world grows by growBy when the courier is nearEnd from its right end
  const B = () => globalThis.VesperBuilder, P = () => globalThis.VesperPlay;
  const clone = value => structuredClone(value);
  const markTime = 2000;              // how long the ring around a spot from the level check stays, in ms
  const layerColour = {path: '#4a86ff', back: '#a0a0a0', front: '#b070f0'};

  // The stage canvas shows world x from `cam` across 1280 design pixels and y from 0 across 560, whatever its CSS size.
  const toWorld = (rect, cam, clientX, clientY) => ({x: (clientX - rect.left) / rect.width * W + cam, y: (clientY - rect.top) / rect.height * H});
  const toClient = (rect, cam, p) => ({x: rect.left + (p.x - cam) / W * rect.width, y: rect.top + p.y / H * rect.height});
  const needsRoom = (level, player) => level.width - player.x < nearEnd;
  // Points from a to b, at most 8 px apart, so a fast eraser stroke leaves no gaps. a itself is left out.
  function along(a, b) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
    return Array.from({length: n}, (_, i) => ({x: a.x + (b.x - a.x) * (i + 1) / n, y: a.y + (b.y - a.y) * (i + 1) / n}));
  }

  // What a key press means to the editor, or null: Ctrl+Z (Cmd+Z) undoes, Delete and Backspace remove the selection.
  // Neither does anything while the focus is in a form field, where the same keys belong to the field.
  function keyCommand(e) {
    if (e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return null;
    const modifier = e.ctrlKey || e.metaKey;
    if (modifier && !e.shiftKey && e.key.toLowerCase() === 'z') return 'undo';
    return (e.key === 'Delete' || e.key === 'Backspace') && !modifier ? 'remove' : null;
  }
  // A small read-only view of an editor and its world for the browser checks. `s` is null until a world exists.
  function snapshot(s, st, {camera, tint, active, reachDrawn = null, warnings = [], marked = !!st.mark, selected}) {
    return clone({level: s?.level ?? null, player: s ? {x: s.player.x, y: s.player.y, grounded: s.player.grounded} : null,
      retries: s?.retries ?? 0, camera, monsters: s ? s.monsters.map(m => ({id: m.id, x: m.x, y: m.y})) : [],
      tool: st.tool, layer: st.layer, god: st.god, selection: st.selection, selected: selected ?? (st.selection ? [st.selection] : []), undoDepth: st.history.records.length, tint,
      note: st.note, active, reach: st.reach, reachDrawn, warnings: warnings.map(w => w.id),
      look: s?.look ? {x: s.look.x} : null, mark: st.mark && marked ? {id: st.mark.id, x: st.mark.x, y: st.mark.y} : null});
  }

  // `world()` returns the running state the editor works on; `changed()` is called after anything the page should redraw,
  // `hovered()` (default: the same) when only the pointer moved; `now()` is the clock for the ring around a spot;
  // `storage` is where saved formations are kept (a localStorage-like object, or none for this session only).
  // All level changes go through VesperBuilder and VesperPlay.rebuild; the courier is never reset.
  function create({world, changed = () => {}, hovered = changed, now = () => performance.now(), storage = null}) {
    // `selection` is the selected piece (the one clicked first); `more` holds the other entities of a selection of several.
    const ed = {tool: 'select', item: null, layer: 'path', god: true, reach: true, selection: null, more: [], note: '', history: B().history(), gestures: 0, drag: null, hover: null, mark: null};
    const selectedIds = () => ed.selection ? [ed.selection, ...ed.more] : [];
    // Drop selected ids the level no longer has (after an undo); the first one left becomes the selection.
    function prune() {
      const ids = selectedIds().filter(id => B().boundsOf(level(), id));
      ed.selection = ids[0] ?? null; ed.more = ids.slice(1);
    }
    // Saved formations: {id: formation}, read once from storage. `formNote` is the one line the bar shows about them.
    const loaded = B().loadFormations(storage);
    let saved = loaded.formations, formNote = loaded.note;
    const level = () => world().level;
    // The world only grows: a level from before keeps the width the courier has already reached.
    const keepWidth = back => back.width < level().width ? {...back, width: level().width} : back;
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
      if (result.undo) ed.history = B().record(ed.history, result.undo, {gesture});
      if (moved) changed();
      return !!result.undo;
    }
    const finish = () => {ed.drag = null; changed();};

    function setTool(tool) {ed.tool = tool; ed.item = null; ed.drag = null; ed.note = ''; changed();}
    function setItem(item) {ed.tool = 'place'; ed.item = item; ed.drag = null; ed.note = ''; changed();}
    function setGod(on) {
      ed.god = on; world().god = on; ed.note = '';
      if (!on) {ed.drag = null; ed.selection = null; ed.more = []; ed.hover = null;}
      changed();
    }
    function setReach(on) {ed.reach = on; changed();}
    function reset() {ed.history = B().history(); ed.selection = null; ed.more = []; ed.drag = null; ed.note = ''; ed.mark = null;}

    // The handle of the selected part under the point: its right edge resizes the width, a block's bottom edge its height.
    function handleAt(p) {
      const box = ed.selection && B().boundsOf(level(), ed.selection);
      if (!box || box.what !== 'part') return null;
      const r = Math.min(reach, (box.x2 - box.x1) / 3);
      if (box.kind === 'block' && Math.abs(p.y - box.y2) <= r && p.x >= box.x1 && p.x < box.x2 - r) return 'height';
      return Math.abs(p.x - box.x2) <= r && p.y >= box.y1 - r && p.y <= box.y2 + r ? 'width' : null;
    }
    function place(p) {
      const at = B().snap(p), {item} = ed;
      const result = item.kind === 'formation' ? B().placeFormation(level(), item.formation ?? item.id, at) : B().placeEntity(level(), item.type, at);
      if (edit(result)) {ed.selection = result.id ?? result.ids[0]; ed.more = []; ed.note = '';}
      else ed.note = 'Nothing to stand on there. Click on or above a path surface.';
      changed();
    }

    // The mouse. down() returns true when it took the press.
    // Shift-click on an entity adds it to the selection or takes it out. A selected part is never one of several, so it makes way.
    function toggle(id) {
      const only = ed.selection && B().boundsOf(level(), ed.selection)?.what === 'part';
      if (!ed.selection || only) {ed.selection = id; ed.more = [];}
      else if (id === ed.selection) {ed.selection = ed.more[0] ?? null; ed.more = ed.more.slice(1);}
      else if (ed.more.includes(id)) ed.more = ed.more.filter(other => other !== id);
      else ed.more = [...ed.more, id];
    }
    function down(p, {shift = false} = {}) {
      if (!ed.god || ed.drag) return false;
      const gesture = ++ed.gestures;
      ed.note = ''; ed.hover = p;
      if (ed.tool === 'place') {place(p); return true;}
      if (ed.tool === 'eraser') {
        ed.drag = {kind: 'erase', gesture, last: p};
        edit(B().erase(level(), p, eraser), gesture);
      } else if (ed.tool === 'select' && shift) {
        const hit = B().hitTest(level(), p);
        if (hit?.what === 'entity') toggle(hit.id);
      } else if (ed.tool === 'select') {
        const handle = handleAt(p), hit = handle ? null : B().hitTest(level(), p);
        // Pressing one of several selected entities keeps the selection, so a drag moves them all.
        if (!handle && !(hit && ed.more.length && selectedIds().includes(hit.id))) {ed.selection = hit?.id ?? null; ed.more = [];}
        if (handle || hit) ed.drag = {kind: handle ?? 'move', id: ed.selection, ids: selectedIds(), from: p, start: level(), gesture};
      } else ed.drag = {kind: 'draw', from: B().snap(p), to: B().snap(p), gesture};
      changed();
      return true;
    }
    function move(p) {
      ed.hover = p;
      const d = ed.drag;
      if (d?.kind === 'draw') d.to = B().snap(p);
      else if (d?.kind === 'erase') {
        for (const q of along(d.last, p)) edit(B().erase(level(), q, eraser), d.gesture);
        d.last = p;
      } else if (!d) {
        hovered(); return;
      } else {
        // Every step starts again from the level the drag began with, so a refused step shows that level, never a half move.
        const by = B().snap({x: p.x - d.from.x, y: p.y - d.from.y}), at = B().snap(p), box = B().boundsOf(d.start, d.id);
        edit(d.kind === 'move' ? (d.ids.length > 1 ? B().moveItems(d.start, d.ids, by.x, by.y) : B().movePart(d.start, d.id, by.x, by.y))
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
        if (!edit(B().addPart(level(), {...spec, layer: ed.layer}))) ed.note = 'Drag a little further to draw a part.';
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
      if (d.kind !== 'draw' && rec?.gesture === d.gesture) {
        ed.history = {...ed.history, records: ed.history.records.slice(0, -1)};
        show(keepWidth(rec.before));
        prune();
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
      prune();
      ed.note = '';
      finish();
      return true;
    }
    function remove() {
      if (!ed.god || !ed.selection) return false;
      const ids = selectedIds(), result = ids.length > 1 ? B().removeItems(level(), ids) : B().removeItem(level(), ed.selection);
      if (edit(result)) {ed.selection = null; ed.more = [];} else ed.note = ids.length > 1 ? 'A set piece of the level is in the selection and cannot be deleted.' : 'This piece is a set piece of the level and cannot be deleted.';
      changed();
      return !!result.undo;
    }
    // The group of the selected entity, if it has one. Ungroup lets the members of a formation be moved and deleted one by one.
    const groupOfSelection = () => level().entities.find(e => e.id === ed.selection)?.group;
    const canUngroup = () => ed.god && !!ed.selection && groupOfSelection() !== undefined;
    function ungroup() {
      if (!canUngroup()) return false;
      const done = edit(B().ungroup(level(), groupOfSelection()));
      ed.note = ''; changed();
      return done;
    }
    // ---- saved formations ----
    const formationId = {id: '_', label: '_'};
    const canSaveFormation = () => ed.god && !!B().formationFrom(level(), selectedIds(), formationId);
    // Save the selected monsters as a formation under this name (see VesperBuilder.nameFormation for the fallbacks). Not an edit of the level.
    function saveFormation(name) {
      if (!canSaveFormation()) return null;
      const formation = B().formationFrom(level(), selectedIds(), B().nameFormation(saved, name));
      saved = {...saved, [formation.id]: formation};
      persist();
      ed.note = ''; changed();
      return formation;
    }
    const persist = () => {formNote = B().saveFormations(storage, saved) ? '' : B().loadFormations(null).note;};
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
    // The Layer buttons: the layer of new parts, and of the selected part if there is one.
    function setLayer(layer) {
      ed.layer = layer;
      if (ed.god && ed.selection && B().boundsOf(level(), ed.selection)?.what === 'part') edit(B().setLayer(level(), ed.selection, layer));
      changed();
    }
    // "Test from here": the courier stands on the surface below the point. The run goes on as it was.
    function testFrom(p) {P().placeCourier(world(), p); changed();}
    // Called once per frame while the game runs: the world grows to the right as the courier nears its end.
    // A drag in progress goes on from the grown level, so its next step does not give the old width back.
    // A view sent to a warning goes back to the courier as soon as he moves.
    function tick() {
      const s = world();
      if (needsRoom(s.level, s.player)) {
        show(B().extendRight(s.level, growBy).level);
        if (ed.drag?.start) ed.drag.start = {...ed.drag.start, width: level().width};
      }
      if (s.look && (Math.abs(s.player.x - s.look.fromX) > 2 || Math.abs(s.player.y - s.look.fromY) > 2)) backToCourier();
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
      s.look = {x: w.x, fromX: s.player.x, fromY: s.player.y};
      ed.mark = {id: w.id, x: w.x, y: w.y, at: now()};
      changed();
    }
    function backToCourier() {
      const s = world();
      if (s?.look) {delete s.look; changed();}
    }
    const markAge = () => ed.mark ? now() - ed.mark.at : Infinity;
    const marked = () => markAge() < markTime;
    function cursor(p) {
      if (!ed.god) return '';
      if (ed.tool !== 'select') return ed.tool === 'place' ? 'copy' : 'crosshair';
      const handle = handleAt(p);
      return handle === 'width' ? 'ew-resize' : handle === 'height' ? 'ns-resize' : B().hitTest(level(), p) ? 'move' : '';
    }
    return {state: ed, setTool, setItem, setGod, setLayer, setReach, reset, down, move, up, cancel, leave, undo, remove, canUngroup, ungroup,
      selectedIds, canSaveFormation, saveFormation, removeFormation, formations, formationNote: () => formNote, testFrom, tick, cursor, handleAt,
      warnings, show: showWarning, backToCourier, markAge, marked};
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

  // Wire an editor to the page. `world()` is the running state; `run(state)` starts a run on a new state; `changed()`
  // asks for a repaint when the game is not running by itself.
  function mount({id, canvas, world, run, changed}) {
    const bar = id('builder-bar'), palette = id('builder-palette'), overlay = id('stage-overlay'), ctx = overlay.getContext('2d');
    let active = false, last = null, tint = false, levelKey = 'crossing', cam = 0, drawn = null;
    const storage = (() => {try {return globalThis.localStorage ?? null;} catch {return null;}})(); // reading it can throw where storage is blocked
    const editor = create({world, changed: () => {sync(); changed();}, hovered: changed, storage}), st = editor.state;
    const checkBox = id('level-check'), checkList = id('check-list'), checkSummary = id('check-summary'), lookBack = id('look-back');
    const levels = () => globalThis.VesperLevels;
    const newWorld = level => {
      const s = P().create({level: level ?? last ?? clone(levels().crossing)});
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
      button.addEventListener('click', () => editor.setItem(item));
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
    const formationGroup = el('div', 'palette-group'), formationItems = new Map();
    let shownFormations = '';
    palette.append(formationGroup);
    function renderFormations() {
      const list = editor.formations(), key = JSON.stringify(list.map(f => [f.id, f.label]));
      if (key === shownFormations) return;
      shownFormations = key;
      const first = items.findIndex(e => e.item.kind === 'formation');
      if (first >= 0) items.length = first;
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
        remove.addEventListener('click', () => editor.removeFormation(f.id));
        const row = el('div', 'palette-row');
        row.append(button, remove); formationGroup.append(row);
      }
    }
    renderFormations();

    function sync() {
      const on = st.god;
      renderFormations();
      for (const b of bar.querySelectorAll('[data-tool]')) {b.setAttribute('aria-pressed', String(st.tool === b.dataset.tool)); b.disabled = !on;}
      for (const b of bar.querySelectorAll('[data-layer]')) {b.setAttribute('aria-pressed', String(st.layer === b.dataset.layer)); b.disabled = !on;}
      for (const {button, item} of items) {button.setAttribute('aria-pressed', String(st.item === item)); button.disabled = !on;}
      id('undo-edit').disabled = !on || !st.history.records.length;
      id('delete-item').disabled = !on || !st.selection;
      id('save-formation').disabled = !editor.canSaveFormation();
      if (id('formation-note').textContent !== editor.formationNote()) id('formation-note').textContent = editor.formationNote();
      id('ungroup-item').disabled = !editor.canUngroup();
      id('god-mode').setAttribute('aria-pressed', String(on));
      id('tint-layers').setAttribute('aria-pressed', String(tint));
      id('reach-toggle').setAttribute('aria-pressed', String(st.reach));
      lookBack.hidden = !world()?.look;
      scheduleChecks();
      id('level-crossing').setAttribute('aria-pressed', String(levelKey === 'crossing'));
      id('level-yard').setAttribute('aria-pressed', String(levelKey === 'yard'));
      id('level-yard').disabled = !levels().practiceYard;
      id('level-monsters').setAttribute('aria-pressed', String(levelKey === 'monsters'));
      id('level-monsters').disabled = !levels().monsterYard;
      if (id('builder-note').textContent !== st.note) id('builder-note').textContent = st.note;
    }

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
        button.addEventListener('click', () => editor.show(w));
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
    function draw() {
      if (!active) return;
      const s = world(), level = s.level, box = st.selection && B().boundsOf(level, st.selection);
      const others = editor.selectedIds().slice(1).map(sel => B().boundsOf(level, sel)).filter(Boolean);
      cam = P().cameraX(s);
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
      drawReach(s, line);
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
      // The other members of a selection of several: the same dashed box, thinner.
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
      for (const b of others) ctx.strokeRect(b.x1 - cam, b.y1, b.x2 - b.x1, Math.min(b.y2, H) - b.y1);
      ctx.setLineDash([]);
      const d = st.drag, colour = layerColour[st.layer];
      ctx.lineWidth = 2; ctx.strokeStyle = ctx.fillStyle = colour;
      if (d?.kind === 'draw') {
        const x1 = Math.min(d.from.x, d.to.x) - cam, w = Math.abs(d.to.x - d.from.x);
        if (st.tool === 'block') {
          const y1 = Math.min(d.from.y, d.to.y), h = Math.abs(d.to.y - d.from.y);
          ctx.globalAlpha = .3; ctx.fillRect(x1, y1, w, h); ctx.globalAlpha = 1;
          ctx.setLineDash([6, 4]); ctx.strokeRect(x1, y1, w, h);
        } else if (st.tool === 'ground') {
          ctx.globalAlpha = .18; ctx.fillRect(x1, d.from.y, w, H - d.from.y); ctx.globalAlpha = 1;
          ctx.lineWidth = 3; line(x1, d.from.y, x1 + w, d.from.y);
        } else ctx.fillRect(x1, d.from.y - 2, w, 5);
        ctx.setLineDash([]);
      } else if (st.hover && st.god && (st.tool === 'eraser' || st.tool === 'place')) {
        ctx.strokeStyle = st.tool === 'eraser' ? '#ff9a9a' : '#a5eddc';
        ctx.beginPath(); ctx.arc(st.hover.x - cam, st.hover.y, st.tool === 'eraser' ? eraser : 6, 0, Math.PI * 2); ctx.stroke();
      }
      drawMark();
    }

    // ---- the page ----
    const at = e => toWorld(canvas.getBoundingClientRect(), cam, e.clientX, e.clientY);
    canvas.addEventListener('pointerdown', e => {
      if (active && e.button === 0 && editor.down(at(e), {shift: e.shiftKey})) canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!active) return;
      const p = at(e);
      editor.move(p);
      if (!st.drag) canvas.style.cursor = editor.cursor(p);
    });
    canvas.addEventListener('pointerup', e => {if (active) editor.up(at(e));});
    canvas.addEventListener('pointercancel', () => {if (active) editor.cancel();});
    canvas.addEventListener('pointerleave', () => {if (active && !st.drag) editor.leave();});
    canvas.addEventListener('contextmenu', e => {
      if (!active) return;
      e.preventDefault(); editor.testFrom(at(e));
    });
    document.addEventListener('keydown', e => {
      const command = active && keyCommand(e);
      if (command) {e.preventDefault(); if (command === 'undo') editor.undo(); else editor.remove();}
    });
    // A mouse press on a button must not take the keyboard away from the courier. Tab still reaches every button.
    for (const root of [bar, palette, checkBox]) root.addEventListener('mousedown', e => {if (e.target.closest('button')) e.preventDefault();});
    for (const b of bar.querySelectorAll('[data-tool]')) b.addEventListener('click', () => editor.setTool(b.dataset.tool));
    for (const b of bar.querySelectorAll('[data-layer]')) b.addEventListener('click', () => editor.setLayer(b.dataset.layer));
    id('undo-edit').addEventListener('click', () => editor.undo());
    id('delete-item').addEventListener('click', () => editor.remove());
    id('ungroup-item').addEventListener('click', () => editor.ungroup());
    // Save as formation: the name comes from the text field in the bar; Enter in the field saves too. The keyboard goes back to the stage.
    const nameField = id('formation-name');
    function saveFormation() {
      if (!editor.saveFormation(nameField.value)) return;
      nameField.value = ''; canvas.focus();
    }
    id('save-formation').addEventListener('click', saveFormation);
    nameField.addEventListener('keydown', e => {if (e.key === 'Enter') {e.preventDefault(); saveFormation();}});
    id('god-mode').addEventListener('click', () => editor.setGod(!st.god));
    id('tint-layers').addEventListener('click', () => {tint = !tint; sync(); changed();});
    id('reach-toggle').addEventListener('click', () => editor.setReach(!st.reach));
    lookBack.addEventListener('click', () => editor.backToCourier());
    function pick(key) {
      const base = {yard: levels().practiceYard, monsters: levels().monsterYard}[key] ?? levels().crossing;
      if (!base) return;
      levelKey = key; last = null; editor.reset();
      run(newWorld(clone(base)));
      sync();
    }
    id('level-crossing').addEventListener('click', () => pick('crossing'));
    id('level-yard').addEventListener('click', () => pick('yard'));
    id('level-monsters').addEventListener('click', () => pick('monsters'));
    id('level-reset').addEventListener('click', () => pick(levelKey));

    // A small read-only view of the builder for the browser checks.
    globalThis.__builder = Object.freeze({
      state: () => snapshot(world(), st, {camera: cam, tint, active, reachDrawn: drawn, warnings: world() ? editor.warnings() : [], marked: editor.marked(), selected: editor.selectedIds()}),
    });
    const visible = on => {
      active = on;
      for (const node of [bar, palette, overlay, checkBox]) node.hidden = !on;
      canvas.parentElement.classList.toggle('building', on);
      canvas.style.cursor = '';
    };
    return {
      newWorld, draw, tick: editor.tick, tint: () => tint,
      enter() {visible(true); cam = P().cameraX(world()); renderChecks(); sync();},
      leave(s) {last = s.level; st.drag = st.hover = null; visible(false);},
    };
  }

  globalThis.VesperBuilderUI = Object.freeze({create, mount, toWorld, toClient, needsRoom, keyCommand, snapshot});
})();
