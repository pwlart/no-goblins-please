/**
 * Storm bridge: faster and driving, G minor. A galloping saw bass and a 3-3-2 kick push on, organ
 * stabs sit on the offbeats, the pulse lead climbs, the choir swells in the B and C sections and a
 * bell strikes like lightning at the start of each A phrase.
 *
 *   i: Gm Gm Gm D    a: Gm Eb F D    b: Cm Gm Eb D    c: Eb F D D    f (fill): Gm Eb F D
 */
import { arp, bell, choir, hat, kickDrum, organ, pulseLead, sawBass, snare, tom } from '../instruments';
import { bars, hits, lanes, line, midi, repeat, shift, struck } from '../notation';
import type { Note, Score } from '../score';

const instruments = {
  kick: kickDrum({ gain: 0.5, reverb: 0.12 }),
  snare: snare({ gain: 0.36, pan: 0.1, reverb: 0.25 }),
  hat: hat({ gain: 0.42, pan: -0.25, reverb: 0.12 }),
  tom: tom({ gain: 0.45, pan: 0.15, reverb: 0.25 }),
  bass: sawBass({ gain: 0.38, reverb: 0.05 }),
  organ: organ({ gain: 0.22, pan: -0.2, reverb: 0.3 }),
  pad: choir({ gain: 0.22, pan: 0.1, reverb: 0.4 }, 350),
  lead: pulseLead({ gain: 0.36, pan: 0.2, reverb: 0.28 }),
  glint: arp({ gain: 0.22, pan: -0.3, reverb: 0.3 }),
  bell: bell({ gain: 0.36, pan: 0.3, reverb: 0.5 }),
};

const BAR = 16;

/** One bar of gallop on `root`: an eighth and two sixteenths per beat, the octave on the last beat. */
const gallop = (root: string): Note[] => {
  const n = midi(root);
  const notes: Note[] = [];
  for (let beat = 0; beat < 4; beat++) {
    const m = beat === 3 ? n + 12 : n;
    notes.push(
      { step: 4 * beat, len: 2, midi: m, vel: 0.95 },
      { step: 4 * beat + 2, len: 1, midi: m, vel: 0.7 },
      { step: 4 * beat + 3, len: 1, midi: m, vel: 0.75 },
    );
  }
  return notes;
};

/** One bar of chord stabs on the eighth offbeats. */
const stabs = (chord: string): Note[] => line(`-:2 ${chord}:2 -:2 ${chord}:2 -:2 ${chord}:2 -:2 ${chord}:2`);

/** One bar of sixteenths up and down a four-note chord. */
const run = (chord: string): Note[] => {
  const [a, b, c, d] = chord.split(' ');
  return line(`${a} ${b} ${c} ${d} ${c} ${b} ${a} ${b} ${c} ${d} ${c} ${b} ${a} ${b} ${c} ${d}`, 1);
};

const GM = 'G3+Bb3+D4';
const EB = 'G3+Bb3+Eb4';
const F = 'A3+C4+F4';
const D = 'F#3+A3+D4';
const CM = 'G3+C4+Eb4';

const kick = repeat(hits('X..x..x.x..x..x.', 'C2'), 4, BAR);
const backbeat = repeat(hits('....X.......X...', 'C2'), 4, BAR);
const eighths = repeat(hits('x.o.x.o.x.o.x.o.', 'C2'), 4, BAR);
const sixteenths = repeat(hits('xoxoxoxoxoxoxoxo', 'C2'), 4, BAR);
const fill = shift([...hits('........x.x.....', 'D3'), ...hits('............xx..', 'A2'), ...hits('..............xX', 'D2')], 48);
const roll = shift(hits('x.x.xxxxxxxxXXXX', 'C2'), 48);

