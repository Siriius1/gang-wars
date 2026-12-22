// Uma partida na tela: o mundo, as IAs, a câmera, a seleção e as ordens.
// O app cria uma partida nova a cada "Jogar" e descarta a anterior com
// dispose(), que solta os ouvintes de mouse e teclado.
//
// Três modos:
// - play: o jogador comanda a gangue dele; as outras três são IA;
// - watch: as quatro são IA e o jogador mexe só na câmera;
// - showcase: o fundo do menu. Quatro IAs e câmera parada mostrando o mapa.

import { createAi, updateAi } from "../sim/ai";
import { GANG_IDS, type Difficulty } from "../sim/config";
import type { GangId, World } from "../sim/types";
import { createWorld, step } from "../sim/world";
import { Animations } from "./animation";
import { clampCamera, screenToWorld, type Camera, type View } from "./camera";
import { Effects } from "./effects";
import type { Strings } from "./i18n";
import { createCameraInput, type CameraInput } from "./input";
import { createShop, type Shop } from "./shop";
import { minimapToWorld } from "./minimap";
import {
  createOrderInput,
  type OrderAction,
  type OrderInput,
} from "./orderInput";
import type { Frame } from "./renderer";
import {
  Markers,
  attackMoveCommand,
  command,
  pruneSelection,
  targetAt,
  unitAt,
  unitsInBox,
} from "./selection";

export type MatchMode = "play" | "watch" | "showcase";

export type MatchOptions = {
  seed: number;
  mode: MatchMode;
  /** A gangue do jogador (no watch e no showcase, só decide onde a câmera começa). */
  player: GangId;
  difficulty: Difficulty;
  text: Strings;
};

/** Contagem por gangue, para a tela de fim. */
export type MatchStats = {
  born: Record<GangId, number>;
  lost: Record<GangId, number>;
};

export type Match = {
  readonly world: World;
  readonly mode: MatchMode;
  readonly player: GangId;
  readonly stats: MatchStats;
  step(): void;
  frame(alpha: number, seconds: number, view: View, dpr: number): void;
  dispose(): void;
};

export function createMatch(
  canvas: HTMLCanvasElement,
  draw: (frame: Frame) => void,
  options: MatchOptions,
): Match {
  const { mode, player, text } = options;
  const world = createWorld(options.seed);
  const humanGang = mode === "play" ? player : null;
  const ais = GANG_IDS.filter((gang) => gang !== humanGang).map((gang) =>
    createAi(world, gang, options.difficulty, humanGang),
  );
  const animations = new Animations();
  const effects = new Effects();
  const stats: MatchStats = { born: zeros(), lost: zeros() };
  let lastSeenId = 0;
  const countBirths = (): void => {
    // Os ids crescem sempre: quem tem id maior que o último visto é novo.
    for (const unit of world.units.values()) {
      if (unit.id > lastSeenId) stats.born[unit.gang]++;
    }
    lastSeenId = world.nextUnitId - 1;
  };
  countBirths();

  let view: View = { width: 1, height: 1 };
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

  // O fundo do menu não escuta o mouse nem o teclado.
  const input: CameraInput | null =
    mode === "showcase"
      ? null
      : createCameraInput(canvas, world.map.size, home);
  const orders: OrderInput | null =
    mode === "play"
      ? createOrderInput(canvas, {
          toWorld: (sx, sy) => screenToWorld(camera, view, sx, sy),
          minimap: (sx, sy) => minimapToWorld(view, world.map.size, sx, sy),
        })
      : null;

  // A loja é só de quem joga.
  const shop: Shop | null =
    mode === "play" ? createShop(world, player, text) : null;

  const selected = new Set<number>();
  const markers = new Markers();
  let clock = 0;
  let cursor = "";
  let commanded = false;

  // Folga do clique em pixels de tela, convertida para o mundo: com pouco
  // zoom, acertar um boneco continua tão fácil quanto de perto.
  const slack = (): number => 6 / camera.zoom;

  const apply = (action: OrderAction): void => {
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
      case "command":
      case "attackMove": {
        if (world.finished) return;
        const give = action.kind === "command" ? command : attackMoveCommand;
        const done = give(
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
      case "all":
        for (const unit of world.units.values())
          if (unit.gang === player) selected.add(unit.id);
        return;
    }
  };

  const setCursor = (wanted: string): void => {
    if (wanted !== cursor) canvas.style.cursor = cursor = wanted;
  };

  return {
    world,
    mode,
    player,
    stats,

    step() {
      for (const ai of ais) updateAi(world, ai);
      animations.beforeStep(world);
      step(world);
      for (const event of world.events)
        if (event.kind === "unitDied") stats.lost[event.gang]++;
      countBirths();
      effects.addFromEvents(
        world,
        (id) => animations.units.get(id)?.facing ?? 0,
      );
      animations.afterStep(world);
    },

    frame(alpha, seconds, nextView, dpr) {
      view = nextView;
      clock += seconds;

      if (mode === "showcase") {
        // O mapa inteiro cabendo na tela.
        camera = clampCamera(
          {
            x: world.map.center,
            y: world.map.center,
            zoom: Math.min(view.width, view.height) / (world.map.size * 1.05),
          },
          world.map.size,
        );
      } else if (input) {
        camera = input.update(camera, view, seconds);
      }

      if (orders) {
        for (const action of orders.take()) apply(action);
        pruneSelection(world, selected);
        // Mira sobre um inimigo quando há bonecos para mandar atacar.
        const p = orders.pointer();
        const aiming =
          selected.size > 0 &&
          (orders.armed() ||
            (p !== null &&
              targetAt(world, player, p.x, p.y, slack()) !== undefined));
        setCursor(aiming ? "crosshair" : "default");
      }

      shop?.update();
      effects.trackTargets(world);
      draw({
        world,
        camera,
        view,
        dpr,
        alpha,
        animations,
        effects,
        player: humanGang,
        text,
        hud: mode !== "showcase",
        selected,
        box: orders?.box() ?? null,
        markers: markers.list(world, clock),
        // A dica some depois que o jogador mexeu na câmera e deu uma ordem.
        showHint: mode === "play" && !((input?.used() ?? false) && commanded),
      });
    },

    dispose() {
      input?.dispose();
      orders?.dispose();
      shop?.dispose();
      setCursor("default");
    },
  };
}

function zeros(): Record<GangId, number> {
  return { green: 0, gray: 0, purple: 0, red: 0 };
}

/**
 * Classificação: o vencedor (ou quem ainda está vivo) primeiro, depois os
 * eliminados, do último a cair ao primeiro.
 */
export function ranking(world: World): GangId[] {
  const { winner, eliminated } = world;
  const alive = GANG_IDS.filter((g) => g !== winner && !eliminated.includes(g));
  return [...(winner ? [winner] : []), ...alive, ...[...eliminated].reverse()];
}
