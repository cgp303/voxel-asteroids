import type { IDebrisConfig, IVoxelMeshOptions } from './interfaces.ts';

/** Fixed-size play area in world units. Independent of screen resolution. */
export const WORLD = {
  width: 1024,
  height: 768,
} as const;

/** The visible play window is a fixed-aspect rectangle centred in the browser; it must match the world's aspect. */
export const VIEW = {
  aspectW: WORLD.width,
  aspectH: WORLD.height,
} as const;

/** Fixed-timestep simulation settings. */
export const TIMING = {
  /** Simulation step in seconds (120 Hz). */
  step: 1 / 120,
  /** Longest frame time fed to the accumulator, in seconds. */
  maxFrame: 0.1,
} as const;

/** Voxel mesh generation options (see VoxelGeometry). */
export const VOXEL_MESH = {
  /** true: write each face's normal while building the mesh; false: computeVertexNormals() afterwards. */
  flatFaceNormals: true,
} as const;

export const DEFAULT_VOXEL_MESH_OPTIONS: IVoxelMeshOptions = {
  greedy: true,
  cullBottomFaces: false,
};

/** World units per voxel; uniform across every model. */
export const VOXEL_SIZE = 2.5;

/** Tuning for values derived from the models (see assets/derive.ts). */
export const DERIVED = {
  /** Extra margin for how far a shadow lands from its caster. */
  shadowOffset: 25,
  /** Extra margin for the perspective camera showing slightly different sides near the edges. */
  perspectiveSlack: 40,
  /** Snake segment spacing as a fraction of the tail model's length (2D: 24 / 27.5). */
  snakeSpacingFactor: 0.87,
  /** Gap kept between the respawning ship and the nearest hazard's edge. */
  respawnClearance: 60,
} as const;

/** Palette index (as shown in MagicaVoxel, 1-255) reserved for attach-point markers such as the ship's muzzle. */
export const MARKER_COLOR_INDEX = 255;

/** Cap on the renderer pixel ratio (the canvas is window-sized). */
export const MAX_PIXEL_RATIO = 1.5;

/** Height of the play plane above the ground: ships, asteroids etc. hover here. Ground top is y = 0. */
export const PLAY_HEIGHT = 20;

/** Model-centre heights per layer (models are up to 12.5 u tall): snake parts lowest, asteroids above, the player on top. */
export const LAYER = {
  snake: 24,
  asteroid: 32,
  ship: 38,
  ufo: 46,
} as const;

/**
 * Cameras. Top-down: `fov` is the vertical field of view across the visible play window (the hole); the real camera
 * fov is larger because the canvas is window-sized, and `tilt` is degrees from straight down. Angled (the default,
 * Tab switches): the same fov scaling, looking at the play centre shifted by `panZ` from `distance` away at `tilt`
 * degrees from straight down, with the whole window showing terrain (no overlay hole).
 */
export const CAMERA = {
  fov: 60,
  near: 10,
  far: 12000,
  tilt: 0,
  /** Ground drawn beyond the play area so the angled view is filled. */
  terrainMargin: 0,
  angled: { fov: 60, distance: 800, tilt: 25, panZ: 150 },
} as const;

export const LIGHT = {
  /** Direction towards the sun. The x/z lean sets how far shadows fall from their casters. */
  direction: [-0.35, 1, 0.25],
  sunIntensity: 2.0,
  ambientIntensity: 0.6,
  shadowMapSize: 1024,
  shadowBias: -0.0005,
  shadowNormalBias: 0.4,
} as const;

export const BACKGROUND_COLOR = 0x0a0a0a;

/** Asteroid sizes, converted from the 2D per-frame values (see PLAN.md §4). */
export const ASTEROID = {
  /** Index 0 = big, 1 = medium, 2 = small. */
  speed: [42, 54, 90],
  /** rad/s, direction chosen at random per asteroid. */
  spin: [0.6, 0.9, 1.2],
  /** Number of pieces an asteroid of this size splits into (small ones just vanish). */
  splitInto: [4, 4, 0],
  /** Pool capacities: worst case is every big asteroid fully split. Must not exceed the manifest maxLive. */
  capacity: [8, 32, 128],
  /** Initial big asteroids placed by the debug field reset. */
  startCount: 4,
} as const;

