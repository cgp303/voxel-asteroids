export interface IEdgeSpawn {
  x: number;
  y: number;
  /** Heading in sim space, pointing back into the play area. */
  rot: number;
}

/**
 * A point just outside one edge of the play area, heading inward. The edge nearest (avoidX, avoidY) is never chosen,
 * so new objects come in away from the player. `margin` is how far outside the edge the point lies.
 */
export function edgeSpawn(avoidX: number, avoidY: number, w: number, h: number, margin: number, random: () => number): IEdgeSpawn {
  // Distance from the player to each edge: left, right, top, bottom.
  const dist = [avoidX, w - avoidX, avoidY, h - avoidY];
  let nearest = 0;
  for (let i = 1; i < 4; i++) if (dist[i] < dist[nearest]) nearest = i;
  const choices = [0, 1, 2, 3].filter((i) => i !== nearest);
  const edge = choices[Math.min(2, Math.floor(random() * 3))];
  const along = 0.1 + random() * 0.8;
  const tilt = (random() - 0.5) * 1.0;
  switch (edge) {
    case 0: return { x: -margin, y: along * h, rot: tilt };
    case 1: return { x: w + margin, y: along * h, rot: Math.PI + tilt };
    case 2: return { x: along * w, y: -margin, rot: Math.PI / 2 + tilt };
    default: return { x: along * w, y: h + margin, rot: -Math.PI / 2 + tilt };
  }
}
