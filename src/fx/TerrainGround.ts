import { VOXEL_SIZE } from '../config/constants.ts';
import type { IBuiltAsset, IGradient2, IGroundSampler } from '../config/interfaces.ts';

/** Surface height of the repeating terrain tile, sampled per voxel column (the tile repeats in x and z). */
export class TerrainGround implements IGroundSampler {
  private readonly cols: number;
  private readonly rows: number;
  private readonly heights: Float32Array;

  constructor(tile: IBuiltAsset) {
    this.cols = Math.round(tile.dims.x / VOXEL_SIZE);
    this.rows = Math.round(tile.dims.z / VOXEL_SIZE);
    this.heights = new Float32Array(this.cols * this.rows);
    for (const v of tile.model.voxels) {
      const i = v.x + v.z * this.cols;
      const top = (v.y + 1) * VOXEL_SIZE;
      if (v.x >= 0 && v.x < this.cols && v.z >= 0 && v.z < this.rows && top > this.heights[i]) this.heights[i] = top;
    }
  }

  private at(cx: number, cz: number): number {
    const c = ((cx % this.cols) + this.cols) % this.cols;
    const r = ((cz % this.rows) + this.rows) % this.rows;
    return this.heights[c + r * this.cols];
  }

  public getGroundHeight(x: number, z: number): number {
    return this.at(Math.floor(x / VOXEL_SIZE), Math.floor(z / VOXEL_SIZE));
  }

  public getGroundGradient(x: number, z: number, out: IGradient2): IGradient2 {
    const cx = Math.floor(x / VOXEL_SIZE);
    const cz = Math.floor(z / VOXEL_SIZE);
    out.x = (this.at(cx + 1, cz) - this.at(cx - 1, cz)) / (2 * VOXEL_SIZE);
    out.z = (this.at(cx, cz + 1) - this.at(cx, cz - 1)) / (2 * VOXEL_SIZE);
    return out;
  }
}
