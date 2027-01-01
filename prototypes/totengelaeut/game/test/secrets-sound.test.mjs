// The sound, the boards and the lines of the cemetery's secrets and of the chain moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, MOMENT, SMALL } from '../src/audio.js';
import { TX, T, setLang } from '../src/texts.js';
import { chaseLines } from '../src/view/hints.js';
import { SECRET_SIGNS, HINT_SIGNS, drawSecretSigns } from '../src/view/signs.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { high, deep } from '../src/sim/levels/secrets.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { GIFT } from '../src/sim/gift.js';

// An AudioContext that remembers what is started, what feeds what, and where each gain was last turned to.
function context() {
  const sources = [], gains = [], node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = node())), apply: () => node(), set: (o, k, v) => (o[k] = v, true) });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  const to = n => { n.out = null; n.connect = x => ((n.out = x), x); return n; };
  C.createGain = () => { const g = to(node()), p = node(); p.value = 0; p.setValueAtTime = v => { p.value = v; }; p.setTargetAtTime = (v, at, tau) => { p.value = v; if (!v && tau === .05) p.cut = true; }; /* .05: how leave() fades what lasts */ p.linearRampToValueAtTime = (v, at) => { p.value = v; if (!v && Math.abs(at - C.currentTime - MOMENT.fade) < 1e-9) p.cut = true; }; g.gain = p; gains.push(g); return g; };
  C.createBiquadFilter = () => to(node()); C.createStereoPanner = () => to(node()); C.createWaveShaper = () => to(node()); C.createDynamicsCompressor = () => to(node()); C.createConvolver = () => to(node()); C.destination = to(node());
  for (const make of ['createBufferSource', 'createOscillator']) C[make] = () => { const s = to(node()); s.buffer = null; s.start = at => { s.at = at; sources.push(s); }; s.stop = () => {}; return s; };
  C.decodeAudioData = async url => ({ name: url, duration: 200 });
  // silent: somewhere on its way out this source meets a bus that was faded out
  const silent = s => { for (let n = s.out; n; n = n.out) if (n.gain?.cut === true) return true; return false; };
  return { C, sources, gains, silent };
}
async function rig(missing = false) {
  const c = context(), fetched = [], warned = [], real = globalThis.fetch, warn = console.warn;
  globalThis.fetch = async url => (fetched.push(url), { ok: !missing, status: 404, arrayBuffer: async () => url }); console.warn = m => warned.push(String(m));
  const a = createAudio({ base: 'a', context: c.C }), settle = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };
  a.start(); await settle();
  const tick = async (s = {}) => { a.tick({ x: 0, y: 0, phase: 'play', ...s }); await settle(); };
  const since = n => c.sources.slice(n), played = n => since(n).map(s => s.buffer?.name).filter(Boolean);
  const done = () => { globalThis.fetch = real; console.warn = warn; };
  return { ...c, a, tick, since, played, fetched, warned, done, broke: () => warned.filter(m => !m.startsWith('audio: missing')) };
}

const EVENTS = [
  ['force', { id: 'arm' }], ['pull', { id: 'arm' }], ['settle', { id: 'arm' }], ['force', { id: 'wall' }], ['pull', { id: 'wall' }], ['settle', { id: 'wall' }],
  ['knell', {}], ['curtain', {}], ['flash', {}], ['egg', { id: 'visor' }], ['shut', {}], ['tip', {}], ['mercy', {}], ['latch', {}], ['free', {}], ['free', { self: true }], ['egg', { id: 'tenant' }],
  ['gutter', { n: 1 }], ['gutter', { n: 2 }], ['board', {}], ['niche', {}], ...GIFT.map(([k]) => ['gift', { k }]),
];
for (const missing of [false, true]) test(`every event of the secrets has a sound ${missing ? 'without any file' : 'and none of it is an ElevenLabs file'}`, async () => {
  const r = await rig(missing);
  try {
    let t = 1;
    for (const [type, ev] of EVENTS) {
      r.C.currentTime = t += 3; const n = r.sources.length; r.a.play(type, { x: 0, y: 1, ...ev });
      assert.ok(r.sources.length > n, `${type} ${JSON.stringify(ev)} is silent`);
      // the older things that hang keep their older sounds
      if (ev.id !== 'wall') assert.deepEqual(r.played(n).filter(u => u.includes('elevenlabs')), [], type);
    }
    assert.deepEqual(r.broke(), []);
  } finally { r.done(); }
});

