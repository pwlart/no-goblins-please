// The level builder's interface. create() is the editor: tools, the selection and a pointer gesture machine over the
// pure edit operations in builder.js, working on a running state (VesperPlay.create) and nothing else. mount() wires one
// editor to the page: toolbar, palette, the overlay with ghosts and handles, and the mouse and keyboard. Load it after
// builder.js. Nothing here runs until mount() is called, and Node can load the file to test the editor.
(() => {
  'use strict';
  const W = 1280, H = 560;            // the stage's design size; the canvas shows it at any pixel size
  const reach = 8, eraser = 12;       // how close to an edge a handle grabs, and the eraser's radius (world px)
  const nearEnd = 350, growBy = 600;  // the world grows by growBy when the courier is nearEnd from its right end
  const B = () => globalThis.VesperBuilder, P = () => globalThis.VesperPlay;
  const clone = value => structuredClone(value);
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

  // `world()` returns the running state the editor works on; `changed()` is called after anything the page should redraw,
  // `hovered()` (default: the same) when only the pointer moved.
  // All level changes go through VesperBuilder and VesperPlay.rebuild; the courier is never reset.
  function create({world, changed = () => {}, hovered = changed}) {
    const ed = {tool: 'select', item: null, layer: 'path', god: true, selection: null, note: '', history: B().history(), gestures: 0, drag: null, hover: null};
    const level = () => world().level;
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
      if (!on) {ed.drag = null; ed.selection = null; ed.hover = null;}
      changed();
    }
    function reset() {ed.history = B().history(); ed.selection = null; ed.drag = null; ed.note = '';}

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
      const result = item.kind === 'formation' ? B().placeFormation(level(), item.id, at) : B().placeEntity(level(), item.type, at);
      if (edit(result)) {ed.selection = result.id ?? result.ids[0]; ed.note = '';}
      else ed.note = 'Nothing to stand on there. Click on or above a path surface.';
      changed();
    }

    // The mouse. down() returns true when it took the press.
    function down(p) {
      if (!ed.god || ed.drag) return false;
      const gesture = ++ed.gestures;
      ed.note = ''; ed.hover = p;
      if (ed.tool === 'place') {place(p); return true;}
      if (ed.tool === 'eraser') {
        ed.drag = {kind: 'erase', gesture, last: p};
        edit(B().erase(level(), p, eraser), gesture);
      } else if (ed.tool === 'select') {
        const handle = handleAt(p), hit = handle ? null : B().hitTest(level(), p);
        if (!handle) ed.selection = hit?.id ?? null;
        if (handle || hit) ed.drag = {kind: handle ?? 'move', id: ed.selection, from: p, start: level(), gesture};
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
        edit(d.kind === 'move' ? B().movePart(d.start, d.id, by.x, by.y)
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
    const leave = () => {ed.hover = null; changed();};

    function undo() {
      if (!ed.god) return false;
      const taken = B().undo(ed.history);
      if (!taken) return false;
      ed.history = taken.history;
      // The world only grows: undoing an edit keeps the width the courier has already reached.
      const now = level(), back = taken.level.width < now.width ? {...taken.level, width: now.width} : taken.level;
      show(back);
      if (ed.selection && !B().boundsOf(back, ed.selection)) ed.selection = null;
      ed.note = '';
      finish();
      return true;
    }
    function remove() {
      if (!ed.god || !ed.selection) return false;
      const result = B().removeItem(level(), ed.selection);
      if (edit(result)) ed.selection = null; else ed.note = 'That part belongs to the crossing and cannot be deleted.';
      changed();
      return !!result.undo;
    }
    // The Layer buttons: the layer of new parts, and of the selected part if there is one.
    function setLayer(layer) {
      ed.layer = layer;
      if (ed.god && ed.selection && B().boundsOf(level(), ed.selection)?.what === 'part') edit(B().setLayer(level(), ed.selection, layer));
      changed();
    }
    // "Test from here": the courier stands on the surface below the point. The run goes on as it was.
    function testFrom(p) {P().placeCourier(world(), p); changed();}
    // Called once per frame while the game runs: the world grows to the right as the courier nears its end.
    function tick() {
      const s = world();
      if (needsRoom(s.level, s.player)) show(B().extendRight(s.level, growBy).level);
    }
    function cursor(p) {
      if (!ed.god) return '';
      if (ed.tool !== 'select') return ed.tool === 'place' ? 'copy' : 'crosshair';
      const handle = handleAt(p);
      return handle === 'width' ? 'ew-resize' : handle === 'height' ? 'ns-resize' : B().hitTest(level(), p) ? 'move' : '';
    }
    return {state: ed, setTool, setItem, setGod, setLayer, reset, down, move, up, leave, undo, remove, testFrom, tick, cursor, handleAt};
  }

  // Palette items beyond the monster cards and formations, which come from their registries.
  const goodies = [
    {kind: 'entity', type: 'badge', label: 'Pilgrim’s badge', explain: 'A keepsake the courier collects on foot. It is counted at the finish bell.'},
    {kind: 'entity', type: 'ring', label: 'Bronze ring', explain: 'Hangs in the air as a target for the upward throw.'},
  ];
  const markers = [
    {kind: 'entity', type: 'lantern', label: 'Lantern', explain: 'A checkpoint. Once the courier has passed it, a fall or a hit brings him back here.'},
    {kind: 'entity', type: 'bell', label: 'Finish bell', explain: 'Ends the run when the courier reaches it. You can keep building past it.'},
  ];

  // Wire an editor to the page. `world()` is the running state; `run(state)` starts a run on a new state; `changed()`
  // asks for a repaint when the game is not running by itself.
  function mount({id, canvas, world, run, changed}) {
    const bar = id('builder-bar'), palette = id('builder-palette'), overlay = id('stage-overlay'), ctx = overlay.getContext('2d');
    let active = false, last = null, tint = false, levelKey = 'crossing', cam = 0;
    const editor = create({world, changed: () => {sync(); changed();}, hovered: changed}), st = editor.state;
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
    const groups = [['Monsters', Object.values(globalThis.VesperMonsters).map(c => ({kind: 'entity', type: c.id, label: c.label, explain: c.explain}))],
      ['Goodies', goodies], ['Markers', markers],
      ['Formations', Object.values(globalThis.VesperFormations).map(f => ({kind: 'formation', id: f.id, type: f.id, label: f.label, explain: f.explain}))]];
    for (const [title, list] of groups) {
      const group = el('div', 'palette-group'), heading = el('h3', 'eyebrow', title);
      group.append(heading);
      for (const item of list) {
        const button = el('button', 'palette-item');
        button.type = 'button'; button.id = 'palette-' + item.type; button.setAttribute('aria-pressed', 'false');
        button.append(el('span', 'name', item.label), el('span', 'explain', item.explain));
        button.addEventListener('click', () => editor.setItem(item));
        items.push({button, item}); group.append(button);
      }
      palette.append(group);
    }

    function sync() {
      const on = st.god;
      for (const b of bar.querySelectorAll('[data-tool]')) {b.setAttribute('aria-pressed', String(st.tool === b.dataset.tool)); b.disabled = !on;}
      for (const b of bar.querySelectorAll('[data-layer]')) {b.setAttribute('aria-pressed', String(st.layer === b.dataset.layer)); b.disabled = !on;}
      for (const {button, item} of items) {button.setAttribute('aria-pressed', String(st.item === item)); button.disabled = !on;}
      id('undo-edit').disabled = !on || !st.history.records.length;
      id('delete-item').disabled = !on || !st.selection;
      id('god-mode').setAttribute('aria-pressed', String(on));
      id('tint-layers').setAttribute('aria-pressed', String(tint));
      id('level-crossing').setAttribute('aria-pressed', String(levelKey === 'crossing'));
      id('level-yard').setAttribute('aria-pressed', String(levelKey === 'yard'));
      id('level-yard').disabled = !levels().practiceYard;
      if (id('builder-note').textContent !== st.note) id('builder-note').textContent = st.note;
    }

    // ---- the overlay: what the editor shows on top of the stage, in world coordinates shifted by the camera ----
    function draw() {
      if (!active) return;
      const s = world(), level = s.level, box = st.selection && B().boundsOf(level, st.selection);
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
    }

    // ---- the page ----
    const at = e => toWorld(canvas.getBoundingClientRect(), cam, e.clientX, e.clientY);
    canvas.addEventListener('pointerdown', e => {
      if (active && e.button === 0 && editor.down(at(e))) canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!active) return;
      const p = at(e);
      editor.move(p);
      if (!st.drag) canvas.style.cursor = editor.cursor(p);
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => {if (active) editor.up(at(e));});
    canvas.addEventListener('pointerleave', () => {if (active && !st.drag) editor.leave();});
    canvas.addEventListener('contextmenu', e => {
      if (!active) return;
      e.preventDefault(); editor.testFrom(at(e));
    });
    document.addEventListener('keydown', e => {
      if (!active || e.altKey) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {e.preventDefault(); editor.undo();}
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey && !e.metaKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) {
        e.preventDefault(); editor.remove();
      }
    });
    // A mouse press on a button must not take the keyboard away from the courier. Tab still reaches every button.
    for (const root of [bar, palette]) root.addEventListener('mousedown', e => {if (e.target.closest('button')) e.preventDefault();});
    for (const b of bar.querySelectorAll('[data-tool]')) b.addEventListener('click', () => editor.setTool(b.dataset.tool));
    for (const b of bar.querySelectorAll('[data-layer]')) b.addEventListener('click', () => editor.setLayer(b.dataset.layer));
    id('undo-edit').addEventListener('click', () => editor.undo());
    id('delete-item').addEventListener('click', () => editor.remove());
    id('god-mode').addEventListener('click', () => editor.setGod(!st.god));
    id('tint-layers').addEventListener('click', () => {tint = !tint; sync(); changed();});
    function pick(key) {
      const base = key === 'yard' ? levels().practiceYard : levels().crossing;
      if (!base) return;
      levelKey = key; last = null; editor.reset();
      run(newWorld(clone(base)));
      sync();
    }
    id('level-crossing').addEventListener('click', () => pick('crossing'));
    id('level-yard').addEventListener('click', () => pick('yard'));
    id('level-reset').addEventListener('click', () => pick(levelKey));

    // A small read-only view of the builder for the browser checks.
    globalThis.__builder = Object.freeze({
      state: () => {
        const s = world();
        return clone({level: s.level, player: {x: s.player.x, y: s.player.y, grounded: s.player.grounded}, retries: s.retries, camera: cam, monsters: s.monsters.map(m => ({id: m.id, x: m.x, y: m.y})),
          tool: st.tool, layer: st.layer, god: st.god, selection: st.selection, undoDepth: st.history.records.length, tint, note: st.note, active});
      },
    });
    const visible = on => {
      active = on;
      for (const node of [bar, palette, overlay]) node.hidden = !on;
      canvas.parentElement.classList.toggle('building', on);
      canvas.style.cursor = '';
    };
    return {
      newWorld, draw, tick: editor.tick, tint: () => tint,
      enter() {visible(true); cam = P().cameraX(world()); sync();},
      leave(s) {last = s.level; st.drag = st.hover = null; visible(false);},
    };
  }

  globalThis.VesperBuilderUI = Object.freeze({create, mount, toWorld, toClient, needsRoom});
})();
