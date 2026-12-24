// As decisões da mesa de som, sem tocar nada: o quanto se ouve de cada
// lugar, quantos sons cabem ao mesmo tempo e o quanto a briga está quente.

import { STEPS_PER_SECOND } from "../../sim/world";
import type { Vec } from "../../sim/types";
import type { Camera, View } from "../camera";

/** Volume (0 a 1) e lado (−1 esquerda, 1 direita) de um som na cidade. */
export function hear(
  at: Vec,
  camera: Camera,
  view: View,
): { gain: number; pan: number } {
  const halfW = view.width / 2 / camera.zoom;
  const halfH = view.height / 2 / camera.zoom;
  const dx = (at.x - camera.x) / halfW;
  const dy = (at.y - camera.y) / halfH;
  // Dentro da tela se ouve bem; fora, some até uma tela e meia de distância.
  const away = Math.max(Math.abs(dx), Math.abs(dy));
  const near = away <= 1 ? 1 - 0.35 * away : Math.max(0, 1.3 - 0.65 * away);
  // De longe (pouco zoom), a cidade inteira cabe na tela: tudo mais baixo.
  const height = Math.min(1, 0.35 + 0.65 * Math.min(1, camera.zoom));
  return { gain: near * height, pan: Math.max(-0.8, Math.min(0.8, dx * 0.7)) };
}

/**
 * Porteiro dos sons repetidos: numa briga de cem bonecos saem dezenas de
 * socos por décimo de segundo, e todos juntos virariam chiado.
 */
export class Gate {
  private readonly last = new Map<string, number>();

  /** Se este som pode tocar agora (em segundos), com um intervalo mínimo. */
  pass(kind: string, now: number, gap: number): boolean {
    if (now - (this.last.get(kind) ?? -Infinity) < gap) return false;
    this.last.set(kind, now);
    return true;
  }

  /**
   * Só o primeiro de uma sequência passa: cada tentativa recomeça a espera.
   * É para o clique de ordem, que num jogo destes sai várias vezes por segundo.
   */
  first(kind: string, now: number, gap: number): boolean {
    const passed = now - (this.last.get(kind) ?? -Infinity) >= gap;
    this.last.set(kind, now);
    return passed;
  }
}

/** A tensão da música: sobe com os golpes perto da câmera e cai devagar. */
export class Tension {
  value = 0;

  /** Chamar uma vez por passo, com o volume somado dos golpes do passo. */
  step(blows: number): void {
    // Uns oito golpes ouvidos por segundo já são briga séria.
    this.value += blows * 0.022 * (1 - this.value);
    this.value *= Math.exp(-1 / (6 * STEPS_PER_SECOND));
  }
}
