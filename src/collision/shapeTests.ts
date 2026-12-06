import type { IFootprint } from '../config/interfaces.ts';
import { wrap, wrapDelta } from '../core/wrap.ts';

/**
 * Exact top-down shape tests on baked footprints. Pure functions (no three.js).
 *
 * Sim space: x right, y down the screen. A footprint lives in model space (x along the nose, z = sim y at rotation 0)
 * and is placed by (x, y, rot, scale): local -> sim is x + lx*cos - lz*sin, y + lx*sin + lz*cos. scale is the
 * hitbox scale applied about the centre. Positions are compared through the nearest wrap image.
 */

/** Scratch for clip(): avoids allocating in the per-step hot path. */
let clipT0 = 0;
let clipT1 = 1;

/** One Liang-Barsky edge update; false when the segment is entirely outside. */
function clip(p: number, q: number): boolean {
  if (p === 0) return q >= 0;
  const r = q / p;
  if (p < 0) {
    if (r > clipT1) return false;
    if (r > clipT0) clipT0 = r;
  } else {
    if (r < clipT0) return false;
    if (r < clipT1) clipT1 = r;
  }
  return true;
}

/** Result of solidOverlap: contact point in sim space (average of the overlapping cells). */
export interface IContact {
  x: number;
  y: number;
  /** Number of overlapping sample cells. */
  count: number;
}

/** True when two circles overlap across the wrap. */
export function circlesOverlap(ax: number, ay: number, ra: number, bx: number, by: number, rb: number, w: number, h: number): boolean {
  const dx = wrapDelta(ax, bx, w);
  const dy = wrapDelta(ay, by, h);
  const r = ra + rb;
  return dx * dx + dy * dy < r * r;
}

/** Solid lookup at a point in the footprint's (unscaled) local frame. */
export function isSolidLocal(fp: IFootprint, lx: number, lz: number): boolean {
  const col = Math.floor((lx - fp.minX) / fp.cell);
  const row = Math.floor((lz - fp.minZ) / fp.cell);
  if (col < 0 || row < 0 || col >= fp.cols || row >= fp.rows) return false;
  return fp.data[col + row * fp.cols] === 1;
}

/** Whether the sim-space point (px, py) lies on a solid cell of the placed footprint. */
export function pointHitsFootprint(
  fp: IFootprint, scale: number, tx: number, ty: number, trot: number,
  px: number, py: number, w: number, h: number,
): boolean {
  const rx = wrapDelta(tx, px, w);
  const ry = wrapDelta(ty, py, h);
  const c = Math.cos(trot);
  const s = Math.sin(trot);
  return isSolidLocal(fp, (rx * c + ry * s) / scale, (-rx * s + ry * c) / scale);
}

/**
 * Sweeps the segment A -> B (sim space, short way across the wrap) through the placed footprint and returns the
 * fraction along it of the first solid cell entered, or -1. Exact grid traversal, so it cannot tunnel at any speed.
 */
export function segmentHitsFootprint(
  fp: IFootprint, scale: number, tx: number, ty: number, trot: number,
  ax: number, ay: number, bx: number, by: number, w: number, h: number,
): number {
  const rax = wrapDelta(tx, ax, w);
  const ray = wrapDelta(ty, ay, h);
  const rbx = rax + wrapDelta(ax, bx, w);
  const rby = ray + wrapDelta(ay, by, h);
  const c = Math.cos(trot);
  const s = Math.sin(trot);
  const inv = 1 / scale;
  const x0 = (rax * c + ray * s) * inv;
  const z0 = (-rax * s + ray * c) * inv;
  const dx = (rbx * c + rby * s) * inv - x0;
  const dz = (-rbx * s + rby * c) * inv - z0;

  // Liang-Barsky clip against the footprint's bounding box.
  clipT0 = 0;
  clipT1 = 1;
  if (
    !clip(-dx, x0 - fp.minX) || !clip(dx, fp.maxX - x0) ||
    !clip(-dz, z0 - fp.minZ) || !clip(dz, fp.maxZ - z0)
  ) return -1;
  const t0 = clipT0;
  const t1 = clipT1;

  // Amanatides-Woo traversal from the entry point.
  const px = x0 + dx * t0;
  const pz = z0 + dz * t0;
  const cell = fp.cell;
  let col = Math.min(fp.cols - 1, Math.max(0, Math.floor((px - fp.minX) / cell)));
  let row = Math.min(fp.rows - 1, Math.max(0, Math.floor((pz - fp.minZ) / cell)));
  const stepX = dx > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  let tMaxX = dx === 0 ? Infinity : t0 + ((dx > 0 ? fp.minX + (col + 1) * cell : fp.minX + col * cell) - px) / dx;
  let tMaxZ = dz === 0 ? Infinity : t0 + ((dz > 0 ? fp.minZ + (row + 1) * cell : fp.minZ + row * cell) - pz) / dz;
  const tDeltaX = dx === 0 ? Infinity : cell / Math.abs(dx);
  const tDeltaZ = dz === 0 ? Infinity : cell / Math.abs(dz);

  let tEnter = t0;
  for (;;) {
    if (fp.data[col + row * fp.cols] === 1) return tEnter;
    if (tMaxX < tMaxZ) {
      if (tMaxX > t1) return -1;
      tEnter = tMaxX;
      col += stepX;
      tMaxX += tDeltaX;
    } else {
      if (tMaxZ > t1) return -1;
      tEnter = tMaxZ;
      row += stepZ;
      tMaxZ += tDeltaZ;
    }
    if (col < 0 || row < 0 || col >= fp.cols || row >= fp.rows) return -1;
  }
}

/**
 * Solid-vs-solid test: the solid cell centres of the shape with fewer cells are looked up in the other footprint.
 * Accurate to about half a cell. Writes the contact point (average of overlapping cells, wrapped into the world) to
 * out and returns true when at least one cell overlaps. Containment counts; a shape sitting in a hole does not.
 */
export function solidOverlap(
  fpA: IFootprint, sA: number, ax: number, ay: number, arot: number,
  fpB: IFootprint, sB: number, bx: number, by: number, brot: number,
  w: number, h: number, out: IContact,
): boolean {
  // Iterate the shape with fewer cells (area scales with the square of the hitbox scale).
  if (fpB.solidCount * sB * sB < fpA.solidCount * sA * sA) {
    return solidOverlap(fpB, sB, bx, by, brot, fpA, sA, ax, ay, arot, w, h, out);
  }
  const ca = Math.cos(arot);
  const sa = Math.sin(arot);
  const cb = Math.cos(brot);
  const sb = Math.sin(brot);
  // A's centre relative to B's centre, through the nearest wrap image.
  const ox = wrapDelta(bx, ax, w);
  const oy = wrapDelta(by, ay, h);

  let count = 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < fpA.solidCount; i++) {
    const lx = fpA.solidX[i] * sA;
    const lz = fpA.solidZ[i] * sA;
    const rx = ox + lx * ca - lz * sa;
    const ry = oy + lx * sa + lz * ca;
    if (isSolidLocal(fpB, (rx * cb + ry * sb) / sB, (-rx * sb + ry * cb) / sB)) {
      count++;
      sumX += rx;
      sumY += ry;
    }
  }
  out.count = count;
  if (count === 0) return false;
  out.x = wrap(bx + sumX / count, w);
  out.y = wrap(by + sumY / count, h);
  return true;
}
