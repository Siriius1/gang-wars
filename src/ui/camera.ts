// Câmera: qual ponto do mundo fica no centro da tela e com quanto zoom.
// Só contas, sem canvas, para dar para testar.

import type { Vec } from "../sim/types";

export type Camera = {
  /** Ponto do mundo no centro da tela. */
  x: number;
  y: number;
  /** Pixels de tela por pixel do mundo. */
  zoom: number;
};

/** Tamanho da tela em pixels CSS. */
export type View = { width: number; height: number };

export const MIN_ZOOM = 0.12;
export const MAX_ZOOM = 3;

export function worldToScreen(
  camera: Camera,
  view: View,
  x: number,
  y: number,
): Vec {
  return {
    x: (x - camera.x) * camera.zoom + view.width / 2,
    y: (y - camera.y) * camera.zoom + view.height / 2,
  };
}

export function screenToWorld(
  camera: Camera,
  view: View,
  x: number,
  y: number,
): Vec {
  return {
    x: (x - view.width / 2) / camera.zoom + camera.x,
    y: (y - view.height / 2) / camera.zoom + camera.y,
  };
}

/**
 * Zoom mantendo parado o ponto do mundo que está sob o cursor, como nos
 * mapas da web. Sem isso, o zoom sempre puxaria para o centro da tela.
 */
export function zoomAt(
  camera: Camera,
  view: View,
  sx: number,
  sy: number,
  factor: number,
): Camera {
  const zoom = clamp(camera.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const anchor = screenToWorld(camera, view, sx, sy);
  return {
    zoom,
    x: anchor.x - (sx - view.width / 2) / zoom,
    y: anchor.y - (sy - view.height / 2) / zoom,
  };
}

/** Move a câmera em pixels de tela (arrastar, teclado). */
export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return {
    ...camera,
    x: camera.x + dx / camera.zoom,
    y: camera.y + dy / camera.zoom,
  };
}

/** O centro da câmera não sai de cima do mapa. */
export function clampCamera(camera: Camera, mapSize: number): Camera {
  return {
    zoom: clamp(camera.zoom, MIN_ZOOM, MAX_ZOOM),
    x: clamp(camera.x, 0, mapSize),
    y: clamp(camera.y, 0, mapSize),
  };
}

/** Retângulo do mundo que aparece na tela. */
/** Retângulo do mundo, nas bordas. */
export type Bounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export function visibleBounds(camera: Camera, view: View): Bounds {
  const halfWidth = view.width / 2 / camera.zoom;
  const halfHeight = view.height / 2 / camera.zoom;
  return {
    left: camera.x - halfWidth,
    top: camera.y - halfHeight,
    right: camera.x + halfWidth,
    bottom: camera.y + halfHeight,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
