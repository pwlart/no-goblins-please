// The shell itself (src/main.js) in node: the real file, with the picture and the sound stubbed out and a page of bare parts.
// What only main.js does is tested here: what gets written to the save on which way out, and a lost graphics context.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { LEVELS } from '../src/sim/levels/index.js';
import { newKeep, pack, unpack } from '../src/sim/keep.js';
import { T, setLang } from '../src/texts.js';

const STUBS = {
  './render/renderer.js': 'export const SOFT = /soft/, WEAK = /weak/; export const createRenderer = () => ({ stats: () => ({ gpu: "" }), fit() {}, tune() {}, resize() {}, weak: false, at: "high", gl: { finish() {} } });',
  './view/view.js': 'export const createView = async () => ({ load: async () => {}, dress() {}, clear() {}, snap() {}, forget() { globalThis.forgot++; }, remember() {}, events() {}, update() {}, draw() {}, ears: () => ({}), text: "" });',
  './audio.js': 'export const createAudio = () => ({});',
};
registerHooks({
  resolve: (spec, ctx, next) => (ctx.parentURL?.includes('/src/main.js') && STUBS[spec] ? { url: `stub:${spec}`, shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) => (url.startsWith('stub:') ? { format: 'module', source: STUBS[url.slice(5)], shortCircuit: true } : next(url, ctx)),
});

// A part of the page: takes every call, keeps its words, classes and listeners.
function part() {
  const classes = new Set(), on = {}, pen = new Proxy({}, { get: () => () => {} });
  return { textContent: '', innerHTML: '', value: '', hidden: false, width: 0, height: 0, style: {}, dataset: {}, on,
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, v = !classes.has(c)) => (v ? classes.add(c) : classes.delete(c), v), contains: c => classes.has(c) },
    addEventListener: (type, f) => (on[type] ||= []).push(f), getContext: () => pen, focus() {}, blur() {}, setPointerCapture() {} };
}
const shelf = map => ({ getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) });
let pages = 0;
// One page load. local, session: the storage, which outlives it.
async function boot({ save, local = new Map(), session = new Map(), hostname = 'localhost', search = '', lang = 'en' } = {}) {
  if (save) local.set('totengelaeut-save', pack(save));
  local.set('tg-lang', lang);
  const parts = {}, $ = id => (parts[id] ||= part()), heard = {}, page = { reloads: 0, closes: 0, local, session, $ };
  const listen = (type, f) => (heard[type] ||= []).push(f);
  Object.assign(globalThis, {
    forgot: 0, window: { close: () => page.closes++ }, addEventListener: listen, localStorage: shelf(local), sessionStorage: shelf(session),
    location: { search, hostname, reload: () => page.reloads++ }, requestAnimationFrame: () => 0, innerWidth: 1280, innerHeight: 720,
    matchMedia: () => ({ matches: false }),
    document: { getElementById: $, createElement: part, body: part(), documentElement: part(), addEventListener: listen, hasFocus: () => true, title: '', hidden: false },
  });
  Object.defineProperty(globalThis, 'navigator', { value: { language: lang }, configurable: true });
  await import(`../src/main.js?page=${++pages}`);
  for (let i = 0; i < 200 && !window.READY; i++) await new Promise(r => setTimeout(r, 5));
  assert.ok(window.READY, `the page came up: ${$('go').textContent}`);
  setLang(lang === 'de');
  const e = code => ({ code, key: code, repeat: false, target: {}, preventDefault() {} });
  const { TG } = window;
  Object.defineProperties(page, { G: { get: () => TG.G }, kept: { get: () => unpack(local.get('totengelaeut-save') ?? null) } });
  return Object.assign(page, {
    TG,
    key(code) { for (const f of heard.keydown) f(e(code)); for (const f of heard.keyup || []) f(e(code)); },
    lose() { for (const f of $('c').on.webglcontextlost) f({ preventDefault() {} }); },
    leave() { for (const f of heard.pagehide) f(); },
  });
}

