import { ROCKET } from '../config/constants.ts';
import { sampleCurve } from '../core/curve.ts';
import { Entity2D } from '../entities/Entity2D.ts';
import { Pool } from './Pool.ts';

export class Rocket extends Entity2D {
  public age = 0;
}

const POOL_SIZE = 16;

/** Pooled rockets: firing with a cooldown, straight flight, lifespan and the pop-in / fade-out scale. Three.js free. */
export class RocketSystem {
  public readonly pool = new Pool(POOL_SIZE, () => new Rocket());
  private cooldown = 0;

  /**
   * Call every simulation step. fireX/fireY/fireRot describe the muzzle in sim space and are only used when firing.
   * Returns true when a rocket was launched.
   */
  public step(dt: number, wantFire: boolean, fireX: number, fireY: number, fireRot: number, w: number, h: number): boolean {
    this.cooldown = Math.max(0, this.cooldown - dt);

    for (let i = this.pool.count - 1; i >= 0; i--) {
      const r = this.pool.items[i];
      r.age += dt;
      if (r.age >= ROCKET.lifespan) {
        this.pool.releaseAt(i);
        continue;
      }
      r.storePrev();
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.wrapInto(w, h);
      r.scale = sampleCurve(ROCKET.fade, r.age / ROCKET.lifespan);
    }

    if (!wantFire || this.cooldown > 0) return false;
    const r = this.pool.acquire();
    if (!r) return false;
    this.cooldown = ROCKET.cooldown;
    r.place(fireX, fireY, fireRot);
    r.vx = Math.cos(fireRot) * ROCKET.speed;
    r.vy = Math.sin(fireRot) * ROCKET.speed;
    r.age = 0;
    r.scale = 0;
    return true;
  }

  public clear(): void {
    this.pool.clear();
    this.cooldown = 0;
  }
}
