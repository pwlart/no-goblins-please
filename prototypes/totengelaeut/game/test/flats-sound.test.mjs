// The sound and the words of the two flats under the roofs of the quarter (sim/flats.js, cues.js, audio.js, texts.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAudio, SILENT } from '../src/audio.js';
import { createView } from '../src/view/view.js';
import { TX, setLang, T } from '../src/texts.js';
import { hush, flatLines } from '../src/cues.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, sync, hurt } from '../src/sim/sim.js';
import { newKeep, pack, unpack, stamp } from '../src/sim/keep.js';
import { moveOn } from '../src/areas.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const L = { ...LEVELS.quarter, SPAWN: [], CROSSINGS: [], FORM: null }, GAP = { collector: 173, wake: 216 };
// He falls into a gap and is set down in its flat; the events of all ticks.
function fall(id, eggs = ['toll'], G) {
  G ??= create({ area: L, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: [...eggs] } }); G.en = []; sync(G);
  Object.assign(G.p, { x: GAP[id], y: 9, base: 9, vx: 0, vy: 0, ground: false, on: null, coyote: 0 }); Object.assign(G.s, { x: GAP[id], y: 10.3 });
  const ev = [];
  for (let i = 0; i < 300 && !(G.p.ground && G.phase === 'play' && ev.some(e => e.type === 'indoors')); i++) { step(G, KEYS); G.en = []; ev.push(...G.ev); }
  return { G, ev };
}

// An AudioContext that remembers what is started and stopped, and every gain.
function context() {
  const sources = [], gains = [], node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = node())), set: (o, k, v) => { o[k] = v; return true; }, apply: () => node() });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  C.createGain = () => {
    const g = node(), p = node(); p.value = 0; p.ramp = null; p.setTargetAtTime = v => { p.value = v; }; p.linearRampToValueAtTime = (v, t) => { p.ramp = v; p.rampAt = t; }; g.gain = p; g.connect = to => { g.to = to; return to; }; gains.push(g); return g;
  };
  for (const make of ['createBufferSource', 'createOscillator']) C[make] = () => { const s = node(); s.buffer = null; s.connect = to => (s.out = to); s.start = at => { s.at = at ?? 0; sources.push(s); }; s.stop = () => {}; return s; };
  C.decodeAudioData = async url => ({ name: url, duration: 200 });
  C.asleep = false; C.suspend = async () => { C.asleep = true; }; C.resume = async () => { C.asleep = false; };
  return { C, sources, gains };
}
async function rig(missing = false) {
  const c = context(), warned = [], real = globalThis.fetch, warn = console.warn;
  globalThis.fetch = async url => ({ ok: !missing, status: 404, arrayBuffer: async () => url }); console.warn = m => warned.push(String(m));
  const a = createAudio({ base: 'a', context: c.C }), settle = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };
  a.start(); await settle();
  // the music is there (or stands in) whatever happens: what counts is what goes into a voice of the flats
  const run = async (s, secs) => { for (let t = 0; t < secs; t += .1) { c.C.currentTime += .1; a.tick({ x: 190, y: 5, phase: 'play', track: 'daecher', ...s }); } await settle(); };
  const done = () => { globalThis.fetch = real; console.warn = warn; };
  return { ...c, a, run, done, broke: () => warned.filter(m => !m.startsWith('audio: missing')) };
}
// Buzzing voices started since n: the sawtooths of a voice without words (nothing else runs at that moment).
const voices = (r, n) => r.sources.slice(n).filter(s => s.type === 'sawtooth');

const EVENTS = [['line', { id: 'collector' }], ['indoors', { id: 'collector' }], ['mine', {}], ['wrong', { i: 2 }], ['lid', {}], ['egg', { id: 'collector' }], ['egg', { id: 'wake' }]];
for (const missing of [false, true]) test(`every event of the flats has a sound or a reason to be silent${missing ? ', without any file' : ''}`, async () => {
  const r = await rig(missing);
  try {
    for (const [type, ev] of EVENTS) {
      r.C.currentTime += 5; const n = r.sources.length; r.a.play(type, { x: 190, y: 5, ...ev });
      const why = SILENT[type === 'egg' ? `egg ${ev.id}` : type];
      if (why) assert.equal(r.sources.length, n, `${type} is listed as silent`);
      else assert.ok(r.sources.length > n, `${type} ${JSON.stringify(ev)} is silent`);
      assert.deepEqual(r.sources.slice(n).map(s => s.buffer?.name).filter(u => u?.includes('elevenlabs')), [], type);
    }
    assert.deepEqual(r.broke(), []);
  } finally { r.done(); }
});

