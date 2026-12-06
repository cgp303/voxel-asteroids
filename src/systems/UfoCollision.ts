import type { IFootprint } from '../config/interfaces.ts';
import { HITBOX, UFO } from '../config/constants.ts';
import { circlesOverlap, segmentHitsFootprint, solidOverlap, type IContact } from '../collision/shapeTests.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { Ship } from '../entities/Ship.ts';
import type { ArrowSystem, IArrowHit } from './ArrowSystem.ts';
import { SIZE_COUNT, type AsteroidSystem } from './AsteroidSystem.ts';
import type { IAsteroidDestroyed, IShipHit } from './CollisionSystem.ts';
import type { RocketSystem } from './RocketSystem.ts';
import type { UfoSystem } from './UfoSystem.ts';

type Shape = { footprint: IFootprint; radius: number };

export interface IUfoHit {
  x: number;
  y: number;
  /** Points for the player: 0 when an asteroid did it. */
  points: number;
}

export interface IUfoShapes {
  ufo: Shape;
  ship: Shape;
  asteroids: ReadonlyArray<Shape>;
  arrow: Shape;
  /** Distance from the missile centre to its tip. */
  missileReach: number;
  rocketReach: number;
}

/**
 * UFO pairs: player rockets and asteroids destroy it; its missiles destroy the ship, asteroids (split, no score) and
 * snake arrows (no score). Emits 'ufoHit', 'shipHit', 'asteroidDestroyed' and 'arrowHit'. Three.js free.
 */
export class UfoCollision {
  private readonly contact: IContact = { x: 0, y: 0, count: 0 };

  private readonly shapes: IUfoShapes;
  private readonly bus: EventBus;
  private readonly w: number;
  private readonly h: number;

  constructor(shapes: IUfoShapes, bus: EventBus, w: number, h: number) {
    this.shapes = shapes;
    this.bus = bus;
    this.w = w;
    this.h = h;
  }

  public step(ufos: UfoSystem, ship: Ship, rockets: RocketSystem, asteroids: AsteroidSystem, arrows: ArrowSystem): void {
    this.missilesVsTargets(ufos, ship, asteroids, arrows);
    const u = ufos.ufo;
    if (u.alive && u.entered) {
      if (this.rocketsVsUfo(ufos, rockets) || this.asteroidsVsUfo(ufos, asteroids)) return;
      if (ship.alive) this.shipVsUfo(ufos, ship);
    }
  }

  private destroyed(ufos: UfoSystem, points: number): void {
    const u = ufos.ufo;
    const payload: IUfoHit = { x: u.x, y: u.y, points };
    ufos.kill();
    this.bus.emit('ufoHit', payload);
  }

  private rocketsVsUfo(ufos: UfoSystem, rockets: RocketSystem): boolean {
    const u = ufos.ufo;
    const { w, h } = this;
    const pool = rockets.pool;
    for (let i = pool.count - 1; i >= 0; i--) {
      const r = pool.items[i];
      const cx = Math.cos(r.rot) * this.shapes.rocketReach;
      const cy = Math.sin(r.rot) * this.shapes.rocketReach;
      const ax = r.prevX + cx;
      const ay = r.prevY + cy;
      const bx = r.x + cx;
      const by = r.y + cy;
      const sweep = Math.hypot(bx - ax, by - ay) + 1;
      if (!circlesOverlap(bx, by, sweep, u.x, u.y, this.shapes.ufo.radius, w, h)) continue;
      if (segmentHitsFootprint(this.shapes.ufo.footprint, 1, u.x, u.y, 0, ax, ay, bx, by, w, h) < 0) continue;
      pool.releaseAt(i);
      this.destroyed(ufos, UFO.points);
      return true;
    }
    return false;
  }

  private asteroidsVsUfo(ufos: UfoSystem, asteroids: AsteroidSystem): boolean {
    const u = ufos.ufo;
    const { w, h } = this;
    const s = this.shapes.ufo;
    for (let size = 0; size < SIZE_COUNT; size++) {
      const shape = this.shapes.asteroids[size];
      const pool = asteroids.pools[size];
      for (let i = 0; i < pool.count; i++) {
        const a = pool.items[i];
        if (a.entering) continue;
        if (!circlesOverlap(u.x, u.y, s.radius, a.x, a.y, shape.radius * HITBOX.asteroid, w, h)) continue;
        if (!solidOverlap(s.footprint, 1, u.x, u.y, 0, shape.footprint, HITBOX.asteroid, a.x, a.y, a.rot, w, h, this.contact)) continue;
        this.destroyed(ufos, 0);
        return true;
      }
    }
    return false;
  }

