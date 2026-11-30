/**
 * Renders a rack recipe to a 16-bit stereo 48 kHz WAV file.
 *
 *   npm run wav -- <recipe.json> <out.wav> [durationMs]
 *
 * Without `durationMs` it renders 4 s and trims the silent tail (keeping 20 ms of it).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { renderRack } from '../src/audio/synth/render';
import type { Rack } from '../src/audio/synth/rack';
import { encodeWav } from '../src/audio/synth/wav';

const SAMPLE_RATE = 48000;
const MAX_MS = 4000;
const SILENCE = 1e-4;
const KEEP_MS = 20;

const [recipePath, outPath, durationArg] = process.argv.slice(2);
if (!recipePath || !outPath) {
  console.error('usage: npm run wav -- <recipe.json> <out.wav> [durationMs]');
  process.exit(2);
}
const duration = durationArg === undefined ? undefined : Number(durationArg);
if (duration !== undefined && !(duration > 0)) {
  console.error(`invalid durationMs '${durationArg}'`);
  process.exit(2);
}

try {
  const rack = JSON.parse(readFileSync(recipePath, 'utf8')) as Rack;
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
  const wav = encodeWav(left.subarray(0, end), right.subarray(0, end), SAMPLE_RATE, 16);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, wav);
  console.log(`${outPath}: ${end} frames, ${((end / SAMPLE_RATE) * 1000).toFixed(0)} ms`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
