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

/** Frames in one measurement of the automatic choice. */
export const AUTO_FRAMES = 120;
/** The budget of a frame at 60 frames per second, ms: a measurement whose 95th percentile exceeds it steps down. */
export const FRAME_BUDGET_MS = 16.7;

/** The 95th percentile of `times` by nearest rank: the smallest value at least 95 % of them do not exceed. */
export function percentile95(times: readonly number[]): number {
  const sorted = [...times].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)];
}

/**
 * The automatic quality choice: it starts at High and measures the first `AUTO_FRAMES` frames. When
 * their 95th percentile exceeds `FRAME_BUDGET_MS`, it steps down one level and measures the next
 * `AUTO_FRAMES` frames the same way. It stops at the first measurement within the budget, or at Low.
 * The nearest-rank percentile lets 6 of 120 frames be slow (loading, shader compilation) without a
 * step down.
 *
 * The first scene (the title screen) may be far lighter than the level, so every scene it has not
 * measured yet (`enter`: each new zone, the locked boss arena) starts a measurement again. It only
 * ever steps down.
 */
export class AutoQuality {
  private times: number[] = [];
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
    if (this.scenes.size === 1 || this.quality === 'low') return;
    this.done = false;
    this.times = [];
  }

  /** Whether it still measures. */
  get measuring(): boolean {
    return !this.done;
  }

  /** Records the time of one frame (ms). Returns the new quality when this frame decided a step down, else null. */
  record(ms: number): Quality | null {
    if (this.done) return null;
    this.times.push(ms);
    if (this.times.length < AUTO_FRAMES) return null;
    const slow = percentile95(this.times) > FRAME_BUDGET_MS;
    this.times = [];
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
