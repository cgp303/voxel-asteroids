import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FUJI_DEFAULTS, FujiGround, generateFujiTerrain } from '../src/terrain/fujiField.ts';
import { TERRAIN_PALETTES } from '../src/terrain/palettes.ts';

const config = { ...FUJI_DEFAULTS, width: 1024, height: 768, cell: 2.5 };
const data = generateFujiTerrain(config, TERRAIN_PALETTES[0]);

test('every palette gives the same heights and distinct colours', () => {
  for (const p of TERRAIN_PALETTES.slice(1)) {
    const other = generateFujiTerrain(config, p);
    assert.deepEqual(other.heights, data.heights);
    assert.notDeepEqual(other.colors, data.colors);
  }
});

test('fuji terrain is flat bands over a lower floor', () => {
  const values = new Set(data.heights);
  assert.deepEqual([...values].sort(), [1, 3]);
});

test('ground sampler clamps outside the grid', () => {
  const ground = new FujiGround(data);
  assert.equal(ground.getGroundHeight(512, 384) > 0, true);
  assert.equal(ground.getGroundHeight(-1000, -1000) > 0, true);
});
