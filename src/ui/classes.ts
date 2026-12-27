// Até 26/12/2026 se escolhia uma cor, e cada cor tinha os números que hoje são
// de uma classe. Aqui fica a troca, para ninguém perder o que já tinha
// guardado no navegador: as vitórias da Verde são agora da Serpente.

import type { ClassId } from "../sim/types";

export const OLD_COLOR: Record<ClassId, string> = {
  snake: "green",
  wolf: "gray",
  bull: "purple",
  dragon: "red",
};

/** O valor de uma classe, ou o da cor antiga se for de antes da troca. */
export const savedFor = (
  saved: Record<string, unknown>,
  cls: ClassId,
): unknown => saved[cls] ?? saved[OLD_COLOR[cls]];
