// Configuração para os testes de regra ("um soco tira metade do dano por
// segundo", "a IA ataca quem é mais fraco"...). Os números das classes ficam
// fixos e redondos aqui, para um ajuste de equilíbrio no config.ts não
// quebrar teste que não tem nada a ver com equilíbrio.
// Sem prédios na cidade (o caminho pelas ruas tem testes próprios, em
// nav.test.ts e city.test.ts).
// Sem bonecos iniciais (cada teste monta a sua cena) e com personalidade
// neutra nas IAs, para o comportamento testado não depender do sorteio.

import { DEFAULT_CONFIG, type GameConfig } from "./config";

export function ruleTestConfig(): GameConfig {
  const config = structuredClone(DEFAULT_CONFIG);
  config.map.buildings = false;
  config.classes = {
    snake: { spawnInterval: 1.5, hp: 40, dps: 6, startingUnits: 0, bounty: 1 },
    wolf: { spawnInterval: 3, hp: 80, dps: 12, startingUnits: 0, bounty: 2 },
    bull: {
      spawnInterval: 4.5,
      hp: 120,
      dps: 18,
      startingUnits: 0,
      bounty: 3,
    },
    dragon: { spawnInterval: 6, hp: 160, dps: 24, startingUnits: 0, bounty: 4 },
  };
  config.personality = {
    caution: [1, 1],
    greed: [1, 1],
    homeliness: [1, 1],
    patience: [1, 1],
    stubbornness: [1, 1],
  };
  return config;
}
