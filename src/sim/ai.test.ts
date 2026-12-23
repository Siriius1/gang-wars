import { describe, expect, it } from "vitest";
import { ruleTestConfig } from "./testConfig";
import { createAi, power, updateAi, type Ai } from "./ai";
import { attackMove, moveUnits } from "./commands";
import { DEFAULT_CONFIG, GANG_IDS } from "./config";
import { playMatch } from "./match";
import type { GangId, World } from "./types";
import { STEPS_PER_SECOND, addUnit, createWorld, step } from "./world";

/** Mundo sem bonecos iniciais e sem nascimento: cada teste monta a cena. */
function quietWorld(): World {
  const world = createWorld(1, ruleTestConfig());
  for (const base of Object.values(world.bases)) base.spawnCooldown = 1e9;
  return world;
}

/** Roda a IA e o mundo por alguns segundos. */
function run(world: World, ais: Ai[], seconds: number): void {
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
    for (const ai of ais) updateAi(world, ai);
    step(world);
  }
}

/** n bonecos em volta de um ponto. */
function squad(world: World, gang: GangId, n: number, x: number, y: number) {
  return Array.from({ length: n }, (_, i) =>
    addUnit(world, gang, x + (i % 5) * 18, y + Math.floor(i / 5) * 18),
  );
}

const C = DEFAULT_CONFIG.map.size / 2;

describe("atacar andando", () => {
  it("briga com quem encontra no caminho; andar simples não", () => {
    for (const fight of [true, false]) {
      const world = quietWorld();
      const unit = addUnit(world, "green", C - 100, C);
      const enemy = addUnit(world, "purple", C, C + 60);
      // O roxo não reage: só queremos ver o que o verde faz.
      enemy.order = { kind: "move", x: enemy.x, y: enemy.y };
      if (fight) attackMove(world, [unit.id], C + 200, C);
      else moveUnits(world, [unit.id], C + 200, C);
      for (let i = 0; i < 4 * STEPS_PER_SECOND; i++) {
        enemy.order = { kind: "move", x: C, y: C + 60 };
        step(world);
      }
      expect(enemy.hp < enemy.maxHp).toBe(fight);
    }
  });

  it("chegando ao destino sem inimigos, para", () => {
    const world = quietWorld();
    const unit = addUnit(world, "green", C, C);
    attackMove(world, [unit.id], C + 40, C);
    for (let i = 0; i < STEPS_PER_SECOND; i++) step(world);
    expect(unit.order.kind).toBe("idle");
    expect(unit.x).toBeCloseTo(C + 40);
  });
});

