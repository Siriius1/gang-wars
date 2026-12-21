// Teste de equilíbrio: muitas partidas só de IAs, com sementes diferentes, e
// a taxa de vitória de cada gangue. A meta é ficar perto de 25% para cada.
// Aqui fica só a parte que não depende do Node; o scripts/balance.mjs divide
// as sementes entre os núcleos do processador e imprime o resultado.

import {
  DEFAULT_CONFIG,
  GANG_IDS,
  type Difficulty,
  type GameConfig,
} from "./config";
import { playMatch } from "./match";
import type { GangId } from "./types";

export type MatchSummary = {
  seed: number;
  winner: GangId | null;
  finished: boolean;
  seconds: number;
};

export type BalanceOptions = {
  config?: GameConfig;
  difficulty?: Difficulty;
  /** Tempo máximo de cada partida, em segundos de jogo. */
  maxSeconds?: number;
};

export function runSeeds(
  seeds: readonly number[],
  options: BalanceOptions = {},
): MatchSummary[] {
  return seeds.map((seed) => {
    const result = playMatch(
      seed,
      options.maxSeconds ?? 3600,
      options.config ?? DEFAULT_CONFIG,
      options.difficulty ?? "normal",
    );
    return {
      seed,
      winner: result.winner,
      finished: result.finished,
      seconds: result.seconds,
    };
  });
}

export type BalanceReport = {
  matches: number;
  wins: Record<GangId, number>;
  /** Terminaram sem ninguém vivo. */
  draws: number;
  /** Bateram o tempo máximo sem vencedor. */
  unfinished: number;
  averageSeconds: number;
};

export function summarize(results: readonly MatchSummary[]): BalanceReport {
  const wins = { green: 0, gray: 0, purple: 0, red: 0 };
  let draws = 0;
  let unfinished = 0;
  let seconds = 0;
  for (const r of results) {
    if (r.winner) wins[r.winner]++;
    else if (r.finished) draws++;
    else unfinished++;
    seconds += r.seconds;
  }
  return {
    matches: results.length,
    wins,
    draws,
    unfinished,
    averageSeconds: results.length ? seconds / results.length : 0,
  };
}

/**
 * Cópia da configuração com alguns números trocados, para experimentar sem
 * editar o arquivo: { "gangs.red.hp": 140 }. Caminho errado dá erro, em vez
 * de criar um campo que ninguém lê.
 */
export function withOverrides(
  config: GameConfig,
  overrides: Record<string, number>,
): GameConfig {
  const copy = structuredClone(config);
  for (const [path, value] of Object.entries(overrides)) {
    const keys = path.split(".");
    const last = keys.pop();
    let node: unknown = copy;
    for (const key of keys) {
      node =
        typeof node === "object" && node !== null
          ? (node as Record<string, unknown>)[key]
          : undefined;
    }
    if (
      !last ||
      typeof node !== "object" ||
      node === null ||
      typeof (node as Record<string, unknown>)[last] !== "number"
    )
      throw new Error(`Configuração sem o número "${path}"`);
    if (!Number.isFinite(value))
      throw new Error(`Valor inválido para "${path}": ${value}`);
    (node as Record<string, number>)[last] = value;
  }
  return copy;
}

/** Para a tabela: as gangues na ordem de sempre. */
export const REPORT_ORDER: readonly GangId[] = GANG_IDS;
