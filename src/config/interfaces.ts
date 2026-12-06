import type { BufferGeometry, InstancedMesh, Material } from 'three';
import type { VoxelColorPalette } from './types.ts';

export interface IVoxel {
  x: number;
  y: number;
  z: number;
  colorIndex: number;
}

export interface IVoxelBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface IParsedVoxModel {
  size: { x: number; y: number; z: number };
  voxels: Array<{ x: number; y: number; z: number; colorIndex: number }>;
  colors: Array<{ r: number; g: number; b: number; a: number }>;
}

/** A model converted to game space (Y up, nose along +X), with the attach-point marker taken out. */
export interface IGameModel {
  model: IParsedVoxModel;
  /** Marker voxel centre relative to the bounding-box centre of the remaining voxels, in voxel units; null if none. */
  marker: { x: number; y: number; z: number } | null;
}

/**
 * A voxel model flattened for effects: one entry per voxel, positions relative to the model centre
 * (the same origin the instanced mesh uses) and the exact palette colour of that voxel.
 */
export interface IFootprint {
  /** Grid size in cells; one cell is one voxel column (`cell` world units square). */
  cols: number;
  rows: number;
  cell: number;
  /** Grid extent relative to the model centre (x, then z = down the screen), in world units. */
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  /** 1 where a voxel column is solid; index = col + row * cols. */
  data: Uint8Array;
  /** Solid cell centres relative to the model centre, in world units. */
  solidX: Float32Array;
  solidZ: Float32Array;
  solidCount: number;
  /** Distance from the centre to the farthest corner of any solid cell: bounds the shape at any rotation. */
  radius: number;
}

export interface IDerivedValues {
  /** How far the world (terrain, shadows) must extend past the wrap edge on every side. */
  hiddenMargin: number;
  /** Distance between snake segments along the trail. */
  snakeSpacing: number;
  /** Minimum clearance (centre to centre) from the ship's respawn point to the largest hazard. */
  respawnSafeDistance: number;
}

/** Everything the game needs from one .vox model, generated after loading and before the game starts. */
export interface IBuiltAsset {
  key: string;
  model: IParsedVoxModel;
  /** World units per voxel; geometry, footprint, radius, muzzle and dims are all in world units. */
  voxelSize: number;
  /** Greedy-meshed geometry in world units; centred on the bounding box (terrain: origin at the tile corner). */
  geometry: BufferGeometry;
  material: Material;
  /** One shared instanced mesh (capacity = max live x 4 ghosts); null for terrain. */
  instancedMesh: InstancedMesh | null;
  /** Per-voxel positions/colours in voxel units (not scaled), for debris; null for terrain. */
  cloud: IVoxelCloud | null;
  /** Top-down collision footprint; null for terrain. */
  footprint: IFootprint | null;
  /** Bounding radius (world units); 0 for terrain. */
  radius: number;
  /** Bounding-box size in world units. */
  dims: { x: number; y: number; z: number };
  /** Attach point relative to the model centre in world units, or null. `muzzleIsFallback` marks a guessed point. */
  muzzle: { x: number; y: number; z: number } | null;
  muzzleIsFallback: boolean;
}

export interface IVoxelCloud {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
}

/** Raw mesh arrays from a voxel mesher, ready to wrap in a THREE.BufferGeometry. */
export interface IVoxelMeshBuffers {
  positions: Float32Array;
  colors: Float32Array;
  /** null when normals are left for computeVertexNormals(). */
  normals: Float32Array | null;
  indices: Uint32Array;
  /** Number of quads (each is 4 vertices, 2 triangles). */
  quadCount: number;
  /** Extent of all vertex positions; all zero when there are no quads. */
  bounds: IVoxelBounds;
}

export interface IVoxelMeshOptions {
  /** true: merge same-coloured neighbouring faces into larger rectangles (GreedyMesher). */
  greedy: boolean;
  /** true: drop the downward faces on the bottom layer (y = 0). */
  cullBottomFaces: boolean;
}

