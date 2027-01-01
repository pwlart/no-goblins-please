// Sound: recorded files from assets/audio, each with a synthesised stand-in (ported from Kopflos) if it is missing.
// Nothing is created before start(), which the game calls from a user gesture. No call here ever throws.

import { LAUGHS } from './laugh.js';
import { giftSounds } from './giftsound.js';
import { PRICE } from './sim/collect.js';
import { PAY } from './cues.js';
import { SPLINT } from './sim/splint.js';
import { quarter } from './sim/levels/quarter.js';
import { high, deep, others } from './sim/levels/secrets.js';
import { DUE } from './sim/bailiff.js';
import { TOLL } from './sim/bill.js';

const EL = 'elevenlabs/';
const FILES = {
  music: 'music/cemetery.mp3', danger: 'music/formation.mp3', rain: 'sfx/rain.mp3', thunderFar: 'sfx/thunder-far.mp3',
  throw: EL + 'throw.mp3', knock: EL + 'knock.mp3', catch: EL + 'catch.mp3', step1: EL + 'step1.mp3', step2: EL + 'step2.mp3', step3: EL + 'step3.mp3',
  sneeze: EL + 'sneeze.mp3', crumble: EL + 'crumble.mp3', gate: EL + 'gate.mp3', coffin: EL + 'coffin.mp3', thunder: EL + 'thunder.mp3',
  armour: EL + 'armour.mp3', tooth: 'sfx/tooth.mp3',
  // The hearse at its crossings and Madame Splint: the team, her horn, the two signs before a coffin, the brake and the rest.
  hoovesFar: 'sfx/hooves-far.mp3', hoovesNear: 'sfx/hooves-near.mp3', hoovesPass: 'sfx/hooves-pass.mp3', horn: 'sfx/horn.mp3', floorKnock: 'sfx/floor-knock.mp3', lidCreak: 'sfx/lid-creak.mp3',
  coffinSlide: 'sfx/coffin-slide.mp3', brake: 'sfx/brake.mp3', slumped: 'sfx/driver-slump.mp3', plate: 'sfx/plate-clank.mp3', graveFall: 'sfx/hearse-grave.mp3', snort: 'sfx/snort.mp3',
  laugh: 'sfx/laugh.mp3', laugh2: 'sfx/laugh-voice.mp3', choir: 'music/choir.mp3', knell: EL + 'bell.mp3', bell: 'bell/huggingface.mp3',
  vault: 'music/vault.mp3', bite: 'sfx/chain-bite.mp3', rattle1: 'sfx/rattle-soft.mp3', rattle2: 'sfx/rattle-mid.mp3', rattle3: 'sfx/rattle-hard.mp3', coin: 'sfx/coin.mp3', thanks: 'sfx/thanks.mp3',
  safeKnock: 'sfx/safe-knock.mp3', safeOpen: 'sfx/safe-open.mp3', cock: 'sfx/weathercock.mp3', bonk: 'sfx/boot-bonk.mp3',
  // The quarter: the Tacker's gun, Nib and his till, washing, awnings, the delivery flap and the hatch.
  nailUp: 'sfx/nail-windup.mp3', nail: 'sfx/nail-shot.mp3', nailWood: 'sfx/nail-wood.mp3', nailClank: 'sfx/nail-clank.mp3', till: 'sfx/till-bell.mp3', hm: 'sfx/hm.mp3',
  cloth: 'sfx/cloth-whip.mp3', awning: 'sfx/awning.mp3', flap: 'sfx/door-flap.mp3', hatch: 'sfx/hatch.mp3',
  daecher: 'music/daecher.mp3', splint: 'music/splint.mp3',
  // The works: belts, brushes and wheels, the rubber chicken, the press, the ghost, Nib and the gates.
  werke: 'music/werke.mp3', jagd: 'music/jagd.mp3', beltRoller: 'sfx/belt-roller.mp3', brushSign: 'sfx/brush-sign.mp3', brushSpin: 'sfx/brush-spin.mp3', brushRundown: 'sfx/brush-rundown.mp3', keyWind: 'sfx/key-wind.mp3', brushBack: 'sfx/brush-back.mp3',
  wheelGroan: 'sfx/wheel-groan.mp3', wheelTurn: 'sfx/wheel-turn.mp3', wheelStop: 'sfx/wheel-stop.mp3', squeak1: 'sfx/squeak-1.mp3', squeak2: 'sfx/squeak-2.mp3', squeak3: 'sfx/squeak-3.mp3', squeak4: 'sfx/squeak-4.mp3', squeak5: 'sfx/squeak-5.mp3',
  pressHiss: 'sfx/press-hiss.mp3', pressStamp: 'sfx/press-stamp.mp3', gulp: 'sfx/gulp.mp3', ghostWail: 'sfx/ghost-wail.mp3', ghostLaugh: 'sfx/ghost-laugh.mp3', nibGiggle: 'sfx/nib-giggle.mp3', nibSnigger: 'sfx/nib-snigger.mp3',
  gateFall: 'sfx/gate-fall.mp3', gateRise: 'sfx/gate-rise.mp3', hooksLower: 'sfx/hooks-lower.mp3', polisherBreak: 'sfx/polisher-break.mp3',
};
// Fetched only when the vault comes near (tick state vaultNear), or an area with its own track is entered (tick state track):
// the first area does not grow by what only the quarter plays.
const QUARTER = ['daecher', 'splint', 'nailUp', 'nail', 'nailWood', 'nailClank', 'till', 'hm', 'cloth', 'awning', 'flap', 'hatch'];
const WORKS = Object.keys(FILES).slice(Object.keys(FILES).indexOf('werke')); // fetched on entering the works, like the quarter's
const LATER = ['vault', ...QUARTER, ...WORKS];
// Sample gains of the vault's effects, set against the measured levels of the older ones (loudest 100 ms about -15 dBFS).
// The three rattles are levelled apart in the files, so they share one gain.
export const VOL = { bite: .5, rattle: .45, coin: .35, bonk: .6, safeKnock: .7, safeOpen: .8, thanks: .55, cock: .6, good: .45,
  nailUp: .55, nail: .6, nailWood: .5, nailClank: .35, till: .5, hm: .75, cloth: .4, awning: .65, flap: .7, hatch: .8,
  hooves: .7, horn: .85, floorKnock: .9, lidCreak: .85, coffinSlide: .6, brake: .65, slumped: .8, plate: .7, graveFall: .9, snort: .6,
  beltRoller: .35, brushSign: .5, brushSpin: .5, brushRundown: .5, keyWind: .45, brushBack: .6, wheelGroan: .7, wheelTurn: .8, wheelStop: .6, squeak: .55, pressHiss: .6, pressStamp: .7,
  gulp: .7, ghostWail: .8, ghostLaugh: .75, nibGiggle: .65, nibSnigger: .65, gateFall: .7, gateRise: .65, hooksLower: .7, polisherBreak: .75 };
// A rattle by its speed: 1 climbing, 2 a swing that draws the chain tight, 3 a hard jerk.
export const rattleKind = v => v <= 2 ? 1 : v < 8 ? 2 : 3;
// Looped files carry PAD seconds of wrap-around on both sides, so the MP3 encoder's padding can never open a gap.
const PAD = .5;
const LOOP = { music: 91.078, danger: 94.335125, rain: 27, choir: 63.9, vault: 88, daecher: 86.4, splint: 73.851833, werke: 87.5, jagd: 61.578938, beltRoller: 3, brushSpin: 2.16 }; // loop length in seconds; 0 = loop the whole file
// The great bell (Hugging Face): seconds of silence to skip, sample gain, strike note of the synth hum, hum and sub-hit levels.
const BELL = { skip: .04, gain: .72, f: 140.7, hum: .28, sub: .22 };
// The countdown before it (a smaller bell, played faster and so higher): the pause between two strokes shrinks from
// far to near seconds, while the sound opens up from a distant, dull one to a close one.
export const KNELL = { rate: 1.25, skip: .12, f: 140.6, far: 4.6, near: .55, soft: .10, loud: .42 };
export const knellGap = k => KNELL.far * (KNELL.near / KNELL.far) ** clamp(k, 0, 1);
export const SILENCE = 1; // seconds of nothing before the great bell is struck

// The cemetery's secrets. ROOM: the tomb, which sounds closed while he is shut in. These of their events go to a bus of their
// own, which a new life and leaving cut off. SMALL: the little bell's rate and, after it, the seconds and gains of its echoes.
const ROOM = deep.DEEP.tomb.room, FILL = deep.DEEP.fill, FRAME = high.HIGH.frame, FRIEZE = (others.FIGURE.x0 + others.FIGURE.x1) / 2;
const HIDDEN = new Set(['knell', 'curtain', 'flash', 'shut', 'tip', 'mercy', 'latch', 'free', 'gutter', 'board', 'niche', 'egg',
  'turn', 'inside', 'basket', 'shroud', 'tile', 'crunch', 'wage', 'gilded', 'cloak', 'boarded', 'landed', 'peep', 'weighed', 'valet', 'privy']);
// The eggs that have a sound on that bus, and the events that tell where he has just been put, before the ears are there:
// they are heard where he is.
const BAILIFF = new Set(['bailiff', 'seal', 'billhit', 'spoilt', 'block', 'coinkick', 'dun']);
const HUSHED = new Set(['visor', 'tenant', 'boards', 'blinds']), ARRIVES = new Set(['inside', 'basket', 'shroud']);
// What has no sound of its own, and why.
export const SILENT = {
  'egg office': 'the door and its stamp far off are heard as he comes in', 'egg roofer': 'the wage sounds in the same tick',
  'egg rowed': 'the landing is heard', 'egg rowed2': 'the landing is heard', 'egg ticket': 'the landing is heard',
  'egg clapper': 'the golden chord sounds with the encore', 'egg shatter': 'the splinter rings as it is laid down (tribute)', 'egg settled': 'the stamp and the grille are heard', 'egg bailiff': 'his late cuckoo is heard',
  'bailiff gone': 'the bars were heard as the fight ended', 'bailiff back': 'the bars were heard as the fight ended',
  mine: 'his own skull flies home, and its catch is heard', 'egg collector': 'the catch of the skull is heard', 'egg wake': 'the sigh follows the lid',
  'egg cloak': 'the brush is heard in the same tick', 'egg closet': 'the coins of the purse are heard',
};
// The bell and the bailiff (package N3). ENCORE: the great bell short, each a third higher (D minor, in semitones); the step comes
// with the event, since the fifth brings the bell down (sim/shatter.js). MARCH: the procession while he fights, one half faster.
export const ENCORE = { steps: [0, 3, 7, 10, 14], dur: 2.2, v: .34 };
// The town answers the fallen bell, all of it from the great bell's one file. voices: [semitones, s after towncall, level, side,
// lowpass: low is far]; then, at chord s, all of the chord [semitones, level] at once, the third raised. ring: his skull after it.
export const TOWN = {
  voices: [[-12, 0, .24, -.2, 1600], [0, .42, .21, .6, 6000], [-5, .78, .16, -.75, 900], [7, 1.08, .18, .35, 4200], [3, 1.34, .14, -.5, 1300], [12, 1.55, .15, .8, 5200], [19, 1.72, .1, -.85, 1500], [15, 1.86, .1, .15, 1100]],
  chord: [[-12, .3], [-5, .2], [0, .25], [4, .17], [7, .17], [12, .13], [16, .09]], at: 2.15, long: 6.5,
};
export const HITS = new Set(['kill', 'pallhit', 'polhit', 'bosshit', 'billhit']), RING = { semis: 36, v: .1 }; // the splinter's soft ring on every hit
export const MARCH = 1.5;
// Above the clouds: the melody of the score turned into the major (F, B flat, C and E flat raised), one thin voice.
const UP = { 0: 1, 3: 4, 5: 6, 8: 9, 10: 11 };
export const major = m => m - m % 12 + (UP[m % 12] ?? m % 12);
export const SMALL = { rate: 2.4, strokes: [[0, .5], [.34, .2], [.68, .09]] };
// The chain moment, the loudest thing in the vault: gain over all of it, then a soft knee it can never pass (ceiling), so that
// loud steps stay clear of the master's limit; duck: what is left of the music; fade: how an early end takes it away.
export const MOMENT = { gain: 1.9, ceiling: .74, duck: .15, fade: .15 };

