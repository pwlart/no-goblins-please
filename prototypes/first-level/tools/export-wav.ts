/**
 * Renders a rack recipe, or the music, to 16-bit stereo WAV files.
 *
 *   npm run wav -- <recipe.json> <out.wav> [durationMs]
 *   npm run wav -- --music <dir> [durationMs]
 *
 * A recipe renders at 48 kHz; without `durationMs` it renders 4 s and trims the silent tail (keeping
 * 20 ms of it). `--music` renders every track at the game's music rate, writes the first
 * `durationMs` (default 20 s) of each to `<dir>/<id>.wav` and prints its levels.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { renderScore } from '../src/audio/music/score';
import { MUSIC_SAMPLE_RATE, TRACKS, TRACK_IDS } from '../src/audio/music/tracks';
import { renderRack } from '../src/audio/synth/render';
import type { Rack } from '../src/audio/synth/rack';
import { encodeWav } from '../src/audio/synth/wav';

const SAMPLE_RATE = 48000;
const MAX_MS = 4000;
const SILENCE = 1e-4;
const KEEP_MS = 20;
const MUSIC_MS = 20000;

const args = process.argv.slice(2);
const music = args[0] === '--music';
const [first, outPath, durationArg] = music ? [undefined, ...args.slice(1)] : args;
if (!outPath || (!music && !first)) {
  console.error('usage: npm run wav -- <recipe.json> <out.wav> [durationMs]\n       npm run wav -- --music <dir> [durationMs]');
  process.exit(2);
}
const duration = durationArg === undefined ? undefined : Number(durationArg);
if (duration !== undefined && !(duration > 0)) {
  console.error(`invalid durationMs '${durationArg}'`);
  process.exit(2);
}

function write(path: string, left: Float32Array, right: Float32Array, rate: number): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodeWav(left, right, rate, 16));
}

/** Renders every track, writes the start of each and prints length, loop, render time and levels. */
function exportMusic(dir: string, ms: number): void {
  const rate = MUSIC_SAMPLE_RATE;
  console.log(`music at ${rate} Hz, first ${ms / 1000} s of each track`);
  for (const id of TRACK_IDS) {
    const t0 = performance.now();
    const t = renderScore(TRACKS[id], rate);
    const renderMs = performance.now() - t0;
    const n = t.left.length;
    let peak = 0;
    let squares = 0;
    let dc = 0;
    for (let i = 0; i < n; i++) {
      peak = Math.max(peak, Math.abs(t.left[i]), Math.abs(t.right[i]));
      squares += t.left[i] ** 2 + t.right[i] ** 2;
      dc += t.left[i] + t.right[i];
    }
    const rms = 20 * Math.log10(Math.sqrt(squares / (2 * n)));
    const end = Math.min(n, Math.round((ms * rate) / 1000));
    const path = join(dir, `${id}.wav`);
    write(path, t.left.subarray(0, end), t.right.subarray(0, end), rate);
    const loop = t.loopStart === null ? 'plays once' : `loops from ${(t.loopStart / rate).toFixed(2)} s`;
    console.log(
      `${path}: ${(n / rate).toFixed(2)} s, ${loop}, rendered in ${renderMs.toFixed(0)} ms; ` +
        `peak ${peak.toFixed(3)}, RMS ${rms.toFixed(1)} dBFS, DC ${(dc / (2 * n)).toExponential(1)}`,
    );
  }
}

try {
  if (music) {
    exportMusic(outPath, duration ?? MUSIC_MS);
  } else {
    const rack = JSON.parse(readFileSync(first!, 'utf8')) as Rack;
    const { left, right } = renderRack(rack, {
      sampleRate: SAMPLE_RATE,
      durationMs: duration ?? MAX_MS,
    });
    let end = left.length;
    if (duration === undefined) {
      let last = 0;
      for (let i = 0; i < left.length; i++) {
        if (Math.abs(left[i]) > SILENCE || Math.abs(right[i]) > SILENCE) last = i;
      }
      end = Math.min(left.length, last + 1 + Math.round((KEEP_MS * SAMPLE_RATE) / 1000));
    }
    write(outPath, left.subarray(0, end), right.subarray(0, end), SAMPLE_RATE);
    console.log(`${outPath}: ${end} frames, ${((end / SAMPLE_RATE) * 1000).toFixed(0)} ms`);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
