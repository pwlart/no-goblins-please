// The chain trainer's shell (src/trainer.js and its part of main.js) in node, with the picture and the sound stubbed out and a
// page of bare parts. Above all: nothing done in the trainer reaches the save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels/index.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { grip, CHAIN } from '../src/sim/grip.js';
import { path } from '../src/sim/sim.js';
import { createTrainer, read, fresh, ROWS, STORE } from '../src/trainer.js';
import { T, TX, setLang } from '../src/texts.js';
import { check as checkNote } from '../notes.mjs';

const STUBS = {
  './render/renderer.js': 'export const SOFT = /soft/, WEAK = /weak/; export const createRenderer = () => ({ stats: () => ({ gpu: "" }), fit() {}, tune() {}, resize() {}, weak: false, at: 0, gl: { finish() {} } });',
  './view/view.js': 'export const createView = async (R, o) => { globalThis.viewOpts = o; return { load: async () => {}, dress() {}, clear() {}, snap() { globalThis.snaps++; }, forget() {}, remember() {}, events(G, inp) { globalThis.seen++; globalThis.keysSeen = inp; }, update() {}, draw() {}, ears: () => ({}), text: "a hint of the game" }; };',
  './audio.js': 'export const createAudio = () => ({ play() { globalThis.played++; } });',
};
registerHooks({
  resolve: (spec, ctx, next) => (ctx.parentURL?.includes('/src/main.js') && STUBS[spec] ? { url: `stub:${spec}`, shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) => (url.startsWith('stub:') ? { format: 'module', source: STUBS[url.slice(5)], shortCircuit: true } : next(url, ctx)),
});

const PNG = 'data:image/png;base64,' + 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
function part() {
  const classes = new Set(), on = {}, pen = new Proxy({}, { get: () => () => {} });
  return { textContent: '', innerHTML: '', toDataURL: () => PNG, value: '', hidden: false, width: 0, height: 0, style: {}, dataset: {}, on,
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, v = !classes.has(c)) => (v ? classes.add(c) : classes.delete(c), v), contains: c => classes.has(c) },
    addEventListener: (type, f) => (on[type] ||= []).push(f), getContext: () => pen, focus() {}, blur() {}, setPointerCapture() {} };
}
const shelf = map => ({ getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) });
let pages = 0;
const SAVE = 'totengelaeut-save', TOLD = 'totengelaeut-kette';
// One page load. local, session: the storage, which outlives it. frames(n): n frames of the real loop, 1/60 s each.
async function boot({ save, local = new Map(), session = new Map(), search = '?trainer', lang = 'en', touch = false } = {}) {
  if (save) local.set(SAVE, pack(save));
  local.set('tg-lang', lang);
  const parts = {}, $ = id => (parts[id] ||= part()), heard = {}, queue = [], pad = { buttons: new Set(), axes: [0, 0], on: false }, page = { reloads: 0, closes: 0, local, session, $, pad };
  const listen = (type, f) => (heard[type] ||= []).push(f);
  Object.assign(globalThis, {
    snaps: 0, seen: 0, played: 0, window: { close: () => page.closes++ }, addEventListener: listen, localStorage: shelf(local), sessionStorage: shelf(session),
    location: { search, hostname: 'localhost', reload: () => page.reloads++ }, requestAnimationFrame: f => queue.push(f), innerWidth: 1280, innerHeight: 720,
    matchMedia: () => ({ matches: touch }),
    document: { getElementById: $, createElement: part, body: part(), documentElement: part(), addEventListener: listen, hasFocus: () => true, title: '', hidden: false },
  });
  const gamepads = () => (pad.on ? [{ connected: true, axes: pad.axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pad.buttons.has(i) })) }] : []);
  Object.defineProperty(globalThis, 'navigator', { value: { language: lang, getGamepads: gamepads }, configurable: true });
  await import(`../src/main.js?trainer=${++pages}`);
  for (let i = 0; i < 200 && !window.READY; i++) await new Promise(r => setTimeout(r, 5));
  assert.ok(window.READY, `the page came up: ${$('go').textContent}`);
  setLang(lang === 'de');
  const e = (code, more) => ({ code, key: code, repeat: false, target: {}, preventDefault() {}, ...more });
  const { TG } = window; let now = 1000, loops = queue.splice(0);
  Object.defineProperties(page, {
    G: { get: () => TG.G }, mode: { get: () => document.body.dataset.mode }, t: { get: () => TG.trainer },
    stored: { get: () => JSON.stringify([local.get(SAVE) ?? null, local.get(TOLD) ?? null]) },
    kept: { get: () => unpack(local.get(SAVE) ?? null) },
    scores: { get: () => JSON.parse(local.get(STORE) ?? 'null') },
  });
  return Object.assign(page, {
    TG,
    hold(code) { for (const f of heard.keydown) f(e(code)); },
    release(code) { for (const f of heard.keyup || []) f(e(code)); },
    key(code) { this.hold(code); this.release(code); },
    tap(t, more) { for (const f of heard.pointerdown) f({ pointerType: 'mouse', button: 0, pointerId: 1, target: { id: '', dataset: { t } }, preventDefault() {}, ...more }); },
    tapId(id) { for (const f of heard.pointerdown) f({ pointerType: 'mouse', button: 0, pointerId: 1, target: { id, dataset: {} }, preventDefault() {} }); },
    frames(n = 1) { for (let i = 0; i < n; i++) { now += 1000 / 60; const q = loops.length ? loops : queue.splice(0); loops = []; for (const f of q) f(now); loops = queue.splice(0); } },
    press(n) { pad.on = true; pad.buttons = new Set([n]); this.frames(1); pad.buttons = new Set(); this.frames(1); },
    lose() { for (const f of $('c').on.webglcontextlost) f({ preventDefault() {} }); },
    leave() { for (const f of heard.pagehide) f(); },
    note() { for (const f of $('save').on.click) f(); },
  });
}

