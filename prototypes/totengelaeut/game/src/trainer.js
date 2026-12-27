// The chain trainer's shell side: its settings and scores (a key of their own, never the save), the grip they make, the card
// at the top left, the panel at the right edge and the ghost that shows a station once. The rules are in sim/ (grip.js,
// drill.js, ways-trainer.js). main.js owns the game and asks here; what a key or a tap did comes back as 'leave' (to the
// title), 'moved' (he is somewhere else, the camera snaps), true (taken) or null (not ours).
import { create, step, DT } from './sim/sim.js';
import { CHAIN, GAME, grip } from './sim/grip.js';
import { restart, skip } from './sim/drill.js';
import { letGo } from './sim/chain.js';
import { coach } from './sim/ways-trainer.js';
import { LEVELS } from './sim/levels/index.js';
import { trialKeep } from './sim/keep.js';
import { T, forTouch, isGerman } from './texts.js';

export const STORE = 'totengelaeut-uebung', AREA = 'trainer';
// The panel's rows, in their order. own: belongs to a way, the rest holds for all three; no min: off or on.
export const ROWS = [
  { id: 'reach', own: true, min: .6, max: 2, step: .1 }, { id: 'atOnce', own: true, words: ['fresh', 'atOnce'] },
  { id: 'climb', min: 3, max: 10, step: .5 }, { id: 'pump', min: 6, max: 20, step: 1 }, { id: 'leap', min: .4, max: 1, step: .05 },
  { id: 'line' }, { id: 'split' }, { id: 'reset' },
];
// The game's own chain: what the bar marks as today's.
const ownOf = way => { const g = grip(way); return { reach: g.reach, atOnce: g.atOnce }; };
const shared = () => ({ climb: CHAIN.climb, pump: CHAIN.pump, leap: CHAIN.leap, line: false, split: false });
const TODAY = { ...ownOf(GAME), ...shared() };
export const fresh = () => ({ v: 1, way: 3, own: { 1: ownOf(1), 2: ownOf(2), 3: ownOf(3) }, all: shared(), score: { 1: {}, 2: {}, 3: {} } });

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const fits = (row, v) => row.min === undefined ? typeof v === 'boolean' : typeof v === 'number' && v >= row.min && v <= row.max;
const scored = s => plain(s) && Number.isInteger(s.tries) && s.tries >= 0 && (s.best === null || typeof s.best === 'number' && s.best > 0 && s.best < Infinity);
// The stored text as settings, or null if it is not ours through and through.
export function read(text) {
  let d; try { d = JSON.parse(text); } catch { return null; }
  if (!plain(d) || d.v !== 1 || ![1, 2, 3].includes(d.way) || !plain(d.own) || !plain(d.all) || !plain(d.score)) return null;
  const out = fresh(); out.way = d.way;
  for (const way of [1, 2, 3]) {
    for (const row of ROWS) if (row.id !== 'reset') { const from = row.own ? d.own[way] : d.all, to = row.own ? out.own[way] : out.all; if (!plain(from) || !fits(row, from[row.id])) return null; to[row.id] = from[row.id]; }
    if (!plain(d.score[way]) || !Object.values(d.score[way]).every(scored)) return null;
    out.score[way] = Object.fromEntries(Object.entries(d.score[way]).map(([id, s]) => [id, { tries: s.tries, best: s.best }]));
  }
  return out;
}

const KEYS = ['l', 'r', 'u', 'd', 'jump', 'throw'], none = () => Object.fromEntries(KEYS.map(k => [k, false]));
const WAIT = 4, LAST = 20, LINGER = .8; // seconds: standing still before the ghost comes, the longest it stays, after its success
const ARROWS = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r' };
const DIGITS = /^(?:Digit|Numpad)([123])$/;
const number = v => { const s = String(+v.toFixed(2)); return isGerman() ? s.replace('.', ',') : s; };
const tenth = v => { const s = v.toFixed(1); return isGerman() ? s.replace('.', ',') : s; }, seconds = v => `${tenth(v)} s`;

