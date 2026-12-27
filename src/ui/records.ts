// Conquistas e recordes, guardados no navegador: sem conta e sem servidor.
// Aqui ficam só as regras; a tela que mostra é o trophies.ts. Como nas
// preferências, o que vem do armazenamento é conferido campo a campo.

import { CLASS_IDS, DIFFICULTIES, type Difficulty } from "../sim/config";
import type { ClassId } from "../sim/types";
import { savedFor } from "./classes";

/** O que o jogador fez numa partida (até agora ou até o fim). */
export type Feats = {
  cls: ClassId;
  difficulty: Difficulty;
  blackout: boolean;
  /** true só quando a partida acabou com vitória do jogador. */
  won: boolean;
  seconds: number;
  /** Inimigos derrubados pela gangue do jogador. */
  knockouts: number;
  /** Bases que a gangue do jogador derrubou. */
  bases: number;
  /** Se a própria base caiu. */
  homeless: boolean;
  /** Segundos como dono do fliperama. */
  arcadeSeconds: number;
  /** Ataque e defesa no último nível. */
  fullyDressed: boolean;
};

export type Totals = {
  wins: Record<ClassId, number>;
  losses: Record<ClassId, number>;
  /** Das vitórias, as que foram no Difícil (não eram contadas até 24/12/2026). */
  hardWins: Record<ClassId, number>;
  /** A vitória mais rápida de cada dificuldade, em segundos. */
  fastest: Record<Difficulty, number | null>;
  /** Mais nocautes numa partida só, e a soma de todas. */
  bestKnockouts: number;
  knockouts: number;
  /** Vitórias seguidas agora, e o recorde. */
  streak: number;
  bestStreak: number;
};

export const TROPHY_IDS = [
  "firstWin",
  "snakeWin",
  "wolfWin",
  "bullWin",
  "dragonWin",
  "allClasses",
  "hardWin",
  "blackoutWin",
  "fastWin",
  "homelessWin",
  "streak",
  "punches",
  "legend",
  "wrecker",
  "arcade",
  "dressed",
] as const;
export type TrophyId = (typeof TROPHY_IDS)[number];

export type Records = { totals: Totals; trophies: TrophyId[] };

/** Os números de cada conquista, para o texto e a regra não discordarem. */
export const GOALS = {
  fastSeconds: 8 * 60,
  streak: 3,
  punches: 150,
  legend: 2000,
  wrecker: 3,
  arcadeSeconds: 5 * 60,
} as const;

type Rule = (feats: Feats, totals: Totals) => boolean;

const wonWith =
  (cls: ClassId): Rule =>
  (f) =>
    f.won && f.cls === cls;

const RULES: Record<TrophyId, Rule> = {
  firstWin: (f) => f.won,
  snakeWin: wonWith("snake"),
  wolfWin: wonWith("wolf"),
  bullWin: wonWith("bull"),
  dragonWin: wonWith("dragon"),
  allClasses: (_, t) => CLASS_IDS.every((c) => t.wins[c] > 0),
  hardWin: (f) => f.won && f.difficulty === "hard",
  blackoutWin: (f) => f.won && f.blackout,
  fastWin: (f) => f.won && f.seconds <= GOALS.fastSeconds,
  homelessWin: (f) => f.won && f.homeless,
  streak: (_, t) => t.streak >= GOALS.streak,
  punches: (f) => f.knockouts >= GOALS.punches,
  legend: (_, t) => t.knockouts >= GOALS.legend,
  wrecker: (f) => f.bases >= GOALS.wrecker,
  arcade: (f) => f.arcadeSeconds >= GOALS.arcadeSeconds,
  dressed: (f) => f.fullyDressed,
};

export function emptyRecords(): Records {
  return {
    totals: {
      wins: { snake: 0, wolf: 0, bull: 0, dragon: 0 },
      losses: { snake: 0, wolf: 0, bull: 0, dragon: 0 },
      hardWins: { snake: 0, wolf: 0, bull: 0, dragon: 0 },
      fastest: { easy: null, normal: null, hard: null },
      bestKnockouts: 0,
      knockouts: 0,
      streak: 0,
      bestStreak: 0,
    },
    trophies: [],
  };
}

/** Soma uma partida terminada (ou perdida) aos totais. */
export function addMatch(totals: Totals, feats: Feats): Totals {
  const { cls, difficulty, won, seconds, knockouts } = feats;
  const side = won ? "wins" : "losses";
  const streak = won ? totals.streak + 1 : 0;
  const best = totals.fastest[difficulty];
  return {
    ...totals,
    [side]: { ...totals[side], [cls]: totals[side][cls] + 1 },
    hardWins:
      won && difficulty === "hard"
        ? { ...totals.hardWins, [cls]: totals.hardWins[cls] + 1 }
        : totals.hardWins,
    fastest: won
      ? {
          ...totals.fastest,
          [difficulty]: best === null ? seconds : Math.min(best, seconds),
        }
      : totals.fastest,
    bestKnockouts: Math.max(totals.bestKnockouts, knockouts),
    knockouts: totals.knockouts + knockouts,
    streak,
    bestStreak: Math.max(totals.bestStreak, streak),
  };
}

/** As conquistas que acabaram de sair, na ordem da lista. */
export function newTrophies(records: Records, feats: Feats): TrophyId[] {
  return TROPHY_IDS.filter(
    (id) => !records.trophies.includes(id) && RULES[id](feats, records.totals),
  );
}

// ------------------------------------------------------- no navegador

const KEY = "gang-wars:records";
type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

/** Os nomes de quando se escolhia a cor (ver classes.ts). */
const OLD_TROPHY: Partial<Record<TrophyId, string>> = {
  snakeWin: "greenWin",
  wolfWin: "grayWin",
  bullWin: "purpleWin",
  dragonWin: "redWin",
  allClasses: "allGangs",
};

const count = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
const object = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};

export function loadRecords(storage: Storage | null): Records {
  const records = emptyRecords();
  let saved: Record<string, unknown>;
  try {
    saved = object(JSON.parse(storage?.getItem(KEY) ?? "null"));
  } catch {
    return records;
  }
  const { totals } = records;
  const t = object(saved.totals);
  for (const side of ["wins", "losses", "hardWins"] as const)
    for (const cls of CLASS_IDS)
      totals[side][cls] = count(savedFor(object(t[side]), cls));
  for (const level of DIFFICULTIES)
    totals.fastest[level] = count(object(t.fastest)[level]) || null;
  totals.bestKnockouts = count(t.bestKnockouts);
  totals.knockouts = count(t.knockouts);
  totals.streak = count(t.streak);
  totals.bestStreak = count(t.bestStreak);
  if (Array.isArray(saved.trophies)) {
    const owned = saved.trophies as unknown[];
    records.trophies = TROPHY_IDS.filter(
      (id) => owned.includes(id) || owned.includes(OLD_TROPHY[id]),
    );
  }
  return records;
}

export function saveRecords(storage: Storage | null, records: Records): void {
  try {
    storage?.setItem(KEY, JSON.stringify(records));
  } catch {
    // Navegação privada ou armazenamento cheio: a partida segue sem guardar.
  }
}
