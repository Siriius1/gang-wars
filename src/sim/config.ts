// Todos os números do jogo num lugar só. O teste de equilíbrio (entrega 7) vai
// mexer aqui; nenhum outro arquivo do motor deve ter número de regra solto.
// Tempos em segundos e distâncias em pixels do mundo.

import type { ClassId, GangId } from "./types";

/** Ordem fixa das gangues. Percorrer sempre nesta ordem mantém o jogo determinístico. */
export const GANG_IDS: readonly GangId[] = ["green", "gray", "purple", "red"];

/** Da mais numerosa à mais forte. */
export const CLASS_IDS: readonly ClassId[] = [
  "snake",
  "wolf",
  "bull",
  "dragon",
];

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

/** As linhas da loja. Cada uma tem níveis, comprados em sequência. */
export type UpgradeId =
  "attack" | "defense" | "speed" | "wall" | "watchmen" | "firstAid" | "recruit";

/** Ordem fixa da loja (na tela e na IA). */
export const UPGRADE_IDS: readonly UpgradeId[] = [
  "attack",
  "defense",
  "speed",
  "recruit",
  "wall",
  "watchmen",
  "firstAid",
];

export type UpgradeLevel = {
  price: number;
  /**
   * O efeito total com este nível comprado (não soma com o anterior). Em
   * fração (0,25 = +25%), menos no primeiros socorros: vida por segundo.
   */
  value: number;
};

export type ClassStats = {
  /** Segundos entre um boneco e o próximo. */
  spawnInterval: number;
  hp: number;
  /** Dano por segundo de soco. */
  dps: number;
  /** Bonecos com que a gangue começa. */
  startingUnits: number;
  /** Moedas para quem matar um boneco desta classe. */
  bounty: number;
};

