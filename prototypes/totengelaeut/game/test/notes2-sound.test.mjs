// The sound, the boards and the lines of the secrets of N2: roofs, office, cabin, stone figure, last window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, SILENT, major } from '../src/audio.js';
import { TX, setLang, T, forTouch } from '../src/texts.js';
import { chaseLines } from '../src/view/hints.js';
import { SECRET_SIGNS, LETTERS } from '../src/view/signs.js';
import { cues } from '../src/cues.js';
import { CLOSE_AT } from '../src/view/blinds.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { staff } from '../src/sim/levels/secrets.js';

// An AudioContext that remembers what is started.
function context() {
  const sources = [], node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = node())), apply: () => node() });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  for (const make of ['createBufferSource', 'createOscillator']) C[make] = () => { const s = node(); s.buffer = null; s.start = () => sources.push(s); return s; };
  C.decodeAudioData = async url => ({ name: url, duration: 200 });
  return { C, sources };
}
async function rig(missing = false) {
  const c = context(), warned = [], real = globalThis.fetch, warn = console.warn;
  globalThis.fetch = async url => ({ ok: !missing, status: 404, arrayBuffer: async () => url }); console.warn = m => warned.push(String(m));
  const a = createAudio({ base: 'a', context: c.C }), settle = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };
  a.start(); await settle();
  const tick = async (s = {}) => { c.C.currentTime += .3; a.tick({ x: 0, y: 0, phase: 'play', ...s }); await settle(); };
  const played = n => c.sources.slice(n).map(s => s.buffer?.name).filter(Boolean);
  const done = () => { globalThis.fetch = real; console.warn = warn; };
  return { ...c, a, tick, played, done, broke: () => warned.filter(m => !m.startsWith('audio: missing')) };
}

// Every event of report-1a and report-1b.
const EVENTS = [
  ['turn', { n: 1 }], ['turn', { n: 2 }], ['inside', { in: true }], ['inside', { in: false }], ['basket', { from: 0 }], ['basket', { given: true }],
  ['shroud', { n: 1 }], ['tile', {}], ['crunch', {}], ['wage', { t: 60, falls: 0 }], ['gilded', {}], ...['taken', 'duck', 'slipped', 'flung', 'back'].map(st => ['cloak', { st }]),
  ['boarded', {}], ['landed', { n: 'rowed' }], ['peep', {}], ['egg', { id: 'boards' }], ['egg', { id: 'blinds' }],
  ...['office', 'roofer', 'rowed', 'rowed2', 'ticket'].map(id => ['egg', { id }]),
];
for (const missing of [false, true]) test(`every event of N2 has a sound or a reason to be silent${missing ? ', without any file' : ''}`, async () => {
  const r = await rig(missing);
  try {
    for (const [type, ev] of EVENTS) {
      r.C.currentTime += 3; const n = r.sources.length; r.a.play(type, { x: 0, y: 1, ...ev });
      const why = type === 'egg' && SILENT[`egg ${ev.id}`];
      if (why) assert.equal(r.sources.length, n, `${ev.id} is listed as silent`);
      else assert.ok(r.sources.length > n, `${type} ${JSON.stringify(ev)} is silent`);
      assert.deepEqual(r.played(n).filter(u => u.includes('elevenlabs') || u.endsWith('laugh.mp3')), [], type);
    }
    assert.deepEqual(r.broke(), []);
  } finally { r.done(); }
});

const LASTING = [{ aloft: 1 }, { row: .7 }, { row: 1.6 }, { row: 2.7 }, { strut: 1, strutX: 0 }, { strut: 2, strutX: 0 }, { shut: 0 }, { shut: 4 }];
test('wind, tune, oar, strut and blinds sound while they last; none of it with the sound off or behind the title', async () => {
  const r = await rig();
  try {
    let n = r.sources.length; for (const s of LASTING) await r.tick(s); await r.tick({ aloft: 1 });
    assert.ok(r.sources.length > n + 20); assert.ok(r.played(n).some(u => u.endsWith('snort.mp3'))); assert.deepEqual(r.played(n).filter(u => u.includes('elevenlabs')), []);
    await r.tick();
    for (const off of ['title', 'muted']) {
      if (off === 'muted') r.a.mute();
      n = r.sources.length; for (const s of LASTING) await r.tick({ ...s, title: off === 'title' }); for (const [type, ev] of off === 'muted' ? EVENTS : []) r.a.play(type, ev);
      assert.equal(r.sources.length, n, off);
    }
    assert.deepEqual(r.broke(), []);
  } finally { r.done(); }
});

test('the blinds that are shut when first heard of make no noise', async () => {
  const r = await rig();
  try { const n = r.sources.length; await r.tick({ shut: 7 }); await r.tick({ shut: 7 }); assert.equal(r.sources.length, n); await r.tick({ shut: 8 }); assert.ok(r.sources.length > n); } finally { r.done(); }
});

test('the roofs\' tune is in the major', () => {
  for (let m = 55; m <= 84; m++) assert.ok([2, 4, 6, 7, 9, 11, 1].includes(major(m) % 12), `${m}`); // D major
});

test('cues tell what lasts, and nothing of it from a save', () => {
  const G = create({ area: 'cemetery', keep: { ...newKeep(), chain: true, eggs: ['boards', 'office', 'roofer', 'rowed', 'rowed2', 'ticket', 'blinds'] } });
  const mine = c => ['aloft', 'row', 'strut', 'shut'].filter(k => k in c), mineEv = new Set(EVENTS.map(([t]) => t));
  for (let i = 0; i < 600; i++) { step(G, {}); assert.deepEqual(mine(cues(G)), []); assert.deepEqual(G.ev.filter(e => mineEv.has(e.type)), []); }
  G.half = { roof: {}, cloak: { st: 'taken', ground: true, vx: 3, run: 4, x: 180 } };
  assert.deepEqual(mine(cues(G)), ['aloft', 'strut']);
  delete G.half; const l = G.lifts.find(o => o.ride), count = y => { l.y1 = y; return cues(G).shut; };
  assert.equal(count(l.low), undefined); assert.equal(count(CLOSE_AT[0] - .1), 0); assert.equal(count(CLOSE_AT[2] + .8), 8, 'the hanging one is left out');
});

