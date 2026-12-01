import { describe, expect, test } from 'vitest';
import { transferables, type RenderRequest, type RenderResult } from '../../src/audio/music/jobs';
import type { RenderedTrack } from '../../src/audio/music/score';
import { createRenderService, type RenderWorker } from '../../src/audio/render-service';

/** A worker that renders nothing: the test answers each request, or makes the worker fail. */
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onmessageerror: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  posted: RenderRequest[] = [];
  terminated = false;
  postMessage(m: RenderRequest): void {
    this.posted.push(m);
  }
  terminate(): void {
    this.terminated = true;
  }
  /** The ids of the jobs posted so far. */
  ids(): string[] {
    return this.posted.map((r) => r.job.id);
  }
  /** Answers the latest request (or `seq`) with a result. */
  answer(result: RenderResult, seq = this.posted.at(-1)!.seq): void {
    this.onmessage?.({ data: { seq, ok: true, result, renderMs: 3 } } as MessageEvent);
  }
  /** Reports that the latest job threw. */
  reject(error: string): void {
    this.onmessage?.({ data: { seq: this.posted.at(-1)!.seq, ok: false, error } } as MessageEvent);
  }
  /** The latest answer could not be received. */
  garble(): void {
    this.onmessageerror?.({} as MessageEvent);
  }
  /** The worker dies (or never loaded). */
  crash(): void {
    this.onerror?.({ preventDefault() {} } as ErrorEvent);
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const service = createRenderService(() => {
    const w = new FakeWorker();
    workers.push(w);
    return w as unknown as RenderWorker;
  });
  return { service, workers, worker: (): FakeWorker => workers.at(-1)! };
}

const fake = (n: number): RenderedTrack => ({ left: new Float32Array(n), right: new Float32Array(n), loopStart: 0 });
/** Lets queued tasks (main-thread renders) and promise callbacks run. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('render service', () => {
  test('an ambience sound is a job like the others, and its arrays can be handed over without a copy', async () => {
    const { service, worker } = setup();
    const wind = service.ambience('wind');
    expect(worker().posted.map((r) => r.job)).toEqual([{ kind: 'ambience', id: 'wind' }]);
    const r = { left: new Float32Array(4), right: new Float32Array(4), rate: 16000 };
    worker().answer(r);
    expect(await wind).toBe(r);
    expect(transferables(r)).toEqual([r.left.buffer, r.right.buffer]);
  });

  test('renders one job at a time in the order asked; each answer settles its own job', async () => {
    const { service, workers, worker } = setup();
    const jump = service.sfx('jump');
    const title = service.track('title');
    const land = service.sfx('land');
    expect(workers).toHaveLength(1);
    expect(worker().ids()).toEqual(['jump']);

    const a = fake(1);
    worker().answer(a);
    expect(await jump).toBe(a);
    expect(worker().ids()).toEqual(['jump', 'title']);

    // An answer for a job that is not in flight is ignored.
    worker().answer(fake(2), worker().posted[0].seq);
    expect(worker().ids()).toEqual(['jump', 'title']);
    const t = fake(3);
    worker().answer(t);
    expect(await title).toBe(t);
    expect(worker().ids()).toEqual(['jump', 'title', 'land']);
    worker().answer(fake(4));
    await land;
  });

  test('hurry moves a waiting job ahead of the others of its kind; sound effects stay first', () => {
    const { service, worker } = setup();
    for (const id of ['jump', 'land', 'hit']) void service.sfx(id);
    void service.track('title');
    void service.track('monastery');
    service.hurry({ kind: 'track', id: 'monastery' });
    service.hurry({ kind: 'sfx', id: 'hit' });
    service.hurry({ kind: 'sfx', id: 'jump' }); // in flight: no effect
    service.hurry({ kind: 'track', id: 'boss' }); // never asked for: no effect
    for (let i = 0; i < 4; i++) worker().answer(fake(1));
    expect(worker().ids()).toEqual(['jump', 'hit', 'land', 'monastery', 'title']);
  });

  test('lets the worker go once every job has settled, and starts a new one for more work', async () => {
    const { service, workers } = setup();
    const done = service.sfx('jump');
    workers[0].answer(fake(1));
    await done;
    expect(workers[0].terminated).toBe(true);
    expect(workers[0].onmessage).toBeNull();
    void service.sfx('land');
    expect(workers).toHaveLength(2);
    expect(workers[1].ids()).toEqual(['land']);
  });

  test('a job that throws rejects only its own promise', async () => {
    const { service, worker } = setup();
    const bad = service.track('title');
    const good = service.sfx('jump');
    worker().reject("No track 'title'");
    await expect(bad).rejects.toThrow("No track 'title'");
    expect(worker().ids()).toEqual(['title', 'jump']);
    worker().answer(fake(1));
    await expect(good).resolves.toBeDefined();
  });

  test('an answer that cannot be received renders that job on the main thread; the worker goes on', async () => {
    const { service, workers, worker } = setup();
    const jump = service.sfx('jump');
    const land = service.sfx('land');
    worker().garble();
    const samples = await jump;
    expect(samples.left.length).toBeGreaterThan(0); // the real recipe, rendered here
    await settle();
    expect(workers).toHaveLength(1);
    expect(worker().ids()).toEqual(['jump', 'land']);
    worker().answer(fake(5));
    expect((await land).left.length).toBe(5);
  });

  test('a failing worker hands the job in flight and all waiting ones to the main thread, in order', async () => {
    const { service, workers, worker } = setup();
    const order: string[] = [];
    const jobs = [
      service.sfx('jump').then(() => order.push('jump')),
      service.sfx('land').then(() => order.push('land')),
      service.track('gameover').then(() => order.push('gameover')),
    ];
    worker().crash();
    expect(worker().terminated).toBe(true);
    await Promise.all(jobs);
    expect(order).toEqual(['jump', 'land', 'gameover']);
    // From now on the main thread renders; no new worker.
    await service.sfx('hit');
    expect(workers).toHaveLength(1);
  });

  test('without a worker everything renders on the main thread', async () => {
    const service = createRenderService(() => {
      throw new Error('no workers here');
    });
    const t = await service.track('gameover');
    expect(t.loopStart).toBeNull();
    expect(t.left.length).toBe(4 * 32000);
    const posting = createRenderService(() => {
      const w = new FakeWorker();
      w.postMessage = () => {
        throw new Error('cannot post');
      };
      return w as unknown as RenderWorker;
    });
    expect((await posting.sfx('jump')).left.length).toBeGreaterThan(0);
  });
});
