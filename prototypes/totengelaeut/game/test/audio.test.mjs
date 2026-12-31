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

test('force, pull and settle each have a sound, clink and taut have none', async () => {
  const { a, C, sources } = await loaded(); C.currentTime = 10;
  const heard = (type, id) => { const n = sources.length; C.currentTime += 3; a.play(type, { x: 0, y: 5, id }); return sources.length - n; };
  for (const id of ['step', 'arm', 'wall']) { for (const type of ['force', 'pull', 'settle']) assert.ok(heard(type, id) > 0, `${type} ${id}`); for (const type of ['clink', 'taut']) assert.equal(heard(type, id), 0, `${type} ${id}`); }
});

test('the low note of the pull follows the wind-up: it swells, and breaks off with it, with him, on leaving and behind the title', () => {
  const { C } = context(), made = [];
  C.createOscillator = () => { const o = { started: false, stopped: false, connect: to => to, start() { o.started = true; }, stop() { o.stopped = true; }, frequency: { value: 440, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } }; made.push(o); return o; };
  const a = createAudio({ base: 'assets/audio', context: C }), warn = console.warn; console.warn = () => {}; a.start(); console.warn = warn;
  const low = () => made.filter(o => o.started && !o.stopped && o.frequency.value === 55).length;
  const tick = (force, more) => { C.currentTime += .02; a.tick({ x: 0, y: 0, phase: 'play', force, ...more }); };
  tick(null); assert.equal(low(), 0);
  tick(0); assert.equal(low(), 1, 'it begins with the wind-up'); const n = made.length; tick(.3); tick(.7); assert.equal(made.length, n, 'one note, that swells');
  tick(null); assert.equal(low(), 0, 'broken off');
  for (const [what, end] of [['a death', () => tick(.4, { phase: 'dead' })], ['the title', () => tick(.4, { title: true })], ['leaving', () => a.leave()]]) { tick(.2); assert.equal(low(), 1, what); end(); assert.equal(low(), 0, what); }
});
