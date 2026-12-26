import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio.js';

const fetched = [];
// An AudioContext that remembers what each looped file is plugged into and what that is being turned to.
function context() {
  const sources = [], node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = node())), apply: () => node(), set: (o, k, v) => (o[k] = v, true) });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  C.createGain = () => { const g = node(); g.connect = to => to; g.gain = node(); g.gain.value = 0; g.gain.setTargetAtTime = v => { g.gain.value = v; }; return g; };
  C.createBufferSource = () => { const n = node(); n.connect = to => (n.out = to); n.start = () => sources.push(n); n.stop = () => { n.stopped = true; }; n.stopped = false; return n; };
  C.decodeAudioData = async url => ({ name: url, duration: 200 });
  const level = name => { const s = sources.filter(s => s.buffer?.name?.endsWith('/' + name + '.mp3') && !s.stopped); assert.ok(s.length <= 1, name + ' plays twice'); return s[0] ? s[0].out.gain.value : null; };
  return { C, level, sources };
}
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };
async function play(gone, run) {
  const real = globalThis.fetch, warn = console.warn;
  globalThis.fetch = async url => (fetched.push(url), { ok: !gone.some(g => url.endsWith(g)), status: 404, arrayBuffer: async () => url }); console.warn = () => {};
  try { const c = context(), a = createAudio({ base: 'a', context: c.C }); a.start(); await settle(); const tick = async (s = {}) => { a.tick({ x: 0, phase: 'play', ...s }); await settle(); a.tick({ x: 0, phase: 'play', ...s }); }; await run(tick, c, a); }
  finally { globalThis.fetch = real; console.warn = warn; }
}
const levels = c => ['cemetery', 'daecher', 'splint', 'formation'].map(n => c.level(n));

test('each area plays its own track and the boss his, one at a time', () => play([], async (tick, c) => {
  await tick({ track: 'music' });
  assert.deepEqual(levels(c), [1, null, null, 0], 'the cemetery fetches no track of another area');
  await tick({ track: 'daecher' });
  assert.deepEqual(levels(c), [0, 1, 0, 0]);
  const before = c.sources.length;
  await tick({ track: 'splint' });
  assert.deepEqual(levels(c), [0, 0, 1, 0]);
  assert.equal(c.sources.length, before + 1, 'his track starts from the top, once');
  const s = c.sources.at(-1); assert.ok(Math.abs(s.loopEnd - s.loopStart - 73.851833) < 1e-9);
  await tick({ track: 'daecher' });
  assert.deepEqual(levels(c), [0, 1, 0, 0]);
}));

test('a missing track is stood in for, never silence', async () => {
  await play(['daecher.mp3'], async (tick, c) => { await tick({ track: 'daecher' }); assert.equal(c.level('cemetery'), 1); });
  await play(['splint.mp3'], async (tick, c) => { await tick({ track: 'splint' }); assert.equal(c.level('formation'), 1); });
});

test('what only the quarter plays is fetched on entering it, and only its graves hum', () => play([], async (tick, c, a) => {
  const quarter = () => fetched.filter(u => /nail-|till-bell|hm\.mp3|cloth-whip|awning|door-flap|hatch|daecher|splint/.test(u)).length, plea = id => { const n = c.sources.length; a.play('plea', { x: 0, y: 0, id }); return c.sources.length - n; };
  fetched.length = 0; await tick({ track: 'music' });
  assert.equal(quarter(), 0);
  await tick({ track: 'daecher' });
  assert.equal(quarter(), 12);
  assert.deepEqual([plea('dentures'), plea('eye'), plea('shoe'), plea('peg'), plea('horseshoe')], [0, 0, 0, 1, 1]);
}));
