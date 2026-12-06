import * as THREE from 'three';
import type { IFootprint } from '../config/interfaces.ts';
import { PLAY_HEIGHT, WORLD } from '../config/constants.ts';
import type { Entity2D } from '../entities/Entity2D.ts';
import type { Pool } from '../systems/Pool.ts';

const MAX_VERTS = 60000;
const CIRCLE_SEGMENTS = 20;

/** Outline edges of a footprint (local x/z pairs: x0, z0, x1, z1 ...) where a solid cell borders an empty one. */
function boundaryEdges(fp: IFootprint): Float32Array {
  const out: number[] = [];
  const solid = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < fp.cols && r < fp.rows && fp.data[c + r * fp.cols] === 1;
  for (let r = 0; r < fp.rows; r++) {
    for (let c = 0; c < fp.cols; c++) {
      if (!solid(c, r)) continue;
      const x0 = fp.minX + c * fp.cell;
      const z0 = fp.minZ + r * fp.cell;
      const x1 = x0 + fp.cell;
      const z1 = z0 + fp.cell;
      if (!solid(c, r - 1)) out.push(x0, z0, x1, z0);
      if (!solid(c, r + 1)) out.push(x0, z1, x1, z1);
      if (!solid(c - 1, r)) out.push(x0, z0, x0, z1);
      if (!solid(c + 1, r)) out.push(x1, z0, x1, z1);
    }
  }
  return new Float32Array(out);
}

interface IShape {
  footprint: IFootprint;
  radius: number;
}

/** Draws the collision footprints (scaled by the hitbox), bounding circles and rocket tips as lines. Debug only. */
export class CollisionOverlay {
  public readonly object: THREE.LineSegments;
  private readonly positions = new Float32Array(MAX_VERTS * 3);
  private readonly attr: THREE.BufferAttribute;
  private readonly edges = new Map<IFootprint, Float32Array>();
  private n = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.positions, 3);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.attr);
    this.object = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xff2d75, depthTest: false }));
    this.object.frustumCulled = false;
    this.object.renderOrder = 10;
    this.object.visible = false;
  }

  public get visible(): boolean {
    return this.object.visible;
  }

  public set visible(v: boolean) {
    this.object.visible = v;
  }

  public begin(): void {
    this.n = 0;
  }

  /** Adds one placed shape at its interpolated position. */
  public addShape(shape: IShape, scale: number, e: Entity2D, alpha: number): void {
    const x = e.renderX(alpha, WORLD.width);
    const y = e.renderY(alpha, WORLD.height);
    const rot = e.renderRot(alpha);
    let edges = this.edges.get(shape.footprint);
    if (!edges) {
      edges = boundaryEdges(shape.footprint);
      this.edges.set(shape.footprint, edges);
    }
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let i = 0; i < edges.length; i += 4) {
      this.vert(x, y, edges[i] * scale, edges[i + 1] * scale, c, s);
      this.vert(x, y, edges[i + 2] * scale, edges[i + 3] * scale, c, s);
    }
    const r = shape.radius * scale;
    for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
      const a0 = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
      const a1 = ((i + 1) / CIRCLE_SEGMENTS) * Math.PI * 2;
      this.vert(x, y, Math.cos(a0) * r, Math.sin(a0) * r, 1, 0);
      this.vert(x, y, Math.cos(a1) * r, Math.sin(a1) * r, 1, 0);
    }
  }

  /** Adds a small cross at the rocket's tip (centre plus reach along its heading). */
  public addTip(e: Entity2D, reach: number, alpha: number): void {
    const x = e.renderX(alpha, WORLD.width) + Math.cos(e.rot) * reach;
    const y = e.renderY(alpha, WORLD.height) + Math.sin(e.rot) * reach;
    this.vert(x, y, -3, 0, 1, 0);
    this.vert(x, y, 3, 0, 1, 0);
    this.vert(x, y, 0, -3, 1, 0);
    this.vert(x, y, 0, 3, 1, 0);
  }

  public addPool(shape: IShape, scale: number, pool: Pool<Entity2D>, alpha: number): void {
    for (let i = 0; i < pool.count; i++) this.addShape(shape, scale, pool.items[i], alpha);
  }

  public end(): void {
    this.attr.needsUpdate = true;
    this.object.geometry.setDrawRange(0, this.n);
  }

  private vert(x: number, y: number, lx: number, lz: number, c: number, s: number): void {
    if (this.n >= MAX_VERTS) return;
    const i = this.n++ * 3;
    this.positions[i] = x + lx * c - lz * s;
    this.positions[i + 1] = PLAY_HEIGHT + 2;
    this.positions[i + 2] = y + lx * s + lz * c;
  }
}
