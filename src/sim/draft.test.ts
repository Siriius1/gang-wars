import { describe, expect, it } from "vitest";
import { CLASS_IDS, GANG_IDS } from "./config";
import { draft } from "./draft";
import type { ClassId } from "./types";

const seeds = Array.from({ length: 4000 }, (_, i) => i + 1);

describe("sorteio de cores e classes", () => {
  it("cada um recebe a classe que escolheu, mesmo repetida", () => {
    const picks: ClassId[] = ["dragon", "dragon", "wolf"];
    for (const seed of seeds.slice(0, 200)) {
      const { gangs, classes } = draft(seed, picks);
      expect(new Set(gangs).size).toBe(3);
      expect(gangs.map((g) => classes[g])).toEqual(picks);
    }
    const all = draft(5, ["bull", "bull", "bull", "bull"]);
    expect(Object.values(all.classes)).toEqual(Array(4).fill("bull"));
  });

  it("o computador fica só com as que sobraram, sem repetir", () => {
    for (const seed of seeds.slice(0, 200)) {
      const { gangs, classes } = draft(seed, ["snake", "snake"]);
      const rest = GANG_IDS.filter((g) => !gangs.includes(g));
      const theirs = rest.map((g) => classes[g]);
      expect(theirs).not.toContain("snake");
      expect(new Set(theirs).size).toBe(2);
      // Sozinho: as quatro classes em campo.
      const solo = Object.values(draft(seed, ["wolf"]).classes);
      expect([...solo].sort()).toEqual([...CLASS_IDS].sort());
    }
  });

  it("qualquer classe cai em qualquer cor, com a mesma chance", () => {
    for (const pick of CLASS_IDS) {
      const count = { green: 0, gray: 0, purple: 0, red: 0 };
      for (const seed of seeds) count[draft(seed, [pick]).gangs[0]!]++;
      // 25% de 4000, com folga para o acaso.
      for (const gang of GANG_IDS)
        expect(Math.abs(count[gang] - 1000)).toBeLessThan(120);
    }
  });

  it("a mesma semente dá sempre o mesmo sorteio", () => {
    expect(draft(77, ["bull"])).toEqual(draft(77, ["bull"]));
  });
});
