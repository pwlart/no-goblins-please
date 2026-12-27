// The tester's mode, shell side: the badge in the corner and the note, a still of the game to draw and write on.
// The rules' side is in sim/ (G.god), what the server accepts in notes.mjs.
import { standing } from './sim/sim.js';
import { areaOf, setGod } from './sim/spot.js';
import { T, isGerman } from './texts.js';

// closed(message) is called when a note goes away; message is set if it was saved.
export function createGod({ closed }) {
  const $ = id => document.getElementById(id), box = $('note'), draw = $('draw'), text = $('text'), msg = $('msg'), badge = $('god'), pen = draw.getContext('2d'), still = document.createElement('canvas');
  const safe = new WeakMap(), down = new Set(); // the last safe ground of each game, also while the mode is off; keys held right now
  let on = false, N = null; // N: the open note

  const paint = () => {
    pen.drawImage(still, 0, 0); const w = Math.max(3, draw.width / 240); pen.lineCap = pen.lineJoin = 'round';
    for (const s of N.strokes) for (const [colour, width] of [['#200000', w * 1.9], ['#ff1a10', w]]) { pen.strokeStyle = colour; pen.lineWidth = width; pen.beginPath(); pen.moveTo(...s[0]); for (const q of s) pen.lineTo(q[0] + .01, q[1]); pen.stroke(); }
  };
  const say = s => { msg.textContent = s; };
  const close = message => { box.hidden = true; text.blur(); document.activeElement?.blur?.(); N = null; closed(message); };
  const dirty = () => !!N && (text.value !== '' || N.strokes.length > 0);
  async function save() {
    if (!N || !N.picture || N.saving) return; const mine = N; N.saving = text.readOnly = true; say(T('noteSaving'));
    try {
      const body = JSON.stringify({ text: text.value, ...mine.info, marked: draw.toDataURL('image/png'), clean: still.toDataURL('image/png') });
      const r = await fetch('/notiz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(20000) }).catch(() => { throw new Error(T('noteGone')); });
      if (!r.ok) throw new Error(r.status === 404 || r.status === 405 ? T('noteOld') : `HTTP ${r.status}`);
      close(T('noteSaved', { n: (await r.json()).name }));
    } catch (e) { console.warn(`Note not saved: ${e.message}`); say(T('noteFailed', { e: e.message })); mine.saving = text.readOnly = false; text.focus(); }
  }

  // Mouse on the picture. Positions are in picture pixels; the canvas shows it with object-fit: contain.
  const where = e => { const r = draw.getBoundingClientRect(), k = Math.min(r.width / draw.width, r.height / draw.height); return [(e.clientX - r.x - (r.width - draw.width * k) / 2) / k, (e.clientY - r.y - (r.height - draw.height * k) / 2) / k]; };
  draw.addEventListener('pointerdown', e => { if (!N || !N.picture || N.saving || e.button !== 0) return; draw.setPointerCapture(e.pointerId); N.line = [where(e)]; N.strokes.push(N.line); N.armed = false; say(''); paint(); });
  draw.addEventListener('pointermove', e => { if (N?.line) { N.line.push(where(e)); paint(); } });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) draw.addEventListener(n, () => { if (N) N.line = null; });
  box.addEventListener('mousedown', e => { if (e.target !== text) e.preventDefault(); }); // the caret stays in the text
  $('undo').addEventListener('click', () => { if (N && !N.saving) { N.strokes.pop(); N.line = null; paint(); } });
  $('save').addEventListener('click', save); $('drop').addEventListener('click', () => { if (N && !N.saving) close(); });
  addEventListener('keydown', e => down.add(e.code), true); addEventListener('keyup', e => { down.delete(e.code); N?.held.delete(e.code); }, true); addEventListener('blur', () => down.clear());

  return {
    get on() { return on; }, get open() { return !!N; }, get wants() { return !!N && !N.picture; }, get dirty() { return dirty(); },
    track(G) { const s = standing(G); if (s) safe.set(G, s); },
    apply(G) { if (on) setGod(G, true, safe.get(G)); },
    toggle(G) { on = !on; return setGod(G, on, safe.get(G)); }, // true: it has left him the chain
    hud(G) {
      const way = G.drill ? `${T('wayBadge', { n: G.grip.way, name: T(`way${G.grip.way}`) })}\n` : ''; // the trainer's way
      const s = on ? `GOD   x ${G.p.x.toFixed(1)}   y ${G.p.y.toFixed(1)}   ${areaOf(G.p.x, G.L)}\n${way}${T('godHint')}` : '';
      if (badge.textContent !== s) badge.textContent = s; if (badge.hidden === on) { badge.hidden = !on; document.body.classList.toggle('god', on); }
    },
    // Opens the note about this moment; its picture follows with grab().
    ask(G, quality) {
      let state = null; try { state = JSON.parse(JSON.stringify(G)); } catch { /* the note does without */ }
      if (G.drill && state) state.grip = { ...G.grip }; // the trainer's way and values (G.drill is in the state already)
      N = { info: { time: new Date().toISOString(), x: G.p.x, y: G.p.y, area: areaOf(G.p.x, G.L) || (G.drill ? 'A' : ''), checkpoint: G.check, language: isGerman() ? 'de' : 'en', quality, god: !!G.god, state }, strokes: [], line: null, held: new Set(down), armed: false, picture: false, saving: false };
      pen.clearRect(0, 0, draw.width, draw.height); text.value = ''; text.readOnly = false; say('');
      text.placeholder = T('noteAsk'); $('undo').textContent = T('undo'); $('save').textContent = T('save'); $('drop').textContent = T('discard');
      box.hidden = false; text.focus();
    },
    // Must be called right after the game was drawn, within the same frame: the WebGL picture is gone afterwards.
    grab(canvas) { still.width = draw.width = canvas.width; still.height = draw.height = canvas.height; still.getContext('2d').drawImage(canvas, 0, 0); N.picture = true; paint(); },
    // Every key press while the note is open ends here; none reaches the game.
    key(e) {
      if (e.repeat && N.held.has(e.code)) return e.preventDefault(); // held since before the note: not typing
      if (e.code === 'Escape') { e.preventDefault(); if (e.repeat || N.saving) return; if (dirty() && !N.armed) { N.armed = true; say(T('noteSure')); } else close(); return; }
      if (e.key !== 'Control' && e.key !== 'Meta' && N.armed) { N.armed = false; say(''); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (!e.repeat) save(); return; }
      if (e.key.length === 1 && !e.ctrlKey && document.activeElement !== text) { if (e.code === 'Space' && e.target.tagName === 'BUTTON') return; text.focus(); }
    },
  };
}
