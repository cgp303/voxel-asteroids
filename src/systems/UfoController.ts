import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager.ts';
import { LAYER, WORLD } from '../config/constants.ts';
import type { IHuntTarget, ArrowSystem } from './ArrowSystem.ts';
import type { AsteroidSystem } from './AsteroidSystem.ts';
import { InstancedRenderer } from './InstancedRenderer.ts';
import { UfoSystem } from './UfoSystem.ts';

const AXIS_Y = new THREE.Vector3(0, 1, 0);

/** Owns the UFO and its missiles and draws them. The saucer is never wrapped, so it is placed directly (it may be off stage). */
export class UfoController {
  public readonly system: UfoSystem;
  private readonly ufoMesh: THREE.InstancedMesh;
  private readonly missileRenderer: InstancedRenderer;
  private readonly matrix = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly pos = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(assets: AssetManager, parent: THREE.Object3D, asteroidRadii: readonly number[]) {
    const ufo = assets.getBuilt('ufo');
    const missile = assets.getBuilt('ufoMissile');
    this.system = new UfoSystem(WORLD.width, WORLD.height, ufo.radius, asteroidRadii);
    this.ufoMesh = ufo.instancedMesh!;
    this.missileRenderer = new InstancedRenderer(missile.instancedMesh!, missile.radius);
    parent.add(this.ufoMesh, missile.instancedMesh!);
  }

  public clear(): void {
    this.system.clear();
  }

  public update(dt: number, spawning: boolean, asteroids: AsteroidSystem, arrows: ArrowSystem, target: IHuntTarget | null): void {
    this.system.step(dt, spawning, asteroids, arrows, target);
  }

  public render(alpha: number): void {
    const u = this.system.ufo;
    if (u.alive) {
      this.pos.set(u.prevX + (u.x - u.prevX) * alpha, LAYER.ufo, u.prevY + (u.y - u.prevY) * alpha);
      this.quat.setFromAxisAngle(AXIS_Y, u.spinAngle);
      this.matrix.compose(this.pos, this.quat, this.one);
      this.ufoMesh.setMatrixAt(0, this.matrix);
      this.ufoMesh.count = 1;
      this.ufoMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.ufoMesh.count = 0;
    }
    const m = this.system.missiles;
    this.missileRenderer.sync(m.items, m.count, alpha, LAYER.ufo);
  }
}
