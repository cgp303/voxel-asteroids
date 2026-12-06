import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME } from '../src/config/constants.ts';
import { GameFlow } from '../src/game/GameFlow.ts';
import { dotCount, formatScore } from '../src/game/formatScore.ts';
import { TopTenScores } from '../src/game/TopTenScores.ts';

test('formatScore pads to the digit count and clamps', () => {
  assert.equal(formatScore(1234, 10), '0000001234');
  assert.equal(formatScore(-5, 10), '0000000000');
  assert.equal(formatScore(99999999999, 10), '9999999999');
});

test('dotCount fits the space but never drops below the minimum', () => {
  assert.equal(dotCount(100, 10), 10);
  assert.equal(dotCount(5, 10), 3);
});

test('TopTenScores qualifies, inserts in order, keeps ten and highlights the new row', () => {
  const t = new TopTenScores();
  assert.equal(t.qualifies(0), false);
  assert.equal(t.qualifies(t.scores[9].score), false);
  assert.equal(t.qualifies(t.scores[9].score + 1), true);
  const at = t.insert('ZED', 75000);
  assert.equal(at, 3);
  assert.equal(t.highlight, 3);
  assert.equal(t.scores.length, 10);
  assert.equal(t.scores[3].name, 'ZED');
  assert.equal(t.scores[9].name, 'NEW');
  for (let i = 1; i < 10; i++) assert.ok(t.scores[i - 1].score >= t.scores[i].score);
});

test('GameFlow runs lives, game over, entry only when qualifying, and the page loop', () => {
  const f = new GameFlow();
  f.shipKilled();
  f.shipKilled();
  assert.equal(f.phase, 'playing');
  f.shipKilled();
  assert.equal(f.lives, 0);
  assert.equal(f.phase, 'dying');
  f.update(GAME.explosionWait);
  assert.equal(f.phase, 'gameOver');
  f.qualifies = () => true;
  f.update(GAME.gameOverFly + GAME.gameOverHold + GAME.gameOverAfter);
  assert.equal(f.phase, 'entry');
  f.update(100);
  assert.equal(f.phase, 'entry');
  f.nameEntered();
  assert.equal(f.phase, 'highScores');
  f.update(GAME.pageSeconds);
  assert.equal(f.phase, 'scoreTable');
  assert.equal(f.canStart, true);
  f.update(GAME.pageSeconds);
  assert.equal(f.phase, 'title');
  f.update(GAME.titleSeconds);
  assert.equal(f.phase, 'highScores');
  f.startNewGame();
  assert.equal(f.phase, 'playing');
  assert.equal(f.lives, GAME.lives);
});

test('GameFlow skips entry when the score does not qualify', () => {
  const f = new GameFlow();
  f.lives = 1;
  f.shipKilled();
  f.update(GAME.explosionWait);
  f.update(GAME.gameOverFly + GAME.gameOverHold + GAME.gameOverAfter);
  assert.equal(f.phase, 'highScores');
});
