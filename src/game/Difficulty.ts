export interface IDifficultyRow {
  /** Target amount of asteroid mass (a big asteroid is 1). */
  asteroids: number;
  snakes: number;
  /** Body segments between the head and the tail. */
  snakeSegments: number;
  ufoGap: readonly [number, number];
  /** Seconds a UFO missile flies. */
  ufoMissileLife: number;
}

/** The game gets harder by moving down this table every `stepSeconds` of play; the last row holds. */
export const DIFFICULTY = {
  stepSeconds: 45,
  /** A missing asteroid or snake is replaced after a random 1x to 2x of this (a snake at once if none are left). */
  refillDelay: 5,
  rows: [
    { asteroids: 1, snakes: 1, snakeSegments: 10, ufoGap: [20, 30], ufoMissileLife: 2 },
    { asteroids: 2, snakes: 1, snakeSegments: 15, ufoGap: [20, 30], ufoMissileLife: 2 },
    { asteroids: 3, snakes: 2, snakeSegments: 10, ufoGap: [20, 30], ufoMissileLife: 3 },
    { asteroids: 3, snakes: 2, snakeSegments: 15, ufoGap: [15, 25], ufoMissileLife: 2 },
    { asteroids: 3, snakes: 2, snakeSegments: 10, ufoGap: [20, 30], ufoMissileLife: 3 },
    { asteroids: 3, snakes: 2, snakeSegments: 15, ufoGap: [15, 25], ufoMissileLife: 3 },
  ] as readonly IDifficultyRow[],
};

export const stepAt = (time: number): number => Math.min(DIFFICULTY.rows.length - 1, Math.floor(time / DIFFICULTY.stepSeconds));

export const difficultyAt = (time: number): IDifficultyRow => DIFFICULTY.rows[stepAt(time)];
