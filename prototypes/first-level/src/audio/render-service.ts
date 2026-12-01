/**
 * Renders sound effects and music tracks in an inline Web Worker, in the order they are asked for.
 * Without a worker (none in the browser, or it fails to start) the same jobs render on the main
 * thread instead, one per task, so nothing is lost but the smoothness.
 *
 * Each finished job records a performance measure `render <kind> <id>`: wall time since the
 * service was created, with the render time and where it ran in `detail`.
 */
import { runJob, type RenderJob, type RenderResult } from './music/jobs';
import type { RenderedTrack } from './music/score';
import type { TrackId } from './music/tracks';
import type { RenderRequest, RenderResponse } from './music/worker';
import RenderWorker from './music/worker?worker&inline';
import type { SfxSamples } from './sfx';

export interface RenderService {
  sfx(id: string): Promise<SfxSamples>;
  track(id: TrackId): Promise<RenderedTrack>;
}

interface Pending {
  job: RenderJob;
  resolve(result: RenderResult): void;
  reject(error: Error): void;
}

export function createRenderService(): RenderService {
  const created = performance.now();
  const pending = new Map<number, Pending>();
  const local: number[] = [];
  let seq = 0;
  let worker: Worker | null = null;

  const measure = (job: RenderJob, renderMs: number, where: 'worker' | 'main'): void => {
    try {
      const detail = { renderMs: Math.round(renderMs), where };
      performance.measure(`render ${job.kind} ${job.id}`, { start: created, end: performance.now(), detail });
    } catch {
      // Older browsers lack measure options; the measure is only informative.
    }
  };

  const settle = (n: number, response: RenderResponse | null, error?: unknown): void => {
    const p = pending.get(n);
    if (p === undefined) return;
    pending.delete(n);
    if (response?.ok) {
      measure(p.job, response.renderMs, 'worker');
      p.resolve(response.result);
    } else {
      p.reject(new Error(response && !response.ok ? response.error : String(error)));
    }
  };

  /** Renders the oldest job queued for the main thread, then yields before the next one. */
  const pump = (): void => {
    const n = local.shift();
    if (n === undefined) return;
    const p = pending.get(n);
    if (p !== undefined) {
      pending.delete(n);
      const t0 = performance.now();
      try {
        const result = runJob(p.job);
        measure(p.job, performance.now() - t0, 'main');
        p.resolve(result);
      } catch (err) {
        p.reject(err instanceof Error ? err : new Error(String(err)));
      }
    }
    if (local.length > 0) setTimeout(pump, 0);
  };

  const runLocally = (n: number): void => {
    local.push(n);
    if (local.length === 1) setTimeout(pump, 0);
  };

  /** The worker failed: everything it still owes renders on the main thread, in order. */
  const fallBack = (): void => {
    worker?.terminate();
    worker = null;
    for (const n of [...pending.keys()].sort((a, b) => a - b)) runLocally(n);
  };

  try {
    worker = new RenderWorker();
    worker.onmessage = (e: MessageEvent<RenderResponse>) => settle(e.data.seq, e.data);
    worker.onerror = (e) => {
      e.preventDefault();
      fallBack();
    };
  } catch {
    worker = null;
  }

  const submit = <T extends RenderResult>(job: RenderJob): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const n = seq++;
      pending.set(n, { job, resolve: resolve as (r: RenderResult) => void, reject });
      if (worker === null) {
        runLocally(n);
        return;
      }
      try {
        worker.postMessage({ seq: n, job } satisfies RenderRequest);
      } catch (err) {
        settle(n, null, err);
      }
    });

  return {
    sfx: (id) => submit<SfxSamples>({ kind: 'sfx', id }),
    track: (id) => submit<RenderedTrack>({ kind: 'track', id }),
  };
}