const L = LEVELS.cemetery, { CHECK } = L, at = name => CHECK.findIndex(c => c.name === name);
const place = (G, x, y) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, on: null, ground: true, build: 0, inv: 99 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); };
function stand(page, x, y, secs = 1) { const G = page.G; G.en = []; place(G, x, y); page.TG.run(Math.round(secs * 60), {}); }
const real = () => ({ ...newKeep(), check: at('row'), t: 100, eggs: ['toll'] });
const REAL_TEXT = JSON.stringify([pack(real()), null]);
// All the ways a player can act in the trainer, one after the other, over several stations.
function play(page) {
  const { TG } = page;
  page.TG.run(400, 'bot');
  for (const way of [1, 2, 3]) { page.key(`Digit${way}`); TG.run(30, { r: true }); TG.run(30, { throw: true, u: true }); TG.run(10, { jump: true }); }
  for (const d of ['PageDown', 'PageDown', 'PageDown', 'PageUp', 'KeyR']) { page.key(d); TG.run(20, { r: true }); }
  page.key('Tab'); page.key('ArrowRight'); page.key('ArrowDown'); page.key('ArrowRight'); page.key('Tab');
  // a fall, in every station: no death, and nothing to save
  for (let i = 0; i < 6; i++) { page.key('PageDown'); Object.assign(page.G.p, { y: -30, ground: false }); TG.run(20, {}); }
  assert.equal(page.G.deaths, 0);
}

test('the title names the trainer in a line of its own, and T and a tap both lead there', async () => {
  const page = await boot({ save: real() });
  assert.equal(page.$('practise').textContent, T('practise', { k: 'T' }));
  const before = page.stored;
  page.key('KeyT'); assert.equal(page.G.L.id, 'trainer'); assert.equal(page.mode, 'play');
  assert.equal(page.G.grip.way, 3, 'the first visit: the way the game took'); assert.equal(page.G.drill.at, 0);
  assert.equal(page.stored, before);
  page.key('KeyT'); assert.equal(page.mode, 'title'); assert.equal(page.G.L.id, 'cemetery'); assert.equal(page.stored, before);
  page.tapId('practise'); assert.equal(page.G.L.id, 'trainer');
  page.key('Escape'); assert.equal(page.mode, 'title'); assert.equal(page.stored, before);
});

test('without ?trainer nothing leads to the trainer: no line on the title, neither T nor Y on the pad, nor T in the test mode', async () => {
  const page = await boot({ save: real(), search: '' }), before = page.stored;
  assert.equal(page.$('practise').textContent, '');
  page.key('KeyT'); assert.equal(page.G.L.id, 'cemetery');
  page.press(3); assert.equal(page.G.L.id, 'cemetery');
  assert.equal(page.stored, before);
  page.key('Enter'); page.key('KeyG'); page.key('KeyT'); assert.equal(page.G.L.id, 'cemetery'); assert.ok(page.G.god);
});

test('T in an ordinary run is nothing; in the test mode it leads to the trainer', async () => {
  const page = await boot({ save: real() });
  page.key('Enter'); page.key('KeyT'); assert.equal(page.G.L.id, 'cemetery');
  page.key('KeyG'); page.key('KeyT'); assert.equal(page.G.L.id, 'trainer'); assert.ok(page.G.god, 'still the test mode');
});

test('from the title: whatever he does in there, the save keeps its very text, and the run goes on from it', async () => {
  const page = await boot({ save: real() });
  assert.equal(page.stored, REAL_TEXT);
  page.key('KeyT'); play(page); assert.equal(page.stored, REAL_TEXT);
  page.leave(); assert.equal(page.stored, REAL_TEXT, 'pagehide');
  page.lose(); assert.equal(page.reloads, 1); assert.equal(page.stored, REAL_TEXT, 'the lost context');
  const lost = JSON.parse(page.session.get('tg-lost')); assert.equal(lost.resume, null, 'no keep of the trial'); assert.equal(lost.trainer, page.G.drill.at);
  page.key('Escape'); assert.equal(page.stored, REAL_TEXT, 'to the title');
  assert.equal(page.G.L.id, 'cemetery');
  page.key('Escape'); await new Promise(r => setTimeout(r, 450)); page.key('Escape'); assert.equal(page.stored, REAL_TEXT, 'quit');
  await new Promise(r => setTimeout(r, 700));
  page.key('Enter'); page.key('Enter'); assert.deepEqual([page.G.L.id, page.G.check, page.G.p.x], ['cemetery', at('row'), CHECK[at('row')].x]);
  assert.equal(page.stored, REAL_TEXT, 'and going on changes nothing yet');
});

test('after a lost context the page comes back into the trainer, the save as before', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.key('PageDown'); page.key('PageDown'); page.lose();
  const next = await boot({ local: page.local, session: page.session });
  assert.equal(next.mode, 'play'); assert.equal(next.G.L.id, 'trainer'); assert.equal(next.G.drill.at, 2);
  assert.equal(next.stored, REAL_TEXT);
  next.key('Escape'); assert.equal(next.stored, REAL_TEXT);
  assert.ok(JSON.parse(next.session.get('tg-lost')).at, 'the time of the loss stays, for the second one');
});

test('a phase that ends in the trainer, the pad\'s Back and Backspace write nothing and forget nothing', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.G.phase = 'end'; page.TG.run(5, {}); assert.equal(page.stored, REAL_TEXT, 'arrive: no exit to go through');
  page.G.phase = 'play';
  page.key('Backspace'); await new Promise(r => setTimeout(r, 450)); page.key('Backspace');
  assert.equal(page.mode, 'play'); assert.equal(page.stored, REAL_TEXT);
  page.press(8); assert.equal(page.mode, 'title'); assert.equal(page.stored, REAL_TEXT, 'Back leaves; it does not start over');
});

