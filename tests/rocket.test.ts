import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROCKET } from '../src/config/constants.ts';
import { sampleCurve } from '../src/core/curve.ts';
import { RocketSystem } from '../src/systems/RocketSystem.ts';

const DT = 1 / 120;
const W = 1024;
const H = 768;

test('sampleCurve interpolates and clamps', () => {
  assert.equal(sampleCurve(ROCKET.fade, 0), 0);
  assert.equal(sampleCurve(ROCKET.fade, 0.5), 1);
  assert.equal(sampleCurve(ROCKET.fade, 1), 0);
  assert.ok(Math.abs(sampleCurve(ROCKET.fade, 0.05) - 0.35) < 1e-9);
  assert.equal(sampleCurve(ROCKET.fade, 2), 0);
});

test('held fire launches at the cooldown rate and rockets expire', () => {
  const sys = new RocketSystem();
  let fired = 0;
  for (let i = 0; i < 120; i++) if (sys.step(DT, true, 500, 400, 0, W, H)) fired++;
  // one second of held fire at 6 shots/s
  assert.ok(fired >= 5 && fired <= 7, `fired ${fired}`);
  assert.ok(sys.pool.count <= Math.ceil(ROCKET.lifespan / ROCKET.cooldown) + 1);
  for (let i = 0; i < 120; i++) sys.step(DT, false, 0, 0, 0, W, H);
  assert.equal(sys.pool.count, 0);
});

test('rockets fly at the set speed, wrap, and the pool never grows', () => {
  const sys = new RocketSystem();
  const before = sys.pool.items.length;
  sys.step(DT, true, W - 10, 100, 0, W, H);
  const r = sys.pool.items[0];
  const x0 = r.x;
  for (let i = 0; i < 12; i++) sys.step(DT, false, 0, 0, 0, W, H);
  assert.ok(r.x < x0, 'wrapped to the left side');
  assert.ok(r.x >= 0 && r.x < W);
  assert.ok(Math.abs(r.vx - ROCKET.speed) < 1e-9);
  for (let i = 0; i < 2000; i++) sys.step(DT, true, 0, 0, 0, W, H);
  assert.equal(sys.pool.items.length, before);
});
