import { GAME, VOXEL_SIZE } from '../config/constants.ts';
import type { ExplosionKind, IGroundSampler, IVoxelCloud } from '../config/interfaces.ts';
import { DebrisSystem } from './DebrisSystem.ts';

/** Voxel offsets are stored in voxel units; debris lives in world units. */
function scaleCloud(c: IVoxelCloud, s: number): IVoxelCloud {
  const scale = (a: Float32Array): Float32Array => a.map((v) => v * s);
  return { ...c, x: scale(c.x), y: scale(c.y), z: scale(c.z) };
}

/** Breaks models into debris at their sim position (sim x, sim y -> world x, z). */
export class Explosions<K extends string> {
  public readonly debris: DebrisSystem;
  private readonly clouds = new Map<K, IVoxelCloud>();
  private readonly origin = { x: 0, y: 0, z: 0 };
  private readonly heights: Record<K, number>;
  private readonly orientation = { x: 0, y: 0, z: 0, w: 1 };
  private readonly velocity = { x: 0, y: 0, z: 0 };

  constructor(ground: IGroundSampler,   clouds: Record<K, IVoxelCloud>, heights: Record<K, number>) {
    this.debris = new DebrisSystem(ground);
      this.heights = heights;
    for (const key of Object.keys(clouds) as K[]) this.clouds.set(key, scaleCloud(clouds[key], VOXEL_SIZE));
  }

  public burst(name: K, kind: ExplosionKind, x: number, y: number, rot: number, vx = 0, vy = 0): void {
    this.burstCloud(this.clouds.get(name)!, kind, x, y, rot, vx, vy, this.heights[name]);
  }

  /** Breaks up a one-off cloud given in voxel units (e.g. a text character). */
  public burstUnscaled(cloud: IVoxelCloud, kind: ExplosionKind, x: number, y: number, rot: number): void {
    this.burstCloud(scaleCloud(cloud, VOXEL_SIZE), kind, x, y, rot, 0, 0, GAME.textHeight);
  }

  private burstCloud(cloud: IVoxelCloud, kind: ExplosionKind, x: number, y: number, rot: number, vx: number, vy: number, height: number): void {
    this.origin.x = x;
    this.origin.y = height;
    this.origin.z = y;
    this.orientation.y = Math.sin(-rot / 2);
    this.orientation.w = Math.cos(rot / 2);
    this.velocity.x = vx;
    this.velocity.z = vy;
    this.debris.explode(kind, cloud, this.origin, this.orientation, this.velocity);
  }

  public update(dt: number): void {
    this.debris.update(dt);
  }
}
