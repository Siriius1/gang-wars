import "./style.css";

import type { GangId } from "../sim/types";
import { createWorld, step } from "../sim/world";
import { Animations } from "./animation";
import type { Camera, View } from "./camera";
import { runDemo } from "./demo";
import { Effects } from "./effects";
import { STRINGS, detectLang } from "./i18n";
import { createCameraInput } from "./input";
import { startLoop } from "./loop";
import { createRenderer } from "./renderer";

// Junta motor e tela: cria o mundo, roda o loop de passo fixo e desenha.
// Endereço aceita ?seed=123 (repetir uma partida), ?lang=en e ?demo.

export function startApp(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D indisponível neste navegador");
  const ctx = context;

  const params = new URLSearchParams(window.location.search);
  const seedParam = Number(params.get("seed"));
  const seed =
    Number.isInteger(seedParam) && seedParam > 0
      ? seedParam
      : Math.floor(Math.random() * 1_000_000) + 1;
  const text = STRINGS[detectLang(params.get("lang"), navigator.language)];
  const demo = params.has("demo");
  // A escolha da gangue chega na entrega 6.
  const player: GangId = "green";

  const world = createWorld(seed);
  const animations = new Animations();
  const effects = new Effects();
  const draw = createRenderer(ctx);

  const view: View = { width: 1, height: 1 };
  let dpr = 1;
  const resize = (): void => {
    // devicePixelRatio deixa o desenho nítido em telas com zoom do Windows.
    dpr = window.devicePixelRatio || 1;
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight;
    canvas.width = Math.round(view.width * dpr);
    canvas.height = Math.round(view.height * dpr);
  };
  resize();
  window.addEventListener("resize", resize);

  // Começa olhando para a própria base, um pouco puxado para o centro.
  const home = (): Camera => {
    const base = world.bases[player];
    return {
      x: base.x + (world.map.center - base.x) * 0.15,
      y: base.y + (world.map.center - base.y) * 0.15,
      zoom: 1,
    };
  };
  let camera = home();
  const input = createCameraInput(canvas, world.map.size, home);

  startLoop({
    step() {
      if (demo) runDemo(world);
      animations.beforeStep(world);
      step(world);
      effects.addFromEvents(
        world,
        (id) => animations.units.get(id)?.facing ?? 0,
      );
      animations.afterStep(world);
    },
    frame(alpha, seconds) {
      camera = input.update(camera, view, seconds);
      effects.trackTargets(world);
      draw({
        world,
        camera,
        view,
        dpr,
        alpha,
        animations,
        effects,
        player,
        text,
        showHint: !input.used(),
      });
    },
  });
}
