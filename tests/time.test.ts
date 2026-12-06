import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Time } from '../src/core/Time.ts';
import { fitContain } from '../src/core/viewport.ts';

const STEP = 1 / 120;

function runFrame(t: Time, nowMs: number): number {
  t.tick(nowMs);
  let n = 0;
  while (t.consumeStep()) n++;
  return n;
}

test('60 Hz frames give two steps each', () => {
  const t = new Time(STEP, 0.1, 0);
  let total = 0;
  for (let i = 1; i <= 60; i++) total += runFrame(t, i * (1000 / 60));
  assert.ok(Math.abs(total - 120) <= 1);
});

test('144 Hz frames average 120 steps per second', () => {
  const t = new Time(STEP, 0.1, 0);
  let total = 0;
  for (let i = 1; i <= 144; i++) total += runFrame(t, i * (1000 / 144));
  assert.ok(Math.abs(total - 120) <= 1);
});

test('long frame is clamped to maxFrame', () => {
  const t = new Time(STEP, 0.1, 0);
  const n = runFrame(t, 5000);
  assert.ok(Math.abs(n - 12) <= 1);
  assert.ok(Math.abs(t.delta - 0.1) < 1e-9);
});

test('alpha is the remaining fraction of a step', () => {
  const t = new Time(STEP, 0.1, 0);
  runFrame(t, 1.5 * STEP * 1000);
  assert.ok(Math.abs(t.alpha - 0.5) < 1e-6);
  assert.ok(t.alpha >= 0 && t.alpha < 1);
});

test('fitContain keeps the world aspect and centres', () => {
  const wide = fitContain(2000, 768);
  assert.equal(wide.height, 768);
  assert.equal(wide.width, 1024);
  assert.equal(wide.left, 488);
  const tall = fitContain(800, 1000);
  assert.equal(tall.width, 800);
  assert.equal(tall.height, 600);
  assert.equal(tall.top, 200);
});
