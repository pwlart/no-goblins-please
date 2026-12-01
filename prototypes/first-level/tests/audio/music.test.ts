import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { createMusicDirector, createMusicPlayer } from '../../src/audio/music-player';
import { runJob } from '../../src/audio/music/jobs';
import { hits, lanes, line, midi } from '../../src/audio/music/notation';
import {
  renderScore,
  scheduleNotes,
  stepToSample,
  type Note,
  type RenderedTrack,
  type Score,
  type VoicePreset,
} from '../../src/audio/music/score';
import { MUSIC_SAMPLE_RATE, TRACKS, TRACK_IDS, type TrackId } from '../../src/audio/music/tracks';
import type { RackNode } from '../../src/audio/synth/rack';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { BOSS_INTRO_ROAR } from '../../src/sim/tuning';
import { createWorld, type World } from '../../src/sim/world';

const SR = MUSIC_SAMPLE_RATE;

/** A noise burst that sounds from its first sample to its release, without a tail. */
const CLICK: RackNode[] = [
  { id: 'n', type: 'ngp-osc', params: { wave: 'noise', gain: 0.5 } },
  { id: 'e', type: 'ngp-env', input: 'n', params: { attackMs: 0, decayMs: 1, sustain: 1, releaseMs: 0 } },
];
const click: VoicePreset = {
  voice: () => ({ nodes: CLICK, mixer: { inputs: [{ id: 'e' }] } }),
  tailMs: 0,
  gain: 1,
  pan: 0,
  reverb: 0,
};

/** A held sine with a release tail, through the reverb. */
const tone: VoicePreset = {
  voice: (hz) => {
    const nodes: RackNode[] = [
      { id: 'o', type: 'ngp-osc', params: { wave: 'sine', freq: hz, gain: 0.5 } },
      { id: 'e', type: 'ngp-env', input: 'o', params: { attackMs: 5, decayMs: 1, sustain: 1, releaseMs: 300 } },
    ];
    return { nodes, mixer: { inputs: [{ id: 'e' }] } };
  },
  tailMs: 400,
  gain: 1,
  pan: 0.3,
  reverb: 0.5,
};

const note = (step: number, len: number, midi = 60): Note => ({ step, len, midi, vel: 1 });

describe('notation', () => {
  test('note names', () => {
    expect(midi('C4')).toBe(60);
    expect(midi('A4')).toBe(69);
    expect(midi('Bb2')).toBe(46);
    expect(midi('F#3')).toBe(54);
    expect(() => midi('H2')).toThrow();
  });

  test('a line places notes one after another, with chords, rests, accents and bar lines', () => {
    expect(line('D5:6 C5:2 | - A4+C5:8! E4?')).toEqual([
      { step: 0, len: 6, midi: 74, vel: 0.8 },
      { step: 6, len: 2, midi: 72, vel: 0.8 },
      { step: 12, len: 8, midi: 69, vel: 1 },
      { step: 12, len: 8, midi: 72, vel: 1 },
      { step: 20, len: 4, midi: 64, vel: 0.55 },
    ]);
    expect(hits('X.o. x', 'C2').map((n) => [n.step, n.vel])).toEqual([
      [0, 1],
      [2, 0.55],
      [4, 0.8],
    ]);
  });

  test('lanes follow the order of the instruments', () => {
    const a = line('C4');
    expect(lanes({ x: 0, y: 0, z: 0 }, { z: a })).toEqual([[], [], a]);
  });
});

