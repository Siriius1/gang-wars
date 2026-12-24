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

/**
 * Com a aba escondida o navegador para de desenhar, mas a partida não pode
 * parar. Um timer roda os passos atrasados; o Chrome só o chama ~1 vez por
 * segundo (e ~1 vez por minuto depois de 5 minutos escondida), então aqui o
 * limite é bem maior. Ele ainda existe para a aba não travar ao voltar de
 * um computador que dormiu.
 */
export const MAX_HIDDEN_MS = 70_000;

/** Intervalo do timer da aba escondida. */
const HIDDEN_TICK_MS = 1000;

/** Quantos passos rodar com o tempo acumulado e quanto tempo sobra. */
export function consumeSteps(
  accumulator: number,
  elapsedMs: number,
  maxMs = MAX_FRAME_MS,
): { steps: number; accumulator: number } {
  const total = accumulator + Math.min(Math.max(elapsedMs, 0), maxMs);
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
  /**
   * Se tem outra pessoa esperando os passos desta aba. Aí ela não pode andar
   * aos trancos quando fica escondida: travaria a partida dos dois.
   */
  awaited?(): boolean;
};

/** Começa o loop. Devolve a função que para. */
export function startLoop(handlers: LoopHandlers): () => void {
  let accumulator = 0;
  let last = performance.now();
  let id = 0;

  const advance = (now: number, maxMs: number): void => {
    const elapsed = now - last;
    last = now;
    const result = consumeSteps(accumulator, elapsed, maxMs);
    accumulator = result.accumulator;
    for (let i = 0; i < result.steps; i++) handlers.step();
    handlers.frame(
      accumulator / STEP_MS,
      Math.min(Math.max(elapsed, 0), MAX_FRAME_MS) / 1000,
    );
  };

  const tick = (now: number): void => {
    advance(now, MAX_FRAME_MS);
    id = requestAnimationFrame(tick);
  };
  // Aba visível: quem manda é o requestAnimationFrame, e o timer não faz nada.
  // Aba escondida: o requestAnimationFrame para, e o timer segue a partida.
  const hiddenTick = (): void => {
    if (document.hidden) advance(performance.now(), MAX_HIDDEN_MS);
  };

  id = requestAnimationFrame(tick);
  const timer = setInterval(hiddenTick, HIDDEN_TICK_MS);
  // Com alguém esperando, quem bate o passo da aba escondida é o worker. Se
  // ele não puder ser criado, sobra o timer: mais lento, mas funciona.
  let metronome: Worker | null = null;
  const onHide = (): void => {
    metronome?.terminate();
    metronome = null;
    if (!document.hidden || !handlers.awaited?.()) return;
    try {
      metronome = new Worker(
        new URL("./metronome.worker.ts", import.meta.url),
        { type: "module" },
      );
      metronome.onmessage = hiddenTick;
    } catch {
      metronome = null;
    }
  };
  document.addEventListener("visibilitychange", onHide);
  return () => {
    cancelAnimationFrame(id);
    clearInterval(timer);
    metronome?.terminate();
    document.removeEventListener("visibilitychange", onHide);
  };
}
