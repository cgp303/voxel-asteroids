import type { IFootprint } from '../config/interfaces.ts';

interface IColumn {
  x: number;
  y: number;
  z: number;
}

/** Bounding-box size of the voxels in world units. */
export function modelDims(voxels: readonly IColumn[], voxelSize: number): { x: number; y: number; z: number } {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of voxels) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }
  return {
    x: (maxX - minX + 1) * voxelSize,
    y: (maxY - minY + 1) * voxelSize,
    z: (maxZ - minZ + 1) * voxelSize,
  };
}

/**
 * Top-down footprint of a game-space model: one cell per voxel column (exact, concave shapes and holes preserved),
 * positioned relative to the bounding-box centre, which is the origin the mesh is centred on.
 */
export function bakeFootprint(voxels: readonly IColumn[], voxelSize: number): IFootprint {
  if (voxels.length === 0) throw new Error('bakeFootprint: model has no voxels');

  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const v of voxels) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }
  const cols = maxX - minX + 1;
  const rows = maxZ - minZ + 1;
  const data = new Uint8Array(cols * rows);
  for (const v of voxels) data[v.x - minX + (v.z - minZ) * cols] = 1;

  const centreX = (minX + maxX + 1) / 2;
  const centreZ = (minZ + maxZ + 1) / 2;
  let solidCount = 0;
  for (let i = 0; i < data.length; i++) solidCount += data[i];

  const solidX = new Float32Array(solidCount);
  const solidZ = new Float32Array(solidCount);
  const half = voxelSize / 2;
  let radius = 0;
  let n = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (data[col + row * cols] === 0) continue;
      const px = (minX + col + 0.5 - centreX) * voxelSize;
      const pz = (minZ + row + 0.5 - centreZ) * voxelSize;
      solidX[n] = px;
      solidZ[n] = pz;
      n++;
      radius = Math.max(radius, Math.hypot(Math.abs(px) + half, Math.abs(pz) + half));
    }
  }

  return {
    cols,
    rows,
    cell: voxelSize,
    minX: (minX - centreX) * voxelSize,
    minZ: (minZ - centreZ) * voxelSize,
    maxX: (maxX + 1 - centreX) * voxelSize,
    maxZ: (maxZ + 1 - centreZ) * voxelSize,
    data,
    solidX,
    solidZ,
    solidCount,
    radius,
  };
}
