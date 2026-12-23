import { describe, expect, it } from "vitest";
import { ruleTestConfig } from "../sim/testConfig";
import type { World } from "../sim/types";
import { STEPS_PER_SECOND, addUnit, createWorld, step } from "../sim/world";
import {
  Historian,
  niceTicks,
  strengthAt,
  strengthNow,
  thin,
  timeStep,
  type Sample,
} from "./history";

function quietWorld(): World {
  const world = createWorld(1, ruleTestConfig());
  for (const base of Object.values(world.bases)) base.spawnCooldown = 1e9;
  return world;
}

const sample = (seconds: number, green: number): Sample => ({
  seconds,
  strength: { green, gray: 0, purple: 0, red: 0 },
});

describe("história da partida", () => {
  it("a força pesa cada boneco: um vermelho vale quatro verdes", () => {
    const world = quietWorld();
    const { green, red } = world.bases;
    for (let i = 0; i < 4; i++) addUnit(world, "green", green.x + 300, green.y);
    addUnit(world, "red", red.x - 300, red.y);
    const strength = strengthNow(world);
    expect(strength.green).toBe(strength.red);
    expect(strength.gray).toBe(0);
  });

  it("anota de tempos em tempos e guarda quando cada base caiu", () => {
    const world = quietWorld();
    addUnit(world, "green", world.map.center, world.map.center);
    const historian = new Historian();
    historian.note(world);
    for (let i = 1; i <= 5 * STEPS_PER_SECOND; i++) {
      if (i === 3 * STEPS_PER_SECOND) world.bases.purple.hp = 0;
      step(world);
      historian.note(world);
    }
    const { samples, falls } = historian.history;
    expect(samples.map((s) => s.seconds)).toEqual([0, 2, 4]);
    expect(falls).toEqual([{ gang: "purple", seconds: 3 }]);
  });

  it("o último instante entra, mesmo fora do intervalo", () => {
    const world = quietWorld();
    addUnit(world, "green", world.map.center, world.map.center);
    const historian = new Historian();
    for (const gang of ["gray", "purple", "red"] as const)
      world.bases[gang].hp = 0;
    step(world);
    historian.note(world);
    expect(world.finished).toBe(true);
    expect(historian.history.samples).toHaveLength(1);
    expect(historian.history.falls).toHaveLength(3);
  });

  it("enxugar mantém as pontas e o tamanho pedido", () => {
    const many = Array.from({ length: 1000 }, (_, i) => sample(i * 2, i));
    const few = thin(many, 160);
    expect(few).toHaveLength(160);
    expect(few[0]).toEqual(many[0]);
    expect(few[159]).toEqual(many[999]);
    for (let i = 1; i < few.length; i++)
      expect(few[i]!.seconds).toBeGreaterThan(few[i - 1]!.seconds);
    expect(thin(many.slice(0, 5), 160)).toHaveLength(5);
  });

  it("acha a força entre duas amostras", () => {
    const samples = [sample(0, 0), sample(10, 20)];
    expect(strengthAt(samples, "green", 5)).toBe(10);
    expect(strengthAt(samples, "green", 0)).toBe(0);
    expect(strengthAt(samples, "green", 99)).toBe(20);
  });

  it("eixos com números redondos", () => {
    expect(niceTicks(143, 4)).toEqual([0, 50, 100, 150]);
    expect(niceTicks(12, 4)).toEqual([0, 5, 10, 15]);
    expect(niceTicks(0, 4)[0]).toBe(0);
    expect(niceTicks(0, 4).length).toBeGreaterThan(1);
    expect(timeStep(720)).toBe(120);
    expect(timeStep(40)).toBe(30);
  });
});
