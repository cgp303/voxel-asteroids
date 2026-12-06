// Adapted from voxel-games/src/assets/AssetManager.ts on 2026-11-26; modified: boss loading and mesh/collision caches removed,
// models are converted to game space (Y up) on load, then built (see AssetBuilder).
import type { IBuiltAsset, IDerivedValues, IGameModel } from '../config/interfaces.ts';
import { toGameSpace } from '../voxel/ModelSpace.ts';
import { VoxParser } from '../voxel/VoxParser.ts';
import { ASSET_KEYS, ASSET_PATHS, type AssetKey } from './manifests.ts';
import { buildAsset } from './AssetBuilder.ts';
import { deriveGlobals } from './derive.ts';
import type { TrackLoad } from './Preloader.ts';

/** Loads .vox models, converts them to game space and builds everything derived from them. */
export class AssetManager {
  private models = new Map<string, IGameModel>();
  private built = new Map<AssetKey, IBuiltAsset>();
  /** Loads still in flight, so a second request for the same model joins the first. */
  private pending = new Map<string, Promise<IGameModel>>();
  private derivedValues: IDerivedValues | null = null;

  public loadVox(path: string, key: string = path): Promise<IGameModel> {
    const cached = this.models.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = this.pending.get(key);
    if (pending) return pending;

    const load = VoxParser.loadVoxFile(path)
      .then((parsed) => {
        const model = toGameSpace(parsed);
        this.models.set(key, model);
        return model;
      })
      .catch((err) => {
        throw new Error(`Failed to load "${path}": ${err instanceof Error ? err.message : err}`);
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, load);
    return load;
  }

  public loadManifestAsset(key: AssetKey): Promise<IGameModel> {
    return this.loadVox(ASSET_PATHS[key].src, key);
  }

  /** Loads and builds one manifest model. */
  public async loadAndBuild(key: AssetKey): Promise<IBuiltAsset> {
    const existing = this.built.get(key);
    if (existing) return existing;
    const asset = buildAsset(key, await this.loadManifestAsset(key));
    this.built.set(key, asset);
    return asset;
  }

  /**
   * Loads and builds every manifest model marked `preload` (one tracked load each, so the bar counts the build too),
   * then computes the derived values.
   */
  public async preloadManifest(track: TrackLoad): Promise<IDerivedValues> {
    await Promise.all(ASSET_KEYS.filter((k) => ASSET_PATHS[k].preload).map((k) => track(this.loadAndBuild(k))));
    return this.computeDerived();
  }

  /** Computes values that depend on model sizes. Needs the ship, asteroids and snake models built. */
  public computeDerived(): IDerivedValues {
    const radius = (k: AssetKey): number => this.getBuilt(k).radius;
    const tail = this.getBuilt('snakeArrow').footprint!;
    this.derivedValues = deriveGlobals({
      objectRadii: ASSET_KEYS.filter((k) => this.built.has(k)).map(radius),
      shipRadius: radius('ship'),
      hazardRadii: (['asteroidBig1', 'asteroidMedium1', 'asteroidSmall1', 'snakeHead', 'snakeTail', 'snakeArrow'] as const).map(radius),
      tailLength: tail.maxX - tail.minX,
    });
    return this.derivedValues;
  }

  public get derived(): IDerivedValues {
    if (!this.derivedValues) throw new Error('AssetManager: derived values not computed yet');
    return this.derivedValues;
  }

  public get(key: AssetKey): IGameModel {
    const model = this.models.get(key);
    if (!model) throw new Error(`AssetManager: no model loaded for key "${key}"`);
    return model;
  }

  public getBuilt(key: AssetKey): IBuiltAsset {
    const asset = this.built.get(key);
    if (!asset) throw new Error(`AssetManager: asset "${key}" not built`);
    return asset;
  }

  /** One row per built asset, for console.table. */
  public summary(): Record<string, Record<string, string | number>> {
    const out: Record<string, Record<string, string | number>> = {};
    const f = (n: number): number => Math.round(n * 10) / 10;
    for (const [key, a] of this.built) {
      out[key] = {
        voxels: a.model.voxels.length,
        'dims x,y,z': `${f(a.dims.x)}, ${f(a.dims.y)}, ${f(a.dims.z)}`,
        radius: f(a.radius),
        'footprint cols x rows': a.footprint ? `${a.footprint.cols} x ${a.footprint.rows}` : '-',
        'solid cells': a.footprint?.solidCount ?? '-',
        'instance capacity': a.instancedMesh?.instanceMatrix.count ?? '-',
        muzzle: a.muzzle
          ? `${f(a.muzzle.x)}, ${f(a.muzzle.y)}, ${f(a.muzzle.z)}${a.muzzleIsFallback ? ' (fallback)' : ''}`
          : '-',
      };
    }
    return out;
  }
}
