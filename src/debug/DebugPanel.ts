import type { GameCamera } from '../scene/Camera.ts';
import type { GameScene } from '../scene/Scene.ts';
import type { CollisionOverlay } from './CollisionOverlay.ts';
import { isWrapClip, setWrapClip } from '../scene/WrapClip.ts';
import { DEFAULT_PALETTE, TERRAIN_PALETTES } from '../terrain/palettes.ts';
import type { UfoSystem } from '../systems/UfoSystem.ts';

/** Debug controls for the camera (fov, tilt, free orbit), the wrap-edge outline, collision shapes and the overlay. Shown with ?debug. */
export function createDebugPanel(camera: GameCamera, scene: GameScene, hole: HTMLElement, collision: CollisionOverlay, showFuji: (on: boolean) => void, setPalette: (name: string) => void, ufos: UfoSystem): void {
  const panel = document.createElement('div');
  panel.style.cssText =
    'position:fixed;top:8px;left:8px;z-index:50;padding:8px 10px;background:#000c;color:#9fe;' +
    'font:12px monospace;border:1px solid #345;line-height:1.8;';
  document.body.appendChild(panel);

  const slider = (label: string, min: number, max: number, step: number, value: number, on: (v: number) => void): ((v: number) => void) => {
    const row = document.createElement('div');
    const text = document.createElement('span');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.style.verticalAlign = 'middle';
    const show = (): void => {
      text.textContent = `${label} ${Number(input.value).toFixed(0).padStart(2)}  `;
    };
    input.addEventListener('input', () => {
      show();
      on(Number(input.value));
    });
    show();
    row.append(text, input);
    panel.appendChild(row);
    return (v) => {
      input.value = String(v);
      show();
      on(v);
    };
  };

  const check = (label: string, value: boolean, on: (v: boolean) => void): ((v: boolean) => void) => {
    const row = document.createElement('label');
    row.style.display = 'block';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = value;
    input.addEventListener('change', () => on(input.checked));
    row.append(input, ` ${label}`);
    panel.appendChild(row);
    return (v) => {
      input.checked = v;
      on(v);
    };
  };

  slider('fov ', 8, 60, 1, camera.fov, (v) => {
    camera.fov = v;
    camera.apply();
  });
  slider('tilt', 0, 45, 1, camera.tilt, (v) => {
    camera.tilt = v;
    camera.apply();
  });
  check('free camera (orbit)', false, (v) => camera.setFree(v));
  check('show wrap edge', false, (v) => (scene.wrapOutline.visible = v));
  check('show collision shapes', false, (v) => (collision.visible = v));
  check('hide overlay (see margin)', false, (v) => (hole.style.boxShadow = v ? 'none' : ''));
  check('clip objects at wrap edge', isWrapClip(), setWrapClip);
  check('Fuji terrain (off = old tile)', true, showFuji);
  slider('ufo every (s)', 5, 120, 1, (ufos.intervalMin + ufos.intervalMax) / 2, (v) => ufos.setInterval(v * 0.75, v * 1.25));
  check('ufos enabled (U spawns one)', true, (v) => (ufos.enabled = v));
  const paletteRow = document.createElement('div');
  const paletteSelect = document.createElement('select');
  for (const p of TERRAIN_PALETTES) paletteSelect.add(new Option(p.name, p.name));
  paletteSelect.value = DEFAULT_PALETTE;
  paletteSelect.addEventListener('change', () => setPalette(paletteSelect.value));
  paletteRow.append('terrain palette ', paletteSelect);
  panel.appendChild(paletteRow);
  const hint = document.createElement('div');
  hint.textContent = 'Tab: angled / top-down view (sliders apply to top-down)';
  panel.appendChild(hint);

  const readout = document.createElement('pre');
  readout.style.cssText = 'margin:6px 0 0;font:11px/1.4 monospace;color:#9fe;white-space:pre;';
  panel.appendChild(readout);
  const tick = (): void => {
    readout.textContent = camera.readout();
    requestAnimationFrame(tick);
  };
  tick();
}
