import { describe, expect, it } from "vitest";
import { attack, moveUnits } from "./commands";
import { DEFAULT_CONFIG, GANG_IDS, type GameConfig } from "./config";
import { isInside } from "./map";
import type { World } from "./types";
import { addUnit, createWorld, step } from "./world";

function emptyConfig(): GameConfig {
  const config = structuredClone(DEFAULT_CONFIG);
  for (const gang of GANG_IDS) config.gangs[gang].startingUnits = 0;
  return config;
}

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