// The guards that no way through today's trainer reaches: each is made reachable here, and the save must still stand.
test('the save stands even where the trainer could not reach a writer today: a chain left by the switch, a way on', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.key('KeyG'); page.G.own.chain = false; page.key('KeyG'); // the switch leaves him a chain: kept()
  assert.equal(page.stored, REAL_TEXT, 'kept');
  const marks = LEVELS.trainer.MARKS; marks.exit = { x: 0, y: 0, to: 'quarter' };
  try { page.G.phase = 'end'; page.TG.run(400, {}); } finally { delete marks.exit; }
  assert.equal(page.G.L.id, 'quarter', 'he went on'); assert.equal(page.stored, REAL_TEXT, 'arrive');
});

// A run from the real save, then the test mode and a walk to a later checkpoint; then out of it by `out`.
async function trial(out) {
  const page = await boot({ save: real() });
  page.key('Enter'); page.G.en = []; page.key('KeyG'); stand(page, CHECK[at('tower')].x, CHECK[at('tower')].y, 30);
  out(page); return page;
}

test('out of a run in the test mode: first what leaving to the title writes, then not one byte more', async () => {
  const there = await trial(p => p.key('Escape'));
  const page = await trial(p => p.key('KeyT'));
  const k = page.kept, want = there.kept;
  assert.deepEqual([k.area, k.check, k.chain, k.deaths], [want.area, want.check, want.chain, want.deaths]);
  assert.ok(Math.abs(k.t - want.t) < 1, `${k.t} and ${want.t}`);
  const before = page.stored;
  assert.ok(page.G.god);
  play(page); assert.equal(page.stored, before);
  page.key('KeyG'); assert.ok(!page.G.god, 'the switch works inside'); TGrun(page); assert.equal(page.stored, before, 'mode off');
  page.key('KeyG'); TGrun(page); page.leave(); assert.equal(page.stored, before, 'mode on again, pagehide');
  page.lose(); assert.equal(page.stored, before, 'lost context in the mode'); assert.equal(JSON.parse(page.session.get('tg-lost')).resume, null);
  page.key('KeyT'); assert.equal(page.mode, 'title'); assert.equal(page.stored, before, 'leaving with the mode on');
  assert.equal(page.G.L.id, 'cemetery');
  page.key('Enter'); assert.deepEqual([page.G.L.id, page.G.check], ['cemetery', want.check]);
});
const TGrun = page => page.TG.run(60, { r: true });

test('out of the trainer with the mode on, by Escape and by closing: nothing', async () => {
  for (const way of [p => p.key('Escape'), p => p.leave()]) {
    const page = await trial(p => p.key('KeyT')); const before = page.stored; page.TG.run(120, { r: true }); way(page); assert.equal(page.stored, before);
  }
});

test('?area=trainer goes there directly, ?check says where; nothing of it is ever stored under the save', async () => {
  const page = await boot({ search: '?area=trainer&check=3' });
  assert.equal(page.mode, 'play'); assert.equal(page.G.L.id, 'trainer'); assert.equal(page.G.drill.at, 3); assert.equal(page.G.grip.way, 3);
  play(page); page.leave(); page.key('Escape'); assert.equal(page.mode, 'title');
  assert.equal(page.local.get(SAVE), undefined); assert.equal(page.local.get(TOLD), undefined);
  page.key('Enter'); assert.equal(page.G.L.id, 'trainer'); assert.ok(page.G.grip.way, 'any key: back in, with a grip');
  const with_ = await boot({ save: real(), search: '?area=trainer' }); assert.equal(with_.stored, REAL_TEXT); play(with_); with_.key('Escape'); assert.equal(with_.stored, REAL_TEXT);
});

test('the address of a picture run: ?capture&area=trainer is in the trainer, and TG.run plays it', async () => {
  const page = await boot({ search: '?capture&area=trainer&check=2' });
  assert.equal(page.G.L.id, 'trainer'); assert.equal(page.G.drill.at, 2); assert.equal(page.mode, 'play');
  page.TG.run(90, { r: true }); assert.ok(page.G.p.x > page.G.L.CHECK[2].x);
  assert.equal(page.TG.trainer, page.t); assert.equal(viewOpts.trainer, page.t, 'the picture gets it too');
  assert.equal(page.local.get(STORE), undefined, 'a picture run keeps no scores');
  page.TG.reset(4); assert.equal(page.G.drill.at, 4); assert.equal(page.G.grip.way, 3);
});