  private shipVsUfo(ufos: UfoSystem, ship: Ship): void {
    const u = ufos.ufo;
    const { w, h } = this;
    const s = this.shapes.ship;
    if (!circlesOverlap(ship.x, ship.y, s.radius * HITBOX.ship, u.x, u.y, this.shapes.ufo.radius, w, h)) return;
    if (!solidOverlap(s.footprint, HITBOX.ship, ship.x, ship.y, ship.rot, this.shapes.ufo.footprint, 1, u.x, u.y, 0, w, h, this.contact)) return;
    this.killShip(ship);
  }

  private missilesVsTargets(ufos: UfoSystem, ship: Ship, asteroids: AsteroidSystem, arrows: ArrowSystem): void {
    const pool = ufos.missiles;
    for (let i = pool.count - 1; i >= 0; i--) {
      const m = pool.items[i];
      const cx = Math.cos(m.rot) * this.shapes.missileReach;
      const cy = Math.sin(m.rot) * this.shapes.missileReach;
      const ax = m.prevX + cx;
      const ay = m.prevY + cy;
      const bx = m.x + cx;
      const by = m.y + cy;
      const sweep = Math.hypot(bx - ax, by - ay) + 1;
      if (this.missileHitsShip(ship, ax, ay, bx, by, sweep) || this.missileHitsAsteroid(asteroids, ax, ay, bx, by, sweep) || this.missileHitsArrow(arrows, ax, ay, bx, by, sweep)) {
        pool.releaseAt(i);
      }
    }
  }

  private missileHitsShip(ship: Ship, ax: number, ay: number, bx: number, by: number, sweep: number): boolean {
    if (!ship.alive) return false;
    const s = this.shapes.ship;
    if (!circlesOverlap(bx, by, sweep, ship.x, ship.y, s.radius * HITBOX.ship, this.w, this.h)) return false;
    if (segmentHitsFootprint(s.footprint, HITBOX.ship, ship.x, ship.y, ship.rot, ax, ay, bx, by, this.w, this.h) < 0) return false;
    this.contact.x = bx;
    this.contact.y = by;
    this.killShip(ship);
    return true;
  }

  private missileHitsAsteroid(asteroids: AsteroidSystem, ax: number, ay: number, bx: number, by: number, sweep: number): boolean {
    const { w, h } = this;
    for (let size = 0; size < SIZE_COUNT; size++) {
      const shape = this.shapes.asteroids[size];
      const pool = asteroids.pools[size];
      for (let i = 0; i < pool.count; i++) {
        const a = pool.items[i];
        if (a.entering) continue;
        if (!circlesOverlap(bx, by, sweep, a.x, a.y, shape.radius * HITBOX.asteroid, w, h)) continue;
        if (segmentHitsFootprint(shape.footprint, HITBOX.asteroid, a.x, a.y, a.rot, ax, ay, bx, by, w, h) < 0) continue;
        const payload: IAsteroidDestroyed = { size, x: a.x, y: a.y, rot: a.rot, points: 0 };
        asteroids.split(size, i);
        this.bus.emit('asteroidDestroyed', payload);
        return true;
      }
    }
    return false;
  }

  private missileHitsArrow(arrows: ArrowSystem, ax: number, ay: number, bx: number, by: number, sweep: number): boolean {
    const { w, h } = this;
    const shape = this.shapes.arrow;
    for (let i = 0; i < arrows.pool.count; i++) {
      const a = arrows.pool.items[i];
      if (!circlesOverlap(bx, by, sweep, a.x, a.y, shape.radius * HITBOX.snake, w, h)) continue;
      if (segmentHitsFootprint(shape.footprint, HITBOX.snake, a.x, a.y, a.rot, ax, ay, bx, by, w, h) < 0) continue;
      const hit = arrows.hit(i);
      this.bus.emit<IArrowHit>('arrowHit', { ...hit, points: 0 });
      return true;
    }
    return false;
  }

  private killShip(ship: Ship): void {
    ship.alive = false;
    const payload: IShipHit = { x: this.contact.x, y: this.contact.y };
    this.bus.emit('shipHit', payload);
  }
}
