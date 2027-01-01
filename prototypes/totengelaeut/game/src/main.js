// Shell: loads, runs the rules at 60 steps a second, draws as often as the display wants, reads every kind of input.
// URL: ?capture (nothing runs by itself, see window.TG) ?bot ?check=n ?at=x,y ?area=id ?lang=de|en ?q=high|mid|low ?fps ?nofg ?mute
// The save (sim/keep.js) is written at checkpoints and finds; an address that says where or how to play leaves it alone.
// Keys for testing, not in the help: G god mode, then N writes a note about what one sees (god.js), B opens the colour sliders (look.js).
// The chain trainer (trainer.js) is shut for now: only ?area=trainer leads there, or ?trainer, with which T on the title and in
// the test mode does so again. It leaves the save alone.
import { fallen } from './sim/shatter.js';
import { create, step, DT } from './sim/sim.js';
import { bot } from './sim/bot.js';
import { createRenderer, SOFT, WEAK } from './render/renderer.js';
import { createView } from './view/view.js';
import { markTop } from './view/works-cam.js';
import { createAudio } from './audio.js';
import { flatLines } from './cues.js';
import { setLang, isGerman, T, TX, forTouch } from './texts.js';
import { parseAt, startAt, bequeath, owed } from './sim/spot.js';
import { quitter } from './quit.js';
import { LEVELS as WORLDS } from './sim/levels/index.js';
import { trialKeep, pack, unpack, stamp, toSave, giveBack } from './sim/keep.js';
import { onward, moveOn, due } from './areas.js';
import { LEVELS } from './render/tune.js';
import { createGod } from './god.js';
import { createLook } from './look.js';
import { HEN, createHud, account, twice, SURE } from './hud.js';
import { createTrainer } from './trainer.js';

const qs = new URLSearchParams(location.search), $ = id => document.getElementById(id), canvas = $('c'), body = document.body, KEYS = ['l', 'r', 'u', 'd', 'jump', 'throw'];
const none = () => Object.fromEntries(KEYS.map(k => [k, false])), store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } }, remove(k) { try { localStorage.removeItem(k); } catch { /* private window */ } } };
const AREA = Object.hasOwn(WORLDS, qs.get('area')) ? qs.get('area') : 'cemetery', WORLD = WORLDS[AREA];
const CHECK = Math.max(0, Math.min(WORLD.CHECK.length - 1, Math.floor(+qs.get('check')) || 0)), AT = parseAt(qs.get('at'), WORLD);
// saved: the packed keep, or null. armedAt: when "anew" was last asked for on the title (Backspace, its line, the pad's Back),
// or null; see twice() in hud.js.
// TOLD: the way was left with the test mode on where that gave the chain; the next run says so.
const SAVE = 'totengelaeut-save', TOLD = 'totengelaeut-kette', TEST = ['bot', 'check', 'at', 'capture'].some(k => qs.has(k)) || Object.hasOwn(WORLDS, qs.get('area'));
const trial = (area = AREA) => trialKeep(WORLDS[area]); // of a direct start or a title; undefined: a new one
let saved = TEST ? null : store.get(SAVE), armedAt = null;
if (saved !== null && !unpack(saved)) { console.warn('The save is broken or from another version: starting fresh.'); saved = null; }
// Whether nothing may go under the save's keys: an address that says where or how to play, or a level only for trying things
// out, such as the chain trainer. Every writer of the save asks this one.
const sealed = () => TEST || !!G.L.trial;
const save = () => { const text = !sealed() && toSave(G); if (text) store.set(SAVE, saved = text); }; // what and when: sim/keep.js
let mode = 'load', G = create({ area: AREA, check: CHECK, keep: trial() }), R = null, view = null, demo = qs.has('bot'), note = '', noteT = 0, stop = 0, endT = 0, touch = matchMedia('(pointer: coarse)').matches;
// The chain trainer (trainer.js): its settings and scores have a key of their own; bot and picture runs keep none.
const offered = qs.has('trainer') || AREA === 'trainer';
const trainer = createTrainer({ $, store, keeps: !qs.has('bot') && !qs.has('capture') });
setLang((qs.get('lang') || store.get('tg-lang') || qs.get('sys') || (navigator.language || 'en')).slice(0, 2).toLowerCase() === 'de');

