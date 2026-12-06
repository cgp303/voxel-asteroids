import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toGameSpace } from '../src/voxel/ModelSpace.ts';
import { MARKER_COLOR_INDEX } from '../src/config/constants.ts';

const colors = [{ r: 0, g: 0, b: 0, a: 255 }];

test('Z-up converts to Y-up as a rotation (no mirroring)', () => {
  const { model } = toGameSpace({
    size: { x: 4, y: 3, z: 2 },
    voxels: [
      { x: 3, y: 0, z: 1, colorIndex: 1 }, // nose side, file-bottom edge, top layer
      { x: 0, y: 2, z: 0, colorIndex: 2 },
    ],
    colors,
  });
  assert.deepEqual(model.size, { x: 4, y: 2, z: 3 });
  // height -> y, file +Y (up the screen) -> smaller z
  assert.deepEqual(model.voxels[0], { x: 3, y: 1, z: 2, colorIndex: 1 });
  assert.deepEqual(model.voxels[1], { x: 0, y: 0, z: 0, colorIndex: 2 });
});

test('marker voxel is extracted and excluded from the model', () => {
  const { model, marker } = toGameSpace({
    size: { x: 5, y: 3, z: 1 },
    voxels: [
      { x: 0, y: 0, z: 0, colorIndex: 1 },
      { x: 3, y: 0, z: 0, colorIndex: 1 },
      { x: 4, y: 1, z: 0, colorIndex: MARKER_COLOR_INDEX },
    ],
    colors,
  });
  assert.equal(model.voxels.length, 2);
  // body spans x 0..3 (centre 2), z' 2 only (centre 2.5); marker at x 4.5, z' 1.5
  assert.deepEqual(marker, { x: 2.5, y: 0, z: -1 });
});

test('no marker gives null; two markers throw', () => {
  const a = toGameSpace({ size: { x: 1, y: 1, z: 1 }, voxels: [{ x: 0, y: 0, z: 0, colorIndex: 1 }], colors });
  assert.equal(a.marker, null);
  assert.throws(() =>
    toGameSpace({
      size: { x: 2, y: 1, z: 1 },
      voxels: [
        { x: 0, y: 0, z: 0, colorIndex: MARKER_COLOR_INDEX },
        { x: 1, y: 0, z: 0, colorIndex: MARKER_COLOR_INDEX },
      ],
      colors,
    }),
  );
});
