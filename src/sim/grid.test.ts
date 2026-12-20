import { describe, expect, it } from "vitest";
import { SpatialGrid } from "./grid";

describe("SpatialGrid", () => {
  it("acha só quem está dentro do raio, mesmo em quadrados vizinhos", () => {
    const grid = new SpatialGrid<{ x: number; y: number; name: string }>(50);
    const near = { x: 105, y: 100, name: "perto" };
    const acrossCell = { x: 140, y: 100, name: "outro quadrado" };
    const far = { x: 300, y: 300, name: "longe" };
    for (const item of [near, acrossCell, far]) grid.insert(item);

    expect(grid.query(100, 100, 50).map((i) => i.name)).toEqual([
      "perto",
      "outro quadrado",
    ]);
    expect(grid.query(100, 100, 10).map((i) => i.name)).toEqual(["perto"]);
  });

  it("aceita coordenadas negativas", () => {
    const grid = new SpatialGrid<{ x: number; y: number }>(50);
    const item = { x: -20, y: -70 };
    grid.insert(item);
    expect(grid.query(0, -60, 30)).toEqual([item]);
  });

  it("dá o mesmo resultado que comparar com todos", () => {
    const grid = new SpatialGrid<{ x: number; y: number }>(64);
    const items = Array.from({ length: 500 }, (_, i) => ({
      x: (i * 37) % 1000,
      y: (i * 91) % 1000,
    }));
    for (const item of items) grid.insert(item);
    const expected = items.filter(
      (p) => Math.hypot(p.x - 500, p.y - 500) <= 120,
    );
    expect(new Set(grid.query(500, 500, 120))).toEqual(new Set(expected));
  });
});
