/**
 * Monastery: tense and steady, E minor with the Phrygian F. A triangle bass pulses in eighths over a
 * heartbeat kick; organ and choir hold the chords; a pulse lead sings the B and C phrases; bells
 * toll at the turns and an 8-bit arpeggio runs in the quieter parts.
 *
 *   a: Em F Em D    b: Am Em F B    c: C D Em B    d (break): Em Em F B
 */
import { arp, bell, choir, hat, kickDrum, organ, pulseLead, snare, tom, triBass } from '../instruments';
import { bars, hits, lanes, line, midi, repeat, shift, struck } from '../notation';
import type { Note, Score } from '../score';

const instruments = {
  kick: kickDrum({ gain: 0.55, reverb: 0.15 }),
  snare: snare({ gain: 0.42, pan: 0.1, reverb: 0.3 }),
  hat: hat({ gain: 0.45, pan: -0.25, reverb: 0.15 }),
  tom: tom({ gain: 0.42, pan: 0.15, reverb: 0.3 }),
  bass: triBass({ gain: 0.3, reverb: 0.05 }),
  organ: organ({ gain: 0.22, pan: -0.15, reverb: 0.35 }),
  pad: choir({ gain: 0.22, pan: 0.1, reverb: 0.4 }),
  lead: pulseLead({ gain: 0.34, pan: 0.2, reverb: 0.3 }),
  bell: bell({ gain: 0.38, pan: 0.25, reverb: 0.5 }),
  glint: arp({ gain: 0.22, pan: -0.3, reverb: 0.35 }),
};

/** The bass figure of one bar on `root`: root, root, octave, root, fifth, root, octave, fifth. */
const pulse = (root: string): Note[] => {
  const n = midi(root);
  return [0, 0, 12, 0, 7, 0, 12, 7].map((o, i) => ({ step: 2 * i, len: 2, midi: n + o, vel: i % 4 === 0 ? 0.9 : 0.72 }));
};

/** One bar of sixteenths up and down a four-note chord. */
const run = (chord: string): Note[] => {
  const [a, b, c, d] = chord.split(' ');
  return line(`${a} ${b} ${c} ${d} ${c} ${b} ${a} ${b} ${c} ${d} ${c} ${b} ${a} ${b} ${c} ${b}`, 1);
};

const BAR = 16;
const heartbeat = repeat(hits('X.......x.......', 'C2'), 4, BAR);
const drive = repeat(hits('X.......x.x.....', 'C2'), 4, BAR);
const ticks = repeat(hits('x.o.x.o.x.o.x.o.', 'C2'), 4, BAR);
const backbeat = repeat(hits('............x...', 'C2'), 4, BAR);
/** A fill in the fourth bar, from the high tom down. */
const fill = shift([...hits('........x.x.....', 'B2'), ...hits('............xx..', 'F#2'), ...hits('..............xX', 'B1')], 48);

const BASS_A = bars(BAR, pulse('E2'), pulse('F2'), pulse('E2'), pulse('D2'));
const BASS_B = bars(BAR, pulse('A1'), pulse('E2'), pulse('F2'), pulse('B1'));
const BASS_C = bars(BAR, pulse('C2'), pulse('D2'), pulse('E2'), pulse('B1'));
const BASS_D = bars(BAR, pulse('E2'), pulse('E2'), pulse('F2'), pulse('B1'));

