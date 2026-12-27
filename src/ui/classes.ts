// Até 26/12/2026 se escolhia uma cor, e cada cor tinha os números que hoje são
// de uma classe. Aqui fica toda a troca, para ninguém perder o que já tinha
// guardado no navegador: as vitórias da Verde são agora da Serpente. Quem lê o
// armazenamento (records.ts e settings.ts) só pergunta por classes.

import { CLASS_IDS } from "../sim/config";
import type { ClassId } from "../sim/types";
import type { TrophyId } from "./records";

const OLD_COLOR: Record<ClassId, string> = {
  snake: "green",
  wolf: "gray",
  bull: "purple",
  dragon: "red",
};

const OLD_TROPHY: Partial<Record<TrophyId, string>> = {
  snakeWin: "greenWin",
  wolfWin: "grayWin",
  bullWin: "purpleWin",
  dragonWin: "redWin",
  allClasses: "allGangs",
};

/** O valor de uma classe, ou o da cor antiga se for de antes da troca. */
export const savedFor = (
  saved: Record<string, unknown>,
  cls: ClassId,
): unknown => saved[cls] ?? saved[OLD_COLOR[cls]];

/** A classe preferida, ou a da cor que se escolhia antes (`gang`). */
export const savedClass = (
  saved: Record<string, unknown>,
): ClassId | undefined =>
  CLASS_IDS.find(
    (id) => id === saved.cls || (!saved.cls && OLD_COLOR[id] === saved.gang),
  );

/** Se a conquista está na lista guardada, com o nome de hoje ou o antigo. */
export const hasTrophy = (saved: readonly unknown[], id: TrophyId): boolean =>
  saved.includes(id) || (id in OLD_TROPHY && saved.includes(OLD_TROPHY[id]));
