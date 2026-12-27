import { describe, expect, it } from "vitest";
import { CLASS_IDS, GANG_IDS } from "../sim/config";
import { attack, attackMove, moveUnits } from "../sim/commands";
import { buyUpgrade } from "../sim/economy";
import { sparringGang, trainingConfig } from "../sim/training";
import type { GangId } from "../sim/types";
import { createWorld, step } from "../sim/world";
import type { Camera } from "./camera";
import { Course, LESSON_IDS, PRAISE_SECONDS, type LessonId } from "./lessons";

const none = new Set<number>();

function start(player: GangId = "green") {
  // Sem dizer as classes, cada cor fica com a sua, na ordem das listas.
  const cls = CLASS_IDS[GANG_IDS.indexOf(player)]!;
  const world = createWorld(7, trainingConfig(cls));
  const course = new Course(world, player);
  const camera: Camera = { ...world.bases[player], zoom: 1 };
  const mine = (): number[] =>
    [...world.units.values()].filter((u) => u.gang === player).map((u) => u.id);
  /** Roda o motor até a lição andar (ou o tempo acabar). */
  const run = (seconds: number, selected: ReadonlySet<number> = none) => {
    const lesson = course.lesson;
    for (let i = 0; i < seconds * 60 && course.lesson === lesson; i++) {
      step(world);
      course.update(camera, selected, 1 / 60);
    }
    return course.lesson;
  };
  const skipTo = (id: LessonId) => {
    while (course.lesson !== id) course.skip();
  };
  return { world, course, camera, mine, run, skipTo };
}

describe("tutorial", () => {
  it("nada anda sozinho: a primeira lição espera o jogador", () => {
    const { run } = start();
    expect(run(5)).toBe("look");
  });

  it("cumprida a lição, elogia e só depois passa para a próxima", () => {
    const { course, camera } = start();
    course.cameraMoved(camera, { ...camera, x: camera.x + 800 });
    expect(course.update(camera, none, 0.1)).toBe(true);
    expect(course.lesson).toBe("look");
    expect(course.update(camera, none, PRAISE_SECONDS)).toBe(false);
    expect(course.lesson).toBe("zoom");
  });

  it("dá para pular todas, e o mundo continua de pé", () => {
    for (const player of GANG_IDS) {
      const { course, world } = start(player);
      for (const id of LESSON_IDS) {
        expect(course.lesson).toBe(id);
        course.skip();
      }
      expect(course.finished).toBe(true);
      expect(world.finished).toBe(false);
      step(world);
    }
  });

  it("rival do treino não nasce sozinho nem é da gangue do jogador", () => {
    for (const player of GANG_IDS) {
      expect(sparringGang(player)).not.toBe(player);
      const { world, run } = start(player);
      run(20);
      for (const u of world.units.values()) expect(u.gang).toBe(player);
    }
  });

  it.each(GANG_IDS)("a %s consegue cumprir as lições de rua", (player) => {
    const { world, course, mine, run, skipTo } = start(player);
    const rival = course.rival;

    skipTo("move");
    const spot = course.guide(none);
    if (spot?.kind !== "spot") throw new Error("sem lugar para ir");
    moveUnits(world, mine(), spot.at.x, spot.at.y);
    expect(run(40)).toBe("fight");

    const foe = [...world.units.values()].find((u) => u.gang === rival)!;
    attack(world, mine(), { kind: "unit", id: foe.id });
    expect(run(60)).toBe("charge");

    // Sem o F, não passa.
    expect(run(3)).toBe("charge");
    const ahead = course.guide(none);
    if (ahead?.kind !== "spot") throw new Error("sem lugar para atacar");
    course.note({ kind: "attackMove", at: ahead.at });
    attackMove(world, mine(), ahead.at.x, ahead.at.y);
    expect(run(90)).toBe("shop");

    expect(buyUpgrade(world, player, "attack")).toBe(true);
    expect(run(3)).toBe("groups");
    course.note({ kind: "saveGroup", slot: 1 });
    expect(run(1)).toBe("groups");
    course.note({ kind: "group", slot: 1, additive: false });
    expect(run(3)).toBe("minimap");
  });

  it.each(GANG_IDS)("a %s toma o fliperama e derruba a base", (player) => {
    const { world, course, mine, run, skipTo } = start(player);
    skipTo("arcade");
    const door = course.guide(none);
    if (door?.kind !== "spot") throw new Error("sem porta");
    moveUnits(world, mine(), door.at.x, door.at.y);
    expect(run(60)).toBe("siege");
    attack(world, mine(), { kind: "base", gang: course.rival });
    run(120);
    expect(world.bases[course.rival].destroyed).toBe(true);
    expect(course.finished).toBe(true);
  });
});
