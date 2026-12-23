import { describe, expect, it } from "vitest";
import { arcadeDoor, updateArcade } from "./arcade";
import { createAi, updateAi } from "./ai";
import { ruleTestConfig } from "./testConfig";
import type { GangId, World } from "./types";
import { STEPS_PER_SECOND, addUnit, createWorld, step } from "./world";

/** Cidade com prédios (e o fliperama), sem ninguém nascendo. */
function quietWorld(): World {
  const config = ruleTestConfig();
  config.map.buildings = true;
  const world = createWorld(1, config);
  for (const base of Object.values(world.bases)) base.spawnCooldown = 1e9;
  return world;
}

/** n bonecos parados na porta do fliperama, do lado da base da gangue. */
function atDoor(world: World, gang: GangId, n: number) {
  const door = arcadeDoor(world.arcade!, world.bases[gang]);
  return Array.from({ length: n }, (_, i) =>
    addUnit(world, gang, door.x + (i - n / 2) * 24, door.y),
  );
}

/** Só a regra do prédio, sem ninguém brigar. */
function wait(world: World, seconds: number): void {
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++)
    updateArcade(world, STEPS_PER_SECOND);
}

describe("fliperama", () => {
  it("quem fica sozinho em volta toma em 12 s, e ele passa a render", () => {
    const world = quietWorld();
    atDoor(world, "green", 12); // 18 s de produção: força cheia
    wait(world, 11.5);
    expect(world.arcade!.owner).toBeNull();
    wait(world, 1);
    expect(world.arcade!.owner).toBe("green");
    expect(world.coins.green).toBe(0);
    wait(world, 20);
    expect(world.coins.green).toBe(10);
  });

  it("a mesma força em produção toma na mesma velocidade", () => {
    const take = (gang: GangId, n: number): number => {
      const world = quietWorld();
      atDoor(world, gang, n);
      wait(world, 6);
      return world.arcade!.progress;
    };
    // 4 verdes (1,5 s cada) custam o mesmo que 1 vermelho (6 s).
    expect(take("green", 4)).toBeCloseTo(take("red", 1));
    expect(take("green", 12)).toBeGreaterThan(take("green", 4));
  });

  it("com duas gangues em volta, a conquista para", () => {
    const world = quietWorld();
    atDoor(world, "green", 12);
    wait(world, 6);
    const before = world.arcade!.progress;
    atDoor(world, "purple", 1);
    wait(world, 5);
    expect(world.arcade!.contested).toBe(true);
    expect(world.arcade!.progress).toBe(before);
  });

  it("largar no meio desfaz; o dono de volta também", () => {
    const world = quietWorld();
    const units = atDoor(world, "green", 12);
    wait(world, 6);
    for (const u of units) world.units.delete(u.id);
    wait(world, 13);
    expect(world.arcade!.progress).toBe(0);
    expect(world.arcade!.taker).toBeNull();
  });

  it("tomar de outra gangue desfaz primeiro o que ela tinha", () => {
    const world = quietWorld();
    const units = atDoor(world, "green", 12);
    wait(world, 6);
    for (const u of units) world.units.delete(u.id);
    atDoor(world, "red", 3);
    wait(world, 1);
    expect(world.arcade!.taker).toBe("green");
    wait(world, 15);
    expect(world.arcade!.owner).toBe("red");
  });

  it("dono eliminado: volta a ser de ninguém e para de pagar", () => {
    const world = quietWorld();
    world.arcade!.owner = "gray";
    world.eliminated.push("gray");
    wait(world, 30);
    expect(world.arcade!.owner).toBeNull();
    expect(world.coins.gray).toBe(0);
  });

  it("sem prédios na cidade, não existe fliperama", () => {
    expect(createWorld(1, ruleTestConfig()).arcade).toBeNull();
  });

  it("a IA manda um bando tomar, sem levar o exército inteiro", () => {
    const world = quietWorld();
    const base = world.bases.purple;
    for (let i = 0; i < 12; i++)
      addUnit(world, "purple", base.x + 300 + (i % 4) * 24, base.y + 300);
    const ai = createAi(world, "purple");
    for (let i = 0; i < 80 * STEPS_PER_SECOND; i++) {
      updateAi(world, ai);
      step(world);
    }
    expect(world.arcade!.owner).toBe("purple");
    expect(ai.crew.size).toBeGreaterThan(0);
    expect(ai.crew.size).toBeLessThanOrEqual(6);
  });
});
