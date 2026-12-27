import { describe, expect, it } from "vitest";
import { CLASS_IDS, DEFAULT_CONFIG } from "../sim/config";
import { BLACKOUT, sightOf } from "../sim/vision";
import { addUnit, createWorld, step } from "../sim/world";
import { baseInSight } from "./darkness";
import {
  MARKER_SECONDS,
  Markers,
  attackMoveCommand,
  command,
  pruneSelection,
  targetAt,
  unitAt,
  unitsInBox,
} from "./selection";

function emptyWorld() {
  const config = structuredClone(DEFAULT_CONFIG);
  // Sem prédios: o meio do mapa, onde os testes montam a cena, fica livre.
  config.map.buildings = false;
  for (const cls of CLASS_IDS) config.classes[cls].startingUnits = 0;
  return createWorld(1, config);
}
const C = DEFAULT_CONFIG.map.size / 2;

describe("seleção", () => {
  it("o retângulo pega só bonecos do jogador, em qualquer direção de arrasto", () => {
    const world = emptyWorld();
    const a = addUnit(world, "green", C, C);
    const b = addUnit(world, "green", C + 50, C + 50);
    addUnit(world, "red", C + 20, C + 20);
    addUnit(world, "green", C + 300, C);
    const box = unitsInBox(
      world,
      "green",
      { x: C + 60, y: C + 60 },
      { x: C - 5, y: C - 5 },
    );
    expect(box.sort()).toEqual([a.id, b.id].sort());
  });

  it("o retângulo conta quem só encosta nele", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const box = unitsInBox(
      world,
      "green",
      { x: C + 5, y: C - 20 },
      { x: C + 40, y: C + 20 },
    );
    expect(box).toEqual([unit.id]);
  });

  it("o clique pega o boneco mais perto, dentro da folga", () => {
    const world = emptyWorld();
    addUnit(world, "green", C, C);
    const near = addUnit(world, "green", C + 20, C);
    const mine = (u: { gang: string }) => u.gang === "green";
    expect(unitAt(world, C + 16, C, 4, mine)?.id).toBe(near.id);
    expect(unitAt(world, C + 60, C, 4, mine)).toBeUndefined();
    // Com pouco zoom a folga cresce, e o mesmo clique acerta.
    expect(unitAt(world, C + 60, C, 40, mine)?.id).toBe(near.id);
  });

  it("o clique no topo da cabeça pega o boneco, que é desenhado de pé", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const mine = (u: { gang: string }) => u.gang === "green";
    // A cabeça fica ~19 acima do ponto do boneco; a folga no zoom 1 é 6.
    expect(unitAt(world, C, C - 18, 6, mine)?.id).toBe(unit.id);
  });

  it("tira da seleção quem morreu", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const selected = new Set([unit.id, 999]);
    pruneSelection(world, selected);
    expect([...selected]).toEqual([unit.id]);
  });
});

describe("ordens", () => {
  it("botão direito no chão manda andar", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const done = command(world, "green", [unit.id], C + 200, C, 4);
    expect(done).toEqual({ kind: "move", at: { x: C + 200, y: C } });
    expect(unit.order).toEqual({ kind: "move", x: C + 200, y: C });
  });

  it("botão direito num inimigo manda atacar, e nunca um aliado", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const friend = addUnit(world, "green", C + 100, C);
    const enemy = addUnit(world, "red", C + 200, C);
    expect(targetAt(world, "green", friend.x, friend.y, 4)).toBeUndefined();
    command(world, "green", [unit.id], enemy.x + 3, enemy.y, 4);
    expect(unit.order).toEqual({
      kind: "attack",
      target: { kind: "unit", id: enemy.id },
    });
  });

  it("clicar em qualquer ponto de uma base inimiga ataca a base", () => {
    const world = emptyWorld();
    const red = world.bases.red;
    const half = DEFAULT_CONFIG.base.size / 2;
    expect(targetAt(world, "green", red.x + half - 1, red.y, 0)).toEqual({
      kind: "base",
      gang: "red",
    });
    expect(
      targetAt(world, "green", world.bases.green.x, world.bases.green.y, 0),
    ).toBeUndefined();
  });

  it("às escuras, mira em base de longe, mas não em boneco escondido", () => {
    const world = emptyWorld();
    world.config.vision = BLACKOUT;
    const { red } = world.bases;
    const hidden = addUnit(world, "red", C, C);
    expect(targetAt(world, "green", hidden.x, hidden.y, 4)).toBeUndefined();
    expect(targetAt(world, "green", red.x, red.y, 0)?.kind).toBe("base");
    addUnit(world, "green", C + 100, C);
    expect(targetAt(world, "green", hidden.x, hidden.y, 4)?.kind).toBe("unit");
  });

  it("às escuras, quem soca a base pela quina enxerga a base", () => {
    const world = emptyWorld();
    world.config.vision = BLACKOUT;
    const { red } = world.bases;
    const { size } = world.config.base;
    const seen = (): boolean =>
      baseInSight(sightOf(world, ["green"]), red, size);
    expect(seen()).toBe(false);
    addUnit(world, "green", red.x + size / 2 + 10, red.y + size / 2 + 10);
    expect(sightOf(world, ["green"])(red)).toBe(0);
    expect(seen()).toBe(true);
  });

  it("só bonecos do jogador recebem a ordem", () => {
    const world = emptyWorld();
    const enemy = addUnit(world, "red", C, C);
    expect(command(world, "green", [enemy.id], C + 200, C, 4)).toBeUndefined();
    expect(enemy.order.kind).toBe("idle");
  });

  it("a ordem leva os bonecos até lá de verdade", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    command(world, "green", [unit.id], C + 80, C, 4);
    for (let i = 0; i < 70; i++) step(world);
    expect(unit.x).toBeCloseTo(C + 80);
    expect(unit.order.kind).toBe("idle");
  });
});

describe("atacar andando (F + clique)", () => {
  it("no chão vira atacar andando; num inimigo, ataque", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const enemy = addUnit(world, "red", C + 300, C);
    expect(attackMoveCommand(world, "green", [unit.id], C + 100, C, 4)).toEqual(
      { kind: "attackMove", at: { x: C + 100, y: C } },
    );
    expect(unit.order.kind).toBe("attackMove");
    attackMoveCommand(world, "green", [unit.id], enemy.x, enemy.y, 4);
    expect(unit.order).toEqual({
      kind: "attack",
      target: { kind: "unit", id: enemy.id },
    });
  });
});

describe("marcadores", () => {
  it("o marcador de ataque segue o alvo e some depois do tempo", () => {
    const world = emptyWorld();
    const enemy = addUnit(world, "red", C, C);
    const markers = new Markers();
    markers.add({ kind: "attack", target: { kind: "unit", id: enemy.id } }, 0);
    enemy.x += 30;
    const [view] = markers.list(world, 0.1);
    expect(view?.x).toBe(enemy.x);
    expect(markers.list(world, MARKER_SECONDS + 0.01)).toEqual([]);
  });
});
