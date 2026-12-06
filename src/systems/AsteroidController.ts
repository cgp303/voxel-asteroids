import type * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager.ts';
import type { AssetKey } from '../assets/manifests.ts';
import { LAYER, WORLD } from '../config/constants.ts';
import { AsteroidSystem, SIZE_COUNT } from './AsteroidSystem.ts';
import { InstancedRenderer } from './InstancedRenderer.ts';

// One model per size for now; more variants slot in here.
const SIZE_KEYS: readonly AssetKey[] = ['asteroidBig1', 'asteroidMedium1', 'asteroidSmall1'];

/** Owns the asteroid simulation and draws it, one instanced mesh per size. */
export class AsteroidController {
  public readonly system = new AsteroidSystem(WORLD.width, WORLD.height);
  private readonly renderers: InstancedRenderer[] = [];

  constructor(assets: AssetManager, parent: THREE.Object3D) {
    for (let s = 0; s < SIZE_COUNT; s++) {
      const built = assets.getBuilt(SIZE_KEYS[s]);
      this.renderers.push(new InstancedRenderer(built.instancedMesh!, built.radius));
      parent.add(built.instancedMesh!);
    }
  }

  public update(dt: number): void {
    this.system.step(dt);
  }

  public render(alpha: number): void {
    for (let s = 0; s < SIZE_COUNT; s++) {
      const pool = this.system.pools[s];
      this.renderers[s].sync(pool.items, pool.count, alpha, LAYER.asteroid);
    }
  }
}
