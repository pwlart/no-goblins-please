/**
 * Boss: the Bell Warden. Urgent and heavy, C minor in 7/8 grouped 2+2+3, so the accents never fall
 * where the ear expects them. A distorted bass riff sinks chromatically back to its root each bar,
 * organ power chords hit the accents, the choir looms, the pulse lead runs in sixteenths, and the
 * Warden's bell tolls a tritone in the break.
 *
 *   r: Cm Ab Db G    s: Fm Cm Db G    t (bells): Cm Cm Db Db    f (fill): Cm Cm Cm G
 */
import { arp, bell, choir, hat, kickDrum, organ, pulseLead, sawBass, snare, tom } from '../instruments';
import { bars, hits, lanes, line, midi, repeat, shift, struck } from '../notation';
import type { Note, Score } from '../score';

const instruments = {
  kick: kickDrum({ gain: 0.52, reverb: 0.12 }),
  snare: snare({ gain: 0.38, pan: 0.1, reverb: 0.25 }),
  hat: hat({ gain: 0.4, pan: -0.25, reverb: 0.1 }),
  tom: tom({ gain: 0.45, pan: 0.15, reverb: 0.25 }),
  bass: sawBass({ gain: 0.36, reverb: 0.05 }, 2.5),
  organ: organ({ gain: 0.24, pan: -0.2, reverb: 0.3 }),
  pad: choir({ gain: 0.2, reverb: 0.4 }, 200),
  lead: pulseLead({ gain: 0.36, pan: 0.2, reverb: 0.25 }),
  glint: arp({ gain: 0.24, pan: -0.3, reverb: 0.3 }),
  bell: bell({ gain: 0.42, pan: 0.25, reverb: 0.5 }),
};

/** A 7/8 bar in sixteenths. */
const BAR = 14;

/** The riff on `root`: root, root, octave, root, then down from the minor third to the root again. */
const riff = (root: string): Note[] => {
  const n = midi(root);
  return [0, 0, 12, 0, 3, 2, 1].map((o, i) => ({
    step: 2 * i,
    len: 2,
    midi: n + o,
    vel: i === 0 || i === 2 || i === 4 ? 1 : 0.72,
  }));
};

/** Power chord hits on the three accents of a bar. */
const hitsOn = (chord: string): Note[] => line(`${chord}:3! -:1 ${chord}:3 -:1 ${chord}:4! -:2`);

/** One bar of sixteenths around a four-note chord. */
const run = (chord: string): Note[] => {
  const [a, b, c, d] = chord.split(' ');
  return line(`${a} ${b} ${c} ${d} ${c} ${b} ${a} ${b} ${c} ${d} ${c} ${b} ${a} ${b}`, 1);
};

const kick = repeat(hits('X...X...X.....', 'C2'), 4, BAR);
const snares = repeat(hits('......x.....X.', 'C2'), 4, BAR);
const hats = repeat(hits('X.x.X.x.X.x.x.', 'C2'), 4, BAR);
const fill = shift([...hits('......x.x.....', 'C3'), ...hits('..........xx..', 'G2'), ...hits('............xX', 'C2')], 42);

const C5 = 'C3+G3+C4';
const AB5 = 'Ab2+Eb3+Ab3';
const DB5 = 'Db3+Ab3+Db4';
const G5 = 'G2+D3+G3';
const F5 = 'F2+C3+F3';

