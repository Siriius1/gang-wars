import { describe, expect, it } from "vitest";
import { attack, moveUnits } from "../sim/commands";
import { CLASS_IDS, DEFAULT_CONFIG } from "../sim/config";
import { buyUpgrade } from "../sim/economy";
import type { World } from "../sim/types";
import { addUnit, createWorld, step } from "../sim/world";
import { Animations } from "./animation";
import { Effects } from "./effects";
import {
  moveFrame,
  movePose,
  solveArm,
  ARM_LENGTH,
  type Move,
} from "./fighter";
import { STRIKES, type Pose } from "./pose";

const C = DEFAULT_CONFIG.map.size / 2;

function emptyWorld(): World {
  const config = structuredClone(DEFAULT_CONFIG);
  // Sem prédios: o meio do mapa, onde os testes montam a cena, fica livre.
  config.map.buildings = false;
  for (const cls of CLASS_IDS) {
    config.classes[cls].startingUnits = 0;
    config.classes[cls].spawnInterval = 1e9;
  }
  return createWorld(1, config);
}

function run(world: World, animations: Animations, steps: number): void {
  for (let i = 0; i < steps; i++) {
    animations.beforeStep(world);
    step(world);
    animations.afterStep(world);
  }
}

/** A maior diferença entre duas poses, em radianos (ou fração da altura). */
function gap(a: Pose, b: Pose): number {
  return Math.max(
    ...(Object.keys(a) as (keyof Pose)[]).map((k) => Math.abs(a[k] - b[k])),
  );
}

describe("poses", () => {
  const loops: Move[] = ["idle", "run", "guard", "cheer"];
  const once: Move[] = [
    "strike0",
    "strike1",
    "strike2",
    "strike3",
    "hurt",
    "ko",
  ];

  it("os movimentos que se repetem fecham o ciclo sem salto", () => {
    for (const move of loops)
      expect(gap(movePose(move, 0), movePose(move, 0.99999))).toBeLessThan(
        0.01,
      );
  });

  it("nenhum movimento dá saltos no meio", () => {
    for (const move of [...loops, ...once]) {
      for (let i = 0; i < 400; i++) {
        const jump = gap(
          movePose(move, i / 400),
          movePose(move, (i + 1) / 400),
        );
        expect(jump, `${move} em ${i / 400}`).toBeLessThan(0.35);
      }
    }
  });

  it("cada golpe termina já armando o próximo", () => {
    for (let i = 0; i < STRIKES; i++) {
      const end = movePose(`strike${i}` as Move, 1);
      const next = `strike${(i + 1) % STRIKES}` as Move;
      // O começo do golpe seguinte está entre o corpo armado e o impacto.
      expect(gap(end, movePose(next, 0))).toBeLessThan(
        gap(end, movePose(next, 0.15)),
      );
    }
  });

  it("o quadro guardado nunca sai da faixa do movimento", () => {
    for (const move of [...loops, ...once])
      for (const t of [-3.7, -0.01, 0, 0.5, 0.9999, 1, 12.3]) {
        const frame = moveFrame(move, t);
        expect(Number.isInteger(frame)).toBe(true);
        expect(frame).toBeGreaterThanOrEqual(0);
        expect(frame).toBeLessThan(40);
      }
  });
});

describe("braço do arqueiro", () => {
  it("a mão chega no ponto pedido, se estiver ao alcance", () => {
    const shoulder = { x: 10, y: -20 };
    const far = ARM_LENGTH * 0.8;
    for (const angle of [0, 1, 2, 3, -1, -2]) {
      const hand = {
        x: shoulder.x + Math.cos(angle) * far,
        y: shoulder.y + Math.sin(angle) * far,
      };
      const { upper, elbow } = solveArm(shoulder, hand);
      expect(Number.isFinite(upper)).toBe(true);
      // Ao alcance e dobrado: o cotovelo nem reto, nem fechado de todo.
      expect(elbow).toBeGreaterThan(0);
      expect(elbow).toBeLessThan(Math.PI);
    }
  });

  it("ponto longe demais: estica o braço, sem virar NaN", () => {
    const { upper, elbow } = solveArm({ x: 0, y: 0 }, { x: 9999, y: 0 });
    expect(Number.isFinite(upper)).toBe(true);
    expect(elbow).toBeLessThan(0.2);
  });
});

