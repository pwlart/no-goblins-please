// The sound, the lines and the music of package N3: the bell's price, the counter and the bailiff.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAudio, SILENT, ENCORE, MARCH } from '../src/audio.js';
import { TX, setLang, T } from '../src/texts.js';
import { chaseLines } from '../src/view/hints.js';
import { cues } from '../src/cues.js';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { DUE, summonBailiff } from '../src/sim/bailiff.js';

// An AudioContext that remembers what is started, when, and what each gain was last turned to.
function context() {
  const sources = [], node = () => new Proxy(function () {}, { get: (o, k) => (k in o && k !== 'name' && k !== 'length' ? o[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] = node())), apply: () => node(), set: (o, k, v) => (o[k] = v, true) });
  const C = node(); C.currentTime = 0; C.sampleRate = 8000; C.createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) });
  C.createGain = () => { const g = node(), p = node(); p.value = 0; p.setTargetAtTime = v => { p.value = v; }; g.gain = p; g.connect = to => to; return g; };
  for (const make of ['createBufferSource', 'createOscillator']) C[make] = () => { const s = node(); s.buffer = null; s.stopped = false; s.connect = to => (s.out = to); s.start = at => { s.at = at ?? C.currentTime; sources.push(s); }; s.stop = () => { s.stopped = true; }; return s; };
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

const EVENTS = [
  ['price', { credit: false }], ['price', { credit: true }], ['encore', { paid: 5 }], ['encore', { free: true }], ['encore', { gold: true }], ['encore', { free: true, fight: true }],
  ['settled', {}], ['short', {}], ...['come', 'won', 'lost', 'gone', 'back'].map(st => ['bailiff', { st }]), ['bailiff', { st: 'lost', tired: true }],
  ...['stamp', 'magnet', 'call'].map(k => ['tool', { k }]), ['slam', {}], ['dun', {}], ['seal', { n: 1, dir: 1 }],
  ...['stamp', 'magnet', 'call'].map(why => ['spoilt', { why }]), ['billhit', { hp: 2 }], ['block', {}], ['coinkick', {}],
  ...['clapper', 'bailiff', 'settled', 'shatter'].map(id => ['egg', { id }]),
  ['shatter', {}], ['bellcrash', {}], ['towncall', {}], ['soulrise', {}], ['tribute', {}], // the fifth encore (sim/shatter.js)
];

