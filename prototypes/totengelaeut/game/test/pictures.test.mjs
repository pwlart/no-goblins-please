// Every picture function in every area: the real page (main.js, view.js, hud.js, audio.js and all they import) in node, with the
// graphics card, the page's parts and the sound card stubbed out, and the bot walking. Nothing may throw, anywhere on the way:
// a draw function that reads what only one level has (drawHooks and FORM.at) stops the picture of every other area.
// The sound catches its own errors and only warns: its warnings count, too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEVELS } from '../src/sim/levels/index.js';

registerHooks({
  resolve: (spec, ctx, next) => (spec === './render/renderer.js' && ctx.parentURL?.includes('/src/main.js') ? { url: 'stub:renderer', shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) => (url === 'stub:renderer' ? { format: 'module', source: 'export const SOFT = /soft/, WEAK = /weak/; export const createRenderer = () => globalThis.card();', shortCircuit: true } : next(url, ctx)),
});

const root = fileURLToPath(new URL('..', import.meta.url)), files = d => (existsSync(root + d) ? readdirSync(root + d) : []);
// As build.mjs lists them; a copy without assets draws the stand-ins.
globalThis.__ASSETS__ = { models: files('assets/models').filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)), light: files('assets/models/light'), textures: files('assets/textures'), planes: files('assets/planes'), audio: files('assets/audio') };
globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });
globalThis.fetch = async url => {
  const at = root + String(url).split('?')[0];
  if (!existsSync(at)) return { ok: false, status: 404 };
  const b = readFileSync(at), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  return { ok: true, status: 200, arrayBuffer: async () => buf, blob: async () => new Blob([buf]), json: async () => JSON.parse(b.toString()) };
};
// Takes any call: a canvas' pen, a part's style, the sound card.
const any = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = any())), apply: () => any(), set: (o, k, v) => (o[k] = v, true) });
globalThis.AudioContext = function () {
  const C = any(); C.currentTime = 0; C.sampleRate = 8000; C.state = 'running'; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  for (const k of ['createGain', 'createStereoPanner']) C[k] = () => { const g = any(); g.connect = to => to; return g; };
  return C;
};
globalThis.card = () => {
  let id = 32; const add = () => id++, none = () => {};
  return { at: 'high', weak: false, gl: { finish: none }, stats: () => ({ gpu: '' }), size: () => [1280, 720], lists: () => Array.from({ length: id }, () => []), setSimple: async () => {},
    addModel: add, addPart: add, addPlane: add, addCloth: add, addMist: add, setCloth: none, setPlane: none, setStatic: none, setRoofs: none, setTiles: none, frame: none, fit: none, tune: none, resize: none };
};
function part() {
  const classes = new Set(), on = {};
  return { textContent: '', innerHTML: '', value: '', hidden: false, width: 0, height: 0, style: {}, dataset: {}, on, children: [], appendChild() {}, append() {}, remove() {}, setAttribute() {},
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, v = !classes.has(c)) => (v ? classes.add(c) : classes.delete(c), v), contains: c => classes.has(c) },
    addEventListener: (type, f) => (on[type] ||= []).push(f), getContext: () => any(), querySelector: () => part(), focus() {}, blur() {}, setPointerCapture() {} };
}

let pages = 0;
// One page load of an area. frame(): a tenth of a second of the real loop, six rule steps and one picture.
async function boot(area) {
  const parts = {}, $ = id => (parts[id] ||= part()), queue = [], warned = [], store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  console.warn = (...a) => warned.push(a.join(' '));
  Object.assign(globalThis, {
    window: { close() {} }, addEventListener() {}, localStorage: store(), sessionStorage: store(), location: { search: `?bot&area=${area}`, hostname: 'localhost', reload() {} },
    requestAnimationFrame: f => queue.push(f), innerWidth: 1280, innerHeight: 720, matchMedia: () => ({ matches: false }),
    document: { getElementById: $, createElement: part, head: part(), body: part(), documentElement: part(), addEventListener() {}, hasFocus: () => true, title: '', hidden: false },
  });
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en' }, configurable: true });
  await import(`../src/main.js?pictures=${++pages}`);
  for (let i = 0; i < 2000 && !window.READY; i++) { for (const f of queue.splice(0)) f(0); await new Promise(setImmediate); }
  assert.ok(window.READY, `the page came up: ${$('go').textContent}`);
  const { TG } = window; let now = 0;
  const frame = async () => {
    now += 100; const q = queue.splice(0);
    for (const f of q) try { f(now); } catch (e) { const G = TG.G; e.message += ` (${G.L.id} at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}, form ${G.form.st}, chase ${G.chase?.r ?? '-'})`; throw e; }
    await new Promise(setImmediate);
  };
  // main.js says 'Sound failed', audio.js 'audio:'; a missing file is only told, the synthesised sound stands in.
  const sound = () => assert.deepEqual(warned.filter(w => w.startsWith('Sound') || w.startsWith('audio:') && !w.startsWith('audio: missing ')), []);
  return { TG, frame, sound, mode: () => document.body.dataset.mode };
}