test('the boards and lines, word for word, and each board fits', () => {
  const said = key => (Array.isArray(TX[key][0]) ? TX[key].map(l => l.join(' ')) : TX[key]);
  const WORDS = {
    sign_basket: ['Dachdecker gesucht. Kopf mitbringen.', 'Roofer wanted. Bring your head.'],
    sign_tiles: ['Ziegel tragen bis 9 Kilo. Kopf wiegt extra.', 'Tiles bear 20 pounds. Heads are extra.'],
    sign_door: ['Personaleingang. Kopf einziehen.', 'Staff entrance. Mind your head.'],
    sign_cabin: ['Dienstkleidung. Träger verstorben.', 'Uniform. Wearer deceased.'],
    sign_file: ['Akte K. 206 Teile, davon 205 anwesend.', 'File K. 206 parts, 205 present.'],
    sign_blinds: ['Auch Sie werden einmal Ruhe wünschen.', 'You too will want some quiet one day.'],
    basketDown: ['Runter halten: Korb.', 'Hold down: basket.'], noEars: ['Schwindelfrei. Mangels Ohren.', 'No vertigo. No ears.'],
    ferry1: ['Zu leicht. Bitte aussteigen.', 'Too light. Please get off.'], ferry2: ['Schon wieder Sie.', 'You again.'], ferry3: ['Na gut. Einfache Fahrt.', 'Very well. One way.'],
    staffOnly: ['Nur für Personal.', 'Staff only.'], cloakMine: ['Steht mir besser.', 'Looks better on me.'],
    sign_privy: ['Besetzt', 'Occupied'], cloakroom: ['Garderobe. Bitte nichts liegen lassen.', 'Cloakroom. Please leave nothing lying about.'],
    closetBusy: ['Besetzt!', 'Occupied!'], hushMoney: ['Schweigegeld. Wir haben uns nie gesehen.', 'Hush money. We never met.'],
  };
  for (const [key, words] of Object.entries(WORDS)) assert.deepEqual(said(key), words, key);
  const boards = [...LETTERS, ...SECRET_SIGNS.filter(s => s[0] === 'sign_blinds').map(s => [s[0], s[2]])];
  assert.deepEqual(boards.map(b => b[0]), ['sign_basket', 'sign_tiles', 'sign_door', 'sign_cabin', 'sign_file', 'sign_privy', 'sign_blinds']);
  // paintBoard shrinks a line to its board; about half the height a letter must stay: at most 3.6 letters to a height of width
  for (const [key, aspect] of boards) for (const lines of TX[key]) for (const line of lines) assert.ok(line.length <= aspect * 7, `${key}: ${line}`);
  assert.ok(!SECRET_SIGNS.some(s => LETTERS.some(l => l[0] === s[0])), 'no second board');
  setLang(true); assert.equal(forTouch(T('basketDown')), '▼ halten: Korb.');
});

// A game as far as the lines need it.
const game = () => ({ L: { id: 'cemetery', OFFICE: staff.OFFICE }, phase: 'play', p: { dead: 0 }, s: { r: .28, low: false }, ev: [], t: 0, half: undefined,
  solids: [{ x0: 104, x1: 111, y0: 53, y1: 60 }, { x0: 111, x1: 113, y0: 59.7, y1: 60, tile: true }, { x0: 118, x1: 120.5, y0: 53, y1: 60 }] });

test('the hint about down comes at the third fall from the same chimney, never before', () => {
  const lines = chaseLines(), G = game(), fall = x => { G.ev = [{ type: 'shroud', x, y: 60 }]; return lines(G)?.key ?? null; };
  assert.deepEqual([105, 119, 110, 119, 108].map(fall), [null, null, null, null, 'basketDown']);
  assert.deepEqual([119, 106, 107, 108].map(fall), ['basketDown', null, null, 'basketDown']);
  const other = game(); other.ev = [{ type: 'shroud', x: 105, y: 60 }]; assert.equal(lines(other), null, 'a new game counts anew');
});

test('a throw at the door that is not low is answered; a low one never', () => {
  const lines = chaseLines(), G = game(), F = staff.OFFICE, at = (low, y = F.y + 1.3, x = F.x - G.s.r) => { G.s.low = low; G.ev = [{ type: 'knock', x, y }]; return lines(G)?.key ?? null; };
  assert.equal(at(true, F.y + .3), null); assert.equal(at(false), 'staffOnly');
  assert.equal(at(false, F.y + 6), null, 'above the door'); assert.equal(at(false, F.y + 1.3, F.x - 3), null, 'another wall');
  G.half = { turn: {} }; assert.equal(at(false), null);
});

test('the ferry\'s three lines, the cloak and the roofer', () => {
  const lines = chaseLines(), G = game(), say = e => { G.ev = [e]; return lines(G)?.key ?? null; };
  assert.deepEqual(['rowed', 'rowed2', 'ticket', 'again'].map(n => say({ type: 'landed', n })), ['ferry1', 'ferry2', 'ferry3', null]);
  assert.equal(say({ type: 'cloak', st: 'taken' }), 'cloakMine'); assert.equal(say({ type: 'cloak', st: 'back' }), null);
  assert.equal(say({ type: 'egg', id: 'roofer' }), 'noEars');
});
