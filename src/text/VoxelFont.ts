// Adapted from voxel-games/src/systems/text/VoxelFont.ts and VoxelText.ts; modified: glyphs lie flat on the play plane
// (letter top towards -z, so they read correctly from the top-down camera) and are built from one merged box mesh each.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GAME, VOXEL_SIZE } from '../config/constants.ts';
import type { IVoxelCloud } from '../config/interfaces.ts';
import { VoxParser } from '../voxel/VoxParser.ts';

/** Every glyph is this many cells tall. */
export const GLYPH_ROWS = 10;
const GAP_CELLS = 1;
const SPACE_CELLS = 4;
const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789.:';

/** g.vox is empty in the supplied font, so G is drawn from this bitmap (top row first). */
const FALLBACK: Record<string, string[]> = {
  g: ['######', '######', '##....', '##....', '##.###', '##.###', '##..##', '##..##', '######', '######'],
};

interface IGlyph {
  width: number;
  /** Cells as column and row, row 0 at the bottom. */
  cells: Array<{ x: number; r: number }>;
}

function fileName(ch: string): string {
  return ch === '.' ? 'period' : ch === ':' ? 'colon' : ch;
}

export type TextAlign = 'left' | 'center' | 'right';

/** Loads the voxel font and builds meshes, debris clouds and measurements from it. */
export class VoxelFont {
  public readonly green: THREE.MeshStandardMaterial;
  public readonly magenta: THREE.MeshStandardMaterial;
  public readonly red: THREE.MeshStandardMaterial;
  private readonly glyphs = new Map<string, IGlyph>();
  private readonly geometries = new Map<string, THREE.BufferGeometry>();

  constructor() {
    const make = (color: number): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.0, transparent: true, roughness: 0.5, metalness: 0.0 });
    this.green = make(GAME.colorGreen);
    this.magenta = make(GAME.colorMagenta);
    this.red = make(GAME.colorTitle);
  }

  public async load(): Promise<void> {
    await Promise.all(
      [...CHARS].map(async (ch) => {
        const parsed = await VoxParser.loadVoxFile(`assets/vox/font/${fileName(ch)}.vox`);
        let cells = parsed.voxels.map((v) => ({ x: v.x, r: v.z }));
        if (cells.length === 0 && FALLBACK[ch]) {
          cells = [];
          FALLBACK[ch].forEach((row, i) => {
            for (let x = 0; x < row.length; x++) if (row[x] === '#') cells.push({ x, r: GLYPH_ROWS - 1 - i });
          });
        }
        if (cells.length === 0) throw new Error(`font glyph "${ch}" has no voxels`);
        this.glyphs.set(ch, { width: Math.max(...cells.map((c) => c.x)) + 1, cells });
      }),
    );
  }

  /** Glyph width in cells; spaces and unknown characters are blank. */
  public cellsWide(ch: string): number {
    return this.glyphs.get(ch.toLowerCase())?.width ?? SPACE_CELLS;
  }

  public measure(text: string, unit: number): number {
    let cells = 0;
    for (const ch of text) cells += this.cellsWide(ch) + GAP_CELLS;
    return Math.max(0, cells - GAP_CELLS) * unit;
  }

  public hasGlyph(ch: string): boolean {
    return this.glyphs.has(ch.toLowerCase());
  }

  /** One character as a mesh centred on its own origin. Returns null for blanks. */
  public makeChar(ch: string, unit: number, material: THREE.Material): THREE.Mesh | null {
    const lower = ch.toLowerCase();
    const glyph = this.glyphs.get(lower);
    if (!glyph) return null;
    const key = `${lower}@${unit}`;
    let geometry = this.geometries.get(key);
    if (!geometry) {
      const rows = new Map<number, number[]>();
      for (const c of glyph.cells) (rows.get(c.r) ?? rows.set(c.r, []).get(c.r)!).push(c.x);
      const boxes: THREE.BufferGeometry[] = [];
      for (const [r, xs] of rows) {
        xs.sort((a, b) => a - b);
        let start = xs[0];
        for (let i = 0; i < xs.length; i++) {
          if (i === xs.length - 1 || xs[i + 1] !== xs[i] + 1) {
            const len = xs[i] - start + 1;
            const box = new THREE.BoxGeometry(len * unit, unit, unit);
            box.translate((start + len / 2 - glyph.width / 2) * unit, 0, -(r + 0.5 - GLYPH_ROWS / 2) * unit);
            boxes.push(box);
            if (i < xs.length - 1) start = xs[i + 1];
          }
        }
      }
      geometry = mergeGeometries(boxes)!;
      boxes.forEach((b) => b.dispose());
      this.geometries.set(key, geometry);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Debris for a character drawn at `scale` (cell = scale voxels): every cell becomes scale x scale particles so the
   * pieces are the explosion's normal size. Positions are in voxel units, as Explosions expects.
   */
  public makeCloud(ch: string, scale: number, color: number): IVoxelCloud {
    const glyph = this.glyphs.get(ch.toLowerCase())!;
    const n = glyph.cells.length * scale * scale;
    const x = new Float32Array(n);
    const y = new Float32Array(n);
    const z = new Float32Array(n);
    const col = new THREE.Color(color);
    let k = 0;
    for (const c of glyph.cells) {
      for (let i = 0; i < scale; i++) {
        for (let j = 0; j < scale; j++) {
          x[k] = (c.x - glyph.width / 2) * scale + i + 0.5;
          z[k] = -((c.r - GLYPH_ROWS / 2) * scale + j + 0.5);
          k++;
        }
      }
    }
    return { count: n, x, y, z, r: new Float32Array(n).fill(col.r), g: new Float32Array(n).fill(col.g), b: new Float32Array(n).fill(col.b) };
  }

  /** Sets the opacity of the text materials (used to fade pages in). */
  public setOpacity(alpha: number): void {
    this.green.opacity = alpha;
    this.magenta.opacity = alpha;
    this.red.opacity = alpha;
  }

  /** Builds a line of text. The group origin is the alignment anchor, vertically centred. */
  public makeText(text: string, unit: number, material: THREE.Material, align: TextAlign = 'left'): THREE.Group {
    const group = new THREE.Group();
    const total = this.measure(text, unit);
    let x = align === 'left' ? 0 : align === 'center' ? -total / 2 : -total;
    for (const ch of text) {
      const w = this.cellsWide(ch) * unit;
      const mesh = this.makeChar(ch, unit, material);
      if (mesh) {
        mesh.position.x = x + w / 2;
        group.add(mesh);
      }
      x += w + GAP_CELLS * unit;
    }
    return group;
  }
}

/** World units per cell for a text drawn at VOXEL_SIZE-multiple scale. */
export function cellSize(scale: number): number {
  return scale * VOXEL_SIZE;
}
