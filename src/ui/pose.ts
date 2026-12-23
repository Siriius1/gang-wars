// As poses dos bonecos: só contas, sem desenho nem navegador, para dar para
// testar. O boneco é um esqueleto de lado com quadril, joelho, pé, ombro e
// cotovelo. Cada movimento (andar, guarda, soco, chute, tomar golpe, cair) é
// uma função do tempo que devolve os ângulos; o fighter.ts monta as peças.
//
// Ângulos em radianos, com 0 = osso apontando para baixo e positivo = para a
// frente (o lado para onde o boneco olha). Joelho dobra para trás e cotovelo
// para a frente, sempre a partir do osso de cima.

export type Pose = {
  /** Inclinação do tronco (positivo = para a frente). */
  lean: number;
  head: number;
  /** Perna e braço de perto (N) e de longe (F). */
  hipN: number;
  kneeN: number;
  /** Ponta do pé: 0 = no chão, positivo = para cima. */
  footN: number;
  hipF: number;
  kneeF: number;
  footF: number;
  armN: number;
  elbowN: number;
  armF: number;
  elbowF: number;
  /** Deslocamento do corpo, em alturas do boneco (x para a frente, y para cima). */
  dx: number;
  dy: number;
  /** Giro do corpo inteiro em volta do quadril (nocaute). */
  spin: number;
};

const REST: Pose = {
  lean: 0.03,
  head: 0,
  hipN: -0.16,
  kneeN: 0.1,
  footN: 0,
  hipF: 0.2,
  kneeF: 0.1,
  footF: 0,
  armN: -0.1,
  elbowN: 0.35,
  armF: 0.14,
  elbowF: 0.4,
  dx: 0,
  dy: 0,
  spin: 0,
};

const KEYS = Object.keys(REST) as (keyof Pose)[];

/** Mistura duas poses: 0 = a, 1 = b. */
export function mix(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const out = { ...a };
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}

export function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Curva fechada suave que passa pelos pontos (Catmull-Rom); p de 0 a 1. */
export function loop(points: readonly number[], p: number): number {
  const n = points.length;
  const s = (p - Math.floor(p)) * n;
  const i = Math.floor(s);
  const t = s - i;
  const at = (k: number): number => points[(i + k + n) % n]!;
  const [a, b, c, d] = [at(-1), at(0), at(1), at(2)];
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  );
}

// Corrida, um ciclo de uma perna em 8 pontos: contato, amortece, apoio,
// empurra, sai do chão, recolhe, passa e alcança. A outra perna faz o mesmo
// meio ciclo depois.
const RUN_HIP = [0.62, 0.46, 0.12, -0.24, -0.52, -0.3, 0.42, 0.78];
const RUN_KNEE = [0.2, 0.52, 0.46, 0.26, 0.42, 1.35, 1.5, 0.7];
const RUN_FOOT = [0.3, 0.02, 0, -0.18, -0.75, -0.85, -0.25, 0.35];

export function runPose(phase: number): Pose {
  const other = phase + 0.5;
  const swing = Math.cos(phase * Math.PI * 2);
  const beat = Math.cos(phase * Math.PI * 4);
  return {
    lean: 0.2 + 0.03 * beat,
    head: -0.1 - 0.03 * beat,
    hipN: loop(RUN_HIP, phase),
    kneeN: loop(RUN_KNEE, phase),
    footN: loop(RUN_FOOT, phase),
    hipF: loop(RUN_HIP, other),
    kneeF: loop(RUN_KNEE, other),
    footF: loop(RUN_FOOT, other),
    // Braço contrário à perna do mesmo lado, cotovelo dobrado de corredor.
    armN: -0.12 - 0.78 * swing,
    elbowN: 1.45 - 0.4 * swing,
    armF: -0.12 + 0.78 * swing,
    elbowF: 1.45 + 0.4 * swing,
    dx: 0,
    // Um pequeno voo depois de cada empurrão.
    dy: 0.028 * Math.max(0, Math.cos(phase * Math.PI * 4 + 0.9)),
    spin: 0,
  };
}

// Andando devagar (na fila, contornando gente): passada curta, o pé quase
// não sai do chão e o tronco fica em pé.
const WALK_HIP = [0.4, 0.28, 0.06, -0.18, -0.34, -0.12, 0.26, 0.46];
const WALK_KNEE = [0.06, 0.2, 0.14, 0.1, 0.34, 0.82, 0.7, 0.24];
const WALK_FOOT = [0.24, 0.02, 0, -0.08, -0.42, -0.4, -0.04, 0.24];