describe("movimento de cada boneco", () => {
  it("corre quando anda e volta a ficar parado quando chega", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const animations = new Animations();
    moveUnits(world, [unit.id], C + 150, C);
    run(world, animations, 40);
    expect(animations.units.get(unit.id)?.move).toBe("run");
    run(world, animations, 260);
    expect(animations.units.get(unit.id)?.move).toBe("idle");
  });

  it("quem bate solta o golpe e quem apanha sente", () => {
    const world = emptyWorld();
    const red = addUnit(world, "red", C, C);
    const green = addUnit(world, "green", C + 18, C);
    green.hp = green.maxHp = 1e6;
    red.hp = red.maxHp = 1e6;
    attack(world, [red.id], { kind: "unit", id: green.id });
    const animations = new Animations();
    const moves = new Set<string>();
    for (let i = 0; i < 180; i++) {
      run(world, animations, 1);
      moves.add(animations.units.get(red.id)!.move);
    }
    // Um combo: vários golpes diferentes, não sempre o mesmo soco.
    expect(
      [...moves].filter((m) => m.startsWith("strike")).length,
    ).toBeGreaterThanOrEqual(3);
    expect(animations.units.get(green.id)!.hurtTick).toBeGreaterThan(0);
  });

  it("a passagem entre dois movimentos começa cheia e acaba", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const animations = new Animations();
    run(world, animations, 5);
    moveUnits(world, [unit.id], C + 400, C);
    while (animations.units.get(unit.id)!.move !== "run")
      run(world, animations, 1);
    const look = animations.units.get(unit.id)!;
    expect(animations.blendAt(look, look.since)).toBe(1);
    expect(animations.blendAt(look, look.since + 30)).toBe(0);
  });

  it("comprar um item acende o brilho só na gangue que comprou", () => {
    const world = emptyWorld();
    const animations = new Animations();
    run(world, animations, 3);
    world.coins.purple = 1000;
    buyUpgrade(world, "purple", "defense");
    run(world, animations, 1);
    expect(animations.powerUps.get("purple")).toBe(world.tick);
    expect(animations.powerUps.has("green")).toBe(false);
  });

  it("no fim da partida, o relógio do desenho segue e quem venceu comemora", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "gray", C, C);
    const animations = new Animations();
    run(world, animations, 2);
    world.finished = true;
    world.winner = "gray";
    const tick = world.tick;
    run(world, animations, 20);
    expect(world.tick).toBe(tick);
    expect(animations.tick).toBe(tick + 20);
    expect(animations.units.get(unit.id)?.move).toBe("cheer");
  });
});

describe("nocaute e câmera", () => {
  it("o corpo voa para longe de quem bateu, com a roupa que usava", () => {
    const world = emptyWorld();
    const red = addUnit(world, "red", C, C);
    const green = addUnit(world, "green", C + 18, C);
    green.hp = 1;
    world.upgrades.green.defense = 2;
    attack(world, [red.id], { kind: "unit", id: green.id });
    step(world);
    const effects = new Effects();
    effects.addFromEvents(world);
    const ko = effects.list.find((e) => e.kind === "ko");
    if (ko?.kind !== "ko") throw new Error("sem nocaute");
    expect(ko.dir.x).toBeGreaterThan(0.9);
    expect(ko.gear.defense).toBe(2);
  });

  it("base caindo treme a câmera perto dela, por pouco tempo, e não longe", () => {
    const effects = new Effects();
    effects.list.push({
      kind: "collapse",
      start: 0,
      life: 168,
      at: { x: 0, y: 0 },
      gang: "red",
    });
    const near = effects.shake({ x: 50, y: 0 }, 5);
    expect(Math.hypot(near.x, near.y)).toBeGreaterThan(0.5);
    expect(effects.shake({ x: 5000, y: 0 }, 5)).toEqual({ x: 0, y: 0 });
    expect(effects.shake({ x: 50, y: 0 }, 100)).toEqual({ x: 0, y: 0 });
  });
});
