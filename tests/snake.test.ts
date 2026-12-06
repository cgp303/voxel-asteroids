import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SNAKE } from '../src/config/constants.ts';
import { SnakeSystem } from '../src/systems/SnakeSystem.ts';

const W = 1024;
const H = 768;
const SPACING = 20;

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function wrapDist(a: number, b: number, size: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, size - d);
}

function runFor(hz: number, seconds: number): SnakeSystem {
  const sys = new SnakeSystem(SPACING, W, H, seeded(7));
  sys.spawn(500, 400, 0);
  const dt = 1 / hz;
  for (let i = 0; i < Math.round(seconds * hz); i++) sys.step(dt);
  return sys;
}

test('snake has head plus tailCount tails', () => {
  const sys = new SnakeSystem(SPACING, W, H, seeded(1));
  const s = sys.spawn(100, 100, 0);
  assert.equal(s.count, SNAKE.tailCount + 1);
});

test('segment spacing does not depend on the step rate', () => {
  for (const hz of [30, 60, 144]) {
    const s = runFor(hz, 3).snakes[0];
    for (let k = 1; k < s.count; k++) {
      const a = s.segs[k - 1];
      const b = s.segs[k];
      const d = Math.hypot(wrapDist(a.x, b.x, W), wrapDist(a.y, b.y, H));
      assert.ok(d <= SPACING + 0.5 && d > SPACING * 0.5, `hz ${hz} seg ${k} gap ${d}`);
    }
  }
});

test('positions stay inside the world across wraps', () => {
  const s = runFor(60, 20).snakes[0];
  for (let k = 0; k < s.count; k++) {
    assert.ok(s.segs[k].x >= 0 && s.segs[k].x < W);
    assert.ok(s.segs[k].y >= 0 && s.segs[k].y < H);
  }
});

test('tail hit splits the snake and promotes the next segment', () => {
  const sys = new SnakeSystem(SPACING, W, H, seeded(3));
  sys.spawn(500, 400, 0);
  const total = sys.snakes[0].count;
  const target = sys.snakes[0].segs[5];
  const tx = target.x;
  const hit = sys.hit(0, 5);
  assert.equal(hit.part, 'tail');
  assert.equal(hit.x, tx);
  assert.equal(sys.snakes.length, 2);
  assert.equal(sys.snakes[0].count, 5);
  assert.equal(sys.snakes[1].count, total - 6);
  sys.step(1 / 60);
  assert.equal(sys.segmentCount, total - 1);
});

test('hitting the last tail leaves no empty snake', () => {
  const sys = new SnakeSystem(SPACING, W, H, seeded(4));
  const s = sys.spawn(500, 400, 0);
  sys.hit(0, s.count - 1);
  assert.equal(sys.snakes.length, 1);
  assert.equal(sys.snakes[0].count, SNAKE.tailCount);
});

test('head hit removes the snake and releases its tails', () => {
  const sys = new SnakeSystem(SPACING, W, H, seeded(5));
  sys.spawn(500, 400, 0);
  const hit = sys.hit(0, 0);
  assert.equal(hit.part, 'head');
  assert.equal(hit.points, SNAKE.points.head);
  assert.equal(sys.snakes.length, 0);
  assert.equal(sys.released.length, SNAKE.tailCount);
});
