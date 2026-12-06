import { ASTEROID } from '../config/constants.ts';
import { wrapDelta } from '../core/wrap.ts';
import { edgeSpawn } from '../core/edgeSpawn.ts';
import { Asteroid } from '../entities/Asteroid.ts';
import { Pool } from './Pool.ts';

export const SIZE_BIG = 0;
export const SIZE_MEDIUM = 1;
export const SIZE_SMALL = 2;
export const SIZE_COUNT = 3;

type Random = () => number;

/** One pool per asteroid size; spawning, drift, spin and splitting. Three.js free. */
export class AsteroidSystem {
  public readonly pools: Pool<Asteroid>[] = [];
  private readonly random: Random;
  private readonly w: number;
  private readonly h: number;

  constructor(w: number, h: number, random: Random = Math.random) {
    this.w = w;
    this.h = h;
    this.random = random;
    for (let s = 0; s < SIZE_COUNT; s++) this.pools.push(new Pool(ASTEROID.capacity[s], () => new Asteroid()));
  }

  public get total(): number {
    let n = 0;
    for (const p of this.pools) n += p.count;
    return n;
  }

  /** Spawns one asteroid of the given size at (x, y) with a random heading and spin direction. Null if the pool is full. */
  public spawn(size: number, x: number, y: number): Asteroid | null {
    const a = this.pools[size].acquire();
    if (!a) return null;
    const heading = this.random() * Math.PI * 2;
    a.place(x, y, this.random() * Math.PI * 2);
    a.entering = false;
    a.vx = Math.cos(heading) * ASTEROID.speed[size];
    a.vy = Math.sin(heading) * ASTEROID.speed[size];
    a.spin = (this.random() < 0.5 ? -1 : 1) * ASTEROID.spin[size];
    return a;
  }

  /**
   * Places count big asteroids at random positions at least avoidDist from (avoidX, avoidY), measured across the wrap
   * (the ship's spawn point).
   */
  public spawnField(count: number, avoidX: number, avoidY: number, avoidDist: number): void {
    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 50; tries++) {
        x = this.random() * this.w;
        y = this.random() * this.h;
        const dx = Math.min(Math.abs(x - avoidX), this.w - Math.abs(x - avoidX));
        const dy = Math.min(Math.abs(y - avoidY), this.h - Math.abs(y - avoidY));
        if (dx * dx + dy * dy >= avoidDist * avoidDist) break;
      }
      this.spawn(SIZE_BIG, x, y);
    }
  }

  /** Removes the asteroid at index in the size's pool and spawns its pieces at the same spot. Returns the piece count. */
  public split(size: number, index: number): number {
    const pool = this.pools[size];
    const a = pool.items[index];
    const x = a.x;
    const y = a.y;
    pool.releaseAt(index);
    let made = 0;
    for (let i = 0; i < ASTEROID.splitInto[size]; i++) {
      if (this.spawn(size + 1, x, y)) made++;
    }
    return made;
  }

  /**
   * Brings a big asteroid in from off stage, away from (avoidX, avoidY). It is not wrapped or hittable until its
   * centre is `margin` inside the edge.
   */
  public spawnEntering(avoidX: number, avoidY: number, margin: number): Asteroid | null {
    const p = edgeSpawn(avoidX, avoidY, this.w, this.h, margin, this.random);
    const a = this.spawn(SIZE_BIG, p.x, p.y);
    if (!a) return null;
    a.entering = true;
    a.enterMargin = margin;
    a.vx = Math.cos(p.rot) * ASTEROID.speed[SIZE_BIG];
    a.vy = Math.sin(p.rot) * ASTEROID.speed[SIZE_BIG];
    return a;
  }

  /** Total size of the live asteroids in big-asteroid units: a medium counts 1/4, a small 1/16. */
  public get mass(): number {
    let m = 0;
    for (let s = 0; s < SIZE_COUNT; s++) m += this.pools[s].count / 4 ** s;
    return m;
  }

  /** Splits a uniformly chosen live asteroid (debug). Returns false if there are none. */
  public splitRandom(): boolean {
    let pick = Math.floor(this.random() * this.total);
    for (let s = 0; s < SIZE_COUNT; s++) {
      const pool = this.pools[s];
      if (pick < pool.count) {
        this.split(s, pick);
        return true;
      }
      pick -= pool.count;
    }
    return false;
  }

  public clear(): void {
    for (const p of this.pools) p.clear();
  }

  /** True if any asteroid's centre is within dist of (x, y), measured across the wrap. */
  public anyWithin(x: number, y: number, dist: number): boolean {
    const d2 = dist * dist;
    for (const pool of this.pools) {
      for (let i = 0; i < pool.count; i++) {
        const a = pool.items[i];
        const dx = wrapDelta(x, a.x, this.w);
        const dy = wrapDelta(y, a.y, this.h);
        if (dx * dx + dy * dy < d2) return true;
      }
    }
    return false;
  }

  public step(dt: number): void {
    for (const pool of this.pools) {
      for (let i = 0; i < pool.count; i++) {
        const a = pool.items[i];
        a.storePrev();
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        a.rot += a.spin * dt;
        if (a.entering) {
          const m = a.enterMargin;
          if (a.x >= m && a.x <= this.w - m && a.y >= m && a.y <= this.h - m) a.entering = false;
        }
        a.wrapInto(this.w, this.h);
      }
    }
  }
}
