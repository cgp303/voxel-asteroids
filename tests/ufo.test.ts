import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UFO } from '../src/config/constants.ts';
import { ArrowSystem } from '../src/systems/ArrowSystem.ts';
import { AsteroidSystem, SIZE_BIG } from '../src/systems/AsteroidSystem.ts';
import { UfoSystem } from '../src/systems/UfoSystem.ts';

const W = 1024;
const H = 768;
const DT = 1 / 120;

function setup(random = () => 0.5) {
  const asteroids = new AsteroidSystem(W, H, random);
  const arrows = new ArrowSystem(W, H, 10, [30, 20, 10]);
  const ufos = new UfoSystem(W, H, 15, [30, 20, 10], random);
  return { asteroids, arrows, ufos };
}

test('ufo spawns off stage after the interval, flies on, then leaves', () => {
  const { asteroids, arrows, ufos } = setup();
  ufos.setInterval(1, 1);
  ufos.clear();
  let t = 0;
  for (; t < 1.1 && !ufos.ufo.alive; t += DT) ufos.step(DT, true, asteroids, arrows, null);
  assert.ok(ufos.ufo.alive, 'spawned');
  assert.ok(ufos.ufo.x < 0 || ufos.ufo.x > W, 'starts off stage');
  let entered = false;
  for (t = 0; t < 40 && ufos.ufo.alive; t += DT) {
    ufos.step(DT, true, asteroids, arrows, null);
    entered ||= ufos.ufo.entered;
  }
  assert.ok(entered, 'came on stage');
  assert.ok(!ufos.ufo.alive, 'left again');
});

test('spin does not change the velocity', () => {
  const { asteroids, arrows, ufos } = setup();
  ufos.spawn();
  ufos.step(DT, true, asteroids, arrows, null);
  const vx = ufos.ufo.vx;
  ufos.ufo.spinAngle += 100;
  assert.equal(ufos.ufo.vx, vx);
});

test('no spawns while disabled or outside the game', () => {
  const { asteroids, arrows, ufos } = setup();
  ufos.setInterval(0.1, 0.1);
  ufos.clear();
  for (let t = 0; t < 2; t += DT) ufos.step(DT, false, asteroids, arrows, null);
  assert.ok(!ufos.ufo.alive);
  ufos.enabled = false;
  for (let t = 0; t < 2; t += DT) ufos.step(DT, true, asteroids, arrows, null);
  assert.ok(!ufos.ufo.alive);
});

test('it shoots an arrow in range and the missile heads for it', () => {
  const { asteroids, arrows } = setup();
  arrows.spawn([{ x: W / 2 + 200, y: H / 2, rot: 0 }] as never);
  // A low random roll is under every shot chance.
  const low = new UfoSystem(W, H, 15, [30, 20, 10], () => 0.01);
  low.spawn();
  low.ufo.place(W / 2, H / 2, 0);
  low.ufo.entered = true;
  low.ufo.cooldown = 0;
  low.ufo.stayFor = 1e9;
  for (let t = 0; t < UFO.checkInterval * 1.5; t += DT) low.step(DT, true, asteroids, arrows, null);
  assert.ok(low.missiles.count > 0, 'fired');
  assert.ok(low.missiles.items[0].vx > 0, 'towards the arrow');
});

test('it steers away from an asteroid in its path', () => {
  const { asteroids, arrows, ufos } = setup();
  ufos.spawn();
  const u = ufos.ufo;
  u.place(300, H / 2, 0);
  u.entered = true;
  u.stayFor = 1e9;
  const a = asteroids.spawn(SIZE_BIG, 360, H / 2)!;
  a.vx = a.vy = 0;
  const before = u.vx;
  ufos.step(DT, true, asteroids, arrows, null);
  assert.ok(u.vx < before, 'pushed back');
});
