/**
 * Terrain colour schemes. To add one, append an entry to `TERRAIN_PALETTES`; the debug panel lists them all and
 * `DEFAULT_PALETTE` picks the one used at start-up.
 */
export interface ITerrainPalette {
  readonly name: string;
  /** Colours blended across t = 0..1 for the logo bands (0xRRGGBB). */
  readonly stops: readonly number[];
  /** Where on `stops` the centre bar's lines sit: `start + slope * across`, across = 0 at a bar's centre line, 1 at its edge. */
  readonly centre: { readonly start: number; readonly slope: number };
  /** The same for the two outer bars. */
  readonly outer: { readonly start: number; readonly slope: number };
  /** Floor between lines. */
  readonly gap: number;
  /** Colour of the outside lines next to the logo, blending to `greyFar` at the play-area edge. */
  readonly greyNear: number;
  readonly greyFar: number;
}

const STRIPES = [0xf5a623, 0xe8833a, 0xd4524a, 0xe8833a, 0xf5a623];

export const TERRAIN_PALETTES: readonly ITerrainPalette[] = [
  {
    name: 'sunset',
    stops: STRIPES,
    centre: { start: 0.5, slope: -0.2 },
    outer: { start: 0.3, slope: -0.3 },
    gap: 0x141414,
    greyNear: 0x000000,
    greyFar: 0x808080,
  },
  {
    name: 'ice',
    stops: [0x00e5ff, 0x1e90ff, 0x2040d0, 0x1e90ff, 0x00e5ff],
    centre: { start: 0.5, slope: -0.2 },
    outer: { start: 0.3, slope: -0.3 },
    gap: 0x0a0a14,
    greyNear: 0x101010,
    greyFar: 0x405070,
  },
  {
    name: 'mono',
    stops: [0x404040, 0x808080],
    centre: { start: 1, slope: -1 },
    outer: { start: 1, slope: -1 },
    gap: 0x141414,
    greyNear: 0x101010,
    greyFar: 0x808080,
  },
];

export const DEFAULT_PALETTE = TERRAIN_PALETTES[1].name;

export function findPalette(name: string): ITerrainPalette {
  return TERRAIN_PALETTES.find((p) => p.name === name) ?? TERRAIN_PALETTES[0];
}
