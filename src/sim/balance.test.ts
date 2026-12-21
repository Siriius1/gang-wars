import { describe, expect, it } from "vitest";
import { runSeeds, summarize, withOverrides } from "./balance";
import { DEFAULT_CONFIG } from "./config";

describe("teste de equilíbrio", () => {
  it("conta vitórias, empates e partidas sem vencedor", () => {
    const report = summarize([
      { seed: 1, winner: "red", finished: true, seconds: 100 },
      { seed: 2, winner: "red", finished: true, seconds: 200 },
      { seed: 3, winner: "green", finished: true, seconds: 300 },
      { seed: 4, winner: null, finished: true, seconds: 400 },
      { seed: 5, winner: null, finished: false, seconds: 500 },
    ]);
    expect(report.wins).toEqual({ green: 1, gray: 0, purple: 0, red: 2 });
    expect(report.draws).toBe(1);
    expect(report.unfinished).toBe(1);
    expect(report.averageSeconds).toBe(300);
  });

  it("troca números da configuração sem mexer no original", () => {
    const config = withOverrides(DEFAULT_CONFIG, { "gangs.red.hp": 140 });
    expect(config.gangs.red.hp).toBe(140);
    expect(DEFAULT_CONFIG.gangs.red.hp).not.toBe(140);
  });

  it("caminho errado dá erro em vez de criar um campo à toa", () => {
    expect(() =>
      withOverrides(DEFAULT_CONFIG, { "gangs.blue.hp": 1 }),
    ).toThrow();
    expect(() => withOverrides(DEFAULT_CONFIG, { "gangs.red": 1 })).toThrow();
  });

  it("valor que não é número finito dá erro", () => {
    for (const bad of [NaN, Infinity])
      expect(() =>
        withOverrides(DEFAULT_CONFIG, { "gangs.red.hp": bad }),
      ).toThrow();
  });

  it("a mesma semente dá o mesmo resultado", () => {
    const options = { maxSeconds: 20 };
    expect(runSeeds([3], options)).toEqual(runSeeds([3], options));
  }, 30_000);
});
