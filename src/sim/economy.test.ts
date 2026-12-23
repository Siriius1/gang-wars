import { describe, expect, it } from "vitest";
import { createAi, updateAi } from "./ai";
import { DEFAULT_CONFIG } from "./config";
import {
  buyUpgrade,
  nextOffer,
  spawnInterval,
  unitDps,
  unitMaxHp,
  unitSpeed,
} from "./economy";
import { ruleTestConfig } from "./testConfig";
import type { GangId, World } from "./types";
import { addUnit, createWorld, secondsToSteps, step } from "./world";

/** Centro do mapa: longe das bases e dos arqueiros. */
const C = DEFAULT_CONFIG.map.size / 2;

function run(world: World, steps: number): void {
  for (let i = 0; i < steps; i++) step(world);
}

function count(world: World, gang: GangId): number {
  return [...world.units.values()].filter((u) => u.gang === gang).length;
}

describe("moedas", () => {
  it("quem mata leva a recompensa da vítima (vermelho vale 4)", () => {
    const world = createWorld(1, ruleTestConfig());
    addUnit(world, "green", C, C);
    const red = addUnit(world, "red", C + 18, C);
    red.hp = 1;
    run(world, 30);
    expect(world.units.has(red.id)).toBe(false);
    expect(world.coins.green).toBe(4);
    expect(world.coins.red).toBe(0);
  });

  it("derrubar uma base na porrada rende 500", () => {
    const world = createWorld(1, ruleTestConfig());
    const base = world.bases.purple;
    base.hp = 1;
    const half = DEFAULT_CONFIG.base.size / 2;
    addUnit(world, "green", base.x - half - 12, base.y);
    run(world, 30);
    expect(base.destroyed).toBe(true);
    expect(world.coins.green).toBe(500);
  });

  it("base que cai pela pressão do tempo não paga ninguém", () => {
    const world = createWorld(1, ruleTestConfig());
    const base = world.bases.purple;
    base.hp = 0.001;
    base.lastHitBy = "green";
    world.tick = secondsToSteps(world.config.pressure.startSeconds);
    step(world);
    expect(base.destroyed).toBe(true);
    expect(world.coins.green).toBe(0);
    expect(world.events).toContainEqual({
      kind: "baseDestroyed",
      gang: "purple",
      by: null,
    });
  });
});

describe("loja", () => {
  it("sem moedas, não compra", () => {
    const world = createWorld(1, ruleTestConfig());
    expect(buyUpgrade(world, "green", "attack")).toBe(false);
    expect(world.upgrades.green.attack).toBe(0);
  });

  it("os níveis saem em sequência, cobram o preço e param no máximo", () => {
    const world = createWorld(1, ruleTestConfig());
    world.coins.green = 1000;
    expect(buyUpgrade(world, "green", "attack")).toBe(true);
    expect(world.coins.green).toBe(960);
    expect(unitDps(world, "green")).toBeCloseTo(6 * 1.1);
    expect(nextOffer(world, "green", "attack")?.price).toBe(100);
    buyUpgrade(world, "green", "attack");
    buyUpgrade(world, "green", "attack");
    expect(unitDps(world, "green")).toBeCloseTo(6 * 1.45);
    expect(nextOffer(world, "green", "attack")).toBeNull();
    expect(buyUpgrade(world, "green", "attack")).toBe(false);
    expect(world.coins.green).toBe(1000 - 40 - 100 - 200);
    // A melhoria é só de quem comprou.
    expect(unitDps(world, "red")).toBe(24);
  });

  it("a jaqueta vale também para quem já está vivo, na mesma proporção", () => {
    const world = createWorld(1, ruleTestConfig());
    const hurt = addUnit(world, "green", C, C);
    hurt.hp = 20; // metade de 40
    world.coins.green = 40;
    buyUpgrade(world, "green", "defense");
    expect(hurt.maxHp).toBeCloseTo(44);
    expect(hurt.hp).toBeCloseTo(22);
    expect(addUnit(world, "green", C, C + 50).maxHp).toBeCloseTo(
      unitMaxHp(world, "green"),
    );
  });

  it("o muro aumenta a vida da base e cura na mesma proporção", () => {
    const world = createWorld(1, ruleTestConfig());
    const base = world.bases.green;
    base.hp = base.maxHp / 2;
    world.coins.green = 60;
    buyUpgrade(world, "green", "wall");
    expect(base.maxHp).toBeCloseTo(DEFAULT_CONFIG.base.hp * 1.3);
    expect(base.hp).toBeCloseTo(base.maxHp / 2);
  });

  it("o tênis deixa os bonecos mais rápidos", () => {
    const world = createWorld(1, ruleTestConfig());
    world.coins.green = 30;
    buyUpgrade(world, "green", "speed");
    expect(unitSpeed(world, "green")).toBeCloseTo(
      DEFAULT_CONFIG.unit.speed * 1.1,
    );
  });

  it("o recrutamento faz nascer mais rápido", () => {
    const world = createWorld(1, ruleTestConfig());
    world.coins.green = 150;
    buyUpgrade(world, "green", "recruit");
    expect(spawnInterval(world, "green")).toBeCloseTo(1.5 * 0.85);
    // O primeiro já estava contando; os seguintes saem no ritmo novo.
    run(world, 90 + 4 * secondsToSteps(1.5 * 0.85));
    expect(count(world, "green")).toBe(5);
  });

  it("os primeiros socorros curam perto da base, e só lá", () => {
    const world = createWorld(1, ruleTestConfig());
    const base = world.bases.green;
    const near = addUnit(world, "green", base.x + 150, base.y - 150);
    const far = addUnit(world, "green", C, C);
    near.hp = 10;
    far.hp = 10;
    world.coins.green = 70;
    buyUpgrade(world, "green", "firstAid");
    run(world, 60);
    expect(near.hp).toBeCloseTo(12);
    expect(far.hp).toBe(10);
  });
});

describe("a IA na loja", () => {
  it("compra quando tem moedas", () => {
    const world = createWorld(1, ruleTestConfig());
    const ai = createAi(world, "red");
    world.coins.red = 1000;
    for (let i = 0; i < 120; i++) {
      updateAi(world, ai);
      world.tick++;
    }
    const levels = Object.values(world.upgrades.red);
    expect(levels.some((level) => level > 0)).toBe(true);
    expect(world.coins.red).toBeLessThan(1000);
  });

  it("junta moedas para o item que quer, em vez de gastar no mais barato", () => {
    const world = createWorld(1, ruleTestConfig());
    const ai = createAi(world, "red");
    // Só o ataque interessa a esta IA.
    for (const id of Object.keys(
      ai.shopWeights,
    ) as (keyof typeof ai.shopWeights)[])
      ai.shopWeights[id] = id === "attack" ? 1 : 0;
    world.coins.red = 35; // dá para o tênis (30), não para a luva (40)
    for (let i = 0; i < 120; i++) {
      updateAi(world, ai);
      world.tick++;
    }
    expect(world.upgrades.red.speed).toBe(0);
    expect(world.coins.red).toBe(35);
  });
});
