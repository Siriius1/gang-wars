import { describe, expect, it } from "vitest";
import { createWorld } from "../sim/world";
import { Groups, middleOf } from "./groups";

describe("grupos com teclas", () => {
  const setup = () => {
    const world = createWorld(1);
    const ids = [...world.units.values()]
      .filter((u) => u.gang === "green")
      .map((u) => u.id);
    return { world, ids, groups: new Groups() };
  };

  it("guarda e devolve a seleção", () => {
    const { world, ids, groups } = setup();
    groups.save(1, new Set(ids.slice(0, 3)));
    expect(groups.recall(1, world, 0)?.ids).toEqual(ids.slice(0, 3));
    expect(groups.recall(2, world, 0)).toBeNull();
  });

  it("o boneco muda de grupo, em vez de ficar em dois", () => {
    const { world, ids, groups } = setup();
    groups.save(1, new Set(ids.slice(0, 3)));
    groups.save(2, new Set(ids.slice(2, 4)));
    expect(groups.list(world)).toEqual([
      { slot: 1, count: 2 },
      { slot: 2, count: 2 },
    ]);
  });

  it("seleção vazia não apaga o grupo", () => {
    const { world, ids, groups } = setup();
    groups.save(1, new Set(ids));
    groups.save(1, new Set());
    expect(groups.recall(1, world, 0)?.ids).toHaveLength(ids.length);
  });

  it("quem morre sai, e o grupo vazio some", () => {
    const { world, ids, groups } = setup();
    groups.save(3, new Set(ids.slice(0, 2)));
    world.units.delete(ids[0]!);
    expect(groups.list(world)).toEqual([{ slot: 3, count: 1 }]);
    world.units.delete(ids[1]!);
    expect(groups.list(world)).toEqual([]);
  });

  it("dois toques rápidos no mesmo número valem como duplo", () => {
    const { world, ids, groups } = setup();
    groups.save(1, new Set(ids));
    groups.save(2, new Set(ids.slice(0, 1)));
    expect(groups.recall(1, world, 1)?.double).toBe(false);
    expect(groups.recall(1, world, 1.2)?.double).toBe(true);
    expect(groups.recall(2, world, 1.3)?.double).toBe(false);
    expect(groups.recall(2, world, 3)?.double).toBe(false);
  });

  it("o meio do grupo", () => {
    const { world, ids } = setup();
    const [a, b] = [world.units.get(ids[0]!)!, world.units.get(ids[1]!)!];
    expect(middleOf(world, [a.id, b.id])).toEqual({
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    });
    expect(middleOf(world, [])).toBeNull();
  });
});
