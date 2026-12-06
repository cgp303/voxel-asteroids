import { SHIP, WORLD } from '../config/constants.ts';
import { Entity2D } from './Entity2D.ts';

/**
 * Player ship, arcade model carried over from the 2D game: while thrusting, speed climbs towards the maximum and the
 * velocity snaps to the heading; otherwise it decays with drag and stops below a threshold.
 */
export class Ship extends Entity2D {
  public speed = 0;
  /** False from the moment the ship is hit until it respawns. */
  public alive = true;
  /** Visual roll in radians, positive banks into a clockwise (right) turn. Not part of the simulation. */
  public bank = 0;

  public reset(x: number, y: number, rot: number): void {
    this.place(x, y, rot);
    this.alive = true;
    this.speed = 0;
    this.bank = 0;
    this.vx = 0;
    this.vy = 0;
  }

  /** turn: -1 anticlockwise, 0, +1 clockwise. dt in seconds. */
  public step(dt: number, turn: number, thrusting: boolean): void {
    this.storePrev();
    this.rot += turn * SHIP.turnRate * dt;

    if (thrusting) {
      this.speed = Math.min(this.speed + SHIP.thrust * dt, SHIP.maxSpeed);
      this.vx = this.speed * Math.cos(this.rot);
      this.vy = this.speed * Math.sin(this.rot);
    } else {
      const k = Math.pow(SHIP.drag, dt * 60);
      this.speed *= k;
      this.vx *= k;
      this.vy *= k;
      if (this.speed < SHIP.stopSpeed) {
        this.speed = 0;
        this.vx = 0;
        this.vy = 0;
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.wrapInto(WORLD.width, WORLD.height);

    this.bank += (turn * SHIP.maxBank - this.bank) * (1 - Math.exp(-SHIP.bankRate * dt));
  }
}
