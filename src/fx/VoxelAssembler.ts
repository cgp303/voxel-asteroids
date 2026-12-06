// Adapted from voxel-games/src/systems/text/VoxelAssembler.ts; modified: cubes drop in from random points above the play
// area (the camera looks straight down), and the target is a plain list of world positions and colours.
import type { IParticleBuffers } from '../config/interfaces.ts';

export interface IAssemblyTarget {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
}

export interface IAssemblyConfig {
  assembleSeconds: number;
  travelSeconds: number;
  /** Start height range above the target and the sideways scatter of the start point. */
  dropHeight: readonly [number, number];
  scatter: number;
  /** How far a path bows sideways, as a fraction of its length. */
  curve: number;
  spinTurns: number;
  flashSeconds: number;
  flashIntensity: number;
}

/** Loose cubes that swoop in along curved paths, tumbling, and settle on their slots with a brief flash. */
export class VoxelAssembler implements IParticleBuffers {
  public readonly count: number;
  public readonly px: Float32Array;
  public readonly py: Float32Array;
  public readonly pz: Float32Array;
  public readonly qx: Float32Array;
  public readonly qy: Float32Array;
  public readonly qz: Float32Array;
  public readonly qw: Float32Array;
  public readonly size: Float32Array;
  public readonly cr: Float32Array;
  public readonly cg: Float32Array;
  public readonly cb: Float32Array;

  private readonly target: IAssemblyTarget;
  private readonly cubeSize: number;
  private readonly config: IAssemblyConfig;
  private readonly start: Float32Array;
  private readonly ctrl: Float32Array;
  private readonly delay: Float32Array;
  private readonly travel: Float32Array;
  private readonly axis: Float32Array;
  private readonly spinSign: Float32Array;
  private readonly finishAt: number;
  private elapsed = 0;

  constructor(target: IAssemblyTarget, cubeSize: number, config: IAssemblyConfig) {
    this.target = target;
    this.cubeSize = cubeSize;
    this.config = config;
    const n = target.count;
    this.count = n;
    const f = (k = 1): Float32Array => new Float32Array(n * k);
    this.px = f(); this.py = f(); this.pz = f();
    this.qx = f(); this.qy = f(); this.qz = f(); this.qw = f();
    this.size = f(); this.cr = f(); this.cg = f(); this.cb = f();
    this.start = f(3); this.ctrl = f(3); this.axis = f(3);
    this.delay = f(); this.travel = f(); this.spinSign = f();

    let last = 0;
    for (let i = 0; i < n; i++) {
      const sx = target.x[i] + (Math.random() * 2 - 1) * config.scatter;
      const sy = target.y[i] + config.dropHeight[0] + Math.random() * (config.dropHeight[1] - config.dropHeight[0]);
      const sz = target.z[i] + (Math.random() * 2 - 1) * config.scatter;
      this.start.set([sx, sy, sz], i * 3);
      const len = Math.hypot(sx - target.x[i], sy - target.y[i], sz - target.z[i]);
      // Bow sideways in the plane, never below the target.
      this.ctrl.set(
        [
          (sx + target.x[i]) / 2 + (Math.random() * 2 - 1) * config.curve * len,
          (sy + target.y[i]) / 2,
          (sz + target.z[i]) / 2 + (Math.random() * 2 - 1) * config.curve * len,
        ],
        i * 3,
      );
      this.travel[i] = config.travelSeconds * (0.7 + Math.random() * 0.3);
      this.delay[i] = Math.random() * Math.max(0, config.assembleSeconds - this.travel[i]);
      last = Math.max(last, this.delay[i] + this.travel[i]);
      const y = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const flat = Math.sqrt(1 - y * y);
      this.axis.set([flat * Math.cos(a), y, flat * Math.sin(a)], i * 3);
      this.spinSign[i] = Math.random() < 0.5 ? -1 : 1;
    }
    this.finishAt = last + config.flashSeconds;
    this.update(0);
  }

  public get done(): boolean {
    return this.elapsed >= this.finishAt;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    const { target, config } = this;
    const turn = config.spinTurns * Math.PI * 2;
    for (let i = 0; i < this.count; i++) {
      const flight = (this.elapsed - this.delay[i]) / this.travel[i];
      const since = this.elapsed - (this.delay[i] + this.travel[i]);
      const flash = since < 0 ? 0 : Math.max(0, 1 - since / config.flashSeconds);
      this.cr[i] = target.r[i] + flash * config.flashIntensity;
      this.cg[i] = target.g[i] + flash * config.flashIntensity;
      this.cb[i] = target.b[i] + flash * config.flashIntensity;
      const k = i * 3;
      if (flight <= 0) {
        this.size[i] = 0;
        this.px[i] = this.start[k]; this.py[i] = this.start[k + 1]; this.pz[i] = this.start[k + 2];
        this.qx[i] = 0; this.qy[i] = 0; this.qz[i] = 0; this.qw[i] = 1;
        continue;
      }
      const remaining = (1 - Math.min(flight, 1)) ** 3;
      const p = 1 - remaining;
      const a = remaining * remaining;
      const b = 2 * remaining * p;
      const c = p * p;
      this.px[i] = a * this.start[k] + b * this.ctrl[k] + c * target.x[i];
      this.py[i] = a * this.start[k + 1] + b * this.ctrl[k + 1] + c * target.y[i];
      this.pz[i] = a * this.start[k + 2] + b * this.ctrl[k + 2] + c * target.z[i];
      this.size[i] = this.cubeSize;
      const half = (turn * remaining * this.spinSign[i]) / 2;
      const s = Math.sin(half);
      this.qx[i] = this.axis[k] * s; this.qy[i] = this.axis[k + 1] * s; this.qz[i] = this.axis[k + 2] * s;
      this.qw[i] = Math.cos(half);
    }
  }
}
