import { angleDelta, wrap, wrapDelta } from '../core/wrap.ts';

/**
 * Base simulation state in sim space (x right, y down the screen, rotation in radians, 0 = +x, clockwise on screen).
 * Previous values are kept for interpolation between fixed steps.
 */
export class Entity2D {
  public x = 0;
  public y = 0;
  public prevX = 0;
  public prevY = 0;
  public rot = 0;
  public prevRot = 0;
  public vx = 0;
  public vy = 0;

  /** Render-only uniform scale (rocket fade, bulge). Ghosts copy it. */
  public scale = 1;
  public roll = 0;
  /** True while flying in from off stage: not wrapped, not ghosted, and not hittable until it is fully inside. */
  public entering = false;

  /** Teleports without interpolating (spawn, respawn). */
  public place(x: number, y: number, rot: number): void {
    this.x = this.prevX = x;
    this.y = this.prevY = y;
    this.rot = this.prevRot = rot;
  }

  /** Call at the start of each simulation step, before moving. */
  public storePrev(): void {
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevRot = this.rot;
  }

  /** Wraps the position into the world. prev is left alone: interpolation takes the short way round. */
  public wrapInto(w: number, h: number): void {
    if (this.entering) return;
    this.x = wrap(this.x, w);
    this.y = wrap(this.y, h);
  }

  /** Interpolated position, wrapped into the world. */
  public renderX(alpha: number, w: number): number {
    if (this.entering) return this.prevX + (this.x - this.prevX) * alpha;
    return wrap(this.prevX + wrapDelta(this.prevX, this.x, w) * alpha, w);
  }

  public renderY(alpha: number, h: number): number {
    if (this.entering) return this.prevY + (this.y - this.prevY) * alpha;
    return wrap(this.prevY + wrapDelta(this.prevY, this.y, h) * alpha, h);
  }

  public renderRot(alpha: number): number {
    return this.prevRot + angleDelta(this.prevRot, this.rot) * alpha;
  }
}
