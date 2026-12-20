// Todos os números do jogo num lugar só. O teste de equilíbrio (entrega 7) vai
// mexer aqui; nenhum outro arquivo do motor deve ter número de regra solto.
// Tempos em segundos e distâncias em pixels do mundo.

import type { GangId } from "./types";

/** Ordem fixa das gangues. Percorrer sempre nesta ordem mantém o jogo determinístico. */
export const GANG_IDS: readonly GangId[] = ["green", "gray", "purple", "red"];

/** Nível da IA, escolhido pelo jogador no menu. */
export type Difficulty = "easy" | "normal" | "hard";
export const DIFFICULTIES: readonly Difficulty[] = ["easy", "normal", "hard"];

/**
 * O que muda de um nível para outro. A IA nunca ganha vida, dano ou bonecos
 * extras: só joga melhor ou pior.
 */
export type AiLevel = {
  /** Segundos entre uma decisão e a próxima (tempo de reação). */
  thinkInterval: number;
  /**
   * Ataca quando a própria força chegar a esta fração da força do alvo.
   * Cada IA sorteia um valor entre o mínimo e o máximo: umas são mais
   * ousadas que outras, e as partidas não ficam todas iguais.
   */
  attackRatioMin: number;
  attackRatioMax: number;
  /** Reforços esperam no ponto de encontro até juntar este tanto. */
  reinforceBatch: number;
  /** Recua quando a força inimiga em volta passar desta vezes a própria. */
  retreatRatio: number;
  /** Peso do jogador na escolha do alvo (1 = igual às outras gangues). */
  playerFocus: number;
};

export type GangStats = {
  /** Segundos entre um boneco e o próximo. */
  spawnInterval: number;
  hp: number;
  /** Dano por segundo de soco. */
  dps: number;
  /** Bonecos com que a gangue começa. */
  startingUnits: number;
};

export type GameConfig = {
  map: {
    /** Lado do quadrado que contém o octógono. */
    size: number;
    /** Quanto de cada canto é cortado, em fração do lado. */
    cornerCut: number;
    /** Distância de cada base ao centro, em fração do lado, nos dois eixos. */
    baseOffset: number;
  };
  gangs: Record<GangId, GangStats>;
  unit: {
    /** Bonecos vivos por gangue, no máximo. Cheio, a base espera alguém morrer. */
    maxPerGang: number;
    radius: number;
    /** Pixels por segundo. */
    speed: number;
    /** Até onde um boneco parado enxerga um inimigo para ir socar. */
    aggroRange: number;
    /** Até onde um boneco parado se afasta do lugar dele perseguindo alguém. */
    leashRange: number;
    /** Folga entre as bordas para o soco alcançar. */
    punchReach: number;
    /** Segundos entre um soco e o próximo. */
    punchInterval: number;
  };
  base: {
    /** Lado do quadrado da base. */
    size: number;
    hp: number;
  };
  archer: {
    range: number;
    damage: number;
    /** Segundos entre uma flecha e a próxima. */
    interval: number;
  };
  /** Parte da IA que é igual em todos os níveis. */
  ai: {
    /** Onde o exército se junta: fração do caminho entre a base e o centro. */
    rallyFraction: number;
    /** Inimigos a até esta distância da base fazem a IA defender. */
    defenseRadius: number;
    /** Exército mínimo para atacar, em segundos de produção. */
    minArmySeconds: number;
    /** Com o exército neste tamanho (fração do limite), ataca de qualquer jeito. */
    fullArmy: number;
    /** Raio em volta da linha de frente usado para medir a briga. */
    battleRadius: number;
  };
  aiLevels: Record<Difficulty, AiLevel>;
};

// Vida e dano crescem na mesma proporção do tempo de nascer. Assim cada
// segundo de produção vale o mesmo para todas as gangues (veja o HANDOFF).
// Os bonecos iniciais somam 12 s de produção para cada uma.
export const DEFAULT_CONFIG: GameConfig = {
  map: { size: 5400, cornerCut: 0.2, baseOffset: 0.31 },
  gangs: {
    green: { spawnInterval: 1.5, hp: 40, dps: 6, startingUnits: 8 },
    gray: { spawnInterval: 3, hp: 80, dps: 12, startingUnits: 4 },
    purple: { spawnInterval: 4.5, hp: 120, dps: 18, startingUnits: 3 },
    red: { spawnInterval: 6, hp: 160, dps: 24, startingUnits: 2 },
  },
  unit: {
    maxPerGang: 100,
    radius: 8,
    speed: 80,
    aggroRange: 150,
    leashRange: 300,
    punchReach: 4,
    punchInterval: 0.5,
  },
  base: { size: 160, hp: 4000 },
  archer: { range: 300, damage: 10, interval: 1 },
  ai: {
    rallyFraction: 0.15,
    defenseRadius: 550,
    minArmySeconds: 30,
    fullArmy: 0.9,
    battleRadius: 400,
  },
  // Fácil: reage devagar, ataca só com folga, manda reforço em bolos
  // grandes, insiste em brigas perdidas e deixa o jogador mais em paz.
  // Difícil: o contrário, e prefere o jogador como alvo.
  aiLevels: {
    easy: {
      thinkInterval: 2.5,
      attackRatioMin: 1.3,
      attackRatioMax: 1.7,
      reinforceBatch: 10,
      retreatRatio: 3,
      playerFocus: 0.5,
    },
    normal: {
      thinkInterval: 1,
      attackRatioMin: 0.9,
      attackRatioMax: 1.3,
      reinforceBatch: 6,
      retreatRatio: 1.6,
      playerFocus: 1,
    },
    hard: {
      thinkInterval: 0.5,
      attackRatioMin: 0.8,
      attackRatioMax: 1.1,
      reinforceBatch: 5,
      retreatRatio: 1.4,
      playerFocus: 1.5,
    },
  },
};
