// The quiet hints: what the chain and the coffin post want and nothing else teaches, and the bell's while it still hangs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, DT } from '../src/sim/sim.js';
import { newKeep, trialKeep } from '../src/sim/keep.js';
import { grip } from '../src/sim/grip.js';
import { quiet, lessons, riddles } from '../src/view/hints.js';
import { at as atPlace } from './below-play.mjs';
import { T, setLang, forTouch } from '../src/texts.js';

const L = LEVELS.cemetery, { CHECK } = L, at = name => CHECK.findIndex(c => c.name === name);
const HALL = L.RINGS.find(o => o.id === 'hall'), POST = L.POSTS.find(o => o.id === 'vault');
const IDLE = { l: false, r: false, u: false, d: false, jump: false, throw: false };
function setup(x, y = -24, { chain = true, check = at('chain'), eggs = ['toll'] } = {}) {
  const G = create({ check, keep: { ...newKeep(), chain, eggs } });
  G.en = []; Object.assign(G.p, { x, y, base: y, build: 0, inv: 99 }); Object.assign(G.s, { x, y: y + 1.3 });
  return G;
}
// Plays secs and returns for how long, and which, hint was due: [first second it showed, key] or null, and the key at the end.
function watch(lesson, G, secs, inp = {}) {
  let first = null, key = null;
  for (let n = 0; n < Math.round(secs / DT); n++) { step(G, { ...IDLE, ...inp }); G.en.length = 0; key = lesson(G); if (key && !first) first = [(n + 1) * DT, key]; }
  return { first, key };
}
function hung(len = 2.5) {
  const G = setup(HALL.x);
  Object.assign(G.p, { x: HALL.x, y: HALL.y - len - 1.3, ground: false, coyote: 0, hang: true, tHeld: true });
  Object.assign(G.s, { st: 'bite', ring: HALL, x: HALL.x, y: HALL.y, len, held: true, fresh: true, free: false, rise: 0, top: 0 });
  return G;
}

test('at the first ring with the chain he is told to send his head to it, after a moment, until he has bitten', () => {
  const lesson = lessons(), G = setup(HALL.x - 3);
  let r = watch(lesson, G, 6);
  assert.equal(r.first[1], 'biteHint'); assert.ok(r.first[0] > 1.5 && r.first[0] < 3, `${r.first[0]}`); assert.equal(r.key, 'biteHint', 'and it stays');
  watch(lesson, G, 1.5, { throw: true, u: true }); assert.equal(G.s.st, 'bite', 'the throw bites');
  r = watch(lesson, G, .2, { throw: true }); assert.notEqual(r.key, 'biteHint');
  assert.equal(watch(lesson, setup(HALL.x - 3), 6).first, null, 'never again, in another run either');
});

test('who bites by himself is never told, and without the chain nobody is', () => {
  const lesson = lessons(), G = setup(HALL.x - 3);
  assert.equal(watch(lesson, G, 1).first, null);
  watch(lesson, G, 1.5, { throw: true, u: true }); assert.equal(G.s.st, 'bite');
  watch(lesson, G, 2); assert.equal(watch(lesson, setup(HALL.x - 3), 6).first, null);
  assert.equal(watch(lessons(), setup(HALL.x - 3, -24, { chain: false }), 6).first, null);
});

test('the first time he hangs he is told that Up climbs, until he climbs', () => {
  const lesson = lessons(), G = hung();
  let r = watch(lesson, G, 5, { throw: true });
  assert.equal(r.first[1], 'climbHint'); assert.ok(r.first[0] > 1.5 && r.first[0] < 3, `${r.first[0]}`); assert.equal(r.key, 'climbHint');
  r = watch(lesson, G, 1, { throw: true, u: true }); assert.equal(r.key, null);
  assert.equal(watch(lesson, hung(), 6, { throw: true }).first, null);
  const own = lessons(); watch(own, hung(), 1, { throw: true, u: true });
  assert.equal(watch(own, hung(), 6, { throw: true }).first, null, 'who climbs at once is never told');
  const down = lessons(); watch(down, hung(), 1, { throw: true, d: true });
  assert.equal(watch(down, hung(), 6, { throw: true }).first[1], 'climbHint', 'letting out chain is not climbing');
});