test('1, 2, 3 change the way at once; Tab\'s panel takes the arrows, WASD still walks', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.frames(40);
  for (const n of [1, 3, 2]) { page.key(`Digit${n}`); assert.equal(page.G.grip.way, n); assert.equal(page.scores.way, n); }
  page.key('Tab'); assert.ok(page.t.open); page.frames(2); assert.ok(!page.$('panel').hidden);
  assert.equal(page.t.row, 'reach');
  const x = page.G.p.x;
  page.hold('ArrowRight'); page.frames(10); page.release('ArrowRight');
  assert.equal(page.G.p.x, x, 'the arrow is the panel\'s'); assert.equal(page.G.grip.reach, 1.3);
  page.key('ArrowLeft'); page.key('ArrowLeft'); assert.equal(page.G.grip.reach, 1.1);
  page.hold('KeyD'); page.frames(20); page.release('KeyD'); assert.ok(page.G.p.x > x, 'D still walks');
  page.key('ArrowDown'); assert.equal(page.t.row, 'atOnce'); page.key('ArrowRight'); assert.equal(page.G.grip.atOnce, false);
  page.key('ArrowDown'); assert.equal(page.t.row, 'climb');
  for (let i = 0; i < 30; i++) page.key('ArrowRight'); assert.equal(page.G.grip.climb, 10, 'the top of the range');
  for (let i = 0; i < 30; i++) page.key('ArrowLeft'); assert.equal(page.G.grip.climb, 3);
  page.key('ArrowDown'); page.key('ArrowRight'); assert.equal(page.G.grip.pump, 12);
  page.key('ArrowDown'); page.key('ArrowRight'); assert.equal(page.G.grip.leap, .65);
  page.key('ArrowDown'); page.key('ArrowRight'); assert.equal(page.G.grip.line, true);
  page.key('ArrowDown'); page.key('ArrowRight'); assert.equal(page.G.grip.split, true);
  // way's own stay with the way, the rest holds for all
  page.key('Digit1'); assert.deepEqual([page.G.grip.reach, page.G.grip.atOnce, page.G.grip.climb, page.G.grip.line, page.G.grip.split], [.6, false, 3, true, true]);
  page.key('Digit2'); assert.equal(page.G.grip.reach, 1.1);
  page.key('ArrowDown'); assert.equal(page.t.row, 'reset');
  page.key('ArrowRight'); assert.equal(page.G.grip.reach, 1.1, 'an arrow on the reset row does nothing');
  page.key('Enter'); assert.deepEqual([page.G.grip.reach, page.G.grip.atOnce, page.G.grip.climb, page.G.grip.pump, page.G.grip.leap, page.G.grip.line, page.G.grip.split], [1.2, true, CHAIN.climb, CHAIN.pump, CHAIN.leap, false, false]);
  page.key('Tab'); assert.ok(!page.t.open); page.frames(2); assert.ok(page.$('panel').hidden);
});

test('Space resets only on the reset row, and jumps everywhere else', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.frames(60); page.key('Tab'); page.key('ArrowRight');
  page.hold('Space'); page.frames(5); assert.ok(!page.G.p.ground, 'jumped'); page.release('Space'); page.frames(90);
  assert.equal(page.G.grip.reach, 1.3, 'not reset');
  page.key('ArrowUp'); assert.equal(page.t.row, 'reset');
  page.hold('Space'); page.frames(5); assert.ok(page.G.p.ground, 'no jump'); page.release('Space');
  assert.equal(page.G.grip.reach, 1.2);
});

test('R starts the station again, Page up and down walk the stations, the title is by T and Escape', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.frames(30);
  page.hold('KeyD'); page.frames(30); page.release('KeyD'); assert.ok(page.G.p.x > page.G.L.CHECK[0].x);
  const s = globalThis.snaps; page.key('KeyR'); assert.equal(page.G.p.x, page.G.L.CHECK[0].x); assert.ok(globalThis.snaps > s);
  page.key('PageDown'); page.key('PageDown'); assert.equal(page.G.drill.at, 2);
  page.key('PageUp'); assert.equal(page.G.drill.at, 1);
});

test('the pad: LB the next way, Y the panel and then the cross is its, LT again, Back the title', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.pad.on = true; page.frames(30);
  page.press(4); assert.equal(page.G.grip.way, 1); page.press(4); assert.equal(page.G.grip.way, 2); page.press(4); assert.equal(page.G.grip.way, 3);
  page.pad.buttons = new Set([4]); page.frames(20); assert.equal(page.G.grip.way, 1, 'held, it does one thing'); page.pad.buttons = new Set(); page.frames(1); page.press(4); page.press(4); assert.equal(page.G.grip.way, 3);
  page.press(3); assert.ok(page.t.open);
  const x = page.G.p.x;
  page.press(15); assert.equal(page.G.grip.reach, 1.3); page.press(13); assert.equal(page.t.row, 'atOnce'); page.press(12);
  assert.equal(page.G.p.x, x, 'the cross is the panel\'s');
  page.pad.axes = [1, 0]; page.frames(20); page.pad.axes = [0, 0]; assert.ok(page.G.p.x > x, 'the stick still walks');
  page.press(12); assert.equal(page.t.row, 'reset'); page.press(0); assert.equal(page.G.grip.reach, 1.2); assert.ok(page.G.p.ground, 'A there does not jump');
  page.press(3); assert.ok(!page.t.open);
  page.press(15); assert.ok(!page.t.open);
  page.key('PageDown'); page.frames(30); page.pad.axes = [1, 0]; page.frames(20); page.pad.axes = [0, 0]; page.press(6); assert.equal(page.G.p.x, page.G.L.CHECK[1].x, 'LT: again');
  page.press(8); assert.equal(page.mode, 'title');
});

test('split: J bites, X, C and Ctrl only throw, J with them is not plain', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.frames(60);
  const sent = () => page.t.input, over = () => { page.key('KeyR'); page.frames(60); };
  page.hold('KeyX'); page.frames(1); assert.ok(sent().throw && !sent().plain, 'switch off: X is J'); page.release('KeyX'); over();
  page.key('Tab'); while (page.t.row !== 'split') page.key('ArrowDown'); page.key('ArrowRight'); page.key('Tab');
  for (const code of ['KeyX', 'KeyC', 'ControlLeft']) {
    page.hold(code); page.frames(1); assert.ok(sent().throw && sent().plain, code); page.release(code); page.frames(20);
    assert.notEqual(page.G.s.st, 'bite', `${code}: thrown, it bites nothing`); over();
  }
  page.hold('KeyJ'); page.frames(1); assert.ok(sent().throw && !sent().plain, 'J'); page.hold('KeyX'); page.frames(2); assert.ok(!sent().plain, 'J down too'); page.release('KeyX'); page.release('KeyJ'); over();
  // a quick tap between two frames still counts, and still says which it was
  page.key('KeyX'); page.frames(1); assert.ok(sent().throw && sent().plain); over();
  page.key('KeyJ'); page.frames(1); assert.ok(sent().throw && !sent().plain); over();
  // the pad: X and RB bite, B and RT only throw
  page.pad.on = true;
  for (const [button, plain] of [[2, false], [5, false], [1, true], [7, true]]) { page.pad.buttons = new Set([button]); page.frames(1); assert.ok(sent().throw, `button ${button}`); assert.equal(!!sent().plain, plain, `button ${button}`); page.pad.buttons = new Set(); over(); }
  // the skull button bites
  page.tap('', { pointerType: 'touch', target: { id: '', dataset: { k: 'throw' } } }); page.frames(1); assert.ok(sent().throw && !sent().plain);
});

