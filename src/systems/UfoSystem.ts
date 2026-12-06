import { UFO } from '../config/constants.ts';
import { wrapDelta } from '../core/wrap.ts';
import { Entity2D } from '../entities/Entity2D.ts';
import type { ArrowSystem, IHuntTarget } from './ArrowSystem.ts';
import { SIZE_MEDIUM, type AsteroidSystem } from './AsteroidSystem.ts';
import { Pool } from './Pool.ts';

type Random = () => number;

export class Ufo extends Entity2D {
  public alive = false;
  /** False until it has flown fully onto the stage; it is not wrapped and cannot be hit before then. */
  public entered = false;
  public leaving = false;
  /** Travel direction along x: +1 enters from the left, -1 from the right. */
  public dir = 1;
  public age = 0;
  /** Render only: spin about the vertical axis. */
  public spinAngle = 0;
  public zig = 1;
  public zigTimer = 0;
  public stayFor = 0;
  public checkTimer = 0;
  public playerTimer = 0;
  public cooldown = 0;
}

export class UfoMissile extends Entity2D {
  public age = 0;
}

const between = (r: readonly number[], t: number): number => r[0] + (r[1] - r[0]) * t;

/**
 * One UFO at a time: spawns after a random wait, flies in from off stage, zig-zags around the asteroids, shoots at
 * snake arrows, big/medium asteroids (by chance) and roughly at the player, then flies off. It is never wrapped. Its
 * spin is render only. Three.js free.
 */
export class UfoSystem {
  public readonly ufo = new Ufo();
  public readonly missiles = new Pool(UFO.missile.capacity, () => new UfoMissile());
  /** Random wait range between UFOs in seconds. Change at run time to set how often they appear. */
  public intervalMin: number = UFO.spawnInterval[0];
  public intervalMax: number = UFO.spawnInterval[1];
  /** Turn off to stop new UFOs appearing. */
  public enabled = true;
  /** Called when the UFO comes on and when it fires a missile. */
  public onSpawn: () => void = () => {};
  public onFire: () => void = () => {};
  /** Called whenever the UFO is removed: destroyed, flown off, or cleared. */
  public onGone: () => void = () => {};
  /** Seconds a missile flies before it expires. */
  public missileLife: number = UFO.missile.lifespan;
  private nextIn: number;
  private readonly w: number;
  private readonly h: number;
  private readonly radius: number;
  private readonly asteroidRadii: readonly number[];
  private readonly random: Random;

  constructor(w: number, h: number, radius: number, asteroidRadii: readonly number[], random: Random = Math.random) {
    this.w = w;
    this.h = h;
    this.radius = radius;
    this.asteroidRadii = asteroidRadii;
    this.random = random;
    this.nextIn = this.rollInterval();
  }

  public setInterval(min: number, max: number): void {
    this.intervalMin = Math.min(min, max);
    this.intervalMax = Math.max(min, max);
    this.nextIn = Math.min(this.nextIn, this.intervalMax);
  }

  private rollInterval(): number {
    return between([this.intervalMin, this.intervalMax], this.random());
  }

  public clear(): void {
    if (this.ufo.alive) this.onGone();
    this.ufo.alive = false;
    this.missiles.clear();
    this.nextIn = this.rollInterval();
  }

  /** Removes the UFO (it was destroyed) and starts the wait for the next one. */
  public kill(): void {
    this.ufo.alive = false;
    this.onGone();
    this.nextIn = this.rollInterval();
  }

  /** Brings a UFO on now, if there is not one already. */
  public spawn(): boolean {
    const u = this.ufo;
    if (u.alive) return false;
    u.alive = true;
    u.entered = false;
    u.leaving = false;
    u.dir = this.random() < 0.5 ? 1 : -1;
    u.age = 0;
    u.stayFor = between(UFO.stay, this.random());
    u.zig = this.random() < 0.5 ? 1 : -1;
    u.zigTimer = between(UFO.zigDuration, this.random());
    u.checkTimer = UFO.checkInterval;
    u.playerTimer = between(UFO.playerInterval, this.random());
    u.cooldown = 1;
    const x = u.dir > 0 ? -this.radius : this.w + this.radius;
    u.place(x, this.h * (0.25 + this.random() * 0.5), 0);
    u.vx = u.dir * UFO.speed;
    u.vy = 0;
    this.onSpawn();
    return true;
  }

  /** `spawning` is false outside the game proper: no new UFOs are brought on. `target` is the ship, or null while it is dead. */
  public step(dt: number, spawning: boolean, asteroids: AsteroidSystem, arrows: ArrowSystem, target: IHuntTarget | null): void {
    this.stepMissiles(dt);
    const u = this.ufo;
    if (!u.alive) {
      if (spawning && this.enabled) {
        this.nextIn -= dt;
        if (this.nextIn <= 0) this.spawn();
      }
      return;
    }
    u.storePrev();
    u.age += dt;
    u.spinAngle += UFO.spinRate * dt;
    u.cooldown = Math.max(0, u.cooldown - dt);

    this.steer(u, dt, asteroids);
    u.x += u.vx * dt;
    u.y += u.vy * dt;

    if (!u.entered && u.x > this.radius && u.x < this.w - this.radius) u.entered = true;
    if (u.entered && !u.leaving && u.age > u.stayFor) {
      u.leaving = true;
      u.dir = u.x < this.w / 2 ? -1 : 1;
    }
    if (u.leaving && (u.x < -this.radius * 2 || u.x > this.w + this.radius * 2)) {
      this.kill();
      return;
    }
    if (u.entered) this.shoot(u, dt, asteroids, arrows, target);
  }

