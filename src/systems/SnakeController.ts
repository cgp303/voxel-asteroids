import type * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager.ts';
import { LAYER, WORLD } from '../config/constants.ts';
import type { Entity2D } from '../entities/Entity2D.ts';
import type { Arrow } from '../entities/Arrow.ts';
import { ArrowSystem, type IHuntTarget } from './ArrowSystem.ts';
import type { AsteroidSystem } from './AsteroidSystem.ts';
import { InstancedRenderer } from './InstancedRenderer.ts';
import { SnakeSystem } from './SnakeSystem.ts';

const isHunting = (e: Entity2D): boolean => (e as Arrow).hunting === true;

/**
 * Owns the snakes and the arrows freed from them and draws them. Body segments and arrows share the snake-arrow model,
 * so they are drawn together through one instanced mesh (arrows tinted red while hunting).
 */
export class SnakeController {
  public readonly system: SnakeSystem;
  public readonly arrows: ArrowSystem;
  private readonly headRenderer: InstancedRenderer;
  private readonly bodyRenderer: InstancedRenderer;
  private readonly tailRenderer: InstancedRenderer;
  private readonly heads: Entity2D[] = [];
  private readonly bodies: Entity2D[] = [];
  private readonly tails: Entity2D[] = [];

  constructor(assets: AssetManager, parent: THREE.Object3D, spacing: number, asteroidRadii: readonly number[]) {
    this.system = new SnakeSystem(spacing, WORLD.width, WORLD.height);
    const head = assets.getBuilt('snakeHead');
    const body = assets.getBuilt('snakeArrow');
    const tail = assets.getBuilt('snakeTail');
    this.arrows = new ArrowSystem(WORLD.width, WORLD.height, body.radius, asteroidRadii);
    this.headRenderer = new InstancedRenderer(head.instancedMesh!, head.radius);
    this.bodyRenderer = new InstancedRenderer(body.instancedMesh!, body.radius, true);
    this.tailRenderer = new InstancedRenderer(tail.instancedMesh!, tail.radius);
    parent.add(head.instancedMesh!, body.instancedMesh!, tail.instancedMesh!);
  }

  public clear(): void {
    this.system.clear();
    this.arrows.clear();
  }

  public update(dt: number, asteroids: AsteroidSystem, target: IHuntTarget | null): void {
    this.system.step(dt);
    this.arrows.step(dt, asteroids, target);
  }

  public render(alpha: number): void {
    this.heads.length = 0;
    this.bodies.length = 0;
    this.tails.length = 0;
    for (const snake of this.system.snakes) {
      this.heads.push(snake.segs[0]);
      for (let k = 1; k < snake.count - 1; k++) this.bodies.push(snake.segs[k]);
      if (snake.count > 1) this.tails.push(snake.segs[snake.count - 1]);
    }
    const pool = this.arrows.pool;
    for (let i = 0; i < pool.count; i++) this.bodies.push(pool.items[i]);
    this.headRenderer.sync(this.heads, this.heads.length, alpha, LAYER.snake);
    this.bodyRenderer.sync(this.bodies, this.bodies.length, alpha, LAYER.snake, 0, isHunting);
    this.tailRenderer.sync(this.tails, this.tails.length, alpha, LAYER.snake);
  }
}
