import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, KNELL, knellGap, rattleKind } from '../src/audio.js';

const EVENTS = ['jump', 'land', 'step', 'throw', 'knock', 'recall', 'home', 'kill', 'armour', 'die', 'respawn', 'check', 'screech',
  'crumble', 'crash', 'sneeze', 'lightning', 'lever', 'gate', 'wallhit', 'secret', 'tooth', 'formation', 'block', 'pallhit', 'toll', 'end',
  'bite', 'rattle', 'leap', 'stand', 'kick', 'stun', 'shod', 'coin', 'good', 'thanks', 'knocksafe', 'safe', 'offer', 'egg', 'post', 'below', 'splash', 'rinse', 'ghosts'];

test('without AudioContext every call is a harmless no-op', () => {
  const a = createAudio({ base: 'assets/audio' });
  assert.doesNotThrow(() => {
    a.start();
    a.tick({ away: true, danger: 1, roof: true, rain: 1, phase: 'play', x: 3 });
    a.tick();
    for (const e of EVENTS) a.play(e, { x: 1, y: 0, v: 9, n: 2, open: true, giant: true, st: 'enter' });
    a.play('nonsense');
    a.mute();
  });
});

test('the countdown rings faster and faster', () => {
  const g = [0, .25, .5, .75, 1].map(knellGap); for (let i = 1; i < g.length; i++) assert.ok(g[i] < g[i - 1]);
  assert.equal(g[0], KNELL.far); assert.ok(Math.abs(g[4] - KNELL.near) < 1e-9); assert.ok(Math.abs(knellGap(9) - KNELL.near) < 1e-9);
});

test('a stronger push rattles louder', () => {
  assert.equal(rattleKind(1), 1); assert.equal(rattleKind(5), 2); assert.equal(rattleKind(9), 3);
});

// Enough of an AudioContext to build the sound on: every node takes any call, and the panners are counted.
function context() {
  const made = [], node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = node())), apply: () => node(), set: (o, k, v) => (o[k] = v, true) });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  C.createStereoPanner = () => { const p = node(); p.connect = to => to; made.push(p); return p; };
  C.createGain = () => { const g = node(); g.connect = to => to; return g; };
  return { C, made };
}

test('a coffin post ride is heard where he arrives, not from where the ears still are', () => {
  const { C, made } = context(), a = createAudio({ base: 'assets/audio', context: C });
  a.start(); a.tick({ x: 6, y: 0 });
  const panned = ok => { const n = made.length; a.play('post', { x: 500, y: -24, ok }); return made.length - n; };
  assert.equal(panned(false), 1, 'a refusal comes from the post'); assert.equal(panned(true), 0, 'a ride is not panned or faded');
});

test('everything that lasts below stops when the state is gone', async () => {
  const { C } = context(), sources = [];
  for (const make of ['createOscillator', 'createBufferSource']) C[make] = () => { const s = { started: false, stopped: false, connect: to => to, start() { s.started = true; }, stop() { s.stopped = true; }, frequency: C.createGain().gain, playbackRate: { value: 1 } }; sources.push(s); return s; };
  const a = createAudio({ base: 'nowhere/', context: C }), warn = console.warn; console.warn = () => {};
  const fetched = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => null }); C.decodeAudioData = async () => ({ duration: 100 }); // files that are there: no synthesised score
  try { a.start(); await a.ready; } finally { console.warn = warn; globalThis.fetch = fetched; }
  const running = () => sources.filter(s => s.started && !s.stopped).length, idle = running();
  const run = (state, secs) => { for (let t = 0; t < secs; t += .1) { C.currentTime += .1; a.tick({ x: 30, y: -19, phase: 'play', ...state }); } };
  run({}, 5); assert.equal(sources.filter(s => s.started).length, idle, 'silence where nothing is');
  run({ drip: 1, dripX: 41.3, title: true }, 5); assert.equal(sources.filter(s => s.started).length, idle, 'no drip behind the title');
  const all = { below: true, heart: 1, drip: .6, snore: .8, snoreX: 34.6, stones: 1, roll: .7, rollX: 28, bubble: true, wade: true };
  run(all, 8); assert.ok(sources.length > 20); assert.ok(running() > idle, 'the voice of the stones and the rolling go on');
  run({}, 1); assert.equal(running(), idle);
  const made = sources.length; run({}, 10); assert.equal(sources.length, made, 'no drop, breath or beat after it');
});

// Every file is there and counted when it is started.
async function loaded() {
  const { C } = context(), sources = [];
  for (const make of ['createOscillator', 'createBufferSource']) C[make] = () => { const s = { started: null, connect: to => to, start() { s.started = [...arguments]; sources.push(s); }, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, playbackRate: { value: 1 }, buffer: null, loop: false }; return s; };
  const a = createAudio({ base: 'nowhere/', context: C }), warn = console.warn; console.warn = () => {};
  const fetched = globalThis.fetch; globalThis.fetch = async url => ({ ok: true, arrayBuffer: async () => url }); C.decodeAudioData = async url => ({ duration: 100, url });
  try { a.start(); await a.ready; } finally { console.warn = warn; globalThis.fetch = fetched; }
  const played = since => sources.slice(since).map(s => s.buffer?.url?.split('/').pop()).filter(Boolean);
  return { a, C, sources, played };
}

test('a chain that goes tight creaks, and jitter at the edge does not make a rattle of creaks', async () => {
  const { a, C, sources, played } = await loaded(), creaks = since => played(since).filter(f => f === 'lid-creak.mp3').length;
  C.currentTime = 10; let n = sources.length; a.play('taut', { x: 0, y: 5 }); assert.equal(creaks(n), 1);
  for (let i = 1; i <= 4; i++) { C.currentTime = 10 + i * .1; a.play('taut', { x: 0, y: 5 }); } assert.equal(creaks(n), 1, 'still the one');
  C.currentTime = 11.5; a.play('taut', { x: 0, y: 5 }); assert.equal(creaks(n), 2);
});

test('while it is reeled in the links ratchet, quicker the less hangs loose; not else', async () => {
  const { a, C, sources, played } = await loaded();
  const clicks = (state, secs) => { const n = sources.length; for (let t = 0; t < secs; t += 1 / 60) { C.currentTime += 1 / 60; a.tick({ x: 0, y: 0, phase: 'play', ...state }); } return played(n).filter(f => f === 'rattle-mid.mp3').length; };
  clicks({}, .5); assert.equal(clicks({}, 1), 0);
  const loose = clicks({ reel: .9 }, 1), nearly = clicks({ reel: .1 }, 1);
  assert.ok(loose >= 8 && loose <= 20, `${loose}`); assert.ok(nearly > loose && nearly <= 30, `${nearly} ${loose}`);
  assert.equal(clicks({ reel: .5, phase: 'dead' }, 1), 0); assert.equal(clicks({}, 1), 0);
});