test('the whole way, from the first grave to the end card of the works, with every procession and every round of the chase', async () => {
  const { TG, frame, sound } = await boot('cemetery'), seen = new Set();
  await frame(); TG.reset(0);
  for (let n = 0; n < 10 * 900; n++) {
    await frame(); const G = TG.G, at = G.L.id;
    seen.add(`${at} form ${G.form.st}`); if (G.boss) seen.add(`${at} boss ${G.boss.st}`); if (G.chase) seen.add(`${at} round ${G.chase.r}`);
    if (G.phase === 'end' && !G.L.MARKS.exit?.to && !TG.move) break;
  }
  const G = TG.G; assert.deepEqual([G.L.id, G.phase], ['works', 'end'], `at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
  for (const area of ['cemetery', 'quarter', 'works']) for (const st of ['enter', 'fight', 'done']) assert.ok(seen.has(`${area} form ${st}`), `no picture of ${area} form ${st}`);
  for (const r of [1, 2, 3]) assert.ok(seen.has(`works round ${r}`), `no picture of round ${r}`);
  assert.ok(seen.has('quarter boss fight') && seen.has('quarter boss done'), 'no picture of the boss');
  sound();
});

for (const area of Object.keys(LEVELS)) test(`${area}: every checkpoint walked for a while and died at, the title, and every stretch of the level looked at`, async () => {
  const { TG, frame, sound, mode } = await boot(area), L = LEVELS[area];
  await frame();
  for (let check = 0; check < L.CHECK.length; check++) {
    TG.reset(check);
    const long = ['tower', 'vault', 'procession', 'funeral', 'line'].includes(L.CHECK[check].name) ? 400 : 60;
    for (let n = 0; n < long && TG.G.phase === 'play'; n++) await frame();
    // A fall out of the world there, seen through to the return.
    TG.reset(check); TG.G.p.y = L.deathY - 1;
    // Where there is a drill there is no death (drill.js): the fall puts him back at the start of the station instead.
    if (L.DRILLS.length) { await frame(); assert.ok(!TG.G.p.dead && !TG.G.deaths && TG.G.p.y > -1, `no way back at checkpoint ${check}`); continue; }
    let died = false;
    for (let n = 0; n < 60 && !(died && !TG.G.p.dead); n++) { await frame(); died ||= TG.G.p.dead > 0; }
    assert.ok(died && !TG.G.p.dead, `no death and return at checkpoint ${check}`);
  }
  TG.title(); assert.equal(mode(), 'title');
  for (let n = 0; n < 30; n++) await frame();
  // Off the bot's way (side rooms, the dark below): the picture stands on every piece of masonry in turn.
  TG.reset(0);
  let last = -9;
  for (const s of [...L.SOLIDS].sort((a, b) => a.x0 - b.x0 || a.y1 - b.y1)) {
    const x = (s.x0 + s.x1) / 2; if (Math.abs(x - last) < 4) continue; last = x;
    for (const o of L.SOLIDS.filter(o => o.x0 < x && o.x1 > x)) {
      const G = TG.G; Object.assign(G.p, { x, y: o.y1, base: o.y1, vx: 0, vy: 0, on: null }); if (G.s.st !== 'stolen') Object.assign(G.s, { st: 'home', x, y: o.y1 + 1.3 });
      TG.view.snap(); TG.draw();
    }
  }
  sound();
});

test('the cemetery: down into the dark below and out again', async () => {
  const { TG, frame, sound } = await boot('cemetery');
  await frame(); TG.reset(0);
  let fell = false, below = false, out = false;
  for (let n = 0; n < 10 * 240 && !out; n++) {
    const G = TG.G; fell ||= G.p.ground && Math.abs(G.p.y) < .1 && G.p.x > 37 && G.p.x < 40;
    TG.run(6, fell && !below ? { r: true } : 'bot');
    below ||= !!TG.G.below; out = below && !TG.G.below && TG.G.p.ground && TG.G.p.y > -.1;
  }
  assert.ok(below && out, `below ${below}, out ${out}, at ${TG.G.p.x.toFixed(1)},${TG.G.p.y.toFixed(1)}`);
  sound();
});