describe("IA", () => {
  it("força é vida total × dano total", () => {
    const world = quietWorld();
    const units = squad(world, "gray", 2, C, C);
    expect(power(world, units)).toBe(80 * 2 * (12 * 2));
  });

  it("só manda nos próprios bonecos", () => {
    const world = quietWorld();
    const red = squad(world, "red", 15, C, C);
    const green = squad(world, "green", 3, C - 900, C);
    run(world, [createAi(world, "red")], 3);
    for (const unit of green) expect(unit.order.kind).toBe("idle");
    expect(red.some((u) => u.order.kind !== "idle")).toBe(true);
  });

  it("com exército pequeno, só junta os bonecos", () => {
    const world = quietWorld();
    squad(world, "red", 2, C, C);
    squad(world, "green", 2, C - 900, C);
    const ai = createAi(world, "red");
    run(world, [ai], 3);
    expect(ai.mode).toBe("gather");
  });

  it("forte o bastante, ataca, e prefere o alvo fraco", () => {
    const world = quietWorld();
    squad(world, "red", 15, C + 900, C - 900);
    squad(world, "gray", 1, C + 900, C + 900);
    squad(world, "purple", 20, C - 900, C - 900);
    squad(world, "green", 20, C - 900, C + 900);
    const ai = createAi(world, "red");
    run(world, [ai], 2);
    expect(ai.mode).toBe("attack");
    expect(ai.target).toBe("gray");
    const orders = [...world.units.values()]
      .filter((u) => u.gang === "red")
      .map((u) => u.order.kind);
    expect(orders.every((k) => k === "attackMove")).toBe(true);
  });

  it("recua quando a briga está perdida", () => {
    const world = quietWorld();
    const red = squad(world, "red", 3, C, C);
    squad(world, "green", 40, C - 120, C - 40);
    const ai = createAi(world, "red");
    ai.mode = "attack";
    ai.target = "green";
    attackMove(
      world,
      red.map((u) => u.id),
      C - 400,
      C,
    );
    run(world, [ai], 1.1);
    expect(ai.mode).toBe("retreat");
    const alive = red.filter((u) => world.units.has(u.id));
    expect(alive.every((u) => u.order.kind === "move")).toBe(true);
  });

  it("com o alvo eliminado, quem ia para lá volta a se juntar", () => {
    const world = quietWorld();
    const red = squad(world, "red", 6, C, C);
    // As outras gangues fortes e longe, para não virarem alvo na hora.
    squad(
      world,
      "gray",
      30,
      world.bases.gray.x - 200,
      world.bases.gray.y - 200,
    );
    squad(
      world,
      "purple",
      30,
      world.bases.purple.x + 200,
      world.bases.purple.y + 200,
    );
    const ai = createAi(world, "red");
    ai.mode = "attack";
    ai.target = "green";
    const green = world.bases.green;
    attackMove(
      world,
      red.map((u) => u.id),
      green.x,
      green.y,
    );
    world.eliminated.push("green");
    run(world, [ai], 1.1);
    expect(ai.mode).toBe("gather");
    const base = world.bases.red;
    for (const unit of red) {
      expect(unit.order.kind).toBe("attackMove");
      if (unit.order.kind !== "attackMove") continue;
      // Destino perto da própria base, não mais na base verde.
      expect(
        Math.hypot(unit.order.x - base.x, unit.order.y - base.y),
      ).toBeLessThan(700);
    }
  });

  it("defende a base quando chega inimigo perto", () => {
    const world = quietWorld();
    const base = world.bases.red;
    const red = squad(world, "red", 10, C, C);
    // Força parecida com a dos 10 vermelhos: precisa de todos.
    squad(world, "green", 40, base.x - 300, base.y + 300);
    const ai = createAi(world, "red");
    run(world, [ai], 1.1);
    expect(red.every((u) => u.order.kind === "attackMove")).toBe(true);
  });

  it("um inimigo sozinho na base não desfaz o ataque", () => {
    const world = quietWorld();
    const { red: base, green } = world.bases;
    const red = squad(world, "red", 40, C, C);
    squad(world, "green", 1, base.x - 300, base.y + 300);
    const ai = createAi(world, "red");
    ai.mode = "attack";
    ai.target = "green";
    attackMove(
      world,
      red.map((u) => u.id),
      green.x,
      green.y,
    );
    run(world, [ai], 1.1);
    expect(ai.mode).toBe("attack");
    const back = red.filter(
      (u) => u.order.kind === "attackMove" && u.order.x > C,
    );
    expect(back).toHaveLength(1);
  });

  it("um inimigo rondando a base não impede a IA de sair para atacar", () => {
    const world = quietWorld();
    const { red: base, gray, purple, green } = world.bases;
    squad(world, "red", 15, base.x - 250, base.y + 250);
    squad(world, "gray", 1, gray.x - 250, gray.y - 250);
    squad(world, "purple", 40, purple.x + 250, purple.y + 250);
    squad(world, "green", 90, green.x + 250, green.y - 250);
    squad(world, "green", 1, base.x - 450, base.y + 200);
    const ai = createAi(world, "red");
    run(world, [ai], 1.1);
    expect(ai.mode).toBe("attack");
    expect(ai.target).toBe("gray");
  });
});

describe("cerco", () => {
  // Força = vida total × dano total. 20 cinzas = 1600 × 240 = 384.000.
  // n vermelhos = (160n) × (24n): 10 dão 384.000 (1,0×) e 13, 649.000 (1,7×).
  function siege(redCount: number, helpers: number) {
    const world = quietWorld();
    const { gray, red, green, purple } = world.bases;
    squad(world, "red", redCount, red.x - 200, red.y + 200);
    squad(world, "gray", 20, gray.x - 150, gray.y - 150);
    // Verde e Roxa fortes e longe, para não serem a escolha.
    squad(world, "green", 90, green.x + 200, green.y - 300);
    squad(world, "purple", 25, purple.x + 200, purple.y + 200);
    // Roxos já cercando a base cinza.
    squad(world, "purple", helpers, gray.x - 350, gray.y + 150);
    const ai = createAi(world, "red");
    ai.attackRatio = 1;
    run(world, [ai], 1.1);
    return ai;
  }

  it("não ataca uma base defendida só com um pouco mais de força", () => {
    expect(siege(10, 0).mode).toBe("gather");
    expect(siege(13, 0).target).toBe("gray");
  });

  it("entra num cerco que outra gangue já começou", () => {
    // 9 roxos perto da base cinza somam mais que os 40% que faltavam.
    const ai = siege(10, 9);
    expect(ai.mode).toBe("attack");
    expect(ai.target).toBe("gray");
  });
});