export function walkPose(phase: number): Pose {
  const other = phase + 0.5;
  const swing = Math.cos(phase * Math.PI * 2);
  const beat = Math.cos(phase * Math.PI * 4);
  return {
    lean: 0.07 + 0.015 * beat,
    head: -0.03 - 0.015 * beat,
    hipN: loop(WALK_HIP, phase),
    kneeN: loop(WALK_KNEE, phase),
    footN: loop(WALK_FOOT, phase),
    hipF: loop(WALK_HIP, other),
    kneeF: loop(WALK_KNEE, other),
    footF: loop(WALK_FOOT, other),
    armN: -0.04 - 0.42 * swing,
    elbowN: 0.5 - 0.16 * swing,
    armF: -0.04 + 0.42 * swing,
    elbowF: 0.5 + 0.16 * swing,
    dx: 0,
    dy: 0,
    spin: 0,
  };
}

/** Parado: respira e troca o peso de perna. */
export function idlePose(phase: number): Pose {
  const breath = Math.sin(phase * Math.PI * 2);
  const slow = Math.cos(phase * Math.PI * 2);
  return {
    ...REST,
    lean: REST.lean + 0.02 * breath,
    head: 0.05 * slow,
    kneeN: REST.kneeN + 0.05 * (1 + breath),
    kneeF: REST.kneeF + 0.05 * (1 + breath),
    armN: REST.armN - 0.05 * breath,
    elbowN: REST.elbowN + 0.06 * breath,
    armF: REST.armF + 0.05 * breath,
    elbowF: REST.elbowF + 0.06 * breath,
  };
}

const GUARD: Pose = {
  lean: 0.14,
  head: -0.04,
  hipN: -0.42,
  kneeN: 0.34,
  footN: -0.12,
  hipF: 0.5,
  kneeF: 0.42,
  footF: 0,
  armN: 0.35,
  elbowN: 1.95,
  armF: 0.75,
  elbowF: 1.55,
  dx: 0,
  dy: 0,
  spin: 0,
};

/** Em guarda, no meio da briga: gingando com os punhos no rosto. */
export function guardPose(phase: number): Pose {
  const b = Math.sin(phase * Math.PI * 2);
  const c = Math.cos(phase * Math.PI * 2);
  return {
    ...GUARD,
    lean: GUARD.lean + 0.04 * b,
    kneeN: GUARD.kneeN + 0.12 * b,
    kneeF: GUARD.kneeF + 0.12 * b,
    armN: GUARD.armN + 0.08 * c,
    armF: GUARD.armF - 0.08 * c,
    dx: 0.025 * c,
  };
}

/** Quantos golpes diferentes existem; o boneco alterna entre eles. */
export const STRIKES = 4;

/** O corpo recolhido, antes do golpe, e esticado, no impacto. */
const STRIKE_KEYS: readonly { wind: Partial<Pose>; hit: Partial<Pose> }[] = [
  // Direto: o braço de perto, com o corpo todo atrás.
  {
    wind: { lean: 0.02, armN: -0.75, elbowN: 2.1, dx: -0.06, hipN: -0.3 },
    hit: {
      lean: 0.38,
      head: -0.18,
      armN: 1.5,
      elbowN: 0.06,
      armF: 0.1,
      elbowF: 2.0,
      hipN: -0.72,
      kneeN: 0.2,
      footN: -0.55,
      hipF: 0.68,
      kneeF: 0.62,
      dx: 0.16,
    },
  },
  // Jab: o braço da frente, curto e rápido.
  {
    wind: { lean: 0.08, armF: 0.25, elbowF: 2.2, dx: -0.03 },
    hit: {
      lean: 0.24,
      head: -0.1,
      armF: 1.52,
      elbowF: 0.05,
      armN: 0.1,
      elbowN: 2.15,
      dx: 0.12,
      hipF: 0.62,
      kneeF: 0.5,
    },
  },
  // Gancho de baixo para cima: agacha e sobe.
  {
    wind: {
      lean: 0.34,
      armN: -0.35,
      elbowN: 1.2,
      kneeN: 0.85,
      kneeF: 0.95,
      hipN: -0.25,
      hipF: 0.72,
    },
    hit: {
      lean: -0.1,
      head: -0.2,
      armN: 1.75,
      elbowN: 1.05,
      armF: 0.0,
      elbowF: 1.9,
      kneeN: 0.08,
      kneeF: 0.12,
      hipN: -0.35,
      hipF: 0.28,
      footN: -0.5,
      dx: 0.1,
      dy: 0.05,
    },
  },
  // Chute lateral: a perna de perto sobe esticada.
  {
    wind: { lean: 0.05, hipN: 0.75, kneeN: 1.7, footN: 0.1, hipF: -0.05 },
    hit: {
      lean: -0.42,
      head: 0.25,
      hipN: 1.5,
      kneeN: 0.06,
      footN: 1.15,
      hipF: -0.16,
      kneeF: 0.16,
      armN: -0.6,
      elbowN: 1.1,
      armF: 0.5,
      elbowF: 1.9,
      dx: 0.06,
    },
  },
];

