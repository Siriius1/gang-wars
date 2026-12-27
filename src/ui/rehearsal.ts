// O ensaio: antes da primeira partida, com o menu tapando a tela, desenha uma
// vez cada coisa que só aparece no meio da briga (base caindo, nocaute, cena
// final, chuva, noite).
//
// O motivo é a placa de vídeo. Na primeira vez que ela vê um tipo de desenho
// (uma mistura de cor, um recorte, um degradê), precisa montar o programa que
// o pinta, e isso trava tudo de 100 a 180 ms. Sem ensaio, a travada caía bem
// na hora da explosão. Aqui ela cai onde ninguém percebe.

import { DEFAULT_CONFIG, GANG_IDS } from "../sim/config";
import type { GameEvent, GangId, World } from "../sim/types";
import { createWorld, step } from "../sim/world";
import { Animations, POWER_UP_STEPS } from "./animation";
import type { Weather } from "./atmosphere";
import { loadBases, prepareFall } from "./baseArt";
import type { Camera, View } from "./camera";
import type { Scene } from "./cinema";
import { Effects } from "./effects";
import type { Strings } from "./i18n";
import { noLooks } from "./looks";
import type { Frame } from "./renderer";

const STORM: Weather = { sky: [96, 104, 168], lamps: 1, rain: 1, flash: 0.6 };
/** Quadros para o chão de uma tela inteira ficar pronto, um pedaço por vez. */
const PAINT = 24;
const NOON: Weather = { sky: [255, 255, 255], lamps: 0, rain: 0, flash: 0 };

/**
 * Os quadros do ensaio, um por chamada; devolve true quando acabou. Um de
 * cada vez para o menu continuar respondendo entre eles.
 */
export function createRehearsal(
  draw: (frame: Frame) => void,
  text: Strings,
): (view: View, dpr: number) => boolean {
  const world = createWorld(1, DEFAULT_CONFIG);
  const animations = new Animations();
  const effects = new Effects();
  for (let i = 0; i < 40; i++) {
    animations.beforeStep(world);
    step(world);
    animations.afterStep(world);
  }
  const takes = script(world, animations, effects);
  let next = 0;
  let shot: Shot | null = null;
  let held = 0;
  let ready = false;
  void loadBases().then(() => (ready = true));

  return (view, dpr) => {
    if (!ready) return false;
    if (!shot || held <= 0) {
      const take = takes[next++];
      if (!take) return true;
      shot = take();
      held = shot.hold ?? 1;
    }
    held--;
    draw({
      world,
      camera: shot.camera,
      view,
      dpr,
      alpha: 0.5,
      animations,
      effects,
      looks: noLooks(),
      player: "green",
      text,
      selected: new Set([...world.units.keys()].slice(0, 4)),
      groups: [{ slot: 1, count: 4 }],
      box: { a: { x: shot.camera.x, y: shot.camera.y }, b: shot.corner },
      markers: [
        {
          kind: "move",
          x: shot.camera.x,
          y: shot.camera.y,
          size: 0,
          progress: 0.4,
        },
        {
          kind: "attack",
          x: shot.corner.x,
          y: shot.corner.y,
          size: 40,
          progress: 0.4,
        },
      ],
      showHint: true,
      weather: shot.weather,
      scene: shot.scene ?? null,
    });
    return next >= takes.length && held <= 0;
  };
}

type Shot = {
  /** Quadros parado aqui (1 se não disser): o chão é pintado aos pedaços. */
  hold?: number;
  camera: Camera;
  corner: { x: number; y: number };
  weather: Weather;
  scene?: { now: Scene; t: number };
};

function script(
  world: World,
  animations: Animations,
  effects: Effects,
): (() => Shot)[] {
  const at = (x: number, y: number, zoom: number, weather: Weather): Shot => ({
    camera: { x, y, zoom },
    corner: { x: x + 120, y: y + 90 },
    weather,
  });
  const { green, purple } = world.bases;
  const { center } = world.map;
  const happen = (events: GameEvent[]): void => {
    world.events = events;
    effects.addFromEvents(world, animations.tick);
  };
  const gear = { attack: 3, defense: 3, speed: 2, look: "none" as const };
  const fighter = (gang: GangId): { gang: GangId; gear: typeof gear } => ({
    gang,
    gear,
  });
  const finisher: Scene = {
    kind: "finisher",
    at: { x: center, y: center + 500 },
    side: 1,
    winner: fighter("green"),
    loser: fighter("red"),
    killerId: -1,
    last: true,
  };

  return [
    () => ({ ...at(green.x, green.y, 1, NOON), hold: PAINT }),
    () => at(green.x, green.y, 1.3, STORM),
    // O fliperama com dono e outro tomando: o tapete muda de cor.
    () => {
      if (world.arcade) {
        world.arcade.owner = "green";
        world.arcade.taker = "red";
        world.arcade.progress = 0.5;
      }
      return { ...at(center, center, 1, STORM), hold: PAINT };
    },
    () => at(center, center, 0.12, NOON),
    // Uma por quadro: cada pintura rachada é um desenho pesado.
    ...GANG_IDS.map((gang) => () => {
      prepareFall(gang, world.classes[gang]);
      return at(world.bases[gang].x, world.bases[gang].y, 1, NOON);
    }),
    // Briga: golpe, nocaute, flecha, moeda e o brilho da loja.
    () => {
      const [a, b] = [...world.units.values()].filter(
        (u) => u.gang === "green",
      );
      if (a && b) {
        green.hp = green.maxHp * 0.1;
        animations.powerUps.set("green", animations.tick - POWER_UP_STEPS / 2);
        happen([
          {
            kind: "punch",
            attackerId: a.id,
            target: { kind: "unit", id: b.id },
          },
          { kind: "arrow", from: "green", targetId: a.id },
          { kind: "unitDied", id: b.id, gang: "green", x: b.x, y: b.y },
          { kind: "reward", gang: "green", amount: 500, x: a.x, y: a.y },
        ]);
      }
      return at(green.x, green.y, 1, STORM);
    },
    () => {
      animations.tick += 6;
      return at(green.x, green.y, 1, STORM);
    },
    // A queda, em quatro momentos: racha, explode, afunda e fumega.
    () => {
      purple.hp = 0;
      purple.destroyed = true;
      happen([{ kind: "baseDestroyed", gang: "purple", by: null }]);
      animations.tick += 12;
      return at(purple.x, purple.y, 1, NOON);
    },
    // Uma gangue fora: a linha dela no placar apaga.
    () => {
      world.eliminated.push("purple");
      return at(green.x, green.y, 1, NOON);
    },
    ...[30, 40, 60].map((steps) => () => {
      animations.tick += steps;
      return at(purple.x, purple.y, 1, STORM);
    }),
    () => ({
      ...at(purple.x, purple.y, 1.2, STORM),
      scene: {
        now: {
          kind: "downfall",
          at: { x: purple.x, y: purple.y },
          gang: "purple",
          eliminated: true,
          last: false,
        },
        t: 1.6,
      },
    }),
    ...[0.7, 2.4, 3.4].map((t) => () => ({
      ...at(finisher.at.x, finisher.at.y, 2.4, STORM),
      scene: { now: finisher, t },
    })),
    // Às escuras: o véu e as lanternas.
    () => {
      world.config = { ...world.config, vision: { unit: 260, base: 490 } };
      return at(green.x, green.y, 1, NOON);
    },
    () => {
      world.finished = true;
      world.winner = "green";
      animations.tick += 200;
      return at(green.x, green.y, 1, NOON);
    },
  ];
}
