import "./style.css";

import { createAi, updateAi } from "../sim/ai";
import { GANG_IDS } from "../sim/config";
import type { GangId } from "../sim/types";
import { createWorld, step } from "../sim/world";
import { Animations } from "./animation";
import { screenToWorld, type Camera, type View } from "./camera";
import { Effects } from "./effects";
import { STRINGS, detectLang } from "./i18n";
import { createCameraInput } from "./input";
import { startLoop } from "./loop";
import { minimapToWorld } from "./minimap";
import { createOrderInput, type OrderAction } from "./orderInput";
import { createRenderer } from "./renderer";
import {
  Markers,
  attackMoveCommand,
  command,
  pruneSelection,
  targetAt,
  unitAt,
  unitsInBox,
} from "./selection";

// Junta motor e tela: cria o mundo, roda o loop de passo fixo e desenha.
// Endereço aceita ?seed=123 (repetir uma partida), ?lang=en e ?watch (a gangue
// do jogador também vira IA e o jogador só assiste).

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
  const watch = params.has("watch");
  // A escolha da gangue chega na entrega 6.
  const player: GangId = "green";

  const world = createWorld(seed);
  const ais = GANG_IDS.filter((gang) => watch || gang !== player).map((gang) =>
    createAi(world, gang),
  );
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
  const orders = createOrderInput(canvas, {
    toWorld: (sx, sy) => screenToWorld(camera, view, sx, sy),
    minimap: (sx, sy) => minimapToWorld(view, world.map.size, sx, sy),
  });

  const selected = new Set<number>();
  const markers = new Markers();
  let clock = 0;
  let cursor = "";
  let commanded = false;

  // Folga do clique em pixels de tela, convertida para o mundo: com pouco
  // zoom, acertar um boneco continua tão fácil quanto de perto.
  const slack = (): number => 6 / camera.zoom;

  const apply = (action: OrderAction): void => {
    if (watch) return;
    switch (action.kind) {
      case "box":
        if (!action.additive) selected.clear();
        for (const id of unitsInBox(world, player, action.a, action.b))
          selected.add(id);
        return;
      case "click": {
        const unit = unitAt(
          world,
          action.at.x,
          action.at.y,
          slack(),
          (u) => u.gang === player,
        );
        if (!action.additive) selected.clear();
        if (!unit) return;
        if (action.additive && selected.has(unit.id)) selected.delete(unit.id);
        else selected.add(unit.id);
        return;
      }
      case "command": {
        if (world.finished) return;
        const done = command(
          world,
          player,
          selected,
          action.at.x,
          action.at.y,
          slack(),
        );
        if (done) {
          markers.add(done, clock);
          commanded = true;
        }
        return;
      }
      case "attackMove": {
        if (world.finished) return;
        const done = attackMoveCommand(
          world,
          player,
          selected,
          action.at.x,
          action.at.y,
          slack(),
        );
        if (done) markers.add(done, clock);
        return;
      }
      case "all":
        for (const unit of world.units.values())
          if (unit.gang === player) selected.add(unit.id);
        return;
      case "clear":
        selected.clear();
        return;
    }
  };

  startLoop({
    step() {
      for (const ai of ais) updateAi(world, ai);
      animations.beforeStep(world);
      step(world);
      effects.addFromEvents(
        world,
        (id) => animations.units.get(id)?.facing ?? 0,
      );
      animations.afterStep(world);
    },
    frame(alpha, seconds) {
      clock += seconds;
      camera = input.update(camera, view, seconds);
      for (const action of orders.take()) apply(action);
      pruneSelection(world, selected);

      // Mira sobre um inimigo quando há bonecos para mandar atacar.
      const p = orders.pointer();
      const aiming =
        selected.size > 0 &&
        (orders.armed() ||
          (p !== null &&
            targetAt(world, player, p.x, p.y, slack()) !== undefined));
      const wanted = aiming ? "crosshair" : "default";
      if (wanted !== cursor) canvas.style.cursor = cursor = wanted;

      effects.trackTargets(world);
      draw({
        world,
        camera,
        view,
        dpr,
        alpha,
        animations,
        effects,
        player: watch ? null : player,
        text,
        selected,
        box: orders.box(),
        markers: markers.list(world, clock),
        // A dica some depois que o jogador mexeu na câmera e deu uma ordem.
        showHint: !watch && !(input.used() && commanded),
      });
    },
  });
}
