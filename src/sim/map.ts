// A plataforma: um octógono, que é um quadrado com os cantos cortados.
// Contas feitas a partir do centro: o ponto está dentro se |dx| e |dy| cabem
// no quadrado e |dx| + |dy| cabe na diagonal dos cantos cortados.
// Por ser convexo, a linha reta entre dois pontos de dentro nunca sai dele,
// então os bonecos não precisam de pathfinding.

import type { GangId, Vec } from "./types";

export type Octagon = {
  size: number;
  center: number;
  /** Meio lado do quadrado. */
  half: number;
  /** Limite de |dx| + |dy| (as bordas diagonais). */
  diagonal: number;
};

export function createOctagon(size: number, cornerCut: number): Octagon {
  return {
    size,
    center: size / 2,
    half: size / 2,
    diagonal: size * (1 - cornerCut),
  };
}

/** margin encolhe o octógono por dentro (use o raio do boneco). */
export function isInside(
  map: Octagon,
  x: number,
  y: number,
  margin = 0,
): boolean {
  const dx = Math.abs(x - map.center);
  const dy = Math.abs(y - map.center);
  const half = map.half - margin;
  const diagonal = map.diagonal - margin * Math.SQRT2;
  // Folga mínima para erros de arredondamento de ponto flutuante.
  const epsilon = 1e-9;
  return (
    dx <= half + epsilon &&
    dy <= half + epsilon &&
    dx + dy <= diagonal + epsilon
  );
}

/** O ponto mais perto de (x, y) que fica dentro do octógono encolhido por margin. */
export function clampToMap(
  map: Octagon,
  x: number,
  y: number,
  margin = 0,
): Vec {
  const half = map.half - margin;
  const diagonal = map.diagonal - margin * Math.SQRT2;
  let dx = clamp(x - map.center, -half, half);
  let dy = clamp(y - map.center, -half, half);
  const excess = Math.abs(dx) + Math.abs(dy) - diagonal;
  if (excess > 0) {
    // Projeta na borda diagonal, andando na direção perpendicular a ela.
    dx -= (Math.sign(dx) * excess) / 2;
    dy -= (Math.sign(dy) * excess) / 2;
    dx = clamp(dx, -half, half);
    dy = clamp(dy, -half, half);
  }
  return { x: map.center + dx, y: map.center + dy };
}

/** Uma base perto de cada canto. Verde embaixo à esquerda, seguindo em sentido anti-horário. */
export function basePositions(
  map: Octagon,
  offset: number,
): Record<GangId, Vec> {
  const d = map.size * offset;
  const c = map.center;
  return {
    green: { x: c - d, y: c + d },
    gray: { x: c + d, y: c + d },
    red: { x: c + d, y: c - d },
    purple: { x: c - d, y: c - d },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
