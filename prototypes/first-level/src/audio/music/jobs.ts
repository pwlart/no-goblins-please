/**
 * The work of the render worker: one sound effect or one music track per job. The main-thread
 * fallback runs the same function, so both give the same samples.
 */
import { RECIPES, SFX_SAMPLE_RATE, renderSfx, type SfxSamples } from '../sfx';
import { renderScore, type RenderedTrack } from './score';
import { MUSIC_SAMPLE_RATE, TRACKS, type TrackId } from './tracks';

export type RenderJob = { kind: 'sfx'; id: string } | { kind: 'track'; id: TrackId };

/** The result of a job: `SfxSamples` for a sound, `RenderedTrack` for a track. */
export type RenderResult = SfxSamples | RenderedTrack;

/** A job sent to the render worker; `seq` comes back with its response. */
export interface RenderRequest {
  seq: number;
  job: RenderJob;
}

export type RenderResponse =
  | { seq: number; ok: true; result: RenderResult; renderMs: number }
  | { seq: number; ok: false; error: string };

/** Renders a job. Throws on an unknown id. */
export function runJob(job: RenderJob): RenderResult {
  if (job.kind === 'sfx') {
    const recipe = RECIPES[job.id];
    if (recipe === undefined) throw new Error(`No recipe '${job.id}'`);
    return renderSfx(recipe, SFX_SAMPLE_RATE);
  }
  const score = TRACKS[job.id];
  if (score === undefined) throw new Error(`No track '${job.id}'`);
  return renderScore(score, MUSIC_SAMPLE_RATE);
}

/** The buffers a result can hand over to another thread without a copy. */
export const transferables = (r: RenderResult): ArrayBuffer[] => [r.left.buffer, r.right.buffer];
