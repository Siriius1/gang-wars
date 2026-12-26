// Onde cada boneco aparece na tela. No motor, ele nasce direto na rua; no
// desenho, sai pela porta da base e anda até lá. Corpo, anel de seleção,
// barra de vida e clique perguntam todos aqui, para nunca discordarem.

import type { Unit, Vec, World } from "../sim/types";
import { EXIT_DELAY, EXIT_SPEED, type Animations } from "./animation";
import { exitPath } from "./baseArt";

/** Boneco no meio da saída pela porta da base. */
export type Exit = {
  /** Transparência: surge da sombra da porta nos primeiros passos. */
  alpha: number;
  facing: number;
  walked: number;
};

export type Shown = { at: Vec; exit: Exit | null };

/** null enquanto a porta não abriu: o boneco ainda não aparece. */
export function shownAt(
  animations: Animations,
  world: World,
  unit: Unit,
  alpha: number,
): Shown | null {
  const at = animations.positionOf(unit.id, unit, alpha);
  const spawn = animations.spawns.get(unit.id);
  if (!spawn) return { at, exit: null };
  const age = animations.tick + alpha - spawn.tick;
  if (age < EXIT_DELAY) return null;
  const walked = (age - EXIT_DELAY) * EXIT_SPEED;
  const path = exitPath(
    unit.gang,
    world.bases[unit.gang],
    world.config.base.size,
    spawn.door,
    at,
  );
  const along = walkAlong(path, walked);
  if (!along) return { at, exit: null };
  return {
    at: along.at,
    exit: { alpha: Math.min(1, walked / 14), facing: along.facing, walked },
  };
}

/**
 * O ponto a `distance` do começo de um caminho de vários trechos, e para
 * onde ele aponta ali. null se o caminho já acabou.
 */
function walkAlong(
  path: readonly Vec[],
  distance: number,
): { at: Vec; facing: number } | null {
  let left = distance;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (!a || !b) break;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= length) {
      const t = length > 0 ? left / length : 1;
      return {
        at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        facing: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    left -= length;
  }
  return null;
}
