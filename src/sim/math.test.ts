import { describe, expect, it } from "vitest";
import { hypot, pow } from "./math";

describe("contas iguais em qualquer navegador", () => {
  it("hypot é o comprimento do vetor", () => {
    expect(hypot(3, 4)).toBe(5);
    expect(hypot(-5, 12)).toBe(13);
    expect(hypot(0, 0)).toBe(0);
  });

  it("pow bate com o Math.pow", () => {
    for (const base of [1e-6, 0.03, 0.5, 0.749, 1, 1.5, 2, 9.7, 1234.5, 8e7])
      for (const exponent of [-2.3, -1, 0, 0.5, 0.83, 1, 1.4, 3]) {
        const right = Math.pow(base, exponent);
        expect(Math.abs(pow(base, exponent) / right - 1)).toBeLessThan(1e-12);
      }
    expect(pow(0, 1.2)).toBe(0);
  });
});
