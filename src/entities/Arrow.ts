import { Entity2D } from './Entity2D.ts';

/** A freed snake tail segment. `hunting` is true while the ship is close enough to be chased (drawn red). */
export class Arrow extends Entity2D {
  public hunting = false;
}
