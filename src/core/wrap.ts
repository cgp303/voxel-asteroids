/** Pure wrap-around helpers. No three.js imports, so they run under the Node test runner. */

/** Maps v into [0, size). */
export function wrap(v: number, size: number): number {
  const r = v % size;
  return r < 0 ? r + size : r;
}

/** Shortest signed difference to - from on a ring of the given size, in [-size/2, size/2]. */
export function wrapDelta(from: number, to: number, size: number): number {
  let d = (to - from) % size;
  if (d > size / 2) d -= size;
  else if (d < -size / 2) d += size;
  return d;
}

/** Shortest signed angle difference, radians. */
export function angleDelta(from: number, to: number): number {
  return wrapDelta(from, to, Math.PI * 2);
}

/** Longest offset list ghostOffsets can produce: horizontal, vertical and diagonal copies. */
export const MAX_GHOSTS = 3;

/**
 * Writes the render-only copies needed for a circle at (x, y) with the given radius into out as (dx, dy) pairs
 * and returns how many. x and y must already be wrapped into [0, w) and [0, h). The radius must be below half
 * the smaller world dimension. out needs room for MAX_GHOSTS * 2 numbers.
 */
export function ghostOffsets(x: number, y: number, radius: number, w: number, h: number, out: number[] | Float32Array): number {
  const dx = x - radius < 0 ? w : x + radius > w ? -w : 0;
  const dy = y - radius < 0 ? h : y + radius > h ? -h : 0;
  let n = 0;
  if (dx !== 0) {
    out[n++] = dx;
    out[n++] = 0;
  }
  if (dy !== 0) {
    out[n++] = 0;
    out[n++] = dy;
  }
  if (dx !== 0 && dy !== 0) {
    out[n++] = dx;
    out[n++] = dy;
  }
  return n / 2;
}
