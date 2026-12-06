import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHIP, WORLD } from '../src/config/constants.ts';
import { Ship } from '../src/entities/Ship.ts';

const DT = 1 / 120;

function run(ship: Ship, seconds: number, turn: number, thrust: boolean): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) ship.step(DT, turn, thrust);
}

test('thrust reaches max speed along the heading in about a third of a second', () => {
  const s = new Ship();
  s.reset(500, 400, 0);
  run(s, 0.4, 0, true);
  assert.equal(s.speed, SHIP.maxSpeed);
  assert.ok(s.vx > 0 && Math.abs(s.vy) < 1e-9);
  assert.ok(s.speed < SHIP.maxSpeed + 1);
});

test('drag decays speed and the ship eventually stops', () => {
  const s = new Ship();
  s.reset(500, 400, 0);
  run(s, 0.4, 0, true);
  run(s, 0.5, 0, false);
  assert.ok(s.speed > 0 && s.speed < SHIP.maxSpeed);
  run(s, 5, 0, false);
  assert.equal(s.speed, 0);
  assert.equal(s.vx, 0);
});

test('drag per second does not depend on step size', () => {
  const a = new Ship();
  const b = new Ship();
  for (const s of [a, b]) {
    s.reset(0, 0, 0);
    s.speed = 400;
    s.vx = 400;
  }
  for (let i = 0; i < 120; i++) a.step(1 / 120, 0, false);
  for (let i = 0; i < 60; i++) b.step(1 / 60, 0, false);
  assert.ok(Math.abs(a.speed - b.speed) < 1e-6);
});

test('turning is time-based and the ship wraps', () => {
  const s = new Ship();
  s.reset(WORLD.width - 1, 10, 0);
  run(s, 1, 1, false);
  assert.ok(Math.abs(s.rot - SHIP.turnRate) < 1e-9);
  s.reset(WORLD.width - 1, 10, 0);
  run(s, 0.2, 0, true);
  assert.ok(s.x >= 0 && s.x < WORLD.width);
  assert.ok(s.x < 100);
});
