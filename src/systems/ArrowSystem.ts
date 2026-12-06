import { ARROW, SNAKE } from '../config/constants.ts';
import { wrapDelta } from '../core/wrap.ts';
import { Arrow } from '../entities/Arrow.ts';
import type { AsteroidSystem } from './AsteroidSystem.ts';
import { Pool } from './Pool.ts';
import type { IReleasedTail } from './SnakeSystem.ts';

export interface IArrowHit {
  x: number;
  y: number;
  rot: number;
  points: number;
}

export interface IHuntTarget {
  x: number;
  y: number;
  /** Bounding radius, for the hunt distance. */
  radius: number;
}

/**
 * Arrows flock (align, cohere, separate), steer away from asteroids and chase the ship when it is near. All distances
 * use the shortest way across the wrap. Two passes: every arrow's new velocity is computed from the current state,
 * then applied. Neighbour search is a plain pair loop (capped by ARROW.capacity). Three.js free.
 */
export class ArrowSystem {
  public readonly pool = new Pool<Arrow>(ARROW.capacity, () => new Arrow());
  private readonly w: number;
  private readonly h: number;
  private readonly arrowRadiusSq: number;
  private readonly asteroidRadii: readonly number[];
  private readonly newVx = new Float64Array(ARROW.capacity);
  private readonly newVy = new Float64Array(ARROW.capacity);
  // Scratch steering vector so the passes allocate nothing.
  private sx = 0;
  private sy = 0;

  constructor(w: number, h: number, arrowRadius: number, asteroidRadii: readonly number[]) {
    this.w = w;
    this.h = h;
    this.arrowRadiusSq = arrowRadius * arrowRadius;
    this.asteroidRadii = asteroidRadii;
  }

  public clear(): void {
    this.pool.clear();
  }

  /** Turns freed tail segments into arrows, keeping their position and heading. */
  public spawn(tails: readonly IReleasedTail[]): void {
    for (const t of tails) {
      const a = this.pool.acquire();
      if (!a) return;
      a.place(t.x, t.y, t.rot);
      a.vx = Math.cos(t.rot) * SNAKE.speed;
      a.vy = Math.sin(t.rot) * SNAKE.speed;
      a.scale = 1;
      a.hunting = false;
    }
  }

  /** Removes the arrow at index and reports it. */
  public hit(index: number): IArrowHit {
    const a = this.pool.items[index];
    const result: IArrowHit = { x: a.x, y: a.y, rot: a.rot, points: SNAKE.points.arrow };
    this.pool.releaseAt(index);
    return result;
  }

  public anyWithin(x: number, y: number, dist: number): boolean {
    const d2 = dist * dist;
    for (let i = 0; i < this.pool.count; i++) {
      const a = this.pool.items[i];
      const dx = wrapDelta(x, a.x, this.w);
      const dy = wrapDelta(y, a.y, this.h);
      if (dx * dx + dy * dy < d2) return true;
    }
    return false;
  }

  /** `target` is the ship, or null while it is dead. */
  public step(dt: number, asteroids: AsteroidSystem, target: IHuntTarget | null): void {
    const { pool } = this;
    for (let i = 0; i < pool.count; i++) this.computeVelocity(i, dt, asteroids, target);

    const drag = Math.pow(ARROW.drag, dt * 60);
    for (let i = 0; i < pool.count; i++) {
      const a = pool.items[i];
      a.storePrev();
      let vx = this.newVx[i] * drag;
      let vy = this.newVy[i] * drag;
      const speed = Math.hypot(vx, vy);
      if (speed < ARROW.minSpeed) {
        // Keep drifting rather than stopping; a standstill arrow has no heading.
        const s = speed > 1e-6 ? ARROW.minSpeed / speed : 0;
        vx = speed > 1e-6 ? vx * s : Math.cos(a.rot) * ARROW.minSpeed;
        vy = speed > 1e-6 ? vy * s : Math.sin(a.rot) * ARROW.minSpeed;
      }
      a.vx = vx;
      a.vy = vy;
      a.x += vx * dt;
      a.y += vy * dt;
      a.rot = Math.atan2(vy, vx);
      a.wrapInto(this.w, this.h);
    }
  }

