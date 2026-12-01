/**
 * Victory: an eight-second brass fanfare in D major (the title's D minor, resolved) with organ,
 * timpani and an 8-bit sparkle, landing on bells; then a calm credits loop of bells over a choir,
 * a soft triangle bass and quiet broken chords.
 */
import { arp, bell, brass, choir, organ, timpani, triBass } from '../instruments';
import { bars, hits, lanes, line, struck } from '../notation';
import type { Note, Score } from '../score';

const instruments = {
  brass: brass({ gain: 0.42, pan: -0.1, reverb: 0.3 }),
  organ: organ({ gain: 0.28, reverb: 0.35 }),
  bell: bell({ gain: 0.62, pan: 0.2, reverb: 0.5 }),
  toll: bell({ gain: 0.4, pan: -0.2, reverb: 0.55 }),
  drum: timpani({ gain: 0.5, reverb: 0.35 }),
  glint: arp({ gain: 0.22, pan: 0.3, reverb: 0.4 }),
  pad: choir({ gain: 0.34, reverb: 0.4 }),
  bass: triBass({ gain: 0.32, reverb: 0.1 }),
};

/** One bar of broken chord in eighths: low, high, middle, high, twice. */
const broken = (chord: string): Note[] => {
  const [a, b, c] = chord.split(' ');
  return line(`${a} ${c} ${b} ${c} ${a} ${c} ${b} ${c}`, 2);
};

export const victory: Score = {
  bpm: 120,
  stepsPerBeat: 4,
  stepsPerPattern: 64,
  instruments,
  patterns: {
    // D | G Em | D A | D
    fanfare: lanes(instruments, {
      brass: line('A3:3! A3:1 D4:4 F#4:4 A4:4 | B4:6! A4:2 G4:4 E4:4 | F#4:4 A4:4 D5:6! C#5:2 | D5:12!'),
      organ: line(
        'D3+F#3+A3+D4:16 | G3+B3+D4:8 E3+G3+B3:8 | D3+F#3+A3+D4:8 A2+E3+A3+C#4:8 | D3+F#3+A3+D4:12',
      ),
      bell: struck(line('-:48 F#4+A4+D5:16?')),
      toll: struck(line('D3:48 D3:16')),
      drum: struck([...hits(`X${'.'.repeat(47)}x`, 'D2'), ...hits(`${'.'.repeat(40)}o...ooxx`, 'A1')]),
      glint: line(
        'D5 F#5 A5 D6 A5 F#5 D5 F#5 A5 D6 A5 F#5 D5 F#5 A5 D6 | ' +
          'G5 B5 D6 B5 G5 B5 D6 B5 E5 G5 B5 G5 E5 G5 B5 G5 | ' +
          'F#5 A5 D6 A5 F#5 A5 D6 A5 E5 A5 C#6 A5 E5 A5 C#6 E6',
        1,
      ),
      pad: line('D4+F#4+A4:16 | D4+G4+B4:16 | D4+F#4+A4:8 C#4+E4+A4:8 | D4+F#4+A4:12'),
    }),
    // D | Bm | G | A
    c1: lanes(instruments, {
      bell: struck(line('F#5:8 E5:8 | D5:8 F#5:8 | B4:8 D5:8 | C#5:8 E5:8')),
      toll: struck(line('D3:64')),
      pad: line('D4+F#4+A4:16 | D4+F#4+B4:16 | D4+G4+B4:16 | C#4+E4+A4:16'),
      bass: line('D3:8 A2:8 | B2:8 F#2:8 | G2:8 D3:8 | A2:8 E2:8'),
      glint: bars(16, broken('D5 F#5 A5'), broken('B4 D5 F#5'), broken('G4 B4 D5'), broken('A4 C#5 E5')),
    }),
    // D | F#m | G | A
    c2: lanes(instruments, {
      bell: struck(line('A5:8 F#5:8 | C#5:8 A4:8 | B4:4 D5:4 G5:8 | E5:16')),
      pad: line('D4+F#4+A4:16 | C#4+F#4+A4:16 | D4+G4+B4:16 | C#4+E4+A4:16'),
      bass: line('D3:8 A2:8 | F#2:8 C#3:8 | G2:8 D3:8 | A2:8 E2:8'),
      glint: bars(16, broken('D5 F#5 A5'), broken('C#5 F#5 A5'), broken('G4 B4 D5'), broken('A4 C#5 E5')),
    }),
    // Bm | G | D | A
    c3: lanes(instruments, {
      bell: struck(line('D5:8 B4:8 | G4:8 B4:4 D5:4 | F#5:8 A5:8 | E5:16')),
      toll: struck(line('B2:64')),
      pad: line('D4+F#4+B4:16 | D4+G4+B4:16 | D4+F#4+A4:16 | C#4+E4+A4:16'),
      bass: line('B2:8 F#2:8 | G2:8 D3:8 | D3:8 A2:8 | A2:8 E2:8'),
      glint: bars(16, broken('B4 D5 F#5'), broken('G4 B4 D5'), broken('D5 F#5 A5'), broken('A4 C#5 E5')),
    }),
    // G | A | Bm | A, back to D
    c4: lanes(instruments, {
      bell: struck(line('D5:8 B4:8 | C#5:8 E5:8 | F#5:6 E5:2 D5:8 | C#5:8 A4:8')),
      pad: line('D4+G4+B4:16 | C#4+E4+A4:16 | D4+F#4+B4:16 | C#4+E4+A4:16'),
      bass: line('G2:8 D3:8 | A2:8 E2:8 | B2:8 F#2:8 | A2:8 E2:8'),
      glint: bars(16, broken('G4 B4 D5'), broken('A4 C#5 E5'), broken('B4 D5 F#5'), broken('A4 C#5 E5')),
    }),
  },
  order: ['fanfare', 'c1', 'c2', 'c3', 'c4'],
  loopFrom: 1,
};