test('the knight\'s arm sounds deeper than the other things that hang, and the little bell higher than the great one', async () => {
  const r = await rig();
  try {
    const rates = (type, ev) => { r.C.currentTime += 3; const n = r.sources.length; r.a.play(type, { x: 0, y: 1, ...ev }); return r.since(n).filter(s => s.buffer?.name).map(s => s.playbackRate.value); };
    for (const type of ['pull', 'settle']) assert.ok(Math.max(...rates(type, { id: 'arm' })) < .75, type);
    const bell = rates('knell', {}); assert.equal(bell.filter(v => v === SMALL.rate).length, SMALL.strokes.length, 'a stroke and its echoes'); assert.ok(SMALL.rate > 1.5);
  } finally { r.done(); }
});

test('the music makes way for the chain moment and comes back; an early end cuts what runs and what was about to', async () => {
  const r = await rig();
  try {
    const music = () => r.sources.find(s => s.buffer?.name?.endsWith('cemetery.mp3'));
    const mus = () => music().out.out.gain.value; // source, its own track's gain, the music's gain
    await r.tick({ phase: 'gift' }); const full = .85;
    let n = r.sources.length; r.a.play('gift', { x: 0, y: 1, k: 'klonk' }); r.a.play('gift', { x: 0, y: 1, k: 'burst' });
    const show = r.since(n); assert.ok(show.every(s => !r.silent(s)));
    assert.ok(Math.abs(mus() - full * MOMENT.duck) < 1e-9, `${mus()}`);
    n = r.sources.length; r.a.play('gift', { x: 0, y: 1, k: 'done' });
    assert.ok(show.every(r.silent), 'all of the moment so far is cut'); assert.ok(r.since(n).length && r.since(n).every(s => !r.silent(s)), 'the last links still settle');
    assert.equal(mus(), full);
    // gone without an event (forgetGift): the next tick of play sees it
    r.a.play('gift', { k: 'klonk' }); n = r.sources.length; r.a.play('gift', { k: 'rise' }); const left = r.since(n); await r.tick({ phase: 'play' });
    assert.ok(left.every(r.silent)); assert.equal(mus(), full);
    // leaving
    r.a.play('gift', { k: 'klonk' }); n = r.sources.length; r.a.play('gift', { k: 'crown' }); r.a.play('gutter', { x: 0, y: 1, n: 2 }); const gone = r.since(n); r.a.leave();
    assert.ok(gone.every(r.silent)); assert.equal(mus(), full);
  } finally { r.done(); }
});

test('the chain rattles big: many links at several pitches, closer as it goes, and nothing new starts just before the crown', async () => {
  const r = await rig();
  try {
    const at = Object.fromEntries(GIFT), beat = k => { r.C.currentTime = 10 + at[k]; const n = r.sources.length; r.a.play('gift', { k }); return r.since(n); };
    for (const k of ['burst', 'rise']) {
      const t = 10 + at[k], links = beat(k).filter(s => /rattle/.test(s.buffer?.name)), half = t + .45;
      assert.ok(links.length >= 20 && new Set(links.map(s => s.playbackRate.value.toFixed(1))).size >= 5, `${k}: ${links.length}`);
      assert.ok(links.filter(s => s.at >= half).length > links.filter(s => s.at < half).length, `${k} gets denser`);
    }
    assert.ok(beat('rise').every(s => s.at < 10 + at.crown - .12), 'a breath before the crown');
  } finally { r.done(); }
});

test('with the sound off the secrets start nothing', async () => {
  const r = await rig();
  try { r.a.mute(); const n = r.sources.length; for (const [type, ev] of EVENTS) r.a.play(type, { x: 0, y: 1, ...ev }); assert.equal(r.sources.length, n); assert.deepEqual(r.broke(), []); } finally { r.done(); }
});

