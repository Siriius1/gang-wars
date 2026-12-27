// O sorteio do começo da partida: quem fica com qual cor e com qual classe.
// A cor é só o uniforme (e o canto do mapa); quem define os números é a
// classe. As pessoas escolhem a delas; a de cada computador é sorteada entre
// as quatro. Qualquer uma pode repetir.

import { CLASS_IDS, GANG_IDS } from "./config";
import { createRandom, type Random } from "./random";
import type { ClassId, GangId } from "./types";

export type Draft = {
  /** A cor de cada pessoa, na ordem das escolhas. */
  gangs: GangId[];
  classes: Record<GangId, ClassId>;
};

/**
 * Sai da semente, então no online todos chegam ao mesmo resultado sozinhos.
 * Outro sorteio, e não o da partida: a semente vai trocada para as cores não
 * andarem juntas com o que as IAs sorteiam em seguida.
 * De 0 pessoas (assistindo) a uma por gangue.
 */
export function draft(seed: number, picks: readonly ClassId[]): Draft {
  if (picks.length > GANG_IDS.length)
    throw new RangeError(`São ${GANG_IDS.length} gangues, não ${picks.length}`);
  const random = createRandom(seed ^ 0x5eed);
  const gangs = shuffled(GANG_IDS, random);
  const classes = {} as Record<GangId, ClassId>;
  gangs.forEach((gang, i) => {
    classes[gang] = picks[i] ?? CLASS_IDS[random.int(0, CLASS_IDS.length - 1)]!;
  });
  return { gangs: gangs.slice(0, picks.length), classes };
}

/** Fisher-Yates: todas as ordens com a mesma chance. */
function shuffled<T>(items: readonly T[], random: Random): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = random.int(0, i);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}
