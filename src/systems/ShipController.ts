import type * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager.ts';
import type { Input } from '../core/Input.ts';
import { LAYER, RESPAWN, SHIP, WORLD } from '../config/constants.ts';
import { Ship } from '../entities/Ship.ts';
import { InstancedRenderer } from './InstancedRenderer.ts';
import { RocketSystem } from './RocketSystem.ts';

const LEFT = ['ArrowLeft', 'a', 'A'];
const RIGHT = ['ArrowRight', 'd', 'D'];
const THRUST = ['ArrowUp', 'w', 'W'];
const FIRE = [' '];

/** Reads the keyboard, steps the player ship and its rockets, and draws them. */
export class ShipController {
  public readonly ship = new Ship();
  public readonly rockets = new RocketSystem();
  private readonly shipRenderer: InstancedRenderer;
  private readonly rocketRenderer: InstancedRenderer;
  private readonly input: Input;
  /** Muzzle offset from the ship centre: forward along the nose, height, and sideways. */
  private readonly muzzle: { x: number; y: number; z: number };
  /** False once the last life is gone: the ship stays wrecked. */
  public respawnEnabled = true;
  /** Called when the ship launches a rocket. */
  public onFire: () => void = () => {};
  /** Called when the thrust key goes down (true) or up / the ship dies (false). */
  public onThrust: (on: boolean) => void = () => {};
  private thrusting = false;
  private elapsed = 0;
  private deadTime = 0;
  /** Asked once the delay has passed for a free respawn point; the ship waits while it returns null. */
  public findSpawn: () => { x: number; y: number } | null = () => ({ x: WORLD.width / 2, y: WORLD.height / 2 });

  constructor(assets: AssetManager, input: Input, parent: THREE.Object3D) {
    const ship = assets.getBuilt('ship');
    const rocket = assets.getBuilt('rocket');
    this.shipRenderer = new InstancedRenderer(ship.instancedMesh!, ship.radius);
    this.rocketRenderer = new InstancedRenderer(rocket.instancedMesh!, rocket.radius);
    this.muzzle = ship.muzzle ?? { x: 0, y: 0, z: 0 };
    this.input = input;
    parent.add(rocket.instancedMesh!, ship.instancedMesh!);
    this.ship.reset(WORLD.width / 2, WORLD.height / 2, -Math.PI / 2);
  }

  /** Puts the ship back in the middle, alive, as at the start of a game. */
  public resetShip(): void {
    this.ship.reset(WORLD.width / 2, WORLD.height / 2, -Math.PI / 2);
    this.deadTime = 0;
  }

  public update(dt: number): void {
    const s = this.ship;
    if (!s.alive) {
      this.setThrusting(false);
      this.deadTime += dt;
      if (this.respawnEnabled && this.deadTime >= RESPAWN.delay) {
        const p = this.findSpawn();
        if (p) s.reset(p.x, p.y, -Math.PI / 2);
      }
      this.rockets.step(dt, false, 0, 0, 0, WORLD.width, WORLD.height);
      return;
    }
    this.deadTime = 0;
    const turn = (this.input.isAnyDown(RIGHT) ? 1 : 0) - (this.input.isAnyDown(LEFT) ? 1 : 0);
    const thrust = this.input.isAnyDown(THRUST);
    this.setThrusting(thrust);
    s.step(dt, turn, thrust);

    // Muzzle in sim space: x along the heading, model z along the sideways direction (sim y at heading 0).
    const cos = Math.cos(s.rot);
    const sin = Math.sin(s.rot);
    const mx = s.x + this.muzzle.x * cos - this.muzzle.z * sin;
    const my = s.y + this.muzzle.x * sin + this.muzzle.z * cos;
    if (this.rockets.step(dt, this.input.isAnyDown(FIRE), mx, my, s.rot, WORLD.width, WORLD.height)) this.onFire();
    this.elapsed += dt;
  }

  private setThrusting(on: boolean): void {
    if (on === this.thrusting) return;
    this.thrusting = on;
    this.onThrust(on);
  }

  public render(alpha: number): void {
    const y = LAYER.ship + Math.sin(this.elapsed * SHIP.bobSpeed) * SHIP.bobAmplitude;
    this.shipRenderer.sync([this.ship], this.ship.alive ? 1 : 0, alpha, y, this.ship.bank);
    this.rocketRenderer.sync(this.rockets.pool.items, this.rockets.pool.count, alpha, LAYER.ship + this.muzzle.y);
  }
}