describe('sequencer', () => {
  // 140 bpm, four steps per beat: 24000 / 7 = 3428.57... samples per step at 32 kHz.
  const score: Score = {
    bpm: 140,
    stepsPerBeat: 4,
    stepsPerPattern: 16,
    instruments: { click },
    patterns: { p: [[note(0, 1), note(3, 2)]] },
    order: ['p', 'p', 'p'],
    loopFrom: 3,
  };

  test('places notes at exact sample offsets, counted from the start of the piece', () => {
    const notes = scheduleNotes(score, SR);
    expect(notes.map((n) => n.start)).toEqual([0, 10286, 54857, 65143, 109714, 120000]);
    expect(notes.map((n) => n.length)).toEqual([3429, 6857, 3429, 6857, 3429, 6857]);
    expect(notes.every((n) => n.instrument === 'click')).toBe(true);
  });

  test('a rendered note starts on its exact sample', () => {
    const t = renderScore({ ...score, patterns: { p: [[note(5, 2)]] }, order: ['p'], loopFrom: 1 }, SR);
    const start = 17143; // round(5 * 24000 / 7)
    expect(t.left[start - 1]).toBe(0);
    expect(t.right[start - 1]).toBe(0);
    expect(t.left[start]).not.toBe(0);
    expect(t.right[start]).not.toBe(0);
  });

  test('rejects an unknown pattern, a note outside its pattern and a lane without an instrument', () => {
    expect(() => scheduleNotes({ ...score, order: ['q'] }, SR)).toThrow(/unknown pattern 'q'/);
    expect(() => scheduleNotes({ ...score, patterns: { p: [[note(16, 1)]] } }, SR)).toThrow(/outside the pattern/);
    expect(() => scheduleNotes({ ...score, patterns: { p: [[], [note(0, 1)]] } }, SR)).toThrow(/2 lanes/);
  });

  test('a loop is the steady state of the piece played over and over, tails folded back to its start', () => {
    // 60 bpm, 32 steps: an 8 s loop. Nothing starts at step 0; the second note holds 4 steps past the
    // loop end, then releases.
    const loop: Score = {
      bpm: 60,
      stepsPerBeat: 4,
      stepsPerPattern: 32,
      instruments: { tone },
      patterns: { p: [[note(2, 12, 57), note(20, 16, 64)]] },
      order: ['p'],
      loopFrom: 0,
    };
    const looped = renderScore(loop, SR);
    const played = renderScore({ ...loop, order: ['p', 'p', 'p'], loopFrom: 3 }, SR);
    const n = looped.left.length;
    expect(n).toBe(8 * SR);
    expect(looped.loopStart).toBe(0);
    // The middle pass of the piece played three times, scaled like the loop (both are levelled).
    const mid = (ch: Float32Array, i: number): number => ch[n + i];
    let dot = 0;
    let norm = 0;
    for (let i = 0; i < n; i++) {
      dot += looped.left[i] * mid(played.left, i) + looped.right[i] * mid(played.right, i);
      norm += mid(played.left, i) ** 2 + mid(played.right, i) ** 2;
    }
    const k = dot / norm;
    let err = 0;
    let peak = 0;
    for (let i = 0; i < n; i++) {
      err = Math.max(err, Math.abs(looped.left[i] - k * mid(played.left, i)), Math.abs(looped.right[i] - k * mid(played.right, i)));
      peak = Math.max(peak, Math.abs(looped.left[i]));
    }
    expect(err).toBeLessThan(1e-3 * peak);
    // The folded tail: the first step sounds, though no note starts there.
    let first = 0;
    for (let i = 0; i < 8000; i++) first = Math.max(first, Math.abs(looped.left[i]));
    expect(first).toBeGreaterThan(0.2 * peak);
  });
});

/** The step from sample `a` to sample `b`, the larger of both channels. */
const jump = (t: RenderedTrack, a: number, b: number): number =>
  Math.max(Math.abs(t.left[b] - t.left[a]), Math.abs(t.right[b] - t.right[a]));

/**
 * The largest step where one pattern follows another inside the loop. Those joins are continuous by
 * construction and carry the same downbeat onsets as the loop point, so they are its yardstick.
 */
function patternJoins(score: Score, t: RenderedTrack): number {
  let m = 0;
  for (let p = score.loopFrom + 1; p < score.order.length; p++) {
    const at = stepToSample(score, SR, p * score.stepsPerPattern);
    m = Math.max(m, jump(t, at - 1, at));
  }
  return m;
}

/** Seconds: the length of a loop, or of a piece that plays once; the intro before a loop. */
const LENGTHS: Record<TrackId, { min: number; max: number; intro?: [number, number] }> = {
  title: { min: 30, max: 45 },
  monastery: { min: 60, max: 90 },
  storm: { min: 60, max: 90 },
  boss: { min: 45, max: 60 },
  gameover: { min: 3.5, max: 4.5 },
  victory: { min: 15, max: 45, intro: [7.9, 8.1] },
};

describe('tracks', () => {
  test.each(TRACK_IDS)(
    '%s renders, has its length, levels and no DC, and loops without a click',
    (id) => {
      const t = renderScore(TRACKS[id], SR);
      const n = t.left.length;
      let peak = 0;
      let squares = 0;
      let sumL = 0;
      let sumR = 0;
      let finite = true;
      for (let i = 0; i < n; i++) {
        finite &&= Number.isFinite(t.left[i]) && Number.isFinite(t.right[i]);
        peak = Math.max(peak, Math.abs(t.left[i]), Math.abs(t.right[i]));
        squares += t.left[i] ** 2 + t.right[i] ** 2;
        sumL += t.left[i];
        sumR += t.right[i];
      }
      expect(finite).toBe(true);
      expect(peak).toBeLessThanOrEqual(0.9);
      expect(Math.abs(sumL / n)).toBeLessThan(1e-3);
      expect(Math.abs(sumR / n)).toBeLessThan(1e-3);
      // Every track near -18 dBFS RMS, so they sound about equally loud.
      const db = 20 * Math.log10(Math.sqrt(squares / (2 * n)));
      expect(db).toBeGreaterThan(-20);
      expect(db).toBeLessThan(-16);

      const range = LENGTHS[id];
      const intro = t.loopStart ?? n;
      if (range.intro === undefined) expect(intro).toBe(t.loopStart === null ? n : 0);
      else {
        expect(intro / SR).toBeGreaterThanOrEqual(range.intro[0]);
        expect(intro / SR).toBeLessThanOrEqual(range.intro[1]);
      }
      const body = t.loopStart === null ? n : n - t.loopStart;
      expect(body / SR).toBeGreaterThanOrEqual(range.min);
      expect(body / SR).toBeLessThanOrEqual(range.max);

      if (t.loopStart === null) {
        // Plays once: it fades to silence at its end.
        expect(Math.abs(t.left[n - 1])).toBeLessThan(1e-3);
        expect(Math.abs(t.right[n - 1])).toBeLessThan(1e-3);
      } else {
        // The step from the last sample back to the loop start is no larger than the steps where
        // patterns join inside the track. (Without its folded tails a loop point jumps 1.6 to 20
        // times further.) An intro joins its loop the same way.
        const limit = 1.5 * patternJoins(TRACKS[id], t) + 1e-3;
        expect(jump(t, n - 1, t.loopStart)).toBeLessThanOrEqual(limit);
        if (t.loopStart > 0) expect(jump(t, t.loopStart - 1, t.loopStart)).toBeLessThanOrEqual(limit);
      }
    },
    30000,
  );

  test('the worker job renders a track exactly like renderScore', () => {
    const a = runJob({ kind: 'track', id: 'gameover' }) as RenderedTrack;
    const b = renderScore(TRACKS.gameover, SR);
    expect(a.left).toEqual(b.left);
    expect(a.right).toEqual(b.right);
    expect(a.loopStart).toBe(b.loopStart);
    expect(() => runJob({ kind: 'track', id: 'nope' as TrackId })).toThrow();
    expect(() => runJob({ kind: 'sfx', id: 'nope' })).toThrow();
  });
});

