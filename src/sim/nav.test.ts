import { describe, expect, it } from "vitest";
import { createCity, type Building, type City } from "./city";
import { moveUnits } from "./commands";
import { CLASS_IDS, DEFAULT_CONFIG, GANG_IDS } from "./config";
import { createAi, updateAi } from "./ai";
import { createOctagon } from "./map";
import { clearPath, createNavigator, walkablePoint, waypoint } from "./nav";
import type { Vec } from "./types";
import { addUnit, createWorld, step } from "./world";

const map = createOctagon(
  DEFAULT_CONFIG.map.size,
  DEFAULT_CONFIG.map.cornerCut,
);
const city = createCity(map);
const R = DEFAULT_CONFIG.unit.radius;

/** Se o boneco, com o raio inteiro (menos 0,5 de folga), está dentro de algum prédio. */
function insideBuilding(c: City, p: Vec): Building | undefined {
  const m = R - 0.5;
  return c.buildings.find(
    (b) =>
      p.x > b.x - m &&
      p.x < b.x + b.w + m &&
      p.y > b.y - m &&
      p.y < b.y + b.h + m,
  );
}

/** Um prédio grande, para cruzar com certeza. */
const tower = [...city.buildings].sort((a, b) => b.w * b.h - a.w * a.h)[0]!;

describe("caminho pela cidade", () => {
  it("vê em linha reta pela rua, mas não através de um prédio", () => {
    const left = { x: tower.x - 50, y: tower.y + tower.h / 2 };
    const right = { x: tower.x + tower.w + 50, y: tower.y + tower.h / 2 };
    expect(clearPath(city, left.x, left.y, right.x, right.y, R)).toBe(false);
    const above = tower.y - 50;
    expect(clearPath(city, left.x, above, right.x, above, R)).toBe(true);
  });

  it("vai direto quando nada tapa e contorna o prédio quando tapa", () => {
    const nav = createNavigator(city);
    const from = { x: tower.x - 50, y: tower.y + tower.h / 2 };
    const open = { x: from.x, y: tower.y - 50 };
    expect(waypoint(nav, from, open, R)).toEqual(open);

    const behind = { x: tower.x + tower.w + 50, y: from.y };
    const next = waypoint(nav, from, behind, R);
    expect(next).not.toEqual(behind);
    expect(insideBuilding(city, next)).toBeUndefined();
    expect(clearPath(city, from.x, from.y, next.x, next.y, R)).toBe(true);
  });

  it("tira do prédio um ponto mirado no meio dele", () => {
    const p = walkablePoint(
      map,
      city,
      tower.x + tower.w / 2,
      tower.y + tower.h / 2,
      R,
    );
    expect(insideBuilding(city, p)).toBeUndefined();
  });

  it("leva um boneco de uma base à outra sem entrar em prédio", () => {
    const world = createWorld(1, {
      ...DEFAULT_CONFIG,
      classes: Object.fromEntries(
        CLASS_IDS.map((id) => [
          id,
          {
            ...DEFAULT_CONFIG.classes[id],
            startingUnits: 0,
            spawnInterval: 1e6,
          },
        ]),
      ) as typeof DEFAULT_CONFIG.classes,
    });
    const from = world.bases.purple;
    const to = world.bases.gray;
    const unit = addUnit(world, "purple", from.x + 280, from.y + 280);
    const goal = { x: to.x - 280, y: to.y - 280 };
    moveUnits(world, [unit.id], goal.x, goal.y);
    // Em linha reta seriam ~5900 px; a 100 px/s, sobra tempo para contornar.
    for (let i = 0; i < 60 * 120 && unit.order.kind === "move"; i++) {
      step(world);
      expect(insideBuilding(world.city, unit)).toBeUndefined();
    }
    expect(unit.order.kind).toBe("idle");
    expect(Math.hypot(unit.x - goal.x, unit.y - goal.y)).toBeLessThan(1);
  });

  it("numa partida com as IAs brigando, ninguém entra num prédio", () => {
    const world = createWorld(7);
    const ais = GANG_IDS.map((gang) => createAi(world, gang, "normal"));
    for (let i = 0; i < 60 * 400 && !world.finished; i++) {
      for (const ai of ais) updateAi(world, ai);
      step(world);
      if (i % 30 !== 0) continue;
      for (const unit of world.units.values())
        expect(insideBuilding(world.city, unit)).toBeUndefined();
    }
  }, 60_000);
});
