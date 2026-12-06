import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASTEROID } from '../src/config/constants.ts';
import { AsteroidSystem, SIZE_BIG, SIZE_MEDIUM, SIZE_SMALL } from '../src/systems/AsteroidSystem.ts';

const W = 1024;
const H = 768;

function seeded(): () => number {
  let s = 12345;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

test('spawned asteroids move at their size speed and spin', () => {
  const sys = new AsteroidSystem(W, H, seeded());
  for (const size of [SIZE_BIG, SIZE_MEDIUM, SIZE_SMALL]) {
    const a = sys.spawn(size, 100, 100)!;
    assert.ok(Math.abs(Math.hypot(a.vx, a.vy) - ASTEROID.speed[size]) < 1e-9);
    assert.equal(Math.abs(a.spin), ASTEROID.spin[size]);
  }
});

test('big splits into 4 medium, medium into 4 small, small vanishes', () => {
  const sys = new AsteroidSystem(W, H, seeded());
  sys.spawn(SIZE_BIG, 200, 300);
  sys.split(SIZE_BIG, 0);
  assert.deepEqual(sys.pools.map((p) => p.count), [0, 4, 0]);
  assert.equal(sys.pools[SIZE_MEDIUM].items[0].x, 200);
  sys.split(SIZE_MEDIUM, 0);
  assert.deepEqual(sys.pools.map((p) => p.count), [0, 3, 4]);
  sys.split(SIZE_SMALL, 0);
  assert.deepEqual(sys.pools.map((p) => p.count), [0, 3, 3]);
});

test('a full field can be split all the way down within pool capacity', () => {
  const sys = new AsteroidSystem(W, H, seeded());
  sys.spawnField(ASTEROID.capacity[SIZE_BIG], 0, 0, 0);
  while (sys.pools[SIZE_BIG].count > 0) sys.split(SIZE_BIG, 0);
  while (sys.pools[SIZE_MEDIUM].count > 0) sys.split(SIZE_MEDIUM, 0);
  assert.equal(sys.pools[SIZE_SMALL].count, 128);
});

test('field spawn keeps clear of the avoid point across the wrap', () => {
  const sys = new AsteroidSystem(W, H, seeded());
  sys.spawnField(4, 5, 5, 150);
  for (let i = 0; i < 4; i++) {
    const a = sys.pools[SIZE_BIG].items[i];
    const dx = Math.min(Math.abs(a.x - 5), W - Math.abs(a.x - 5));
    const dy = Math.min(Math.abs(a.y - 5), H - Math.abs(a.y - 5));
    assert.ok(Math.hypot(dx, dy) >= 150);
  }
});

test('splitRandom reaches every size and stepping wraps', () => {
  const sys = new AsteroidSystem(W, H, seeded());
  sys.spawnField(2, 0, 0, 0);
  assert.ok(sys.splitRandom());
  for (let i = 0; i < 1200; i++) sys.step(1 / 120);
  for (const p of sys.pools) for (let i = 0; i < p.count; i++) {
    assert.ok(p.items[i].x >= 0 && p.items[i].x < W && p.items[i].y >= 0 && p.items[i].y < H);
  }
  sys.clear();
  assert.equal(sys.splitRandom(), false);
});