test('split: J counts as pressed while X is still down, and the other way round X alone never recalls', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.frames(60); page.key('Tab'); while (page.t.row !== 'split') page.key('ArrowDown'); page.key('ArrowRight'); page.key('Tab');
  page.hold('KeyX'); page.frames(4); assert.equal(page.G.s.st, 'fly'); page.release('KeyX'); page.frames(2); page.hold('KeyX'); page.frames(120); assert.equal(page.G.s.st, 'home');
  page.hold('KeyJ'); page.frames(2); assert.equal(page.G.s.st, 'fly', 'J throws, X still down'); assert.ok(page.G.s.held, 'and it may bite');
});

test('a change to way 1 at a loaded ring, J up or down: the head comes home and pulls nothing', async () => {
  for (const held of [false, true]) {
    const page = await boot({ save: real() });
    page.key('KeyT'); for (let i = 0; i < 3; i++) page.key('PageDown'); page.frames(60);
    page.G.p.x = 664.5; page.hold('ArrowUp'); page.hold('KeyJ'); page.frames(60); page.release('ArrowUp'); if (!held) page.release('KeyJ'); page.frames(10);
    assert.equal(page.G.s.st, 'bite'); page.key('Digit1'); page.frames(60);
    assert.equal(page.G.s.st, 'home', `J ${held ? 'down' : 'up'}`); assert.equal(page.G.pulls[0].st, 'up', 'it still hangs there');
    if (held) { page.release('KeyJ'); page.frames(90); assert.equal(page.G.pulls[0].st, 'up', 'letting go of J afterwards is nothing'); }
  }
});

test('the test mode switched off in the trainer: the checkpoint is still that of the station', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.key('KeyG'); page.key('PageDown'); page.key('PageDown'); page.frames(30); page.key('KeyG'); page.frames(5);
  assert.equal(page.G.check, 2); assert.equal(page.G.drill.at, 2);
});

test('Y on the title leads into the trainer, and is not at once the panel; the title says so where a pad is', async () => {
  const page = await boot({ save: real(), lang: 'en' });
  assert.match(page.$('practise').textContent, /^T: /); page.pad.on = true; page.key('KeyL'); page.key('KeyL'); assert.match(page.$('practise').textContent, /^T \/ Y: /);
  page.pad.buttons = new Set([3]); page.frames(20); assert.ok(page.G.drill); assert.equal(page.mode, 'play'); assert.ok(!page.t.open);
  page.pad.buttons = new Set(); page.frames(1); page.press(3); assert.ok(page.t.open);
});

test('outside the trainer nothing is plain and no key of the trainer is taken', async () => {
  const page = await boot({ save: real() });
  page.key('Enter'); page.G.en = [];
  page.hold('KeyX'); page.frames(2); page.release('KeyX');
  for (const k of ['Digit3', 'Tab', 'KeyR', 'PageDown']) page.key(k);
  assert.equal(page.G.grip.way, 3); assert.equal(page.G.L.id, 'cemetery'); assert.equal(page.t.open, false); assert.equal(page.local.get(STORE), undefined);
});

test('card: always there in the trainer, with the way, its keys, the station, attempts, clock and best; the coins hidden', async () => {
  const page = await boot({ save: real() });
  page.key('Enter'); page.frames(3); assert.ok(page.$('drill').hidden && !document.body.classList.contains('trainer'));
  page.key('Escape'); page.key('KeyT'); page.frames(3);
  assert.ok(!page.$('drill').hidden && document.body.classList.contains('trainer'));
  assert.ok(page.$('way3').classList.contains('on') && !page.$('way1').classList.contains('on'));
  assert.equal(page.$('wayName').textContent, T('way3'));
  const keys = page.$('wayKeys').textContent.split('\n'); assert.ok(keys.length >= 2 && keys.length <= 3); assert.ok(!keys.join().includes('X'), 'X is J while the switch is off');
  assert.equal(page.$('drillName').textContent, T('drillStation', { n: 1, m: 6, name: T('drill_bite_3')[0] }));
  assert.equal(page.$('drillScore').textContent, T('drillTries', { n: 0, t: '0.0' }));
  assert.equal(page.$('drillBest').textContent, T('drillBest', { t: '–' }));
  assert.equal(page.$('drillBests').textContent, '');
  page.frames(60); page.hold('KeyD'); page.frames(30); page.release('KeyD');
  assert.match(page.$('drillScore').textContent, /^Tries 1 · clock 0\.[45] s$/);
  assert.ok(!page.$('say').classList.contains('on'), 'the game\'s own hints name its own keys');
  page.key('Tab'); page.key('ArrowUp'); page.key('ArrowUp'); page.key('ArrowRight'); page.key('Tab'); page.frames(2);
  assert.ok(page.$('wayKeys').textContent.includes('X, C, Ctrl'), 'split: the keys follow');
  page.key('KeyL'); page.frames(2); assert.equal(page.$('wayName').textContent, T('way3')); assert.ok(page.$('wayKeys').textContent.includes('Strg'));
  for (let i = 0; i < 5; i++) page.key('PageDown'); page.frames(2);
  assert.equal(page.$('drillBests').textContent, T('drillBests', { a: '–', b: '–', c: '–' }));
});

