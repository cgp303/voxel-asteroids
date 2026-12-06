import { DIFFICULTY, difficultyAt, stepAt } from './Difficulty.ts';

/** What the director needs from the game. */
export interface IDirectorHooks {
  asteroidMass(): number;
  snakeCount(): number;
  /** A big asteroid, flown in from off stage away from the player. */
  spawnAsteroid(): void;
  spawnSnake(segments: number): void;
  setUfo(gap: readonly [number, number], missileLife: number): void;
}

/** Keeps the field topped up to the current difficulty row, with a delay before each replacement. Three.js free. */
export class Director {
  public time = 0;
  private asteroidWait = 0;
  private snakeWait = 0;
  private lastStep = -1;
  private readonly hooks: IDirectorHooks;
  private readonly random: () => number;

  constructor(hooks: IDirectorHooks, random: () => number = Math.random) {
    this.hooks = hooks;
    this.random = random;
  }

  public get step(): number {
    return stepAt(this.time);
  }

  /** Start of a game: the first asteroid and snake come in at once. */
  public reset(): void {
    this.time = 0;
    this.lastStep = -1;
    this.asteroidWait = 0;
    this.snakeWait = 0;
  }

  public skipStep(): void {
    this.time = (Math.floor(this.time / DIFFICULTY.stepSeconds) + 1) * DIFFICULTY.stepSeconds;
  }

  /** Call every simulation step while playing. */
  public update(dt: number): void {
    this.time += dt;
    const row = difficultyAt(this.time);
    if (this.step !== this.lastStep) {
      this.lastStep = this.step;
      this.hooks.setUfo(row.ufoGap, row.ufoMissileLife);
    }
    const delay = (): number => DIFFICULTY.refillDelay * (1 + this.random());

    if (this.hooks.asteroidMass() < row.asteroids - 1e-6) {
      this.asteroidWait -= dt;
      if (this.asteroidWait <= 0) {
        this.hooks.spawnAsteroid();
        this.asteroidWait = delay();
      }
    } else {
      this.asteroidWait = delay();
    }

    const snakeCount = this.hooks.snakeCount();
    if (snakeCount < row.snakes) {
      this.snakeWait -= dt;
      // The stage always has at least one snake: no refill delay when it is empty.
      if (snakeCount === 0 || this.snakeWait <= 0) {
        this.hooks.spawnSnake(row.snakeSegments);
        this.snakeWait = delay();
      }
    } else {
      this.snakeWait = delay();
    }
  }
}