// ---- sound; a failing sound system must never stop the game
let audio = null; try { audio = createAudio({ base: 'assets/audio/' }); } catch (e) { console.warn(`No sound: ${e.message}`); }
const snd = (f, ...a) => { try { return audio && audio[f] && audio[f](...a); } catch (e) { if (!snd.told) { snd.told = true; console.warn(`Sound failed: ${e.message}`); } } };

// While a note is open the game stands still and hears nothing; afterwards it goes on from the very same state.
let padLock = false, alpha = 1; // a pad button held while the note closes counts only once it was let go
const god = createGod({ closed: message => { clearInput(); padLock = true; last = 0; snd('sleep', document.hidden); if (message) tell(message); } });
const look = createLook(s => tell(s));
const openNote = () => { clearInput(); snd('sleep', true); god.ask(G, { tier: LEVELS[R.at].tier, level: R.at }); };

const setMode = m => { mode = m; body.dataset.mode = m; }, board = createHud($('hud'));
// Escape on the title, twice (quit.js). The finds are saved as they come; this writes the last of them once more.
const quit = quitter({
  save: () => { if (!sealed() && saved !== null) store.set(SAVE, saved); },
  close: () => window.close(),
  left: () => { try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* the card says how */ } setMode('bye'); words(); },
});
// The test mode gave him the chain by the switch (spot.js bequeath): it is saved at once, and one line says so, and whether
// it is only lent (keep.js).
const sayKept = () => { tell(T((G.own || G.keep).lent ? 'lentChain' : 'keepChain')); noteT = 5; };
const kept = () => { sayKept(); if (!sealed()) store.set(SAVE, saved = pack(stamp(G))); };
// The same when the way is left with the mode still on (title, reload, closing): the real run goes into the save with its time
// and deaths (stamp gives the real ones in the mode), and the chain where it is due; nothing else of the trial.
function leftTest() {
  if (!G.god || mode !== 'play') return; // the title's own run has no say
  const got = bequeath(G); if (sealed() || !got && saved === null) return; // where nothing was saved yet, only the chain starts a save
  store.set(SAVE, saved = pack(stamp(G))); if (got) store.set(TOLD, '1');
}
addEventListener('pagehide', leftTest);
const padOn = () => !!navigator.getGamepads && [...navigator.getGamepads()].some(g => g && g.connected);
// The line that starts over names what does it here: the key, unless this is a touch screen, and the pad's button if one is there.
function anewLine() {
  const pad = padOn(), k = [touch ? '' : T('bksp'), pad ? 'Back/Select' : ''].filter(Boolean).join(T('or'));
  return T((k ? 'anew' : 'anewTap') + (armedAt !== null ? 'Sure' : ''), { k });
}
function words() {
  document.documentElement.lang = isGerman() ? 'de' : 'en'; document.title = T('title'); $('name').textContent = T('title'); $('sub').textContent = T('tag'); $('credits').textContent = T('credits'); $('go').textContent = mode === 'load' ? T('load') : T(touch ? 'startTouch' : saved ? 'cont' : 'start'); $('anew').textContent = mode !== 'load' && saved ? anewLine() : ''; $('keys').textContent = T(touch ? 'keysTouch' : 'keys'); $('keys2').textContent = touch ? '' : T('keys2'); $('again').textContent = T(touch ? 'againTouch' : 'again'); $('practise').textContent = mode === 'load' || !offered ? '' : touch ? T('practiseTap') : T('practise', { k: padOn() ? 'T / Y' : 'T' });
  const local = ['localhost', '127.0.0.1'].includes(location.hostname); // the game comes from a server window on this computer
  $('quit').textContent = touch || mode === 'load' ? '' : T(quit.asked ? 'quitSure' : 'quit') + (quit.asked && local ? ` ${T('quitServer')}` : '');
  $('byeT').textContent = T('bye'); $('byeHow').textContent = T(qs.has('app') ? 'byeHow' : 'byeTab'); $('byeBack').textContent = T('byeBack'); $('byeServer').textContent = local ? T('byeServer') : '';
  // The end card is the one of the area it ends: its own words, and the account of what was to be had there.
  const end = TX[`end_${G.L.id}`] ? `end_${G.L.id}` : 'end'; $('endT').textContent = T(end); $('endT').classList.toggle('long', end !== 'end');
  if (end === 'end_works') $('endT').insertAdjacentHTML?.('beforeend', ` ${HEN}`); // he keeps one chicken
  $('stats').textContent = T('stats', account(G));
}
const tell = s => { note = s; noteT = 1.6; };
// The title shows the area the run would go on in.
function title() {
  // Deaths and time of the run that is left are kept too.
  leftTest(); if (mode === 'play' && !sealed() && !G.god && (G.phase === 'play' || G.phase === 'ferry' || G.phase === 'line') && saved !== null) store.set(SAVE, saved = pack(stamp(G)));
  trainer.leave(); quit.forget(); snd('leave'); stop = 0; armedAt = null; move = null; const area = unpack(saved)?.area || AREA; G = create({ area, keep: trial(area) }); god.apply(G); view.clear(); view.snap(); board.reset(G); setMode('title'); $('end').classList.remove('on'); words(); }
