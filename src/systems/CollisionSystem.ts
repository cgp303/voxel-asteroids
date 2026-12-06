import type { IFootprint } from '../config/interfaces.ts';
import { ASTEROID_POINTS, HITBOX } from '../config/constants.ts';
import { circlesOverlap, segmentHitsFootprint, solidOverlap, type IContact } from '../collision/shapeTests.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { Ship } from '../entities/Ship.ts';
import { SIZE_COUNT, type AsteroidSystem } from './AsteroidSystem.ts';
import type { RocketSystem } from './RocketSystem.ts';
import type { ArrowSystem, IArrowHit } from './ArrowSystem.ts';
import type { ISnakeHit, SnakeSystem } from './SnakeSystem.ts';

/** Payloads of the events the collision system emits. */
export interface IAsteroidDestroyed {
  size: number;
  x: number;
  y: number;
  rot: number;
  points: number;
}
export interface IShipHit {
  x: number;
  y: number;
}
type Shape = { footprint: IFootprint; radius: number };

export interface ICollisionShapes {
  ship: Shape;
  /** Distance from the rocket centre to its tip. */
  rocketReach: number;
  /** Per asteroid size. */
  asteroids: ReadonlyArray<Shape>;
  snakeHead: Shape;
  snakeBody: Shape;
  snakeTail: Shape;
}

/**
 * Collision pairs: rocket -> asteroid / snake part (split, score), ship <- asteroid / snake part. Circle test first,
 * then the exact footprint test. The counts are small enough that a spatial grid is not needed yet. Three.js free.
 * Emits 'asteroidDestroyed', 'snakeHit' and 'shipHit' on the bus.
 */
export class CollisionSystem {
  private readonly shapes: ICollisionShapes;
  private readonly bus: EventBus;
  private readonly w: number;
  private readonly h: number;
  private readonly contact: IContact = { x: 0, y: 0, count: 0 };

  constructor(shapes: ICollisionShapes, bus: EventBus, w: number, h: number) {
    if (shapes.asteroids.length !== SIZE_COUNT) throw new Error('CollisionSystem: one shape per asteroid size');
    this.shapes = shapes;
    this.bus = bus;
    this.w = w;
    this.h = h;
  }

  /** Call once per simulation step, after everything has moved. */
  public step(ship: Ship, rockets: RocketSystem, asteroids: AsteroidSystem, snakes: SnakeSystem, arrows: ArrowSystem): void {
    this.rocketsVsTargets(rockets, asteroids, snakes, arrows);
    if (ship.alive) {
      this.shipVsAsteroids(ship, asteroids);
      if (ship.alive) this.shipVsSnakes(ship, snakes);
      if (ship.alive) this.shipVsArrows(ship, arrows);
    }
  }

  private rocketsVsTargets(rockets: RocketSystem, asteroids: AsteroidSystem, snakes: SnakeSystem, arrows: ArrowSystem): void {
    const reach = this.shapes.rocketReach;
    const rp = rockets.pool;
    for (let ri = rp.count - 1; ri >= 0; ri--) {
      const r = rp.items[ri];
      // The tip sweeps from where it was to where it is, so nothing can be tunnelled through.
      const cx = Math.cos(r.rot) * reach;
      const cy = Math.sin(r.rot) * reach;
      const ax = r.prevX + cx;
      const ay = r.prevY + cy;
      const bx = r.x + cx;
      const by = r.y + cy;
      const sweep = Math.hypot(bx - ax, by - ay) + 1;
      if (this.rocketHitsAsteroid(asteroids, ax, ay, bx, by, sweep) || this.rocketHitsSnake(snakes, ax, ay, bx, by, sweep) || this.rocketHitsArrow(arrows, ax, ay, bx, by, sweep)) {
        rp.releaseAt(ri);
      }
    }
  }

  private rocketHitsAsteroid(asteroids: AsteroidSystem, ax: number, ay: number, bx: number, by: number, sweep: number): boolean {
    const { w, h } = this;
    for (let size = 0; size < SIZE_COUNT; size++) {
      const shape = this.shapes.asteroids[size];
      const pool = asteroids.pools[size];
      for (let ai = 0; ai < pool.count; ai++) {
        const a = pool.items[ai];
        if (a.entering) continue;
        if (!circlesOverlap(bx, by, sweep, a.x, a.y, shape.radius * HITBOX.asteroid, w, h)) continue;
        if (segmentHitsFootprint(shape.footprint, HITBOX.asteroid, a.x, a.y, a.rot, ax, ay, bx, by, w, h) < 0) continue;
        const payload: IAsteroidDestroyed = { size, x: a.x, y: a.y, rot: a.rot, points: ASTEROID_POINTS[size] };
        asteroids.split(size, ai);
        this.bus.emit('asteroidDestroyed', payload);
        return true;
      }
    }
    return false;
  }