const hz = m => 440 * 2 ** ((m - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Kopflos' eight bars of 6/8: root, third, fifth per bar, plus a bone-xylophone line (0 = rest)
const CH = [[38, 53, 57], [34, 53, 58], [31, 50, 55], [33, 49, 52], [38, 53, 57], [29, 48, 57], [39, 55, 58], [33, 49, 55]];
const ME = [74, 0, 77, 76, 0, 69, 70, 0, 74, 0, 72, 70, 67, 0, 70, 74, 0, 79, 76, 0, 0, 73, 0, 69, 74, 77, 81, 0, 80, 81, 77, 0, 72, 0, 69, 0, 75, 0, 79, 82, 0, 79, 76, 73, 69, 0, 0, 0];
const LO = [62, 65, 64, 62, 0, 57, 58, 62, 65, 0, 62, 0, 55, 58, 62, 67, 0, 65, 64, 61, 57, 0, 0, 0, 62, 0, 69, 0, 68, 69, 65, 64, 65, 0, 60, 0, 63, 67, 70, 0, 67, 63, 61, 0, 64, 0, 67, 0];

export function createAudio({ base = 'assets/audio/', context = null } = {}) {
  if (base && !base.endsWith('/')) base += '/';
  let A = null, muted = false, ready = Promise.resolve();
  let master, duck, sfx, street, mus, lp, mainG, dangerG, fallG, rev, revSend, rainG, rainLp, synthRainG, bellBus, noise;
  let vaultG, vaultAsked = false, roofG, splintG, roofAsked = false, splint = null, boss = false, werkeG, jagdG, beltG, spinG, worksAsked = false, jagd = null, chasing = false, inWorks = false, winding = new Set(), spun = new Set(), wheelSt = null, gatesWas = new Map(), coinRun = 0, coinAt = -9, rattleAt = -9, rattled = 0, listenerY = null;
  let hidden = null, giftBus = null, moment = false, shutIn = false, clothAsked = false;
  // the bailiff: his sounds and those of the act he is in, the fight as the events and the state tell it, his music and the seals
  let dueG = null, marchG = null, march = null, dueBus = null, actBus = null, actK = null, fighting = false, heard = false, sealed = 0, pealBus = null, pealHeard = false, splinter = false;
  let sky = null, skyAt = 0, skyStep = 0, boatG = null, oar = -1, snorted = false, stride = null, shut = null;
  let next = 0, stp = 0, listener = 0, danger = 0, rainAmount = 0, tollAt = -1, nextThunder = 0, bellNodes = [], choirG, choirLp, choirSend, knellG, knellLp, strokes = [], nextStroke = 0, laughG = null, hallG;
  let stones = null, rolling = null, snoreG = null, heartG = null, nextDrip = 0, nextSnore = 0, nextBeat = 0, nextBubble = 0, waded = false, down = false;
  const buf = {}, missing = new Set(), warned = new Set();
  const safe = fn => (...args) => { try { return fn(...args); } catch (e) { if (!warned.has(e.message)) { warned.add(e.message); console.warn('audio:', e.message); } } };

  const gain = (v, to) => { const g = A.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const n = A.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };

  // Linear up to .8, then a soft knee that never passes .98: predictable, unlike the built-in compressor.
  function limiter() {
    const c = new Float32Array(4097);
    for (let i = 0; i < c.length; i++) { const v = (i / 2048 - 1) * 4, a = Math.abs(v); c[i] = a <= .8 ? v : Math.sign(v) * (.8 + .18 * Math.tanh((a - .8) / .18)); }
    const s = A.createWaveShaper(); s.curve = c; s.connect(A.destination);
    return gain(.25, s);
  }

  function impulse(seconds, decay, smooth) {
    const ir = A.createBuffer(2, Math.ceil(A.sampleRate * seconds), A.sampleRate);
    for (let c = 0; c < 2; c++) {
      const x = ir.getChannelData(c); let y = 0;
      for (let i = 0; i < x.length; i++) { y += (Math.random() * 2 - 1 - y) * smooth; x[i] = y * Math.exp(-i / A.sampleRate / decay) * (1 - i / x.length); }
    }
    return ir;
  }

  function build() {
    master = gain(muted ? 0 : 1, limiter());
    duck = gain(1, master); // everything but the great bell, so that the toll can cut it to true silence
    sfx = gain(1, duck);
    street = gain(1, sfx); // horn and hoofs, which last for seconds: leaving cuts them off
    rev = A.createConvolver(); rev.buffer = impulse(2.6, .55, .5); rev.connect(gain(.6, duck)); // crypt
    revSend = gain(.06, rev); sfx.connect(revSend);
    lp = filter('lowpass', 16000, .7, duck); lp.connect(revSend);
    mus = gain(.85, lp); mainG = gain(1, mus); dangerG = gain(0, mus); vaultG = gain(0, mus); roofG = gain(0, mus); splintG = gain(0, mus); werkeG = gain(0, mus); jagdG = gain(0, mus); marchG = gain(0, mus); beltG = gain(0, sfx); spinG = gain(0, sfx); fallG = gain(.6, mus);
    rainLp = filter('lowpass', 12000, .5, duck); rainG = gain(0, rainLp); synthRainG = gain(0, rainLp);
    noise = A.createBuffer(1, A.sampleRate * 2, A.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const room = A.createConvolver(); room.buffer = impulse(7, 1.7, .12); // the bell's own room tail
    bellBus = gain(1, master); bellBus.connect(room); room.connect(gain(.28, master));
    // the choir on the hill and the countdown share the bell's stone room; both end in duck, so the toll silences them too
    hallG = gain(.5, duck); const hall = A.createConvolver(); hall.buffer = impulse(5, 1.3, .2); hall.connect(hallG);
    choirLp = filter('lowpass', 700, .5, duck); choirSend = gain(.8, hall); choirLp.connect(choirSend); choirG = gain(0, choirLp);
    knellLp = filter('lowpass', 500, .5, duck); knellLp.connect(gain(.7, hall)); knellG = gain(1, knellLp);
    next = A.currentTime + .1;
  }

  async function load(key) {
    const url = base + FILES[key];
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      buf[key] = await A.decodeAudioData(await r.arrayBuffer());
    } catch {
      missing.add(key);
      console.warn(`audio: missing ${url}, using the synthesised sound`);
    }
    const n = safe(looped)(key); if (key === 'splint') splint = n || null; if (key === 'jagd') jagd = n || null;
  }

  // Start a loop as soon as its file (or the knowledge that there is none) has arrived.
  function looped(key) {
    const out = { music: mainG, danger: dangerG, rain: rainG, choir: choirG, vault: vaultG, daecher: roofG, splint: splintG, werke: werkeG, jagd: jagdG, beltRoller: beltG, brushSpin: spinG }[key];
    if (!out) return;
    if (!buf[key]) {
      if (key === 'rain') { const n = A.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(filter('bandpass', 2600, .3, synthRainG)); n.start(); }
      const alt = buf[{ beltRoller: 'rattle1', brushSpin: 'rattle3' }[key]]; if (alt) { const n = A.createBufferSource(); n.buffer = alt; n.loop = true; n.connect(out); n.start(); } // an older rattle, over and over
      return;
    }
    const n = A.createBufferSource(), L = LOOP[key] || buf[key].duration - 2 * PAD;
    n.buffer = buf[key]; n.loop = true;
    const whole = buf[key].duration < L + PAD;
    if (!whole) { n.loopStart = PAD; n.loopEnd = PAD + L; }
    n.connect(out); n.start(0, whole ? 0 : PAD);
    return n;
  }

  // ---- synthesis, ported from Kopflos ----
  function tone(t, f, dur, v, type = 'sine', to = sfx, f2 = 0, att = .004) {
    const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0004, t + dur); o.connect(g).connect(to); o.start(t); o.stop(t + dur + .02); return o;
  }
  function hiss(t, dur, v, f, q = 1, type = 'bandpass', to = sfx, f2 = 0) {
    const n = A.createBufferSource(), b = filter(type, f, q), g = A.createGain(); n.buffer = noise; if (f2) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur); }
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0004, t + dur); n.connect(b).connect(g).connect(to); n.start(t, Math.random()); n.stop(t + dur); return n;
  }
  const chime = (t, f, v, d, to) => { for (const [k, a, l] of [[.5, .6, 1], [1, 1, .8], [1.19, .55, .6], [1.5, .4, .5], [2, .5, .45], [2.74, .25, .3], [3.76, .15, .2]]) { tone(t, f * k, d * l, v * a, 'sine', to); tone(t, f * k * 1.003, d * l, v * a * .5, 'sine', to); } };
  const ofPeal = () => pealBus ||= gain(1, bellBus);
  const ringSmall = (to, t, v) => { const rate = 2 ** (RING.semis / 12); slice('bell', to, v, t, rate, BELL.skip, .9, at => chime(at, BELL.f * rate, v * .3, .8, to)); };
  const clack = (to, t, n, a, g = .035) => { for (let i = 0; i < n; i++) { const q = t + i * g * (1 + Math.random()); tone(q, 500 + Math.random() * 1300, .06, a, 'triangle', to); hiss(q, .02, a * .6, 3000, 2, 'bandpass', to); } };
  const xylo = (t, m, v) => { tone(t, hz(m), .22, v, 'triangle', fallG); tone(t, hz(m) * 3.9, .05, v * .5, 'sine', fallG); };
  const pluck = (t, m, v) => { tone(t, hz(m), .5, v, 'sawtooth', fallG); tone(t, hz(m) * 2, .25, v * .5, 'square', fallG); };

  // The synthesised score: all of it if the music file is missing, only the drums if just the danger layer is.
  function sequence(now) {
    const full = missing.has('music') && !sky && !fighting, b = (danger > .5 || fighting) && !sky; // above the clouds only their own tune
    if (!full && !(missing.has('danger') && b)) return;
    if (next < now - .5) next = now + .05;
    while (next < now + .15) {
      const bar = Math.floor(stp / 6) % 8, i = stp % 6, c = CH[bar], ph = Math.floor(stp / 48) % 4, t = next;
      if (full) {
        if (i === 0) { tone(t, hz(c[0]), .7, .3, 'triangle', fallG); tone(t, hz(c[0] + 12), .4, .1, 'sawtooth', fallG); }
        if (i === 3) tone(t, hz(c[0] + 7), .4, .18, 'triangle', fallG);
        pluck(t, [c[1], c[2], c[1] + 12, c[2], c[1] + 12, c[2] + (b ? 1 : 0)][i], b ? .05 : .035);
        const m = (ph % 2 ? LO : ME)[stp % 48]; if (m && (ph || b)) xylo(t, m, .15);
        if (!b && i === 0 && bar % 4 === 0) chime(t, hz(50), .05, 4, fallG);
      }
      if (b) { if (i === 0 || i === 4) tone(t, 110, .22, .5, 'sine', fallG, 38); if (i === 3) hiss(t, .16, .22, 1700, .7, 'bandpass', fallG); hiss(t, .03, .06, 8000, 1, 'highpass', fallG); if (i === 0 && bar % 2 === 0) for (const n of c) tone(t, hz(n), 2.1, .05, 'square', fallG, 0, .2); }
      stp++; next += fighting ? .19 / MARCH : b ? .148 : .19;
    }
  }

  // Where an event sits in the stereo picture, and how far away it is. Far above or below counts as far as well.
  function place(x, y, into = sfx) {
    if (typeof x !== 'number') return into;
    const dx = x - listener, dy = typeof y === 'number' && listenerY !== null ? Math.max(0, Math.abs(y - listenerY) - 3) : 0, far = gain(clamp(1 - (Math.hypot(dx, dy * 1.5) - 8) / 20, .15, 1));
    if (A.createStereoPanner) { const p = A.createStereoPanner(); p.pan.value = clamp(dx / 11, -.85, .85); far.connect(p).connect(into); } else far.connect(into);
    return far;
  }

  // On the side it comes from, as loud as from eight away at most.
  const near = (e, into) => place(listener + clamp((e.x ?? listener) - listener, -8, 8), undefined, into);

  // Play a file, or its synthesised stand-in when it is not there.
  function sample(key, to, v, { t = A.currentTime, rate = 1, offset = 0 } = {}, fallback) {
    if (!buf[key]) { fallback?.(t, to); return; }
    const n = A.createBufferSource(); n.buffer = buf[key]; n.playbackRate.value = rate; n.connect(gain(v, to)); n.start(t, offset);
  }

  function thunder(to, t, far) {
    sample(far ? 'thunderFar' : 'thunder', to, far ? .8 : .9, { t, rate: .9 + Math.random() * .2 }, () => { hiss(t, 3.4, .7, 260, .4, 'lowpass', to, 50); hiss(t + .2, 2, .4, 120, .5, 'lowpass', to); });
  }

  // The pull by hand, while it winds up: one low note that lasts as long as the wind-up and swells with it, and from where
  // the hand closes stone grinding under it. Made once; it follows k, and without one it is gone at once.
  let heave = null;
  function heaving(k, now) {
    if (k === null) { if (!heave) return; heave.g.gain.setTargetAtTime(0, now, .012); for (const s of heave.src) s.stop(now + .08); heave = null; return; }
    if (!heave) {
      const g = gain(0, sfx), stone = gain(0, g), n = A.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(filter('bandpass', 260, 1.4, stone));
      const src = [...[[55, 'sine', 1], [110, 'triangle', .4], [165, 'sawtooth', .08]].map(([f, type, v]) => { const o = A.createOscillator(); o.type = type; o.frequency.value = f; o.connect(gain(v, g)); return o; }), n];
      for (const s of src) s.start(now);
      heave = { g, stone, src };
    }
    const grip = clamp((k - .35) / .45, 0, 1);
    heave.g.gain.setTargetAtTime(.15 + .2 * k + .15 * grip, now, .04); heave.stone.gain.setTargetAtTime(1.8 * grip * grip, now, .04);
  }
  const step = (to, v) => sample('step' + (1 + Math.random() * 3 | 0), to, v, { rate: .92 + Math.random() * .16 }, t => clack(to, t, 1, .035));
  const knock = (to, v, rate, t) => sample('knock', to, v, { t, rate }, (at) => { tone(at, 330 + v * 300, .09, .3 * v, 'triangle', to); hiss(at, .04, .25 * v, 1300, 2, 'bandpass', to); });
  const coffin = (to, t, v, rate) => sample('coffin', to, v, { t, rate }, at => { tone(at, 140, .14, .45 * v, 'triangle', to, 90); hiss(at, .05, .25 * v, 600, 2, 'bandpass', to); });
  const jingle = (to, t, notes, gap, len, v) => notes.forEach((m, i) => tone(t + i * gap, hz(m), len, v, 'triangle', to));

  // Water: small bubbles rising, and something heavy going in.
  const bubbles = (to, t, v, n = 4) => { for (let i = 0; i < n; i++) { const f = 180 + Math.random() * 220; tone(t + i * .09 + Math.random() * .04, f, .08, v, 'sine', to, f * 2.2, .012); } };
  const plunge = (to, t, v) => { hiss(t, .55, v, 1500, .7, 'bandpass', to, 350); hiss(t + .02, .2, v * .4, 3500, .8, 'highpass', to); tone(t, 210, .2, v * .5, 'sine', to, 60); };
  // A sound that swells and dies away, which tone() and hiss() cannot: one half of a snore.
  function swell(src, t, dur, v, f, to) {
    const g = A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * .6); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(filter('lowpass', f, 1.5, g)); g.connect(to); src.start(t); src.stop(t + dur + .02);
  }
  function snore(t, to) {
    const rasp = A.createOscillator(); rasp.type = 'sawtooth'; rasp.frequency.setValueAtTime(34, t); rasp.frequency.linearRampToValueAtTime(47, t + 1.3); swell(rasp, t, 1.3, .13, 420, to);
    for (const [at, dur, v, f] of [[0, 1.3, .075, 600], [1.6, 1.1, .055, 340]]) { const n = A.createBufferSource(); n.buffer = noise; n.loop = true; swell(n, t + at, dur, v, f, to); }
  }

  // At the rim of an open pit and under it (cues.js). Everything that lasts follows the state of this very tick.
  function under(st, now) {
    const on = tollAt < 0, k = on ? st.stones || 0 : 0, roll = on ? st.roll || 0 : 0;
    down = !!st.below;
    // The stones: a low voice while they stand, which falls a fifth as they sink.
    if (k && !stones) { const g = gain(0, sfx); stones = { g, o: [[1, 'triangle', 1], [1.004, 'triangle', 1], [2, 'sine', .35]].map(([m, type, v]) => { const o = A.createOscillator(); o.type = type; o.connect(gain(v, g)); o.start(now); return [o, m]; }) }; }
    if (stones) {
      for (const [o, m] of stones.o) o.frequency.setTargetAtTime(146.8 * m * 2 ** ((k - 1) * 7 / 12), now, .06);
      stones.g.gain.setTargetAtTime(k ? .03 * (.3 + .7 * k) : 0, now, k ? .15 : .1);
      if (!k) { for (const [o] of stones.o) o.stop(now + .6); stones = null; }
    }
    // The head rolling on the stones down there: dull, and louder the faster.
    if (roll && !rolling) { const g = gain(0, sfx), n = A.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(filter('lowpass', 190, 2, g)); n.start(now); rolling = { g, n }; }
    if (rolling) {
      rolling.g.gain.setTargetAtTime(roll * .36 * clamp(1 - (Math.abs((st.rollX ?? listener) - listener) - 8) / 20, .15, 1), now, .05);
      if (!roll) { rolling.n.stop(now + .3); rolling = null; }
    }
    if (on && st.drip && !st.title && now >= nextDrip) { // no ping behind the menu
      const f = 1100 + Math.random() * 500, to = place(st.dripX, undefined), v = .03 + .08 * st.drip;
      tone(now, f, .09, v, 'sine', to, f * 1.7); tone(now + .13, f * 1.5, .05, v * .3, 'sine', to);
      nextDrip = now + .35 + 1.3 * (1 - st.drip) + Math.random() * .4;
    } else if (!st.drip) nextDrip = 0;
    // the porter: one breath after the other, cut off when he wakes, or he is left
    if (on && st.snore) {
      if (!snoreG) { snoreG = gain(0, sfx); nextSnore = now + .2; }
      snoreG.gain.setTargetAtTime(st.snore * st.snore, now, .1);
      if (now >= nextSnore) { snore(now, place(st.snoreX, undefined, snoreG)); nextSnore = now + 3.4; }
    } else if (snoreG) { snoreG.gain.setTargetAtTime(0, now, .05); snoreG = null; }
    // the heart of the bell, far above, very low
    if (on && st.heart) {
      if (!heartG) { heartG = gain(1, duck); nextBeat = now + .8; }
      if (now >= nextBeat) { tone(now, 66, .3, .035, 'sine', heartG, 40, .02); tone(now + .34, 58, .25, .02, 'sine', heartG, 38, .02); nextBeat = now + 2.6; }
    } else if (heartG) { heartG.gain.setTargetAtTime(0, now, .1); heartG = null; }
    if (on && st.bubble) { if (now >= nextBubble) { bubbles(sfx, now, .06, 3); nextBubble = now + .7 + Math.random() * .6; } } else nextBubble = now + .8;
    if (on && st.wade && !waded) plunge(sfx, now, .3);
    waded = !!st.wade;
  }

  // A sound of the works, its stand-in among the older files while it is not there.
  const work = (key, alt, to, o = {}, v = VOL[key]) => sample(key, to, v, o, at => sample(alt, to, v * .8, { ...o, t: at }, when => clack(to, when, 2, .08)));
  const squeak = (to, t, soft) => { const i = 1 + (Math.random() * 5 | 0); work('squeak' + i, 'cock', to, { t }, VOL.squeak * (soft ? .35 : 1)); };
  // In the works: the two loops follow the state; wheels, the Polishers' pause and the gates of the chase have no event, so they
  // are heard where the state changes from one tick to the next (cues.js, worksCues).
  function workshop(st, now) {
    const on = tollAt < 0 && !st.title;
    beltG.gain.setTargetAtTime(on ? (st.belt || 0) * VOL.beltRoller : 0, now, .1); spinG.gain.setTargetAtTime(on ? (st.spin || 0) * VOL.brushSpin : 0, now, .04);
    const winds = on && st.winds || [];
    for (const w of winds) if (spun.has(w.i) && !winding.has(w.i)) { /* only a brush just heard spinning runs down */ const to = place(w.x, w.y); work('brushRundown', 'throw', to, { t: now }); work('keyWind', 'rattle1', to, { t: now + .3 }); }
    winding = new Set(winds.map(w => w.i)); spun = new Set(on && st.spins || []);
    const wheel = on && st.wheel || null;
    if (wheel && wheelSt && wheel.st !== wheelSt) {
      const to = place(wheel.x, undefined);
      if (wheel.st === 'groan') work('wheelGroan', 'lidCreak', to); else if (wheel.st === 'turn') work('wheelTurn', 'crumble', to); else if (wheelSt === 'turn') work('wheelStop', 'coffin', to);
    }
    wheelSt = wheel?.st ?? null;
    const gates = new Map((on && st.gates || []).map(g => [g.x, g.shut]));
    for (const g of on && st.gates || []) if (gatesWas.has(g.x) && gatesWas.get(g.x) !== g.shut) work(g.shut ? 'gateFall' : 'gateRise', 'gate', place(g.x, undefined));
    gatesWas = gates;
  }

  // ---- the cemetery's secrets and the chain moment: recorded files of sfx/ and bell/ and synthesis, nothing of elevenlabs/
  // Noise that swells and dies, through one filter.
  function breath(to, t, dur, v, f, q = 1, type = 'lowpass', f2 = 0) {
    const n = A.createBufferSource(), b = filter(type, f, q), g = A.createGain(); n.buffer = noise; n.loop = true;
    if (f2) { b.frequency.setValueAtTime(f, t); b.frequency.linearRampToValueAtTime(f2, t + dur); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.25, dur * .3)); g.gain.setValueAtTime(v, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur);
    n.connect(b).connect(g).connect(to); n.start(t); n.stop(t + dur + .02);
  }
  // A file, or a piece of it: from offset on, for dur seconds, with a short fade at its end.
  function slice(key, to, v, t, rate, offset, dur, fallback) {
    if (!buf[key]) { fallback?.(t, to); return; }
    const n = A.createBufferSource(), g = gain(v, to); n.buffer = buf[key]; n.playbackRate.value = rate;
    g.gain.setValueAtTime(v, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur); n.connect(g); n.start(t, offset); n.stop(t + dur + .02); return n;
  }
  const boom = (to, t, v, f = 62, dur = .9) => tone(t, f, dur, v, 'sine', to, f * .45);
  const knockWood = (to, t, v, rate) => sample('floorKnock', to, v, { t, rate }, at => { tone(at, 210 * rate, .12, v * .35, 'triangle', to, 110 * rate); hiss(at, .05, v * .25, 900, 2, 'bandpass', to); });
  const creak = (to, t, v, rate) => sample('lidCreak', to, v, { t, rate }, at => { tone(at, 190 * rate, .6 / rate, v * .14, 'sawtooth', to, 330 * rate, .1); hiss(at, .5 / rate, v * .1, 1400 * rate, 6, 'bandpass', to); });
  const stoneSlide = (to, t, v, rate, dur) => { slice('coffinSlide', to, v, t, rate, 0, dur, at => breath(to, at, dur, v * .5, 700 * rate, 1, 'bandpass')); breath(to, t, dur, v * .4, 240, 1.4); };
  const metal = (to, t, v, dur, fs) => { for (const f of fs) tone(t, f, dur, v, 'square', to, f * .97); };
  // A voice without words: a buzz through a mouth, each syllable [seconds in, seconds long, pitch from, pitch to].
  function grumble(to, t, v, syllables) {
    const mouth = filter('bandpass', 520, 2.2, to);
    for (const [at, dur, f, f2] of syllables) { tone(t + at, f, dur, v, 'sawtooth', mouth, f2, .03); tone(t + at, f / 2, dur, v * .4, 'triangle', to, f2 / 2, .03); }
  }
  function waterworks(to, t) { // the gutter turns: the screech, the water for as long as the bucket fills, the chain over the pulley
    sample('brake', to, .55, { t, rate: 1.4 }, at => tone(at, 900, .7, .09, 'sawtooth', to, 1700, .08));
    creak(to, t, .5, .75);
    breath(to, t + .35, FILL - .25, .16, 950, .8, 'bandpass', 620); breath(to, t + .35, FILL - .25, .05, 3200, .7, 'highpass');
    for (let at = .6; at < FILL; at += .42) bubbles(to, t + at, .05, 2);
    for (let i = 0, at = .5; at < FILL; at += .3, i++) slice('rattle2', to, .5, t + at, .95 + (i % 3) * .06, .47, .08, when => clack(to, when, 1, .05));
  }
  // ---- what lasts in the secrets of N2 (cues.js): wind and tune above the clouds, the oar, the strut, the blinds
  function aloftOff(now) {
    if (!sky) return;
    cut(sky.g, now); sky.wind.stop(now + MOMENT.fade + .02); sky = null;
  }
  function lasting(st, now) {
    const on = tollAt < 0 && !st.title && !muted;
    if (on && st.aloft) {
      if (!sky) {
        const g = gain(1, mus), w = gain(0, g), wind = A.createBufferSource(); wind.buffer = noise; wind.loop = true;
        wind.connect(filter('bandpass', 420, .6, w)); w.gain.setTargetAtTime(.11, now, .8); wind.start(now);
        sky = { g, w, wind }; skyAt = now + .6; skyStep = 0;
      }
      sky.w.gain.setTargetAtTime(.09 + .05 * Math.sin(now * .7) * Math.sin(now * .23), now, .5); // the morning wind breathes
      if (skyAt < now - .5) skyAt = now + .05;
      while (skyAt < now + .15) {
        const m = ME[skyStep % 48];
        if (m) { tone(skyAt, hz(major(m)), .5, .15, 'triangle', sky.g); tone(skyAt, hz(major(m) + 12), .18, .04, 'sine', sky.g); }
        if (skyStep % 12 === 0) tone(skyAt, hz(major(CH[(skyStep / 6) % 8][0]) + 12), 1.8, .085, 'sine', sky.g, 0, .1);
        skyStep++; skyAt += .27;
      }
    } else aloftOff(now);
    // the ferry: a stroke of the oar in its lock and the splash of it, and once a snort
    if (on && st.row !== undefined) {
      boatG ||= gain(1, street);
      const k = st.row < .5 || st.row > 3.6 ? -1 : Math.floor((st.row - .5) / .85);
      if (k > oar) { oar = k; creak(boatG, now, .35, 1.25 - .05 * k); plunge(boatG, now + .22, .16); bubbles(boatG, now + .4, .04, 3); }
      if (!snorted && st.row > 2.5) { snorted = true; sample('snort', boatG, VOL.snort * .8, { rate: .9 }, at => hiss(at, .4, .3, 600, 1, 'bandpass', boatG, 250)); }
    } else { cut(boatG, now); boatG = null; oar = -1; snorted = false; }
    // the stone figure in his cloak: a heavy step for each of its own
    if (on && st.strut !== undefined) {
      if (stride !== null && st.strut !== stride) { const to = place(st.strutX, undefined); knockWood(to, now, .3, .55); hiss(now, .05, .09, 700, 1, 'bandpass', to); }
      stride = st.strut;
    } else stride = null;
    // the blinds along the lift, each one higher than the last; what is shut already when first heard of makes no noise
    if (st.shut === undefined) shut = null;
    else {
      if (on && shut !== null) for (let n = shut; n < st.shut; n++) {
        const at = now + (n - shut) * .07, r = 1 + n * .09, to = place(334, undefined);
        knockWood(to, at, .6, r); for (let i = 1; i < 4; i++) hiss(at - .02 * i + .08, .02, .12, 1500 * r, 3, 'bandpass', to);
      }
      shut = st.shut;
    }
  }
  // Heard at every ring: the crack as it comes loose, and the heavy blow when it lands.
  const crack = (to, t) => { hiss(t, .1, .6, 2600, .6, 'highpass', to); tone(t, 230, .13, .45, 'square', to, 50); hiss(t + .025, .28, .35, 1100, 1.6, 'bandpass', to, 300); };
  const thud = (to, t) => { boom(to, t, .7, 64, .8); breath(to, t, .7, .35, 200, .8, 'lowpass', 70); };
  // The knight's arm is heavier than the other things that hang: it grinds, deeper and for longer.
  const ARM = {
    pull: (to, t) => { slice('rattle3', to, VOL.rattle, t, .5, 0, 1.6, at => clack(to, at, 9, .08, .09)); stoneSlide(to, t + .05, .8, .5, 1.8); tone(t, 48, 1.8, .16, 'sawtooth', filter('lowpass', 180, 1, to), 38, .3); },
    settle: (to, t) => { knockWood(to, t, .9, .4); boom(to, t, .55, 58, 1.1); breath(to, t, 1.4, .3, 240, .8, 'lowpass', 90); sample('rattle2', to, VOL.rattle * .6, { t: t + .2, rate: .55 }, at => clack(to, at, 4, .06, .1)); },
  };
  const GIFTS = giftSounds({ ctx: () => A, gain, filter, tone, hiss, sample, slice, clack, boom, metal, chime, knockWood, breath, hz });
  const duckFor = (on, now) => { mus.gain.setTargetAtTime(on ? .85 * MOMENT.duck : .85, now, on ? .06 : .4); moment = on; };
  // What sounds of a bus is gone in MOMENT.fade seconds, also what was only about to start in it.
  const cut = (n, now) => { if (!n) return; n.gain.setValueAtTime(n.gain.value, now); n.gain.linearRampToValueAtTime(0, now + MOMENT.fade); };
  function giftNode() {
    const c = new Float32Array(2049), top = MOMENT.ceiling, s = A.createWaveShaper();
    for (let i = 0; i < c.length; i++) c[i] = top * Math.tanh((i / 1024 - 1) * 4 / top);
    s.curve = c; s.connect(street); return gain(MOMENT.gain, gain(.25, s));
  }
  function gift(k, now) {
    if (k === 'klonk') { cut(giftBus, now); giftBus = giftNode(); duckFor(true, now); }
    else if (k === 'done') { cut(giftBus, now); giftBus = null; duckFor(false, now); }
    if (!muted && tollAt < 0) GIFTS[k]?.(giftBus || giftNode(), now);
  }

  // ---- the two flats: what lasts there (cues.js, hush), a short phrase at a time, so that nothing is left over when the
  // ticks stop (a hidden tab, the god panel), and on a bus of its own, cut the moment he is gone, dead, paused or muted.
  const PHRASES = {
    mumble: [2.4, (to, t) => grumble(to, t, .11, [[0, .15, 108, 103], [.3, .15, 110, 105], [.6, .15, 112, 107], [.9, .34, 119, 96]])], // one, two, three, and
    sob: [2.6, (to, t) => { // she catches her breath and lets it out in three
      breath(to, t, .35, .1, 1100, 1.2, 'bandpass', 1900); grumble(to, t + .4, .11, [[0, .17, 390, 330], [.25, .17, 370, 300], [.5, .48, 350, 235]]);
    }],
  };
  let voice = null;
  const voiceOff = now => { if (voice) { cut(voice.g, now); voice = null; } };
  function voices(st, now) {
    const k = muted || st.title || tollAt >= 0 ? null : st.mumble !== undefined ? 'mumble' : st.sob !== undefined ? 'sob' : null;
    if (voice && voice.k !== k) voiceOff(now);
    if (!k) return;
    voice ||= { k, g: gain(1, sfx), at: now + .4 };
    if (now >= voice.at) { const [len, phrase] = PHRASES[k]; phrase(place(st[k], undefined, voice.g), now); voice.at = now + len; }
  }

  // ---- the bell's price, the counter and the bailiff (N3): the instruments above and the files already here
  // A held sound: up in `up` seconds, level, gone at dur. For what tone() and hiss() cannot, since they only die away.
  function held(src, to, t, dur, v, up = .1, down = .08) {
    const g = A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.setValueAtTime(v, t + dur - down); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(g); g.connect(to); src.start(t); src.stop(t + dur + .02);
  }
  const buzz = (type, f, f2, t, dur) => { const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.linearRampToValueAtTime(f2, t + dur); return o; };
  // The clock's bird: two pipes with a puff of the bellows each, a major third down. late: slow, flat and sagging.
  function cuckoo(to, t, late) {
    for (const [at, f, f2, dur] of late ? [[0, 740, 700, .3], [.46, 554, 392, .6]] : [[0, 784, 0, .2], [.3, 622, 0, .34]]) {
      held(buzz('triangle', f, f2, t + at, dur), to, t + at, dur, .2, .02); held(buzz('sine', f * 2, f2 * 2, t + at, dur), to, t + at, dur, .05, .02); hiss(t + at, .07, .08, f * 2, 4, 'bandpass', to);
    }
  }
  const coins = (to, t) => { for (let i = 0; i < TOLL.price; i++) sample('coin', to, VOL.coin * .7, { t: t + i * .09, rate: .9 + .07 * i }, at => tone(at, 1500 + 130 * i, .1, .09, 'sine', to)); };
  const iron = (to, t, v) => { metal(to, t, v * .09, .5, [233, 377, 612]); sample('plate', to, v, { t, rate: .9 }, at => chime(at, 392, v * .1, .7, to)); hiss(t, .03, v * .3, 2500, 1, 'bandpass', to); };
  const bars = (to, t, shut) => { for (const at of [0, .11]) { iron(to, t + at, shut ? .55 : .4); if (shut) boom(to, t + at, .2, 90, .3); } };
  const tear = (to, t) => { for (let i = 0; i < 9; i++) hiss(t + i * .022, .03, .24 - i * .015, 2600 + i * 420, 1.5, 'highpass', to); };
  const spring = (to, t, v) => { for (let i = 0; i < 6; i++) tone(t + i * .06, i % 2 ? 420 - i * 20 : 250 + i * 14, .08, v * (1 - i / 8), 'triangle', to, i % 2 ? 300 : 360); };
  // One thing at a time from him: what the last act still had to say is cut.
  const act = now => { cut(actBus, now); return actBus = gain(1, dueBus ||= gain(1, street)); };
  const ACTS = {
    stamp: (to, t) => { // the clock winds up, then he is in the air, whistling down onto the cross
      const fly = DUE.stamp.mark * .45; for (let i = 0; i < 7; i++) { const at = t + fly * (i / 7) ** .8; tone(at, 900 + 90 * i, .03, .24, 'square', to); hiss(at, .02, .24, 3000, 2, 'bandpass', to); }
      held(buzz('triangle', 1250, 320, t + fly, DUE.stamp.mark - fly), to, t + fly, DUE.stamp.mark - fly, .28);
    },
    magnet: (to, t) => { // the crank, and the hum that grows while he winds and stays while it pulls
      const { warm, pull } = DUE.magnet;
      for (let i = 0; i < 6; i++) { const at = t + i * warm / 6; knockWood(to, at, .3, 1.5 + (i % 2) * .2); tone(at, 500 + 70 * i, .06, .07, 'sawtooth', to, 700 + 70 * i); }
      const low = filter('lowpass', 520, 3, to); for (const [f, v] of [[55, .16], [110.6, .11], [221, .05]]) held(buzz('sawtooth', f, f * 1.12, t, warm + pull), low, t, warm + pull, v, warm);
    },
    call: (to, t) => { // he draws breath for as long as it takes: rising, so that the end can be heard coming
      const dur = DUE.call.breath, n = A.createBufferSource(), b = filter('bandpass', 260, 3); n.buffer = noise; n.loop = true; b.frequency.setValueAtTime(260, t); b.frequency.linearRampToValueAtTime(1900, t + dur);
      n.connect(b); held({ connect: g => b.connect(g), start: at => n.start(at), stop: at => n.stop(at) }, to, t, dur, .42, dur * .92, .1);
      held(buzz('triangle', 130, 390, t, dur), to, t, dur, .06, dur * .92);
    },
  };

  const SOUNDS = {
    // The two flats. The clothes line takes him: its twang, and the washing flapping after him all the way.
    line: (to, t) => {
      tone(t, 196, .55, .16, 'triangle', to, 147); tone(t, 201, .4, .05, 'sawtooth', to, 149); hiss(t, .03, .2, 2500, 2, 'bandpass', to);
      for (let i = 0; i < 7; i++) hiss(t + .14 + i * .1, .08, .2 * (1 - i / 9), 700 + (i % 2) * 600, 1.2, 'bandpass', to);
    },
    indoors: (to, t) => { boom(to, t, .22, 85, .28); hiss(t, .16, .2, 380, .7, 'lowpass', to); }, // a soft thud
    wrong: (to, t) => { // the wrong skull's jaws
      for (const at of [0, .1]) { tone(t + at, 900, .05, .16, 'triangle', to, 500); hiss(t + at, .025, .42, 2600, 2, 'bandpass', to); }
    },
    lid: (to, t) => { breath(to, t + .9, 1.2, .14, 1000, .9, 'bandpass', 350); grumble(to, t + .9, .08, [[.08, .9, 300, 205]]); }, // silence, and one content sigh
    // N3. The price board turns on its nail.
    price: (to, t) => { creak(to, t, .45, 1.7); knockWood(to, t + .02, .55, 1.3); knockWood(to, t + .3, .75, 1); },
    // A blow that is paid for, free or golden: the great bell, short, higher each time.
    encore: (to, t, e) => {
      const rate = 2 ** (ENCORE.steps[e.n ?? 0] / 12);
      slice('bell', to, ENCORE.v, t, rate, BELL.skip, ENCORE.dur, at => chime(at, BELL.f * rate, .08, 1.8, to));
      if (e.paid) coins(to, t + .15);
      if (e.gold) { jingle(to, t + .25, [62, 66, 69, 74], 0, 1.8, .07); jingle(to, t + .55, [86, 90, 93], .1, 1.1, .08); }
    },
    settled: (to, t) => { boom(to, t + .05, .45, 75, .35); knockWood(to, t + .05, .9, .7); for (let i = 0; i < 5; i++) { const at = t + .45 + i * .055; tone(at, 1150 - i * 60, .05, .06, 'square', to); } iron(to, t + .75, .5); },
    short: (to, t) => { for (let i = 0; i < 6; i++) tone(t + i * .045, 980 - i * 55, .05, .08, 'square', to); iron(to, t + .3, .6); },
    bailiff: (to, t, e) => {
      if (e.st === 'come') sealed = 0;
      if (e.st === 'come') { bars(to, t, true); cuckoo(to, t + .75); }
      else if (e.st === 'won') { bars(to, t, false); cuckoo(to, t + .8, true); }
      else if (e.st === 'lost') { bars(to, t + .2, false); }
    },
    tool: (to, t, e) => { actK = e.k; ACTS[e.k]?.(to, t); },
    // The stamp hits the ground, sticks, and he tugs at it.
    slam: (to, t) => {
      boom(to, t, .4, 55, .6); knockWood(to, t, .75, .45); hiss(t, .25, .28, 600, .7, 'lowpass', to); iron(to, t + .02, .22);
      for (const at of [.45, .85, 1.25]) { creak(to, t + at, .5, .8); grumble(to, t + at, .08, [[0, .18, 120, 165]]); }
    },
    dun: (to, t) => { // the shout, and the wave of it along the floor
      grumble(to, t, .2, [[0, .22, 260, 330], [.24, .5, 340, 180]]); boom(to, t, .3, 100, .5);
      breath(to, t, 2.4, .2, 1500, .9, 'bandpass', 250);
    },
    coinkick: (to, t) => { // along the stones
      sample('coin', to, VOL.coin, { t, rate: 1.25 }, at => tone(at, 2300, .1, .09, 'sine', to));
      for (let i = 0, at = .08; i < 7; i++, at += .06 + i * .008) { tone(t + at, 2500 - i * 90, .04, .07 - i * .006, 'triangle', to); hiss(t + at, .03, .09 - i * .01, 4000, 2, 'bandpass', to); }
    },
    // What spoils a tool: the visor springs open; the coin sticks to the magnet and the hum dies; the breath goes down the wrong way.
    spoilt: (to, t, e) => {
      if (e.why === 'magnet') { sample('coin', to, VOL.coin * 1.3, { t, rate: .8 }, at => tone(at, 1300, .3, .13, 'square', to)); iron(to, t, .7); tone(t + .06, 220, .9, .14, 'sawtooth', to, 40); }
      else if (e.why === 'call') { for (const [at, f] of [[0, 300], [.2, 240], [.46, 200]]) { grumble(to, t + at, .45, [[0, .13, f, f * .6]]); hiss(t + at, .1, .6, 900, 1.5, 'bandpass', to); } }
      else { knockWood(to, t, .7, 1.2); creak(to, t + .1, .6, 1.5); spring(to, t + .15, .16); }
    },
    seal: (to, t) => { boom(to, t, .3, 80, .3); hiss(t, .09, .35, 700, 1, 'lowpass', to); knockWood(to, t + .02, .55, .8); hiss(t + .14, .12, .15, 2200, 2, 'bandpass', to); },
    billhit: (to, t) => { knockWood(to, t, .75, .9); clack(to, t, 2, .1); spring(to, t + .06, .2); if (sealed > 0) { sealed--; tear(to, t + .25); } },
    // The fifth encore. The highest note stands and climbs on while the yoke gives way; the sounds of this have no place: they fill it.
    shatter: (_, t) => {
      const to = ofPeal(), from = 2 ** (ENCORE.steps.at(-1) / 12);
      for (const [k, v] of [[1, .15], [1.006, .1]]) {
        const src = slice('bell', to, v, t + .12, from * k, BELL.skip, .9, at => tone(at, BELL.f * from * 2 * k, .9, v * .5, 'sine', to, BELL.f * from * 3, .2));
        src?.playbackRate.setValueAtTime(from * k, t + .2); src?.playbackRate.exponentialRampToValueAtTime(from * k * 2 ** (6 / 12), t + 1);
      }
      for (const [at, v, r] of [[.04, .5, .8], [.3, .35, 1.1], [.52, .6, .7]]) knockWood(to, t + at, v, r);
      creak(to, t + .05, .5, .75); creak(to, t + .45, .4, 1.3); clack(to, t + .3, 5, .06, .07);
    },
    // It hits the floor and bursts: the weight of it, the crunch, and clangs that belong to no chord.
    bellcrash: (_, t) => {
      const to = ofPeal();
      boom(to, t, .55, 58, 1.5); hiss(t, .9, .4, 1100, .5, 'lowpass', to, 70); hiss(t, .25, .19, 3400, .8, 'bandpass', to);
      for (const [rate, at, v] of [[.53, 0, .29], [.71, .03, .2], [1.37, .07, .12], [.94, .17, .13], [1.93, .29, .08], [.62, .46, .1]]) slice('bell', to, v, t + at, rate, BELL.skip, 1.1, when => chime(when, BELL.f * rate, v * .2, 1, to));
      knockWood(to, t + .02, .6, .55); clack(to, t + .12, 9, .06, .06); for (let i = 0; i < 6; i++) tone(t + .3 + i * .13 + Math.random() * .08, 1200 + Math.random() * 1500, .12, .025 * (1 - i / 8), 'triangle', to);
    },
    // Every bell of the town, near and far, one after another; then all of them at once.
    towncall: (_, t) => {
      const to = ofPeal(), one = (semis, at, v, side, low, long) => {
        const rate = 2 ** (semis / 12), f = filter('lowpass', low, .5, to);
        const into = A.createStereoPanner ? A.createStereoPanner() : f; if (into !== f) { into.pan.value = side; into.connect(f); }
        slice('bell', into, v, at, rate, BELL.skip, long, when => chime(when, BELL.f * rate, v * .2, Math.min(3, long), into));
      };
      for (const [semis, at, v, side, low] of TOWN.voices) one(semis, t + at, v, side, low, 3.2);
      TOWN.chord.forEach(([semis, v], i) => one(semis, t + TOWN.at, v, (i % 2 ? -1 : 1) * i * .11, 9000, TOWN.long));
      boom(to, t + TOWN.at, .28, 70, 2.2);
    },
    // Out of the cemetery: air, and many small high voices that glide upwards.
    soulrise: (_, t) => {
      const to = ofPeal();
      breath(to, t, 3.6, .045, 500, .8, 'bandpass', 2600); breath(to, t + 1.2, 2.8, .03, 900, 1.2, 'bandpass', 3400);
      for (let i = 0; i < 14; i++) { const f = BELL.f * 2 ** ((36 + [0, 4, 7, 12, 16][i * 3 % 5]) / 12) / 2; tone(t + i * .22 + Math.random() * .12, f, 1.3, .012, 'sine', to, f * 1.16, .5); }
    },
    // The largest one lays the splinter down: bronze on stone, then the small bell it will be from now on.
    tribute: (to, t) => { tone(t, 620, .07, .12, 'triangle', to); hiss(t, .03, .12, 3000, 2, 'bandpass', to); ringSmall(to, t + .35, .2); ringSmall(to, t + .62, .11); },
    // The little bell over the gallery, with its echo; then bones stir somewhere below, quieter.
    knell: (to, t) => {
      for (const [at, v] of SMALL.strokes) slice('bell', to, v, t + at, SMALL.rate, BELL.skip, 1.7, when => chime(when, BELL.f * SMALL.rate, v * .18, 1.6, to));
      const low = filter('lowpass', 1100, .7, to); clack(low, t + 1, 12, .07, .06); sample('rattle1', low, .16, { t: t + 1.05, rate: .7 });
    },
    curtain: (to, t) => { sample('cloth', to, .8, { t, rate: .62 }, at => breath(to, at, .5, .3, 1700, .8, 'bandpass', 450)); breath(to, t + .1, .55, .1, 900, .8, 'lowpass', 250); },
    flash: (to, t) => { // a muffled pop of flash powder, and the fizz of it
      hiss(t, .16, .55, 900, .6, 'lowpass', to); tone(t, 150, .18, .35, 'sine', to, 55);
      breath(to, t + .04, .9, .09, 5200, .8, 'highpass'); for (let i = 0; i < 14; i++) hiss(t + .08 + i * .05 + Math.random() * .03, .015, .1 * (1 - i / 16), 4000 + Math.random() * 3000, 3, 'bandpass', to);
    },
    shut: (to, t) => { stoneSlide(to, t, .5, 1.3, .3); knockWood(to, t + .24, 1, .42); boom(to, t + .24, .6, 64, 1.2); breath(to, t + .24, .8, .25, 200, .7); },
    tip: (to, t) => { creak(to, t + .25, .5, 1.35); for (const [at, v, r] of [[.45, .55, 1.35], [.68, .4, 1.6], [.8, .25, 1.5]]) knockWood(to, t + at, v, r); },
    mercy: (to, t) => { creak(to, t, .8, .8); creak(to, t + .9, .55, .62); },
    latch: (to, t) => { hiss(t, .02, .3, 4000, 1, 'highpass', to); tone(t, 2250, .05, .14, 'square', to, 1800); tone(t + .045, 3350, .18, .08, 'triangle', to); sample('plate', to, .25, { t: t + .04, rate: 2.3 }); },
    free: (to, t) => { stoneSlide(to, t + .15, 1.1, .65, 1.6); boom(to, t + 1.65, .3, 70, .4); },
    gutter: (to, t, e) => {
      if (e.n > 1) return waterworks(to, t);
      creak(to, t, .8, .6); for (const [at, v] of [[.45, .5], [.85, .3], [1.15, .16]]) { knockWood(to, t + at, v, 1.5); creak(to, t + at + .05, v * .6, 1.1); }
    },
    board: (to, t) => { knockWood(to, t, .95, .7); boom(to, t, .45, 90, .4); sample('plate', to, .25, { t: t + .02, rate: .7 }); },
    niche: (to, t) => { // armour closes round him: the stand-in of the armour elsewhere, and a plate
      metal(to, t, .09, .45, [310, 517, 843, 1290]); hiss(t, .2, .3, 3000, .6, 'bandpass', to); sample('plate', to, VOL.plate * .8, { t: t + .09, rate: .95 });
    },
    rev: (to) => work('brushSign', 'rattle2', to),
    brush: (to, t, e) => e.spin ? work('brushBack', 'knock', to) : knock(to, .35, 1.2, t),
    polhit: (to) => sample('bonk', to, VOL.bonk * .8, { rate: 1.2 }, at => tone(at, 240, .15, .3, 'triangle', to, 120)),
    hen: (to, t) => squeak(to, t), squeak: (to, t, e) => squeak(to, t, e.soft),
    press: (to) => work('pressHiss', 'sneeze', to), stamp: (to) => work('pressStamp', 'bonk', to), gulp: (to) => work('gulp', 'safeOpen', to),
    spook: (to) => work('ghostWail', 'sneeze', to),
    steal: (to, t, e) => e.r === 3 ? work('ghostLaugh', 'laugh', to, { t: t + .2 }) : work('nibGiggle', 'hm', to, { t: t + .2 }),
    slip: (to) => work('nibGiggle', 'hm', to), snigger: (to) => work('nibSnigger', 'hm', to),
    laugh: (to) => sample('laugh', to, .8, {}, at => LAUGHS[0].beats.forEach(b => clack(to, at + b, 2, .1, .02))), // the head, told by its laugh
    catch: (to) => sample('bonk', to, VOL.bonk * .7, { rate: 1.4 }, at => clack(to, at, 3, .08)), gothead: (to, t) => SOUNDS.home(to, t),
    step: (to) => step(to, .2),
    jump: (to, t) => { clack(to, t, 2, .05); tone(t, 190, .14, .12, 'triangle', to, 420); },
    land: (to, t) => { step(to, .3); tone(t, 90, .12, .25, 'sine', to, 45); },
    throw: (to) => sample('throw', to, .5, { rate: .94 + Math.random() * .12 }, t => { hiss(t, .22, .25, 700, 2, 'bandpass', to, 2600); tone(t, 420, .2, .1, 'triangle', to, 780); }),
    knock: (to, t, e) => knock(to, .2 + .5 * Math.min(1, (e.v ?? 8) / 14), .9 + Math.random() * .2, t),
    recall: (to, t) => hiss(t, .4, .2, 2400, 3, 'bandpass', to, 600),
    home: (to) => sample('catch', to, .55, {}, t => { tone(t, 240, .1, .3, 'triangle', to, 120); tone(t + .05, 620, .16, .12, 'sine', to); tone(t + .11, 930, .22, .12, 'sine', to); }),
    kill: (to, t, e) => { if (e?.k === 'polisher') return work('polisherBreak', 'armour', to); hiss(t, .35, .3, 900, .8, 'bandpass', to, 200); clack(to, t, 4, .1); tone(t, 520, .3, .13, 'square', to, 90); },
    armour: (to, t, e) => {
      if (!e?.gold) return sample('armour', to, .8, {}, at => { for (const f of [310, 517, 843, 1290]) tone(at, f * (1 + Math.random() * .1), .5, .13, 'square', to); hiss(at, .2, .4, 3000, .6, 'bandpass', to); });
      // Gold comes off brighter and thinner than armour: the pieces ring as they fall.
      sample('armour', to, .5, { rate: 1.45 }, at => hiss(at, .2, .35, 4200, .8, 'bandpass', to));
      [2093, 1760, 1568, 1175, 988].forEach((f, i) => tone(t + .03 + i * .07, f, .35, .09, 'triangle', to, f * .93));
    },
    die: (to, t) => { clack(to, t, 20, .12, .045); tone(t, 330, .8, .22, 'sawtooth', to, 55); },
    respawn: (to, t) => { clack(to, t, 14, .06, .03); tone(t, 90, .7, .14, 'triangle', to, 480); },
    check: (to, t) => jingle(to, t, [62, 65, 69, 74], .08, .7, .14),
    screech: (to, t) => tone(t, 2300, .2, .07, 'sawtooth', to, 1400),
    crumble: (to, t, e) => e.smash ? SOUNDS.crash(to, t) : e.awning ? sample('awning', to, VOL.awning, { rate: .94 + Math.random() * .12 }, at => hiss(at, .9, .3, 900, .8, 'bandpass', to, 250)) : hiss(t, .5, .25, 400, 1, 'bandpass', to),
    crash: (to) => sample('crumble', to, .9, { rate: .9 }, t => { hiss(t, .5, .6, 300, .5, 'lowpass', to); tone(t, 80, .3, .5, 'sine', to, 30); }),
    sneeze: (to) => sample('sneeze', to, .9, {}, t => { hiss(t, .5, .15, 500, 2, 'bandpass', to, 1500); hiss(t + .55, .45, .6, 1800, .7, 'bandpass', to, 300); }),
    lightning: (to, t, e) => thunder(sfx, t + (e.giant ? 1.2 : .35 + Math.random() * .7), !!e.giant),
    thunder: (to, t) => thunder(to, t, false),
    lever: (to, t) => { tone(t, 240, .16, .25, 'square', to, 160); knock(to, .4, .7, t + .08); },
    gate: (to, t, e) => inWorks ? work(e.open ? 'gateRise' : 'gateFall', 'gate', to) : sample('gate', to, e.open ? .6 : .85, { rate: e.open ? .82 : 1 }, at => { for (let i = 0; i < 7; i++) tone(at + i * (e.open ? .11 : .04), 190 + Math.random() * 260, .12, .18, 'square', to); tone(at + .4, 70, .4, .4, 'sine', to, 40); }),
    wallhit: (to, t, e) => { knock(to, .8, 1 - .12 * (e.n ?? 1), t); hiss(t + .05, .35, .2, 500, 1, 'bandpass', to); },
    secret: (to, t) => { sample('crumble', to, .9, {}, at => hiss(at, .9, .5, 320, .5, 'lowpass', to)); jingle(to, t + .6, [74, 77, 81, 86, 89], .11, 1.2, .1); },
    tooth: (to) => sample('tooth', to, .6, {}, t => { clack(to, t, 1, .1); jingle(to, t + .08, [86, 93], .09, .8, .12); }),
    formation: (to, t, e) => { // the Buffing Line comes down on hooks, without coffins
      if (e.who === 'buffing' && e.st !== 'done') { if (e.st === 'enter') work('hooksLower', 'gate', to); }
      else if (e.st === 'enter' || e.st === 'fight') { coffin(to, t, .8, .85); coffin(to, t + .42, .9, .8); chime(t + .1, 98, .12, 3, to); }
      else if (e.st === 'done') jingle(to, t, [57, 62, 66, 69, 74], .11, 1.4, .12);
    },
    bite: (to, t, e) => { // on a washing line the washing snaps with it
      sample('bite', to, VOL.bite, { rate: .96 + Math.random() * .08 }, at => clack(to, at, 2, .14));
      if (e.cloth) sample('cloth', to, VOL.cloth, { t: t + .06, rate: .92 + Math.random() * .16 }, at => hiss(at, .25, .2, 1800, .8, 'bandpass', to, 500));
    },
    // The Tacker: the gun winds up (the warning), shoots, and the nail knocks into wood or rings off a wall (e.wood, view/finds.js).
    tackwind: (to) => sample('nailUp', to, VOL.nailUp, {}, at => tone(at, 260, .7, .09, 'sawtooth', to, 1500)),
    tack: (to) => sample('nail', to, VOL.nail, { rate: .95 + Math.random() * .1 }, at => { hiss(at, .09, .5, 2400, .8, 'bandpass', to, 600); tone(at, 180, .1, .3, 'square', to, 60); }),
    nailstick: (to, t, e) => sample(e.wood ? 'nailWood' : 'nailClank', to, e.wood ? VOL.nailWood : VOL.nailClank, { rate: .92 + Math.random() * .16 }, at => e.wood ? knock(to, .3, 1.4, at) : tone(at, 2900, .3, .08, 'square', to, 2400)),
    // Nib: "Hm." over the skull, his till at a sale, the same word lower when there is nothing to be had.
    valuation: (to, t) => sample('hm', to, VOL.hm, { t: t + .15 }, at => tone(at, 190, .35, .14, 'triangle', to, 150)),
    sale: (to, t, e) => {
      if (e.ok) { sample('till', to, VOL.till, {}, at => jingle(to, at, [84, 91], .08, .6, .12)); return sample('coin', to, VOL.coin * .8, { t: t + .12, rate: .9 }, at => tone(at, 1500, .16, .08, 'sine', to)); }
      if (e.why !== 'owned') sample('hm', to, VOL.hm, { rate: .8 }, at => { tone(at, 150, .2, .16, 'triangle', to); tone(at + .22, 110, .3, .16, 'triangle', to); });
    },
    // Out of a grave of the quarter it comes slower. The cemetery's graves stay silent, as they were.
    plea: (to, t, e) => { if (e.id === 'peg' || e.id === 'horseshoe') sample('hm', to, VOL.hm * .7, { rate: .62 }, at => tone(at, 120, .6, .12, 'sine', to, 95)); },
    rattle: (to, t, e) => { // one at a time; only a harder one cuts in
      const k = rattleKind(e.v ?? 1); if (t - rattleAt < (k === 1 ? .22 : .4) && k <= rattled) return; rattleAt = t; rattled = k;
      sample('rattle' + k, to, VOL.rattle, { rate: .94 + Math.random() * .12 }, at => clack(to, at, 2 + k, .03 * k, .025));
    },
    leap: (to, t) => { SOUNDS.jump(to, t); sample('rattle1', to, VOL.rattle * .8, { rate: 1.15 }); },
    stand: (to, t) => { knock(to, .3, 1.35, t); step(to, .18); },
    kick: (to, t, e) => { knock(to, .22, .7, t); hiss(t, .12, .14, 500, 1, 'bandpass', to, 1700); if (e.boot) sample('throw', to, .4, { rate: .68 }); },
    stun: (to) => sample('bonk', to, VOL.bonk, { rate: .95 + Math.random() * .1 }, at => { tone(at, 180, .2, .4, 'triangle', to, 90); clack(to, at, 3, .08); }),
    shod: (to) => step(to, .35),
    coin: (to, t) => { // coins taken one after another climb in pitch
      coinRun = t - coinAt < 1.5 ? Math.min(12, coinRun + 1) : 0; coinAt = t;
      sample('coin', to, VOL.coin, { rate: 2 ** (coinRun / 24) }, at => tone(at, 1900 * 2 ** (coinRun / 24), .18, .1, 'sine', to));
    },
    good: (to) => sample('tooth', to, VOL.good, { rate: .8 }, at => jingle(to, at, [74, 81], .09, .6, .1)),
    thanks: (to) => sample('thanks', to, VOL.thanks, {}, at => jingle(to, at, [74, 78, 81], .1, 1, .1)),
    knocksafe: (to, t, e) => sample('safeKnock', to, VOL.safeKnock, { rate: 1 + .02 * ((e.n ?? 1) - 1) }, at => knock(to, .7, .7, at)),
    safe: (to, t, e) => {
      if (e.open) return sample('safeOpen', to, VOL.safeOpen, {}, at => { knock(to, .7, .6, at); hiss(at + .2, 1.2, .2, 300, 2, 'bandpass', to, 900); });
      for (const [d, r] of [[0, .66], [.17, .56]]) sample('safeKnock', to, VOL.safeKnock * .8, { t: t + d, rate: r }, at => knock(to, .4, .5, at)); // wrong number: two dull ones
    },
    offer: (to, t, e) => {
      if (!e.ok) return knock(to, .35, .6, t);
      // Every coin clinks as it drops in, each a little higher; then the box answers.
      for (let i = 0; i < PRICE; i++) { const at = t + PAY.flight + i * PAY.apart, rise = 2 ** (i / 15); sample('coin', to, VOL.coin * .55, { t: at, rate: .8 * rise }, u => tone(u, 1300 * rise, .09, .09, 'sine', to)); }
      knock(to, .5, .8, t + PAY.answer);
      if (e.gold) { jingle(to, t + PAY.answer + .05, [72, 76, 79, 84], .07, .8, .11); jingle(to, t + PAY.answer + PAY.motes, [84, 88, 91, 96, 100], PAY.sweep / 5, 1.1, .08); return; }
      sample('armour', to, .65, { t: t + PAY.answer + PAY.plates, rate: 1.05 }, at => { for (const f of [392, 587, 988]) tone(at, f, .4, .09, 'square', to); });
    },
    // Below: the fall into the dark (not the way out), the head into water, the black wave, and the stones knocking as they rise.
    below: (to, t, e) => { if (e.in) hiss(t, .8, .35, 1100, .9, 'bandpass', to, 160); },
    splash: (to, t) => { plunge(to, t, .35); bubbles(to, t + .3, .09, 6); },
    rinse: (to, t) => { plunge(to, t, .4); hiss(t + .1, 1.1, .35, 2400, .6, 'lowpass', to, 180); bubbles(to, t + .5, .06); },
    ghosts: (to, t, e) => { if (e.on) for (let i = 0; i < 3; i++) knock(to, .4, .55 - .04 * i, t + .1 + .24 * i); },
    // ---- N2. The door: the first low throw only rocks it (it swings, creaks to rest, nothing shuts), the second turns it
    // (a latch, the door rolling on its brass rail, and it stands open).
    turn: (to, t, e) => {
      if (e.n === 1) { for (const [at, v, r] of [[.04, .75, .8], [.6, .45, .95], [1.15, .26, .82], [1.75, .15, .6]]) creak(to, t + at, v, r); breath(to, t, 1.2, .09, 320, 1.2, 'bandpass', 180); return; }
      SOUNDS.latch(to, t);
      breath(to, t + .05, 1.75, .3, 260, .9, 'lowpass', 900); creak(to, t + .1, .6, 1.1);
      for (let i = 0; i < 12; i++) slice('rattle1', to, .2, t + .1 + i * .13, .75 + i * .03, .1 + (i % 4) * .12, .08, at => clack(to, at, 1, .06));
      for (const [m, at] of [[74, 1.35], [81, 1.55]]) tone(t + at, hz(m), .9, .08, 'sine', to, 0, .03);
    },
    // Through: the door comes round behind him, and far off somebody stamps a paper. Out: a creak and the door.
    inside: (to, t, e) => {
      if (!e.in) { creak(to, t, .55, 1.2); return knockWood(to, t + .4, .4, .75); }
      knockWood(to, t, .55, .65);
      const far = filter('lowpass', 750, .7, to); knockWood(far, t + 1, .75, .55); boom(far, t + 1, .3, 110, .25);
    },
    basket: (to, t) => { creak(to, t, .5, 1.5); breath(to, t + .1, .8, .14, 500, 1.5, 'bandpass', 1400); for (const [at, v] of [[.05, .45], [.75, .3]]) knockWood(to, t + at, v, 1.7); },
    crunch: (to, t) => { for (const [at, v] of [[0, .6], [.05, .4], [.12, .5], [.21, .3]]) { hiss(t + at, .03, v, 2400, 2, 'bandpass', to); tone(t + at, 340, .04, v * .4, 'triangle', to, 190); } },
    tile: (to, t) => {
      hiss(t, .14, .45, 3200, .8, 'highpass', to); knockWood(to, t, .8, 1.6); clack(to, t + .03, 7, .11, .03);
      for (let i = 0; i < 5; i++) hiss(t + .2 + i * .09, .04, .14 * (1 - i / 6), 1800 - i * 220, 3, 'bandpass', to);
    },
    shroud: (to, t) => { sample('cloth', to, .9, { t, rate: .55 }, at => breath(to, at, .45, .3, 1400, .8, 'bandpass', 400)); boom(to, t + .05, .3, 85, .35); breath(to, t + .1, .6, .12, 700, .8, 'lowpass', 220); },
    wage: (to, t) => {
      for (let i = 0; i < 3; i++) sample('coin', to, VOL.coin, { t: t + i * .09, rate: 1 + i * .12 }, at => tone(at, 1500 + 200 * i, .14, .09, 'sine', to));
      jingle(to, t + .3, [74, 78, 81, 86], .12, .9, .13);
    },
    gilded: (to, t) => { jingle(to, t + .12, [81, 85, 88, 93, 97], .07, .9, .12); sample('plate', to, .3, { t, rate: 1.6 }, at => metal(to, at, .03, .4, [988, 1480, 2217])); },
    // The stone figure and his cloak: its arm and the cloth pulled, the duck, cloth on the floor, flung, back on his neck.
    cloak: (to, t, e) => {
      const cloth = (v, rate, at = t) => sample('cloth', to, v, { t: at, rate }, u => breath(to, u, .3 / rate, v * .35, 1600 * rate, .8, 'bandpass', 500));
      if (e.st === 'taken') { stoneSlide(to, t, .5, .9, .45); cloth(.8, 1.05, t + .2); }
      else if (e.st === 'duck') { stoneSlide(to, t, .45, 1.5, .25); boom(to, t + .2, .3, 90, .25); }
      else if (e.st === 'slipped') { cloth(.45, .6); breath(to, t + .1, .35, .1, 600, .8, 'lowpass', 200); }
      else if (e.st === 'flung') { breath(to, t, .55, .2, 500, 1.5, 'bandpass', 2400); cloth(.6, 1.3, t + .1); }
      else cloth(.55, .85);
    },
    boarded: (to, t) => { knockWood(to, t, .8, .7); plunge(to, t + .05, .3); creak(to, t + .25, .4, .9); },
    landed: (to, t) => { breath(to, t, .4, .2, 600, 1.2, 'bandpass', 1900); knockWood(to, t, .5, 1.1); plunge(to, t + .45, .22); },
    peep: (to, t) => { creak(to, t, .5, 1.9); grumble(to, t + .25, .09, [[0, .14, 190, 210], [.2, .32, 220, 330]]); }, // hm?
    // The vault's rings that bear weight (sim/weights.js): the thin chain runs over its pulleys, and what it moves.
    weighed: (to, t, e) => {
      for (let i = 0; i < 9; i++) slice('rattle2', to, .5, t + i * .07, 1.5 + (i % 3) * .08, .47, .06, at => clack(to, at, 1, .08));
      if (e.id === 'hall') { stoneSlide(to, t + .05, .45, 1.5, .55); knockWood(to, t + .6, .9, .8); boom(to, t + .6, .25, 90, .4); }
      else { stoneSlide(to, t + .05, .9, .7, .9); boom(to, t + .65, .4, 58, .8); }
    },
    // The attendant: his lid, a small cough before he speaks, the brush, the armour, the lid again.
    valet: (to, t, e) => {
      if (e.st === 'lid') { creak(to, t, .7, 1.2); knockWood(to, t + .42, .45, 1.5); }
      else if (e.st === 'up') grumble(to, t, .12, [[0, .12, 150, 165], [.18, .24, 170, 130]]); // ahem
      else if (e.st === 'brush') for (let i = 0; i < 11; i++) hiss(t + .05 + i * .383, .2, i % 2 ? .16 : .24, i % 2 ? 3400 : 2600, 1.1, 'bandpass', to, i % 2 ? 2200 : 4200);
      else if (e.st === 'armour') { metal(to, t, .07, .4, [330, 560, 910, 1370]); sample('plate', to, VOL.plate * .7, { t: t + .07, rate: 1.05 }); }
      else if (e.st === 'down') breath(to, t, .9, .09, 900, .9, 'bandpass', 350); // a sigh
      else { creak(to, t - .3, .35, 1.6); knockWood(to, t, .9, 1); boom(to, t, .25, 100, .3); }
    },
    // Whoever is in the closet: a cough, his word for it, the door's fall; the purse is coins.
    privy: (to, t, e) => {
      if (e.st === 'cough') { for (const [at, v] of [[.22, .5], [.46, .34]]) { hiss(t + at, .11, v, 750, 1.4, 'bandpass', to, 420); grumble(to, t + at, v * .3, [[0, .11, 135, 90]]); } knockWood(to, t + .02, .5, 1.4); }
      else if (e.st === 'busy') { for (let i = 0; i < 4; i++) knockWood(to, t + i * .07, .5 - i * .07, 1.7 - (i % 2) * .2); grumble(to, t + .2, .34, [[0, .1, 190, 215], [.14, .2, 265, 250], [.38, .2, 215, 150]]); }
      else if (e.st === 'fall') {
        creak(to, t, .8, 1.5); knockWood(to, t + .42, 1, .6); boom(to, t + .44, .6, 80, .6); hiss(t + .44, .25, .3, 900, .7, 'lowpass', to);
        knockWood(to, t + 1, 1, .45); boom(to, t + 1, .7, 60, 1); for (const [at, v, r] of [[1.08, .5, 1.2], [1.2, .3, 1.5]]) knockWood(to, t + at, v, r);
      } else for (let i = 0; i < 10; i++) sample('coin', to, VOL.coin * .7, { t: t + i * .07 + .55, rate: .9 + i * .045 }, at => tone(at, 1500 + 110 * i, .1, .08, 'sine', to));
    },
    egg: (to, t, e) => {
      if (e.id === 'hen') squeak(to, t + .1);
      else if (e.id === 'boards') { // the boards splinter
        for (const [at, v, r] of [[0, .9, 1.2], [.08, .6, 1.55], [.2, .4, .9], [.42, .25, 1.35]]) { knockWood(to, t + at, v, r); hiss(t + at, .05, v * .25, 2600, 1, 'bandpass', to); }
      }
      else if (e.id === 'blinds') { // over the sill with him, and his frame stays on one hinge
        grumble(to, t, .1, [[0, .8, 320, 120]]); for (const [at, v, r] of [[.1, .6, 1.4], [.26, .4, 1.7]]) knockWood(to, t + at, v, r); creak(to, t + .35, .45, 1.45);
      }
      else if (e.id === 'visor') { // the hinge squeaks open, and something inside is tired
        creak(to, t, .6, 1.7); tone(t, 760, .35, .09, 'sawtooth', to, 1180, .08); tone(t + .42, 1100, .3, .07, 'sawtooth', to, 700, .08);
        breath(to, t + .95, 1.3, .16, 800, 1.2, 'bandpass', 300); grumble(to, t + 1, .06, [[0, 1, 165, 95]]);
      }
      else if (e.id === 'tenant') grumble(to, t + 1.1, .25, [[0, .2, 115, 128], [.27, .2, 105, 112], [.56, .55, 165, 82]]); // who lies there is indignant
      else if (e.id === 'porter') { hiss(t, 1.4, .24, 240, 2, 'bandpass', to, 130); coffin(to, t + .05, .4, .55); coffin(to, t + 1.05, .5, .5); } // stone grinds up
      else if (e.id?.startsWith('ladder-')) for (let i = 0; i < 8; i++) { coffin(to, t + i * .13, .5, 1.25 - .05 * i + Math.random() * .1); if (i % 3 === 0) sample('rattle2', to, VOL.rattle * .5, { t: t + i * .13 }); }
      else if (e.id === 'cock') sample('cock', to, VOL.cock, {}, at => tone(at, 900, .6, .1, 'sawtooth', to, 1400));
      else if (e.id === 'hatch') { // the delivery flap swings, and behind it the counterweight opens the hatch
        sample('flap', to, VOL.flap, {}, at => knock(to, .4, .8, at)); sample('hatch', to, VOL.hatch, { t: t + .35 }, at => coffin(to, at, .6, .7));
      } else if (e.id === 'pin') jingle(to, t + .5, [81, 88, 93], .09, 1, .12); // she pays with her pin
      else if (e.id === 'ruler') for (let i = 0; i < 3; i++) sample('nailWood', to, VOL.nailWood, { t: t + i * .11, rate: .7 + i * .08 }, at => clack(to, at, 1, .1)); // the angel's ruler unfolds
    },
    post: (to, t, e) => { if (e.ok) return coffin(to, t, .7, .9); coffin(to, t, .4, 1.3); coffin(to, t + .18, .35, 1.2); },
    block: (to, t, e) => fighting && !e.by ? iron(to, t, .6) : e.by === 'hat' ? sample('plate', to, VOL.plate, {}, at => chime(at, 620, .12, .8, to)) : coffin(to, t, .9, 1),
    pallhit: (to, t) => { coffin(to, t, .8, 1.35); clack(to, t + .03, 4, .08); },
    // A crossing: the hooves come nearer for as long as the warning lasts, the last of them loudest as it bursts out.
    hooves: (to, t, e) => { const n = near(e, street), { warn } = quarter.CROSSINGS[e.i ?? 0]; for (const [k, at, f] of [['hoovesFar', 0, .25], ['hoovesNear', warn * 7 / 24, .5], ['hoovesPass', warn * 7 / 16, 1]]) sample(k, n, VOL.hooves, { t: t + at }, when => { for (let i = 0; i < 8; i++) knock(n, .35 * f, .55 + i % 2 * .1, when + i * .17); }); },
    // Madame Splint. Her signals are heard from across the street: they keep their side, not their distance.
    horn: (to, t, e) => { if (e.n !== 1) return; const n = near(e, street); sample('horn', n, VOL.horn, {}, at => { for (const d of [0, SPLINT.horn / 2]) { tone(at + d, 196, .7, .3, 'sawtooth', n, 208, .06); tone(at + d, 294, .7, .18, 'square', n, 311, .06); } }); }, // one file for both blasts
    charge: (to, t, e) => { const n = near(e, street); sample('hoovesPass', n, VOL.hooves, { offset: .8 }, at => { for (let i = 0; i < 6; i++) knock(n, .3, .6, at + i * .13); }); sample('snort', n, VOL.snort, {}, at => hiss(at, .5, .35, 600, 1, 'bandpass', n, 250)); },
    brake: (to, t, e) => { const n = near(e); sample('brake', n, VOL.brake, {}, at => hiss(at, .9, .3, 2600, 3, 'bandpass', n, 900)); },
    ready: (to, t, e) => { // which coffin comes: a knock at the floor for a low one, a creaking lid for a raised one
      const n = near(e); if (e.raised) return sample('lidCreak', n, VOL.lidCreak, {}, at => { tone(at, 230, .55, .2, 'sawtooth', n, 640, .1); hiss(at, .5, .12, 1500, 6, 'bandpass', n, 2600); });
      sample('floorKnock', n, VOL.floorKnock, {}, at => { knock(n, .8, .6, at); knock(n, .7, .6, at + .22); });
    },
    cargo: (to, t, e) => { const n = near(e); sample('coffinSlide', n, VOL.coffinSlide, { rate: e.raised ? 1.15 : 1 }, at => hiss(at, 1.1, .3, e.raised ? 900 : 420, 1, 'bandpass', n)); },
    slump: (to, t) => { sample('brake', to, VOL.brake, { rate: .8 }, at => hiss(at, .8, .35, 1800, 3, 'bandpass', to, 500)); sample('slumped', to, VOL.slumped, { t: t + .15 }, at => { knock(to, .7, .5, at); clack(to, at + .05, 4, .1); }); },
    bosshit: (to) => sample('bonk', to, VOL.bonk, { rate: .72 }, at => { tone(at, 150, .25, .45, 'triangle', to, 70); clack(to, at, 3, .1); }),
    phase: (to, t, e) => { if (!(e.n > 1)) return; const n = near(e); sample('snort', n, VOL.snort, { rate: .85 }, at => hiss(at, .5, .35, 600, 1, 'bandpass', n, 250)); sample('crumble', n, .6, { t: t + .15 }, at => coffin(n, at, .8, .8)); },
    // The chain trainer: a station done rings a small bell (the countdown's, higher); what hangs at a ring tears loose
    // with a rattle of chain and lands with its weight.
    drill: (to, t, e) => { if (e?.what === 'done') sample('knell', to, .3, { t: t + .05, rate: 2.2, offset: KNELL.skip }, at => chime(at, 620, .07, 1.3, to)); },
    force: (to, t) => { breath(to, t, .4, .2, 450, .8, 'bandpass', 1700); }, // the cloak lifts; the note of it follows the tick
    pull: (to, t, e) => { crack(to, t); if (e.id === 'arm') return ARM.pull(to, t); sample('rattle3', to, VOL.rattle, { rate: .78 }, at => clack(to, at, 6, .09, .03)); sample('crumble', to, .3, { t: t + .1, rate: 1.35 }, at => hiss(at, .35, .2, 500, 1, 'bandpass', to)); },
    settle: (to, t, e) => { thud(to, t); if (e.id === 'arm') return ARM.settle(to, t); sample('crumble', to, .7, { rate: .72 }, at => hiss(at, .5, .4, 300, .5, 'lowpass', to)); sample('rattle2', to, VOL.rattle * .7, { t: t + .04, rate: .7 }, at => clack(to, at, 4, .07)); tone(t, 78, .35, .4, 'sine', to, 34); },
    buried: (to, t, e) => { const n = near(e); sample('graveFall', n, VOL.graveFall, {}, at => { knock(n, .9, .4, at); hiss(at, 1.4, .5, 300, .6, 'lowpass', n); knock(n, .8, .45, at + 1.9); }); },
  };

  // One stroke of the countdown whenever the last one is long enough ago. k = 0: it is over, cut what still rings.
  function knell(k, now) {
    if (!k) { if (strokes.length) { for (const s of strokes) { s.gain.cancelScheduledValues(now); s.gain.setTargetAtTime(0, now, .05); } strokes = []; hallG.gain.setTargetAtTime(0, now, .12); } nextStroke = 0; return; }
    knellLp.frequency.setTargetAtTime(500 * 14 ** k, now, .3); if (!nextStroke) nextStroke = now + .6;
    nextStroke = Math.min(nextStroke, now + knellGap(k)); if (now < nextStroke) return;
    hallG.gain.setTargetAtTime(.5, now, .02); const g = gain(1, knellG), v = KNELL.soft + (KNELL.loud - KNELL.soft) * k * k; for (const s of strokes) s.gain.setTargetAtTime(0, now, .5); strokes = [...strokes.slice(-3), g];
    sample('knell', g, v, { t: now, rate: KNELL.rate, offset: KNELL.skip }, t => chime(t, KNELL.f, v * .2, 3, g)); nextStroke = now + knellGap(k);
  }

  // Silence, the blow, a long low hum and the room. Everything else is cut first and stays away.
  function toll() {
    if (tollAt >= 0) return;
    const now = A.currentTime, hit = now + .04 + SILENCE, B = BELL, to = gain(1, bellBus);
    tollAt = now; bellNodes = [to];
    duck.gain.cancelScheduledValues(now); duck.gain.setValueAtTime(duck.gain.value, now); duck.gain.linearRampToValueAtTime(0, now + .04);
    // the samples start with a little silence of their own: skip it, so the blow lands exactly on `hit`
    sample('bell', to, B.gain, { t: hit, offset: B.skip }, () => chime(hit, B.f, .12, 11, to));
    // hum: two slightly detuned pairs an octave apart, swelling just behind the blow
    for (const [k, a, d] of [[1, 1, 15], [.5, .7, 18]]) for (const df of [-.23, .23]) tone(hit, B.f * k + df, d, B.hum * a * .5, 'sine', to, 0, .12);
    tone(hit, 74, 1.6, B.sub, 'sine', to, 31, .006); // the sub hit
    hiss(hit, .22, B.sub * .5, 1400, .5, 'lowpass', to); // the clapper's weight
  }

  function release(force) {
    const now = A.currentTime;
    if (tollAt < 0 || (!force && now < tollAt + SILENCE + 1)) return;
    tollAt = -1;
    for (const n of bellNodes) n.gain.setTargetAtTime(0, now, .3);
    duck.gain.cancelScheduledValues(now); duck.gain.setValueAtTime(duck.gain.value, now); duck.gain.linearRampToValueAtTime(1, now + 1.5);
  }

  return {
    start: safe(() => {
      if (A) { A.resume?.()?.catch?.(() => {}); return; }
      const C = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!context && !C) return;
      A = context || new C(); build();
      A.resume?.()?.catch?.(() => {});
      ready = Promise.all(Object.keys(FILES).filter(k => !LATER.includes(k)).map(load));
    }),
    tick: safe((state = {}) => {
      if (!A) return;
      const now = A.currentTime;
      if (typeof state.x === 'number') listener = state.x;
      if (typeof state.y === 'number') listenerY = state.y;
      if (state.vaultNear && !vaultAsked) { vaultAsked = true; load('vault'); }
      const want = state.track || 'music';
      if ((want === 'daecher' || want === 'splint') && !roofAsked) { roofAsked = true; QUARTER.forEach(load); }
      inWorks = want === 'werke' || want === 'jagd'; if (inWorks && !worksAsked) { worksAsked = true; WORKS.forEach(load); }
      if (tollAt >= 0 && state.phase === 'play') release();
      lasting(state, now);
      // He can also be gone without a word: loaded, the test mode, a new life. Then what he still had to say goes with him.
      if (state.bailiff) heard = true; else if (heard) { heard = false; cut(dueBus, now); dueBus = actBus = null; }
      // The same for the pieces of the bell and what rang after them.
      splinter = !!state.splinter; if (state.peal) pealHeard = true; else if (pealHeard) { pealHeard = false; cut(pealBus, now); pealBus = null; }
      fighting = state.bailiff === 'fight' && !state.title && tollAt < 0;
      if (fighting && !march && buf.danger) { march = A.createBufferSource(); march.buffer = buf.danger; march.loop = true; march.playbackRate.value = MARCH; march.loopStart = PAD; march.loopEnd = PAD + LOOP.danger; march.connect(marchG); march.start(now, PAD); }
      else if (!fighting && march) { march.stop(now + 2); march = null; }
      marchG.gain.setTargetAtTime(fighting ? 1 : 0, now, fighting ? .1 : .35);
      // The moment and the shut tomb can also end without an event: left, loaded, or he is somewhere else all at once.
      if (moment && state.phase && state.phase !== 'gift') { cut(giftBus, now); giftBus = null; duckFor(false, now); }
      if (shutIn && (listener < ROOM.x0 - .7 || listener > ROOM.x1 + .7 || listenerY > ROOM.y1 + 1 || listenerY < -1)) shutIn = false;
      // the curtain's file is the quarter's: it is fetched when he comes near the empty frame, the frieze or the roofs
      if (!clothAsked && (state.track || 'music') === 'music' && (state.aloft || Math.abs(listener - FRAME.x) < 20 && Math.abs(listenerY - FRAME.y) < 12 || Math.abs(listener - FRIEZE) < 24 && Math.abs(listenerY) < 8)) { clothAsked = true; load('cloth'); }
      danger = clamp(Number(state.danger) || 0, 0, 1); rainAmount = clamp(Number(state.rain) || 0, 0, 1);
      // equal-power crossfade; if the danger file is missing the main track stays and the synth drums join it
      // the boss has his own track, from its first bar; without the file the danger layer stands in for it
      const fight = want === 'splint', on = fight && !!buf.splint ? 1 : 0, roof = !on && (fight || want === 'daecher') && buf.daecher ? 1 : 0;
      const chase = want === 'jagd' && buf.jagd ? 1 : 0, shop = want === 'werke' && buf.werke ? 1 : 0; // without its file 'werke' leaves the first track, 'jagd' brings in the danger layer
      if (chase && !chasing) { jagd?.stop(); jagd = looped('jagd'); }
      chasing = !!chase;
      if (on && !boss) { splint?.stop(); splint = looped('splint'); }
      boss = !!on;
      const d = missing.has('danger') || on || chase ? 0 : fight && missing.has('splint') || want === 'jagd' && missing.has('jagd') ? 1 : danger;
      const c = clamp(Number(state.choir) || 0, 0, 1), k = clamp(Number(state.knell) || 0, 0, 1), room = (1 - .35 * c) * (1 - .5 * k) * (state.hush || state.aloft || fighting ? 0 : 1) * (state.below ? .35 : 1); // the music makes way
      under(state, now); workshop(state, now); voices(state, now);
      heaving(typeof state.force === 'number' && state.phase === 'play' && !state.title && tollAt < 0 && !muted ? state.force : null, now);
      const deep = state.vault && buf.vault ? 1 : 0, calm = Math.cos(d * Math.PI / 2) * room; // down below the waltz takes over
      mainG.gain.setTargetAtTime(calm * (1 - deep) * (1 - roof) * (1 - on) * (1 - shop) * (1 - chase), now, .6); werkeG.gain.setTargetAtTime(calm * shop, now, .6); jagdG.gain.setTargetAtTime(calm * chase, now, .6); roofG.gain.setTargetAtTime(calm * roof, now, .6); splintG.gain.setTargetAtTime(on * room, now, .6); vaultG.gain.setTargetAtTime(calm * deep, now, .6); dangerG.gain.setTargetAtTime(Math.sin(d * Math.PI / 2) * room, now, .6);
      if (c && !strokes.length) hallG.gain.setTargetAtTime(.5, now, .1);
      choirG.gain.setTargetAtTime(c * .9, now, c ? .5 : .12); choirLp.frequency.setTargetAtTime(700 * 8 ** c, now, .4); choirSend.gain.setTargetAtTime(.9 - .55 * c, now, .4); if (tollAt < 0) knell(k, now);
      if (state.laugh && !laughG) { laughG = gain(1, sfx); sample(state.laugh === 2 ? 'laugh2' : 'laugh', laughG, state.laugh === 2 ? .62 : .75, {}, at => LAUGHS[state.laugh === 2 ? 1 : 0].beats.forEach((b, i) => clack(laughG, at + b, 2, .14 - i * .006, .02))); } else if (!state.laugh && laughG) { laughG.gain.setTargetAtTime(0, now, .02); laughG = null; }
      lp.frequency.setTargetAtTime(state.away ? 420 : shutIn ? 650 : state.below ? 900 : 16000, now, state.away ? .12 : .05);
      revSend.gain.setTargetAtTime(state.roof || state.below || shutIn ? .5 : .06, now, .25);
      const r = rainAmount * (state.roof ? .3 : 1) * (shutIn ? .5 : 1) * (moment ? .3 : 1) * (state.aloft ? 0 : 1);
      rainG.gain.setTargetAtTime(r * (state.breath ? .2 : .7), now, state.breath ? .15 : .4); synthRainG.gain.setTargetAtTime(r * (state.breath ? .02 : .075), now, .4); // (a breath after the crash)
      rainLp.frequency.setTargetAtTime(shutIn ? 500 : state.roof ? 900 : 12000, now, .25);
      if (rainAmount > .5 && !state.aloft && tollAt < 0) { if (!nextThunder) nextThunder = now + 8 + Math.random() * 10; else if (now > nextThunder) { thunder(sfx, now, true); nextThunder = now + 18 + Math.random() * 18; } } else nextThunder = 0;
      if (tollAt < 0) sequence(now);
    }),
    play: safe((type, ev = {}) => {
      if (!A) return;
      if (type === 'toll') return toll();
      if (type === 'end') { if (tollAt >= 0) { const to = gain(1, bellBus); bellNodes.push(to); jingle(to, A.currentTime + SILENCE + 6, [62, 69, 74, 77, 81], .4, 3.5, .035); } return; }
      if (type === 'respawn') { release(); cut(hidden, A.currentTime); hidden = null; cut(pealBus, A.currentTime); pealBus = null; }
      if (type === 'lid' || type === 'mine') voiceOff(A.currentTime); // the sob and the counting stop there and then
      if (type === 'shut') shutIn = true; else if (type === 'free' || type === 'respawn') shutIn = false;
      if (type === 'gift') return gift(ev.k, A.currentTime); // at him, wherever that is
      if (type === 'bailiff') { fighting = ev.st === 'come'; if (fighting) release(true); } // the great bell must not ring into his music
      if (type === 'seal') sealed = ev.n;
      // Whatever ends an act takes its sound along; a new one begins on a clean bus.
      if (actBus && (type === 'spoilt' || type === 'billhit' || type === 'bailiff' || type === 'seal' && actK === 'magnet')) { cut(actBus, A.currentTime); actBus = null; }
      if (muted || tollAt >= 0 || !SOUNDS[type] || type === 'lightning' && down) return; // no storm under the ground
      // A coffin post ride is told where he arrives, before the ears have moved there: it is heard where he is.
      const into = HIDDEN.has(type) && !(type === 'egg' && !HUSHED.has(ev.id)) ? hidden ||= gain(1, street) : sfx;
      const bus = type === 'tool' || type === 'slam' ? act(A.currentTime) : BAILIFF.has(type) && (fighting || type !== 'block') ? dueBus ||= gain(1, street) : into;
      const at = type === 'post' && ev.ok ? sfx : ARRIVES.has(type) ? into : place(ev.x, ev.y, bus);
      SOUNDS[type](at, A.currentTime, ev); if (splinter && HITS.has(type)) ringSmall(at, A.currentTime + .03, RING.v);
    }),
    /** Leaves the ending: bell, hum and jingle fade at once, also those still to come. */
    leave: safe(() => { if (!A) return; release(true); heaving(null, A.currentTime); voiceOff(A.currentTime); shutIn = false; hidden = giftBus = null; aloftOff(A.currentTime); dueBus = actBus = null; cut(pealBus, A.currentTime); pealBus = null; fighting = heard = pealHeard = false; sealed = 0; march?.stop(); march = null; marchG.gain.setTargetAtTime(0, A.currentTime, .05); boatG = null; oar = -1; stride = shut = null; if (moment) duckFor(false, A.currentTime); wheelSt = null; gatesWas = new Map(); spun = new Set(); street.gain.setTargetAtTime(0, A.currentTime, .05); street = gain(1, sfx); }),
    /** Hidden tab: no sound and no work. */
    sleep: safe(on => { if (A) (on ? A.suspend?.() : A.resume?.())?.catch?.(() => {}); }),
    mute: safe(() => { muted = !muted; if (A) master.gain.setTargetAtTime(muted ? 0 : 1, A.currentTime, .05); return muted; }),
    /** Resolves when every file has loaded or been given up on. */
    get ready() { return ready; },
  };
}
