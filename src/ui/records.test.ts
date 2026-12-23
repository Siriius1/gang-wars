import { describe, expect, it } from "vitest";
import {
  GOALS,
  TROPHY_IDS,
  addMatch,
  emptyRecords,
  loadRecords,
  newTrophies,
  saveRecords,
  type Feats,
} from "./records";

/** Uma derrota comum; cada teste troca o que importa. */
const feats = (change: Partial<Feats> = {}): Feats => ({
  gang: "green",
  difficulty: "normal",
  blackout: false,
  won: false,
  seconds: 900,
  knockouts: 20,
  bases: 0,
  homeless: false,
  arcadeSeconds: 0,
  fullyDressed: false,
  ...change,
});

/** Armazenamento de mentira, no lugar do localStorage. */
function memory(initial?: string) {
  let saved = initial ?? null;
  return {
    getItem: () => saved,
    setItem: (_: string, value: string) => void (saved = value),
  };
}

describe("conquistas", () => {
  const earned = (change: Partial<Feats>, records = emptyRecords()) =>
    newTrophies(records, feats(change));

  it("uma derrota comum não dá nada; uma vitória, sim", () => {
    expect(earned({})).toEqual([]);
    expect(earned({ won: true })).toEqual(["firstWin", "greenWin"]);
  });

  it("cada feito dá a sua", () => {
    expect(earned({ won: true, gang: "red" })).toContain("redWin");
    expect(earned({ won: true, difficulty: "hard" })).toContain("hardWin");
    expect(earned({ won: true, blackout: true })).toContain("blackoutWin");
    expect(earned({ won: true, homeless: true })).toContain("homelessWin");
    expect(earned({ won: true, seconds: GOALS.fastSeconds })).toContain(
      "fastWin",
    );
    // Estas saem no meio da partida, mesmo perdendo depois.
    expect(earned({ knockouts: GOALS.punches })).toEqual(["punches"]);
    expect(earned({ bases: GOALS.wrecker })).toEqual(["wrecker"]);
    expect(earned({ arcadeSeconds: GOALS.arcadeSeconds })).toEqual(["arcade"]);
    expect(earned({ fullyDressed: true })).toEqual(["dressed"]);
  });

  it("a mesma não sai duas vezes", () => {
    const records = emptyRecords();
    records.trophies = ["firstWin"];
    expect(earned({ won: true }, records)).toEqual(["greenWin"]);
  });

  it("as de longo prazo olham os totais", () => {
    const records = emptyRecords();
    for (const gang of ["green", "gray", "purple", "red"] as const)
      records.totals = addMatch(records.totals, feats({ gang, won: true }));
    expect(earned({}, records)).toEqual(["allGangs", "streak"]);
    records.totals = addMatch(records.totals, feats({ knockouts: 5000 }));
    expect(records.totals.streak).toBe(0);
    expect(records.totals.bestStreak).toBe(4);
    expect(earned({}, records)).toEqual(["allGangs", "legend"]);
  });
});

describe("recordes", () => {
  it("guarda a vitória mais rápida, e derrota não conta", () => {
    let { totals } = emptyRecords();
    totals = addMatch(totals, feats({ won: true, seconds: 700 }));
    totals = addMatch(totals, feats({ won: true, seconds: 820 }));
    totals = addMatch(totals, feats({ seconds: 60 }));
    expect(totals.fastest).toEqual({ easy: null, normal: 700, hard: null });
    expect(totals.wins.green).toBe(2);
    expect(totals.losses.green).toBe(1);
    expect(totals.knockouts).toBe(60);
  });

  it("salva e lê de volta", () => {
    const storage = memory();
    const records = emptyRecords();
    records.totals = addMatch(records.totals, feats({ won: true }));
    records.trophies = ["firstWin", "greenWin"];
    saveRecords(storage, records);
    expect(loadRecords(storage)).toEqual(records);
  });

  it("dado estragado volta para zero, sem quebrar o jogo", () => {
    expect(loadRecords(null)).toEqual(emptyRecords());
    expect(loadRecords(memory("{quebrado"))).toEqual(emptyRecords());
    expect(loadRecords(memory("7"))).toEqual(emptyRecords());
    const odd = loadRecords(
      memory(
        JSON.stringify({
          totals: { wins: { green: "x", red: 2 }, knockouts: -4, fastest: 3 },
          trophies: ["inventada", "redWin", 5],
        }),
      ),
    );
    expect(odd.totals.wins).toEqual({ green: 0, gray: 0, purple: 0, red: 2 });
    expect(odd.totals.knockouts).toBe(0);
    expect(odd.trophies).toEqual(["redWin"]);
    expect(TROPHY_IDS).toHaveLength(16);
  });
});
