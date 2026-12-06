import type { IGameModel, IParsedVoxModel } from '../config/interfaces.ts';
import { MARKER_COLOR_INDEX } from '../config/constants.ts';

/**
 * Converts a model as MagicaVoxel saves it (right-handed, Z up, nose along +X, top-down view has +Y up the screen)
 * into game space (Three.js: right-handed, Y up). It is a pure rotation, so asymmetric models are not mirrored:
 *   x' = x,  y' = z (height),  z' = sizeY - 1 - y
 * Nose stays +X; MagicaVoxel +Y (up the screen in a top-down view) becomes -Z (up the screen in the game).
 * Voxels using the marker colour index are taken out of the model and returned as an attach point.
 */
export function toGameSpace(parsed: IParsedVoxModel): IGameModel {
  const sy = parsed.size.y;
  const solid: IParsedVoxModel['voxels'] = [];
  const markers: IParsedVoxModel['voxels'] = [];

  for (const v of parsed.voxels) {
    const converted = { x: v.x, y: v.z, z: sy - 1 - v.y, colorIndex: v.colorIndex };
    (v.colorIndex === MARKER_COLOR_INDEX ? markers : solid).push(converted);
  }
  if (markers.length > 1) {
    throw new Error(`Model has ${markers.length} marker voxels (colour index ${MARKER_COLOR_INDEX}); expected at most 1`);
  }

  const model: IParsedVoxModel = {
    size: { x: parsed.size.x, y: parsed.size.z, z: parsed.size.y },
    voxels: solid,
    colors: parsed.colors,
  };

  let marker: IGameModel['marker'] = null;
  if (markers.length === 1 && solid.length > 0) {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const v of solid) {
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
    }
    const m = markers[0];
    marker = {
      x: m.x + 0.5 - (minX + maxX + 1) / 2,
      y: m.y + 0.5 - (minY + maxY + 1) / 2,
      z: m.z + 0.5 - (minZ + maxZ + 1) / 2,
    };
  }

  return { model, marker };
}