const BASS_R = bars(BAR, riff('C2'), riff('Ab1'), riff('Db2'), riff('G1'));
const BASS_S = bars(BAR, riff('F1'), riff('C2'), riff('Db2'), riff('G1'));
const BASS_F = bars(BAR, riff('C2'), riff('C2'), riff('C2'), riff('G1'));
const ORGAN_R = bars(BAR, hitsOn(C5), hitsOn(AB5), hitsOn(DB5), hitsOn(G5));
const ORGAN_S = bars(BAR, hitsOn(F5), hitsOn(C5), hitsOn(DB5), hitsOn(G5));
const ORGAN_F = bars(BAR, hitsOn(C5), hitsOn(C5), hitsOn(C5), hitsOn(G5));
const PAD_R = line('G3+C4+Eb4:14 | Ab3+C4+Eb4:14 | Ab3+Db4+F4:14 | G3+B3+D4:14');
const PAD_S = line('Ab3+C4+F4:14 | G3+C4+Eb4:14 | Ab3+Db4+F4:14 | G3+B3+D4:14');
const LEAD_R = line('G5:4 Ab5:2 G5:2 Eb5:4 C5:2 | Eb5:4 F5:2 Eb5:2 C5:4 Ab4:2 | F5:4 Ab5:2 F5:2 Db5:4 F5:2 | G5:4 B5:2 D6:2 B5:4 G5:2');

export const boss: Score = {
  bpm: 150,
  stepsPerBeat: 4,
  stepsPerPattern: 56,
  instruments,
  patterns: {
    r0: lanes(instruments, {
      kick,
      snare: snares,
      hat: hats,
      tom: fill,
      bass: BASS_R,
      organ: ORGAN_R,
      bell: struck(line('C4+Gb4:56!')),
    }),
    r1: lanes(instruments, {
      kick,
      snare: snares,
      hat: hats,
      tom: fill,
      bass: BASS_R,
      organ: ORGAN_R,
      pad: PAD_R,
    }),
    r2: lanes(instruments, {
      kick,
      snare: snares,
      hat: hats,
      tom: fill,
      bass: BASS_R,
      organ: ORGAN_R,
      pad: PAD_R,
      lead: LEAD_R,
    }),
    s1: lanes(instruments, {
      kick,
      snare: snares,
      hat: hats,
      tom: fill,
      bass: BASS_S,
      organ: ORGAN_S,
      pad: PAD_S,
      lead: line('C5:2 F5:2 Ab5:2 G5:2 F5:4 Eb5:2 | G5:4 Eb5:2 C5:2 D5:2 Eb5:4 | F5:2 Ab5:2 Db6:4 C6:2 Bb5:2 Ab5:2 | B5:4 G5:2 D5:2 F5:4 B4:2'),
    }),
    s2: lanes(instruments, {
      kick,
      snare: snares,
      hat: hats,
      tom: fill,
      bass: BASS_S,
      organ: ORGAN_S,
      pad: PAD_S,
      lead: line('Ab5:4 G5:2 F5:2 C6:4 Ab5:2 | G5:2 Eb5:2 C5:4 G5:4 Eb5:2 | Db6:4 C6:2 Ab5:2 F5:4 Db5:2 | D5:2 F5:2 G5:2 B5:2 D6:4 B5:2'),
    }),
    // The Warden's bell: tritone tolls over a held bass, the choir and a diminished arpeggio.
    t: lanes(instruments, {
      kick: repeat(hits('X.............', 'C2'), 4, BAR),
      hat: hats,
      bass: line('C2:28 Db2:28'),
      pad: line('G3+C4+Eb4:28 | Ab3+Db4+F4:28'),
      bell: struck(repeat(line('C4:8! F#4:6'), 4, BAR)),
      glint: bars(BAR, run('C5 Eb5 F#5 A5'), run('B4 D5 F5 Ab5'), run('C5 Eb5 F#5 A5'), run('Db5 F5 Ab5 C6')),
    }),
    f: lanes(instruments, {
      kick,
      snare: [...snares.filter((n) => n.step < 42), ...shift(hits('x.x.xxxxXXXX', 'C2'), 44)],
      hat: hats,
      tom: fill,
      bass: BASS_F,
      organ: ORGAN_F,
    }),
  },
  order: ['r0', 'r1', 's1', 'r2', 't', 'r1', 's2', 'r2', 'f'],
  loopFrom: 0,
};
