// Adapted from voxel-games/src/systems/fx/ShotGlow.ts on 2026-11-26; modified: import paths, FX always on.
import type { InstancedMesh, MeshLambertMaterial } from 'three';
import { FX } from '../config/constants.ts';
import { clipToPlayArea } from '../scene/WrapClip.ts';

/** Puts an instanced mesh on the bloom layer with an emissive material of its own (the source material is not shared). */
export function applyGlow(mesh: InstancedMesh): void {
  mesh.layers.set(FX.layer);
  const material = (mesh.material as MeshLambertMaterial).clone();
  material.emissive.setRGB(1, 1, 1);
  material.emissiveIntensity = FX.rocketEmissiveIntensity;
  // Colours come from vertex colours, so scale the emissive by the final diffuse colour to keep the hue.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= diffuseColor.rgb;',
    );
  };
  material.customProgramCacheKey = () => 'glowTinted';
  mesh.material = clipToPlayArea(material);
}
