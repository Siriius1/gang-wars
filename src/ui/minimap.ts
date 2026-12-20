// Onde o minimapa fica na tela e como converter um clique nele em um ponto
// do mundo. O desenho fica no renderer.

import type { Vec } from "../sim/types";
import type { View } from "./camera";

export type MinimapRect = { x: number; y: number; size: number };

const MARGIN = 24;

export function minimapRect(view: View): MinimapRect {
  // Encolhe em telas pequenas para não cobrir o jogo.
  const size = Math.round(
    Math.min(200, Math.max(110, Math.min(view.width, view.height) * 0.22)),
  );
  return {
    x: view.width - size - MARGIN,
    y: view.height - size - MARGIN,
    size,
  };
}

/** O ponto do mundo sob (sx, sy), ou undefined se o clique foi fora do minimapa. */
export function minimapToWorld(
  view: View,
  mapSize: number,
  sx: number,
  sy: number,
): Vec | undefined {
  const rect = minimapRect(view);
  const u = (sx - rect.x) / rect.size;
  const v = (sy - rect.y) / rect.size;
  if (u < 0 || u > 1 || v < 0 || v > 1) return undefined;
  return { x: u * mapSize, y: v * mapSize };
}