const L = LEVELS.cemetery, { CHECK, SAFES: [SAFE] } = L, at = name => CHECK.findIndex(c => c.name === name);
const place = (G, x, y) => { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, on: null, ground: true, build: 0, inv: 99 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); };
// Walks him to a spot and lets secs pass there, with nothing about that could hurt him.
function stand(page, x, y, secs = 1) { const G = page.G; G.en = []; place(G, x, y); page.TG.run(Math.round(secs * 60), {}); }
const real = () => ({ ...newKeep(), check: at('row'), t: 100, eggs: ['toll'] });
const where = k => [k.area, k.check, k.t, k.chain];
const REAL = ['cemetery', at('row'), 100, false];
// A run that goes on from the real save, then the test mode, and in it a walk to a later checkpoint, a minute long.
async function trial(o) {
  const page = await boot({ save: real(), ...o });
  page.key('Enter'); page.G.en = [];
  page.key('KeyG'); stand(page, CHECK[at('tower')].x, CHECK[at('tower')].y, 60);
  assert.equal(page.G.check, at('tower'), 'the trial did light it');
  return page;
}
const near = (got, want) => { assert.deepEqual([got[0], got[1], got[3]], [want[0], want[1], want[3]]); assert.ok(Math.abs(got[2] - want[2]) < 3, `time ${got[2]}, not ${want[2]}`); };

test('a graphics context lost twice within a minute stops and says so, on the same page or the next', async () => {
  const page = await boot({ save: real() });
  page.key('Enter');
  page.lose(); assert.equal(page.reloads, 1);
  const next = await boot({ local: page.local, session: page.session });
  next.lose();
  assert.equal(next.reloads, 0, 'no second reload');
  assert.equal(next.$('go').textContent, T('lost'));
  page.lose(); assert.equal(page.reloads, 1);
});

test('a context lost a long time ago does not count', async () => {
  const session = new Map([['tg-lost', JSON.stringify({ at: Date.now() - 61000 })]]), page = await boot({ save: real(), session });
  page.key('Enter'); page.lose();
  assert.equal(page.reloads, 1);
});

test('test mode, then Escape to the title: the save and "continue" stay where the real run was', async () => {
  const page = await trial();
  page.key('Escape');
  near(where(page.kept), REAL);
  page.key('KeyG'); page.key('Enter');
  assert.deepEqual([page.G.check, page.G.p.x], [at('row'), CHECK[at('row')].x]);
  page.G.en = []; page.TG.run(60, {}); page.key('Escape');
  near(where(page.kept), REAL);
});

test('test mode switched off, then Escape: the trial\'s checkpoint and time are not in the save', async () => {
  const page = await trial();
  page.key('KeyG');
  page.TG.run(30, {}); // still standing at the trial's checkpoint
  page.key('Escape');
  near(where(page.kept), REAL);
});

test('switched off and playing on: a checkpoint he walks to counts, and only the real time', async () => {
  const page = await trial();
  page.key('KeyG');
  stand(page, CHECK[at('row')].x, 0, 2);
  stand(page, CHECK[at('sunken')].x, 0, 3);
  assert.equal(page.G.check, at('sunken'));
  near(where(page.kept), ['cemetery', at('sunken'), 105, false]);
});

test('the pad, the window, the lost context: no way out carries the trial into the save', async () => {
  const page = await trial();
  page.leave(); near(where(page.kept), REAL);
  page.lose();
  assert.equal(page.reloads, 1);
  near(where(unpack(JSON.parse(page.session.get('tg-lost')).resume)), REAL);
  near(where(page.kept), REAL);
  const next = await boot({ local: page.local, session: page.session });
  assert.deepEqual([next.G.check, next.G.p.x], [at('row'), CHECK[at('row')].x]);
});

test('switched off behind the safe: chain, the old checkpoint, and the next one he reaches counts', async () => {
  const page = await boot({ save: { ...real(), check: at('vault') } });
  page.key('Enter'); page.G.en = []; page.key('KeyG');
  stand(page, CHECK[at('chain')].x + 3, -24, 20);
  page.key('KeyG');
  near(where(page.kept), ['cemetery', at('vault'), 100, true]); assert.equal(page.kept.lent, true, 'the checkpoint is before the safe');
  page.key('Escape'); near(where(page.kept), ['cemetery', at('vault'), 100, true]); assert.equal(page.kept.lent, true);
  page.key('Enter'); assert.deepEqual([page.G.check, page.G.keep.chain], [at('vault'), false], 'a load there takes it back');
  assert.deepEqual([page.kept.chain, page.kept.lent], [false, undefined]);
  stand(page, CHECK[at('chain')].x, -24);
  near(where(page.kept), ['cemetery', at('chain'), 101, false]); assert.equal(page.kept.lent, undefined);
});

