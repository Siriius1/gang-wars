// Teste de equilíbrio: muitas partidas só de IAs, com sementes diferentes, e
// a taxa de vitória de cada classe. A meta é ficar perto de 25% para cada
// lugar, em qualquer combinação: com duas Serpentes em campo, uma Serpente
// qualquer deve ganhar 25%, e as duas juntas, 50%.
// Aqui fica só a parte que não depende do Node; o scripts/balance.mjs divide
// as sementes entre os núcleos do processador e imprime o resultado.

import {
  DEFAULT_CONFIG,
  CLASS_IDS,
  type Difficulty,
  type GameConfig,
} from "./config";
import { playMatch } from "./match";
import type { ClassId, GangId } from "./types";

export type MatchSummary = {
  seed: number;
  /** As quatro classes em campo, em ordem (CLASS_IDS). */
  field: readonly ClassId[];
  winner: ClassId | null;
  /** A cor que ganhou: tem que dar no mesmo para todas. */
  color: GangId | null;
  finished: boolean;
  seconds: number;
};

export type BalanceOptions = {
  config?: GameConfig;
  difficulty?: Difficulty;
  /** Tempo máximo de cada partida, em segundos de jogo. */
  maxSeconds?: number;
  /**
   * one: as quatro classes, uma de cada, como jogando sozinho.
   * mix: todas as combinações, em rodízio pela semente, como com amigos.
   */
  field?: "one" | "mix";
};

/** As 35 combinações de quatro classes, podendo repetir. */
export const FIELDS: readonly (readonly ClassId[])[] = CLASS_IDS.flatMap(
  (a, i) =>
    CLASS_IDS.slice(i).flatMap((b, j) =>
      CLASS_IDS.slice(i + j).flatMap((c, k) =>
        CLASS_IDS.slice(i + j + k).map((d) => [a, b, c, d]),
      ),
    ),
);

export function runSeeds(
  seeds: readonly number[],
  options: BalanceOptions = {},
): MatchSummary[] {
  return seeds.map((seed) => {
    const field =
      options.field === "mix" ? FIELDS[seed % FIELDS.length]! : CLASS_IDS;
    const result = playMatch(
      seed,
      options.maxSeconds ?? 3600,
      options.config ?? DEFAULT_CONFIG,
      options.difficulty ?? "normal",
      field,
    );
    return {
      seed,
      field,
      winner: result.winner && result.world.classes[result.winner],
      color: result.winner,
      finished: result.finished,
      seconds: result.seconds,
    };
  });
}

export type BalanceReport = {
  matches: number;
  wins: Record<ClassId, number>;
  /** Quantos lugares a classe ocupou, somando as partidas. */
  seats: Record<ClassId, number>;
  colors: Record<GangId, number>;
  /** Terminaram sem ninguém vivo. */
  draws: number;
  /** Bateram o tempo máximo sem vencedor. */
  unfinished: number;
  averageSeconds: number;
};

export function summarize(results: readonly MatchSummary[]): BalanceReport {
  const wins = { snake: 0, wolf: 0, bull: 0, dragon: 0 };
  const seats = { snake: 0, wolf: 0, bull: 0, dragon: 0 };
  const colors = { green: 0, gray: 0, purple: 0, red: 0 };
  let draws = 0;
  let unfinished = 0;
  let seconds = 0;
  for (const r of results) {
    for (const id of r.field) seats[id]++;
    if (r.color) colors[r.color]++;
    if (r.winner) wins[r.winner]++;
    else if (r.finished) draws++;
    else unfinished++;
    seconds += r.seconds;
  }
  return {
    matches: results.length,
    wins,
    seats,
    colors,
    draws,
    unfinished,
    averageSeconds: results.length ? seconds / results.length : 0,
  };
}

/**
 * Cópia da configuração com alguns números trocados, para experimentar sem
 * editar o arquivo: { "classes.dragon.hp": 140 }. Caminho errado dá erro, em vez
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

/** Para a tabela: as classes na ordem de sempre. */
export const REPORT_ORDER: readonly ClassId[] = CLASS_IDS;
