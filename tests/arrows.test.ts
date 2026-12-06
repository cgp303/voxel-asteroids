import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARROW } from '../src/config/constants.ts';
import { ArrowSystem } from '../src/systems/ArrowSystem.ts';
import { AsteroidSystem } from '../src/systems/AsteroidSystem.ts';

const W = 1024;
const H = 768;

function make(): { arrows: ArrowSystem; asteroids: AsteroidSystem } {
  return { arrows: new ArrowSystem(W, H, 10, [30, 20, 10]), asteroids: new AsteroidSystem(W, H) };
}

test('released tails become arrows with their heading', () => {
  const { arrows } = make();
  arrows.spawn([{ x: 100, y: 100, rot: 0 }, { x: 120, y: 100, rot: Math.PI / 2 }]);
  assert.equal(arrows.pool.count, 2);
  assert.ok(arrows.pool.items[0].vx > 0);
  assert.ok(arrows.pool.items[1].vy > 0);
});

test('speed never exceeds the maximum', () => {
  const { arrows, asteroids } = make();
  arrows.spawn([{ x: 100, y: 100, rot: 0 }, { x: 110, y: 100, rot: 0.3 }, { x: 90, y: 100, rot: 1 }]);
  for (let i = 0; i < 300; i++) {
    arrows.step(1 / 60, asteroids, { x: 400, y: 300, radius: 10 });
    for (let k = 0; k < arrows.pool.count; k++) {
      const a = arrows.pool.items[k];
      assert.ok(Math.hypot(a.vx, a.vy) <= ARROW.maxSpeed + 1e-6);
    }
  }
});

test('hunting goes the short way across the wrap', () => {
  const { arrows, asteroids } = make();
  // Arrow near the right edge heading up; ship just across the wrap on the left.
  arrows.spawn([{ x: W - 20, y: 300, rot: -Math.PI / 2 }]);
  const a = arrows.pool.items[0];
  for (let i = 0; i < 30; i++) arrows.step(1 / 60, asteroids, { x: 20, y: 300, radius: 10 });
  assert.ok(a.hunting);
  assert.ok(a.vx > 0, `vx ${a.vx}`);
});

test('arrow outside the hunt range is not hunting', () => {
  const { arrows, asteroids } = make();
  arrows.spawn([{ x: 100, y: 100, rot: 0 }]);
  arrows.step(1 / 60, asteroids, { x: 600, y: 500, radius: 10 });
  assert.equal(arrows.pool.items[0].hunting, false);
});

test('hit removes the arrow and scores 250', () => {
  const { arrows } = make();
  arrows.spawn([{ x: 100, y: 100, rot: 0 }, { x: 200, y: 100, rot: 0 }]);
  const hit = arrows.hit(0);
  assert.equal(hit.points, 250);
  assert.equal(arrows.pool.count, 1);
});