test('taps: every chip, arrow and row, and the way out', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.frames(2);
  page.tap('way:3'); assert.equal(page.G.grip.way, 3);
  page.tap('next'); assert.equal(page.G.drill.at, 1); page.tap('prev'); assert.equal(page.G.drill.at, 0);
  page.tap('panel'); assert.ok(page.t.open); page.frames(2); assert.ok(!page.$('panel').hidden);
  page.tap('inc:reach'); assert.equal(page.G.grip.reach, 1.3); page.tap('dec:climb'); assert.equal(page.G.grip.climb, 4.5); assert.equal(page.t.row, 'climb');
  page.tap('inc:line'); assert.equal(page.G.grip.line, true); page.tap('row:split'); assert.equal(page.t.row, 'split'); assert.equal(page.G.grip.split, false, 'a tap on the row only chooses it');
  page.tap('row:reset'); assert.equal(page.G.grip.climb, 5); assert.equal(page.G.grip.line, false);
  page.tap('panel'); assert.ok(!page.t.open);
  page.hold('KeyD'); page.frames(20); page.release('KeyD'); page.tap('again'); assert.equal(page.G.p.x, page.G.L.CHECK[0].x);
  page.tap('leave'); assert.equal(page.mode, 'title'); assert.equal(page.stored, REAL_TEXT);
});

test('the page has every part that the card and the panel write to, each tappable at 40 px or more', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['practise', 'drill', 'panel', 'caps', 'way1', 'way2', 'way3', 'wayName', 'wayKeys', 'drillName', 'drillScore', 'drillBest', 'drillBests', 'drillPrev', 'drillNext', 'drillAgain', 'drillPanel', 'drillLeave', 'setOwn', 'setAll', ...ROWS.flatMap(r => [`opt_${r.id}`, `n_${r.id}`]), ...ROWS.filter(r => r.id !== 'reset').map(r => `v_${r.id}`), ...ROWS.filter(r => r.min !== undefined).flatMap(r => [`f_${r.id}`, `m_${r.id}`]), ...['l', 'r', 'u', 'd', 'jump', 'throw'].map(k => `cap_${k}`)]) assert.ok(html.includes(`id="${id}"`), id);
  for (const r of ROWS.filter(r => r.min !== undefined)) assert.ok(html.includes(`data-t="dec:${r.id}"`) && html.includes(`data-t="inc:${r.id}"`), r.id);
  assert.match(html, /#drill button, #panel button \{ min-width: 40px; min-height: 40px/); assert.match(html, /#panel \.opt \{[^}]*min-height: 40px/);
});

// ---- settings and scores
const memory = text => { const m = new Map(text === undefined ? [] : [[STORE, text]]); return { m, get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v), remove: k => m.delete(k) }; };
const bare = () => { const parts = {}; return id => (parts[id] ||= part()); };

test('settings: way 3 at first, reach and Up at once per way, the rest for all three', () => {
  const t = createTrainer({ $: bare(), store: memory() });
  assert.equal(t.way, 3);
  assert.deepEqual(t.grip(), grip(3));
  assert.deepEqual(fresh().own, { 1: { reach: .6, atOnce: false }, 2: { reach: 1.2, atOnce: true }, 3: { reach: 1.2, atOnce: true } });
  assert.deepEqual(fresh().all, { climb: 5, pump: 11, leap: .6, line: false, split: false });
});

test('a stored setting that is broken or not ours is thrown away', () => {
  const good = fresh(); good.way = 3; good.all.climb = 7.5; good.score[1].bite = { tries: 4, best: 2.5 };
  assert.deepEqual(read(JSON.stringify(good)), good);
  const broken = ['', 'x', 'null', '[]', '{}', JSON.stringify({ ...good, v: 2 }), JSON.stringify({ ...good, way: 4 }), JSON.stringify({ ...good, own: null }),
    JSON.stringify({ ...good, all: { ...good.all, climb: 99 } }), JSON.stringify({ ...good, all: { ...good.all, line: 1 } }), JSON.stringify({ ...good, own: { ...good.own, 2: { reach: '1', atOnce: true } } }),
    JSON.stringify({ ...good, score: {} }), JSON.stringify({ ...good, score: { ...good.score, 2: { bite: { tries: -1, best: null } } } })];
  for (const text of broken) {
    assert.equal(read(text), null, text);
    const store = memory(text), warn = console.warn; console.warn = () => {};
    const t = createTrainer({ $: bare(), store }); console.warn = warn;
    assert.equal(t.way, 3); assert.equal(store.m.has(STORE), false);
  }
  assert.equal(createTrainer({ $: bare(), store: memory(JSON.stringify(good)) }).grip().climb, 7.5);
});

test('scores: attempts and best time by way and station, and a time under a changed grip is no best', () => {
  const store = memory(), t = createTrainer({ $: bare(), store });
  const G = t.enter(0), K = { l: false, r: false, u: false, d: false, jump: false, throw: false };
  const tick = (inp = {}, ev = []) => { G.ev = ev; t.tick(G, { ...K, ...inp }); };
  const scores = () => JSON.parse(store.m.get(STORE) ?? 'null')?.score;
  Object.assign(G.drill, { on: true, tries: 1 }); tick({ r: true });
  assert.deepEqual(scores()[3].bite, { tries: 1, best: null });
  tick({ r: true }, [{ type: 'drill', what: 'done', id: 'bite', t: 3.2, tries: 1 }]); assert.equal(scores()[3].bite.best, 3.2);
  tick({}, [{ type: 'drill', what: 'done', id: 'bite', t: 4, tries: 1 }]); assert.equal(scores()[3].bite.best, 3.2, 'a slower one is not');
  Object.assign(G.drill, { on: true, tries: 2 }); tick(); assert.equal(scores()[3].bite.tries, 2);
  t.tap(G, 'way:1'); tick({}, [{ type: 'drill', what: 'done', id: 'bite', t: 1, tries: 2 }]);
  assert.equal(scores()[1].bite, undefined, 'the attempt began in way 3'); assert.equal(scores()[3].bite.best, 3.2);
  Object.assign(G.drill, { on: true, tries: 3 }); tick(); tick({}, [{ type: 'drill', what: 'done', id: 'bite', t: 6, tries: 3 }]);
  assert.deepEqual(scores()[1].bite, { tries: 1, best: 6 });
});

