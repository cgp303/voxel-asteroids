import { SNAKE } from '../config/constants.ts';
import { wrapDelta } from '../core/wrap.ts';
import { edgeSpawn } from '../core/edgeSpawn.ts';
import { Snake } from '../entities/Snake.ts';

type Random = () => number;

export interface ISnakeHit {
  part: 'head' | 'tail';
  /** Which model the segment used: head, arrow-shaped body or the last tail segment. */
  model: 'head' | 'body' | 'tail';
  x: number;
  y: number;
  rot: number;
  points: number;
}

/** A tail segment freed by a head hit; Step 12 turns these into arrows. */
export interface IReleasedTail {
  x: number;
  y: number;
  rot: number;
}

/** All snakes: spawning, stepping and the effect of a hit on a segment. Three.js free. */
export class SnakeSystem {
  public readonly snakes: Snake[] = [];
  /** Tails freed by the most recent head hit (cleared at the start of every hit). */
  public readonly released: IReleasedTail[] = [];
  private readonly spacing: number;
  private readonly w: number;
  private readonly h: number;
  private readonly random: Random;

  constructor(spacing: number, w: number, h: number, random: Random = Math.random) {
    this.spacing = spacing;
    this.w = w;
    this.h = h;
    this.random = random;
  }

  public get segmentCount(): number {
    let n = 0;
    for (const s of this.snakes) n += s.count;
    return n;
  }

  public spawn(x: number, y: number, rot: number = this.random() * Math.PI * 2): Snake {
    const s = new Snake(this.spacing, this.w, this.h, this.random);
    s.start(x, y, rot);
    this.snakes.push(s);
    return s;
  }

  /** Spawns a snake at least avoidDist from (avoidX, avoidY), measured across the wrap. */
  public spawnAway(avoidX: number, avoidY: number, avoidDist: number): Snake {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 50; tries++) {
      x = this.random() * this.w;
      y = this.random() * this.h;
      const dx = Math.min(Math.abs(x - avoidX), this.w - Math.abs(x - avoidX));
      const dy = Math.min(Math.abs(y - avoidY), this.h - Math.abs(y - avoidY));
      if (dx * dx + dy * dy >= avoidDist * avoidDist) break;
    }
    return this.spawn(x, y);
  }

  /**
   * Brings a snake with `segments` body segments (plus head and tail) in from off stage, away from (avoidX, avoidY).
   * Nothing wraps and it cannot be hit until every segment is inside.
   */
  public spawnEntering(avoidX: number, avoidY: number, segments: number): Snake {
    const p = edgeSpawn(avoidX, avoidY, this.w, this.h, this.spacing, this.random);
    const s = new Snake(this.spacing, this.w, this.h, this.random);
    s.start(p.x, p.y, p.rot, segments + 1, true);
    this.snakes.push(s);
    return s;
  }

  /** True if any snake segment's centre is within dist of (x, y), measured across the wrap. */
  public anyWithin(x: number, y: number, dist: number): boolean {
    const d2 = dist * dist;
    for (const s of this.snakes) {
      for (let k = 0; k < s.count; k++) {
        const dx = wrapDelta(x, s.segs[k].x, this.w);
        const dy = wrapDelta(y, s.segs[k].y, this.h);
        if (dx * dx + dy * dy < d2) return true;
      }
    }
    return false;
  }

  public clear(): void {
    this.snakes.length = 0;
    this.released.length = 0;
  }

  public step(dt: number): void {
    for (const s of this.snakes) s.step(dt);
  }

  /**
   * Applies a hit to segment `seg` of snakes[snakeIndex]. A tail: the segments behind it become a new snake with its
   * own head, and the front part keeps going. The head: the whole snake is removed and its tails are listed in
   * `released`.
   */
  public hit(snakeIndex: number, seg: number): ISnakeHit {
    const snake = this.snakes[snakeIndex];
    const e = snake.segs[seg];
    const result: ISnakeHit = {
      part: seg === 0 ? 'head' : 'tail',
      model: snake.modelOf(seg),
      x: e.x,
      y: e.y,
      rot: e.rot,
      points: seg === 0 ? SNAKE.points.head : SNAKE.points.tail,
    };
    this.released.length = 0;
    if (seg === 0) {
      for (let k = 1; k < snake.count; k++) {
        const t = snake.segs[k];
        this.released.push({ x: t.x, y: t.y, rot: t.rot });
      }
      this.snakes.splice(snakeIndex, 1);
    } else {
      const rest = snake.detachFrom(seg + 1);
      snake.count = seg;
      if (rest) this.snakes.push(rest);
    }
    return result;
  }
}
