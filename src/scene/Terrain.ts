import * as THREE from 'three';
import type { IBuiltAsset } from '../config/interfaces.ts';
import { WORLD } from '../config/constants.ts';


/**
 * Static terrain: the tile repeated over the play area plus the hidden margin, as one instanced mesh.
 * The tile geometry's origin is its corner at the ground (y = 0 .. tile height).
 */
export function buildTerrain(tile: IBuiltAsset, hiddenMargin: number): THREE.InstancedMesh {
  const tw = tile.dims.x;
  const td = tile.dims.z;
  const x0 = Math.floor(-hiddenMargin / tw) * tw;
  const z0 = Math.floor(-hiddenMargin / td) * td;
  const cols = Math.ceil((WORLD.width + hiddenMargin - x0) / tw);
  const rows = Math.ceil((WORLD.height + hiddenMargin - z0) / td);

  const mesh = new THREE.InstancedMesh(tile.geometry, tile.material, cols * rows);
  const m = new THREE.Matrix4();
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      m.makeTranslation(x0 + c * tw, 0, z0 + r * td);
      mesh.setMatrixAt(i++, m);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.name = 'Terrain';
  return mesh;
}
