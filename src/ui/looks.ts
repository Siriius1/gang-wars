// Os visuais que se ganha jogando: o que o boneco leva na cabeça. São só
// aparência, sem vantagem nenhuma na briga. Ficam na cabeça porque é a parte
// do corpo que a loja não veste (ela usa os punhos, a jaqueta e o calçado).
// Aqui ficam só as regras; a peça é desenhada pelo fighter.ts.

import { GANG_IDS } from "../sim/config";
import type { GangId } from "../sim/types";
import type { Totals } from "./records";

/** Do mais fácil ao mais difícil. "none" é a cabeça de sempre. */
export const LOOK_IDS = ["none", "band", "mask", "legend"] as const;
export type LookId = (typeof LOOK_IDS)[number];
export type EarnedLook = Exclude<LookId, "none">;

/** O visual de cada gangue nesta partida. */
export type Looks = Record<GangId, LookId>;

export const noLooks = (): Looks => ({
  green: "none",
  gray: "none",
  purple: "none",
  red: "none",
});

/** Os números de cada visual, para o texto e a regra não discordarem. */
export const LOOK_GOALS: Record<EarnedLook, number> = {
  /** Partidas jogadas até o fim, com qualquer gangue. */
  band: 15,
  /** Vitórias com a gangue. */
  mask: 5,
  /** Vitórias no Difícil com a gangue. */
  legend: 3,
};

/** Quanto falta para um visual: feito e meta. */
export type Progress = { done: number; goal: number };

export function lookProgress(
  totals: Totals,
  gang: GangId,
  look: EarnedLook,
): Progress {
  const goal = LOOK_GOALS[look];
  const done = {
    // Vale para as quatro: jogar é o mesmo caminho para qualquer uma.
    band: GANG_IDS.reduce((n, g) => n + totals.wins[g] + totals.losses[g], 0),
    mask: totals.wins[gang],
    legend: totals.hardWins[gang],
  }[look];
  return { done: Math.min(done, goal), goal };
}

export function lookUnlocked(
  totals: Totals,
  gang: GangId,
  look: LookId,
): boolean {
  if (look === "none") return true;
  const { done, goal } = lookProgress(totals, gang, look);
  return done >= goal;
}

/**
 * O que a gangue veste de fato: a escolha guardada só vale se já foi ganha
 * (os recordes podem ter sido apagados, ou a escolha mexida à mão).
 */
export function wornLook(totals: Totals, looks: Looks, gang: GangId): LookId {
  return lookUnlocked(totals, gang, looks[gang]) ? looks[gang] : "none";
}

export type NewLook = { gang: GangId; look: EarnedLook };

/** Os visuais que uma partida liberou, comparando os totais antes e depois. */
export function newLooks(before: Totals, after: Totals): NewLook[] {
  return GANG_IDS.flatMap((gang) =>
    LOOK_IDS.flatMap((look) =>
      look !== "none" &&
      !lookUnlocked(before, gang, look) &&
      lookUnlocked(after, gang, look)
        ? [{ gang, look }]
        : [],
    ),
  );
}