/** Hitbox scale for snake parts (applied on top of their bulge scale). */
export const HITBOX = {
  ship: 0.85,
  asteroid: 1,
  snake: 1,
} as const;

/** Snake, converted from the 2D per-frame values (see PLAN.md §4). */
export const SNAKE = {
  speed: 120,
  /** rad/s while turning; direction (left or right) and duration are random. */
  turnRate: 1.2,
  turnDuration: [10 / 60, 50 / 60],
  /** Tail segments behind the head. */
  tailCount: 30,
  /** Bulge: travels down the body as stored scale. Duration (s), start rate (per s), extra scale at the peak. */
  bulgeDuration: 0.5,
  bulgeSpeedFactor: 3,
  bulgeRate: 0.18,
  bulgeAmount: 0.65,
  /** Distance between recorded trail points (units). */
  trailGap: 1,
  points: { head: 5000, tail: 100, arrow: 250 },
} as const;

/** Score per asteroid size (big, medium, small): smaller is worth more, as in the 2D game. */
export const ASTEROID_POINTS = [50, 500, 1000] as const;

/** Player rockets, converted from the 2D per-frame values (see PLAN.md §4). */
export const ROCKET = {
  /** u/s, independent of the ship's own velocity. */
  speed: 300,
  /** seconds (50 frames) */
  lifespan: 90 / 60,
  /** seconds between shots while fire is held (10 frames) */
  cooldown: 10 / 30,
  /** Scale over normalised age as (t, scale) points, from the 2D alpha table: pop in, hold, fade out. */
  fade: [
    [0, 0],
    [0.02, 0],
    [0.04, 0.2],
    [0.06, 0.5],
    [0.08, 1],
    [0.78, 1],
    [0.96, 0.2],
    [1, 0],
  ],
} as const;

/** Game flow, HUD and screens. Times in seconds. */
export const GAME = {
  lives: 3,
  scoreDigits: 10,
  /** After the last ship is destroyed, wait for its debris to settle before GAME OVER. */
  explosionWait: 2.5,
  /** GAME OVER letters fly in, hold in place, explode, and the debris settles before the next page. */
  gameOverFly: 2.5,
  gameOverHold: 3,
  gameOverAfter: 2.5,
  /** Each of the high score and score table pages. */
  pageSeconds: 5,
  /** Pages fade in over this long... */
  fadeSeconds: 0.5,
  /** ...and fade out over the last this-long before the next page. */
  fadeOutSeconds: 0.3,
  nameLength: 3,
  /** Pause after the third letter before moving on. */
  entryPause: 1,
  /** Text sits above the play plane. */
  textHeight: LAYER.asteroid + 6,
  /** The title is assembled from cubes this many units above the play area, over this long. */
  titleSeconds: 30,
  titleAssemble: 8,
  titleDropHeight: [300, 700],
  colorGreen: 0x33ff55,
  colorMagenta: 0xff33ff,
  colorTitle: 0xff2222,
} as const;

/** Visual effects: selective bloom over meshes on `layer` (rockets, hot debris). */
export const FX = {
  layer: 1,
  rocketEmissiveIntensity: 0.6,
  bloom: { strength: 1, radius: 0.25, threshold: 0, resolutionScale: 0.5 },
} as const;

/** Ship death and respawn. */
export const RESPAWN = {
  /** Seconds after the hit before the ship may reappear (and the debris has mostly settled). */
  delay: 2,
  /** The ship respawns within +/- this many units of the play area centre, as close to it as is free. */
  area: 200,
  /** Grid step used to look for a free point inside the area. */
  searchStep: 20,
} as const;

/**
 * Explosion debris: a destroyed model breaks into one cube per voxel that flies out, tumbles, falls and bounces
 * off the terrain. Values are the voxel-games ones (1 u/voxel) scaled by VOXEL_SIZE.
 */
