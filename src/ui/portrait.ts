// O boneco da gangue se mexendo dentro da interface: nos cartões do menu, na
// tela de fim e no treinador do tutorial.

import { GANG_IDS } from "../sim/config";
import type { GangId } from "../sim/types";
import { drawPose, movePose } from "./fighter";
import { NO_GEAR } from "./gear";

export type Mood = "idle" | "fight" | "cheer";

/**
 * Retrato da gangue: o mesmo boneco do jogo, bem maior e se mexendo. O da
 * gangue escolhida solta golpes; na tela de vitória, ele comemora.
 */
export function portrait(
  gang: GangId,
  mood: Mood,
  width = 128,
  height = 132,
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
  const paint = (now: number): void => {
    const time = now / 1000 + GANG_IDS.indexOf(gang) * 0.6;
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
    const tall = mood === "cheer" ? height * 0.72 : height - 22;
    drawPose(ctx, width / 2, height - 8, gang, NO_GEAR, pose, 1, tall, dpr);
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
