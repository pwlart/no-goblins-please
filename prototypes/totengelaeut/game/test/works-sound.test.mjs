import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createAudio } from '../src/audio.js';
import { worksCues } from '../src/cues.js';
import { kitOf } from '../src/areas.js';
import { create, step } from '../src/sim/sim.js';
import { bot } from '../src/sim/bot.js';
import { newKeep } from '../src/sim/keep.js';
import { chaseLines, lessons } from '../src/view/hints.js';
import { HEN, createHud } from '../src/hud.js';
import { secrets } from '../src/sim/collect.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { TX } from '../src/texts.js';

// An AudioContext that remembers what is started and what each gain is being turned to.
function context() {
  const sources = [], node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = node())), apply: () => node(), set: (o, k, v) => (o[k] = v, true) });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  C.createGain = () => { const g = node(); g.connect = to => to; g.gain = node(); g.gain.value = 0; g.gain.setTargetAtTime = v => { g.gain.value = v; }; return g; };
  C.createBufferSource = () => { const n = node(); n.connect = to => (n.out = to); n.start = () => sources.push(n); n.stop = () => { n.stopped = true; }; n.stopped = false; return n; };
  C.decodeAudioData = async url => ({ name: url, duration: 200 });
  const named = name => sources.filter(s => s.buffer?.name?.endsWith('/' + name + '.mp3') && !s.stopped);
  return { C, sources, named, level: name => named(name)[0]?.out.gain.value ?? null };
}
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };
const fetched = [];
async function play(gone, run) {
  const real = globalThis.fetch, warn = console.warn; fetched.length = 0;
  globalThis.fetch = async url => (fetched.push(url), { ok: !gone.some(g => url.endsWith(g)), status: 404, arrayBuffer: async () => url }); console.warn = () => {};
  try { const c = context(), a = createAudio({ base: 'a', context: c.C }); a.start(); await settle(); const tick = async (s = {}) => { a.tick({ x: 0, y: 0, phase: 'play', ...s }); await settle(); a.tick({ x: 0, y: 0, phase: 'play', ...s }); }; await run(tick, c, a); }
  finally { globalThis.fetch = real; console.warn = warn; }
}
const WORKS_FILE = /werke|jagd|belt-roller|brush-|key-wind|wheel-|squeak-|press-|gulp|ghost-|nib-|gate-|hooks-lower|polisher-break/;

test('the works files are fetched on entering the works, not before, and every one of them is there', () => play([], async (tick) => {
  await tick({ track: 'music' });
  assert.equal(fetched.filter(u => WORKS_FILE.test(u)).length, 0);
  await tick({ track: 'werke' });
  const got = fetched.filter(u => WORKS_FILE.test(u));
  assert.equal(got.length, 27);
  for (const u of got) assert.ok(existsSync(new URL('../assets/audio/' + u.slice(2), import.meta.url)), u);
  assert.equal(fetched.filter(u => /daecher|splint|nail-/.test(u)).length, 0, 'nothing of the quarter comes along');
}));

test('the works play their own track, the chase its own from the top, and without the files the old ones stand in', async () => {
  await play([], async (tick, c) => {
    await tick({ track: 'werke' });
    assert.deepEqual(['cemetery', 'werke', 'jagd', 'formation'].map(n => c.level(n)), [0, 1, 0, 0]);
    await tick({ track: 'werke', danger: 1 });
    assert.ok(c.level('werke') < .01 && c.level('formation') > .9, 'the Buffing Line brings the danger layer');
    await tick({ track: 'jagd', danger: 1 });
    assert.deepEqual(['cemetery', 'werke', 'jagd', 'formation'].map(n => c.level(n)), [0, 0, 1, 0]);
    const s = c.named('jagd').at(-1); assert.ok(Math.abs(s.loopEnd - s.loopStart - 61.578938) < 1e-9);
    await tick({ track: 'werke' });
    assert.equal(c.level('werke'), 1);
  });
  await play(['werke.mp3', 'jagd.mp3'], async (tick, c) => {
    await tick({ track: 'werke' }); assert.equal(c.level('cemetery'), 1);
    await tick({ track: 'jagd' }); assert.equal(c.level('formation'), 1);
  });
});