export const EXPLOSION: IDebrisConfig = {
  maxParticles: 4000,
  gravity: 200,
  airDrag: 0.25,
  restitution: 0.45,
  bounceFriction: 0.2,
  contactFriction: 3,
  spinImpactDamping: 0.65,
  spinContactDamping: 2.5,
  restSpeed: 10,
  particleSize: VOXEL_SIZE,
  fadeSec: 0.1,
  killBelowY: -150,
  maxStepSec: 1 / 20,
  profiles: {
    ship: {
      speed: [50, 130],
      upward: [25, 75],
      scatter: 20,
      inheritVelocity: 0.5,
      spin: [4, 18],
      life: [1, 2.5],
      glow: { color: [0.6, 0.85, 1], intensity: 3, durationSec: 1.3 },
    },
    asteroid: {
      speed: [35, 95],
      upward: [30, 90],
      scatter: 15,
      inheritVelocity: 0.5,
      spin: [4, 16],
      life: [0.7, 1.6],
      glow: { color: [1, 0.85, 0.55], intensity: 3, durationSec: 1 },
    },
  },
};

/** Player ship, converted from the 2D per-frame values (see PLAN.md §4). Speeds in units/s. */
export const SHIP = {
  /** rad/s */
  turnRate: 6,
  /** u/s² */
  thrust: 1800,
  maxSpeed: 600,
  /** Per-60th-of-a-second multiplier applied while not thrusting. */
  drag: 0.975,
  /** Below this speed (u/s) with no thrust the ship stops dead. */
  stopSpeed: 12,
  /** Visual only: peak bank angle (rad) and how quickly it follows the turn input (1/s). */
  maxBank: 0.5,
  bankRate: 10,
  /** Visual only: hover bob amplitude (units) and speed (rad/s). */
  bobAmplitude: 0.8,
  bobSpeed: 2.5,
} as const;


/** The UFO: one at a time, flying in from off stage, zig-zagging, shooting, then leaving. Speeds in u/s, times in s. */
export const UFO = {
  /** How often one appears: a random wait in this range (s), counted from when the last one has gone. Settable at run time. */
  spawnInterval: [20, 40],
  speed: 130,
  /** How quickly the velocity follows the wanted one (1/s). */
  agility: 2.5,
  /** Zig-zag heading offset from the travel direction (rad), and how long each leg lasts (s). */
  zigAngle: 0.9,
  zigDuration: [0.8, 1.8],
  /** Time spent on stage before leaving (s). */
  stay: [12, 18],
  /** Asteroid avoidance: starts this far beyond the touching distance (u), with this push (u/s^2). */
  avoidRange: 90,
  avoidAccel: 1200,
  /** Keeps clear of the top and bottom edges. */
  edgeMargin: 70,
  /** Render only: spin about the vertical axis (rad/s). It never touches the velocity. */
  spinRate: 4,
  points: 1000,
  missile: { speed: 220, lifespan: 2.2, capacity: 24, spin: 14 },
  /** Shots at targets in range: checked this often (s), each type with its own chance per check. */
  range: 380,
  checkInterval: 0.4,
  arrowChance: 0.3,
  asteroidChance: 0.2,
  targetError: 0.1,
  /** Shots towards the player: random wait (s) and aim error (rad, either way). */
  playerInterval: [1.6, 3.2],
  playerError: 0.5,
  /** Shortest gap between any two shots (s). */
  cooldown: 0.35,
} as const;

/** Freed tail segments that flock and hunt the ship. Speeds in units/s, forces in units/s^2, distances squared in units^2. */
export const ARROW = {
  capacity: 200,
  maxSpeed: 200,
  maxForce: 900,
  /** Velocity multiplier per 1/60 s. */
  drag: 0.985,
  minSpeed: 80,
  alignWeight: 1.2,
  cohereWeight: 1.2,
  separateWeight: 2,
  avoidWeight: 1.8,
  /** Steering sign and strength: away from asteroids, towards the ship. */
  repel: -2.0,
  attract: 0.7,
  alignRadiusSq: 6400,
  cohereRadiusSq: 6400,
  separateRadiusSq: 1600,
  avoidExtraSq: 7000,
  huntExtraSq: 20000,
} as const;