// Into the chain trainer at the start of station `check`: a game of its own, with a trial keep and the grip chosen there. From
// a run (the test mode) the way is first left as for the title, so that the save says what it would say then.
function practise(check = 0) {
  if (mode === 'play') title();
  quit.forget(); snd('leave'); stop = 0; armedAt = null; move = null; G = trainer.enter(check); god.apply(G); view.clear(); view.snap(); board.reset(G); clearInput(); setMode('play'); $('end').classList.remove('on'); snd('start');
}
// from: the keep a lost graphics context left behind. Else the run goes on from the save, or starts where the address says.
function begin(from) {
  if (!from && AREA === 'trainer') return practise(CHECK); // ?area=trainer
  quit.forget(); snd('leave'); stop = 0; armedAt = null; move = null; const keep = unpack(from || saved), back = !!keep && giveBack(keep), paid = !!keep && owed(keep); // a lent chain goes back before the safe; behind it nobody is left without
  G = keep ? create({ area: keep.area, check: keep.check, keep }) : AT ? startAt(AT, AREA, trial()) : create({ area: AREA, check: CHECK, keep: trial() }); god.apply(G); view.clear(); view.snap(); board.reset(G); clearInput(); setMode('play'); $('end').classList.remove('on'); snd('start');
  if (keep && !sealed() && (back || paid || store.get(TOLD))) { if (back || paid) store.set(SAVE, saved = pack(keep)); if (back) { tell(T('loanBack')); noteT = 5; } else sayKept(); store.remove(TOLD); }
}
// Where an exit leads on to another area (areas.js onward): the picture goes dark, that area's files come, and he is there,
// with the save saying so. move: the change under way, or null; its time runs with the rule steps.
let move = null;
function travel() {
  if (!move) { const to = onward(G); if (!to) return; const m = move = { to, t: 0, ready: false }; view.load(to).finally(() => { m.ready = true; if (m.late) view.dress(G.L.id, true); }); return; } // late: after LIMIT he went on with stand-ins
  move.t += DT; if (due(move)) arrive();
}
function arrive() {
  const closed = sealed(); move.late = !move.ready; G = moveOn(G, move.to); move = null; stop = 0; if (!closed && !G.god) store.set(SAVE, saved = pack(stamp(G)));
  god.apply(G); snd('leave'); view.dress(G.L.id); view.clear(); view.snap(); board.reset(G);
}
// On a title with a save: the first time asks, the second forgets everything.
function anew() {
  if (sealed()) return; const r = twice(armedAt, performance.now()); armedAt = r.at; if (r.erase) { saved = null; store.remove(SAVE); store.remove(TOLD); view.forget(); begin(); } else if (r.ask) words();
}

