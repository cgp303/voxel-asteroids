import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AssetManager } from '../assets/AssetManager.ts';
import { ASSET_KEYS, type AssetKey } from '../assets/manifests.ts';
import type { IFootprint } from '../config/interfaces.ts';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101418);
scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(-1, 2, 1);
scene.add(sun);
const grid = new THREE.GridHelper(200, 40, 0x335566, 0x223344);
scene.add(grid);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 5000);
const controls = new OrbitControls(camera, renderer.domElement);

const stage = new THREE.Group();
scene.add(stage);

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const assets = new AssetManager();
const list = document.getElementById('list')!;
const info = document.getElementById('info')!;
const buttons = new Map<AssetKey, HTMLButtonElement>();
let current: AssetKey = ASSET_KEYS[0];
let viewDistance = 60;

let showOverlay = true;
let overlayObjects: THREE.Object3D[] = [];

function clearStage(): void {
  for (const child of [...stage.children]) {
    stage.remove(child);
    // Built geometry belongs to the AssetManager; only overlay and helper geometry is ours.
    if (child !== modelMesh) {
      child.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineLoop) o.geometry.dispose();
      });
    }
  }
  overlayObjects = [];
}
let modelMesh: THREE.Mesh | null = null;

function footprintOverlay(footprint: IFootprint, y: number): THREE.Object3D[] {
  const h = footprint.cell / 2;
  const n = footprint.solidCount;
  const positions = new Float32Array(n * 12);
  const indices = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const x = footprint.solidX[i];
    const z = footprint.solidZ[i];
    positions.set([x - h, y, z - h, x + h, y, z - h, x + h, y, z + h, x - h, y, z + h], i * 12);
    indices.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2], i * 6);
  }
  const cells = new THREE.BufferGeometry();
  cells.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  cells.setIndex(new THREE.BufferAttribute(indices, 1));
  const cellMesh = new THREE.Mesh(
    cells,
    new THREE.MeshBasicMaterial({ color: 0xffdd00, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
  );

  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    ring.push(new THREE.Vector3(Math.cos(a) * footprint.radius, y, Math.sin(a) * footprint.radius));
  }
  const circle = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(ring),
    new THREE.LineBasicMaterial({ color: 0x00ffff }),
  );
  return [cellMesh, circle];
}

function show(key: AssetKey): void {
  current = key;
  for (const [k, b] of buttons) b.classList.toggle('sel', k === key);
  clearStage();

  const built = assets.getBuilt(key);
  const { model, dims, muzzle, footprint } = built;
  const mesh = new THREE.Mesh(built.geometry, built.material);
  // Terrain geometry has its origin at the tile corner; centre it for viewing.
  if (!built.instancedMesh) mesh.position.set(-dims.x / 2, -dims.y / 2, -dims.z / 2);
  modelMesh = mesh;
  stage.add(mesh);

  const len = Math.max(dims.x, dims.y, dims.z) * 0.75 + 4;
  const axis = (dir: THREE.Vector3, color: number): void => {
    stage.add(new THREE.ArrowHelper(dir, new THREE.Vector3(0, 0, 0), len, color, len * 0.12, len * 0.06));
  };
  axis(new THREE.Vector3(1, 0, 0), 0xff4444);
  axis(new THREE.Vector3(0, 1, 0), 0x44ff44);
  axis(new THREE.Vector3(0, 0, 1), 0x4488ff);

  if (muzzle) {
    const s = built.voxelSize * 1.2;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(s, s, s),
      new THREE.MeshBasicMaterial({ color: muzzle ? 0xff00ff : 0xffffff, wireframe: true }),
    );
    m.position.set(muzzle.x, muzzle.y, muzzle.z);
    stage.add(m);
  }

  if (footprint) {
    overlayObjects = footprintOverlay(footprint, dims.y / 2 + 0.3);
    for (const o of overlayObjects) {
      o.visible = showOverlay;
      stage.add(o);
    }
  }

  // Sit the model on the grid so "right way up" is obvious.
  grid.position.y = -dims.y / 2;

  const colorsUsed = new Set(model.voxels.map((v) => v.colorIndex)).size;
  const f = (n: number): string => n.toFixed(1);
  info.textContent = [
    key,
    `file size (x, y=up, z): ${model.size.x} x ${model.size.y} x ${model.size.z}`,
    `world dims: ${f(dims.x)} x ${f(dims.y)} x ${f(dims.z)}  (${built.voxelSize} u/voxel)`,
    `voxels: ${model.voxels.length} (colours ${colorsUsed})`,
    footprint ? `footprint: ${footprint.cols} x ${footprint.rows}, ${footprint.solidCount} cells` : 'footprint: -',
    footprint ? `radius: ${f(built.radius)}` : 'radius: -',
    muzzle
      ? `muzzle: ${f(muzzle.x)}, ${f(muzzle.y)}, ${f(muzzle.z)}${built.muzzleIsFallback ? '  (FALLBACK: no marker)' : ''}`
      : 'muzzle: none',
  ].join('\n');

  viewDistance = Math.max(dims.x, dims.y, dims.z) * 2 + 10;
  setView('oblique');
}

function setView(kind: 'top' | 'oblique'): void {
  controls.target.set(0, 0, 0);
  if (kind === 'top') camera.position.set(0, viewDistance, 0.001);
  else camera.position.set(viewDistance * 0.5, viewDistance * 0.6, viewDistance * 0.8);
  controls.update();
}

window.addEventListener('keydown', (e) => {
  const i = ASSET_KEYS.indexOf(current);
  if (e.key === 'ArrowDown') show(ASSET_KEYS[(i + 1) % ASSET_KEYS.length]);
  else if (e.key === 'ArrowUp') show(ASSET_KEYS[(i - 1 + ASSET_KEYS.length) % ASSET_KEYS.length]);
  else if (e.key === 't' || e.key === 'T') setView('top');
  else if (e.key === 'o' || e.key === 'O') setView('oblique');
  else if (e.key === 'f' || e.key === 'F') {
    showOverlay = !showOverlay;
    for (const o of overlayObjects) o.visible = showOverlay;
  }
});

async function main(): Promise<void> {
  const results = await Promise.allSettled(ASSET_KEYS.map((k) => assets.loadAndBuild(k)));
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.error(ASSET_KEYS[i], r.reason);
  });
  for (let i = 0; i < ASSET_KEYS.length; i++) {
    const key = ASSET_KEYS[i];
    const ok = results[i].status === 'fulfilled';
    const b = document.createElement('button');
    b.textContent = ok ? key : `${key} (FAILED)`;
    b.disabled = !ok;
    b.addEventListener('click', () => show(key));
    list.appendChild(b);
    buttons.set(key, b);
  }
  const first = ASSET_KEYS.find((_, i) => results[i].status === 'fulfilled');
  if (first) show(first);
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
}
void main();