// ---- the ghost
test('the ghost comes after four still seconds, plays the station from its start, and any input ends it', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.TG.run(60, {}); assert.equal(page.t.ghost, null);
  page.TG.run(3 * 60 - 1, {}); assert.equal(page.t.ghost, null, 'not before four seconds');
  page.TG.run(2, {}); const g = page.t.ghost;
  assert.ok(g && g !== page.G, 'a game of its own'); assert.equal(g.L.id, 'trainer'); assert.equal(g.drill.at, 0); assert.equal(g.check, page.G.check); assert.equal(g.grip.way, 3);
  assert.ok(page.t.press && 'throw' in page.t.press);
  const [seen, played] = [globalThis.seen, globalThis.played], x = page.G.p.x;
  page.TG.run(30, {}); assert.equal(page.G.p.x, x, 'his own game goes on as before');
  assert.equal(globalThis.seen - seen, 30, 'only his own events reach the picture'); assert.equal(globalThis.played, played, 'and the ghost makes no sound');
  page.TG.run(1, { l: true }); assert.equal(page.t.ghost, null, 'any input ends it'); assert.equal(page.t.press, null);
  page.TG.run(10 * 60, {}); assert.equal(page.t.ghost, null, 'once per start');
  page.key('KeyR'); page.TG.run(4 * 60 + 2, {}); assert.ok(page.t.ghost, 'a new start');
  page.key('Digit1'); assert.equal(page.t.ghost, null); page.TG.run(4 * 60 + 2, {}); assert.equal(page.t.ghost.grip.way, 1, 'the new way once more');
  page.key('Escape'); assert.equal(page.t.ghost, null);
});

test('no ghost while he hangs, though no key is down', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.key('PageDown'); page.key('PageDown'); page.frames(60); const { G } = page, g = G.L.RINGS.find(r => G.L.DRILLS[2].rings.includes(r.id));
  G.p.x = g.x - 3.2; page.hold('ArrowUp'); page.hold('KeyJ'); page.frames(60); page.release('ArrowUp'); page.release('KeyJ'); assert.equal(G.s.st, 'bite');
  page.frames(8 * 60); assert.equal(G.s.st, 'bite'); assert.equal(page.t.ghost, null);
});

test('the ghost goes after twenty seconds at the latest, and never where the station is done', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.TG.run(4 * 60 + 2, {}); assert.ok(page.t.ghost);
  let n = 0; while (page.t.ghost && n < 25 * 60) { page.TG.run(1, {}); n++; }
  assert.ok(n <= 20 * 60, `${n / 60} s`);
  page.TG.run(20 * 60, {}); assert.equal(page.t.ghost, null, 'it rests');
  page.key('PageDown'); page.G.drill.done.push('climb'); page.TG.run(10 * 60, {}); assert.equal(page.t.ghost, null, 'done: no ghost');
});

test('the ghost\'s keys are caps at the bottom, the pressed ones lit', async () => {
  const page = await boot({ save: real() });
  page.key('KeyT'); page.frames(2); assert.ok(page.$('caps').hidden);
  page.TG.run(4 * 60 + 2, {}); assert.ok(!page.$('caps').hidden);
  assert.equal(page.$('cap_throw').textContent, 'J'); assert.equal(page.$('cap_jump').textContent, 'Space');
  const press = page.t.press; for (const k of Object.keys(press)) assert.equal(page.$(`cap_${k}`).classList.contains('on'), !!press[k], k);
});

// ---- words
const IDS = LEVELS.trainer.DRILLS.map(d => d.id);
test('every sign has a title and two short lines in both languages and every way; they name no key that does something else', () => {
  const t = createTrainer({ $: bare(), store: memory() }), G = t.enter(0);
  for (const lang of [true, false]) for (const way of [1, 2, 3]) for (const id of IDS) {
    setLang(lang); t.tap(G, `way:${way}`);
    const lines = t.words(id);
    assert.ok(lines.length >= 2 && lines.length <= 3, `${id} ${way}`);
    for (const s of lines) assert.ok(s.length <= 26, `${lang ? 'de' : 'en'} ${id} ${way}: ${s} (${s.length})`);
    assert.doesNotMatch(lines.join(' '), /\b(X|C|Strg|Ctrl)\b/);
  }
  setLang(true); t.tap(G, 'way:1');
  assert.match(t.words('pull').join(' '), /J loslassen/, 'way 1: letting go of J pulls');
  t.tap(G, 'way:2'); assert.match(t.words('pull').join(' '), /J noch einmal/);
  // the second of two rings is thrown at with Down, as the coach does it; way 3 aims by itself
  for (const [way, down] of [[1, true], [2, true], [3, false]]) { t.tap(G, `way:${way}`); assert.equal(t.words('rings').join(' ').includes('↓'), down, `way ${way}`); }
});

