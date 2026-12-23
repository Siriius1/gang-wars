// A lista de tudo o que o jogo toca: cada som e cada camada da música, com a
// receita. Calcular tudo leva quase um segundo de contas; por isso quem pede é
// o compositor (composer.ts), que faz isso fora da linha que desenha a tela.

import { LAYERS, makeLayer } from "./music";
import * as synth from "./synth";
import type { Samples } from "./synth";

export type Recipe = { name: string; make: () => Samples };

/** Na ordem em que fazem falta: primeiro os cliques e golpes, depois a música. */
export const RECIPES: readonly Recipe[] = [
  { name: "tick", make: () => synth.tick(660) },
  { name: "group", make: () => synth.tick(880) },
  { name: "move", make: () => synth.order(false) },
  { name: "attack", make: () => synth.order(true) },
  { name: "buy", make: synth.buy },
  ...[0, 1, 2, 3].flatMap((v) => [
    { name: `punch${v}`, make: () => synth.punch(v, 0) },
    { name: `metal${v}`, make: () => synth.punch(v, 2) },
    { name: `ko${v}`, make: () => synth.knockout(v) },
  ]),
  { name: "arrow", make: synth.arrow },
  { name: "coin", make: synth.coin },
  { name: "jackpot", make: synth.jackpot },
  ...LAYERS.map((layer) => ({ name: layer, make: () => makeLayer(layer) })),
  { name: "collapse", make: synth.collapse },
  { name: "alarm", make: synth.alarm },
  { name: "trophy", make: synth.trophy },
  { name: "arcadeWon", make: () => synth.arcade(true) },
  { name: "arcadeLost", make: () => synth.arcade(false) },
  { name: "rain", make: synth.rain },
  { name: "thunder", make: synth.thunder },
  { name: "win", make: () => synth.fanfare(true) },
  { name: "lose", make: () => synth.fanfare(false) },
];

/** O que o ajudante manda de volta. */
export type Made = { name: string; samples: Samples };
