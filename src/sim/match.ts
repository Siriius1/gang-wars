// Partida inteira sem tela, só com IAs. Usada nos testes e, na entrega 7,
// no teste de equilíbrio (milhares de partidas com sementes diferentes).

import { createAi, updateAi } from "./ai";
import {
  DEFAULT_CONFIG,
  GANG_IDS,
  type Difficulty,
  type GameConfig,
} from "./config";
import { draft } from "./draft";
import type { ClassId, GangId, World } from "./types";
import { STEPS_PER_SECOND, createWorld, step } from "./world";

export type MatchResult = {
  winner: GangId | null;
  /** false se bateu o tempo máximo sem ninguém vencer. */
  finished: boolean;
  seconds: number;
  world: World;
};

export function playMatch(
  seed: number,
  maxSeconds = 3600,
  config: GameConfig = DEFAULT_CONFIG,
  difficulty: Difficulty = "normal",
  /** As classes em campo, em ordem qualquer: a cor de cada uma é sorteada. */
  field: readonly ClassId[] = [],
): MatchResult {
  const world = createWorld(seed, config, draft(seed, field).classes);
  const ais = GANG_IDS.map((gang) => createAi(world, gang, difficulty));
  const maxSteps = maxSeconds * STEPS_PER_SECOND;
  while (!world.finished && world.tick < maxSteps) {
    for (const ai of ais) updateAi(world, ai);
    step(world);
  }
  return {
    winner: world.winner,
    finished: world.finished,
    seconds: world.tick / STEPS_PER_SECOND,
    world,
  };
}