test('every event the bell and the bailiff emit is in the list', () => {
  const src = ['bill', 'bailiff', 'shatter'].map(n => readFileSync(new URL(`../src/sim/${n}.js`, import.meta.url), 'utf8')).join('');
  const types = [...src.matchAll(/emit\(G, '(\w+)'/g)].map(m => m[1]);
  assert.ok(types.length > 10);
  for (const t of types) assert.ok(EVENTS.some(e => e[0] === t), t);
});

for (const missing of [false, true]) test(`every event of N3 has a sound or a reason to be silent${missing ? ', without any file' : ''}`, async () => {
  const r = await rig(missing);
  try {
    for (const [type, ev] of EVENTS) {
      r.C.currentTime += 6; if (type === 'block') r.a.play('bailiff', { x: 340, y: 23, st: 'come' }); // iron only while he is there
      const n = r.sources.length; r.a.play(type, { x: 340, y: 23, ...ev });
      const why = SILENT[type === 'egg' ? `egg ${ev.id}` : `${type} ${ev.st}`];
      if (why) assert.equal(r.sources.length, n, `${type} ${JSON.stringify(ev)} is listed as silent`);
      else assert.ok(r.sources.length > n, `${type} ${JSON.stringify(ev)} is silent`);
      assert.deepEqual(r.played(n).filter(u => u.includes('elevenlabs') || u.endsWith('laugh.mp3')), [], type);
    }
    assert.deepEqual(r.broke(), []);
  } finally { r.done(); }
});

test('the encores: the great bell a third higher for each step of the rules; five coins for a paid one', async () => {
  const r = await rig();
  try {
    const rates = [], coins = [];
    for (let i = 0; i < 7; i++) {
      r.C.currentTime += 3; const n = r.sources.length; r.a.play('encore', { x: 0, y: 1, paid: 5, n: i % 5 }); const s = r.sources.slice(n);
      rates.push(s.find(o => o.buffer?.name?.endsWith('bell/huggingface.mp3')).playbackRate.value); coins.push(r.played(n).filter(u => u.endsWith('coin.mp3')).length);
    }
    assert.deepEqual(coins, Array(7).fill(5));
    assert.deepEqual(rates.slice(0, 5).map(v => Math.round(12 * Math.log2(v))), ENCORE.steps);
    for (let i = 1; i < 5; i++) assert.ok([3, 4].includes(ENCORE.steps[i] - ENCORE.steps[i - 1]), 'a third');
    assert.deepEqual(rates.slice(5), rates.slice(0, 2));
    const n = r.sources.length; r.a.play('encore', { x: 0, y: 1, free: true }); assert.ok(!r.played(n).some(u => u.endsWith('coin.mp3')));
  } finally { r.done(); }
});

test('the march: from the procession\'s file, one half faster, only while he fights; afterwards what played before', () => rig().then(async r => {
  try {
    const marches = () => r.sources.filter(s => s.buffer?.name?.endsWith('formation.mp3') && s.playbackRate.value === MARCH && !s.stopped);
    const main = () => r.sources.find(s => s.buffer?.name?.endsWith('cemetery.mp3')).out.gain.value;
    await r.tick(); assert.equal(marches().length, 0); assert.equal(main(), 1);
    r.a.play('bailiff', { x: 330, y: 22, st: 'come' }); await r.tick({ bailiff: 'fight' }); await r.tick({ bailiff: 'fight' });
    assert.deepEqual(r.broke(), []);
    assert.equal(marches().length, 1); assert.equal(marches()[0].out.gain.value, 1); assert.equal(main(), 0);
    await r.tick({ bailiff: 'over' }); assert.equal(marches().length, 0); assert.equal(main(), 1);
    await r.tick({ bailiff: 'fight' }); assert.equal(marches().length, 1, 'a second fight'); await r.tick(); assert.equal(marches().length, 0, 'gone without a word');
    await r.tick({ bailiff: 'fight' }); r.a.leave(); assert.equal(marches().length, 0);
    assert.deepEqual(r.broke(), []);
  } finally { r.done(); }
}));

test('every act of his is heard at its first tick', async () => {
  const G = create({ area: 'cemetery', keep: { ...newKeep(), eggs: ['toll'] } });
  Object.assign(G.p, { x: 345, y: 22.4, base: 22.4, ground: true }); summonBailiff(G); G.god = true;
  assert.equal(cues(G).bailiff, 'fight');
  const heard = new Set(), r = await rig();
  try {
    for (let i = 0; i < 4000 && heard.size < 3 && G.due; i++) {
      // the rounds one after another, without playing them
      if (G.due.act === 'rest') G.due.hp = DUE.hp - heard.size;
      step(G, {});
      for (const e of G.ev.filter(e => e.type === 'tool')) {
        assert.equal(G.due.at, 0, e.k); assert.equal(G.due.act, { stamp: 'mark', magnet: 'warm', call: 'breath' }[e.k]);
        r.C.currentTime += 5; const n = r.sources.length; r.a.play('tool', e); assert.ok(r.sources.slice(n).some(s => s.at === r.C.currentTime), e.k); heard.add(e.k);
      }
    }
    assert.equal(heard.size, 3); assert.deepEqual(r.broke(), []);
  } finally { r.done(); }
  G.due.st = 'won'; assert.equal(cues(G).bailiff, 'over'); delete G.due; assert.ok(!('bailiff' in cues(G)));
});

test('the lines and the counter\'s board, word for word', () => {
  const said = key => (Array.isArray(TX[key][0]) ? TX[key].map(l => l.join(' ')) : TX[key]);
  const WORDS = {
    price: ['Zugabe: 5 Münzen. Noch einmal läuten = einverstanden.', 'Encore: 5 coins. Ringing again = agreed.'],
    credit: ['Kein Geld? Auf Pump: noch einmal läuten. Wir kommen dann vorbei.', 'No money? On credit: ring again. We will call on you.'],
    clapper: ['Alles gefunden. Einmal gratis.', 'All found. One on the house.'],
    sign_counter: ['Läuten: 5. Hoch halten.', 'Bell toll: 5. Hold up.'],
    settled: ['Bezahlt. Quittung folgt nicht.', 'Paid. No receipt will follow.'],
    short: ['Zu wenig. Der Schalter wartet. Er hat Zeit.', 'Not enough. The counter waits. It has time.'],
    bailiff_come: ['Kuckuck. Vollziehungsbeamter. Sie sind gepfändet.', 'Cuckoo, bailiff. You are hereby seized.'],
    bailiff_lost: ['Pfand ohne Wert. Zurückgestellt.', 'Pledge worthless. Put back.'],
    bailiff_tired: ['Dienstschluss. Sie sind mir zu mühsam.', 'Closing time. You are too much work.'],
    bailiff_won: ['Forderung erloschen. Kuckuck auch.', 'Claim void. So is Cuckoo.'],
    hint_stamp: ['Er hängt an seinem Stempel.', 'He is attached to his stamp.'],
    hint_magnet: ['Er nimmt alles, was aus Metall ist.', 'He takes anything made of metal.'],
    hint_call: ['Beim Luftholen hört er schlecht.', 'He hears badly while drawing breath.'],
  };
  for (const [key, words] of Object.entries(WORDS)) { assert.deepEqual(said(key), words, key); for (const de of [true, false]) { setLang(de); assert.ok(T(key).length, key); } }
  setLang(true);
  for (const lines of TX.sign_counter) for (const line of lines) assert.ok(line.length <= 14, line); // a board twice as wide as high holds that
});

test('each line at its event; the question as long as it stands', () => {
  const lines = chaseLines(), G = { L: { id: 'cemetery' }, phase: 'play', p: { dead: 0 }, s: {}, ev: [], t: 0, solids: [] };
  const say = (...ev) => { G.ev = ev; return lines(G)?.key ?? null; };
  assert.equal(say(), null);
  G.tab = { credit: false }; assert.deepEqual([say({ type: 'price', credit: false }), say(), say()], ['price', 'price', 'price']);
  G.tab = { credit: true }; assert.equal(say(), 'credit'); delete G.tab; assert.equal(say(), null);
  assert.equal(say({ type: 'encore', paid: 5 }), null); assert.equal(say({ type: 'encore', gold: true }), 'clapper');
  assert.equal(say({ type: 'settled' }), 'settled'); assert.equal(say({ type: 'short' }), 'short');
  assert.deepEqual(['come', 'won', 'gone'].map(st => say({ type: 'bailiff', st })), ['bailiff_come', 'bailiff_won', null]);
  assert.equal(say({ type: 'bailiff', st: 'lost', tired: true }), 'bailiff_tired');
});

test('after the third defeat, and not before, one sentence about the round it was lost in', () => {
  const lines = chaseLines(), G = { L: { id: 'cemetery' }, phase: 'play', p: { dead: 0 }, s: {}, ev: [], t: 0, solids: [] };
  const lose = hp => {
    G.due = { hp }; G.ev = [{ type: 'bailiff', st: 'lost' }]; assert.equal(lines(G).key, 'bailiff_lost');
    delete G.due; G.ev = [{ type: 'bailiff', st: 'back' }]; const l = lines(G); if (l) assert.ok(l.wait, 'after the other line'); return l?.key ?? null;
  };
  assert.deepEqual([3, 2, 1, 3, 2].map(lose), [null, null, 'hint_call', 'hint_stamp', 'hint_magnet']);
  const keep = JSON.stringify(newKeep()); assert.ok(!/lost|defeat/.test(keep), 'never saved');
  G.L = { id: 'cemetery' }; const other = { ...G }; other.ev = [{ type: 'bailiff', st: 'back' }]; assert.equal(lines(other), null, 'a new game counts anew');
});
