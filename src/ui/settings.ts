// Escolhas do jogador no menu (idioma, gangue e dificuldade), guardadas no
// navegador para a próxima visita. O que vem do armazenamento é conferido
// campo a campo: um valor velho ou mexido à mão volta para o padrão, em vez
// de quebrar o jogo.

import { DIFFICULTIES, GANG_IDS, type Difficulty } from "../sim/config";
import type { GangId } from "../sim/types";
import type { Lang } from "./i18n";
import { LOOK_IDS, noLooks, type LookId, type Looks } from "./looks";

export type Prefs = {
  lang: Lang;
  gang: GangId;
  difficulty: Difficulty;
  /** Modo às escuras: cada um só vê em volta dos próprios bonecos. */
  blackout: boolean;
  /** O visual escolhido para cada gangue (vale se já foi ganho). */
  looks: Looks;
  /** Já abriu o tutorial: o convite do menu para de piscar. */
  taught: boolean;
  /** Volumes de 0 a 1. Os padrões são baixos de propósito. */
  sound: number;
  music: number;
};

const KEY = "gang-wars:prefs";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

export function loadPrefs(storage: Storage | null, defaultLang: Lang): Prefs {
  const prefs: Prefs = {
    lang: defaultLang,
    gang: "green",
    difficulty: "normal",
    blackout: false,
    looks: noLooks(),
    taught: false,
    sound: 0.5,
    music: 0.4,
  };
  let saved: unknown;
  try {
    saved = JSON.parse(storage?.getItem(KEY) ?? "null");
  } catch {
    return prefs;
  }
  if (typeof saved !== "object" || saved === null) return prefs;
  const s = saved as Record<string, unknown>;
  if (s.lang === "pt" || s.lang === "en") prefs.lang = s.lang;
  if (GANG_IDS.includes(s.gang as GangId)) prefs.gang = s.gang as GangId;
  if (DIFFICULTIES.includes(s.difficulty as Difficulty))
    prefs.difficulty = s.difficulty as Difficulty;
  if (typeof s.blackout === "boolean") prefs.blackout = s.blackout;
  if (typeof s.looks === "object" && s.looks !== null) {
    const looks = s.looks as Record<string, unknown>;
    for (const gang of GANG_IDS)
      if (LOOK_IDS.includes(looks[gang] as LookId))
        prefs.looks[gang] = looks[gang] as LookId;
  }
  if (typeof s.taught === "boolean") prefs.taught = s.taught;
  if (isVolume(s.sound)) prefs.sound = s.sound;
  if (isVolume(s.music)) prefs.music = s.music;
  return prefs;
}

const isVolume = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= 1;

export function savePrefs(storage: Storage | null, prefs: Prefs): void {
  try {
    storage?.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Navegação privada ou armazenamento cheio: só não lembra da escolha.
  }
}