  private steer(u: Ufo, dt: number, asteroids: AsteroidSystem): void {
    u.zigTimer -= dt;
    if (u.zigTimer <= 0) {
      u.zig = -u.zig;
      u.zigTimer = between(UFO.zigDuration, this.random());
    }
    // On stage it turns back before the far edge; it stays inside the top and bottom.
    if (u.entered && !u.leaving) {
      if (u.x > this.w - this.radius * 2) u.dir = -1;
      else if (u.x < this.radius * 2) u.dir = 1;
    }
    if (u.y < UFO.edgeMargin) u.zig = 1;
    else if (u.y > this.h - UFO.edgeMargin) u.zig = -1;
    const angle = (u.dir > 0 ? 0 : Math.PI) + u.dir * u.zig * UFO.zigAngle;
    let wantX = Math.cos(angle) * UFO.speed;
    let wantY = Math.sin(angle) * UFO.speed;
    if (u.leaving) {
      wantX = u.dir * UFO.speed;
      wantY = 0;
    }
    const k = Math.min(1, UFO.agility * dt);
    u.vx += (wantX - u.vx) * k;
    u.vy += (wantY - u.vy) * k;

    if (u.entered) {
      for (let s = 0; s < asteroids.pools.length; s++) {
        const pool = asteroids.pools[s];
        const reach = this.radius + this.asteroidRadii[s] + UFO.avoidRange;
        for (let i = 0; i < pool.count; i++) {
          const a = pool.items[i];
          const dx = wrapDelta(a.x, u.x, this.w);
          const dy = wrapDelta(a.y, u.y, this.h);
          const d = Math.hypot(dx, dy);
          if (d >= reach || d === 0) continue;
          const push = (UFO.avoidAccel * (1 - d / reach) * dt) / d;
          u.vx += dx * push;
          u.vy += dy * push;
        }
      }
    }
    const speed = Math.hypot(u.vx, u.vy);
    const max = UFO.speed * 1.6;
    if (speed > max) {
      u.vx *= max / speed;
      u.vy *= max / speed;
    }
  }

  private shoot(u: Ufo, dt: number, asteroids: AsteroidSystem, arrows: ArrowSystem, target: IHuntTarget | null): void {
    u.checkTimer -= dt;
    if (u.checkTimer <= 0) {
      u.checkTimer += UFO.checkInterval;
      if (u.cooldown <= 0) this.shootTargets(u, asteroids, arrows);
    }
    u.playerTimer -= dt;
    if (u.playerTimer <= 0) {
      u.playerTimer = between(UFO.playerInterval, this.random());
      if (target && u.cooldown <= 0) {
        const angle = Math.atan2(wrapDelta(u.y, target.y, this.h), wrapDelta(u.x, target.x, this.w));
        this.fire(u, angle + (this.random() * 2 - 1) * UFO.playerError);
      }
    }
  }

  /** An opportunity is a snake arrow, or a big or medium asteroid, within range; each is taken by chance. */
  private shootTargets(u: Ufo, asteroids: AsteroidSystem, arrows: ArrowSystem): void {
    const rangeSq = UFO.range * UFO.range;
    let best = rangeSq;
    let bx = 0;
    let by = 0;
    let found = false;
    for (let i = 0; i < arrows.pool.count; i++) {
      const a = arrows.pool.items[i];
      const dx = wrapDelta(u.x, a.x, this.w);
      const dy = wrapDelta(u.y, a.y, this.h);
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        bx = dx;
        by = dy;
        found = true;
      }
    }
    if (found && this.random() < UFO.arrowChance) {
      this.fire(u, Math.atan2(by, bx) + (this.random() * 2 - 1) * UFO.targetError);
      return;
    }
    best = rangeSq;
    found = false;
    for (let s = 0; s <= SIZE_MEDIUM; s++) {
      const pool = asteroids.pools[s];
      for (let i = 0; i < pool.count; i++) {
        const a = pool.items[i];
        const dx = wrapDelta(u.x, a.x, this.w);
        const dy = wrapDelta(u.y, a.y, this.h);
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          bx = dx;
          by = dy;
          found = true;
        }
      }
    }
    if (found && this.random() < UFO.asteroidChance) {
      this.fire(u, Math.atan2(by, bx) + (this.random() * 2 - 1) * UFO.targetError);
    }
  }

  private fire(u: Ufo, angle: number): void {
    const m = this.missiles.acquire();
    if (!m) return;
    u.cooldown = UFO.cooldown;
    this.onFire();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    // Starts at the saucer's rim so it does not appear from its centre.
    m.place(u.x + c * this.radius * 0.6, u.y + s * this.radius * 0.6, angle);
    m.vx = c * UFO.missile.speed;
    m.vy = s * UFO.missile.speed;
    m.age = 0;
    m.scale = 1;
    m.roll = 0;
  }

  private stepMissiles(dt: number): void {
    for (let i = this.missiles.count - 1; i >= 0; i--) {
      const m = this.missiles.items[i];
      m.age += dt;
      m.roll = m.age * UFO.missile.spin;
      if (m.age >= this.missileLife) {
        this.missiles.releaseAt(i);
        continue;
      }
      m.storePrev();
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.wrapInto(this.w, this.h);
    }
  }
}