test('a save whose loan is taken back says so, once; nothing without a loan', async () => {
  for (const lang of ['de', 'en']) {
    const page = await boot({ save: { ...real(), chain: true, lent: true }, lang }), said = () => { page.TG.run(1, {}); return page.$('say').textContent; };
    page.key('Enter'); assert.equal(said(), lang === 'de' ? 'Die geliehene Kette liegt wieder im Safe.' : 'The borrowed chain is back in the safe.');
    assert.deepEqual([page.kept.chain, page.kept.lent], [false, undefined]);
    const next = await boot({ local: page.local, lang }); next.key('Enter'); next.TG.run(1, {}); assert.ok(!/Safe|safe/.test(next.$('say').textContent), 'once');
  }
  const none = await boot({ save: real() }); none.key('Enter'); none.TG.run(1, {}); assert.ok(!/safe/.test(none.$('say').textContent), 'no loan');
});

test('behind the safe and away with the mode still on: chain and the old checkpoint', async () => {
  const page = await boot({ save: { ...real(), check: at('vault') } });
  page.key('Enter'); page.G.en = []; page.key('KeyG');
  stand(page, CHECK[at('post')].x, -24, 20);
  page.key('Escape');
  near(where(page.kept), ['cemetery', at('vault'), 100, true]);
});

test('start over gives the hints their counts anew', async () => {
  const page = await boot({ save: real() });
  const before = globalThis.forgot;
  page.key('Enter'); page.key('Escape'); assert.equal(globalThis.forgot, before, 'going on keeps them');
  page.key('Backspace'); await new Promise(r => setTimeout(r, 450)); page.key('Backspace');
  assert.equal(globalThis.forgot, before + 1);
});

// Escape twice with a window that stays: the card.
async function closing(o) {
  const page = await boot({ save: real(), ...o });
  page.key('Escape'); const asked = page.$('quit').textContent, server = T('quitServer');
  await new Promise(r => setTimeout(r, 450)); page.key('Escape'); await new Promise(r => setTimeout(r, 700));
  assert.equal(page.closes, 1); assert.equal(document.body.dataset.mode, 'bye');
  return { asked, server, how: page.$('byeHow').textContent };
}

test('the card in a browser tab never says Alt+F4: that would close all his tabs', async () => {
  for (const lang of ['de', 'en']) {
    const { how } = await closing({ lang, search: '?sys=de' });
    assert.doesNotMatch(how, /Alt|F4/); assert.match(how, /Tab/i); assert.equal(how, T('byeTab'));
  }
  const { how } = await closing({ search: '?sys=de&app' });
  assert.match(how, /Alt\+F4/, 'the game\'s own window');
});

test('the first Escape speaks of the server window only when the game comes from this computer', async () => {
  for (const lang of ['de', 'en']) {
    const here = await closing({ lang }), there = await closing({ lang, hostname: 'example.org' });
    assert.ok(here.asked.startsWith(T('quitSure')) && here.asked.endsWith(here.server), here.asked);
    assert.equal(there.asked, T('quitSure'));
  }
});

test('leaving or closing with the mode still on saves the real time and deaths, and nothing of the trial', async () => {
  for (const way of [p => p.key('Escape'), p => p.leave()]) {
    const page = await boot({ save: real() });
    page.key('Enter'); stand(page, CHECK[at('row')].x, 0, 20); page.G.deaths = 1; // nothing has saved since
    near(where(page.kept), REAL);
    page.key('KeyG'); stand(page, CHECK[at('tower')].x, CHECK[at('tower')].y, 30);
    way(page);
    near(where(page.kept), ['cemetery', at('row'), 120, false]); assert.equal(page.kept.deaths, 1);
  }
});

test('G while the black change to the next area runs is not taken: the trial\'s exit stays a trial', async () => {
  const page = await trial();
  page.G.phase = 'end'; page.TG.run(1, {});
  assert.ok(page.TG.move, 'the change is under way');
  page.key('KeyG');
  await new Promise(r => setTimeout(r, 20)); page.TG.run(90, {});
  assert.equal(page.G.L.id, 'quarter', 'he is there'); assert.ok(page.G.god, 'still in the mode');
  near(where(page.kept), REAL);
  page.key('KeyG'); page.key('Escape'); near(where(page.kept), ['cemetery', at('row'), 100, true]); // all chain over there: he keeps it
});
