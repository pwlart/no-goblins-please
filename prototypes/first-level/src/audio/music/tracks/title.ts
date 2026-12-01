/**
 * Title: slow bells over a choir in D minor, a low organ pedal and soft timpani; from the third
 * phrase a quiet 8-bit arpeggio glints above. Ten bars, the last one leading back to the first.
 */
import { arp, bell, choir, organ, timpani } from '../instruments';
import { hits, lanes, line, struck } from '../notation';
import type { Score } from '../score';

const instruments = {
  bell: bell({ gain: 0.65, pan: 0.2, reverb: 0.5 }),
  toll: bell({ gain: 0.42, pan: -0.2, reverb: 0.55 }),
  pad: choir({ gain: 0.26, reverb: 0.4 }),
  organ: organ({ gain: 0.2, reverb: 0.35 }),
  drum: timpani({ gain: 0.42, reverb: 0.35 }),
  glint: arp({ gain: 0.18, pan: 0.35, reverb: 0.5 }),
};

const glint = (text: string): ReturnType<typeof line> => line(text, 2);

export const title: Score = {
  bpm: 66,
  stepsPerBeat: 4,
  stepsPerPattern: 32,
  instruments,
  patterns: {
    // Dm | Bb
    a: lanes(instruments, {
      bell: struck(line('D5:6 C5:2 A4:8 | Bb4:4 A4:4 G4:4 F4:4')),
      toll: struck(line('D3:32')),
      pad: line('A3+D4+F4:16 | Bb3+D4+F4:16'),
      drum: struck(hits('o...............', 'D2')),
    }),
    // Gm | A
    b: lanes(instruments, {
      bell: struck(line('G4:6 A4:2 Bb4:8 | A4:4 C#5:4 E5:8')),
      pad: line('G3+Bb3+D4:16 | A3+C#4+E4:16'),
      organ: line('G2:16 | A2:16'),
    }),
    // Dm | F
    c: lanes(instruments, {
      bell: struck(line('F5:6 E5:2 D5:8 | C5:6 A4:2 F4:8')),
      toll: struck(line('D3:32')),
      pad: line('A3+D4+F4:16 | A3+C4+F4:16'),
      organ: line('D2:16 | F2:16'),
      drum: struck(hits('x...............', 'D2')),
      glint: glint('D5 F5 A5 D6 A5 F5 D5 A4 | C5 F5 A5 C6 A5 F5 C5 A4'),
    }),
    // Gm | A
    d: lanes(instruments, {
      bell: struck(line('Bb4:4 G4:4 D5:8 | E5:6 D5:2 C#5:8')),
      pad: line('G3+Bb3+D4:16 | A3+C#4+E4:16'),
      organ: line('G2:16 | A2:16'),
      drum: struck(hits('o...............|x...............', 'G1')),
      glint: glint('D5 G5 Bb5 D6 Bb5 G5 D5 Bb4 | C#5 E5 A5 C#6 A5 E5 C#5 A4'),
    }),
    // Bb | Asus4 A, back to Dm
    e: lanes(instruments, {
      bell: struck(line('F5:8 D5:4 Bb4:4 | A4:8 E5:4 C#5:4')),
      toll: struck(line('-:16 A2:16')),
      pad: line('Bb3+D4+F4:16 | A3+D4+E4:8 A3+C#4+E4:8'),
      organ: line('Bb2:16 | A2:16'),
      drum: struck(hits('................|x.......o...x.X.', 'A1')),
      glint: glint('D5 F5 Bb5 D6 Bb5 F5 D5 Bb4 | E5 A5 C#6 E6 C#6 A5 E5 C#5'),
    }),
  },
  order: ['a', 'b', 'c', 'd', 'e'],
  loopFrom: 0,
};