const ORGAN_A = line('G3+B3+E4:16 | A3+C4+F4:16 | G3+B3+E4:16 | A3+D4+F#4:16');
const ORGAN_B = line('A3+C4+E4:16 | G3+B3+E4:16 | A3+C4+F4:16 | B3+D#4+F#4:16');
const ORGAN_C = line('G3+C4+E4:16 | A3+D4+F#4:16 | G3+B3+E4:16 | B3+D#4+F#4:16');
const PAD_A = line('B3+E4+G4:16 | C4+F4+A4:16 | B3+E4+G4:16 | A3+D4+F#4:16');
const PAD_B = line('C4+E4+A4:16 | B3+E4+G4:16 | C4+F4+A4:16 | B3+D#4+F#4:16');
const PAD_C = line('C4+E4+G4:16 | A3+D4+F#4:16 | B3+E4+G4:16 | B3+D#4+F#4:16');
const PAD_D = line('B3+E4+G4:32 | C4+F4+A4:16 | B3+D#4+F#4:16');
const RUN_A = bars(BAR, run('E5 G5 B5 E6'), run('F5 A5 C6 F6'), run('E5 G5 B5 E6'), run('D5 F#5 A5 D6'));
const RUN_D = bars(BAR, run('E5 G5 B5 E6'), run('E5 G5 B5 E6'), run('F5 A5 C6 F6'), run('D#5 F#5 B5 D#6'));

export const monastery: Score = {
  bpm: 100,
  stepsPerBeat: 4,
  stepsPerPattern: 64,
  instruments,
  patterns: {
    a0: lanes(instruments, {
      kick: heartbeat,
      tom: fill,
      bass: BASS_A,
      pad: PAD_A,
      bell: struck(line('E4:64!')),
    }),
    a1: lanes(instruments, {
      kick: heartbeat,
      tom: fill,
      bass: BASS_A,
      organ: ORGAN_A,
      glint: RUN_A,
    }),
    b1: lanes(instruments, {
      kick: drive,
      snare: backbeat,
      tom: fill,
      bass: BASS_B,
      organ: ORGAN_B,
      lead: line('E5:4 A4:2 C5:2 E5:4 D5:2 C5:2 | B4:6 G4:2 E4:8 | A4:4 C5:2 F5:2 E5:4 C5:4 | D#5:6 B4:2 F#5:8'),
    }),
    a2: lanes(instruments, {
      kick: heartbeat,
      hat: ticks,
      tom: fill,
      bass: BASS_A,
      pad: PAD_A,
      lead: line('B4:4 E5:4 G5:4 F#5:2 E5:2 | F5:6 E5:2 C5:8 | E5:2 F5:2 E5:2 D5:2 B4:8 | A4:4 D5:4 F#5:4 E5:2 D5:2'),
    }),
    c: lanes(instruments, {
      kick: drive,
      snare: backbeat,
      hat: ticks,
      tom: fill,
      bass: BASS_C,
      organ: ORGAN_C,
      pad: PAD_C,
      lead: line('G5:8 E5:4 C5:4 | F#5:8 D5:4 A4:4 | G5:4 F#5:4 E5:4 B4:4 | D#5:8 F#5:4 B5:4'),
      bell: struck(line('C5:16 D5:16 E5:16 D#5:16')),
    }),
    b2: lanes(instruments, {
      kick: drive,
      snare: backbeat,
      hat: ticks,
      tom: fill,
      bass: BASS_B,
      organ: ORGAN_B,
      pad: PAD_B,
      lead: line('A5:4 G5:2 E5:2 C5:4 E5:4 | G5:6 F#5:2 E5:8 | F5:4 E5:2 C5:2 A4:4 C5:4 | B4:4 D#5:4 F#5:4 A5:4'),
    }),
    // The break: no kick, the choir and the bells, the arpeggio and a bass that keeps walking.
    d: lanes(instruments, {
      tom: fill,
      bass: BASS_D,
      pad: PAD_D,
      bell: struck(line('E4:8 B4:8 | G4:16 | F4:8 C5:8 | B4:16')),
      glint: RUN_D,
    }),
    a3: lanes(instruments, {
      kick: heartbeat,
      hat: ticks,
      tom: fill,
      bass: BASS_A,
      organ: ORGAN_A,
      bell: struck(line('E5:8 B4:8 | C5:8 A4:8 | G4:8 B4:8 | A4:8 F#4:8')),
      glint: RUN_A,
    }),
  },
  order: ['a0', 'a1', 'b1', 'a2', 'c', 'b2', 'd', 'a3'],
  loopFrom: 0,
};
