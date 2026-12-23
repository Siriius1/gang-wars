import { describe, expect, it } from "vitest";
import { DAY_SECONDS, startOfDay, weatherAt } from "./atmosphere";

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 37 + 1);

describe("hora do dia e chuva", () => {
  it("a mesma semente tem sempre o mesmo céu", () => {
    expect(weatherAt(9, 321.5)).toEqual(weatherAt(9, 321.5));
  });

  it("um dia inteiro passa por sol e por noite", () => {
    for (const seed of SEEDS) {
      const lamps: number[] = [];
      for (let s = 0; s < DAY_SECONDS; s += 5)
        lamps.push(weatherAt(seed, s).lamps);
      expect(Math.min(...lamps)).toBeLessThan(0.25);
      expect(Math.max(...lamps)).toBeGreaterThan(0.95);
    }
  });

  it("a noite nunca escurece demais, e nada passa dos limites", () => {
    for (const seed of SEEDS)
      for (let s = 0; s < 1500; s += 7) {
        const w = weatherAt(seed, s);
        for (const c of w.sky) {
          expect(c).toBeGreaterThan(70);
          expect(c).toBeLessThanOrEqual(255);
        }
        for (const v of [w.lamps, w.rain, w.flash]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
  });

  it("o céu e a chuva mudam aos poucos, sem saltos", () => {
    for (const seed of SEEDS)
      for (let s = 0; s < 1200; s++) {
        const a = weatherAt(seed, s);
        const b = weatherAt(seed, s + 1);
        expect(Math.abs(a.rain - b.rain)).toBeLessThan(0.08);
        a.sky.forEach((c, i) =>
          expect(Math.abs(c - b.sky[i]!)).toBeLessThan(9),
        );
      }
  });

  it("chove em parte das partidas, e não o tempo todo", () => {
    let wet = 0;
    let total = 0;
    for (const seed of SEEDS)
      for (let s = 0; s < 720; s += 10) {
        total++;
        if (weatherAt(seed, s).rain > 0.5) wet++;
      }
    expect(wet / total).toBeGreaterThan(0.2);
    expect(wet / total).toBeLessThan(0.5);
    // A partida começa de tarde ou anoitecendo, nunca no meio da madrugada.
    for (const seed of SEEDS) {
      expect(startOfDay(seed)).toBeGreaterThan(0.4);
      expect(startOfDay(seed)).toBeLessThan(0.83);
    }
  });
});