test('nothing sounds from a save in which all of it has happened', async () => {
  const keep = { ...newKeep(), chain: true, eggs: ['knell', 'visor', 'still', 'tenant', 'board'] }, G = create({ area: 'cemetery', keep }), r = await rig();
  try {
    const n = r.sources.length, mine = new Set(EVENTS.map(([type]) => type)), heard = [];
    for (let i = 0; i < 600; i++) { step(G, {}); for (const e of G.ev) if (mine.has(e.type)) { heard.push(e.type); r.a.play(e.type, e); } }
    assert.deepEqual(heard, []); assert.equal(r.sources.length, n);
  } finally { r.done(); }
});

test('the curtain\'s file is fetched near the empty frame, not at the start', async () => {
  const r = await rig();
  try {
    const cloth = () => r.fetched.filter(u => u.endsWith('cloth-whip.mp3')).length;
    await r.tick({ x: 6, y: 0 }); assert.equal(cloth(), 0);
    await r.tick({ x: high.HIGH.frame.x - 4, y: high.HIGH.frame.y }); await r.tick({ x: high.HIGH.frame.x, y: high.HIGH.frame.y }); assert.equal(cloth(), 1);
  } finally { r.done(); }
});

test('the boards and the line of the moment, word for word in both languages', () => {
  const said = key => (Array.isArray(TX[key][0]) ? TX[key].map(l => l.join(' ')) : TX[key]);
  assert.deepEqual(said('sign_tomb'), ['Bitte von innen abschließen.', 'Please lock from inside.']);
  assert.deepEqual(said('sign_bell'), ['Läuten nur im Todesfall.', 'Ring only in case of death.']);
  assert.deepEqual(said('sign_water'), ['Die Anlage ist wasserdicht.', 'This device is watertight.']);
  assert.deepEqual(said('sign_still'), ['Seine Haltung war vorbildlich.', 'His posture was exemplary.']);
  assert.deepEqual(said('bound'), ['Bindung auf Lebenszeit.', 'Bound for life.']);
  setLang(false); assert.equal(T('bound'), 'Bound for life.'); setLang(true);
});

test('the big lettering says it; only a moment a key ended before it stood a second gets the small line', () => {
  const lines = chaseLines(), G = { phase: 'gift', p: { dead: 0 }, ev: [], t: 0 }, at = (k, t) => { G.ev = [{ type: 'gift', k, t }]; return lines(G); }, T0 = Object.fromEntries(GIFT);
  const again = () => { G.phase = 'gift'; at('klonk', 0); G.phase = 'play'; };
  assert.equal(at('klonk', 0).key, 'nothing'); assert.equal(at('burst', T0.burst), null); assert.equal(at('crown', T0.crown), null);
  G.phase = 'play'; assert.equal(at('done', T0.done), null, 'it stood big over him');
  again(); assert.equal(at('done', T0.crown + 1), null);
  again(); assert.deepEqual(at('done', T0.crown + .9), { key: 'bound', sec: 2.2 });
  again(); assert.deepEqual(at('done', 1.2), { key: 'bound', sec: 2.2 });
});

test('the boards hang in the cemetery, the one under the frame only with the likeness in it', () => {
  const A = { ids: Object.fromEntries(SECRET_SIGNS.map(s => [s[0], s[0]])) };
  const drawn = (G, near = () => true, hints = true) => { const got = []; drawSecretSigns(G, { near, box: (...a) => a.slice(0, 6).forEach(v => assert.ok(Number.isFinite(v))), late: (n, d) => (assert.ok(d.every(Number.isFinite)), got.push(n)) }, A, hints); return got; };
  const G = { L: LEVELS.cemetery, keep: newKeep() };
  assert.deepEqual(drawn(G, undefined, HINT_SIGNS), [], 'no board gives a way away'); // they all hung there once: notes of 2026-12-27 and 2026-12-30
  assert.deepEqual(drawn(G), ['sign_tomb', 'sign_bell', 'sign_water']);
  G.keep.eggs.push('still'); assert.equal(drawn(G).length, 4);
  assert.deepEqual(drawn(G, () => false), []); assert.deepEqual(drawn({ L: LEVELS.quarter, keep: G.keep }), []);
  // each stands by what it is about
  const by = n => SECRET_SIGNS.find(s => s[0] === n);
  assert.ok(by('sign_tomb')[3] < deep.DEEP.tomb.door.x0); assert.ok(Math.abs(by('sign_water')[3] - deep.DEEP.gutter.x0) < 4); assert.equal(by('sign_still')[3], high.HIGH.frame.x);
});