// $: the page's parts by id. store: main.js's get/set/remove. keeps: false for a bot or a picture run, which keep no scores.
export function createTrainer({ $, store, keeps = true }) {
  let data = null, open = false, row = 0, touch = false, padWas = new Set(), shownSig = null;
  let ghost = null, press = null, input = none(), idle = 0, shown = false, age = 0, over = null;
  let last = { at: 0, tries: 0 }, mixed = false; // mixed: the grip changed under this attempt, its time is no best
  const L = () => LEVELS[AREA];
  const load = () => {
    const text = store.get(STORE); data = text === null ? fresh() : read(text);
    if (!data) { console.warn('The trainer\'s settings are broken: starting fresh.'); store.remove(STORE); data = fresh(); }
  };
  load();
  const write = () => { if (keeps) store.set(STORE, JSON.stringify(data)); };
  const gripOf = () => grip(data.way, { ...data.own[data.way], ...data.all });
  const quiet = () => { ghost = press = null; idle = 0; };
  // A new start at a station: the ghost may show it once more.
  const anew = () => { quiet(); shown = false; };
  // The grip changes at once, also while he hangs. Where the new one wants the button held and it is not, the head comes home,
  // but that pulls nothing down: a setting is not the pull's gesture.
  const changed = G => { if (G.drill.on) mixed = true; const g = gripOf(); if (G.grip.sticky && !g.sticky && !input.throw) letGo(G); G.grip = g; anew(); write(); };
  const setWay = (G, n) => { if (n !== data.way) { data.way = n; changed(G); } return true; };
  function adjust(G, id, d) {
    const r = ROWS.find(o => o.id === id); if (!r) return null;
    if (id === 'reset') { data.own[data.way] = ownOf(data.way); data.all = shared(); changed(G); return true; }
    const of = r.own ? data.own[data.way] : data.all;
    const next = r.min === undefined ? !of[id] : Math.max(r.min, Math.min(r.max, Math.round((of[id] + d * r.step) * 100) / 100));
    if (next !== of[id]) { of[id] = next; changed(G); }
    return true;
  }
  const moved = G => { last = { at: G.drill.at, tries: G.drill.tries }; mixed = false; anew(); return 'moved'; };
  const again = G => { restart(G); return moved(G); };
  const go = (G, d) => { skip(G, d); return moved(G); };
  const openPanel = () => { open = !open; row = 0; quiet(); return true; };

  // ---- the score of a station in a way
  const scoreOf = (way, id) => data.score[way][id] ||= { tries: 0, best: null };
  function score(G) {
    const d = G.drill;
    if (d.at !== last.at) { last = { at: d.at, tries: 0 }; anew(); }
    if (d.tries > last.tries) { scoreOf(data.way, L().DRILLS[d.at].id).tries += d.tries - last.tries; mixed = false; write(); }
    last.tries = d.tries;
    for (const e of G.ev) if (e.type === 'drill') {
      if (e.what === 'again') anew();
      else if (e.what === 'done' && !mixed) { const s = scoreOf(data.way, e.id); s.best = s.best === null ? e.t : Math.min(s.best, e.t); write(); }
    }
  }

  // ---- the ghost: the station once more from its start, played by the coach, when nothing has been pressed for a while
  function haunt(G, inp) {
    if (KEYS.some(k => inp[k]) || !G.p.ground || G.s.st === 'bite') return quiet(); // in ways 2 and 3 he hangs without a key
    idle += DT;
    if (ghost) {
      press = over === null ? coach(ghost) : none(); step(ghost, press); age += DT;
      if (over !== null) over += DT; else if (ghost.ev.some(e => e.type === 'drill' && e.what === 'done')) over = 0;
      if (over >= LINGER || age >= LAST - 1e-6) ghost = press = null;
    } else if (!shown && idle >= WAIT - 1e-6 && !G.drill.done.includes(L().DRILLS[G.drill.at].id)) {
      ghost = create({ area: AREA, check: G.drill.at, keep: trialKeep(L()), grip: gripOf() }); press = none(); shown = true; age = 0; over = null;
    }
  }

  // ---- the signs: a title and two lines, in the way chosen
  function words(id) {
    const { atOnce } = data.own[data.way], other = id !== 'bite' ? '' : data.way === 1 && atOnce ? '_atOnce' : data.way === 2 && !atOnce ? '_fresh' : '';
    const lines = T(`drill_${id}_${data.way}${other}`);
    return touch ? lines.map(finger) : lines;
  }
  const finger = s => forTouch(s).replace(/\bJ\b/g, '☠').replace(/\b(Leertaste|Space)\b/g, '⤒').replace(/↑/g, '▲').replace(/↓/g, '▼').replace(/←/g, '◀').replace(/→/g, '▶');

  // ---- the page
  const put = (id, s) => { const el = $(id); if (el.textContent !== s) el.textContent = s; };
  const lit = (id, on) => $(id).classList.toggle('on', on);
  function card(G) {
    const d = G.drill, way = data.way, id = L().DRILLS[d.at].id, s = data.score[way][id];
    for (const n of [1, 2, 3]) lit(`way${n}`, n === way);
    put('wayName', T(`way${way}`));
    // Where something is pulled the card adds that the chain tightens first.
    const keys = T(`wayKeys${way}${data.all.split && !touch ? '_s' : ''}`), lines = L().PULLS.some(o => L().DRILLS[d.at].rings.includes(o.ring)) ? [...keys, T('cardPull')] : keys; put('wayKeys', (touch ? lines.map(finger) : lines).join('\n'));
    put('drillName', T('drillStation', { n: d.at + 1, m: L().DRILLS.length, name: words(id)[0] }));
    put('drillScore', T('drillTries', { n: s?.tries || 0, t: tenth(d.t) }));
    put('drillBest', T('drillBest', { t: s?.best ? seconds(s.best) : '–' }));
    put('drillBests', id === 'all' ? T('drillBests', Object.fromEntries([1, 2, 3].map(n => ['abc'[n - 1], data.score[n][id]?.best ? seconds(data.score[n][id].best) : '–']))) : '');
    const tap = touch ? 'Tap' : '';
    put('drillAgain', T(`drillAgain${tap}`)); put('drillPanel', T(`drillPanel${tap}`)); put('drillLeave', T(`drillLeave${tap}`));
    put('drillPrev', touch ? '‹' : T('drillPrev')); put('drillNext', touch ? '›' : T('drillNext'));
  }
  function panel() {
    put('setOwn', T('setOwn')); put('setAll', T('setAll'));
    ROWS.forEach((r, i) => {
      $(`opt_${r.id}`).classList.toggle('sel', i === row); put(`n_${r.id}`, T(`set_${r.id}`));
      if (r.id === 'reset') return;
      const v = (r.own ? data.own[data.way] : data.all)[r.id];
      if (r.min === undefined) return put(`v_${r.id}`, T((r.words || ['off', 'on'])[+v]));
      const share = x => `${Math.round((x - r.min) / (r.max - r.min) * 100)}%`;
      put(`v_${r.id}`, number(v)); $(`f_${r.id}`).style.width = share(v); $(`m_${r.id}`).style.left = share(TODAY[r.id]);
    });
  }
  function caps() {
    for (const k of KEYS) lit(`cap_${k}`, !!press?.[k]);
    const names = touch ? ['◀', '▶', '▲', '▼', '⤒', '☠'] : ['←', '→', '↑', '↓', T('space'), 'J'];
    KEYS.forEach((k, i) => put(`cap_${k}`, names[i]));
  }

  return {
    get data() { return data; }, get way() { return data.way; }, get open() { return open; }, get row() { return ROWS[row].id; },
    get ghost() { return ghost; }, get press() { return press; }, get input() { return input; },
    get touch() { return touch; }, set touch(v) { touch = v; },
    words, grip: gripOf,
    // A new visit at the start of station `check`. The game is its own: a fresh keep for the trial, nothing of any run.
    enter(check = 0) {
      const at = Math.max(0, Math.min(L().CHECK.length - 1, Math.floor(check) || 0)), G = create({ area: AREA, check: at, keep: trialKeep(L()), grip: gripOf() });
      open = false; row = 0; input = none(); last = { at: G.drill.at, tries: G.drill.tries }; mixed = false; anew(); return G;
    },
    leave() { open = false; input = none(); quiet(); },
    // After each rule step of the game he plays, with what was pressed for it.
    tick(G, inp) { input = inp; score(G); haunt(G, inp); },
    key(G, code) {
      const way = DIGITS.exec(code);
      if (way) return setWay(G, +way[1]);
      if (code === 'Tab') return openPanel();
      if (code === 'KeyR') return again(G);
      if (code === 'PageUp' || code === 'PageDown') return go(G, code === 'PageUp' ? -1 : 1);
      if (!open) return null;
      const id = ROWS[row].id;
      if (ARROWS[code]) {
        quiet(); const k = ARROWS[code];
        if (k === 'u' || k === 'd') { row = (row + (k === 'u' ? -1 : 1) + ROWS.length) % ROWS.length; $(`opt_${ROWS[row].id}`).scrollIntoView?.({ block: 'nearest' }); } // a low screen scrolls
        else if (id !== 'reset') adjust(G, id, k === 'l' ? -1 : 1);
        return true;
      }
      return id === 'reset' && (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') ? adjust(G, id, 0) : null;
    },
    // A tap or a click on a part with data-t: way:n, prev, next, again, panel, leave, row:id, dec:id, inc:id.
    tap(G, t) {
      const [what, arg] = t.split(':'), at = ROWS.findIndex(r => r.id === arg);
      quiet();
      if (what === 'way') return setWay(G, +arg);
      if (what === 'prev' || what === 'next') return go(G, what === 'prev' ? -1 : 1);
      if (what === 'again') return again(G);
      if (what === 'panel') return openPanel();
      if (what === 'leave') return 'leave';
      if (at < 0) return null;
      row = at;
      return what === 'dec' || what === 'inc' ? adjust(G, arg, what === 'dec' ? -1 : 1) : arg === 'reset' ? adjust(G, arg, 0) : true;
    },
    // The pad's buttons that are down now (indices); each acts once per press. LB the next way, Y the panel, LT again; with
    // the panel open the cross moves in it and A takes "reset". G: null or a game without a drill, then only remembered.
    pad(G, down) {
      const hit = n => down.has(n) && !padWas.has(n); let out = null;
      if (G?.drill) {
        if (hit(4)) out = setWay(G, data.way % 3 + 1);
        if (hit(3)) out = openPanel();
        if (hit(6)) out = again(G);
        if (open) for (const [n, code] of [[12, 'ArrowUp'], [13, 'ArrowDown'], [14, 'ArrowLeft'], [15, 'ArrowRight'], [0, 'Enter']]) if (hit(n)) out = this.key(G, code) || out;
      }
      padWas = new Set(down); return out;
    },
    // The card, the panel and the ghost's keys, shown while he plays the trainer (inside).
    draw(G, inside) {
      const on = inside && !!G.drill;
      $('drill').hidden = !on; $('panel').hidden = !(on && open); $('caps').hidden = !(on && ghost);
      document.body.classList.toggle('trainer', on);
      if (!on) return;
      card(G); if (open) panel(); if (ghost) caps();
    },
  };
}
