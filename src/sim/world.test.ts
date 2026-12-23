import { describe, expect, it } from "vitest";
import { ruleTestConfig } from "./testConfig";
import { moveUnits } from "./commands";
import { DEFAULT_CONFIG, GANG_IDS } from "./config";
import { isInside } from "./map";
import type { GangId, World } from "./types";
import { addUnit, createWorld, step } from "./world";

/** Configuração padrão, mas sem bonecos iniciais: cada teste monta a cena. */
const emptyConfig = ruleTestConfig;

function run(world: World, steps: number): void {
  for (let i = 0; i < steps; i++) step(world);
}

function count(world: World, gang: GangId): number {
  return [...world.units.values()].filter((u) => u.gang === gang).length;
}

/** Centro do mapa: longe das bases e dos arqueiros. */
const C = DEFAULT_CONFIG.map.size / 2;

describe("começo da partida", () => {
  it("cada gangue começa com 12 s de produção em bonecos", () => {
    const world = createWorld(1);
    expect(GANG_IDS.map((g) => count(world, g))).toEqual([8, 4, 3, 2]);
  });

  it("os bonecos iniciais nascem dentro do mapa e fora das bases", () => {
    const world = createWorld(1);
    const half = DEFAULT_CONFIG.base.size / 2;
    for (const unit of world.units.values()) {
      expect(isInside(world.map, unit.x, unit.y)).toBe(true);
      for (const base of Object.values(world.bases)) {
        const insideBase =
          Math.abs(unit.x - base.x) < half && Math.abs(unit.y - base.y) < half;
        expect(insideBase).toBe(false);
      }
    }
  });
});

describe("nascimento", () => {
  it("cada gangue nasce no seu ritmo", () => {
    const world = createWorld(1, emptyConfig());
    run(world, 90); // 1,5 s
    expect(GANG_IDS.map((g) => count(world, g))).toEqual([1, 0, 0, 0]);
    run(world, 90); // 3 s
    expect(GANG_IDS.map((g) => count(world, g))).toEqual([2, 1, 0, 0]);
    run(world, 180); // 6 s
    expect(GANG_IDS.map((g) => count(world, g))).toEqual([4, 2, 1, 1]);
  });

  it("para no limite de bonecos e volta a nascer quando um morre", () => {
    const config = emptyConfig();
    config.unit.maxPerGang = 3;
    const world = createWorld(1, config);
    run(world, 90 * 6); // tempo de nascer 6 verdes
    expect(count(world, "green")).toBe(3);

    const victim = [...world.units.values()].find((u) => u.gang === "green");
    if (!victim) throw new Error("sem verde");
    victim.hp = 0;
    run(world, 1);
    // A vaga abriu e o boneco que estava esperando nasce no mesmo passo.
    expect(count(world, "green")).toBe(3);
    expect(world.units.has(victim.id)).toBe(false);
  });

  it("os bonecos iniciais respeitam o limite", () => {
    const config = structuredClone(DEFAULT_CONFIG);
    config.unit.maxPerGang = 5;
    const world = createWorld(1, config);
    expect(GANG_IDS.map((g) => count(world, g))).toEqual([5, 4, 3, 2]);
  });
});

describe("soco", () => {
  it("cada soco tira metade do dano por segundo (um soco a cada 0,5 s)", () => {
    const world = createWorld(1, emptyConfig());
    const green = addUnit(world, "green", C, C);
    const red = addUnit(world, "red", C + 18, C);
    step(world);
    expect(red.hp).toBe(160 - 3);
    expect(green.hp).toBe(40 - 12);
    expect(world.events.filter((e) => e.kind === "punch")).toHaveLength(2);
  });

  it("o boneco morre quando a vida chega a 0 e sai do jogo", () => {
    const world = createWorld(1, emptyConfig());
    const green = addUnit(world, "green", C, C);
    addUnit(world, "red", C + 18, C);
    // A Vermelha soca nos passos 1, 31, 61 e 91: 4 × 12 = 48 > 40.
    run(world, 90);
    expect(green.hp).toBe(4);
    step(world);
    expect(world.units.has(green.id)).toBe(false);
    expect(world.events).toContainEqual(
      expect.objectContaining({ kind: "unitDied", id: green.id }),
    );
  });

  it("um boneco parado vai socar o inimigo que chega perto", () => {
    const world = createWorld(1, emptyConfig());
    const green = addUnit(world, "green", C, C);
    const red = addUnit(world, "red", C + 100, C);
    run(world, 60);
    expect(red.x - green.x).toBeLessThan(30);
    expect(red.hp).toBeLessThan(160);
  });

  it("um boneco parado ignora inimigos fora da vista", () => {
    const world = createWorld(1, emptyConfig());
    const green = addUnit(world, "green", C, C);
    addUnit(world, "red", C + 400, C);
    run(world, 60);
    expect(green.x).toBe(C);
  });
});

