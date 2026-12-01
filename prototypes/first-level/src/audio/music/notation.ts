/**
 * Small helpers to write patterns as text, so the tracks read like a lead sheet.
 *
 *   line('D5:6 C5:2 A4:8 | Bb4:4 - G4+D5:4!')
 *
 * Tokens follow each other. A token is a pitch (`C4`, `F#3`, `Bb2`; `+` joins a chord), a rest
 * `-`, an optional length in steps after `:` (else the default), and `!` for an accent or `?` for a
 * soft note. `|` marks a bar and is ignored.
 */
import type { Note } from './score';

/** Velocities of a plain, an accented and a soft note. */
export const VEL = { plain: 0.8, accent: 1, soft: 0.55 } as const;

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Note name to MIDI number: C4 is 60, A4 is 69. */
export function midi(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (m === null) throw new Error(`Not a note name: '${name}'`);
  const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + accidental;
}

/** A melodic line (or chords) from text, starting at step `start`; see the file comment. */
export function line(text: string, len = 4, start = 0): Note[] {
  const notes: Note[] = [];
  let step = start;
  for (const token of text.split(/\s+/)) {
    if (token === '' || token === '|') continue;
    const m = /^([^:!?]+)(?::(\d+))?([!?]?)$/.exec(token);
    if (m === null) throw new Error(`Bad token '${token}'`);
    const steps = m[2] === undefined ? len : Number(m[2]);
    const vel = m[3] === '!' ? VEL.accent : m[3] === '?' ? VEL.soft : VEL.plain;
    if (m[1] !== '-') for (const name of m[1].split('+')) notes.push({ step, len: steps, midi: midi(name), vel });
    step += steps;
  }
  return notes;
}

/**
 * Hits from a grid, one character per step from `start`: `x` a hit, `X` an accent, `o` a soft
 * hit, `.` a rest. Spaces and `|` are ignored.
 */
export function hits(grid: string, pitch: string, len = 1, start = 0): Note[] {
  const notes: Note[] = [];
  let step = start;
  for (const c of grid) {
    if (c === ' ' || c === '|') continue;
    const vel = c === 'X' ? VEL.accent : c === 'x' ? VEL.plain : c === 'o' ? VEL.soft : 0;
    if (vel > 0) notes.push({ step, len, midi: midi(pitch), vel });
    step++;
  }
  return notes;
}

/** Notes moved by `steps`. */
export const shift = (notes: Note[], steps: number): Note[] => notes.map((n) => ({ ...n, step: n.step + steps }));

/** Struck notes (bells, drums) ring on their own: a length of one step lets equal strikes share one render. */
export const struck = (notes: Note[]): Note[] => notes.map((n) => ({ ...n, len: 1 }));

/** Notes with their velocity scaled by `factor`. */
export const louder = (notes: Note[], factor: number): Note[] =>
  notes.map((n) => ({ ...n, vel: Math.min(1, n.vel * factor) }));

/** The same notes repeated `times`, `every` steps apart. */
export function repeat(notes: Note[], times: number, every: number): Note[] {
  const out: Note[] = [];
  for (let i = 0; i < times; i++) out.push(...shift(notes, i * every));
  return out;
}

/** Bars of `len` steps one after another: bar i is moved by i * len. */
export function bars(len: number, ...parts: Note[][]): Note[] {
  return parts.flatMap((notes, i) => shift(notes, i * len));
}

/** Pattern lanes in the instruments' key order, from parts named by instrument. */
export function lanes<K extends string>(instruments: Record<K, unknown>, parts: Partial<Record<K, Note[]>>): Note[][] {
  return (Object.keys(instruments) as K[]).map((name) => parts[name] ?? []);
}
