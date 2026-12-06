import * as THREE from 'three';
import { MAX_GHOSTS, ghostOffsets } from '../core/wrap.ts';
import type { Entity2D } from '../entities/Entity2D.ts';
import { WORLD } from '../config/constants.ts';

const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);

/**
 * Writes live objects and their wrap ghosts into consecutive slots of one InstancedMesh and sets mesh.count.
 * Reuses scratch objects, so sync allocates nothing.
 */
export class InstancedRenderer {
  private readonly mesh: THREE.InstancedMesh;
  private readonly radius: number;
  private readonly capacity: number;
  private readonly matrix = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly rollQuat = new THREE.Quaternion();
  private readonly pos = new THREE.Vector3();
  private readonly scl = new THREE.Vector3(1, 1, 1);
  private readonly offsets = new Float32Array(MAX_GHOSTS * 2);
  private readonly white = new THREE.Color(1, 1, 1);
  private readonly red = new THREE.Color(1, 0.2, 0.2);
  private tinted: ((e: Entity2D) => boolean) | null = null;

  /** radius is the asset's bounding radius in world units, used to decide when a ghost is needed. */
  constructor(mesh: THREE.InstancedMesh, radius: number, tintable = false) {
    this.mesh = mesh;
    this.radius = radius;
    this.capacity = mesh.instanceMatrix.count;
    if (tintable) {
      // Created up front (all white) so the material is compiled with instance colours from the start.
      for (let i = 0; i < this.capacity; i++) mesh.setColorAt(i, this.white);
    }
  }

  /** entities[0..count) are drawn at the interpolated state, at world height y, rolled by roll radians about their nose axis. */
  public sync(entities: readonly Entity2D[], count: number, alpha: number, y: number, roll = 0, isTinted: ((e: Entity2D) => boolean) | null = null): void {
    this.tinted = isTinted;
    const { width: w, height: h } = WORLD;
    let n = 0;
    for (let i = 0; i < count && n < this.capacity; i++) {
      const e = entities[i];
      const x = e.renderX(alpha, w);
      const z = e.renderY(alpha, h);
      // Sim rotation is clockwise on screen with y down; three's y rotation is the opposite way round.
      this.quat.setFromAxisAngle(AXIS_Y, -e.renderRot(alpha));
      const totalRoll = roll + e.roll;
      if (totalRoll !== 0) this.quat.multiply(this.rollQuat.setFromAxisAngle(AXIS_X, totalRoll));
      this.scl.setScalar(e.scale);
      const red = isTinted !== null && isTinted(e);
      this.write(n++, x, y, z, red);

      const ghosts = e.entering ? 0 : ghostOffsets(x, z, this.radius, w, h, this.offsets);
      for (let g = 0; g < ghosts && n < this.capacity; g++) {
        this.write(n++, x + this.offsets[g * 2], y, z + this.offsets[g * 2 + 1], red);
      }
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (isTinted !== null && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private write(slot: number, x: number, y: number, z: number, red = false): void {
    if (this.tinted !== null) this.mesh.setColorAt(slot, red ? this.red : this.white);
    this.pos.set(x, y, z);
    this.matrix.compose(this.pos, this.quat, this.scl);
    this.mesh.setMatrixAt(slot, this.matrix);
  }
}