/** Duração de um golpe inteiro, em segundos: a mesma do intervalo do motor. */
export const STRIKE_SECONDS = 0.5;

/**
 * Um golpe, com t de 0 a 1 ao longo do intervalo entre dois socos. O motor
 * avisa no instante do dano, então o golpe estala logo no começo, volta para
 * a guarda e, no fim, já arma o próximo.
 */
export function strikePose(kind: number, t: number, next: number): Pose {
  const now = STRIKE_KEYS[kind % STRIKES]!;
  const guard = guardPose(t);
  const hit = { ...guard, ...now.hit };
  if (t < 0.1) {
    const wind = { ...guard, ...now.wind };
    return mix(wind, hit, 0.45 + 0.55 * smooth(t / 0.1));
  }
  if (t < 0.24) return hit;
  if (t < 0.66) return mix(hit, guard, smooth((t - 0.24) / 0.42));
  const wind = { ...guard, ...STRIKE_KEYS[next % STRIKES]!.wind };
  return mix(guard, wind, smooth((t - 0.66) / 0.34));
}

/** Tomando um golpe: t de 0 (impacto) a 1 (recuperado). */
export function hurtPose(t: number): Pose {
  const hurt: Pose = {
    ...GUARD,
    lean: -0.34,
    head: -0.42,
    hipN: -0.2,
    kneeN: 0.5,
    hipF: 0.42,
    kneeF: 0.3,
    armN: -0.35,
    elbowN: 0.9,
    armF: 0.25,
    elbowF: 1.0,
    dx: -0.12,
  };
  return mix(hurt, guardPose(0), smooth(t));
}

/** Segundos do nocaute até o corpo parar no chão. */
export const KO_SECONDS = 0.85;

/**
 * Nocaute, com o tempo em segundos: o golpe levanta o boneco do chão, ele
 * gira de costas, quica uma vez e fica estirado.
 */
export function koPose(seconds: number): Pose {
  const t = Math.min(1, Math.max(0, seconds / KO_SECONDS));
  // Dois arcos: o voo e um quique pequeno.
  const flight = 0.6;
  const u = t < flight ? t / flight : (t - flight) / (1 - flight);
  const height = t < flight ? 0.42 * 4 * u * (1 - u) : 0.09 * 4 * u * (1 - u);
  const fall = smooth(t / 0.55);
  const flop = Math.sin(t * 9) * (1 - t);
  return {
    lean: -0.3 + 0.25 * fall,
    head: -0.5 + 0.35 * fall,
    hipN: 0.55 - 0.35 * fall + 0.3 * flop,
    kneeN: 0.9 - 0.55 * fall,
    footN: -0.3,
    hipF: 0.15 + 0.35 * fall - 0.3 * flop,
    kneeF: 0.4 + 0.5 * fall,
    footF: -0.2,
    armN: 1.2 + 1.2 * fall,
    elbowN: 0.35,
    armF: -0.4 - 0.4 * fall,
    elbowF: 0.3,
    dx: 0,
    dy: height,
    spin: -(Math.PI / 2) * fall,
  };
}

/** Comemorando a vitória: pula com os dois punhos para cima. */
export function cheerPose(phase: number): Pose {
  const s = Math.sin(phase * Math.PI * 2);
  const up = Math.max(0, s);
  const crouch = Math.max(0, -s);
  return {
    ...REST,
    lean: -0.06,
    head: -0.2,
    armN: -2.65 + 0.2 * s,
    elbowN: 0.3 - 0.2 * s,
    armF: 2.4 - 0.2 * s,
    elbowF: 0.45 + 0.2 * s,
    hipN: -0.12 + 0.3 * crouch,
    kneeN: 0.1 + 0.6 * crouch + 0.35 * up,
    hipF: 0.16 + 0.4 * crouch,
    kneeF: 0.1 + 0.6 * crouch + 0.25 * up,
    footN: -0.5 * up,
    footF: -0.5 * up,
    dy: 0.16 * up,
  };
}
