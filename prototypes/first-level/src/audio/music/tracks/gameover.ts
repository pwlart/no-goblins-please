/**
 * Game over: a four-second sting. A pulse line falls through D harmonic minor over organ chords,
 * then lands on a low D minor chord with a tolling bell and a timpani stroke, and rings out.
 */
import { bell, choir, organ, pulseLead, timpani } from '../instruments';
import { hits, lanes, line, struck } from '../notation';
import type { Score } from '../score';

const instruments = {
  lead: pulseLead({ gain: 0.42, pan: 0.15, reverb: 0.35 }),
  organ: organ({ gain: 0.3, reverb: 0.4 }),
  pad: choir({ gain: 0.25, reverb: 0.4 }, 300),
  toll: bell({ gain: 0.45, pan: -0.2, reverb: 0.5 }),
  drum: timpani({ gain: 0.5, reverb: 0.4 }),
};

export const gameover: Score = {
  bpm: 90,
  stepsPerBeat: 4,
  stepsPerPattern: 24,
  instruments,
  patterns: {
    sting: lanes(instruments, {
      lead: line('A5:2! G5:2 F5:2 E5:2 | D5:2 C#5:2 Bb4:2 A4:2 | D5:6!'),
      organ: line('D4+F4+A4:8 | Bb3+D4+G4:4 A3+C#4+E4:4 | D3+A3+D4+F4:6'),
      pad: line('A3+D4+F4:22'),
      toll: struck(line('D4:16 D3:8!')),
      drum: struck(hits('o...............X.......', 'D2')),
    }),
  },
  order: ['sting'],
  loopFrom: 1,
};
