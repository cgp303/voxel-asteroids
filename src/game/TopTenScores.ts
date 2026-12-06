// Adapted from voxel-games/src/config/data/TopTenScores.ts; modified: local table only (no server fetch or submit, no
// persistence), so it resets on every page load.

export interface IScoreEntry {
  name: string;
  score: number;
}

export const TABLE_SIZE = 10;

const DEFAULTS: readonly IScoreEntry[] = [
  { name: 'ACE', score: 100000 },
  { name: 'TOP', score: 90000 },
  { name: 'PRO', score: 80000 },
  { name: 'VET', score: 70000 },
  { name: 'EXP', score: 60000 },
  { name: 'ADV', score: 50000 },
  { name: 'MID', score: 40000 },
  { name: 'LOW', score: 30000 },
  { name: 'NEW', score: 20000 },
  { name: 'BEG', score: 10000 },
];

/** The local top-ten table. `highlight` is the row index of the newest entry, or -1. */
export class TopTenScores {
  public scores: IScoreEntry[] = DEFAULTS.map((e) => ({ ...e }));
  public highlight = -1;

  /** True when the score would earn a place in the table. */
  public qualifies(score: number): boolean {
    if (score <= 0) return false;
    return this.scores.length < TABLE_SIZE || score > this.scores[this.scores.length - 1].score;
  }

  /** Inserts the score (after any equal ones), keeps the best ten, marks the new row and returns its 0-based index. */
  public insert(name: string, score: number): number {
    let at = this.scores.findIndex((e) => score > e.score);
    if (at < 0) at = this.scores.length;
    this.scores.splice(at, 0, { name, score });
    this.scores.length = Math.min(this.scores.length, TABLE_SIZE);
    this.highlight = at < TABLE_SIZE ? at : -1;
    return this.highlight;
  }

  public clearHighlight(): void {
    this.highlight = -1;
  }
}