describe('music director', () => {
  const LEVEL = readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8');
  const fresh = (): World => createWorld(parseLevel(LEVEL), 1, { jumpMode: 'fixed' });
  const moveTo = (w: World, column: number): void => {
    w.hero.body.x = column * TILE;
  };

  test('title, monastery, storm from the cliff zone on, and the storm holds when the hero walks back', () => {
    const w = fresh();
    const direct = createMusicDirector();
    expect(direct('title', w)).toEqual({ track: 'title', duck: false, restart: false });
    expect(direct('play', w).track).toBe('monastery');
    moveTo(w, 210); // shrine
    expect(direct('play', w).track).toBe('monastery');
    moveTo(w, 230); // cliff
    expect(direct('play', w).track).toBe('storm');
    moveTo(w, 220);
    expect(direct('play', w).track).toBe('storm');
    moveTo(w, 330); // bridge
    expect(direct('play', w).track).toBe('storm');
  });

  test('the boss music starts at the roar, the intro ducks, and the boss death falls silent', () => {
    const w = fresh();
    const direct = createMusicDirector();
    moveTo(w, 430);
    const b = w.boss!;
    expect(direct('play', w)).toEqual({ track: 'storm', duck: false, restart: false });
    b.state = 'intro';
    b.timer = 0;
    expect(direct('play', w)).toEqual({ track: 'storm', duck: true, restart: false });
    b.timer = BOSS_INTRO_ROAR - 1;
    expect(direct('play', w).track).toBe('storm');
    b.timer = BOSS_INTRO_ROAR;
    expect(direct('play', w)).toEqual({ track: 'boss', duck: true, restart: false });
    b.state = 'idle';
    expect(direct('play', w)).toEqual({ track: 'boss', duck: false, restart: false });
    b.state = 'slam';
    expect(direct('play', w).track).toBe('boss');
    b.state = 'dying';
    expect(direct('play', w).track).toBeNull();
    expect(direct('ending', w).track).toBe('victory');
  });

  test('a respawn restarts the level track once, from the checkpoint zone', () => {
    const w = fresh();
    const direct = createMusicDirector();
    moveTo(w, 230);
    expect(direct('play', w).track).toBe('storm');
    // A respawn: a new hero at the shrine checkpoint.
    w.hero = { ...w.hero, body: { ...w.hero.body, x: 207 * TILE } };
    expect(direct('play', w)).toEqual({ track: 'monastery', duck: false, restart: true });
    expect(direct('play', w)).toEqual({ track: 'monastery', duck: false, restart: false });
  });

  test('pause ducks the level track; game over plays the sting; a new game starts over', () => {
    const w = fresh();
    const direct = createMusicDirector();
    expect(direct('play', w).track).toBe('monastery');
    expect(direct('pause', w)).toEqual({ track: 'monastery', duck: true, restart: false });
    expect(direct('gameover', w)).toEqual({ track: 'gameover', duck: false, restart: false });
    const next = fresh();
    expect(direct('title', next)).toEqual({ track: 'title', duck: false, restart: false });
  });
});

describe('music player', () => {
  test('is silent and never throws without Web Audio or when disabled', () => {
    const w = createWorld(parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8')), 1, {
      jumpMode: 'fixed',
    });
    for (const enabled of [true, false]) {
      const player = createMusicPlayer({ enabled, render: () => new Promise(() => {}), context: () => null });
      expect(() => player.tick(w, 'title')).not.toThrow();
    }
  });
});