  private rocketHitsSnake(snakes: SnakeSystem, ax: number, ay: number, bx: number, by: number, sweep: number): boolean {
    const { w, h } = this;
    for (let si = 0; si < snakes.snakes.length; si++) {
      const snake = snakes.snakes[si];
      for (let k = 0; k < snake.count; k++) {
        const shape = this.snakeShape(snake.modelOf(k));
        const seg = snake.segs[k];
        if (seg.entering) continue;
        const scale = HITBOX.snake * seg.scale;
        if (!circlesOverlap(bx, by, sweep, seg.x, seg.y, shape.radius * scale, w, h)) continue;
        if (segmentHitsFootprint(shape.footprint, scale, seg.x, seg.y, seg.rot, ax, ay, bx, by, w, h) < 0) continue;
        this.bus.emit<ISnakeHit>('snakeHit', snakes.hit(si, k));
        return true;
      }
    }
    return false;
  }

  private rocketHitsArrow(arrows: ArrowSystem, ax: number, ay: number, bx: number, by: number, sweep: number): boolean {
    const { w, h } = this;
    const shape = this.shapes.snakeBody;
    for (let i = 0; i < arrows.pool.count; i++) {
      const a = arrows.pool.items[i];
      if (!circlesOverlap(bx, by, sweep, a.x, a.y, shape.radius * HITBOX.snake, w, h)) continue;
      if (segmentHitsFootprint(shape.footprint, HITBOX.snake, a.x, a.y, a.rot, ax, ay, bx, by, w, h) < 0) continue;
      this.bus.emit<IArrowHit>('arrowHit', arrows.hit(i));
      return true;
    }
    return false;
  }

  private shipVsArrows(ship: Ship, arrows: ArrowSystem): void {
    const { w, h } = this;
    const s = this.shapes.ship;
    const shape = this.shapes.snakeBody;
    for (let i = 0; i < arrows.pool.count; i++) {
      const a = arrows.pool.items[i];
      if (!circlesOverlap(ship.x, ship.y, s.radius * HITBOX.ship, a.x, a.y, shape.radius * HITBOX.snake, w, h)) continue;
      if (!solidOverlap(s.footprint, HITBOX.ship, ship.x, ship.y, ship.rot, shape.footprint, HITBOX.snake, a.x, a.y, a.rot, w, h, this.contact)) continue;
      this.killShip(ship);
      return;
    }
  }

  private shipVsAsteroids(ship: Ship, asteroids: AsteroidSystem): void {
    const { w, h } = this;
    const s = this.shapes.ship;
    for (let size = 0; size < SIZE_COUNT; size++) {
      const shape = this.shapes.asteroids[size];
      const pool = asteroids.pools[size];
      for (let i = 0; i < pool.count; i++) {
        const a = pool.items[i];
        if (a.entering) continue;
        if (!circlesOverlap(ship.x, ship.y, s.radius * HITBOX.ship, a.x, a.y, shape.radius * HITBOX.asteroid, w, h)) continue;
        if (!solidOverlap(s.footprint, HITBOX.ship, ship.x, ship.y, ship.rot, shape.footprint, HITBOX.asteroid, a.x, a.y, a.rot, w, h, this.contact)) continue;
        this.killShip(ship);
        return;
      }
    }
  }

  private shipVsSnakes(ship: Ship, snakes: SnakeSystem): void {
    const { w, h } = this;
    const s = this.shapes.ship;
    for (const snake of snakes.snakes) {
      for (let k = 0; k < snake.count; k++) {
        const shape = this.snakeShape(snake.modelOf(k));
        const seg = snake.segs[k];
        if (seg.entering) continue;
        const scale = HITBOX.snake * seg.scale;
        if (!circlesOverlap(ship.x, ship.y, s.radius * HITBOX.ship, seg.x, seg.y, shape.radius * scale, w, h)) continue;
        if (!solidOverlap(s.footprint, HITBOX.ship, ship.x, ship.y, ship.rot, shape.footprint, scale, seg.x, seg.y, seg.rot, w, h, this.contact)) continue;
        this.killShip(ship);
        return;
      }
    }
  }

  private snakeShape(model: 'head' | 'body' | 'tail'): Shape {
    return model === 'head' ? this.shapes.snakeHead : model === 'body' ? this.shapes.snakeBody : this.shapes.snakeTail;
  }

  private killShip(ship: Ship): void {
    ship.alive = false;
    const payload: IShipHit = { x: this.contact.x, y: this.contact.y };
    this.bus.emit('shipHit', payload);
  }
}