test('at the post in the vault he is told to hold Up, until he has posted himself', () => {
  const lesson = lessons(), G = setup(POST.x, POST.y);
  let r = watch(lesson, G, 4);
  assert.equal(r.first[1], 'postHint'); assert.ok(r.first[0] > 1 && r.first[0] < 2.5, `${r.first[0]}`); assert.equal(r.key, 'postHint');
  r = watch(lesson, G, 1.5, { u: true }); assert.ok(G.p.x < 100, 'gone to the start'); assert.equal(r.key, null);
  assert.equal(watch(lesson, setup(POST.x, POST.y), 6).first, null);
});

test('a save from beyond all this is told none of it', () => {
  assert.equal(watch(lessons(), setup(POST.x, POST.y, { eggs: ['toll', 'post'] }), 6).first, null, 'he has posted before');
  assert.equal(watch(lessons(), setup(HALL.x - 3, -24, { check: at('tower'), eggs: ['toll', 'post'] }), 6).first, null);
  assert.equal(watch(lessons(), setup(HALL.x - 3, -24, { check: at('post') }), 6).first, null, 'his checkpoint is past the hall');
});

test('the bell hint is for a bell that has not been struck', () => {
  const said = eggs => { const out = [], G = setup(350, 22.4, { check: at('tower'), eggs }); step(G, IDLE); quiet(G, id => out.push(id)); return out; };
  assert.deepEqual(said([]), ['ring']);
  assert.deepEqual(said(['toll']), []);
});

test('on a touch screen the hints name the buttons that are there', () => {
  for (const de of [true, false]) {
    setLang(de);
    for (const k of ['biteHint', 'climbHint', 'postHint', 'ring', 'gate', 'throwHint']) assert.doesNotMatch(forTouch(T(k)), /\b(X|Hoch|Up|Runter|Down)\b/, `${k} ${de ? 'de' : 'en'}`);
    assert.match(forTouch(T('biteHint')), /☠/); assert.match(forTouch(T('climbHint')), /▲/); assert.match(forTouch(T('postHint')), /▲/); assert.match(forTouch(T('gate')), /▼ \+ ☠/);
  }
  assert.equal(forTouch('Kopf hoch. Chin up.'), 'Kopf hoch. Chin up.');
  setLang(true);
});

// The dark below the cemetery.
const down = (x, y, eggs = [], o = {}) => { const G = atPlace(x, y, { ...newKeep(), eggs }); Object.assign(G, o); return G; };
function hear(riddle, G, secs, ev = []) {
  const out = []; for (let n = 0; n < Math.round(secs / DT); n++) { step(G, IDLE); G.en.length = 0; G.ev.push(...ev.splice(0)); const r = riddle(G); if (r) out.push([(n + 1) * DT, r.key]); } return out;
}

test('before the sleeping porter he is told to tilt his look, after two seconds, until he has', () => {
  const lesson = lessons(), G = down(36, -19.2);
  const r = watch(lesson, G, 5); assert.equal(r.first[1], 'look'); assert.ok(r.first[0] > 1.8 && r.first[0] < 2.5, `${r.first[0]}`); assert.equal(r.key, 'look');
  assert.equal(watch(lessons(), down(36, -19.2, ['porter']), 5).first, null, 'he is open');
  assert.equal(watch(lessons(), down(40, -20.1), 5).first, null, 'not from the basin');
  assert.equal(watch(lessons(), down(36, -19.2, [], { god: { x: 36, y: -19.2 } }), 5).first[1], 'look', 'in the test mode too');
});

test('at the black water: the head shines under water too, after six seconds and at every third rinse; the sixth says the way out, once', () => {
  const riddle = riddles(), G = down(32.6, -19.2, ['porter']);
  const first = hear(riddle, G, 20); assert.equal(first.length, 1); assert.equal(first[0][1], 'sink'); assert.ok(Math.abs(first[0][0] - 6) < .2, `${first[0][0]}`);
  const said = []; for (let n = 1; n <= 12; n++) for (const [, k] of hear(riddle, G, .1, [{ type: 'rinse', n }])) said.push([n, k]);
  assert.deepEqual(said, [[3, 'sink'], [6, 'leave'], [9, 'sink'], [12, 'sink']]);
  assert.deepEqual(hear(riddle, G, .1, [{ type: 'rinse', n: 6 }]).map(r => r[1]), ['sink'], 'the way out only once');
  const own = riddles(), H = down(32.6, -19.2, ['porter']); H.below.glow = .9;
  own(H); H.below.glow = 0; assert.deepEqual(hear(own, H, 10), [], 'who has had the stones up is not told');
  assert.deepEqual(hear(riddles(), down(32.6, -19.2, ['porter'], { god: { x: 32.6, y: -19.2 } }), 10, [{ type: 'rinse', n: 3 }]).map(r => r[1]), ['sink'], 'in the test mode too');
});