export type GameConfig = {
  map: {
    /** Lado do quadrado que contém o octógono. */
    size: number;
    /** Quanto de cada canto é cortado, em fração do lado. */
    cornerCut: number;
    /**
     * Distância de cada base ao centro, em fração do lado, nos dois eixos.
     * 0,34559 × 6800 = 2350: a base fica no meio da praça dela.
     */
    baseOffset: number;
    /**
     * Se a cidade tem prédios. Sem eles, sobram só as ruas: os testes de
     * regra usam assim, para medir a regra sem depender do traçado.
     */
    buildings: boolean;
  };
  classes: Record<ClassId, ClassStats>;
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
    /**
     * Lado do quadrado da base: o lote inteiro da pintura, com o pátio e a
     * cerca. Se for menor que a pintura, os bonecos pisam em cima dela.
     */
    size: number;
    hp: number;
  };
  /**
   * Pressão do tempo: a partir de certo momento, todas as bases desmoronam
   * aos poucos. Sem isso, gangues de força parecida empatam para sempre,
   * porque derrubar uma base defendida custa caro demais.
   */
  pressure: {
    /** Segundos de partida até as bases começarem a desmoronar. */
    startSeconds: number;
    /** Segundos para uma base de vida cheia cair sozinha. */
    collapseSeconds: number;
  };
  archer: {
    /**
     * Alcance, medido do centro da base. Cresce junto com a base, para o
     * arqueiro alcançar sempre 220 px além da parede.
     */
    range: number;
    damage: number;
    /** Segundos entre uma flecha e a próxima. */
    interval: number;
  };
  economy: {
    /** Moedas para quem dá o último golpe numa base. */
    baseBounty: number;
    /** Até onde do centro da base o primeiros socorros cura (cresceu com a base). */
    firstAidRadius: number;
  };
  /** O fliperama do centro: quem toma ganha moedas até perder. */
  arcade: {
    /** Distância da parede em que um boneco conta para a conquista. */
    range: number;
    /** Segundos para tomar, com o bando na força cheia. */
    captureSeconds: number;
    /** Segundos de produção em volta do prédio para tomar na velocidade cheia. */
    fullForce: number;
    /** Moedas de cada pagamento, e o intervalo entre eles. */
    payout: number;
    payoutSeconds: number;
  };
  /**
   * Até onde cada boneco e cada base enxergam no modo às escuras (vision.ts).
   * Com unit em 0, todo mundo vê o mapa inteiro.
   */
  vision: { unit: number; base: number };
  shop: Record<UpgradeId, UpgradeLevel[]>;
  /** Parte da IA que é igual em todos os níveis. */
  ai: {
    /** Onde o exército se junta: fração do caminho entre a base e o centro. */
    rallyFraction: number;
    /** Inimigos a até esta distância da base fazem a IA defender. */
    defenseRadius: number;
    /**
     * Quanta força a IA usa na defesa, em vezes a força da ameaça. Quem está
     * em casa defende com sobra (4× a força = o dobro de bonecos), porque não
     * custa nada; do exército que está longe, volta só o que faltar para
     * vencer com folga pequena.
     */
    homeDefense: number;
    awayDefense: number;
    /** Exército mínimo para atacar, em segundos de produção. */
    minArmySeconds: number;
    /** Com o exército neste tamanho (fração do limite), ataca de qualquer jeito. */
    fullArmy: number;
    /** Raio em volta da linha de frente usado para medir a briga. */
    battleRadius: number;
    /**
     * Força extra exigida para atacar uma gangue que ainda tem base: lá o
     * defensor tem o arqueiro e os reforços nascendo do lado.
     */
    siegeRatio: number;
    /** Peso, na escolha do alvo, de uma base que outra gangue já está atacando. */
    joinFocus: number;
    /** Parte do exército que a IA pode mandar para o fliperama, no máximo. */
    arcadeShare: number;
    /** Força do bando do fliperama, em vezes a força de quem está lá. */
    arcadeRatio: number;
    /** Uma gangue é "líder" se tiver esta vezes a força da segunda maior. */
    leaderRatio: number;
    /** Peso do líder na escolha do alvo: todos tendem a ir contra ele. */
    leaderFocus: number;
    /**
     * Quanto a IA gosta de cada linha da loja. Ela junta moedas para o item
     * com o maior peso ÷ preço; a personalidade muda os pesos (a gananciosa
     * puxa para o ataque, a caseira para a defesa e a base).
     */
    shopWeights: Record<UpgradeId, number>;
  };
  aiLevels: Record<Difficulty, AiLevel>;
  /**
   * Faixas da personalidade de cada IA, sorteada pela semente no começo da
   * partida. Sem isso, as quatro IAs jogam igual, e a menor vantagem nos
   * números decide quase toda partida (o teste de equilíbrio mostrou isso).
   * [mínimo, máximo]; 1 = neutro.
   */
  personality: {
    /** Multiplica a força exigida para atacar (menor = mais ousada). */
    caution: [number, number];
    /** Peso de "o alvo está fraco" na escolha do alvo. */
    greed: [number, number];
    /** Peso de "o alvo está perto" na escolha do alvo. */
    homeliness: [number, number];
    /** Multiplica o tamanho do grupo de reforço. */
    patience: [number, number];
    /** Multiplica quanto aguenta antes de recuar. */
    stubbornness: [number, number];
  };
};

