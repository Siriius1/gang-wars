// Gerador de números aleatórios com semente (algoritmo mulberry32).
// O motor nunca usa Math.random: com a mesma semente, a partida inteira se
// repete igual. Isso deixa os testes estáveis e permite reproduzir um bug ou
// rodar milhares de partidas no teste de equilíbrio e comparar resultados.

export type Random = {
  /** Número em [0, 1). */
  next(): number;
  /**
   * Inteiro em [min, max], incluindo as duas pontas.
   * Lança RangeError se min ou max não forem inteiros ou se min > max.
   */
  int(min: number, max: number): number;
};

export function createRandom(seed: number): Random {
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    int(min, max) {
      // Falhar alto: um intervalo errado aqui vira um bug silencioso de jogo
      // (por exemplo, nunca sortear a última gangue).
      if (!Number.isInteger(min) || !Number.isInteger(max)) {
        throw new RangeError(`int(${min}, ${max}): limites devem ser inteiros`);
      }
      if (min > max) {
        throw new RangeError(`int(${min}, ${max}): min maior que max`);
      }
      return min + Math.floor(next() * (max - min + 1));
    },
  };
}
