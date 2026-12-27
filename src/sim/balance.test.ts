import { describe, expect, it } from "vitest";
import { FIELDS, runSeeds, summarize, withOverrides } from "./balance";
import { CLASS_IDS, DEFAULT_CONFIG } from "./config";

describe("teste de equilíbrio", () => {
  it("conta vitórias, empates e partidas sem vencedor", () => {
    const one = CLASS_IDS;
    const two = ["snake", "snake", "snake", "dragon"] as const;
    const end = { finished: true, seconds: 300 };
    const report = summarize([
      { seed: 1, field: one, winner: "dragon", color: "gray", ...end },
      { seed: 2, field: two, winner: "dragon", color: "red", ...end },
      { seed: 3, field: two, winner: "snake", color: "gray", ...end },
      { seed: 4, field: one, winner: null, color: null, ...end },
      {
        ...end,
        seed: 5,
        field: one,
        winner: null,
        color: null,
        finished: false,
      },
    ]);
    expect(report.wins).toEqual({ snake: 1, wolf: 0, bull: 0, dragon: 2 });
    expect(report.seats).toEqual({ snake: 9, wolf: 3, bull: 3, dragon: 5 });
    expect(report.colors).toEqual({ green: 0, gray: 2, purple: 0, red: 1 });
    expect(report.draws).toBe(1);
    expect(report.unfinished).toBe(1);
    expect(report.averageSeconds).toBe(300);
  });

  it("troca números da configuração sem mexer no original", () => {
    const config = withOverrides(DEFAULT_CONFIG, { "classes.dragon.hp": 140 });
    expect(config.classes.dragon.hp).toBe(140);
    expect(DEFAULT_CONFIG.classes.dragon.hp).not.toBe(140);
  });

  it("caminho errado dá erro em vez de criar um campo à toa", () => {
    expect(() =>
      withOverrides(DEFAULT_CONFIG, { "classes.blue.hp": 1 }),
    ).toThrow();
    expect(() =>
      withOverrides(DEFAULT_CONFIG, { "classes.dragon": 1 }),
    ).toThrow();
  });

  it("valor que não é número finito dá erro", () => {
    for (const bad of [NaN, Infinity])
      expect(() =>
        withOverrides(DEFAULT_CONFIG, { "classes.dragon.hp": bad }),
      ).toThrow();
  });

  it("testa as 35 combinações de classes, sem repetir nenhuma", () => {
    expect(FIELDS).toHaveLength(35);
    expect(new Set(FIELDS.map((f) => [...f].sort().join())).size).toBe(35);
  });

  it("a mesma semente dá o mesmo resultado", () => {
    const options = { maxSeconds: 20 };
    expect(runSeeds([3], options)).toEqual(runSeeds([3], options));
  }, 30_000);
});