test('the events the rules of the flats emit are all in that list, and the catch of his own head is heard', () => {
  const src = readFileSync(new URL('../src/sim/flats.js', import.meta.url), 'utf8');
  for (const [, t] of src.matchAll(/emit\(G, '(\w+)'/g)) assert.ok(t === 'knock' || EVENTS.some(e => e[0] === t), t);
  const { G } = fall('collector');
  Object.assign(G.p, { x: [183.5, 186, 188.5, 191, 193.5][G.flat.own], vx: 0 }); G.flat.wait = 0;
  const ev = []; for (let i = 0; i < 200; i++) { step(G, { ...KEYS, throw: i === 2 }); G.en = []; ev.push(...G.ev.map(e => e.type)); }
  assert.ok(ev.includes('mine') && ev.includes('home'), ev.join());
});

test('cues: he counts in the first flat and she sobs in the second, and nothing else does', () => {
  const one = fall('collector').G, two = fall('wake').G;
  assert.equal(typeof hush(one).mumble, 'number'); assert.equal(hush(one).sob, undefined);
  assert.equal(typeof hush(two).sob, 'number'); assert.equal(hush(two).mumble, undefined);
  assert.equal(typeof hush(two).sob, 'number', 'the quarter'); assert.deepEqual(hush(), { choir: 0, knell: 0, hush: 0 });
  two.flat.st = 'bed'; assert.equal(typeof hush(two).sob, 'number', 'until the lid');
  for (const G of [one, two]) {
    const quiet = () => assert.deepEqual([hush(G).mumble, hush(G).sob], [undefined, undefined]);
    G.p.dead = 1; quiet(); G.p.dead = 0; G.phase = 'end'; quiet(); G.phase = 'play'; delete G.flat; quiet();
  }
  for (const id of ['collector', 'wake']) { const G = fall(id, ['toll', id]).G; assert.deepEqual(hush(G), { choir: 0, knell: 0, hush: 0 }, 'with the egg nobody is there'); }
  assert.equal(fall('wake').ev.filter(e => e.type === 'lid').length, 0);
});

// What the view's ears hand on of a game in a flat (view.ears: phase, x and the area's cues).
const ears = G => ({ x: G.p.x, phase: G.phase, ...hush(G) });
// A rig with the voice of this game running, and the bus it has of its own: the one gain made on the tick it becomes due.
async function speaking(id) {
  const r = await rig(), { G } = fall(id); await r.run({}, 1);
  const before = r.gains.length; await r.run(ears(G), .05); const made = r.gains.slice(before);
  assert.equal(made.length, 1, `${id}: one bus`); const bus = made[0].gain;
  const n = r.sources.length; await r.run(ears(G), 8); assert.ok(voices(r, n).length > 6, `${id}: goes on`); assert.equal(bus.ramp, null);
  return { r, G, bus };
}
// Its bus is turned down, and as long as the game stays as it is not another syllable comes.
async function silent({ r, bus }, G, what) {
  const n = r.sources.length; await r.run(ears(G), 8);
  assert.equal(bus.ramp, 0, `${what}: the bus is cut`); assert.equal(voices(r, n).length, 0, `${what}: stays silent`);
}
const ENDS = {
  'out of the room': G => { G.p.x = 100; step(G, KEYS); assert.equal(G.flat, undefined); return G; },
  'into the next area': G => moveOn(G, 'works'),
  death: G => { G.p.armour = 0; G.p.inv = 0; hurt(G, 1); assert.ok(G.p.dead); return G; },
  load: G => { const keep = unpack(pack(stamp(G))); return create({ area: keep.area, check: keep.check, keep }); },
};
for (const id of ['collector', 'wake']) {
  for (const [what, end] of Object.entries(ENDS)) test(`${id}: the voice ends with ${what}`, async () => {
    const s = await speaking(id);
    try { await silent(s, end(s.G), what); assert.deepEqual(s.r.broke(), []); } finally { s.r.done(); }
  });
  test(`${id}: the voice ends behind the title and with the sound off, and comes back after them`, async () => {
    for (const what of ['title', 'muted']) {
      const s = await speaking(id), { r, G, bus } = s;
      try {
        if (what === 'muted') r.a.mute();
        const state = { ...ears(G), title: what === 'title' }; let n = r.sources.length; await r.run(state, 8);
        assert.equal(bus.ramp, 0, what); assert.equal(voices(r, n).length, 0, what);
        if (what === 'muted') r.a.mute();
        n = r.sources.length; await r.run(ears(G), 4); assert.ok(voices(r, n).length, `${what}: back`);
      } finally { r.done(); }
    }
  });
  test(`${id}: leave() cuts the voice there and then`, async () => {
    const { r, bus } = await speaking(id);
    try {
      const n = r.sources.length; r.a.leave(); assert.equal(bus.ramp, 0);
      r.C.currentTime += 8; assert.equal(voices(r, n).length, 0, 'nothing comes by itself'); assert.deepEqual(r.broke(), []);
    } finally { r.done(); }
  });
  // The real pause (a hidden tab, the note of the test mode): main.js stops ticking and puts the sound to sleep.
  test(`${id}: asleep, the context stands still and not a syllable is added`, async () => {
    const { r } = await speaking(id);
    try {
      const n = r.sources.length; r.a.sleep(true); assert.equal(r.C.asleep, true);
      r.C.currentTime += 8; await new Promise(f => setTimeout(f, 30)); assert.equal(voices(r, n).length, 0);
      r.a.sleep(false); assert.equal(r.C.asleep, false);
    } finally { r.done(); }
  });
}

test('the lid ends the sob and the taken skull the counting at once, before any tick and before the sigh', async () => {
  for (const [id, type] of [['wake', 'lid'], ['collector', 'mine']]) {
    const { r, bus } = await speaking(id);
    try {
      const n = r.sources.length, now = r.C.currentTime; r.a.play(type, { x: 239.5, y: 5 });
      assert.equal(bus.ramp, 0, `${type}: cut`);
      if (type === 'lid') {
        const first = Math.min(...r.sources.slice(n).map(s => s.at));
        assert.ok(bus.rampAt >= now && bus.rampAt < first, `down at ${bus.rampAt}, the sigh from ${first}`);
      }
    } finally { r.done(); }
  }
});

test('the sigh comes after a silence', async () => {
  const r = await rig();
  try {
    r.C.currentTime = 20; const n = r.sources.length; r.a.play('lid', { x: 239.5, y: 5 });
    const at = r.sources.slice(n).map(s => s.at); assert.ok(at.length && Math.min(...at) >= 20.8, String(at));
  } finally { r.done(); }
});

test('the four lines: each at its moment, once a visit of the area, none where the egg is had, both languages', () => {
  const said = flatLines(), keys = (G, ev) => { G.ev = ev; return said(G); };
  const G = { keep: { eggs: [] }, ev: [] };
  const one = keys(G, [{ type: 'indoors', id: 'collector' }]); assert.equal(one.length, 1);
  assert.deepEqual(keys(G, [{ type: 'indoors', id: 'collector' }]), [], 'once');
  const two = keys(G, [{ type: 'mine' }, { type: 'egg', id: 'collector' }]), three = keys(G, [{ type: 'indoors', id: 'wake' }]), four = keys(G, [{ type: 'lid' }]);
  const all = [...one, ...two, ...three, ...four]; assert.equal(all.length, 4);
  const words = l => { setLang(l); return all.map(k => T(k)); };
  assert.deepEqual(words(true), ['Hundert. Und eins.', 'Leihgabe beendet.', 'Er war schon immer unruhig.', 'Jetzt bleibst du liegen, Herbert.']);
  assert.deepEqual(words(false), ['One hundred. And one.', 'Loan returned.', 'He never could lie still.', 'Now stay put, Herbert.']); setLang(true);
  for (const k of all) assert.equal(TX[k].length, 2);
  assert.deepEqual(flatLines()({ keep: { eggs: ['collector', 'wake'] }, ev: [{ type: 'indoors', id: 'collector' }, { type: 'indoors', id: 'wake' }] }), []);
  assert.equal(said({ keep: { eggs: [] }, ev: [{ type: 'lid' }] }).length, 1, 'a new visit of the area');
});

// Both ends of the wire: what main.js does with a key that has come due, and what the view does with it.
test('the shell says them behind a line that is still up, and the view it says them to has that voice', async () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /const flatSaid = flatLines\(\);/);
  assert.match(main, /view\.events\(G, inp\); for \(const k of flatSaid\(G\)\) view\.say\(T\(k\), [\d.]+, true\);/);
  assert.match(main, /\? view\.text\b/, 'and what the view has to say is put up');
  const anything = () => new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] ??= anything())), apply: () => anything() });
  globalThis.__ASSETS__ ??= { models: [], light: [], textures: [], planes: [] }; globalThis.document ||= { createElement: () => anything() };
  const R = anything(), warn = console.warn; R.size = () => [1280, 720]; R.lists = () => Array.from({ length: 600 }, () => []);
  console.warn = () => {}; const v = await createView(R, { fg: anything(), laugh: anything(), level: LEVELS.quarter }).finally(() => { console.warn = warn; });
  const G = create({ area: L, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: ['toll'] } }); G.en = [];
  v.update(G, 1 / 60); // the view takes the game on: a new one would drop what waits
  v.say('first', 1, true); assert.equal(v.text, 'first');
  v.say('second', 3.2, true); assert.equal(v.text, 'first', 'waits');
  for (let i = 0; i < 90; i++) v.update(G, 1 / 60);
  assert.equal(v.text, 'second');
});
