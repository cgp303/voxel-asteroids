import { SNAKE } from '../config/constants.ts';
import { angleDelta, wrap } from '../core/wrap.ts';
import { Entity2D } from './Entity2D.ts';

type Random = () => number;

/** Interpolated point on the trail. */
export interface ITrailPoint {
  x: number;
  y: number;
  rot: number;
  scale: number;
}

/**
 * One snake: a head that steers itself and a trail of recorded points. Segment k sits k x spacing behind the head
 * along the trail (distance based, so spacing does not depend on the step rate). Positions are kept unwrapped in the
 * trail and wrapped only when written to the segment entities. Three.js free.
 */
export class Snake {
  /** segs[0] is the head; segs[1..count) are tail segments. */
  public readonly segs: Entity2D[];
  public count: number;
  public readonly spacing: number;

  /** Unwrapped head state; dist is the total distance the head has travelled. */
  public ux = 0;
  public uy = 0;
  public rot = 0;
  public dist = 0;

  private readonly w: number;
  private readonly h: number;
  private readonly random: Random;
  private turnDir = 1;
  private turnLeft = 0;
  private bulgeAge = -1;
  private bulge = 1;

  // Trail ring buffer, oldest at `first`. Distances increase along the buffer.
  private readonly cap: number;
  private readonly tx: Float64Array;
  private readonly ty: Float64Array;
  private readonly tr: Float64Array;
  private readonly ts: Float64Array;
  private readonly td: Float64Array;
  private first = 0;
  private len = 0;

  private readonly scratch: ITrailPoint = { x: 0, y: 0, rot: 0, scale: 1 };
  /** True while the snake is flying in from off stage: nothing wraps and no segment can be hit until all are inside. */
  public entering = false;

  constructor(spacing: number, w: number, h: number, random: Random = Math.random) {
    const maxSegs = SNAKE.tailCount + 1;
    this.spacing = spacing;
    this.w = w;
    this.h = h;
    this.random = random;
    this.count = 0;
    this.segs = [];
    for (let i = 0; i < maxSegs; i++) this.segs.push(new Entity2D());
    this.cap = Math.ceil((maxSegs * spacing) / SNAKE.trailGap) + 8;
    this.tx = new Float64Array(this.cap);
    this.ty = new Float64Array(this.cap);
    this.tr = new Float64Array(this.cap);
    this.ts = new Float64Array(this.cap);
    this.td = new Float64Array(this.cap);
  }

  /** Starts a full-length snake with its body laid out straight behind the head. */
  public start(x: number, y: number, rot: number, tails: number = SNAKE.tailCount, entering = false): void {
    this.entering = entering;
    this.ux = x;
    this.uy = y;
    this.rot = rot;
    this.count = tails + 1;
    const back = this.count * this.spacing;
    this.dist = back;
    this.first = 0;
    this.len = 0;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    for (let d = 0; d < back; d += SNAKE.trailGap) {
      this.record(x - cos * (back - d), y - sin * (back - d), rot, 1, d);
    }
    this.pickTurn();
    this.bulgeAge = -1;
    this.bulge = 1;
    this.place();
  }

  /**
   * Makes a new snake of the segments from `from` to the end of this one and returns it (null if there are none).
   * Segment `from` becomes its head; it continues along its own heading.
   */
  public detachFrom(from: number): Snake | null {
    if (from >= this.count) return null;
    const d = this.dist - from * this.spacing;
    const s = new Snake(this.spacing, this.w, this.h, this.random);
    this.sample(d, s.scratch);
    s.ux = s.scratch.x;
    s.uy = s.scratch.y;
    s.rot = s.scratch.rot;
    s.dist = d;
    s.count = this.count - from;
    for (let i = 0; i < this.len; i++) {
      const k = (this.first + i) % this.cap;
      if (this.td[k] <= d) s.record(this.tx[k], this.ty[k], this.tr[k], this.ts[k], this.td[k]);
    }
    s.pickTurn();
    s.place();
    return s;
  }

  public step(dt: number): void {
    this.turnLeft -= dt;
    if (this.turnLeft <= 0) this.pickTurn();
    this.rot += this.turnDir * SNAKE.turnRate * dt;

    const move = SNAKE.speed * dt;
    this.ux += Math.cos(this.rot) * move;
    this.uy += Math.sin(this.rot) * move;
    this.dist += move;

    // The bulge is a wave that runs down the body faster than the snake moves, so it is not stored in the trail.
    if (this.bulgeAge >= 0) {
      this.bulgeAge += dt;
      const travel = (this.count * this.spacing) / (SNAKE.speed * SNAKE.bulgeSpeedFactor);
      if (this.bulgeAge >= SNAKE.bulgeDuration + travel) this.bulgeAge = -1;
    } else if (this.random() < 1 - Math.exp(-SNAKE.bulgeRate * dt)) {
      this.bulgeAge = 0;
    }

    const last = (this.first + this.len - 1) % this.cap;
    if (this.dist - this.td[last] >= SNAKE.trailGap) this.record(this.ux, this.uy, this.rot, 1, this.dist);
    this.place(true);
  }

