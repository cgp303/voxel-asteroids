import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXPLOSION, VOXEL_SIZE } from '../src/config/constants.ts';
import type { IBuiltAsset, IVoxelCloud } from '../src/config/interfaces.ts';
import { DebrisSimulation } from '../src/fx/DebrisSimulation.ts';
import { TerrainGround } from '../src/fx/TerrainGround.ts';
import { AsteroidSystem, SIZE_BIG } from '../src/systems/AsteroidSystem.ts';

function tile(): IBuiltAsset {
  // 4x4 tile: flat 1 voxel high, with a 3-high pillar at column (2, 1).
  const voxels: { x: number; y: number; z: number; colorIndex: number }[] = [];
  for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) voxels.push({ x, y: 0, z, colorIndex: 0 });
  voxels.push({ x: 2, y: 1, z: 1, colorIndex: 0 }, { x: 2, y: 2, z: 1, colorIndex: 0 });
  return { model: { voxels }, dims: { x: 4 * VOXEL_SIZE, y: 3 * VOXEL_SIZE, z: 4 * VOXEL_SIZE } } as unknown as IBuiltAsset;
}

test('terrain ground height and gradient, repeating the tile', () => {
  const g = new TerrainGround(tile());
  const c = VOXEL_SIZE;
  assert.equal(g.getGroundHeight(0.5 * c, 0.5 * c), c);
  assert.equal(g.getGroundHeight(2.5 * c, 1.5 * c), 3 * c);
  assert.equal(g.getGroundHeight(2.5 * c + 4 * c * 5, 1.5 * c - 4 * c * 3), 3 * c, 'tile repeats');
  assert.equal(g.getGroundHeight(-1.5 * c, 0.5 * c), c, 'negative coordinates wrap');
  const grad = g.getGroundGradient(1.5 * c, 1.5 * c, { x: 0, z: 0 });
  assert.ok(grad.x > 0, 'rises towards the pillar');
});

test('respawn clearance is measured across the wrap', () => {
  const sys = new AsteroidSystem(1000, 800, () => 0.5);
  sys.spawn(SIZE_BIG, 995, 400);
  assert.ok(sys.anyWithin(5, 400, 50));
  assert.ok(!sys.anyWithin(5, 400, 5));
  assert.ok(!sys.anyWithin(500, 400, 50));
});

test('debris falls, rests on the ground and eventually disappears', () => {
  const ground = new TerrainGround(tile());
  const sim = new DebrisSimulation(EXPLOSION, ground, () => 0.5);
  const cloud: IVoxelCloud = {
    count: 3,
    x: new Float32Array([0, 2, -2]), y: new Float32Array(3), z: new Float32Array(3),
    r: new Float32Array(3).fill(0.5), g: new Float32Array(3).fill(0.5), b: new Float32Array(3).fill(0.5),
  };
  const life = sim.spawn('asteroid', cloud, { x: 100, y: 20, z: 100 }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: 0 });
  assert.equal(sim.count, 3);
  let minAboveGround = Infinity;
  for (let t = 0; t < life - 0.2; t += 1 / 60) {
    sim.update(1 / 60);
    for (let i = 0; i < sim.count; i++) {
      minAboveGround = Math.min(minAboveGround, sim.py[i] - ground.getGroundHeight(sim.px[i], sim.pz[i]));
    }
  }
  assert.ok(minAboveGround >= EXPLOSION.particleSize / 2 - 1e-3, 'never sinks into the ground');
  for (let t = 0; t < 1; t += 1 / 60) sim.update(1 / 60);
  assert.equal(sim.count, 0);
});
