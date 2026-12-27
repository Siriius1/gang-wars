import { describe, expect, it } from "vitest";
import { placeMurals } from "./graffiti";

const BASES = [
  { gang: "green", cls: "snake", x: 1000, y: 5800 },
  { gang: "gray", cls: "wolf", x: 5800, y: 5800 },
  { gang: "purple", cls: "bull", x: 1000, y: 1000 },
  { gang: "red", cls: "dragon", x: 5800, y: 1000 },
] as const;
const CENTER = 3400;

/** Cruzamentos numa grade de 400 em 400. */
const crossings = Array.from({ length: 17 * 17 }, (_, i) => {
  const left = (i % 17) * 400;
  const top = Math.floor(i / 17) * 400;
  return { left, top, right: left + 200, bottom: top + 200 };
});

describe("murais das gangues", () => {
  const murals = placeMurals(crossings, BASES, CENTER);

  it("cada um fica no bairro da própria gangue", () => {
    expect(murals.length).toBeGreaterThan(20);
    for (const m of murals) {
      const own = BASES.find((b) => b.gang === m.gang)!;
      for (const b of BASES)
        expect(Math.hypot(own.x - m.x, own.y - m.y)).toBeLessThanOrEqual(
          Math.hypot(b.x - m.x, b.y - m.y),
        );
    }
    expect(new Set(murals.map((m) => m.gang)).size).toBe(4);
  });

  it("a praça central fica limpa, e a cidade é sempre a mesma", () => {
    for (const m of murals)
      expect(
        Math.max(Math.abs(m.x - CENTER), Math.abs(m.y - CENTER)),
      ).toBeGreaterThan(800);
    expect(placeMurals(crossings, BASES, CENTER)).toEqual(murals);
  });
});
