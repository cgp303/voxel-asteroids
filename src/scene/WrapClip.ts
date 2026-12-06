import * as THREE from 'three';
import { WORLD } from '../config/constants.ts';

/**
 * Clips game objects to the play rectangle. Wrap ghosts already exist on the far side of an edge, so cutting both
 * the original and its ghost at the edge makes a wrap seamless even when the margin outside the play area is visible
 * (tilted camera). The planes are in world space, so camera tilt and perspective do not matter.
 */
const PLANES = [
  new THREE.Plane(new THREE.Vector3(1, 0, 0), 0),
  new THREE.Plane(new THREE.Vector3(-1, 0, 0), WORLD.width),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
  new THREE.Plane(new THREE.Vector3(0, 0, -1), WORLD.height),
];

const clipped = new Set<THREE.Material>();
let enabled = true;

/** Registers a material so it follows the clip toggle, and applies the current state. */
export function clipToPlayArea<T extends THREE.Material>(material: T): T {
  clipped.add(material);
  apply(material);
  return material;
}

export function setWrapClip(on: boolean): void {
  enabled = on;
  clipped.forEach(apply);
}

export function isWrapClip(): boolean {
  return enabled;
}

function apply(material: THREE.Material): void {
  material.clippingPlanes = enabled ? PLANES : null;
  material.clipShadows = enabled;
  material.needsUpdate = true;
}