// Vida e dano crescem com o tempo de nascer elevado a 0,65, e não na mesma
// proporção. A proporção exata valeria se todos lutassem ao mesmo tempo (lei
// quadrática de Lanchester); no corpo a corpo, só a linha da frente alcança o
// inimigo, e o boneco forte sai na frente. O expoente veio do teste de
// equilíbrio, e o ajuste fino de cada gangue também (npm run balance; veja o
// HANDOFF). Em 256 partidas: Verde 27%, Cinza 27%, Roxa 30%, Vermelha 15%;
// com a loja e o limite de 150, depois do reajuste fino, em 2048 partidas:
// 24%, 25%, 23% e 28%. Na cidade (entrega 13), reajustado: 26%, 24%, 26% e 24%;
// com a base maior, de novo, em 512 partidas: 28%, 23%, 25% e 24%. Com a base
// do tamanho do lote e a IA que não volta inteira, em 1536: 22%, 27%, 26% e 25%.
// Com o mapa de 6800 e o fliperama, em 1280: 23%, 24%, 27% e 26%. Com a cor (e
// o canto do mapa) sorteada e as classes podendo repetir, em 256: Serpente
// 26%, Lobo 24%, Touro 24% e Dragão 26%. O modo às escuras tem a própria
// tabela (vision.ts).
// Os bonecos iniciais somam 12 s de produção para cada uma.
// A recompensa por boneco (bounty) segue o tempo de nascer: cada moeda vale
// 1,5 s de produção destruída.
export const DEFAULT_CONFIG: GameConfig = {
  map: { size: 6800, cornerCut: 0.2, baseOffset: 0.34559, buildings: true },
  classes: {
    snake: {
      spawnInterval: 1.5,
      hp: 42.07,
      dps: 6.352,
      startingUnits: 8,
      bounty: 1,
    },
    wolf: {
      spawnInterval: 3,
      hp: 60.61,
      dps: 9.142,
      startingUnits: 4,
      bounty: 2,
    },
    bull: {
      spawnInterval: 4.5,
      hp: 77.81,
      dps: 11.67,
      startingUnits: 3,
      bounty: 3,
    },
    dragon: {
      spawnInterval: 6,
      hp: 102.68,
      dps: 15.504,
      startingUnits: 2,
      bounty: 4,
    },
  },
  unit: {
    maxPerGang: 150,
    radius: 10,
    speed: 100,
    aggroRange: 180,
    leashRange: 360,
    punchReach: 5,
    punchInterval: 0.5,
  },
  base: { size: 420, hp: 4000 },
  pressure: { startSeconds: 900, collapseSeconds: 600 },
  archer: { range: 465, damage: 10, interval: 1 },
  economy: { baseBounty: 500, firstAidRadius: 650 },
  // 30 moedas por minuto: dominar o centro por uns 5 minutos paga um item
  // médio da loja, mais ou menos o que 75 bonecos derrubados rendem.
  arcade: {
    range: 110,
    captureSeconds: 12,
    fullForce: 18,
    payout: 5,
    payoutSeconds: 10,
  },
  vision: { unit: 0, base: 0 },
  // Uma partida rende de 300 a 600 moedas: ninguém compra tudo (a loja
  // inteira custa cerca de 1.200), então é preciso escolher um caminho.
  shop: {
    attack: [
      { price: 40, value: 0.1 },
      { price: 100, value: 0.25 },
      { price: 200, value: 0.45 },
    ],
    defense: [
      { price: 40, value: 0.1 },
      { price: 100, value: 0.25 },
      { price: 200, value: 0.45 },
    ],
    speed: [
      { price: 30, value: 0.1 },
      { price: 80, value: 0.2 },
    ],
    recruit: [{ price: 150, value: 0.15 }],
    wall: [{ price: 60, value: 0.3 }],
    watchmen: [{ price: 80, value: 0.5 }],
    firstAid: [{ price: 70, value: 2 }],
  },
  ai: {
    rallyFraction: 0.18,
    defenseRadius: 660,
    homeDefense: 4,
    awayDefense: 1.2,
    minArmySeconds: 30,
    fullArmy: 0.9,
    battleRadius: 480,
    siegeRatio: 1.4,
    joinFocus: 1.5,
    arcadeShare: 0.4,
    arcadeRatio: 1.3,
    leaderRatio: 1.3,
    leaderFocus: 2,
    shopWeights: {
      attack: 1,
      defense: 1,
      speed: 0.4,
      recruit: 0.9,
      wall: 0.5,
      watchmen: 0.4,
      firstAid: 0.5,
    },
  },
  personality: {
    caution: [0.75, 1.35],
    greed: [0.5, 1.5],
    homeliness: [0.5, 1.5],
    patience: [0.6, 1.6],
    stubbornness: [0.8, 1.3],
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
