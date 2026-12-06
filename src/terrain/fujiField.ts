import type { IGradient2, IGroundSampler } from '../config/interfaces.ts';
import type { ITerrainPalette } from './palettes.ts';

/** Terrain data: one column per cell, `heights` in voxels, `colors` as 0xRRGGBB. Pure, so it can be unit tested. */
export interface IFujiTerrainData {
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  readonly originX: number;
  readonly originZ: number;
  readonly heights: Uint8Array;
  readonly colors: Uint32Array;
}

export interface IFujiTerrainConfig {
  /** Play area size in world units. */
  readonly width: number;
  readonly height: number;
  /** Cell (voxel) size in world units. */
  readonly cell: number;
  /** Extra terrain beyond the play area on every side, in world units. */
  readonly margin: number;
  /** Half height of the logo (centre bar runs -halfHeight..+halfHeight from the play-area centre). */
  readonly halfHeight: number;
  /** Distance from the centre line to the outer bar's centre line. */
  readonly outerOffset: number;
  /** Radius of the outer bars' curve into their feet. */
  readonly curveRadius: number;
  readonly footLength: number;
  /** Half width of a black band, in world units. */
  readonly bandHalfWidth: number;
  /** Width of one sub-band and of the gap between sub-bands, in cells. */
  readonly bandCells: number;
  /** Height of the bands in voxels; gaps sit at `minHeight`. */
  readonly bandHeight: number;
  readonly minHeight: number;
}

export const FUJI_DEFAULTS: Omit<IFujiTerrainConfig, 'width' | 'height' | 'cell'> = {
  margin: 60,
  halfHeight: 260,
  outerOffset: 95,
  curveRadius: 200,
  footLength: 50,
  bandHalfWidth: 35,
  bandCells: 2,
  bandHeight: 3,
  minHeight: 1,
};

function lerpHex(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return (r << 16) | (g << 8) | bl;
}

/** Colour along the palette's stops, t in 0..1. */
function stopColor(stops: readonly number[], t: number): number {
  const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  return lerpHex(stops[i], stops[i + 1], x - i);
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

interface INearest {
  d: number;
  /** Distance along the nearest centre line. */
  s: number;
  /** 0 = centre bar, 1 = outer bars. */
  bar: number;
}

function segment(px: number, py: number, ax: number, ay: number, bx: number, by: number): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.min(Math.max(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0), 1);
  return [Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), t * Math.hypot(dx, dy)];
}

/** Distance from (u, v) (offset from the logo centre, v down) to the logo's centre lines. */
function nearest(u: number, v: number, c: IFujiTerrainConfig, out: INearest): INearest {
  const au = Math.abs(u);
  const H = c.halfHeight;
  const [dc, sc] = segment(au, v, 0, -H, 0, H);
  out.d = dc;
  out.s = sc;
  out.bar = 0;

  const x0 = c.outerOffset;
  const R = c.curveRadius;
  const cy = H - R;
  const cx = x0 + R;
  const straight = cy + H;
  const arc = (R * Math.PI) / 2;

  const [da, sa] = segment(au, v, x0, -H, x0, cy);
  if (da < out.d) { out.d = da; out.s = sa; out.bar = 1; }
  const [df, sf] = segment(au, v, cx, H, cx + c.footLength, H);
  if (df < out.d) { out.d = df; out.s = straight + arc + sf; out.bar = 1; }

  const dx = au - cx;
  const dy = v - cy;
  if (dx <= 0 && dy >= 0) {
    const dist = Math.abs(Math.hypot(dx, dy) - R);
    if (dist < out.d) {
      const theta = Math.atan2(dy, -dx); // 0 at the straight end, pi/2 at the foot
      out.d = dist;
      out.s = straight + R * theta;
      out.bar = 1;
    }
  }
  return out;
}

/**
 * One large Fuji-style logo of flat lines. Every line is `bandCells` wide with an equal gap, following offset curves
 * of the logo's centre lines: the first few are coloured from the palette, the rest are grey (`greyNear` next to the
 * logo to `greyFar` at the edge).
 */
export function generateFujiTerrain(config: IFujiTerrainConfig, colours: ITerrainPalette): IFujiTerrainData {
  const { cell, width, height, margin } = config;
  const cols = Math.ceil((width + margin * 2) / cell);
  const rows = Math.ceil((height + margin * 2) / cell);
  const originX = -margin;
  const originZ = -margin;
  const count = cols * rows;
  const heights = new Uint8Array(count);
  const colors = new Uint32Array(count);

  const bandW = config.bandCells * cell;
  const period = bandW * 2;
  const shapeLines = Math.ceil(config.bandHalfWidth / period);
  const cx = width / 2;
  const cz = height / 2;
  const near: INearest = { d: 0, s: 0, bar: 0 };

  // Pass 1: exact distance to the logo's centre lines (unit gradient, so every line has the same width and gap).
  const dist = new Float32Array(count);
  const bars = new Uint8Array(count);
  let maxLine = shapeLines + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const u = originX + (i + 0.5) * cell - cx;
      const v = originZ + (j + 0.5) * cell - cz;
      nearest(u, v, config, near);
      const k = i + j * cols;
      dist[k] = near.d;
      bars[k] = near.bar;
      if (Math.abs(u) <= width / 2 && Math.abs(v) <= height / 2) maxLine = Math.max(maxLine, Math.round(near.d / period));
    }
  }

  // Pass 2: lines every `period`; the first `shapeLines` are the logo, the rest are grey and darken towards it.
  for (let k = 0; k < count; k++) {
    const d = dist[k];
    const line = Math.round(d / period);
    if (Math.abs(d - line * period) > bandW / 2 || (line >= shapeLines && (line - shapeLines) % 2 === 1)) {
      heights[k] = config.minHeight;
      colors[k] = colours.gap;
      continue;
    }
    heights[k] = config.bandHeight;
    if (line < shapeLines) {
      const across = Math.min(d / config.bandHalfWidth, 1);
      const p = bars[k] === 0 ? colours.centre : colours.outer;
      colors[k] = stopColor(colours.stops, p.start + p.slope * across);
    } else {
      const lum = smoothstep(0, 1, (line - shapeLines + 1) / (maxLine - shapeLines + 1));
      colors[k] = lerpHex(colours.greyNear, colours.greyFar, lum);
    }
  }
  return { cell, cols, rows, originX, originZ, heights, colors };
}

/** Ground height and slope from the terrain's heights (used by explosion debris). */
export class FujiGround implements IGroundSampler {
  private readonly data: IFujiTerrainData;

  constructor(data: IFujiTerrainData) {
    this.data = data;
  }

  private at(ci: number, cj: number): number {
    const d = this.data;
    const i = Math.min(Math.max(ci, 0), d.cols - 1);
    const j = Math.min(Math.max(cj, 0), d.rows - 1);
    return d.heights[i + j * d.cols] * d.cell;
  }

  public getGroundHeight(x: number, z: number): number {
    const d = this.data;
    return this.at(Math.floor((x - d.originX) / d.cell), Math.floor((z - d.originZ) / d.cell));
  }

  public getGroundGradient(x: number, z: number, out: IGradient2): IGradient2 {
    const d = this.data;
    const i = Math.floor((x - d.originX) / d.cell);
    const j = Math.floor((z - d.originZ) / d.cell);
    out.x = (this.at(i + 1, j) - this.at(i - 1, j)) / (2 * d.cell);
    out.z = (this.at(i, j + 1) - this.at(i, j - 1)) / (2 * d.cell);
    return out;
  }
}
