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

  it("de 0 a 4 pessoas, as quatro gangues têm classe; mais que isso é erro", () => {
    const five: ClassId[] = ["wolf", "wolf", "snake", "bull", "dragon"];
    for (let people = 0; people <= 4; people++)
      for (const seed of seeds.slice(0, 100)) {
        const { gangs, classes } = draft(seed, five.slice(0, people));
        expect(gangs).toHaveLength(people);
        expect(new Set(gangs).size).toBe(people);
        expect(gangs.map((g) => classes[g])).toEqual(five.slice(0, people));
        for (const gang of GANG_IDS) expect(CLASS_IDS).toContain(classes[gang]);
      }
    expect(() => draft(1, five)).toThrow(RangeError);
  });

  it("o computador sorteia entre as quatro, com a mesma chance", () => {
    const count = { snake: 0, wolf: 0, bull: 0, dragon: 0 };
    let same = 0;
    for (const seed of seeds) {
      const { gangs, classes } = draft(seed, ["wolf"]);
      const theirs = GANG_IDS.filter((g) => !gangs.includes(g)).map(
        (g) => classes[g],
      );
      for (const cls of theirs) count[cls]++;
      if (new Set(theirs).size === 1) same++;
    }
    // São 12000 lugares: 3000 para cada classe, a do jogador inclusive.
    for (const cls of CLASS_IDS)
      expect(Math.abs(count[cls] - 3000)).toBeLessThan(200);
    // Um não influencia o outro: três iguais em 1 de cada 16 partidas.
    expect(Math.abs(same - 250)).toBeLessThan(70);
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