describe("líder", () => {
  it("todos tendem a ir contra quem está disparado na frente", () => {
    const world = quietWorld();
    const { gray, red, green, purple } = world.bases;
    // Vermelha, Cinza e Roxa com 864.000 de força cada; Verde com 1,18
    // milhão (1,36× a segunda) e mais longe, na diagonal.
    squad(world, "red", 15, red.x - 200, red.y + 200);
    squad(world, "gray", 30, gray.x - 150, gray.y - 150);
    squad(world, "purple", 20, purple.x + 200, purple.y + 200);
    squad(world, "green", 70, green.x + 200, green.y - 300);
    const ai = createAi(world, "red");
    ai.attackRatio = 0.1;
    run(world, [ai], 1.1);
    expect(ai.target).toBe("green");
  });
});

describe("dificuldade", () => {
  /** Vermelha forte; Cinza e Roxa com a mesma força e à mesma distância dela. */
  function choice(difficulty: "easy" | "hard", player: GangId): GangId | null {
    const world = quietWorld();
    const { gray, green, purple, red } = world.bases;
    squad(world, "red", 15, red.x - 200, red.y + 200);
    // A Verde fica forte, para não ser a escolha.
    squad(world, "green", 30, green.x + 200, green.y - 300);
    squad(world, "gray", 3, gray.x - 200, gray.y - 200);
    squad(world, "purple", 2, purple.x + 200, purple.y + 200);
    const ai = createAi(world, "red", difficulty, player);
    run(world, [ai], 3);
    return ai.target;
  }

  it("no difícil a IA prefere atacar o jogador; no fácil, evita", () => {
    expect(choice("hard", "purple")).toBe("purple");
    expect(choice("hard", "gray")).toBe("gray");
    expect(choice("easy", "purple")).toBe("gray");
    expect(choice("easy", "gray")).toBe("purple");
  });

  it("dificuldade desconhecida dá erro, em vez de uma IA parada", () => {
    const world = quietWorld();
    expect(() =>
      createAi(world, "red", "bogus" as unknown as "normal"),
    ).toThrow();
  });

  it("o nível muda só a IA: o mundo é o mesmo", () => {
    const world = quietWorld();
    const easy = createAi(world, "red", "easy");
    const hard = createAi(world, "red", "hard");
    expect(easy.settings.thinkInterval).toBeGreaterThan(
      hard.settings.thinkInterval,
    );
    expect(world.config).toEqual(quietWorld().config);
  });
});

describe("personalidade", () => {
  it("cada IA sorteia um jeito, e a mesma semente repete os mesmos jeitos", () => {
    const traits = (seed: number) => {
      const world = createWorld(seed);
      return GANG_IDS.map((g) => {
        const ai = createAi(world, g);
        return [
          ai.attackRatio,
          ai.greed,
          ai.homeliness,
          ai.settings.reinforceBatch,
          ai.settings.retreatRatio,
        ];
      });
    };
    const first = traits(7);
    expect(traits(7)).toEqual(first);
    expect(new Set(first.map((t) => t[0])).size).toBe(4);
    expect(traits(8)).not.toEqual(first);
  });
});

describe("partida só com IAs", () => {
  it("termina com um vencedor e se repete igual com a mesma semente", () => {
    // Pressão do tempo encurtada, para o teste não demorar: com ela, toda
    // partida termina.
    const config = structuredClone(DEFAULT_CONFIG);
    config.pressure = { startSeconds: 300, collapseSeconds: 120 };
    const first = playMatch(6, 3600, config);
    const again = playMatch(6, 3600, config);
    expect(first.finished).toBe(true);
    expect(first.winner).not.toBeNull();
    expect(again.winner).toBe(first.winner);
    expect(again.world.tick).toBe(first.world.tick);
  }, 60_000); // duas partidas inteiras; com a máquina ocupada passam de 30 s
});
