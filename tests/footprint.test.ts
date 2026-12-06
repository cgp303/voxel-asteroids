import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakeFootprint, modelDims } from '../src/collision/Footprint.ts';
import { deriveGlobals } from '../src/assets/derive.ts';

// L shape in x/z (y is height, ignored): 3 wide, 2 deep, one corner missing; two voxels stacked in one column.
const L = [
  { x: 0, y: 0, z: 0 },
  { x: 1, y: 0, z: 0 },
  { x: 2, y: 0, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 1, z: 1 },
];

test('footprint of a known concave shape', () => {
  const f = bakeFootprint(L, 2);
  assert.equal(f.cols, 3);
  assert.equal(f.rows, 2);
  assert.equal(f.solidCount, 4);
  assert.deepEqual([...f.data], [1, 1, 1, 1, 0, 0]);
  // centre of the 3x2 box is the origin; extent in world units
  assert.deepEqual([f.minX, f.maxX, f.minZ, f.maxZ], [-3, 3, -2, 2]);
  // first cell centre: (0.5 - 1.5, 0.5 - 1) * 2
  assert.equal(f.solidX[0], -2);
  assert.equal(f.solidZ[0], -1);
});

test('radius reaches the farthest cell corner', () => {
  const f = bakeFootprint(L, 2);
  assert.ok(Math.abs(f.radius - Math.hypot(3, 2)) < 1e-6);
});

test('model dims use the bounding box in world units', () => {
  assert.deepEqual(modelDims(L, 2.5), { x: 7.5, y: 5, z: 5 });
});

test('derived values follow the model sizes', () => {
  const tuning = { shadowOffset: 10, perspectiveSlack: 5, snakeSpacingFactor: 0.5, respawnClearance: 20 };
  const d = deriveGlobals(
    { objectRadii: [10, 50, 30], shipRadius: 15, hazardRadii: [50, 30], tailLength: 40 },
    tuning,
  );
  assert.equal(d.hiddenMargin, 65);
  assert.equal(d.snakeSpacing, 20);
  assert.equal(d.respawnSafeDistance, 85);
});