test('belts and brushes loop as loud as they are near; wheels, pauses and gates are heard where the state changes', () => play([], async (tick, c) => {
  const count = n => c.sources.filter(s => s.buffer?.name?.endsWith(`/${n}.mp3`)).length;
  await tick({ track: 'werke' });
  await tick({ track: 'werke', belt: 1, spin: .5, wheel: { st: 'rest', x: 0, y: 0 }, gates: [{ x: 5, shut: false }], winds: [] });
  assert.ok(c.level('belt-roller') > .3 && c.level('brush-spin') > .2);
  const loop = c.named('belt-roller')[0]; assert.equal(loop.loopEnd - loop.loopStart, 3);
  for (const st of ['groan', 'turn', 'rest']) await tick({ track: 'werke', wheel: { st, x: 0, y: 0 }, gates: [{ x: 5, shut: st !== 'rest' }], spins: st === 'groan' ? [0] : [], winds: st === 'groan' ? [] : [{ i: 0, x: 1, y: 1 }] });
  assert.deepEqual(['wheel-groan', 'wheel-turn', 'wheel-stop', 'brush-rundown', 'key-wind', 'gate-fall', 'gate-rise'].map(count), [1, 1, 1, 1, 1, 1, 1]);
  assert.equal(c.level('belt-roller'), 0, 'no belt near any more');
}));

test('no run-down and key without a spin before; in the Buffing Line a brush that only comes down winds in silence', () => play([], async (tick, c) => {
  const count = () => ['brush-rundown', 'key-wind'].map(n => c.sources.filter(s => s.buffer?.name?.endsWith(`/${n}.mp3`)).length), winds = [{ i: 0, x: 1, y: 1 }, { i: 1, x: 2, y: 1 }];
  await tick({ track: 'werke' }); await tick({ track: 'werke', spins: [], winds });
  assert.deepEqual(count(), [0, 0]);
  await tick({ track: 'werke', spins: [1], winds: [winds[0]] }); await tick({ track: 'werke', spins: [], winds });
  assert.deepEqual(count(), [1, 1], 'the one that spun');
}));

test('the title and death are silent for belts and brushes; the chase music starts from the top each time; leaving forgets gates and wheel', () => play([], async (tick, c, a) => {
  const near = { track: 'werke', belt: 1, spin: 1 };
  await tick(near); assert.ok(c.level('belt-roller') > 0 && c.level('brush-spin') > 0);
  await tick({ ...near, title: true });
  assert.deepEqual([c.level('belt-roller'), c.level('brush-spin')], [0, 0]);
  const G = create({ area: 'works', keep: { ...newKeep(), area: 'works', chain: true } }); step(G, {});
  Object.assign(G.p, { x: 22, y: 0, dead: 0 }); assert.ok(worksCues(G).belt > .5);
  G.p.dead = 1; assert.deepEqual(worksCues(G), { choir: 0, knell: 0, hush: 0 });
  G.p.dead = 0; G.phase = 'end'; assert.deepEqual(worksCues(G), { choir: 0, knell: 0, hush: 0 });
  await tick({ track: 'jagd' }); const first = c.named('jagd').at(-1);
  await tick({ track: 'werke' }); await tick({ track: 'jagd' });
  assert.ok(first.stopped && c.named('jagd').at(-1) !== first);
  const gates = n => c.sources.filter(s => s.buffer?.name?.endsWith(`/${n}.mp3`)).length;
  await tick({ track: 'werke', gates: [{ x: 5, shut: false }], wheel: { st: 'rest', x: 0, y: 0 } }); a.leave(); await tick({ track: 'werke', gates: [{ x: 5, shut: true }], wheel: { st: 'turn', x: 0, y: 0 } });
  assert.deepEqual([gates('gate-fall'), gates('wheel-turn')], [0, 0]);
}));

test('without their files the two loops take an older rattle', () => play(['belt-roller.mp3', 'brush-spin.mp3'], async (tick, c) => {
  await tick({ track: 'werke' }); await tick({ track: 'werke', belt: 1, spin: 1 });
  assert.ok(c.named('rattle-soft').some(s => s.loop && s.out.gain.value > 0) && c.named('rattle-hard').some(s => s.loop && s.out.gain.value > 0));
}));

test('what the rules report in the works has its sound; the line comes down on hooks, without coffins', () => play([], async (tick, c, a) => {
  await tick({ track: 'werke' });
  const made = (type, ev) => { const n = c.sources.length; a.play(type, { x: 0, y: 0, ...ev }); return c.sources.slice(n).map(s => s.buffer?.name?.replace(/.*\/|\.mp3$/g, '')).filter(Boolean); };
  assert.deepEqual(made('formation', { st: 'enter', who: 'buffing' }), ['hooks-lower']);
  assert.deepEqual(made('formation', { st: 'fight', who: 'buffing' }), []);
  // Coffin and laugh have no file: they are synthesised, so new noise sources without a file name have to start.
  const synth = (type, ev) => { const n = c.sources.length; a.play(type, { x: 0, y: 0, ...ev }); const now = c.sources.slice(n); assert.deepEqual(now.filter(s => s.buffer?.name), [], `${type}: no file`); return now.length; };
  assert.ok(synth('formation', { st: 'enter' }) >= 2, 'two coffins'); assert.ok(synth('laugh', {}) > 0, 'laugh');
  for (const [type, ev, want] of [['rev', {}, 'brush-sign'], ['brush', { spin: true }, 'brush-back'], ['press', {}, 'press-hiss'], ['stamp', {}, 'press-stamp'], ['gulp', {}, 'gulp'], ['spook', {}, 'ghost-wail'], ['steal', { r: 1 }, 'nib-giggle'], ['steal', { r: 3 }, 'ghost-laugh'], ['snigger', {}, 'nib-snigger'], ['gate', { open: false }, 'gate-fall'], ['gate', { open: true }, 'gate-rise'], ['kill', { k: 'polisher' }, 'polisher-break']])
    assert.deepEqual(made(type, ev), [want], type);
  for (const type of ['hen', 'squeak']) assert.match(made(type, {})[0], /^squeak-[1-5]$/);
}));

