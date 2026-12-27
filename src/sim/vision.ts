// O modo às escuras: cada gangue só enxerga em volta dos próprios bonecos e da
// própria base. Vale para o jogador e para as IAs, que decidem com o que
// viram, e não com o mapa inteiro. Fica no motor porque é regra do jogo; a
// tela só pergunta o que pode desenhar.

import { CLASS_IDS, DEFAULT_CONFIG, GANG_IDS, type GameConfig } from "./config";
import type { ClassId, GangId, Vec, World } from "./types";
import { hypot } from "./math";

/** Parte do alcance em que se vê tudo; dali até a borda, vai sumindo. */
export const CLEAR = 0.72;

/** Quanto dá para ver em um ponto: 1 = tudo, 0 = nada. */
export type Sight = (at: Vec) => number;

const EVERYTHING: Sight = () => 1;

/** Os alcances do modo. Com 0 na configuração, todo mundo vê tudo. */
export const BLACKOUT: GameConfig["vision"] = { unit: 260, base: 490 };

/**
 * Vida e soco no modo. Sem ver o mapa, cada um briga com quem encontra, e os
 * números do modo normal chegaram a dar 47% de vitórias a uma classe e 6% a
 * outra: o modo precisa da própria tabela, medida no mesmo teste de equilíbrio.
 * Saíram de uma conta em cima de 1550 partidas com números um pouco diferentes
 * entre si, que mede quanto cada classe reage (ver docs/HANDOFF.md).
 */
const BLACKOUT_CLASSES: Record<ClassId, { hp: number; dps: number }> = {
  snake: { hp: 41.85, dps: 6.317 },
  wolf: { hp: 60.3, dps: 9.095 },
  bull: { hp: 81.5, dps: 12.228 },
  dragon: { hp: 104.15, dps: 15.733 },
};

/** A configuração de uma partida às escuras. */
export function blackoutConfig(): GameConfig {
  const classes = { ...DEFAULT_CONFIG.classes };
  for (const id of CLASS_IDS)
    classes[id] = { ...classes[id], ...BLACKOUT_CLASSES[id] };
  return { ...DEFAULT_CONFIG, classes, vision: BLACKOUT };
}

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
        hypot(base.x - at.x, base.y - at.y) / baseRange,
      );
    const cx = Math.floor(at.x / range);
    const cy = Math.floor(at.y / range);
    for (let y = cy - 1; y <= cy + 1 && closest > CLEAR; y++)
      for (let x = cx - 1; x <= cx + 1; x++)
        for (const w of watchers.get(key(x, y)) ?? [])
          closest = Math.min(closest, hypot(w.x - at.x, w.y - at.y) / range);
    return Math.min(1, (1 - closest) / (1 - CLEAR));
  };
}

/** De quanto em quanto tempo cada gangue confere se ainda vê os seus alvos. */
const LOST_CHECK_STEPS = 20;

/**
 * Quem perseguia um boneco que sumiu no escuro vai até o último lugar em que
 * ele foi visto, brigando com quem cruzar. Sem isso, a ordem de atacar seria
 * um radar. O lugar é anotado enquanto o alvo está à vista: usar a posição
 * dele depois de sumir entregaria para que lado ele correu.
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
      if (sight(prey) > 0) {
        unit.order.seen = { x: prey.x, y: prey.y };
        continue;
      }
      const { x, y } = unit.order.seen ?? unit;
      unit.order = { kind: "attackMove", x, y };
    }
  }
}
