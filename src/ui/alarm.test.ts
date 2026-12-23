import { describe, expect, it } from "vitest";
import { attack } from "../sim/commands";
import { ruleTestConfig } from "../sim/testConfig";
import type { GangId, World } from "../sim/types";
import { STEPS_PER_SECOND, addUnit, createWorld, step } from "../sim/world";
import { BaseAlarm, baseOnScreen, edgeToward } from "./alarm";
import { STRINGS } from "./i18n";

const VIEW = { width: 1600, height: 900 };

function besieged(...gangs: GangId[]): World {
  const world = createWorld(1, ruleTestConfig());
  for (const base of Object.values(world.bases)) {
    base.spawnCooldown = 1e9;
    base.archerCooldown = 1e9;
  }
  const { green } = world.bases;
  gangs.forEach((gang, i) => {
    const unit = addUnit(world, gang, green.x + 224, green.y - 120 + i * 60);
    unit.hp = unit.maxHp = 1e6;
    attack(world, [unit.id], { kind: "base", gang: "green" });
  });
  return world;
}

function run(world: World, alarm: BaseAlarm, seconds: number): void {
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
    step(world);
    alarm.note(world);
  }
}

describe("aviso de base atacada", () => {
  it("em paz, não avisa; atacada, diz quem, quantos e quanto resta", () => {
    const calm = besieged();
    const quiet = new BaseAlarm("green");
    run(calm, quiet, 2);
    expect(quiet.siege(calm)).toBeNull();

    const world = besieged("red", "red");
    const alarm = new BaseAlarm("green");
    run(world, alarm, 2);
    const siege = alarm.siege(world);
    expect(siege).toMatchObject({ gangs: ["red"], attackers: 2 });
    expect(siege!.left).toBeLessThan(1);
    // A base de outro não é problema do jogador.
    const other = new BaseAlarm("purple");
    run(world, other, 1);
    expect(other.siege(world)).toBeNull();
  });

  it("depois do último soco, fica um pouco e some", () => {
    const world = besieged("red");
    const alarm = new BaseAlarm("green");
    run(world, alarm, 1);
    world.units.clear();
    addUnit(world, "red", world.map.center, world.map.center);
    run(world, alarm, 2);
    expect(alarm.siege(world)).toMatchObject({ attackers: 1 });
    run(world, alarm, 2);
    expect(alarm.siege(world)).toBeNull();
  });

  it("base caída não avisa mais", () => {
    const world = besieged("red");
    const alarm = new BaseAlarm("green");
    run(world, alarm, 1);
    world.bases.green.hp = 0;
    run(world, alarm, 0.1);
    expect(alarm.siege(world)).toBeNull();
  });

  it("sabe quando a base está na tela e para que lado ela fica", () => {
    const camera = { x: 3000, y: 3000, zoom: 1 };
    expect(baseOnScreen({ x: 3100, y: 2900 }, camera, VIEW)).toBe(true);
    expect(baseOnScreen({ x: 1000, y: 3000 }, camera, VIEW)).toBe(false);
    expect(edgeToward({ x: 1000, y: 3000 }, camera, VIEW)).toEqual({
      x: 0,
      y: 0.5,
    });
    expect(edgeToward({ x: 3000, y: 6000 }, camera, VIEW)).toEqual({
      x: 0.5,
      y: 1,
    });
  });

  it("junta os nomes das gangues", () => {
    const { list } = STRINGS.pt;
    expect(list(["Roxa"])).toBe("Roxa");
    expect(list(["Cinza", "Roxa"])).toBe("Cinza e Roxa");
    expect(list(["Cinza", "Roxa", "Vermelha"])).toBe("Cinza, Roxa e Vermelha");
  });
});