test('waiting before the closed porter does not use up the line about the water', () => {
  const riddle = riddles(), lesson = lessons(), G = down(35.3, -19.2), said = [];
  for (let n = 0; n < 30 / DT; n++) { step(G, IDLE); G.en.length = 0; const r = riddle(G); if (r) said.push(r.key); lesson(G); }
  assert.deepEqual(said, []); assert.equal(lesson(G), 'look');
  G.keep.eggs.push('porter'); Object.assign(G.p, { x: 32.6 }); Object.assign(G.s, { x: 32.6 });
  const r = hear(riddle, G, 10); assert.deepEqual(r.map(x => x[1]), ['sink']); assert.ok(Math.abs(r[0][0] - 6) < .2, `${r[0][0]}`);
});

test('the ladder coming down is said, and the words are those of the design', () => {
  const said = [], G = down(38, -15.4, ['porter']); G.ev = [{ type: 'egg', id: 'ladder-trial' }]; quiet(G, (id, key) => said.push([id, key]));
  assert.deepEqual(said, [['ladder-trial', 'ladderDown']]);
  for (const de of [true, false]) {
    setLang(de);
    assert.equal(T('below.porter').join(' '), de ? 'Der Pförtner schläft. Bitte ansehen.' : 'The porter is asleep. Please look at him.');
    assert.equal(T('below.stones').join(' '), de ? 'Hier ruht niemand, solange kein Licht brennt.' : 'No one rests here until there is light.');
    assert.equal(T('below.exit').join(' '), de ? 'Bestattungen nur von oben.' : 'Burials from above only.');
    assert.doesNotMatch(forTouch(T('look')), /\b(Hoch|Up|Runter|Down)\b/);
  }
  setLang(true);
});

// Before the loaded ring of the trainer's station 'pull' (any level with things hung up would do), way 3.
function loaded(G = create({ area: 'trainer', check: 3, grip: grip(3), keep: trialKeep(LEVELS.trainer) })) {
  const ring = G.L.RINGS.find(r => r.id === G.L.PULLS[0].ring);
  G.p.build = 0; Object.assign(G.p, { x: ring.x - 2.5 }); Object.assign(G.s, { x: ring.x - 2.5, y: G.p.y + 1.3 });
  return G;
}

test('pullHint is due without the chain while the head holds, and never again after a pull', () => {
  for (const chain of [false, true]) {
    const at = () => { const G = loaded(); G.keep.chain = chain; return G; };
    const lesson = lessons(), G = at();
    assert.notEqual(watch(lesson, G, 1.5).key, 'pullHint', 'not before the bite');
    watch(lesson, G, DT, { throw: true }); const r = watch(lesson, G, 4);
    assert.equal(G.s.st, 'bite'); assert.equal(r.key, 'pullHint', `chain ${chain}`); assert.ok(r.first && r.first[0] < 2.5);
    assert.equal(watch(lesson, G, DT, { throw: true }).key, null, 'gone as he pulls');
    G.s.force.t = null; G.s.force.asked = false; assert.equal(watch(lesson, G, 2).key, 'pullHint', 'a wind-up broken off has taught nothing yet');
    watch(lesson, G, 2, { throw: true }); assert.equal(G.pulls[0].st, 'down');
    const H = at(); watch(lesson, H, DT, { throw: true }); assert.notEqual(watch(lesson, H, 4).key, 'pullHint', 'never again');
  }
});

test('where nothing hangs there is no word of pulling', () => {
  const lesson = lessons(), G = setup(HALL.x - 3);
  watch(lesson, G, DT, { throw: true, u: true }); watch(lesson, G, 1, { throw: true });
  for (let n = 0; n < 8; n++) assert.notEqual(watch(lesson, G, .5, { throw: true }).key, 'pullHint');
});

test('the words name the keys of the game, and no key that has to be held for biting', () => {
  for (const [lang, bite, pull] of [[true, 'X: Kopf an den Ring', 'X: herunterziehen'], [false, 'X: head to the ring', 'X: pull it down']]) {
    setLang(lang); assert.equal(T('biteHint'), bite); assert.equal(T('pullHint'), pull);
    assert.match(forTouch(T('biteHint')), /^☠:/); assert.match(forTouch(T('pullHint')), /^☠:/);
    assert.doesNotMatch(T('hoopHint'), /halten|hold/i);
  }
  setLang(true);
});
