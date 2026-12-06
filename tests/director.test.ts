import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edgeSpawn } from '../src/core/edgeSpawn.ts';
import { DIFFICULTY, difficultyAt } from '../src/game/Difficulty.ts';
import { Director } from '../src/game/Director.ts';
import { AsteroidSystem } from '../src/systems/AsteroidSystem.ts';
import { SnakeSystem } from '../src/systems/SnakeSystem.ts';

const W = 1024;
const H = 768;

test('difficulty steps with time and holds the last row', () => {
  assert.equal(difficultyAt(0).asteroids, 1);
  assert.equal(difficultyAt(DIFFICULTY.stepSeconds + 1).asteroids, 2);
  assert.equal(difficultyAt(1e6), DIFFICULTY.rows[DIFFICULTY.rows.length - 1]);
});

test('edge spawns are outside, heading in, and never at the edge nearest the player', () => {
  for (let i = 0; i < 200; i++) {
    const p = edgeSpawn(100, 400, W, H, 30, Math.random);
    assert.ok(p.x < 0 || p.x > W || p.y < 0 || p.y > H, 'outside');
    assert.ok(p.x > -31, 'not the left edge');
    const inward = (p.x < 0 && Math.cos(p.rot) > 0) || (p.x > W && Math.cos(p.rot) < 0) || (p.y < 0 && Math.sin(p.rot) > 0) || (p.y > H && Math.sin(p.rot) < 0);
    assert.ok(inward, 'heading in');
  }
});

test('an entering asteroid is not wrapped until inside, then counts as normal', () => {
  const a = new AsteroidSystem(W, H);
  const ast = a.spawnEntering(512, 384, 40)!;
  assert.ok(ast.entering);
  a.step(1 / 120);
  assert.ok(ast.x < 0 || ast.x > W || ast.y < 0 || ast.y > H, 'still outside, not wrapped');
  for (let t = 0; t < 10 && ast.entering; t += 1 / 120) a.step(1 / 120);
  assert.ok(!ast.entering);
  assert.ok(ast.x >= 0 && ast.x <= W && ast.y >= 0 && ast.y <= H);
});

test('an entering snake starts fully outside and becomes normal once all segments are in', () => {
  const s = new SnakeSystem(24, W, H);
  const snake = s.spawnEntering(512, 384, 10);
  assert.equal(snake.count, 12);
  assert.ok(snake.segs.slice(0, snake.count).every((e) => e.entering));
  const outside = (x: number, y: number): boolean => x < 0 || x > W || y < 0 || y > H;
  assert.ok(snake.segs.slice(0, snake.count).every((e) => outside(e.x, e.y)));
  for (let t = 0; t < 20 && snake.entering; t += 1 / 120) s.step(1 / 120);
  assert.ok(!snake.entering);
});

test('director tops up the field after its delay and applies ufo settings per step', () => {
  let mass = 0;
  let snakes = 0;
  const ufo: unknown[] = [];
  const d = new Director(
    {
      asteroidMass: () => mass,
      snakeCount: () => snakes,
      spawnAsteroid: () => (mass += 1),
      spawnSnake: () => (snakes += 1),
      setUfo: (g, l) => ufo.push([g, l]),
    },
    () => 0,
  );
  d.reset();
  d.update(1 / 120);
  assert.equal(mass, 1);
  assert.equal(snakes, 1);
  assert.equal(ufo.length, 1);
  mass = 0;
  d.update(1 / 120);
  assert.equal(mass, 0, 'replacement waits');
  for (let t = 0; t < DIFFICULTY.refillDelay + 0.1; t += 1 / 120) d.update(1 / 120);
  assert.equal(mass, 1 + 0, 'replaced after the delay');
});