test('the throw a sign or the card begins with does bite from the floor of that station, and J alone does so only in way 3', () => {
  const t = createTrainer({ $: bare(), store: memory() }), G = t.enter(0); setLang(true);
  for (const way of [1, 2, 3]) {
    t.tap(G, `way:${way}`);
    for (const id of ['bite', 'climb', 'swing', 'pull']) {
      const at = IDS.indexOf(id), d = LEVELS.trainer.DRILLS[at], bites = u => { let n = 0; const H = t.enter(at); H.p.build = 0; for (let x = d.start.x; x < d.x1; x += .1) { H.p.x = x; if (path(H, { l: false, r: false, u, d: false, jump: false, throw: true }).ring) n++; } return n; };
      const up = t.words(id)[1].startsWith('↑ + J'); assert.equal(up, way < 3, `${id} ${way}`);
      assert.ok(bites(up) > 10, `${id} ${way}: ${bites(up)}`); if (up) assert.equal(bites(false), 0, `${id} ${way}: J alone is no use, so the sign must not say it`);
    }
    for (const k of [`wayKeys${way}`, `wayKeys${way}_s`]) assert.equal(T(k)[0].startsWith('↑ + J'), way < 3, k);
  }
});

test('the signs follow the way, the language, Up at once, and a touch screen', () => {
  const t = createTrainer({ $: bare(), store: memory() }), G = t.enter(0);
  setLang(true); t.tap(G, 'way:2'); const de = t.words('bite');
  assert.equal(de[0], 'Beißen'); assert.match(de.join(' '), /weiter halten/);
  setLang(false); assert.equal(t.words('bite')[0], 'Bite'); setLang(true);
  t.tap(G, 'inc:atOnce'); assert.match(t.words('bite').join(' '), /neu/);
  t.tap(G, 'way:1'); assert.match(t.words('bite').join(' '), /neu/); t.tap(G, 'inc:atOnce'); assert.match(t.words('bite').join(' '), /auch weiter halten/); t.tap(G, 'way:2');
  t.touch = true; assert.doesNotMatch(t.words('pull').join(' '), /J|↑|Leertaste/); assert.match(t.words('pull').join(' '), /☠/); assert.match(t.words('swing').join(' '), /⤒/);
  t.touch = false;
});

test('the new words are all there in both languages', () => {
  for (const [k, v] of Object.entries(TX)) if (/^(drill|way|set|practise)/.test(k)) assert.equal(v.length, 2, k);
});

test('a note from the trainer carries the way and every value and the drill, and the server takes it; the badge names the way', async () => {
  const page = await boot({ save: real() });
  page.key('Enter'); page.key('KeyG'); page.key('KeyT'); page.frames(3);
  assert.ok(page.$('god').textContent.includes(T('wayBadge', { n: 3, name: T('way3') })), page.$('god').textContent);
  page.key('Digit2'); page.frames(2); assert.ok(page.$('god').textContent.includes(T('way2')));
  let body = null; globalThis.fetch = async (url, o) => { body = o.body; return { ok: true, status: 200, json: async () => ({ name: 'n' }) }; };
  page.key('KeyN'); page.frames(2); page.note(); await new Promise(r => setTimeout(r, 20));
  assert.ok(body, 'sent'); const o = JSON.parse(body);
  assert.equal(o.state.grip.way, 2); assert.equal(o.state.grip.reach, 1.2); assert.equal(o.state.drill.at, 0); assert.equal(o.area, 'A');
  assert.doesNotThrow(() => checkNote(Buffer.from(JSON.stringify(o))));
});

// ---- the way the game took
test('a stored choice of way stays; only a first visit starts with the third', () => {
  const store = memory(), first = createTrainer({ $: bare(), store }); assert.equal(first.way, 3); assert.equal(first.enter(0).grip.way, 3);
  first.tap(first.enter(0), 'way:2');
  assert.equal(createTrainer({ $: bare(), store }).way, 2);
});

test('the signs and the card for pulling say that the hand does the pulling, in every way', () => {
  const $ = bare(), t = createTrainer({ $, store: memory() }), at = id => LEVELS.trainer.DRILLS.findIndex(d => d.id === id);
  for (const lang of [true, false]) for (const way of [1, 2, 3]) {
    setLang(lang); let G = t.enter(at('pull')); t.tap(G, `way:${way}`); G = t.enter(at('pull'));
    assert.match(t.words('pull').join(' '), lang ? /Hand/ : /hand/, `sign ${way}`);
    t.draw(G, true); assert.match($('wayKeys').textContent, lang ? /Hand/ : /hand/, `card ${way}`);
  }
  setLang(true); const G = t.enter(at('bite')); t.draw(G, true); assert.doesNotMatch($('wayKeys').textContent, /Hand/, 'only where something is pulled');
  assert.equal(T('way1'), 'Früher'); setLang(false); assert.equal(T('way1'), 'The old way'); setLang(true);
});

test('on loading, a chain lent by the test mode before the safe goes back, saved at once and without the line about keeping it', async () => {
  const old = JSON.stringify({ ...newKeep(), chain: true }), page = await boot({ local: new Map([[SAVE, old], [TOLD, '1']]), search: '' });
  page.key('Enter');
  assert.deepEqual([page.G.keep.chain, page.kept.chain, page.local.get(TOLD)], [false, false, undefined]);
  assert.equal('lent' in page.kept, false);
});

test('the line after the switch says whether the chain is his or only on loan', async () => {
  const page = await boot({ save: { ...newKeep(), check: at('vault'), eggs: ['toll'] }, search: '' });
  page.key('Enter'); page.key('KeyG'); page.G.keep.chain = true; stand(page, 430, -24, 1); page.key('KeyG'); page.frames(2);
  assert.equal(page.G.keep.lent, true); assert.equal(page.$('say').textContent, T('lentChain'));
  const own = await boot({ local: new Map([[SAVE, pack({ ...newKeep(), check: at('chain'), chain: true })], [TOLD, '1']]), search: '' });
  own.key('Enter'); own.frames(2);
  assert.equal(own.$('say').textContent, T('keepChain'));
});
