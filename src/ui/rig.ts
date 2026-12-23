// Corta a arte de um boneco (uma imagem de frente, em pose A) em cinco
// partes: tronco com cabeça, dois braços e duas pernas. Cada parte gira no
// próprio ponto de apoio (ombro ou quadril), como nos bonecos recortados das
// animações em Flash. Assim uma imagem parada vira um boneco que anda.
//
// Aqui só tem a conta, sobre a opacidade dos pixels, sem navegador: dá para
// testar. Quem monta as imagens de cada parte é o sprites.ts.

export type PartName = "torso" | "armL" | "armR" | "legL" | "legR";

/** Ordem de desenho: pernas atrás, depois o tronco, braços na frente. */
export const PART_ORDER: readonly PartName[] = [
  "legL",
  "legR",
  "torso",
  "armL",
  "armR",
];

export type Point = { x: number; y: number };

export type RigLayout = {
  /** Parte de cada pixel (índice em PART_ORDER), ou -1 se transparente. */
  labels: Int8Array;
  /** Ponto de apoio de cada parte, em pixels da imagem. */
  pivots: Record<PartName, Point>;
  /**
   * Linhas logo abaixo do quadril que o tronco também desenha. Quando a perna
   * gira, essa faixa parada cobre a emenda e não aparece um buraco.
   */
  seam: { from: number; to: number };
};

// Proporções medidas nas quatro artes (fração da altura).
const SHOULDER = 0.21;
/** Daqui para baixo, o braço já está solto do tronco. */
const ARM_FREE = 0.3;
/** As mãos acabam antes disto. */
const ARM_END = 0.62;
const HIP = 0.44;
/** Espaço vazio mínimo, em pixels, para separar braço do tronco. */
const GAP = 3;

export function layoutRig(alpha: Uint8Array, w: number, h: number): RigLayout {
  const opaque = (x: number, y: number): boolean =>
    x >= 0 && x < w && alpha[y * w + x]! > 128;

  /**
   * A faixa central da linha: começa no meio e se estende para os lados até
   * achar GAP pixels vazios seguidos. O que fica fora dela é braço.
   */
  const centralRun = (y: number): { l: number; r: number } | null => {
    let start = -1;
    for (let d = 0; d < w * 0.15 && start < 0; d++) {
      const mid = Math.round(w / 2);
      if (opaque(mid - d, y)) start = mid - d;
      else if (opaque(mid + d, y)) start = mid + d;
    }
    if (start < 0) return null;
    const extend = (step: 1 | -1): number => {
      let x = start;
      let last = start;
      let empty = 0;
      while (x >= 0 && x < w && empty < GAP) {
        if (opaque(x, y)) {
          last = x;
          empty = 0;
        } else empty++;
        x += step;
      }
      return last;
    };
    return { l: extend(-1), r: extend(1) };
  };

  const shoulderY = Math.round(h * SHOULDER);
  const freeY = Math.round(h * ARM_FREE);
  const endY = Math.round(h * ARM_END);
  const hipY = Math.round(h * HIP);
  const chest = centralRun(freeY) ?? { l: w * 0.33, r: w * 0.67 };
  const split = Math.round((chest.l + chest.r) / 2);

  const index = (name: PartName): number => PART_ORDER.indexOf(name);
  const labels = new Int8Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) {
    // Nos ombros o braço ainda encosta no tronco: corta na largura do peito.
    const run =
      y >= shoulderY && y < endY
        ? y < freeY
          ? chest
          : (centralRun(y) ?? chest)
        : null;
    for (let x = 0; x < w; x++) {
      if (!opaque(x, y)) continue;
      let part: PartName;
      if (run && x < run.l) part = "armL";
      else if (run && x > run.r) part = "armR";
      else if (y >= hipY) part = x < split ? "legL" : "legR";
      else part = "torso";
      labels[y * w + x] = index(part);
    }
  }

  const armY = Math.round((shoulderY + freeY) / 2);
  const legOffset = (chest.r - chest.l) * 0.25;
  return {
    labels,
    pivots: {
      torso: { x: split, y: h },
      armL: { x: chest.l + 1, y: armY },
      armR: { x: chest.r - 1, y: armY },
      legL: { x: split - legOffset, y: hipY },
      legR: { x: split + legOffset, y: hipY },
    },
    seam: { from: hipY, to: hipY + Math.max(2, Math.round(h * 0.02)) },
  };
}

export type RigPose = Record<PartName, number>;

/**
 * Ângulo de cada parte (radianos; positivo gira no sentido do relógio na
 * tela). `stride` vai de 0 (parado) a 1 (andando), e cresce e diminui aos
 * poucos, para o boneco não começar nem parar de uma vez. `phase` avança com
 * a distância andada; `punch` vai de 0 a 1; `breath` (−1 a 1) balança de
 * leve os braços de quem está parado.
 * O braço direito da imagem é o do soco: a imagem é espelhada para o lado
 * em que o boneco olha, então ele sempre fica do lado do alvo.
 */
export function rigPose(
  stride: number,
  phase: number,
  punch: number,
  breath = 0,
): RigPose {
  // Parado, os braços descem da pose A para junto do corpo.
  const rest = 0.38;
  // A arte é de frente: se as pernas girassem para lados opostos o tempo
  // todo, na metade da passada elas se cruzariam em X. Então as duas metades
  // abrem as pernas, e o que muda é qual pé sai do chão (footLift).
  const leg = Math.abs(Math.sin(phase)) * 0.33 * stride;
  // Os braços vão ao contrário das pernas, com um pouco de atraso: o
  // balanço parece vir do corpo, e não de um motor.
  const arm = Math.sin(phase - 0.45) * 0.36 * stride;
  const idle = breath * 0.035 * (1 - stride);
  return {
    torso: 0,
    legL: leg,
    legR: -leg,
    armL: -rest - arm - idle,
    // No soco, o braço sobe até ficar quase na horizontal.
    armR: rest - arm + idle - punch * (rest + 1.1),
  };
}

/**
 * Quanto cada pé sobe do chão (0 a 1): um pé em cada metade da passada,
 * mais alto quando as pernas passam uma pela outra.
 */
export function footLift(
  phase: number,
  stride: number,
): {
  legL: number;
  legR: number;
} {
  const c = Math.cos(phase);
  return {
    legL: Math.max(0, c) * stride,
    legR: Math.max(0, -c) * stride,
  };
}