  /** Writes the interpolated trail point at distance d (clamped to the recorded range) into out. */
  public sample(d: number, out: ITrailPoint): void {
    const lastIdx = (this.first + this.len - 1) % this.cap;
    if (d >= this.td[lastIdx]) {
      // Between the newest record and the live head.
      const span = this.dist - this.td[lastIdx];
      const t = span > 1e-9 ? Math.min((d - this.td[lastIdx]) / span, 1) : 1;
      out.x = this.tx[lastIdx] + (this.ux - this.tx[lastIdx]) * t;
      out.y = this.ty[lastIdx] + (this.uy - this.ty[lastIdx]) * t;
      out.rot = this.tr[lastIdx] + angleDelta(this.tr[lastIdx], this.rot) * t;
      out.scale = this.ts[lastIdx] + (this.bulge - this.ts[lastIdx]) * t;
      return;
    }
    // Binary search for the last record with distance <= d.
    let lo = 0;
    let hi = this.len - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.td[(this.first + mid) % this.cap] <= d) lo = mid;
      else hi = mid - 1;
    }
    const a = (this.first + lo) % this.cap;
    const b = (this.first + Math.min(lo + 1, this.len - 1)) % this.cap;
    const span = this.td[b] - this.td[a];
    const t = span > 1e-9 ? Math.min(Math.max((d - this.td[a]) / span, 0), 1) : 0;
    out.x = this.tx[a] + (this.tx[b] - this.tx[a]) * t;
    out.y = this.ty[a] + (this.ty[b] - this.ty[a]) * t;
    out.rot = this.tr[a] + angleDelta(this.tr[a], this.tr[b]) * t;
    out.scale = this.ts[a] + (this.ts[b] - this.ts[a]) * t;
  }

  /** Segment 0 is the head, the last one is the tail, everything between is body. */
  public modelOf(k: number): 'head' | 'body' | 'tail' {
    return k === 0 ? 'head' : k === this.count - 1 ? 'tail' : 'body';
  }

  private bulgeAt(k: number): number {
    if (this.bulgeAge < 0) return 1;
    const t = this.bulgeAge - (k * this.spacing) / (SNAKE.speed * SNAKE.bulgeSpeedFactor);
    if (t < 0 || t > SNAKE.bulgeDuration) return 1;
    return 1 + SNAKE.bulgeAmount * Math.sin((Math.PI * t) / SNAKE.bulgeDuration);
  }

  private pickTurn(): void {
    this.turnDir = this.random() > 0.5 ? -1 : 1;
    this.turnLeft = SNAKE.turnDuration[0] + this.random() * (SNAKE.turnDuration[1] - SNAKE.turnDuration[0]);
  }

  private record(x: number, y: number, rot: number, scale: number, d: number): void {
    let k: number;
    if (this.len < this.cap) {
      k = (this.first + this.len) % this.cap;
      this.len++;
    } else {
      k = this.first;
      this.first = (this.first + 1) % this.cap;
    }
    this.tx[k] = x;
    this.ty[k] = y;
    this.tr[k] = rot;
    this.ts[k] = scale;
    this.td[k] = d;
  }

  /** Writes every segment's entity from the head state and the trail. */
  private place(interpolate = false): void {
    const head = this.segs[0];
    const enter = this.entering;
    if (interpolate) head.storePrev();
    head.entering = enter;
    head.x = enter ? this.ux : wrap(this.ux, this.w);
    head.y = enter ? this.uy : wrap(this.uy, this.h);
    head.rot = this.rot;
    head.scale = 1;
    if (!interpolate) head.place(head.x, head.y, head.rot);

    for (let k = 1; k < this.count; k++) {
      const e = this.segs[k];
      this.sample(this.dist - k * this.spacing, this.scratch);
      if (interpolate) e.storePrev();
      e.entering = enter;
      e.x = enter ? this.scratch.x : wrap(this.scratch.x, this.w);
      e.y = enter ? this.scratch.y : wrap(this.scratch.y, this.h);
      e.rot = this.scratch.rot;
      e.scale = this.bulgeAt(k);
      if (!interpolate) e.place(e.x, e.y, e.rot);
    }
    if (enter && this.allInside()) {
      this.entering = false;
      for (let k = 0; k < this.count; k++) {
        const e = this.segs[k];
        e.entering = false;
        e.x = wrap(e.x, this.w);
        e.y = wrap(e.y, this.h);
      }
    }
  }

  private allInside(): boolean {
    const m = this.spacing * 0.5;
    for (let k = 0; k < this.count; k++) {
      const e = this.segs[k];
      if (e.x < m || e.x > this.w - m || e.y < m || e.y > this.h - m) return false;
    }
    return true;
  }
}
