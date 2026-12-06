/** Piecewise-linear lookup over (t, value) points sorted by t. Clamps outside the range. */
export function sampleCurve(points: ReadonlyArray<readonly [number, number]>, t: number): number {
  const last = points.length - 1;
  if (t <= points[0][0]) return points[0][1];
  if (t >= points[last][0]) return points[last][1];
  let i = 1;
  while (points[i][0] < t) i++;
  const [t0, v0] = points[i - 1];
  const [t1, v1] = points[i];
  return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
}
