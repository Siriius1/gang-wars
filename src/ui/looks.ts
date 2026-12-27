// Os visuais que se ganha jogando: o que o boneco leva na cabeça. São só
// aparência, sem vantagem nenhuma na briga. Ficam na cabeça porque é a parte
// do corpo que a loja não veste (ela usa os punhos, a jaqueta e o calçado).
// Aqui ficam só as regras; a peça é desenhada pelo fighter.ts.

import { CLASS_IDS } from "../sim/config";
import type { ClassId, GangId } from "../sim/types";
import type { Totals } from "./records";

/** Do mais fácil ao mais difícil. "none" é a cabeça de sempre. */
export const LOOK_IDS = ["none", "band", "mask", "legend"] as const;
export type LookId = (typeof LOOK_IDS)[number];
export type EarnedLook = Exclude<LookId, "none">;

/**
 * Uma peça na cabeça de um boneco. Ela é da classe (a cobra, o lobo), e a cor
 * é a que a gangue tiver na partida.
 */
export type Worn = "none" | `${ClassId}-${EarnedLook}`;
export const wear = (cls: ClassId, look: LookId): Worn =>
  look === "none" ? look : `${cls}-${look}`;

/** O visual de cada gangue nesta partida. */
export type Looks = Record<GangId, Worn>;
/** O visual escolhido para cada classe. */
export type LookChoices = Record<ClassId, LookId>;

export const noLooks = (): Looks => ({
  green: "none",
  gray: "none",
  purple: "none",
  red: "none",
});

/** Os números de cada visual, para o texto e a regra não discordarem. */
export const LOOK_GOALS: Record<EarnedLook, number> = {
  /** Partidas jogadas até o fim, com qualquer classe. */
  band: 15,
  /** Vitórias com a classe. */
  mask: 5,
  /** Vitórias no Difícil com a classe. */
  legend: 3,
};

/** Quanto falta para um visual: feito e meta. */
export type Progress = { done: number; goal: number };

export function lookProgress(
  totals: Totals,
  cls: ClassId,
  look: EarnedLook,
): Progress {
  const goal = LOOK_GOALS[look];
  const done = {
    // Vale para as quatro: jogar é o mesmo caminho para qualquer uma.
    band: CLASS_IDS.reduce((n, c) => n + totals.wins[c] + totals.losses[c], 0),
    mask: totals.wins[cls],
    legend: totals.hardWins[cls],
  }[look];
  return { done: Math.min(done, goal), goal };
}

export function lookUnlocked(
  totals: Totals,
  cls: ClassId,
  look: LookId,
): boolean {
  if (look === "none") return true;
  const { done, goal } = lookProgress(totals, cls, look);
  return done >= goal;
}

/**
 * O que a classe veste de fato: a escolha guardada só vale se já foi ganha
 * (os recordes podem ter sido apagados, ou a escolha mexida à mão).
 */
export function wornLook(
  totals: Totals,
  looks: LookChoices,
  cls: ClassId,
): LookId {
  return lookUnlocked(totals, cls, looks[cls]) ? looks[cls] : "none";
}

export type NewLook = { cls: ClassId; look: EarnedLook };

/** Os visuais que uma partida liberou, comparando os totais antes e depois. */
export function newLooks(before: Totals, after: Totals): NewLook[] {
  return CLASS_IDS.flatMap((cls) =>
    LOOK_IDS.flatMap((look) =>
      look !== "none" &&
      !lookUnlocked(before, cls, look) &&
      lookUnlocked(after, cls, look)
        ? [{ cls, look }]
        : [],
    ),
  );
}
