import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_GHOSTS, angleDelta, ghostOffsets, wrap, wrapDelta } from '../src/core/wrap.ts';
import { Entity2D } from '../src/entities/Entity2D.ts';
import { Pool } from '../src/systems/Pool.ts';

const W = 100;
const H = 80;

test('wrap maps into [0, size)', () => {
  assert.equal(wrap(105, W), 5);
  assert.equal(wrap(-5, W), 95);
  assert.equal(wrap(0, W), 0);
  assert.equal(wrap(200, W), 0);
});

test('wrapDelta takes the short way round', () => {
  assert.equal(wrapDelta(95, 5, W), 10);
  assert.equal(wrapDelta(5, 95, W), -10);
  assert.equal(wrapDelta(10, 30, W), 20);
  assert.ok(Math.abs(angleDelta(3.1, -3.1) - (2 * Math.PI - 6.2)) < 1e-9);
});

test('ghostOffsets: none in the interior, one at an edge, three at a corner', () => {
  const out = new Float32Array(MAX_GHOSTS * 2);
  assert.equal(ghostOffsets(50, 40, 10, W, H, out), 0);

  assert.equal(ghostOffsets(5, 40, 10, W, H, out), 1);
  assert.deepEqual([out[0], out[1]], [W, 0]);

  assert.equal(ghostOffsets(50, 75, 10, W, H, out), 1);
  assert.deepEqual([out[0], out[1]], [0, -H]);

  assert.equal(ghostOffsets(95, 3, 10, W, H, out), 3);
  const pairs = [0, 1, 2].map((i) => `${out[i * 2]},${out[i * 2 + 1]}`).sort();
  assert.deepEqual(pairs, [`${-W},0`, `${-W},${H}`, `0,${H}`].sort());
});

test('interpolation across the edge goes the short way', () => {
  const e = new Entity2D();
  e.place(99, 10, 0);
  e.storePrev();
  e.x = 101;
  e.wrapInto(W, H);
  assert.equal(e.x, 1);
  assert.equal(e.renderX(0, W), 99);
  assert.equal(e.renderX(0.5, W), 0);
  assert.equal(e.renderX(1, W), 1);
});

test('pool reuses its objects and never grows', () => {
  let created = 0;
  const pool = new Pool(3, () => ({ id: created++ }));
  assert.equal(created, 3);
  const a = pool.acquire()!;
  const b = pool.acquire()!;
  const c = pool.acquire()!;
  assert.equal(pool.acquire(), null);
  pool.release(b);
  assert.equal(pool.count, 2);
  assert.ok(pool.items.slice(0, 2).includes(a) && pool.items.slice(0, 2).includes(c));
  assert.equal(pool.acquire(), b);
  assert.equal(created, 3);
  assert.equal(pool.items.length, 3);
});
