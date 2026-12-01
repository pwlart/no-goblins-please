/**
 * The render worker: renders sound effects, ambience sounds and music tracks off the main thread, one job per
 * message, and hands the samples back without copying them. Loaded as an inline worker
 * (`?worker&inline`, see `render-worker.ts`), so the single-file build carries it.
 */
import { runJob, transferables, type RenderRequest, type RenderResponse } from './jobs';

/** The part of the worker scope used here (the DOM typings describe a window). */
interface WorkerScope {
  onmessage: ((e: MessageEvent<RenderRequest>) => void) | null;
  postMessage(message: RenderResponse, transfer: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  const { seq, job } = e.data;
  const t0 = performance.now();
  try {
    const result = runJob(job);
    scope.postMessage({ seq, ok: true, result, renderMs: performance.now() - t0 }, transferables(result));
  } catch (err) {
    scope.postMessage({ seq, ok: false, error: err instanceof Error ? err.message : String(err) }, []);
  }
};
