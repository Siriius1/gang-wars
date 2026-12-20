// Loop de passo fixo. O navegador chama a tela no ritmo do monitor (60, 144
// Hz...), mas o motor sempre anda 1/60 s por passo. O acumulador guarda o
// tempo que sobrou e decide quantos passos rodar em cada quadro.
// Assim a partida corre igual em qualquer monitor, e o motor continua
// determinístico.

import { STEPS_PER_SECOND } from "../sim/world";

export const STEP_MS = 1000 / STEPS_PER_SECOND;

/**
 * Um quadro muito demorado (aba em segundo plano, travada) não deve virar
 * centenas de passos de uma vez: o jogo só "perde" esse tempo.
 */
export const MAX_FRAME_MS = 250;

/** Quantos passos rodar com o tempo acumulado e quanto tempo sobra. */
export function consumeSteps(
  accumulator: number,
  elapsedMs: number,
): { steps: number; accumulator: number } {
  const total = accumulator + Math.min(Math.max(elapsedMs, 0), MAX_FRAME_MS);
  const steps = Math.floor(total / STEP_MS);
  return { steps, accumulator: total - steps * STEP_MS };
}

export type LoopHandlers = {
  step(): void;
  /**
   * alpha (0 a 1) diz quanto do próximo passo já passou: a tela usa para
   * desenhar os bonecos entre a posição anterior e a atual (interpolação).
   */
  frame(alpha: number, elapsedSeconds: number): void;
};

/** Começa o loop. Devolve a função que para. */
export function startLoop(handlers: LoopHandlers): () => void {
  let accumulator = 0;
  let last = performance.now();
  let id = 0;

  const tick = (now: number): void => {
    const elapsed = now - last;
    last = now;
    const result = consumeSteps(accumulator, elapsed);
    accumulator = result.accumulator;
    for (let i = 0; i < result.steps; i++) handlers.step();
    handlers.frame(
      accumulator / STEP_MS,
      Math.min(Math.max(elapsed, 0), MAX_FRAME_MS) / 1000,
    );
    id = requestAnimationFrame(tick);
  };

  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}
