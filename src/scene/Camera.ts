// Adapted from voxel-games/src/scene/Camera.ts on 2026-11-26; modified: narrow-FOV top-down camera sized to the play window.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CAMERA, PLAY_HEIGHT, WORLD } from '../config/constants.ts';

/**
 * Perspective camera placed so the W x H play rectangle at play height exactly fills the visible window (the overlay
 * hole). The canvas is window-sized, so the real vertical fov is the play fov scaled by windowHeight / holeHeight.
 * OrbitControls is only enabled from the debug panel.
 */
export class GameCamera {
  public readonly camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  /** Vertical fov across the play window, degrees. */
  public fov: number = CAMERA.fov;
  /** Degrees from straight down, towards the bottom of the screen. */
  public tilt: number = CAMERA.tilt;
  /** angled: the default 3D view. topDown: the play area filling the overlay hole. */
  public view: 'angled' | 'topDown' = 'angled';

  private controls: OrbitControls | null = null;
  private windowW = 1;
  private windowH = 1;
  private holeH = 1;

  private readonly dom: HTMLElement;

  constructor(dom: HTMLElement) {
    this.dom = dom;
  }

  public get free(): boolean {
    return this.controls?.enabled ?? false;
  }

  public setLayout(windowW: number, windowH: number, holeH: number): void {
    this.windowW = windowW;
    this.windowH = windowH;
    this.holeH = holeH;
    this.apply();
  }

  /** Free-orbit camera for inspecting the scene. Turning it off restores the game camera. */
  public setFree(on: boolean): void {
    if (on) {
      this.controls ??= new OrbitControls(this.camera, this.dom);
      this.controls.target.set(WORLD.width / 2, PLAY_HEIGHT, WORLD.height / 2);
      this.controls.enabled = true;
    } else if (this.controls) {
      this.controls.enabled = false;
      this.apply();
    }
  }

  public update(): void {
    if (this.free) this.controls!.update();
  }

  /** Current camera pose as text for the debug panel. Reflects orbit, pan and wheel changes while free. */
  public readout(): string {
    const pan = this.view === 'angled' ? CAMERA.angled.panZ : 0;
    const target = this.free ? this.controls!.target : new THREE.Vector3(WORLD.width / 2, PLAY_HEIGHT, WORLD.height / 2 + pan);
    const p = this.camera.position;
    const d = p.clone().sub(target);
    const dist = d.length();
    const tilt = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(d.y / dist, -1, 1)));
    const azimuth = THREE.MathUtils.radToDeg(Math.atan2(d.x, d.z));
    const equivFov = THREE.MathUtils.radToDeg(2 * Math.atan(WORLD.height / 2 / dist));
    const f = (v: number): string => v.toFixed(1).padStart(8);
    return [
      `pos      ${f(p.x)} ${f(p.y)} ${f(p.z)}`,
      `target   ${f(target.x)} ${f(target.y)} ${f(target.z)}`,
      `pan      ${f(target.x - WORLD.width / 2)} ${f(target.z - WORLD.height / 2)}  (from centre)`,
      `distance ${f(dist)}`,
      `tilt     ${f(tilt)} deg  azimuth ${f(azimuth)} deg`,
      `equiv fov${f(equivFov)}  (fov slider value for this distance)`,
      `real fov ${f(this.camera.fov)}  aspect ${this.camera.aspect.toFixed(3)}`,
    ].join('\n');
  }

  public toggleView(): void {
    this.view = this.view === 'angled' ? 'topDown' : 'angled';
    this.apply();
  }

  /** Recomputes position, orientation and projection from the current view and the window layout. */
  public apply(): void {
    if (this.free) return;
    const angled = this.view === 'angled';
    const a = CAMERA.angled;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(angled ? a.fov : this.fov) / 2);
    const distance = angled ? a.distance : WORLD.height / 2 / tanHalf;
    const tilt = THREE.MathUtils.degToRad(angled ? a.tilt : this.tilt);
    const target = new THREE.Vector3(WORLD.width / 2, PLAY_HEIGHT, WORLD.height / 2 + (angled ? a.panZ : 0));

    // Screen-up is -z (sim y grows down the screen), so the up vector is -z, which also works looking straight down.
    this.camera.up.set(0, 0, -1);
    this.camera.position.set(target.x, target.y + Math.cos(tilt) * distance, target.z + Math.sin(tilt) * distance);
    this.camera.lookAt(target);

    // Same hole-relative scaling as the top-down view, so a view saved from free-camera mode reproduces exactly.
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((tanHalf * this.windowH) / this.holeH));
    this.camera.aspect = this.windowW / this.windowH;
    this.camera.updateProjectionMatrix();
  }
}
