/** Absorbs float error, so 60 frames of 1000 / 60 ms are 60 steps. */
const EPS = 1e-6;

/** Runs a simulation step function at a fixed rate, whatever the frame rate is. */
export class FixedLoop {
  /** Interpolation factor between the last two steps, in [0, 1). */
  alpha = 0;
  private acc = 0;
  private readonly stepMs: number;

  constructor(
    private readonly stepFn: () => void,
    hz = 60,
    private readonly maxSteps = 5,
  ) {
    this.stepMs = 1000 / hz;
  }

  /**
   * Adds the elapsed time and runs as many whole steps as it covers, at most `maxSteps`.
   * When that cap is hit, whole steps still owed are dropped and only the fraction of
   * a step is kept, so a long pause (a hidden tab) does not cause a burst of catch-up.
   * Returns the number of steps run.
   */
  advance(elapsedMs: number): number {
    this.acc += Math.max(0, elapsedMs);
    let steps = 0;
    while (this.acc >= this.stepMs - EPS && steps < this.maxSteps) {
      this.acc -= this.stepMs;
      this.stepFn();
      steps++;
    }
    if (this.acc >= this.stepMs) this.acc %= this.stepMs;
    if (this.acc < 0) this.acc = 0;
    this.alpha = this.acc / this.stepMs;
    return steps;
  }
}
