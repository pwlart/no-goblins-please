/**
 * The render worker: renders sound effects and music tracks off the main thread, one job per
 * message in the order they arrive, and hands the samples back without copying them. Loaded as an
 * inline worker (`?worker&inline`), so the single-file build carries it.
 */
import { runJob, transferables, type RenderJob, type RenderResult } from './jobs';

export interface RenderRequest {
  seq: number;
  job: RenderJob;
}

export type RenderResponse =
  | { seq: number; ok: true; result: RenderResult; renderMs: number }
  | { seq: number; ok: false; error: string };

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