export interface IGreedyOptions {
  /** Drop the -Y faces of the bottom layer (y = 0). */
  cullBottomFaces: boolean;
  /** Drop every -Y face, for terrain that is only ever seen from above. */
  cullDownFaces?: boolean;
  /** Faces hidden by a neighbouring voxel merge with any colour, so rectangles can grow across them. */
  coverHiddenFaces: boolean;
  /** Treat the space beyond the +/-X and +/-Z borders as solid (tiled chunks). */
  solidLateralBorders: boolean;
  /** Grow each rectangle both along u first and along v first and keep the one covering more faces. */
  tryBothOrientations: boolean;
}

/**
 * Merged faces from GreedyMesher.greedyQuads(). Quad q occupies quads[q * 7 .. q * 7 + 6]:
 * direction, slice, u, v, width, height, cell (VoxelWorld cell value = colorIndex + 1).
 */
export interface IGreedyQuads {
  quads: Int32Array;
  count: number;
}

export interface IVector3Like {
  x: number;
  y: number;
  z: number;
}

export interface IQuaternionLike extends IVector3Like {
  w: number;
}

export interface IGradient2 {
  x: number;
  z: number;
}

/** World-space view of the terrain surface. */
export interface IGroundSampler {
  /** World Y of the terrain surface at world X/Z. */
  getGroundHeight(x: number, z: number): number;
  /** Writes the surface slope at world X/Z into `out` and returns it. */
  getGroundGradient(x: number, z: number, out: IGradient2): IGradient2;
}

/** Debris kinds, each with its own launch and glow profile. */
export type ExplosionKind = 'ship' | 'asteroid';

/** How one kind of explosion launches and lights its debris. Ranges are [min, max]. */
export interface IExplosionProfile {
  /** Outward launch speed away from the model centre (u/s). */
  speed: readonly [number, number];
  /** Extra upward speed added to every particle (u/s). */
  upward: readonly [number, number];
  /** Maximum magnitude of an extra random velocity (u/s). */
  scatter: number;
  /** Fraction of the dying entity's own velocity the debris inherits. */
  inheritVelocity: number;
  /** Spin speed about a random axis fixed in the particle's own frame (rad/s). */
  spin: readonly [number, number];
  /** Debris lifetime including the shrink-out at the end (s). */
  life: readonly [number, number];
  /** Starts as `color * intensity` (above 1 drives the bloom) and cools to the voxel's own colour. */
  glow: { color: readonly [number, number, number]; intensity: number; durationSec: number };
}

export interface IDebrisConfig {
  maxParticles: number;
  /** Downward acceleration (u/s²). */
  gravity: number;
  /** Fraction of velocity lost per second (exponential). */
  airDrag: number;
  /** Share of normal speed kept after an impact. */
  restitution: number;
  /** Share of sliding speed lost in each impact. */
  bounceFriction: number;
  /** Sliding speed decay per second while touching the ground. */
  contactFriction: number;
  /** Spin kept after an impact (multiplier). */
  spinImpactDamping: number;
  /** Spin decay per second while touching the ground. */
  spinContactDamping: number;
  /** Impacts slower than this (u/s) do not bounce. */
  restSpeed: number;
  /** Edge length of one debris cube (world units). */
  particleSize: number;
  /** Time over which debris shrinks away at the end of its life (s). */
  fadeSec: number;
  /** Particles below this world Y are removed. */
  killBelowY: number;
  /** Largest frame step the simulation will take (s). */
  maxStepSec: number;
  profiles: Record<ExplosionKind, IExplosionProfile>;
}

/** Per-particle output a DebrisRenderer draws (first `count` entries). */
export interface IParticleBuffers {
  readonly count: number;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly pz: Float32Array;
  readonly qx: Float32Array;
  readonly qy: Float32Array;
  readonly qz: Float32Array;
  readonly qw: Float32Array;
  readonly size: Float32Array;
  readonly cr: Float32Array;
  readonly cg: Float32Array;
  readonly cb: Float32Array;
}

export type { VoxelColorPalette };
