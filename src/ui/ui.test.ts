import { describe, expect, it } from "vitest";
import { attack } from "../sim/commands";
import { CLASS_IDS, DEFAULT_CONFIG, GANG_IDS } from "../sim/config";
import { addUnit, createWorld, step } from "../sim/world";
import { Animations } from "./animation";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampCamera,
  screenToWorld,
  worldToScreen,
  zoomAt,
} from "./camera";
import { Effects } from "./effects";
import { STRINGS, detectLang } from "./i18n";
import { MAX_FRAME_MS, MAX_HIDDEN_MS, STEP_MS, consumeSteps } from "./loop";
import { minimapRect, minimapToWorld } from "./minimap";

describe("loop de passo fixo", () => {
  it("roda um passo a cada 1/60 s e guarda a sobra", () => {
    expect(consumeSteps(0, STEP_MS * 2.5).steps).toBe(2);
    expect(consumeSteps(0, STEP_MS * 2.5).accumulator).toBeCloseTo(
      STEP_MS * 0.5,
    );
  });

  it("a sobra de um quadro entra no próximo", () => {
    const first = consumeSteps(0, STEP_MS * 0.6);
    expect(first.steps).toBe(0);
    expect(consumeSteps(first.accumulator, STEP_MS * 0.6).steps).toBe(1);
  });

  it("monitores diferentes rodam o mesmo número de passos por segundo", () => {
    for (const hz of [30, 60, 144]) {
      let acc = 0;
      let total = 0;
      for (let frame = 0; frame < hz; frame++) {
        const r = consumeSteps(acc, 1000 / hz);
        acc = r.accumulator;
        total += r.steps;
      }
      expect(Math.abs(total - 60)).toBeLessThanOrEqual(1);
    }
  });

  it("um quadro travado não vira uma avalanche de passos", () => {
    expect(consumeSteps(0, 5000).steps).toBe(
      Math.floor(MAX_FRAME_MS / STEP_MS),
    );
  });

  it("com a aba escondida, recupera todo o tempo que passou", () => {
    // O Chrome chama o timer ~1 vez por segundo: 1 s vira 60 passos.
    // (Um passo pode ficar no acumulador por arredondamento.)
    const second = consumeSteps(0, 1000, MAX_HIDDEN_MS).steps;
    expect(Math.abs(second - 60)).toBeLessThanOrEqual(1);
    // Depois de 5 min escondida, ~1 vez por minuto: 1 min vira 3600 passos.
    const minute = consumeSteps(0, 60_000, MAX_HIDDEN_MS).steps;
    expect(Math.abs(minute - 3600)).toBeLessThanOrEqual(1);
  });

  it("mesmo escondida, uma volta muito longa tem limite", () => {
    expect(consumeSteps(0, 3_600_000, MAX_HIDDEN_MS).steps).toBe(
      Math.floor(MAX_HIDDEN_MS / STEP_MS),
    );
  });
});

describe("câmera", () => {
  const view = { width: 1200, height: 800 };
  const camera = { x: 1000, y: 2000, zoom: 0.8 };

  it("ida e volta entre tela e mundo dá no mesmo ponto", () => {
    const s = worldToScreen(camera, view, 1234, 2345);
    const w = screenToWorld(camera, view, s.x, s.y);
    expect(w.x).toBeCloseTo(1234);
    expect(w.y).toBeCloseTo(2345);
  });

  it("o centro da tela mostra o ponto da câmera", () => {
    expect(screenToWorld(camera, view, 600, 400)).toEqual({ x: 1000, y: 2000 });
  });

  it("o zoom mantém parado o ponto sob o cursor", () => {
    const before = screenToWorld(camera, view, 300, 150);
    const zoomed = zoomAt(camera, view, 300, 150, 1.5);
    const after = screenToWorld(zoomed, view, 300, 150);
    expect(zoomed.zoom).toBeCloseTo(1.2);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("o zoom tem limites", () => {
    expect(zoomAt(camera, view, 0, 0, 100).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(camera, view, 0, 0, 0.001).zoom).toBe(MIN_ZOOM);
  });

  it("a câmera não sai de cima do mapa", () => {
    expect(clampCamera({ x: -50, y: 9000, zoom: 1 }, 5400)).toEqual({
      x: 0,
      y: 5400,
      zoom: 1,
    });
  });
});

describe("minimapa", () => {
  const view = { width: 1200, height: 800 };

  it("um clique no minimapa vira o ponto certo do mapa", () => {
    const r = minimapRect(view);
    expect(minimapToWorld(view, 5400, r.x, r.y)).toEqual({ x: 0, y: 0 });
    const middle = minimapToWorld(
      view,
      5400,
      r.x + r.size / 2,
      r.y + r.size / 2,
    );
    expect(middle).toEqual({ x: 2700, y: 2700 });
  });

  it("um clique fora do minimapa não conta", () => {
    expect(minimapToWorld(view, 5400, 10, 10)).toBeUndefined();
  });
});

describe("textos", () => {
  it("português e inglês têm os mesmos textos", () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(
      Object.keys(STRINGS.pt).sort(),
    );
    for (const gang of GANG_IDS) {
      expect(STRINGS.pt.gangs[gang]).toBeTruthy();
      expect(STRINGS.en.gangs[gang]).toBeTruthy();
    }
  });

  it("escolhe o idioma pelo endereço e, sem ele, pelo navegador", () => {
    expect(detectLang("en", "pt-BR")).toBe("en");
    expect(detectLang(null, "pt-BR")).toBe("pt");
    expect(detectLang(null, "en-US")).toBe("en");
    expect(detectLang("xx", "fr-FR")).toBe("en");
  });
});

describe("animação e efeitos", () => {
  function emptyWorld() {
    const config = structuredClone(DEFAULT_CONFIG);
    // Sem prédios: o meio do mapa, onde os testes montam a cena, fica livre.
    config.map.buildings = false;
    for (const cls of CLASS_IDS) config.classes[cls].startingUnits = 0;
    return createWorld(1, config);
  }
  const C = DEFAULT_CONFIG.map.size / 2;

  it("interpola a posição entre o passo anterior e o atual", () => {
    const world = emptyWorld();
    const unit = addUnit(world, "green", C, C);
    const animations = new Animations();
    animations.beforeStep(world);
    unit.x += 10;
    expect(animations.positionOf(unit.id, unit, 0.5).x).toBeCloseTo(C + 5);
  });

  it("registra o soco e vira o boneco para o alvo", () => {
    const world = emptyWorld();
    const green = addUnit(world, "green", C, C);
    const red = addUnit(world, "red", C, C + 18);
    const animations = new Animations();
    animations.beforeStep(world);
    step(world);
    animations.afterStep(world);
    const look = animations.units.get(green.id);
    expect(look?.punchTick).toBe(world.tick);
    expect(look?.facing).toBeCloseTo(Math.atan2(red.y - green.y, 0));
  });

  it("o golpe que mata ainda gera faísca e o boneco tomba", () => {
    const world = emptyWorld();
    const red = addUnit(world, "red", C, C);
    const green = addUnit(world, "green", C + 18, C);
    green.hp = 1;
    attack(world, [red.id], { kind: "unit", id: green.id });
    step(world);
    const effects = new Effects();
    effects.addFromEvents(world);
    const kinds = effects.list.map((e) => e.kind);
    expect(kinds).toContain("hit");
    expect(kinds).toContain("ko");
  });
});
