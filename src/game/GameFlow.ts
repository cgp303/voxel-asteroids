import { GAME } from '../config/constants.ts';

export type Phase = 'playing' | 'dying' | 'gameOver' | 'entry' | 'highScores' | 'scoreTable' | 'title';

/**
 * Lives, score and which page is showing. Pure logic: the app reacts to `phase` changes.
 * playing -> dying (last ship's debris settling) -> gameOver -> entry (only if the score qualifies) -> highScores -> scoreTable -> title
 * and round again until a new game starts.
 */
export class GameFlow {
  public phase: Phase = 'playing';
  public lives: number = GAME.lives;
  public score = 0;
  /** Seconds spent in the current phase. */
  public timer = 0;
  /** Set by the app; asked when the game over sequence ends. */
  public qualifies: (score: number) => boolean = () => false;

  /** The player ship was destroyed. */
  public shipKilled(): void {
    if (this.phase !== 'playing') return;
    this.lives = Math.max(0, this.lives - 1);
    if (this.lives === 0) this.enter('dying');
  }

  /** Call when the player has entered their name. */
  public nameEntered(): void {
    if (this.phase === 'entry') this.enter('highScores');
  }

  /** True when the player may start over (only on the high score / score table pages). */
  public get canStart(): boolean {
    return this.phase === 'highScores' || this.phase === 'scoreTable' || this.phase === 'title';
  }

  /** The non-game sequence's first page, shown when the app starts. */
  public showTitle(): void {
    this.lives = 0;
    this.enter('title');
  }

  public startNewGame(): void {
    this.lives = GAME.lives;
    this.score = 0;
    this.enter('playing');
  }

  /** Returns true when the phase changed. */
  public update(dt: number): boolean {
    this.timer += dt;
    const before = this.phase;
    switch (this.phase) {
      case 'dying':
        if (this.timer >= GAME.explosionWait) this.enter('gameOver');
        break;
      case 'gameOver':
        if (this.timer >= GAME.gameOverFly + GAME.gameOverHold + GAME.gameOverAfter) {
          this.enter(this.qualifies(this.score) ? 'entry' : 'highScores');
        }
        break;
      case 'highScores':
        if (this.timer >= GAME.pageSeconds) this.enter('scoreTable');
        break;
      case 'scoreTable':
        if (this.timer >= GAME.pageSeconds) this.enter('title');
        break;
      case 'title':
        if (this.timer >= GAME.titleSeconds) this.enter('highScores');
        break;
      default:
        break;
    }
    return this.phase !== before;
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.timer = 0;
  }
}
