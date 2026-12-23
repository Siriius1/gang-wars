// Para onde o boneco olha, em 8 direções, sem uma arte para cada uma.
//
// O esqueleto é de lado, mas cada osso tem uma parte "para a frente" e uma
// parte "para baixo". Girar o corpo é projetar essas duas partes na tela, como
// uma câmera faria: de lado, a frente vira largura; de frente ou de costas,
// ela quase some (o osso encurta) e vira um pouco de altura, porque a cidade
// é vista de cima. Ângulos em radianos: 0 = direita, 90° = para a câmera.

const DEG = Math.PI / 180;

/** Ângulos guardados, de um lado só: o outro lado é o mesmo, espelhado. */
export const VIEW_STEP = 22.5 * DEG;
/** De -4 (de costas) a 4 (de frente); 0 = de lado. */
export const VIEWS = 4;

export type View = {
  /** De -VIEWS a VIEWS. */
  index: number;
  /** Quanto da frente vira largura na tela (1 = de lado, 0 = de frente). */
  across: number;
  /** Quanto da frente vira altura (positivo = desce, vindo para a câmera). */
  down: number;
  /** Quanto os ombros aparecem abertos, de -1 (de costas) a 1 (de frente). */
  open: number;
  /** Qual arte de cabeça e tronco usar. */
  art: "side" | "front" | "back" | "backSide";
};

/** A arte "de lado" já é pintada um pouco virada para a câmera. */
const SIDE_ART_YAW = 28 * DEG;

export function viewAt(index: number): View {
  const i = Math.max(-VIEWS, Math.min(VIEWS, index));
  const yaw = i * VIEW_STEP;
  // O corpo de lado começa em 28° e chega a 90° de frente; para o outro lado,
  // passa pelo perfil e chega a -90° de costas.
  const body =
    yaw >= 0
      ? SIDE_ART_YAW + (yaw / (90 * DEG)) * (90 * DEG - SIDE_ART_YAW)
      : i === -1
        ? -10 * DEG
        : yaw;
  return {
    index: i,
    across: i === 0 ? 1 : Math.max(0, Math.cos(yaw)),
    down: 0.34 * Math.sin(yaw),
    open: Math.sin(body),
    art: i >= 3 ? "front" : i <= -3 ? "back" : i === -2 ? "backSide" : "side",
  };
}

/** Todas as vistas, prontas: elas não mudam. */
const ALL = Array.from({ length: VIEWS * 2 + 1 }, (_, i) => viewAt(i - VIEWS));

/** A vista mais perto de um ângulo, e se ela sai espelhada. */
export function viewOf(heading: number): { view: View; mirrored: boolean } {
  const c = Math.cos(heading);
  const yaw = Math.atan2(Math.sin(heading), Math.abs(c));
  const index = Math.round(yaw / VIEW_STEP);
  return { view: ALL[index + VIEWS]!, mirrored: c < -1e-6 };
}

/** O ângulo entre -180° e 180°. */
export function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

const SECTOR = 45 * DEG;
/** Quanto o caminho precisa passar da fronteira para trocar de direção. */
const HOLD = 9 * DEG;

/**
 * A direção (das 8) para um ângulo qualquer. Fica na direção atual até o
 * ângulo passar bem da fronteira: na divisa, o boneco tremeria entre duas.
 * Com `current` infinito, vale só o ângulo.
 */
export function settle(facing: number, current: number): number {
  if (
    Number.isFinite(current) &&
    Math.abs(wrap(facing - current)) <= SECTOR / 2 + HOLD
  )
    return current;
  return wrap(Math.round(facing / SECTOR) * SECTOR);
}

/**
 * Um passo da virada: rápida no começo e macia na chegada. A meia-volta passa
 * sempre pela frente, para o rosto aparecer, e não pelas costas.
 */
export function turnToward(heading: number, target: number): number {
  let gap = wrap(target - heading);
  if (Math.abs(gap) < 0.02) return target;
  if (Math.abs(gap) > 165 * DEG) {
    // O lado mais curto que passa por 90° (de frente para a câmera).
    gap = Math.abs(gap) * (Math.cos(heading) >= 0 ? 1 : -1);
  }
  const step = Math.min(0.3, Math.max(0.045, Math.abs(gap) * 0.24));
  return wrap(heading + Math.sign(gap) * Math.min(Math.abs(gap), step));
}
