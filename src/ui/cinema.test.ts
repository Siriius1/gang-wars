import { noLooks } from "./looks";
import { describe, expect, it } from "vitest";
import { attack } from "../sim/commands";
import { CLASS_IDS, DEFAULT_CONFIG } from "../sim/config";
import type { World } from "../sim/types";
import { STEPS_PER_SECOND, addUnit, createWorld, step } from "../sim/world";
import {
  BLOWS,
  Cinema,
  SCENE_SECONDS,
  loserAt,
  restingPlace,
  sceneCamera,
  sceneFor,
  type Cue,
  type Finisher,
} from "./cinema";

const VIEW = { width: 1600, height: 900 };
const CAMERA = { x: 100, y: 200, zoom: 1.2 };

/** Rua vazia: ninguém nasce e a Verde já perdeu a base. */
function emptyStreet(): World {
  const config = structuredClone(DEFAULT_CONFIG);
  config.map.buildings = false;
  for (const cls of CLASS_IDS) {
    config.classes[cls].startingUnits = 0;
    config.classes[cls].spawnInterval = 1e6;
  }
  const world = createWorld(1, config);
  world.bases.green.hp = 0;
  world.bases.green.destroyed = true;
  return world;
}

/** A Vermelha derruba o último da Verde; devolve o mundo naquele passo. */
function lastPunch(): World {
  const world = emptyStreet();
  const at = world.map.center;
  const killer = addUnit(world, "red", at, at);
  const victim = addUnit(world, "green", at + 22, at);
  victim.hp = 0.5;
  attack(world, [killer.id], { kind: "unit", id: victim.id });
  for (let i = 0; i < 300; i++) {
    step(world);
    if (world.events.some((e) => e.kind === "gangEliminated")) return world;
  }
  throw new Error("ninguém caiu");
}

function finisher(): Finisher {
  const scene = sceneFor(lastPunch(), "red", noLooks());
  if (scene?.kind !== "finisher") throw new Error("sem cena");
  return scene;
}

describe("quando há cena", () => {
  it("o último da gangue caindo no soco vira o combo", () => {
    const scene = finisher();
    expect(scene.winner.gang).toBe("red");
    expect(scene.loser.gang).toBe("green");
    expect(scene.side).toBe(1);
    expect(scene.last).toBe(false);
  });

  it("morto por flecha: quem está por perto fecha a luta", () => {
    const world = lastPunch();
    const death = world.events.find((e) => e.kind === "unitDied");
    if (death?.kind !== "unitDied") throw new Error("ninguém caiu");
    world.events = world.events.filter((e) => e.kind !== "punch");
    expect(sceneFor(world, "red", noLooks())).toBeNull();
    world.events.push({ kind: "arrow", from: "red", targetId: death.id });
    expect(sceneFor(world, "red", noLooks())?.kind).toBe("finisher");
    for (const unit of world.units.values()) unit.x += 900;
    expect(sceneFor(world, "red", noLooks())).toBeNull();
  });

  it("briga alheia não interrompe o jogador, mas quem assiste vê", () => {
    const world = lastPunch();
    expect(sceneFor(world, "purple", noLooks())).toBeNull();
    expect(sceneFor(world, "green", noLooks())).not.toBeNull();
    expect(sceneFor(world, null, noLooks())).not.toBeNull();
  });

  it("a base do jogador caindo vira cena; um passo comum, não", () => {
    const world = emptyStreet();
    addUnit(world, "purple", world.map.center, world.map.center);
    step(world);
    expect(sceneFor(world, "purple", noLooks())).toBeNull();
    world.bases.purple.hp = 0;
    step(world);
    const scene = sceneFor(world, "purple", noLooks());
    expect(scene).toMatchObject({ kind: "downfall", eliminated: false });
  });

  it("base que cai pelo tempo não vira cena de quem só bateu nela antes", () => {
    for (const punched of [true, false]) {
      const world = emptyStreet();
      const { purple } = world.bases;
      addUnit(world, "purple", world.map.center, world.map.center);
      purple.lastHitBy = "red";
      purple.hp = punched ? 0 : 0.001;
      world.tick = world.config.pressure.startSeconds * STEPS_PER_SECOND;
      step(world);
      expect(purple.destroyed).toBe(true);
      expect(sceneFor(world, "red", noLooks()) !== null).toBe(punched);
    }
  });
});

describe("roteiro", () => {
  /** Passa a cena a 60 quadros por segundo e anota o que se ouviu. */
  const play = (cinema: Cinema): { cues: Cue[]; seconds: number } => {
    const cues: Cue[] = [];
    let frames = 0;
    while (cinema.active && frames < 3000) {
      cues.push(...cinema.advance(1 / 60));
      frames++;
    }
    return { cues, seconds: frames / 60 };
  };

  it("cada golpe toca uma vez, e a cena acaba sozinha", () => {
    const cinema = new Cinema();
    cinema.start(finisher(), CAMERA);
    expect(cinema.holds()).toBe(true);
    const { cues, seconds } = play(cinema);
    expect(cues.filter((c) => c === "blow")).toHaveLength(BLOWS.length - 1);
    expect(cues.slice(-2)).toEqual(["final", "land"]);
    // Com a câmera lenta, dura mais que o roteiro, mas não cansa.
    expect(seconds).toBeGreaterThan(SCENE_SECONDS.finisher);
    expect(seconds).toBeLessThan(7);
    expect(cinema.holds()).toBe(false);
  });

  it("pular corta para a saída", () => {
    const cinema = new Cinema();
    cinema.start(finisher(), CAMERA);
    for (let i = 0; i < 40; i++) cinema.advance(1 / 60);
    cinema.skip();
    expect(play(cinema).seconds).toBeLessThan(0.6);
  });

  it("a câmera sai de onde estava e volta para lá", () => {
    const scene = finisher();
    const end = SCENE_SECONDS.finisher;
    const start = sceneCamera(scene, 0, CAMERA, VIEW);
    const back = sceneCamera(scene, end, CAMERA, VIEW);
    for (const c of [start, back]) {
      expect(c.x).toBeCloseTo(CAMERA.x);
      expect(c.y).toBeCloseTo(CAMERA.y);
      expect(c.zoom).toBeCloseTo(CAMERA.zoom);
    }
    const middle = sceneCamera(scene, 1.5, CAMERA, VIEW);
    expect(middle.zoom).toBeGreaterThan(3);
    // No fim da partida, ela fica: o resultado aparece por cima.
    const stay = sceneCamera({ ...scene, last: true }, end, CAMERA, VIEW);
    expect(stay.zoom).toBeGreaterThan(3);
  });

  it("o corpo termina no chão, do lado para onde o golpe foi", () => {
    const scene = finisher();
    expect(loserAt(SCENE_SECONDS.finisher).lift).toBeCloseTo(0);
    expect(restingPlace(scene).x).toBeGreaterThan(scene.at.x + 50);
    expect(restingPlace({ ...scene, side: -1 }).x).toBeLessThan(scene.at.x);
  });
});
