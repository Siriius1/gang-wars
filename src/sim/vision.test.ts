import { describe, expect, it } from "vitest";
import { createAi, updateAi } from "./ai";
import { attack } from "./commands";
import { DEFAULT_CONFIG } from "./config";
import { ruleTestConfig } from "./testConfig";
import type { World } from "./types";
import { BLACKOUT, blackoutConfig, inBlackout, sightOf } from "./vision";
import { STEPS_PER_SECOND, addUnit, createWorld, step } from "./world";

/** Mundo vazio; às escuras, se pedido. */
function quietWorld(dark = true): World {
  const config = structuredClone(ruleTestConfig());
  if (dark) config.vision = BLACKOUT;
  const world = createWorld(1, config);
  for (const base of Object.values(world.bases)) base.spawnCooldown = 1e9;
  return world;
}

const C = DEFAULT_CONFIG.map.size / 2;

describe("às escuras", () => {
  it("no modo normal, todo mundo vê tudo", () => {
    const world = quietWorld(false);
    expect(inBlackout(world)).toBe(false);
    expect(sightOf(world, ["green"])({ x: C, y: C })).toBe(1);
  });

  it("vê perto dos próprios bonecos e da própria base, e nada longe", () => {
    const world = quietWorld();
    addUnit(world, "green", C, C);
    addUnit(world, "purple", C + 1500, C);
    const sight = sightOf(world, ["green"]);
    expect(sight({ x: C + 60, y: C })).toBe(1);
    expect(sight({ x: C + BLACKOUT.unit * 0.9, y: C })).toBeGreaterThan(0);
    expect(sight({ x: C + BLACKOUT.unit * 0.9, y: C })).toBeLessThan(1);
    expect(sight({ x: C + BLACKOUT.unit + 5, y: C })).toBe(0);
    expect(sight({ x: C + 1500, y: C })).toBe(0);
    expect(sight(world.bases.green)).toBe(1);
    expect(sight(world.bases.purple)).toBe(0);
    // Quem assiste soma os olhos de todas.
    expect(sightOf(world, ["green", "purple"])({ x: C + 1500, y: C })).toBe(1);
    world.bases.green.destroyed = true;
    expect(sightOf(world, ["green"])(world.bases.green)).toBe(0);
  });

  it("quem persegue perde o alvo que some no escuro", () => {
    for (const dark of [true, false]) {
      const world = quietWorld(dark);
      const hunter = addUnit(world, "green", C, C);
      const prey = addUnit(world, "purple", C + BLACKOUT.unit + 200, C);
      attack(world, [hunter.id], { kind: "unit", id: prey.id });
      for (let i = 0; i < 30; i++) step(world);
      expect(hunter.order.kind).toBe(dark ? "attackMove" : "attack");
    }
  });

  it("vai até onde viu o alvo, e não até onde ele está agora", () => {
    const world = quietWorld();
    const hunter = addUnit(world, "green", C, C);
    const prey = addUnit(world, "purple", C + 200, C);
    attack(world, [hunter.id], { kind: "unit", id: prey.id });
    // Some de repente, bem longe dali.
    prey.x = prey.anchor.x = C + 900;
    prey.y = prey.anchor.y = C + 700;
    for (let i = 0; i < 30; i++) step(world);
    expect(hunter.order).toEqual({ kind: "attackMove", x: C + 200, y: C });
  });

  it("enquanto vê o alvo, atualiza o lugar em que ele foi visto", () => {
    const world = quietWorld();
    const hunter = addUnit(world, "green", C, C);
    const prey = addUnit(world, "purple", C + 200, C);
    attack(world, [hunter.id], { kind: "unit", id: prey.id });
    prey.x = prey.anchor.x = C + 150;
    prey.y = prey.anchor.y = C + 120;
    step(world);
    expect(hunter.order).toMatchObject({
      kind: "attack",
      seen: { x: C + 150, y: C + 120 },
    });
  });

  it("a IA não reage a quem ela não viu", () => {
    for (const dark of [true, false]) {
      const world = quietWorld(dark);
      const ai = createAi(world, "green");
      const base = world.bases.green;
      const guard = addUnit(world, "green", base.x + 280, base.y);
      // Dentro do raio de defesa da base, mas fora da vista dela.
      const far = world.config.ai.defenseRadius - 40;
      expect(far).toBeGreaterThan(BLACKOUT.base);
      addUnit(world, "purple", base.x, base.y - far);
      for (let i = 0; i < 1.1 * STEPS_PER_SECOND; i++) {
        updateAi(world, ai);
        world.tick++;
      }
      expect(guard.order.kind === "attackMove").toBe(!dark);
    }
  });

  it("a ronda chega em cada ponto antes de ir para o próximo", () => {
    // Na cidade com prédios: um ponto dentro de um deles travaria a ronda.
    const world = createWorld(3, { ...blackoutConfig() });
    for (const unit of [...world.units.values()]) world.units.delete(unit.id);
    for (const gang of ["gray", "purple", "red"] as const)
      world.bases[gang].destroyed = true;
    world.eliminated.push("gray", "red");
    const ai = createAi(world, "green");
    // O último roxo, encolhido na praça do canto oposto.
    const { purple, red } = world.bases;
    addUnit(world, "purple", red.x + 280, red.y);
    expect(purple.destroyed).toBe(true);
    world.bases.green.spawnCooldown = Infinity;
    for (let i = 0; i < 30; i++)
      addUnit(
        world,
        "green",
        world.bases.green.x + 300 + (i % 6) * 25,
        world.bases.green.y - 350 + Math.floor(i / 6) * 25,
      );
    for (let i = 0; i < 400 * STEPS_PER_SECOND && !world.finished; i++) {
      updateAi(world, ai);
      step(world);
    }
    expect(world.winner).toBe("green");
  }, 30_000);

  it("sem base, o rival escondido é procurado pela cidade", () => {
    const world = quietWorld();
    const ai = createAi(world, "green");
    for (const gang of ["gray", "red"] as const) {
      world.bases[gang].destroyed = true;
      world.eliminated.push(gang);
    }
    world.bases.purple.destroyed = true;
    addUnit(world, "purple", C + 900, C - 700);
    for (let i = 0; i < 40; i++)
      addUnit(
        world,
        "green",
        C - 300 + (i % 8) * 25,
        C + Math.floor(i / 8) * 25,
      );
    const visited = new Set<string>();
    for (let i = 0; i < 150 * STEPS_PER_SECOND && !world.finished; i++) {
      updateAi(world, ai);
      step(world);
      for (const u of world.units.values())
        if (u.gang === "green" && u.order.kind === "attackMove")
          visited.add(`${Math.round(u.order.x)},${Math.round(u.order.y)}`);
    }
    expect(world.finished || visited.size > 2).toBe(true);
  });
});
