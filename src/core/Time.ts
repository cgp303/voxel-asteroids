// Copied from voxel-games/src/core/Time.ts on 2026-11-26; modified: fixed-step accumulator, interpolation factor.

/**
 * Frame timing with a fixed-step accumulator.
 * Call tick() once per frame, then loop `while (time.consumeStep()) update(time.step)`,
 * then render with `time.alpha`.
 */
export class Time {
  /** Seconds since last frame (clamped) */
  public delta = 0;
  /** Seconds since engine start */
  public elapsed = 0;
  /** Fixed simulation step in seconds */
  public readonly step: number;
  /** Fraction of a step left in the accumulator (0..1), for render interpolation */
  public alpha = 0;

  private lastMs: number;
  private accumulator = 0;
  private readonly maxDelta: number;

  constructor(step = 1 / 120, maxDeltaSeconds = 0.1, nowMs: number = performance.now()) {
    this.step = step;
    this.maxDelta = maxDeltaSeconds;
    this.lastMs = nowMs;
  }

  /** Call once at the start of each frame */
  public tick(nowMs: number = performance.now()): void {
    const raw = (nowMs - this.lastMs) / 1000;
    this.lastMs = nowMs;
    this.delta = Math.min(Math.max(raw, 0), this.maxDelta);
    this.elapsed += this.delta;
    this.accumulator += this.delta;
    this.alpha = this.accumulator / this.step;
  }

  /** Consumes one fixed step if available. Updates alpha to the remainder. */
  public consumeStep(): boolean {
    if (this.accumulator < this.step) {
      this.alpha = this.accumulator / this.step;
      return false;
    }
    this.accumulator -= this.step;
    this.alpha = this.accumulator / this.step;
    return true;
  }

  public reset(nowMs: number = performance.now()): void {
    this.lastMs = nowMs;
    this.delta = 0;
    this.elapsed = 0;
    this.accumulator = 0;
    this.alpha = 0;
  }
}
