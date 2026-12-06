import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bakeFootprint } from '../src/collision/Footprint.ts';
import { circlesOverlap, segmentHitsFootprint, solidOverlap, type IContact } from '../src/collision/shapeTests.ts';

const W = 1000;
const H = 800;

function shape(cols: number, rows: number, keep: (c: number, r: number) => boolean = () => true, voxelSize = 1) {
  const voxels: { x: number; y: number; z: number }[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (keep(c, r)) voxels.push({ x: c, y: 0, z: r });
  return bakeFootprint(voxels, voxelSize);
}

const square20 = shape(20, 20);
// 20x20 ring with a 10x10 hole in the middle.
const ring = shape(20, 20, (c, r) => c < 5 || c >= 15 || r < 5 || r >= 15);
// 20x20 "C": open on the +x side, hollow in the middle.
const cShape = shape(20, 20, (c, r) => c < 5 || r < 5 || r >= 15);

const hit = (fp: typeof square20, tx: number, ty: number, trot: number, ax: number, ay: number, bx: number, by: number, scale = 1) =>
  segmentHitsFootprint(fp, scale, tx, ty, trot, ax, ay, bx, by, W, H) >= 0;

test('segment hits and misses a rotated target', () => {
  // A 45 degree square reaches 14.1 along the axes but only 10 along a diagonal-aligned corner direction check.
  assert.ok(hit(square20, 500, 400, Math.PI / 4, 400, 400, 500, 400));
  assert.ok(hit(square20, 500, 400, Math.PI / 4, 400, 400, 513, 400));
  // 12 units from centre along x: inside the unrotated square's reach only when rotated corner points that way.
  assert.ok(hit(square20, 500, 400, Math.PI / 4, 400, 400, 512.5, 400));
  assert.ok(!hit(square20, 500, 400, 0, 400, 400, 489, 400));
  assert.ok(hit(square20, 500, 400, 0, 400, 400, 491, 400));
  // Passing by.
  assert.ok(!hit(square20, 500, 400, 0, 400, 415, 600, 415));
});

test('concave shapes: the hollow is not solid but the arms are', () => {
  // Heading in from the open +x side along the middle row reaches the back wall at x = -10 + 5.
  assert.ok(hit(cShape, 500, 400, 0, 600, 400, 480, 400));
  assert.ok(!hit(cShape, 500, 400, 0, 600, 400, 506, 400), 'stops inside the hollow');
  // Through a ring's hole from one side to the other still hits the far wall.
  assert.ok(hit(ring, 500, 400, 0, 400, 400, 500, 400));
  assert.ok(!hit(ring, 500, 400, 0, 495, 400, 500, 400), 'starts in the hole and stays in it');
});

test('hits across the wrap', () => {
  // Target near the left edge, rocket segment crossing from the right edge.
  assert.ok(hit(square20, 4, 400, 0, W - 8, 400, W + 1, 400));
  assert.ok(!hit(square20, 4, 400, 0, W - 40, 400, W - 20, 400));
  assert.ok(hit(square20, 500, 3, 0, 500, H - 4, 500, H + 1));
});

test('a fast rocket cannot tunnel through a thin wall', () => {
  const wall = shape(1, 20);
  assert.ok(hit(wall, 500, 400, 0, 300, 400, 700, 400));
  assert.ok(!hit(wall, 500, 400, Math.PI / 2, 300, 300, 700, 300));
  assert.ok(hit(wall, 500, 400, Math.PI / 2, 400, 400, 700, 400));
});

test('hitbox scale shrinks the target', () => {
  assert.ok(hit(square20, 500, 400, 0, 400, 400, 491, 400, 1));
  assert.ok(!hit(square20, 500, 400, 0, 400, 400, 491, 400, 0.5));
});

test('circlesOverlap works across the wrap', () => {
  assert.ok(circlesOverlap(5, 5, 10, W - 5, H - 5, 10, W, H));
  assert.ok(!circlesOverlap(5, 5, 4, W - 5, H - 5, 4, W, H));
});

test('solid overlap: overlap, containment, hole, miss and wrap', () => {
  const out: IContact = { x: 0, y: 0, count: 0 };
  const small = shape(4, 4);
  const test = (a: typeof small, ax: number, ay: number, arot: number, b: typeof small, bx: number, by: number, brot = 0) =>
    solidOverlap(a, 1, ax, ay, arot, b, 1, bx, by, brot, W, H, out);

  assert.ok(test(square20, 500, 400, 0, square20, 510, 400));
  assert.ok(!test(square20, 500, 400, 0, square20, 530, 400));
  // Small shape fully inside the big one's solid area (containment).
  assert.ok(test(small, 500, 400, 0.3, square20, 500, 400));
  // Small shape sitting in a ring's hole does not touch it...
  assert.ok(!test(small, 500, 400, 0.3, ring, 500, 400));
  // ...but does once pushed into the wall.
  assert.ok(test(small, 500 + 6, 400, 0, ring, 500, 400));
  // Across the wrap.
  assert.ok(test(square20, 5, 400, 0, square20, W - 5, 400));
  // Contact point lies between the centres, near the overlap.
  test(square20, 500, 400, 0, square20, 515, 400);
  assert.ok(out.x > 500 && out.x < 515 && Math.abs(out.y - 400) < 10);
});
