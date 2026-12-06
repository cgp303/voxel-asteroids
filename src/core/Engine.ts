// Copied from voxel-games/src/core/Engine.ts on 2026-11-26; modified: fixed-step update loop plus per-frame render.
import { Time } from './Time.ts';
import { TIMING } from '../config/constants.ts';

export type UpdateFn = (dt: number) => void;
/** alpha = interpolation factor between the previous and current simulation state (0..1). */
export type RenderFn = (alpha: number, time: Time) => void;

/**
 * Owns the single animation loop. Simulation runs in fixed steps; rendering runs once per display frame.
 */
export class Engine {
  public readonly time = new Time(TIMING.step, TIMING.maxFrame);
  /** Simulation steps executed in the last completed second (for debugging). */
  public stepsPerSecond = 0;

  private running = false;
  private rafId: number | null = null;
  private update: UpdateFn | null = null;
  private render: RenderFn | null = null;
  private stepCount = 0;
  private rateStartMs = 0;

  public setUpdate(update: UpdateFn): void {
    this.update = update;
  }

  public setRender(render: RenderFn): void {
    this.render = render;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.time.reset();
    this.stepCount = 0;
    this.rateStartMs = performance.now();

    const frame = (now: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(frame);
      this.time.tick(now);
      while (this.time.consumeStep()) {
        this.update?.(this.time.step);
        this.stepCount++;
      }
      this.render?.(this.time.alpha, this.time);

      if (now - this.rateStartMs >= 1000) {
        this.stepsPerSecond = (this.stepCount * 1000) / (now - this.rateStartMs);
        this.stepCount = 0;
        this.rateStartMs = now;
      }
    };

    this.rafId = requestAnimationFrame(frame);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public get isRunning(): boolean {
    return this.running;
  }
}
