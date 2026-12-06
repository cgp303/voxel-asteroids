// Adapted from voxel-games/src/scene/Scene.ts on 2026-11-26; modified: one sun whose shadow camera covers the play area
// plus the hidden margin, wrap-edge outline for debugging.
import * as THREE from 'three';
import { BACKGROUND_COLOR, LIGHT, PLAY_HEIGHT, WORLD } from '../config/constants.ts';

export class GameScene {
  public readonly scene = new THREE.Scene();
  public readonly sun: THREE.DirectionalLight;
  /** Rectangle at play height marking the wrap edge (debug). */
  public readonly wrapOutline: THREE.LineLoop;

  constructor(hiddenMargin: number) {
    this.scene.background = new THREE.Color(BACKGROUND_COLOR);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xffffff, LIGHT.ambientIntensity));

    const centre = new THREE.Vector3(WORLD.width / 2, 0, WORLD.height / 2);
    const dir = new THREE.Vector3(...LIGHT.direction).normalize();

    this.sun = new THREE.DirectionalLight(0xffffff, LIGHT.sunIntensity);
    this.sun.position.copy(centre).addScaledVector(dir, 3000);
    this.sun.target.position.copy(centre);
    this.sun.castShadow = true;

    // The shadow box is axis-aligned in light space, so cover the whole play area plus margin with room for the lean.
    const half = Math.hypot(WORLD.width / 2 + hiddenMargin, WORLD.height / 2 + hiddenMargin);
    const shadow = this.sun.shadow;
    shadow.mapSize.set(LIGHT.shadowMapSize, LIGHT.shadowMapSize);
    shadow.camera.left = -half;
    shadow.camera.right = half;
    shadow.camera.top = half;
    shadow.camera.bottom = -half;
    shadow.camera.near = 1;
    shadow.camera.far = 6000;
    shadow.bias = LIGHT.shadowBias;
    shadow.normalBias = LIGHT.shadowNormalBias;
    this.scene.add(this.sun, this.sun.target);

    const y = PLAY_HEIGHT;
    this.wrapOutline = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, y, 0),
        new THREE.Vector3(WORLD.width, y, 0),
        new THREE.Vector3(WORLD.width, y, WORLD.height),
        new THREE.Vector3(0, y, WORLD.height),
      ]),
      new THREE.LineBasicMaterial({ color: 0x39ff14 }),
    );
    this.wrapOutline.visible = false;
    this.scene.add(this.wrapOutline);
  }
}
