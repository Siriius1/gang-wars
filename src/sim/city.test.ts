import { describe, expect, it } from "vitest";
import { createCity, TILE, tileIndex, type City } from "./city";
import { DEFAULT_CONFIG } from "./config";
import { basePositions, createOctagon } from "./map";
import { distanceField, createNavigator } from "./nav";

const { size, cornerCut, baseOffset } = DEFAULT_CONFIG.map;
const map = createOctagon(size, cornerCut);
const city = createCity(map);
const kindAt = (c: City, x: number, y: number): number =>
  c.tiles[y * c.cols + x]!;

describe("cidade", () => {
  it("é espelhada nos dois eixos, para nenhuma gangue ter vantagem", () => {
    const n = city.cols;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const kind = kindAt(city, x, y);
        expect(kindAt(city, n - 1 - x, y)).toBe(kind);
        expect(kindAt(city, x, n - 1 - y)).toBe(kind);
      }
    }
  });

  it("põe cada base numa praça aberta, com folga para a arte e a saída", () => {
    const bases = basePositions(map, baseOffset);
    for (const base of Object.values(bases)) {
      // O terreno desenhado da base mais a calçada em volta.
      const reach = DEFAULT_CONFIG.base.size / 2 + 30;
      for (let dy = -reach; dy <= reach; dy += 10) {
        for (let dx = -reach; dx <= reach; dx += 10) {
          const i = tileIndex(city, base.x + dx, base.y + dy);
          expect(city.tiles[i]).toBe(TILE.plaza);
        }
      }
    }
  });

  it("liga todas as ruas: de qualquer casa livre se chega à praça central", () => {
    const nav = createNavigator(city);
    const square = tileIndex(city, map.center, map.center - 3 * city.tile);
    const field = distanceField(nav, square);
    for (let i = 0; i < city.tiles.length; i++) {
      const kind = city.tiles[i];
      if (kind === TILE.building || kind === TILE.water) continue;
      expect(field[i]).toBeLessThan(0xffff);
    }
  });

  it("põe o marco no meio exato, à mesma distância das quatro bases", () => {
    const mark = city.landmark!;
    expect(mark.x + mark.w / 2).toBe(map.center);
    expect(mark.y + mark.h / 2).toBe(map.center);
    // Andando pela rua, e não em linha reta: o caminho também é igual.
    const nav = createNavigator(city);
    const door = (side: number): Uint16Array =>
      distanceField(
        nav,
        tileIndex(city, map.center, map.center + side * (mark.h / 2 + 50)),
      );
    const walks = Object.values(basePositions(map, baseOffset)).map((b) => {
      const near = b.y < map.center ? door(-1) : door(1);
      return near[tileIndex(city, b.x, b.y)]!;
    });
    // Uma casa de folga: a porta fica entre duas colunas do meio.
    expect(Math.max(...walks) - Math.min(...walks)).toBeLessThanOrEqual(10);
    expect(createCity(map, false).landmark).toBeUndefined();
  });

  it("separa os prédios por pelo menos uma rua", () => {
    for (const a of city.buildings) {
      for (const b of city.buildings) {
        if (a === b) continue;
        const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
        const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
        expect(Math.max(gapX, gapY)).toBeGreaterThanOrEqual(city.tile);
      }
    }
  });

  it("dá um id a cada prédio e marca as casas dele", () => {
    city.buildings.forEach((b, id) => {
      expect(b.id).toBe(id);
      const i = tileIndex(city, b.x + b.w / 2, b.y + b.h / 2);
      expect(city.buildingAt[i]).toBe(id);
    });
    expect(city.buildings.length).toBeGreaterThan(50);
  });

  it("sem prédios, sobra a mesma grade só de ruas", () => {
    const empty = createCity(map, false);
    expect(empty.buildings).toHaveLength(0);
    expect(empty.tiles.includes(TILE.building)).toBe(false);
  });
});