const BASS_A = bars(BAR, gallop('G2'), gallop('Eb2'), gallop('F2'), gallop('D2'));
const BASS_B = bars(BAR, gallop('C2'), gallop('G2'), gallop('Eb2'), gallop('D2'));
const BASS_C = bars(BAR, gallop('Eb2'), gallop('F2'), gallop('D2'), gallop('D2'));
const BASS_I = bars(BAR, gallop('G2'), gallop('G2'), gallop('G2'), gallop('D2'));
const STABS_A = bars(BAR, stabs(GM), stabs(EB), stabs(F), stabs(D));
const STABS_B = bars(BAR, stabs(CM), stabs(GM), stabs(EB), stabs(D));
const PAD_B = line(`${CM}:16 | ${GM}:16 | ${EB}:16 | ${D}:16`);
const PAD_C = line(`${EB}:16 | ${F}:16 | ${D}:32`);
const RUN_I = bars(BAR, run('G4 Bb4 D5 G5'), run('G4 Bb4 D5 G5'), run('G4 Bb4 D5 G5'), run('F#4 A4 D5 F#5'));
const RUN_C = bars(BAR, run('G4 Bb4 Eb5 G5'), run('A4 C5 F5 A5'), run('F#4 A4 D5 F#5'), run('F#4 A4 D5 F#5'));
const LIGHTNING = struck(line('G4+D5:64!'));

export const storm: Score = {
  bpm: 140,
  stepsPerBeat: 4,
  stepsPerPattern: 64,
  instruments,
  patterns: {
    i: lanes(instruments, {
      kick,
      hat: eighths,
      tom: fill,
      bass: BASS_I,
      glint: RUN_I,
    }),
    a1: lanes(instruments, {
      kick,
      snare: backbeat,
      hat: eighths,
      tom: fill,
      bass: BASS_A,
      organ: STABS_A,
      lead: line('D5:4 G5:4 A5:2 Bb5:2 A5:2 G5:2 | G5:6 F5:2 Eb5:4 D5:4 | C5:4 F5:4 A5:4 C6:2 Bb5:2 | A5:8 F#5:4 D5:4'),
      bell: LIGHTNING,
    }),
    a2: lanes(instruments, {
      kick,
      snare: backbeat,
      hat: sixteenths,
      tom: fill,
      bass: BASS_A,
      organ: STABS_A,
      lead: line('D5:4 G5:4 Bb5:4 D6:4 | C6:4 Bb5:2 G5:2 Eb5:8 | F5:4 A5:2 C6:2 Bb5:4 A5:4 | F#5:4 A5:4 D6:8'),
      bell: LIGHTNING,
    }),
    b1: lanes(instruments, {
      kick,
      snare: backbeat,
      hat: eighths,
      tom: fill,
      bass: BASS_B,
      organ: STABS_B,
      pad: PAD_B,
      lead: line('Eb5:6 D5:2 C5:8 | D5:6 Bb4:2 G4:8 | G5:4 F5:4 Eb5:4 D5:4 | F#5:8 A5:8'),
    }),
    b2: lanes(instruments, {
      kick,
      snare: backbeat,
      hat: sixteenths,
      tom: fill,
      bass: BASS_B,
      organ: STABS_B,
      pad: PAD_B,
      lead: line('G5:6 F5:2 Eb5:8 | Bb5:6 A5:2 G5:8 | C6:4 Bb5:4 G5:4 Eb5:4 | D5:4 F#5:4 A5:4 C6:4'),
    }),
    c: lanes(instruments, {
      kick,
      snare: backbeat,
      hat: eighths,
      tom: fill,
      bass: BASS_C,
      pad: PAD_C,
      lead: line('Bb5:16 | C6:16 | A5:16 | F#5:8 A5:8'),
      glint: RUN_C,
      bell: struck(line('Eb5:16 F5:16 D5:32')),
    }),
    // The storm breaks loose: drums and bass alone, then a snare roll back into the intro.
    f: lanes(instruments, {
      kick,
      snare: [...backbeat.filter((n) => n.step < 48), ...roll],
      hat: sixteenths,
      bass: BASS_A,
      organ: STABS_A,
    }),
  },
  order: ['i', 'a1', 'a2', 'b1', 'c', 'a1', 'a2', 'b2', 'c', 'f'],
  loopFrom: 0,
};
