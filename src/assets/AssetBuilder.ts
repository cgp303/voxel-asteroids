import * as THREE from 'three';
import type { IBuiltAsset, IGameModel } from '../config/interfaces.ts';
import { DEFAULT_VOXEL_MESH_OPTIONS, VOXEL_SIZE } from '../config/constants.ts';
import { bakeFootprint, modelDims } from '../collision/Footprint.ts';
import { VoxelWorld } from '../voxel/VoxelWorld.ts';
import { VoxParser } from '../voxel/VoxParser.ts';
import { VoxelGeometry } from '../voxel/VoxelGeometry.ts';
import { buildVoxelCloud } from '../voxel/VoxelCloud.ts';
import { clipToPlayArea } from '../scene/WrapClip.ts';
import { manifestEntry, type AssetKey } from './manifests.ts';

/** Ghost copies at the wrap edges: up to 3 extra, so 4 instances per live object. */
const INSTANCES_PER_OBJECT = 4;

/** Generates everything derived from one loaded model: mesh, instanced mesh, voxel cloud, footprint, radius, muzzle. */
export function buildAsset(key: AssetKey, game: IGameModel): IBuiltAsset {
  const entry = manifestEntry(key);
  const { model, marker } = game;
  const world = new VoxelWorld(model.size);
  VoxParser.populateWorld(world, model);

  const geometry = entry.terrain
    ? VoxelGeometry.generateGeometry(world, model.colors, false, { greedy: true, cullBottomFaces: true })
    : VoxelGeometry.generateGeometry(world, model.colors, true, DEFAULT_VOXEL_MESH_OPTIONS);
  geometry.scale(VOXEL_SIZE, VOXEL_SIZE, VOXEL_SIZE);
  const material = VoxelGeometry.createMaterial();
  const dims = modelDims(model.voxels, VOXEL_SIZE);

  if (entry.terrain) {
    return {
      key, model, voxelSize: VOXEL_SIZE, geometry, material, dims,
      instancedMesh: null, cloud: null, footprint: null, radius: 0, muzzle: null, muzzleIsFallback: false,
    };
  }

  const footprint = bakeFootprint(model.voxels, VOXEL_SIZE);

  // Each live object gets its own clipped copy; the shared material stays unclipped for terrain and the score table.
  const instancedMesh = new THREE.InstancedMesh(geometry, clipToPlayArea(material.clone()), (entry.maxLive ?? 1) * INSTANCES_PER_OBJECT);
  instancedMesh.castShadow = true;
  instancedMesh.receiveShadow = true;
  instancedMesh.count = 0;
  // Instances move too much for one cached bound to help.
  instancedMesh.frustumCulled = false;
  instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  instancedMesh.name = `Instanced_${key}`;

  let muzzle = marker ? { x: marker.x * VOXEL_SIZE, y: marker.y * VOXEL_SIZE, z: marker.z * VOXEL_SIZE } : null;
  let muzzleIsFallback = false;
  if (!muzzle && key === 'ship') {
    muzzle = { x: footprint.maxX, y: 0, z: 0 };
    muzzleIsFallback = true;
  }

  return {
    key, model, voxelSize: VOXEL_SIZE, geometry, material, dims, instancedMesh,
    cloud: buildVoxelCloud(model), footprint, radius: footprint.radius, muzzle, muzzleIsFallback,
  };
}
