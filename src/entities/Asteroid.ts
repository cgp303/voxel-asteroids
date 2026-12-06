import { Entity2D } from './Entity2D.ts';

/** Spin in rad/s, signed. Size is implied by which pool holds the asteroid. */
export class Asteroid extends Entity2D {
  public spin = 0;
  /** While entering: how far inside the edge the centre must be before it counts as on stage. */
  public enterMargin = 0;
}
