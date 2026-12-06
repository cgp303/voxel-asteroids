// Adapted from voxel-games/src/systems/text/formatScore.ts and leaderRow.ts.

/** Zero-padded to exactly `digits` characters; clamped so it never grows wider. */
export function formatScore(score: number, digits: number): string {
  const max = 10 ** digits - 1;
  return String(Math.min(Math.max(0, Math.floor(score)), max)).padStart(digits, '0');
}

/** How many leader dots fit in `available` width (each dot takes `dotWidth`), never fewer than `min`. */
export function dotCount(available: number, dotWidth: number, min = 3): number {
  return Math.max(min, Math.floor(available / dotWidth));
}