// What a key, a tap or a button did in the trainer (trainer.js).
const act = did => { if (did === 'leave') title(); else if (did === 'moved') view.snap(); };

// ---- input: every source has its own set, so releasing one never releases another
const MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'jump', KeyK: 'jump', KeyX: 'throw', KeyJ: 'throw', KeyC: 'throw', ControlLeft: 'throw' };
// taps: pressed since the last step, so that a quick press during a hit stop or a slow frame still counts
const keys = new Set(), fingers = new Map(), taps = new Set(); let padWas = false, backWas = false, yWas = false, bit = false; // bit: a tap that bites in the trainer's split (J, the skull button)
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], untap = () => { taps.clear(); bit = false; };
for (const n of ['gamepadconnected', 'gamepaddisconnected']) addEventListener(n, () => words());
function clearInput() { keys.clear(); fingers.clear(); untap(); }
addEventListener('blur', clearInput); document.addEventListener('visibilitychange', () => { clearInput(); last = 0; snd('sleep', document.hidden || god.open); });
addEventListener('beforeunload', e => { if (god.dirty || mode === 'play' && keys.has('ControlLeft')) e.preventDefault(); }); // throwing with Ctrl while aiming with W is Ctrl+W
const press = () => { if (mode === 'title') begin(); else if (mode === 'bye') title(); else if (mode === 'play' && G.phase === 'end' && !onward(G) && endT > 3) title(); };
addEventListener('keydown', e => {
  if (god.open) return god.key(e);
  if (e.repeat) { if (MAP[e.code] || G.drill && /^(Tab|Page)/.test(e.code)) e.preventDefault(); return; } if (e.metaKey || e.altKey || (e.ctrlKey && !(mode === 'play' && MAP[e.code]))) return; snd('start');
  if (mode === 'load') return; if (mode === 'bye') { if (e.code !== 'Tab' && !/^F\d/.test(e.code)) title(); return; }
  if (e.code === 'Escape') { if (mode === 'play') title(); else if (mode === 'title') { quit.press(performance.now()); words(); } return; } // an open note has had it already
  if (e.code === 'KeyG') { if (!move && god.toggle(G)) kept(); if (!god.on) look.close(); return; } // on the title: for the run to come; in the black change the exit was the trial's
  if (e.code === 'KeyN' && god.on && mode === 'play') { e.preventDefault(); openNote(); return; }
  if (e.code === 'KeyB' && god.on && R) { look.toggle(R.look); return; }
  if (e.code === 'KeyM') { const m = snd('mute'); tell(T('mute')[m ? 0 : 1] || ''); return; }
  if (e.code === 'KeyL') { setLang(!isGerman()); store.set('tg-lang', isGerman() ? 'de' : 'en'); words(); return; }
  // T: into the chain trainer from the title or out of a run in the test mode, and back to the title from it.
  if (offered && e.code === 'KeyT' && (mode === 'title' || mode === 'play' && !move && (G.drill || god.on))) { e.preventDefault(); demo = false; if (mode === 'play' && G.drill) title(); else practise(); return; }
  if (mode === 'play' && G.drill) { const did = trainer.key(G, e.code); if (did) { e.preventDefault(); demo = false; act(did); if (trainer.open) for (const c of ARROWS) keys.delete(c); return; } }
  if (e.code === 'Tab' || /^F\d/.test(e.code)) return; if (e.code === 'Backspace' && mode === 'title' && saved) { e.preventDefault(); anew(); return; } if (MAP[e.code]) { e.preventDefault(); if (mode === 'play') { keys.add(e.code); taps.add(MAP[e.code]); if (e.code === 'KeyJ') bit = true; } } demo = false; press();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('contextmenu', e => { if (e.target.id !== 'text') e.preventDefault(); });
addEventListener('pointerdown', e => { if (god.open) return; if (e.pointerType === 'touch' && !touch) { touch = trainer.touch = true; body.classList.add('touch'); words(); } snd('start'); if (mode === 'load') return; if (mode === 'title' && saved && e.target.id === 'anew') { if (e.button === 0) anew(); return; } if (mode === 'title' && e.target.id === 'practise') { if (e.button === 0) practise(); return; }
  const t = mode === 'play' && G.drill && (e.target.closest?.('[data-t]') || e.target).dataset?.t; if (t) { if (e.button === 0) { demo = false; act(trainer.tap(G, t)); } return; } // the trainer's card and panel
  const k = e.target.dataset && e.target.dataset.k; if (mode === 'play' && G.phase !== 'end') { fingers.set(e.pointerId, k || ''); if (k) { taps.add(k); if (k === 'throw') bit = true; demo = false; } } else { demo = false; press(); } });
addEventListener('pointermove', e => { if (!fingers.has(e.pointerId)) return; const el = document.elementFromPoint(e.clientX, e.clientY); fingers.set(e.pointerId, (el && el.dataset.k) || ''); });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { fingers.delete(e.pointerId); if (e.pointerType === 'touch' && !god.open) snd('start'); }); if (touch) body.classList.add('touch');
trainer.touch = touch;
function read() {
  const i = none(); for (const c of keys) i[MAP[c]] = true; for (const k of fingers.values()) if (k) i[k] = true; for (const k of taps) i[k] = true;
  // bites: the throw comes from J, the skull button or the pad's X or RB (in the trainer's split the others only throw).
  let any = false, back = false, held = false, bites = bit || keys.has('KeyJ') || [...fingers.values()].includes('throw');
  const inside = mode === 'play' && !!G.drill, panel = inside && trainer.open, onReset = panel && trainer.row === 'reset', down = new Set();
  for (const g of document.hasFocus() && navigator.getGamepads ? navigator.getGamepads() : []) { if (!g || !g.connected) continue; const b = n => !!(g.buttons[n] && g.buttons[n].pressed), x = g.axes[0] || 0, y = g.axes[1] || 0; if (padLock) { held = held || g.buttons.some(n => n.pressed) || Math.abs(x) > .4 || Math.abs(y) > .5; continue; } g.buttons.forEach((n, k) => { if (n && n.pressed) down.add(k); }); if (x < -.4 || !panel && b(14)) i.l = true; if (x > .4 || !panel && b(15)) i.r = true; if (y < -.5 || !panel && b(12)) i.u = true; if (y > .5 || !panel && b(13)) i.d = true; if (b(0) && !onReset) i.jump = true; if (b(2) || b(1) || b(7) || b(5)) i.throw = true; bites = bites || b(2) || b(5); any = any || b(0) || b(9); back = back || b(8); }
  act(trainer.pad(inside ? G : null, down)); if (inside && i.throw && !bites && trainer.data.all.split) i.plain = true;
  const y = down.has(3); if (offered && y && !yWas && mode === 'title') { demo = false; practise(); } yWas = y; // Y on the title: the trainer
  padLock = held; if (back && !backWas) { if (mode === 'play') title(); else if (mode === 'title' && saved) anew(); } backWas = back; // held, it does one thing only
  if (any && !padWas) { padWas = any; press(); } padWas = any; return i;
}

// ---- running
let acc = 0, last = 0; const cap = qs.has('capture');
const STOP = { kill: 4, armour: 7, die: 9 }; // steps the rules stand still so that a blow is felt
const flatSaid = flatLines();
function tick(inp) {
  view.remember(G); if (stop > 0) { stop--; return false; } step(G, inp); save(); if (G.drill) trainer.tick(G, inp); god.track(G); if (G.ev.some(e => e.type === 'rescue')) view.snap(); view.events(G, inp); for (const k of flatSaid(G)) view.say(T(k), 3.2, true); board.look(G); for (const e of G.ev) { snd('play', e.type, e.type === 'formation' ? { ...e, who: G.L.FORM.who } : e); if (!cap) stop = Math.max(stop, STOP[e.type] || 0); } travel(); return true;
}
const put = (id, s, empty) => { const el = $(id); if ((s || empty) && el.textContent !== (s || '')) el.textContent = s || ''; }; // only touches the page when the words change
function hud() { god.hud(G); board.draw(G, mode === 'play'); trainer.draw(G, mode === 'play'); const s = noteT > 0 ? note : (G.phase === 'play' || G.phase === 'gift') && !G.drill ? view.text : '', /* the game's hints name its own keys */ el = $('say'), far = mode === 'play' && view.thief?.(G), mark = $('thief'); mark.classList.toggle('on', !!far); if (far) { mark.classList.toggle('r', far.side > 0); mark.style.top = markTop(far.y, touch); } el.classList.toggle('band', G.L.id === 'works' || G.p.y > 55 || fallen(G)); put('say', s && (touch ? forTouch(s) : s)); put('demo', demo && mode === 'play' ? T('demo') : null, true); el.classList.toggle('on', !!s); if (mode === 'play') $('end').classList.toggle('on', G.phase === 'end' && !onward(G)); $('move').classList.toggle('on', !!move); if (move) { put('moveT', T('move')); put('moveArea', T(`area_${move.to}`)); } if (G.phase === 'end' && !hud.end) words(); hud.end = G.phase === 'end'; }
function warn() { // the last level of quality is still too slow: say so, on the title and once in the game
  if (warn.told) return; const g = R.stats().gpu, s = T(SOFT.test(g) ? 'soft' : WEAK.test(g) ? 'weak' : 'slow'); put('warn', s); if (mode === 'play') { warn.told = true; tell(s); noteT = 9; }
}
const meter = { a: [], t: 0 };
function fps(dt) { if (!qs.has('fps')) return; meter.a.push(dt); if (meter.a.length > 600) meter.a.shift(); if ((meter.t += dt) < .5) return; meter.t = 0; const a = [...meter.a].sort((x, y) => y - x), n = Math.max(1, a.length / 100 | 0), s = R.stats(); $('fps').textContent = `${(a.length / a.reduce((x, y) => x + y, 0)).toFixed(0)} fps  1 % low ${(n / a.slice(0, n).reduce((x, y) => x + y, 0)).toFixed(0)}\nGPU ${s.timer ? s.gpuMs.toFixed(1) + ' ms' : 'unknown'}  CPU ${s.ms.toFixed(1)} ms  scale ${R.scale.toFixed(2)}  ${R.size().join('x')}`; }
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden) { last = 0; return; }
  if (god.open) { if (god.wants) { view.draw(G, alpha); god.grab(canvas); } return; } // its picture: read in the same frame it is drawn
  const raw = last ? (now - last) / 1000 : DT; last = now; const dt = Math.min(raw, .1); noteT -= dt;
  if (armedAt !== null && mode === 'title' && performance.now() - armedAt > SURE[1]) { armedAt = null; words(); }
  if (quit.lapsed(performance.now())) words();
  const inp = read(); let a = 1; if (mode === 'play') { acc += dt; let n = 0; while (acc >= DT - 1e-6 && n++ < 6) { acc -= DT; if (tick(demo ? bot(G) : inp)) untap(); } if (n > 6) acc = 0; a = Math.min(1, Math.max(0, acc / DT)); endT = G.phase === 'end' ? endT + dt : 0; if (demo && G.phase === 'end' && !onward(G) && G.bell.t > 0 && (loop.end = (loop.end || 0) + dt) > 6) { loop.end = 0; begin(); } } else { G.p.build = Math.max(0, G.p.build - dt); view.remember(G); }
  const title = mode === 'title' || mode === 'bye'; view.update(G, dt, title); R.fit(innerWidth, innerHeight); view.draw(G, alpha = a, { title }); if (document.hasFocus()) R.tune(raw); if (R.weak) warn(); snd('tick', { ...view.ears(G), title, ...mode !== 'play' && { force: null } }); hud(); fps(raw); if (loop.on) loop.on(raw);
}
const session = (k, v) => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem(k)); sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* no storage: start from the beginning */ } return null; };
async function main() {
  words(); body.dataset.mode = 'load';
  try { R = createRenderer(canvas, qs.get('q') || 'high'); } catch (e) { console.error(e); $('go').textContent = T('broken', { e: String(e.message).slice(0, 90) }); return; } if (!R) { $('go').textContent = T('noGL'); return; }
  canvas.addEventListener('webglcontextlost', e => { // once: reload and go on from the last checkpoint; twice within a minute: stop and say so
    e.preventDefault(); leftTest(); // before the run is packed below
    const was = session('tg-lost'), now = Date.now(); if (was && now - was.at < 60000) { move = null; $('move').classList.remove('on'); setMode('load'); $('go').textContent = T('lost'); return; } // no black change over the message
    if (mode === 'play' && move && !G.god) arrive(); // mid-change he is there at once, and the save says so
    const inside = mode === 'play' && G.drill ? G.drill.at : undefined; // the trainer has no keep to go on from: only its station
    session('tg-lost', { at: now, resume: mode === 'play' && (G.phase === 'play' || G.phase === 'ferry' || G.phase === 'line') && inside === undefined ? pack(stamp(G)) : null, trainer: inside }); location.reload();
  });
  // The areas the run can begin in have their files before the title: the save's, and the one a lost context was in.
  const t0 = performance.now(), was = session('tg-lost'); view = await createView(R, { fg: !qs.has('nofg'), laugh: +qs.get('laugh'), level: WORLDS[unpack(saved)?.area || AREA], trainer }); const lost = unpack(was?.resume); if (lost) await view.load(lost.area); if (qs.has('mute')) snd('mute'); const ready = Math.round(performance.now() - t0);
  window.TG = { // for tests and pictures: run(n, input or 'bot') plays n steps, show(n) draws checkpoint n, reset(check) starts there
    get G() { return G; }, get move() { return move; }, R, view, ready, loop, trainer,
    run(n = 1, inp = 'bot') { for (let i = 0; i < n; i++) { tick(inp === 'bot' ? bot(G) : { ...none(), ...inp }); view.update(G, DT, mode === 'title'); } this.draw(); return G; },
    draw() { if (cap) R.resize(+qs.get('w') || 1920, +qs.get('h') || 1080); for (let i = 0; i < 2; i++) view.draw(G, 1, { title: mode === 'title' }); R.gl.finish(); hud(); },
    reset(check = 0) { G = AREA === 'trainer' ? trainer.enter(check) : create({ area: AREA, check, keep: trial() }); god.apply(G); view.clear(); view.snap(); board.reset(G); setMode('play'); return G; }, show(n = 0) { this.reset(n); return this.run(70, {}); }, title() { title(); for (let i = 0; i < 90; i++) { G.p.build = Math.max(0, G.p.build - DT); view.remember(G); view.update(G, DT, true); } this.draw(); },
  };
  title(); if (cap) { window.TG.title(); if (AREA === 'trainer') practise(CHECK); window.READY = true; return; } if (was && (was.resume || was.trainer !== undefined)) { session('tg-lost', { at: was.at }); if (was.resume) begin(was.resume); else practise(was.trainer); } else if (demo || AT || qs.has('check') || AREA === 'trainer') begin(); window.READY = true; requestAnimationFrame(loop);
}
main().catch(e => { console.error(e); $('go').textContent = T('broken', { e: String(e && e.message || e).slice(0, 90) }); });
