// O formato do estado do jogo. É o contrato entre o motor e a tela: a tela só
// lê estes dados; para mudar algo, chama as funções do motor.

import type { GameConfig, UpgradeId } from "./config";
import type { Arcade } from "./arcade";
import type { City } from "./city";
import type { Octagon } from "./map";
import type { Navigator } from "./nav";
import type { Random } from "./random";

/** A cor: quem é quem na partida. Não muda nada na força. */
export type GangId = "green" | "gray" | "purple" | "red";

/** A classe: os números da gangue. Duas gangues podem ter a mesma. */
export type ClassId = "snake" | "wolf" | "bull" | "dragon";

export type Vec = { x: number; y: number };

/** Para quem uma ordem de ataque aponta: um boneco ou a base de uma gangue. */
export type TargetRef =
  { kind: "unit"; id: number } | { kind: "base"; gang: GangId };

export type Order =
  /** Parado: soca sozinho quem chegar perto, sem se afastar muito do lugar. */
  | { kind: "idle" }
  /** Anda até o ponto e ignora inimigos no caminho. */
  | { kind: "move"; x: number; y: number }
  /**
   * Persegue o alvo e soca até ele morrer. Às escuras, `seen` guarda onde a
   * gangue viu o alvo pela última vez.
   */
  | { kind: "attack"; target: TargetRef; seen?: Vec }
  /** Anda até o ponto, mas briga com quem encontrar no caminho. */
  | { kind: "attackMove"; x: number; y: number };

export type Unit = {
  id: number;
  gang: GangId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  order: Order;
  /** Onde o boneco ficou parado. Ele não persegue ninguém para longe daqui. */
  anchor: Vec;
  /** Passos que faltam para poder socar de novo. */
  punchCooldown: number;
  /** Quem bateu por último: leva a recompensa se o boneco morrer. */
  lastHitBy: GangId | null;
};

export type Base = {
  gang: GangId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  /** Passos que faltam para criar o próximo boneco. */
  spawnCooldown: number;
  /** Passos que faltam para o arqueiro atirar de novo. */
  archerCooldown: number;
  /** Quem bateu por último: leva o bônus se a base cair por golpe. */
  lastHitBy: GangId | null;
};

/**
 * O que aconteceu no último passo. A tela usa para animar (flecha voando,
 * soco, boneco caindo) sem o motor precisar saber de animação.
 */
export type GameEvent =
  | { kind: "arrow"; from: GangId; targetId: number }
  | { kind: "punch"; attackerId: number; target: TargetRef }
  | { kind: "unitDied"; id: number; gang: GangId; x: number; y: number }
  /** `by`: quem derrubou na porrada; null se foi a pressão do tempo. */
  | { kind: "baseDestroyed"; gang: GangId; by: GangId | null }
  /** Moedas ganhas por uma gangue (kill ou base derrubada), em (x, y). */
  | { kind: "reward"; gang: GangId; amount: number; x: number; y: number }
  /** O fliperama mudou de dono (from = o dono anterior, se tinha). */
  | { kind: "arcadeTaken"; gang: GangId; from: GangId | null }
  | { kind: "gangEliminated"; gang: GangId };

/**
 * O trecho de caminho que um boneco está seguindo. Guardado para não
 * recalcular a cada passo; vale até until ou até ele chegar no ponto.
 */
export type Route = {
  /** Casa do destino quando o trecho foi calculado. */
  goal: number;
  point: Vec;
  /** Indo direto ao destino (nada no meio): segue o destino, mesmo que ele ande. */
  direct: boolean;
  until: number;
};

export type World = {
  config: GameConfig;
  /** A classe de cada gangue nesta partida (draft.ts). */
  classes: Record<GangId, ClassId>;
  map: Octagon;
  /** Ruas, praças e prédios. Não muda durante a partida. */
  city: City;
  /** Campos de distância da cidade (cache, não é estado do jogo). */
  nav: Navigator;
  /** Trecho de caminho de cada boneco (cache, não é estado do jogo). */
  routes: Map<number, Route>;
  /** Quantos passos já rodaram. */
  tick: number;
  random: Random;
  nextUnitId: number;
  /** Map mantém a ordem de criação, o que deixa a simulação determinística. */
  units: Map<number, Unit>;
  bases: Record<GangId, Base>;
  /** O fliperama do centro. null na cidade sem prédios. */
  arcade: Arcade | null;
  /** Gangues eliminadas, na ordem em que caíram. */
  eliminated: GangId[];
  finished: boolean;
  /** Última gangue de pé. null se ainda não acabou ou se as últimas caíram juntas. */
  winner: GangId | null;
  events: GameEvent[];
  /** Moedas de cada gangue, para gastar na loja. */
  coins: Record<GangId, number>;
  /** Nível comprado de cada linha da loja (0 = nada). */
  upgrades: Record<GangId, Record<UpgradeId, number>>;
};