describe("base e arqueiro", () => {
  it("o arqueiro atira no inimigo mais perto dentro do alcance", () => {
    const world = createWorld(1, emptyConfig());
    const base = world.bases.green;
    const near = addUnit(world, "red", base.x + 290, base.y);
    const far = addUnit(world, "red", base.x, base.y - 310);
    step(world);
    expect(near.hp).toBe(160 - 10);
    expect(far.hp).toBe(160);
    expect(world.events).toContainEqual({
      kind: "arrow",
      from: "green",
      targetId: near.id,
    });
  });

  it("o arqueiro atira uma vez por segundo", () => {
    const world = createWorld(1, emptyConfig());
    const base = world.bases.green;
    const red = addUnit(world, "red", base.x + 290, base.y);
    run(world, 61); // flechas nos passos 1 e 61
    expect(red.hp).toBe(160 - 20);
  });

  it("base destruída para de criar bonecos e a gangue sem bonecos cai", () => {
    const world = createWorld(1, emptyConfig());
    const base = world.bases.green;
    base.hp = 5;
    addUnit(world, "red", base.x + 90, base.y); // encostado na base
    step(world);
    expect(base.destroyed).toBe(true);
    expect(world.events).toContainEqual({
      kind: "baseDestroyed",
      gang: "green",
      by: "red",
    });
    expect(world.eliminated).toEqual(["green"]);
    run(world, 300);
    expect(count(world, "green")).toBe(0);
  });

  it("quem anda na diagonal através de uma base a contorna e chega", () => {
    const world = createWorld(1, emptyConfig());
    const base = world.bases.purple;
    const unit = addUnit(world, "purple", base.x + 300, base.y + 300);
    moveUnits(world, [unit.id], base.x - 250, base.y - 250);
    run(world, 900);
    expect(unit.order.kind).toBe("idle");
    expect(unit.x).toBeCloseTo(base.x - 250);
    expect(unit.y).toBeCloseTo(base.y - 250);
  });

  it("ninguém atravessa uma base", () => {
    const world = createWorld(1, emptyConfig());
    const base = world.bases.gray;
    const unit = addUnit(world, "gray", base.x - 200, base.y);
    moveUnits(world, [unit.id], base.x + 200, base.y);
    const half = DEFAULT_CONFIG.base.size / 2;
    for (let i = 0; i < 400; i++) {
      step(world);
      const inside =
        Math.abs(unit.x - base.x) < half && Math.abs(unit.y - base.y) < half;
      expect(inside).toBe(false);
    }
  });
});

describe("fim de partida", () => {
  it("vence a última gangue de pé", () => {
    const world = createWorld(1, emptyConfig());
    world.bases.gray.hp = 0;
    world.bases.purple.hp = 0;
    world.bases.red.hp = 0;
    step(world);
    expect(world.eliminated).toEqual(["gray", "purple", "red"]);
    expect(world.finished).toBe(true);
    expect(world.winner).toBe("green");
  });

  it("depois do fim, o mundo não muda mais", () => {
    const world = createWorld(1, emptyConfig());
    world.bases.gray.hp = 0;
    world.bases.purple.hp = 0;
    world.bases.red.hp = 0;
    step(world);
    const tick = world.tick;
    run(world, 200);
    expect(world.tick).toBe(tick);
    expect(count(world, "green")).toBe(0);
  });
});

describe("determinismo", () => {
  function snapshot(world: World): string {
    return JSON.stringify({
      tick: world.tick,
      units: [...world.units.values()],
      bases: world.bases,
      eliminated: world.eliminated,
    });
  }

  function playMatch(seed: number): World {
    const world = createWorld(seed);
    // Todo mundo corre para o centro: muita briga e muito empurra-empurra.
    moveUnits(world, [...world.units.keys()], C, C);
    run(world, 3000);
    return world;
  }

  // Duas partidas inteiras: com o computador ocupado, passa dos 5 s padrão.
  it("a mesma semente repete a partida inteira", { timeout: 30_000 }, () => {
    expect(snapshot(playMatch(123))).toBe(snapshot(playMatch(123)));
  });

  it("sementes diferentes geram partidas diferentes", () => {
    expect(snapshot(playMatch(1))).not.toBe(snapshot(playMatch(2)));
  });

  it("ninguém sai da plataforma, nem numa briga grande", () => {
    const world = playMatch(7);
    for (const unit of world.units.values()) {
      expect(
        isInside(world.map, unit.x, unit.y, DEFAULT_CONFIG.unit.radius),
      ).toBe(true);
    }
  });
});

describe("pressão do tempo", () => {
  it("as bases só desmoronam depois do tempo marcado, e caem sozinhas", () => {
    const config = emptyConfig();
    config.pressure = { startSeconds: 2, collapseSeconds: 3 };
    const world = createWorld(1, config);
    for (const base of Object.values(world.bases)) base.spawnCooldown = 1e9;
    run(world, 2 * 60);
    expect(world.bases.red.hp).toBe(world.bases.red.maxHp);
    run(world, 3 * 60 + 1);
    for (const base of Object.values(world.bases))
      expect(base.destroyed).toBe(true);
  });
});
