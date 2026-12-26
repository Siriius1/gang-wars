import { describe, expect, it } from "vitest";
import type { Unit, Vec, World } from "../sim/types";
import { createWorld, step } from "../sim/world";
import { Animations, EXIT_DELAY } from "./animation";
import { doorStep } from "./baseArt";
import { BODY_LIFT, unitAt, unitsInBox } from "./selection";
import { shownAt } from "./whereabouts";

/** Uma partida até o primeiro boneco da Verde nascer. */
function newborn(): {
  world: World;
  animations: Animations;
  unit: Unit;
  tick: () => void;
} {
  const world = createWorld(1);
  const animations = new Animations();
  const tick = (): void => {
    animations.beforeStep(world);
    step(world);
    animations.afterStep(world);
  };
  for (let i = 0; i < 600; i++) {
    tick();
    for (const id of animations.spawns.keys()) {
      const unit = world.units.get(id);
      if (unit?.gang === "green") return { world, animations, unit, tick };
    }
  }
  throw new Error("ninguém nasceu");
}

const apart = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

describe("onde o boneco aparece", () => {
  it("some atrás da porta, surge nela e termina no lugar de verdade", () => {
    const { world, animations, unit, tick } = newborn();
    expect(shownAt(animations, world, unit, 0)).toBeNull();

    for (let i = 0; i < EXIT_DELAY; i++) tick();
    const spawn = animations.spawns.get(unit.id);
    if (!spawn) throw new Error("sem porta");
    const door = doorStep(
      "green",
      world.bases.green,
      world.config.base.size,
      spawn.door,
    );
    const first = shownAt(animations, world, unit, 0);
    expect(first?.exit).not.toBeNull();
    expect(apart(first?.at ?? unit, door)).toBeLessThan(1);
    // É o caso do anel vazio: ele é visto longe de onde o motor o colocou.
    expect(apart(first?.at ?? unit, unit)).toBeGreaterThan(50);

    for (let i = 0; i < 400; i++) tick();
    const last = shownAt(animations, world, unit, 1);
    expect(last?.exit).toBeNull();
    expect(apart(last?.at ?? door, unit)).toBeLessThan(0.01);
  });

  it("caminha sem saltos até a rua", () => {
    const { world, animations, unit, tick } = newborn();
    for (let i = 0; i < EXIT_DELAY; i++) tick();
    let before = shownAt(animations, world, unit, 0)?.at;
    for (let i = 0; i < 300; i++) {
      tick();
      const now = shownAt(animations, world, unit, 0)?.at;
      if (!before || !now) throw new Error("sumiu no caminho");
      expect(apart(before, now)).toBeLessThan(12);
      before = now;
    }
  });

  it("o clique e a caixa pegam o boneco onde ele é visto", () => {
    const { world, animations, unit, tick } = newborn();
    const place = (u: Unit): Vec | null =>
      shownAt(animations, world, u, 1)?.at ?? null;
    const only = (u: Unit): boolean => u.id === unit.id;
    // Atrás da porta, não dá para clicar nem no lugar vazio da rua.
    expect(
      unitAt(world, unit.x, unit.y - BODY_LIFT, 4, only, place),
    ).toBeUndefined();

    for (let i = 0; i < EXIT_DELAY + 5; i++) tick();
    const at = place(unit);
    if (!at) throw new Error("ainda atrás da porta");
    const chest = { x: at.x, y: at.y - BODY_LIFT };
    expect(unitAt(world, chest.x, chest.y, 4, only, place)?.id).toBe(unit.id);
    expect(unitsInBox(world, "green", chest, chest, place)).toContain(unit.id);
    const empty = { x: unit.x, y: unit.y - BODY_LIFT };
    expect(unitAt(world, empty.x, empty.y, 4, only, place)).toBeUndefined();
    expect(unitsInBox(world, "green", empty, empty, place)).not.toContain(
      unit.id,
    );
  });
});
