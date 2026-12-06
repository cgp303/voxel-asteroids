import { ASTEROID } from '../config/constants.ts';

/** All models load behind the preload curtain; the game waits for them. */
export interface IManifestEntry {
  src: string;
  preload: boolean;
  /** Terrain tiles are meshed only: no instanced mesh, cloud or footprint. */
  terrain?: boolean;
  /** Most live objects at once; instanced mesh capacity is this x 4 (ghost copies at the wrap edges). */
  maxLive?: number;
}

// Served from public/assets/vox/
export const ASSET_PATHS = {
  ship: { src: 'assets/vox/ship.vox', preload: true, maxLive: 1 },
  rocket: { src: 'assets/vox/rocket.vox', preload: true, maxLive: 16 },
  asteroidBig1: { src: 'assets/vox/asteroid-big-1.vox', preload: true, maxLive: ASTEROID.capacity[0] },
  asteroidMedium1: { src: 'assets/vox/asteroid-medium-1.vox', preload: true, maxLive: ASTEROID.capacity[1] },
  asteroidSmall1: { src: 'assets/vox/asteroid-small-1.vox', preload: true, maxLive: ASTEROID.capacity[2] },
  snakeHead: { src: 'assets/vox/snake-head.vox', preload: true, maxLive: 16 },
  snakeTail: { src: 'assets/vox/snake-tail.vox', preload: true, maxLive: 16 },
  snakeArrow: { src: 'assets/vox/snake-arrow.vox', preload: true, maxLive: 300 },
  ufo: { src: 'assets/vox/ufo.vox', preload: true, maxLive: 1 },
  ufoMissile: { src: 'assets/vox/ufo-missile.vox', preload: true, maxLive: 24 },
  terrain0: { src: 'assets/vox/terrain/tile0.vox', preload: true, terrain: true },
} as const satisfies Record<string, IManifestEntry>;

export interface IAudioManifestEntry {
  /** Served from public/assets/audio/ */
  src: string;
  volume: number;
  loop: boolean;
  preload: boolean;
}

/**
 * Sound id -> file. Ids are the values of AUDIO in config/events.ts. Add entries as sounds are made, e.g.
 * shipFires: { src: 'assets/audio/ship-fires.mp3', volume: 0.3, loop: false, preload: true },
 */
export const AUDIO_PATHS: Record<string, IAudioManifestEntry> = {
  opponentHit: { src: 'assets/audio/opponent-hit.mp3', volume: 0.6, loop: false, preload: true },
  shipExplodes: { src: 'assets/audio/ship-explodes.mp3', volume: 0.8, loop: false, preload: true },
  shipFires: { src: 'assets/audio/ship-fires.mp3', volume: 0.1, loop: false, preload: true },
  ufoFiring: { src: 'assets/audio/ufo-firing.mp3', volume: 0.6, loop: false, preload: true },
  thrust: { src: 'assets/audio/thrust.ogg', volume: 0.1, loop: true, preload: true },
  ufoLive: { src: 'assets/audio/ufo-live.ogg', volume: 0.1, loop: true, preload: true },
};

export type AssetKey = keyof typeof ASSET_PATHS;

export const ASSET_KEYS = Object.keys(ASSET_PATHS) as AssetKey[];

export function manifestEntry(key: AssetKey): IManifestEntry {
  return ASSET_PATHS[key];
}
