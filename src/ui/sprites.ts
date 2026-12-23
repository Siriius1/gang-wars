// Desenhos pequenos usados por mais de um arquivo: o chão embaixo dos
// bonecos, a bolinha de quem está longe e os escombros das bases. Tudo em
// pixels do mundo: o renderer já aplicou a câmera antes.

import type { GangId } from "../sim/types";
import ruinsUrl from "./assets/city/ruins.webp";
import { GANG_STYLE, OUTLINE } from "./palette";

const grounds = new Map<GangId, HTMLCanvasElement>();
const GROUND_SCALE = 4;

/**
 * Sombra e anel da cor da gangue nos pés. Com jaquetas iguais em gangues
 * diferentes, é o anel que diz de que time é cada boneco. Pintado uma vez
 * por gangue e carimbado: 600 elipses por quadro sairiam caras.
 */
export function drawGround(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  gang: GangId,
  size = 1,
): void {
  let sprite = grounds.get(gang);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = 32 * GROUND_SCALE;
    sprite.height = 18 * GROUND_SCALE;
    const c = sprite.getContext("2d");
    if (!c) return;
    c.scale(GROUND_SCALE, GROUND_SCALE);
    c.translate(16, 9);
    const { main, dark, light } = GANG_STYLE[gang];
    c.save();
    c.scale(1, 0.5);
    const shadow = c.createRadialGradient(0, 0, 4, 0, 0, 15);
    shadow.addColorStop(0, "rgba(0,0,0,0.55)");
    shadow.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = shadow;
    c.fillRect(-16, -16, 32, 32);
    c.restore();
    c.beginPath();
    c.ellipse(0, 0, 10.5, 4.8, 0, 0, Math.PI * 2);
    c.globalAlpha = 0.45;
    c.fillStyle = main;
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = dark;
    c.lineWidth = 2.6;
    c.stroke();
    c.strokeStyle = main;
    c.lineWidth = 1.5;
    c.stroke();
    // Um reflexo claro na borda da frente, para o anel parecer aceso.
    c.beginPath();
    c.ellipse(0, 0, 10.5, 4.8, 0, 0.35, Math.PI - 0.35);
    c.strokeStyle = light;
    c.lineWidth = 0.7;
    c.stroke();
    grounds.set(gang, sprite);
  }
  const w = 32 * size;
  const h = 18 * size;
  ctx.drawImage(sprite, x - w / 2, y - h / 2, w, h);
}

/** De longe, o boneco vira uma bolinha com pelo menos 2,5 px de tela. */
export function drawDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  gang: GangId,
  zoom: number,
): void {
  const r = Math.max(9, 2.6 / zoom);
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(x, y, r + 0.8 / zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GANG_STYLE[gang].main;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Ruínas de uma base destruída, com a marca de queimado em volta. */
let ruins: HTMLImageElement | null = null;
export function drawRubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  const h = size / 2;
  const scorch = ctx.createRadialGradient(x, y, 10, x, y, h * 1.45);
  scorch.addColorStop(0, "rgba(12,10,14,0.85)");
  scorch.addColorStop(0.6, "rgba(12,10,14,0.6)");
  scorch.addColorStop(1, "rgba(12,10,14,0)");
  ctx.fillStyle = scorch;
  ctx.fillRect(x - h * 1.45, y - h * 1.45, h * 2.9, h * 2.9);
  if (!ruins) {
    ruins = new Image();
    ruins.src = ruinsUrl;
  }
  if (ruins.complete && ruins.naturalWidth > 0)
    ctx.drawImage(ruins, x - h, y - h, size, size);
}

// --------------------------------------------------------------- comuns

/** Escurece (amount < 0) ou clareia (amount > 0) uma cor #rrggbb. */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number): number => {
    const c = (n >> shift) & 255;
    const target = amount < 0 ? 0 : 255;
    return Math.round(c + (target - c) * Math.abs(amount));
  };
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}
