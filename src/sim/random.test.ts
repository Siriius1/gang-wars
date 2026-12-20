import { describe, expect, it } from "vitest";
import { createRandom } from "./random";

function take(seed: number, count: number): number[] {
  const random = createRandom(seed);
  return Array.from({ length: count }, () => random.next());
}

describe("createRandom", () => {
  it("repete a mesma sequência com a mesma semente", () => {
    expect(take(42, 20)).toEqual(take(42, 20));
  });

  it("gera sequências diferentes com sementes diferentes", () => {
    expect(take(1, 20)).not.toEqual(take(2, 20));
  });

  it("fica sempre em [0, 1)", () => {
    for (const value of take(7, 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("int cobre as duas pontas do intervalo e nada fora dele", () => {
    const random = createRandom(3);
    const seen = new Set<number>();
    for (let i = 0; i < 1_000; i++) seen.add(random.int(1, 6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