// The bot through the whole works, the cues beside it.
function walk(see) {
  const G = create({ area: 'works', seed: 1, keep: { ...newKeep(), area: 'works', chain: true } });
  for (let n = 0; n < 60 * 300 && G.phase !== 'end'; n++) { step(G, bot(G)); see(G); }
  assert.equal(G.phase, 'end');
  return G;
}

test('on the way through the works every cue comes up, and the chase lines come in order', () => {
  const wheel = new Set(), seen = { belt: 0, spin: 0, winds: 0, gates: 0 }, lines = [], says = chaseLines();
  walk(G => {
    const c = worksCues(G);
    if (c.belt > .9) seen.belt++; if (c.spin > .5) seen.spin++; if (c.winds?.length) seen.winds++; if (c.gates?.some(g => g.shut)) seen.gates++;
    if (c.wheel) wheel.add(c.wheel.st);
    const line = says(G); if (line) { lines.push(line.key); assert.ok(TX[line.key], line.key); }
  });
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 10, `${k}: ${v}`);
  assert.deepEqual([...wheel].sort(), ['groan', 'rest', 'turn']);
  assert.deepEqual(lines.filter(k => k !== 'occupied' && k !== 'pressed' && k !== 'nibHelps'), ['henFound', 'nib1', 'nib2', 'nib3', 'headBack']);
  assert.equal(kitOf('works').music, 'werke');
});

test('a chase taken up from a save says its round, though the theft itself is never seen; a slip repeats the first at most every 8 s', () => {
  const G = create({ area: 'works', check: LEVELS.works.CHECK.findIndex(c => c.chase === 2), keep: { ...newKeep(), area: 'works', chain: true } }), says = chaseLines();
  assert.equal(says(G)?.key, 'nib2'); assert.equal(says(G), null);
  const H = create({ area: 'works', check: LEVELS.works.CHECK.findIndex(c => c.chase === 1), keep: { ...newKeep(), area: 'works', chain: true } }), first = chaseLines(), at = t => { H.t = t; H.ev = [{ type: 'slip' }]; return first(H)?.key ?? null; };
  H.ev = []; assert.equal(first(H)?.key, 'nib1');
  assert.deepEqual([at(3), at(9), at(12), at(18)], [null, 'nib1', null, 'nib1']);
  for (const r of [2, 3]) { // the other two once, however often the round is started again
    const K = create({ area: 'works', check: LEVELS.works.CHECK.findIndex(c => c.chase === r), keep: { ...newKeep(), area: 'works', chain: true } }), line = chaseLines();
    assert.equal(line(K)?.key, `nib${r}`); K.chase = { ...K.chase }; K.ev = []; assert.equal(line(K), null);
  }
});

test('the secrets of the works are counted from its level lists', () => {
  const L = LEVELS.works, keep = newKeep();
  assert.deepEqual(secrets(keep, L), { found: 0, of: L.EGGS.length + L.GOODS.length });
  keep.eggs.push(L.EGGS[0].id); keep.given.push('hobnails');
  assert.equal(secrets(keep, L).found, 2);
});

test('the bite hint comes at the rings of the wheels too; the hobnails have their icon and the end card its chicken', () => {
  const G = create({ area: 'works', check: LEVELS.works.CHECK.findIndex(c => c.name === 'rosette'), keep: { ...newKeep(), area: 'works', chain: true } }), lesson = lessons();
  step(G, {}); const r = G.rings.find(o => o.wheel);
  Object.assign(G.p, { x: r.x - 3, y: r.y - 5, dead: 0 }); G.phase = 'play';
  let key = null; for (let i = 0; i < 300 && !key; i++) key = lesson(G);
  assert.equal(key, 'biteHint');
  const el = { innerHTML: '', classList: { toggle() {}, remove() {} }, get firstChild() { return el.innerHTML || null; } }, hud = createHud(el);
  hud.reset(G); G.keep.goods = ['hobnails']; hud.look(G);
  assert.match(el.innerHTML, /<svg/); assert.doesNotMatch(el.innerHTML, /undefined/); assert.match(HEN, /<svg/);
});
