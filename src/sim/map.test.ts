import { describe, expect, it } from "vitest";
import { basePositions, clampToMap, createOctagon, isInside } from "./map";

const map = createOctagon(1000, 0.2);

describe("octógono", () => {
  it("contém o centro e o meio das bordas retas", () => {
    expect(isInside(map, 500, 500)).toBe(true);
    expect(isInside(map, 500, 0)).toBe(true);
    expect(isInside(map, 1000, 500)).toBe(true);
  });

  it("não contém os cantos cortados", () => {
    expect(isInside(map, 0, 0)).toBe(false);
    expect(isInside(map, 1000, 1000)).toBe(false);
    // Logo depois da borda diagonal (|dx| + |dy| = 800 no limite).
    expect(isInside(map, 500 + 401, 500 + 401)).toBe(false);
    expect(isInside(map, 500 + 399, 500 + 399)).toBe(true);
  });

  it("a margem encolhe o octógono por dentro", () => {
    expect(isInside(map, 995, 500)).toBe(true);
    expect(isInside(map, 995, 500, 8)).toBe(false);
  });

  it("clampToMap deixa um ponto de dentro onde está", () => {
    expect(clampToMap(map, 600, 300)).toEqual({ x: 600, y: 300 });
  });

  it("clampToMap traz pontos de fora para dentro", () => {
    for (const [x, y] of [
      [-500, -500],
      [2000, 500],
      [1000, 0],
      [500, -50],
      [960, 980],
    ] as const) {
      const p = clampToMap(map, x, y, 8);
      expect(isInside(map, p.x, p.y, 8)).toBe(true);
    }
  });

  it("põe uma base perto de cada canto, todas dentro e na mesma distância do centro", () => {
    const positions = Object.values(basePositions(map, 0.31));
    expect(positions).toHaveLength(4);
    for (const p of positions) {
      expect(isInside(map, p.x, p.y, 80)).toBe(true);
      expect(Math.hypot(p.x - 500, p.y - 500)).toBeCloseTo(310 * Math.SQRT2);
    }
  });
});
