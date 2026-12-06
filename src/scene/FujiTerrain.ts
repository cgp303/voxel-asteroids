import * as THREE from 'three';
import { VOXEL_SIZE, WORLD } from '../config/constants.ts';
import { FUJI_DEFAULTS, FujiGround, generateFujiTerrain, type IFujiTerrainData } from '../terrain/fujiField.ts';
import { DEFAULT_PALETTE, findPalette } from '../terrain/palettes.ts';
import { clipToPlayArea } from './WrapClip.ts';

export interface IFujiTerrain {
  readonly mesh: THREE.Mesh;
  readonly ground: FujiGround;
  /** Rebuilds the mesh colours with the named palette (heights, and so the ground, are unchanged). */
  setPalette(name: string): void;
}

/** Builds the heightmap terrain as one mesh: a top face per column plus side faces where a neighbour is lower. */
export function buildFujiTerrain(palette: string = DEFAULT_PALETTE): IFujiTerrain {
  const config = { ...FUJI_DEFAULTS, width: WORLD.width, height: WORLD.height, cell: VOXEL_SIZE };
  const material = clipToPlayArea(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.name = 'FujiTerrain';
  const first = generateFujiTerrain(config, findPalette(palette));
  mesh.geometry = buildGeometry(first);
  return {
    mesh,
    ground: new FujiGround(first),
    setPalette(name: string): void {
      mesh.geometry.dispose();
      mesh.geometry = buildGeometry(generateFujiTerrain(config, findPalette(name)));
    },
  };
}

function buildGeometry(data: IFujiTerrainData): THREE.BufferGeometry {
  const { cols, rows, cell, originX, originZ, heights, colors } = data;
  const heightAt = (i: number, j: number): number =>
    i < 0 || j < 0 || i >= cols || j >= rows ? 0 : heights[i + j * cols];

  let quads = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const h = heights[i + j * cols];
      quads += 1;
      if (heightAt(i + 1, j) < h) quads++;
      if (heightAt(i - 1, j) < h) quads++;
      if (heightAt(i, j + 1) < h) quads++;
      if (heightAt(i, j - 1) < h) quads++;
    }
  }

  const pos = new Float32Array(quads * 12);
  const nrm = new Float32Array(quads * 12);
  const col = new Float32Array(quads * 12);
  const idx = new Uint32Array(quads * 6);
  const c = new THREE.Color();
  let q = 0;

  // Corners are given counter-clockwise as seen from outside, so the winding needs no fix-up.
  const quad = (
    corners: readonly number[],
    nx: number,
    ny: number,
    nz: number,
    color: number,
  ): void => {
    c.setHex(color);
    for (let k = 0; k < 4; k++) {
      const o = (q * 4 + k) * 3;
      pos[o] = corners[k * 3];
      pos[o + 1] = corners[k * 3 + 1];
      pos[o + 2] = corners[k * 3 + 2];
      nrm[o] = nx;
      nrm[o + 1] = ny;
      nrm[o + 2] = nz;
      col[o] = c.r;
      col[o + 1] = c.g;
      col[o + 2] = c.b;
    }
    const v = q * 4;
    const o = q * 6;
    idx[o] = v;
    idx[o + 1] = v + 1;
    idx[o + 2] = v + 2;
    idx[o + 3] = v;
    idx[o + 4] = v + 2;
    idx[o + 5] = v + 3;
    q++;
  };

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = i + j * cols;
      const y = heights[k] * cell;
      const x0 = originX + i * cell;
      const x1 = x0 + cell;
      const z0 = originZ + j * cell;
      const z1 = z0 + cell;
      const color = colors[k];
      quad([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], 0, 1, 0, color);
      let low = heightAt(i + 1, j) * cell;
      if (low < y) quad([x1, low, z0, x1, y, z0, x1, y, z1, x1, low, z1], 1, 0, 0, color);
      low = heightAt(i - 1, j) * cell;
      if (low < y) quad([x0, low, z1, x0, y, z1, x0, y, z0, x0, low, z0], -1, 0, 0, color);
      low = heightAt(i, j + 1) * cell;
      if (low < y) quad([x1, low, z1, x1, y, z1, x0, y, z1, x0, low, z1], 0, 0, 1, color);
      low = heightAt(i, j - 1) * cell;
      if (low < y) quad([x0, low, z0, x0, y, z0, x1, y, z0, x1, low, z0], 0, 0, -1, color);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geometry.setIndex(new THREE.BufferAttribute(idx, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