  private computeVelocity(i: number, dt: number, asteroids: AsteroidSystem, target: IHuntTarget | null): void {
    const { pool } = this;
    const b = pool.items[i];
    let ax = 0, ay = 0, an = 0; // align: sum of neighbour velocities
    let cx = 0, cy = 0, cn = 0; // cohere: sum of offsets to neighbours
    let px = 0, py = 0, pn = 0; // separate: sum of away vectors
    for (let j = 0; j < pool.count; j++) {
      if (j === i) continue;
      const o = pool.items[j];
      const dx = wrapDelta(b.x, o.x, this.w);
      const dy = wrapDelta(b.y, o.y, this.h);
      const d2 = dx * dx + dy * dy;
      if (d2 < ARROW.alignRadiusSq) {
        ax += o.vx;
        ay += o.vy;
        an++;
      }
      if (d2 < ARROW.cohereRadiusSq) {
        cx += dx;
        cy += dy;
        cn++;
      }
      if (d2 < ARROW.separateRadiusSq) {
        if (d2 > 0) {
          px -= dx / (d2 * d2);
          py -= dy / (d2 * d2);
        }
        pn++;
      }
    }

    // Accumulated acceleration in units/s^2.
    let vx = 0;
    let vy = 0;
    if (an > 0) {
      this.steer(ax / an, ay / an, b);
      vx += this.sx * ARROW.alignWeight;
      vy += this.sy * ARROW.alignWeight;
    }
    if (cn > 0) {
      this.steer(cx / cn, cy / cn, b);
      vx += this.sx * ARROW.cohereWeight;
      vy += this.sy * ARROW.cohereWeight;
    }
    if (pn > 0) {
      this.steer(px / pn, py / pn, b);
      vx += this.sx * ARROW.separateWeight;
      vy += this.sy * ARROW.separateWeight;
    }

    // Avoid asteroids and hunt the ship: both steer towards the obstacle, scaled by a signed strength.
    let ox = 0, oy = 0, on = 0;
    b.hunting = false;
    for (let s = 0; s < asteroids.pools.length; s++) {
      const pl = asteroids.pools[s];
      const r = this.asteroidRadii[s];
      for (let k = 0; k < pl.count; k++) {
        const a = pl.items[k];
        const dx = wrapDelta(b.x, a.x, this.w);
        const dy = wrapDelta(b.y, a.y, this.h);
        if (dx * dx + dy * dy < this.arrowRadiusSq + r * r + ARROW.avoidExtraSq) {
          this.steer(dx, dy, b);
          ox += this.sx * ARROW.repel;
          oy += this.sy * ARROW.repel;
          on++;
        }
      }
    }
    if (target) {
      const dx = wrapDelta(b.x, target.x, this.w);
      const dy = wrapDelta(b.y, target.y, this.h);
      if (dx * dx + dy * dy < this.arrowRadiusSq + target.radius * target.radius + ARROW.huntExtraSq) {
        b.hunting = true;
        this.steer(dx, dy, b);
        ox += this.sx * ARROW.attract;
        oy += this.sy * ARROW.attract;
        on++;
      }
    }
    if (on > 0) {
      vx += (ox / on) * ARROW.avoidWeight;
      vy += (oy / on) * ARROW.avoidWeight;
    }

    vx = b.vx + vx * dt;
    vy = b.vy + vy * dt;
    const speed = Math.hypot(vx, vy);
    const k = speed > ARROW.maxSpeed ? ARROW.maxSpeed / speed : 1;
    this.newVx[i] = vx * k;
    this.newVy[i] = vy * k;
  }

  /**
   * Reynolds steering towards direction (dx, dy): desired velocity at max speed minus the current one, capped at the
   * maximum force. The result is an acceleration in units/s^2 stored in sx, sy.
   */
  private steer(dx: number, dy: number, b: Arrow): void {
    const len = Math.hypot(dx, dy);
    let tx = 0;
    let ty = 0;
    if (len > 0) {
      tx = (dx / len) * ARROW.maxSpeed - b.vx;
      ty = (dy / len) * ARROW.maxSpeed - b.vy;
    }
    const m = Math.hypot(tx, ty);
    if (m > ARROW.maxForce) {
      tx *= ARROW.maxForce / m;
      ty *= ARROW.maxForce / m;
    }
    this.sx = tx;
    this.sy = ty;
  }
}
