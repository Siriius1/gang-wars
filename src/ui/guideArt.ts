// As setas do tutorial no mapa: o lugar para onde ir, em quem bater, o gesto
// de arrastar e o ponto do minimapa. Só desenho; o que apontar vem da lição
// (lessons.ts).

import type { Vec } from "../sim/types";
import { worldToScreen, type Camera, type View } from "./camera";
import type { Guide } from "./lessons";
import { minimapRect } from "./minimap";

const GOLD = "#ffd23f";
const RED = "#ff5a4d";
const INK = "rgba(14,10,2,0.85)";

/** Desenha em pixels de tela, por cima do jogo e embaixo dos painéis. */
export function drawGuide(
  ctx: CanvasRenderingContext2D,
  guide: Guide,
  camera: Camera,
  view: View,
  mapSize: number,
  seconds: number,
): void {
  const screen = (p: Vec): Vec => worldToScreen(camera, view, p.x, p.y);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  switch (guide.kind) {
    case "spot": {
      const at = screen(guide.at);
      if (!edgeArrow(ctx, at, view, GOLD, seconds)) {
        ripple(ctx, at, guide.radius * camera.zoom, GOLD, seconds);
        arrow(ctx, at.x, at.y - 26 - bounce(seconds), GOLD, 1.15);
      }
      break;
    }
    case "foes": {
      const points = guide.at.map(screen);
      const inside = points.filter((p) => onScreen(p, view));
      if (points.length && !inside.length)
        edgeArrow(ctx, points[0]!, view, RED, seconds);
      inside.forEach((p, i) =>
        arrow(
          ctx,
          p.x,
          p.y - 52 * camera.zoom - 8 - bounce(seconds + i * 0.13),
          RED,
          0.8,
        ),
      );
      break;
    }
    case "drag":
      drag(ctx, screen(guide.a), screen(guide.b), seconds);
      break;
    case "minimap": {
      const rect = minimapRect(view);
      const at = {
        x: rect.x + (guide.at.x / mapSize) * rect.size,
        y: rect.y + (guide.at.y / mapSize) * rect.size,
      };
      ripple(ctx, at, 30, GOLD, seconds, 1);
      arrow(ctx, at.x, at.y - 14 - bounce(seconds) * 0.6, GOLD, 0.8);
      break;
    }
  }
  ctx.restore();
}

const bounce = (seconds: number): number =>
  11 * Math.abs(Math.sin(seconds * 3.6));

const onScreen = (p: Vec, view: View): boolean =>
  p.x > 0 && p.y > 0 && p.x < view.width && p.y < view.height;

/** Anéis que se abrem no chão, um atrás do outro. */
function ripple(
  ctx: CanvasRenderingContext2D,
  at: Vec,
  radius: number,
  color: string,
  seconds: number,
  flat = 0.6,
): void {
  ctx.strokeStyle = color;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, "rgba(255,210,63,0.34)");
  glow.addColorStop(1, "rgba(255,210,63,0)");
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(1, flat);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const u = (seconds * 0.55 + i / 3) % 1;
    ctx.globalAlpha = (1 - u) * Math.min(1, u * 6);
    ctx.lineWidth = 4 - 2.5 * u;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.25 + 0.75 * u), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Uma seta gorda apontando para baixo, com a ponta em (x, y). */
function arrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  size: number,
  angle = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-19, -21);
  ctx.lineTo(-8, -21);
  ctx.lineTo(-8, -42);
  ctx.lineTo(8, -42);
  ctx.lineTo(8, -21);
  ctx.lineTo(19, -21);
  ctx.closePath();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.shadowColor = "transparent";
  const fill = ctx.createLinearGradient(0, -42, 0, 0);
  fill.addColorStop(0, "#fff4c4");
  fill.addColorStop(0.45, color);
  fill.addColorStop(1, color);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/** Alvo fora da tela: a seta fica na borda, virada para ele. */
function edgeArrow(
  ctx: CanvasRenderingContext2D,
  at: Vec,
  view: View,
  color: string,
  seconds: number,
): boolean {
  if (onScreen(at, view)) return false;
  const cx = view.width / 2;
  const cy = view.height / 2;
  const dx = at.x - cx;
  const dy = at.y - cy;
  // Longe das bordas o bastante para não cair embaixo dos painéis.
  const k = Math.min(
    (view.width / 2 - 70) / Math.max(1, Math.abs(dx)),
    (view.height / 2 - 110) / Math.max(1, Math.abs(dy)),
  );
  const pull = 1 - bounce(seconds) / 500;
  arrow(
    ctx,
    cx + dx * k * pull,
    cy + dy * k * pull,
    color,
    1.2,
    Math.atan2(dy, dx) - Math.PI / 2,
  );
  return true;
}

/** O gesto de selecionar: um cursor que arrasta uma caixa, de novo e de novo. */
function drag(
  ctx: CanvasRenderingContext2D,
  a: Vec,
  b: Vec,
  seconds: number,
): void {
  const t = (seconds % 2.4) / 2.4;
  const u = Math.min(1, Math.max(0, (t - 0.12) / 0.55));
  const pull = u * u * (3 - 2 * u);
  const x = a.x + (b.x - a.x) * pull;
  const y = a.y + (b.y - a.y) * pull;
  ctx.globalAlpha = t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.14) : 1;
  if (pull > 0.01) {
    ctx.fillStyle = "rgba(255,210,63,0.13)";
    ctx.fillRect(a.x, a.y, x - a.x, y - a.y);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -seconds * 24;
    ctx.strokeRect(a.x, a.y, x - a.x, y - a.y);
    ctx.setLineDash([]);
  }
  // O cursor: apertado enquanto arrasta.
  const held = t > 0.08 && t < 0.72;
  if (held) {
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.translate(x, y);
  ctx.scale(1.5, 1.5);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(4, 13.4);
  ctx.lineTo(6.8, 19.6);
  ctx.lineTo(9.6, 18.4);
  ctx.lineTo(6.9, 12.4);
  ctx.lineTo(12.2, 12);
  ctx.closePath();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = "#14161f";
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.fill();
}
