// O boneco da gangue se mexendo dentro da interface: nos cartões do menu, na
// tela de fim e no treinador do tutorial.

import { GANG_IDS } from "../sim/config";
import type { GangId } from "../sim/types";
import { drawPose, movePose } from "./fighter";
import { NO_GEAR } from "./gear";
import type { Worn } from "./looks";

export type Mood = "idle" | "fight" | "cheer";

/** De quanto em quanto tempo o retrato sem cor definida troca de cor. */
export const COLOR_SECONDS = 2;

/**
 * Retrato da gangue: o mesmo boneco do jogo, bem maior e se mexendo. O da
 * gangue escolhida solta golpes; na tela de vitória, ele comemora.
 */
export function portrait(
  /** "any": a cor vai trocando, porque ela ainda não foi sorteada. */
  gang: GangId | "any",
  mood: Mood,
  width = 128,
  height = 132,
  look: Worn = "none",
  /** Só da cintura para cima, maior: para mostrar o que está na cabeça. */
  bust = false,
): HTMLCanvasElement {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const canvas = document.createElement("canvas");
  canvas.className = "portrait";
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const gear = { ...NO_GEAR, look };
  const paint = (now: number): void => {
    const time =
      now / 1000 + (gang === "any" ? 0 : GANG_IDS.indexOf(gang) * 0.6);
    const beat = (time % 1.1) / 0.5;
    const pose =
      mood === "cheer"
        ? movePose("cheer", time / 0.7)
        : mood === "idle"
          ? movePose("idle", time / 2.9)
          : beat < 1
            ? movePose(
                `strike${(Math.floor(time / 1.1) % 4) as 0 | 1 | 2 | 3}`,
                beat,
              )
            : movePose("guard", time / 0.8);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const tall =
      (mood === "cheer" ? height * 0.72 : height - 22) * (bust ? 2.3 : 1);
    const feet = bust ? height * 0.2 + tall : height - 8;
    const put = (color: GangId): void =>
      drawPose(ctx, width / 2, feet, color, gear, pose, 1, tall, dpr);
    if (gang !== "any") return put(gang);
    // A cor seguinte vai aparecendo por cima da de antes.
    const turn = Math.floor(time / COLOR_SECONDS);
    const fresh = (time % COLOR_SECONDS) / 0.35;
    const color = (i: number): GangId => GANG_IDS[i % GANG_IDS.length]!;
    if (fresh < 1 && turn > 0) {
      put(color(turn - 1));
      ctx.globalAlpha = fresh;
    }
    put(color(turn));
    ctx.globalAlpha = 1;
  };
  paint(0);
  const tick = (now: number): void => {
    // Saiu da tela: para de desenhar.
    if (!canvas.isConnected) return;
    paint(now);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return canvas;
}
