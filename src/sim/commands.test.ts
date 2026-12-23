import { describe, expect, it } from "vitest";
import { ruleTestConfig } from "./testConfig";
import { attack, attackMove, moveUnits } from "./commands";
import { DEFAULT_CONFIG } from "./config";
import { isInside } from "./map";
import type { World } from "./types";
import { addUnit, createWorld, step } from "./world";

const emptyConfig = ruleTestConfig;

function run(world: World, steps: number): void {
  for (let i = 0; i < steps; i++) step(world);
}

const C = DEFAULT_CONFIG.map.size / 2;

describe("moveUnits", () => {
  it("o boneco chega ao destino na velocidade certa e fica parado lá", () => {
    const world = createWorld(1, emptyConfig());
    const unit = addUnit(world, "green", C, C);
    moveUnits(world, [unit.id], C + 500, C);
    run(world, 370); // 500 px a 80 px/s = 6,25 s = 375 passos
    expect(unit.x).toBeLessThan(C + 500);
    run(world, 10);
    expect(unit.x).toBeCloseTo(C + 500);
    expect(unit.order.kind).toBe("idle");
  });

  it("um grupo se espalha em formação, sem dois bonecos no mesmo ponto", () => {
    const world = createWorld(1, emptyConfig());
    const ids = Array.from(
      { length: 9 },
      (_, i) => addUnit(world, "gray", C + i * 30, C).id,
    );
    moveUnits(world, ids, C, C - 600);
    const targets = ids.map((id) => {
      const order = world.units.get(id)?.order;
      if (order?.kind !== "move") throw new Error("ordem errada");
      return order;
    });
    for (const a of targets) {
      for (const b of targets) {
        if (a !== b)
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(16);
      }
    }
  });

  it("um destino fora do mapa vira o ponto mais perto dentro dele", () => {
    const world = createWorld(1, emptyConfig());
    // Roxo, porque o caminho passa pela base Roxa: o arqueiro dela não atira.
    const unit = addUnit(world, "purple", C, C);
    moveUnits(world, [unit.id], 0, 0);
    run(world, 4000);
    expect(unit.order.kind).toBe("idle");
    expect(
      isInside(world.map, unit.x, unit.y, DEFAULT_CONFIG.unit.radius),
    ).toBe(true);
  });

  it("um destino dentro da própria base vira um ponto do lado de fora", () => {
    const limit = DEFAULT_CONFIG.base.size / 2 + DEFAULT_CONFIG.unit.radius;
    for (const order of [moveUnits, attackMove]) {
      for (const count of [1, 12, 100]) {
        const world = createWorld(1, emptyConfig());
        const base = world.bases.green;
        const units = Array.from({ length: count }, (_, i) =>
          addUnit(world, "green", base.x + 400, base.y - 100 + i * 2),
        );
        const ids = units.map((u) => u.id);
        // Mais perto do lado direito: é por ele que o destino sai.
        order(world, ids, base.x + 60, base.y + 10);
        for (const { order: given } of units) {
          if (given.kind !== "move" && given.kind !== "attackMove")
            throw new Error(`ordem inesperada: ${given.kind}`);
          expect(given.x).toBeGreaterThan(base.x + limit);
        }
      }
    }
  });

  it("mandado para dentro da própria base, o boneco chega e para", () => {
    const world = createWorld(1, emptyConfig());
    const base = world.bases.green;
    const unit = addUnit(world, "green", base.x - 400, base.y);
    // O centro exato também vale, e o lado escolhido pode ser o oposto.
    moveUnits(world, [unit.id], base.x, base.y);
    for (let i = 0; i < 15 * 60; i++) step(world);
    expect(unit.order.kind).toBe("idle");
  });

  it("quem avança para uma base inimiga continua mirando nela", () => {
    const world = createWorld(1, emptyConfig());
    const base = world.bases.red;
    const unit = addUnit(world, "green", base.x - 400, base.y);
    attackMove(world, [unit.id], base.x, base.y);
    expect(unit.order).toEqual({ kind: "attackMove", x: base.x, y: base.y });
    for (let i = 0; i < 6 * 60; i++) step(world);
    expect(base.hp).toBeLessThan(base.maxHp);
  });

  it("ignora ids que não existem", () => {
    const world = createWorld(1, emptyConfig());
    expect(() => moveUnits(world, [999], C, C)).not.toThrow();
  });
});

describe("attack", () => {
  it("os bonecos perseguem e socam um boneco inimigo", () => {
    const world = createWorld(1, emptyConfig());
    const green = addUnit(world, "green", C, C);
    const red = addUnit(world, "red", C + 600, C);
    attack(world, [green.id], { kind: "unit", id: red.id });
    run(world, 400);
    expect(red.hp).toBeLessThan(160);
  });

  it("os bonecos vão até uma base inimiga e a socam", () => {
    const world = createWorld(1, emptyConfig());
    const base = world.bases.red;
    const units = Array.from({ length: 5 }, (_, i) =>
      addUnit(world, "purple", base.x - 500, base.y + i * 20),
    );
    attack(
      world,
      units.map((u) => u.id),
      { kind: "base", gang: "red" },
    );
    run(world, 600);
    expect(base.hp).toBeLessThan(base.maxHp);
  });

  it("quem é da mesma gangue do alvo ignora a ordem", () => {
    const world = createWorld(1, emptyConfig());
    const a = addUnit(world, "green", C, C);
    const b = addUnit(world, "green", C + 50, C);
    attack(world, [a.id], { kind: "unit", id: b.id });
    expect(a.order.kind).toBe("idle");
  });

  it("quando o alvo morre, o boneco fica parado onde está", () => {
    const world = createWorld(1, emptyConfig());
    const red = addUnit(world, "red", C, C);
    const green = addUnit(world, "green", C + 18, C);
    attack(world, [red.id], { kind: "unit", id: green.id });
    run(world, 120);
    expect(world.units.has(green.id)).toBe(false);
    expect(red.order.kind).toBe("idle");
  });
});
