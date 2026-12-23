// O modo às escuras: cada gangue só enxerga em volta dos próprios bonecos e da
// própria base. Vale para o jogador e para as IAs, que decidem com o que
// viram, e não com o mapa inteiro. Fica no motor porque é regra do jogo; a
// tela só pergunta o que pode desenhar.

import { GANG_IDS, type GameConfig } from "./config";
import type { GangId, Vec, World } from "./types";

/** Parte do alcance em que se vê tudo; dali até a borda, vai sumindo. */
export const CLEAR = 0.72;

/** Quanto dá para ver em um ponto: 1 = tudo, 0 = nada. */
export type Sight = (at: Vec) => number;

const EVERYTHING: Sight = () => 1;

/** Os alcances do modo. Com 0 na configuração, todo mundo vê tudo. */
export const BLACKOUT: GameConfig["vision"] = { unit: 260, base: 490 };

export function inBlackout(world: World): boolean {
  return world.config.vision.unit > 0;
}

/**
 * O que as gangues enxergam juntas agora. Os bonecos entram numa grade com
 * casas do tamanho da visão: para um ponto, bastam as nove casas em volta.
 */
export function sightOf(world: World, gangs: readonly GangId[]): Sight {
  if (!inBlackout(world)) return EVERYTHING;
  const { unit: range, base: baseRange } = world.config.vision;
  const watchers = new Map<number, Vec[]>();
  const key = (cx: number, cy: number): number => cy * 4096 + cx;
  for (const unit of world.units.values()) {
    if (!gangs.includes(unit.gang)) continue;
    const k = key(Math.floor(unit.x / range), Math.floor(unit.y / range));
    const cell = watchers.get(k);
    if (cell) cell.push(unit);
    else watchers.set(k, [unit]);
  }
  const bases = gangs
    .map((gang) => world.bases[gang])
    .filter((base) => !base.destroyed);

  return (at) => {
    // Primeiro, a menor distância em proporção ao alcance de quem olha.
    let closest = 1;
    for (const base of bases)
      closest = Math.min(
        closest,
        Math.hypot(base.x - at.x, base.y - at.y) / baseRange,
      );
    const cx = Math.floor(at.x / range);
    const cy = Math.floor(at.y / range);
    for (let y = cy - 1; y <= cy + 1 && closest > CLEAR; y++)
      for (let x = cx - 1; x <= cx + 1; x++)
        for (const w of watchers.get(key(x, y)) ?? [])
          closest = Math.min(
            closest,
            Math.hypot(w.x - at.x, w.y - at.y) / range,
          );
    return Math.min(1, (1 - closest) / (1 - CLEAR));
  };
}

/** De quanto em quanto tempo se confere quem perdeu o alvo de vista. */
const LOST_CHECK_STEPS = 20;

/**
 * Quem perseguia um boneco que sumiu no escuro vai até o último lugar em que
 * ele foi visto, brigando com quem cruzar. Sem isso, a ordem de atacar seria
 * um radar.
 */
export function loseHiddenTargets(world: World): void {
  if (!inBlackout(world) || world.tick % LOST_CHECK_STEPS !== 0) return;
  for (const gang of GANG_IDS) {
    let sight: Sight | null = null;
    for (const unit of world.units.values()) {
      if (unit.gang !== gang || unit.order.kind !== "attack") continue;
      const { target } = unit.order;
      if (target.kind !== "unit") continue;
      const prey = world.units.get(target.id);
      if (!prey) continue;
      sight ??= sightOf(world, [gang]);
      if (sight(prey) <= 0)
        unit.order = { kind: "attackMove", x: prey.x, y: prey.y };
    }
  }
}
