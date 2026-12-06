// Copied from voxel-games/src/core/viewport.ts on 2026-11-26; modified: kept fitContain only, added hole/overlay helpers.
import { VIEW } from '../config/constants.ts';
import type { FitRect } from '../config/types.ts';

/** Design aspect width/height (the world's). */
export function viewAspect(): number {
  return VIEW.aspectW / VIEW.aspectH;
}

/** Largest rect of the given aspect that fits inside the window, centred (letterbox / pillarbox). */
export function fitContain(windowW: number, windowH: number, aspect: number = viewAspect()): FitRect {
  let width: number;
  let height: number;

  if (windowW / windowH > aspect) {
    height = windowH;
    width = height * aspect;
  } else {
    width = windowW;
    height = width / aspect;
  }

  return {
    width,
    height,
    left: (windowW - width) * 0.5,
    top: (windowH - height) * 0.5,
  };
}

/** Apply a fit rect to a positioned element (e.g. the overlay hole). */
export function applyFitRect(el: HTMLElement, fit: FitRect): void {
  el.style.left = `${fit.left}px`;
  el.style.top = `${fit.top}px`;
  el.style.width = `${fit.width}px`;
  el.style.height = `${fit.height}px`;
}

export function getGameFrame(): HTMLElement {
  const el = document.getElementById('game-frame');
  if (!el) throw new Error('Missing #game-frame — check index.html');
  return el;
}

export function getUiRoot(): HTMLElement {
  const el = document.getElementById('ui-root');
  if (!el) throw new Error('Missing #ui-root — check index.html');
  return el;
}

export function getHole(): HTMLElement {
  const el = document.getElementById('frame-hole');
  if (!el) throw new Error('Missing #frame-hole — check index.html');
  return el;
}
