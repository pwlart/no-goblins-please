/**
 * Renders sound effects, ambience sounds and music tracks in a Web Worker, one job at a time in the order they are
 * asked for; `hurry` moves a waiting job ahead of the others of its kind. The worker comes from
 * `makeWorker` (the game passes the inline worker of `render-worker.ts`; tests pass a fake). It
 * starts with the first job and is terminated once every job has settled, to free its memory; more
 * work starts a new one.
 *
 * Fallbacks, so nothing is lost but the smoothness:
 * - no worker (`makeWorker` throws) or a worker that fails (`error`): this job and every later one
 *   render on the main thread, one per task;
 * - a result that cannot be received (`messageerror`): that job renders on the main thread, the
 *   worker goes on with the next.
 * A job that throws while rendering rejects its promise; it would throw on the main thread too.
 *
 * Each finished job records a performance measure `render <kind> <id>`: wall time since the
 * service was created, with the render time and where it ran in `detail`.
 */
import { runJob, type RenderJob, type RenderRequest, type RenderResponse, type RenderResult } from './music/jobs';
import type { AmbienceSoundId, Rendered } from './ambience-sounds';
import type { RenderedTrack } from './music/score';
import type { TrackId } from './music/tracks';
import type { SfxSamples } from './sfx';

export interface RenderService {
  sfx(id: string): Promise<SfxSamples>;
  track(id: TrackId): Promise<RenderedTrack>;
  ambience(id: AmbienceSoundId): Promise<Rendered>;
  /**
   * Renders a waiting job before the other waiting jobs of its kind: a wanted track before the other
   * tracks, but after the sound effects still waiting, which the game needs first. No effect on a job
   * that is running or done.
   */
  hurry(job: RenderJob): void;
}

/** The parts of a `Worker` the service uses. */
export type RenderWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onmessageerror' | 'onerror'>;

interface Entry {
  seq: number;
  job: RenderJob;
  /** Render on the main thread even while the worker works (its result could not be received). */
  here: boolean;
  resolve(result: RenderResult): void;
  reject(error: Error): void;
}

export function createRenderService(makeWorker: () => RenderWorker): RenderService {
  const created = performance.now();
  const waiting: Entry[] = [];
  let running: Entry | null = null;
  let worker: RenderWorker | null = null;
  /** The worker could not be made or failed: the main thread renders from now on. */
  let broken = false;
  let seq = 0;

  const measure = (job: RenderJob, renderMs: number, where: 'worker' | 'main'): void => {
    try {
      const detail = { renderMs: Math.round(renderMs), where };
      performance.measure(`render ${job.kind} ${job.id}`, { start: created, end: performance.now(), detail });
    } catch {
      // Older browsers lack measure options; the measure is only informative.
    }
  };

  const stopWorker = (): void => {
    if (worker === null) return;
    worker.onmessage = null;
    worker.onmessageerror = null;
    worker.onerror = null;
    worker.terminate();
    worker = null;
  };

  /** The running job is over; start the next one, or let the worker go when none is left. */
  const done = (): void => {
    running = null;
    next();
  };

  const renderHere = (e: Entry): void => {
    setTimeout(() => {
      const t0 = performance.now();
      try {
        const result = runJob(e.job);
        measure(e.job, performance.now() - t0, 'main');
        e.resolve(result);
      } catch (err) {
        e.reject(err instanceof Error ? err : new Error(String(err)));
      }
      done();
    }, 0);
  };

  /** The worker failed: the job it had goes back to the front, and the main thread takes over. */
  const giveUp = (): void => {
    stopWorker();
    broken = true;
    if (running !== null) waiting.unshift(running);
    done();
  };

  const onMessage = (e: MessageEvent<RenderResponse>): void => {
    const r = e.data;
    const job = running;
    if (job === null || r.seq !== job.seq) return; // not the job in flight: stale, ignore it
    if (r.ok) {
      measure(job.job, r.renderMs, 'worker');
      job.resolve(r.result);
    } else {
      job.reject(new Error(r.error));
    }
    done();
  };

  const onMessageError = (): void => {
    if (running === null) return;
    running.here = true;
    waiting.unshift(running);
    done();
  };

  const workerFor = (): RenderWorker | null => {
    if (broken) return null;
    if (worker !== null) return worker;
    try {
      const w = makeWorker();
      w.onmessage = onMessage;
      w.onmessageerror = onMessageError;
      w.onerror = (e) => {
        e.preventDefault();
        giveUp();
      };
      worker = w;
    } catch {
      broken = true;
    }
    return worker;
  };

  function next(): void {
    if (running !== null) return;
    const e = waiting.shift();
    if (e === undefined) {
      stopWorker();
      return;
    }
    running = e;
    const w = e.here ? null : workerFor();
    if (w === null) {
      renderHere(e);
      return;
    }
    try {
      w.postMessage({ seq: e.seq, job: e.job } satisfies RenderRequest);
    } catch {
      giveUp();
    }
  }

  const submit = <T extends RenderResult>(job: RenderJob): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      waiting.push({ seq: seq++, job, here: false, resolve: resolve as (r: RenderResult) => void, reject });
      next();
    });

  return {
    sfx: (id) => submit<SfxSamples>({ kind: 'sfx', id }),
    track: (id) => submit<RenderedTrack>({ kind: 'track', id }),
    ambience: (id) => submit<Rendered>({ kind: 'ambience', id }),
    hurry(job) {
      const i = waiting.findIndex((e) => e.job.kind === job.kind && e.job.id === job.id);
      const first = waiting.findIndex((e) => e.job.kind === job.kind);
      if (i > first) waiting.splice(first, 0, ...waiting.splice(i, 1));
    },
  };
}
