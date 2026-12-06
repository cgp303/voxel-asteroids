// Adapted from voxel-games/src/scene/Renderer.ts on 2026-11-26; modified: full-screen canvas with capped pixel ratio,
// selective bloom (FX layer only) mixed into the main composer, output pass for the colour space.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BACKGROUND_COLOR, FX, MAX_PIXEL_RATIO } from '../config/constants.ts';

/** Adds the blurred bloom buffer onto the scene colour. */
const BloomMixShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tBloom;
    varying vec2 vUv;
    void main() {
      gl_FragColor = texture2D(tDiffuse, vUv) + texture2D(tBloom, vUv);
    }`,
};

export class GameRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomComposer: EffectComposer | null = null;
  private mixPass: ShaderPass | null = null;
  private width = 1;
  private height = 1;

  constructor(parent: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(BACKGROUND_COLOR);
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    parent.appendChild(this.renderer.domElement);
  }

  /** Builds the post-processing once the scene and camera exist. */
  public setupPost(scene: THREE.Scene, camera: THREE.Camera): void {
    // Multisampled float targets keep the edges smooth and let glow exceed 1 before the output pass.
    const target = (): THREE.WebGLRenderTarget =>
      new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });

    this.bloomComposer = new EffectComposer(this.renderer, target());
    this.bloomComposer.renderToScreen = false;
    this.bloomComposer.addPass(new RenderPass(scene, camera));
    this.bloomComposer.addPass(
      new UnrealBloomPass(new THREE.Vector2(1, 1), FX.bloom.strength, FX.bloom.radius, FX.bloom.threshold),
    );

    this.composer = new EffectComposer(this.renderer, target());
    this.mixPass = new ShaderPass(BloomMixShader);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.mixPass);
    this.composer.addPass(new OutputPass());

    camera.layers.enable(FX.layer);
    this.resize(this.width, this.height);
  }

  public get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height);
    if (!this.composer || !this.bloomComposer) return;
    const ratio = this.renderer.getPixelRatio();
    const scale = FX.bloom.resolutionScale;
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.bloomComposer.setPixelRatio(ratio);
    this.bloomComposer.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  }

  /** The bloom buffer draws only the FX layer, with no background, so only glowing meshes add light. */
  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (!this.composer || !this.bloomComposer || !this.mixPass) {
      this.renderer.render(scene, camera);
      return;
    }
    const mask = camera.layers.mask;
    camera.layers.set(FX.layer);
    const background = scene.background;
    scene.background = null;
    this.renderer.setClearColor(0x000000);
    this.bloomComposer.render();
    this.renderer.setClearColor(BACKGROUND_COLOR);
    scene.background = background;
    camera.layers.mask = mask;

    this.mixPass.uniforms.tBloom.value = this.bloomComposer.readBuffer.texture;
    this.composer.render();
  }
}
