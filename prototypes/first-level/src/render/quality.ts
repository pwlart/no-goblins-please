/** Render quality: scales particle and rain counts, the light buffer and which full-resolution passes run. */
export type Quality = 'high' | 'standard' | 'low';

export const QUALITIES: readonly Quality[] = ['high', 'standard', 'low'];

/** The quality the `quality` address parameter names, or null when it names none (the automatic choice). */
export function qualityParam(value: string | null): Quality | null {
  return QUALITIES.find((q) => q === value) ?? null;
}

/** The quality from the `quality` address parameter; anything else is High, where the automatic choice starts. */
export function parseQuality(value: string | null): Quality {
  return qualityParam(value) ?? 'high';
}

/** Frame intervals (ms) summed in one measurement of the automatic choice: a few seconds, whatever the refresh rate. */
export const AUTO_WINDOW_MS = 3000;
/** The fewest intervals a measurement needs, so a window with a few long frames is not decided on too little. */
export const AUTO_MIN_FRAMES = 30;
/** A slower interval counts as this long in the percentile, so one stall is one slow sample but a scene at 3 fps still decides. */
export const AUTO_MAX_INTERVAL_MS = 250;
/** Intervals longer than this are a pause (a hidden tab coming back), not slowness: they are left out entirely. */
export const AUTO_PAUSE_MS = 1000;
/** After a scene change and after a step down the frames are not measured for this long: shader compiles, buffer re-creation and zone loading are one-off costs. */
export const AUTO_SETTLE_MS = 500;
/** A measurement whose 90th percentile interval exceeds this steps down: clearly under 60 frames per second. */
export const AUTO_SLOW_MS = 18;

/** The `p`-th percentile (0 to 1) of `times` by nearest rank: the smallest value at least that share of them do not exceed. */
export function percentile(times: readonly number[], p: number): number {
  const sorted = [...times].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
}

/**
 * The automatic quality choice: it starts at High and measures the first `AUTO_WINDOW_MS` of
 * `requestAnimationFrame` intervals. When their 90th percentile exceeds `AUTO_SLOW_MS`, it steps down
 * one level and measures the next window the same way. It stops at the first window within the
 * budget, or at Low.
 *
 * The budget is the same on every display: 18 ms of interval, not a share of the refresh period. At
 * 144 Hz a frame costing 14 ms is presented at 20.8 ms intervals and steps down; at 60 Hz the same
 * frame shows 16.7 ms and stays. That is intended: in the first case the player really gets fewer
 * than 60 frames per second, so the lower quality is right.
 *
 * The interval is the one measure that sees a GPU-bound frame: the time the game spends in its own
 * calls does not (`gl.finish` returns early under ANGLE). A display at 144 Hz gives 6.9 ms and passes;
 * 30 frames per second gives 33 ms and steps down. The percentile lets one in ten intervals be slow,
 * and an interval counts at most `AUTO_MAX_INTERVAL_MS`, so a hitch is one slow sample. Sustained
 * slowness (3 fps) still fills a window and decides. Only a pause over `AUTO_PAUSE_MS` is dropped, and
 * the first `AUTO_SETTLE_MS` after a scene change or a step down are not measured.
 *
 * The first scene (the title screen) may be far lighter than the level, so every scene it has not
 * measured yet (`enter`: each new zone, the locked boss arena) starts a measurement again. It only
 * ever steps down.
 */
export class AutoQuality {
  private times: number[] = [];
  private elapsed = 0;
  private settle = 0;
  private done: boolean;
  private readonly scenes = new Set<string>();

  constructor(public quality: Quality = 'high') {
    this.done = quality === 'low';
  }

  /**
   * The frames from now on show `scene`. The first scene is measured by the first measurement; any
   * later one not seen before starts a measurement over (unless at Low).
   */
  enter(scene: string): void {
    if (this.scenes.has(scene)) return;
    this.scenes.add(scene);
    if (this.quality === 'low') return;
    this.reset();
    if (this.scenes.size === 1) return;
    this.done = false;
  }

  /** Starts a measurement over, after the settling time. */
  private reset(): void {
    this.times = [];
    this.elapsed = 0;
    this.settle = AUTO_SETTLE_MS;
  }

  /** Whether it still measures. */
  get measuring(): boolean {
    return !this.done;
  }

  /** Records the interval since the previous frame (ms). Returns the new quality when this frame decided a step down, else null. */
  record(intervalMs: number): Quality | null {
    if (this.done || !(intervalMs > 0) || intervalMs > AUTO_PAUSE_MS) return null;
    if (this.settle > 0) {
      this.settle -= intervalMs;
      return null;
    }
    this.times.push(Math.min(intervalMs, AUTO_MAX_INTERVAL_MS));
    this.elapsed += intervalMs;
    if (this.elapsed < AUTO_WINDOW_MS || this.times.length < AUTO_MIN_FRAMES) return null;
    const slow = percentile(this.times, 0.9) > AUTO_SLOW_MS;
    this.reset();
    const next = QUALITIES[QUALITIES.indexOf(this.quality) + 1];
    if (!slow || next === undefined) {
      this.done = true;
      return null;
    }
    this.quality = next;
    if (next === 'low') this.done = true;
    return next;
  }
}
