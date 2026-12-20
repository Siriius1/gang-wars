// Desenho dos bonecos, das bases e do chão. Tudo em pixels do mundo: o
// renderer já aplicou a câmera antes de chamar estas funções.

import { createRandom } from "../sim/random";
import type { GangId } from "../sim/types";
import { GANG_STYLE, OUTLINE, SKIN, type GangStyle } from "./palette";

// ------------------------------------------------------------------ chão

/**
 * Um ladrilho de concreto desenhado uma vez numa imagem guardada e repetido
 * como padrão. Desenhar as manchas e rachaduras do mapa inteiro a cada
 * quadro seria muito caro.
 */
export function createFloorPattern(
  ctx: CanvasRenderingContext2D,
): CanvasPattern | null {
  const size = 256;
  const tile = document.createElement("canvas");
  tile.width = size;
  tile.height = size;
  const t = tile.getContext("2d");
  if (!t) return null;

  t.fillStyle = "#3d414a";
  t.fillRect(0, 0, size, size);

  // Manchas: semente fixa, para o chão ser sempre o mesmo.
  const random = createRandom(2024);
  for (let i = 0; i < 260; i++) {
    const light = random.next() < 0.5;
    t.fillStyle = light ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.07)";
    const r = 1 + random.next() * 6;
    t.beginPath();
    t.arc(random.next() * size, random.next() * size, r, 0, Math.PI * 2);
    t.fill();
  }

  // Juntas das placas de concreto.
  t.strokeStyle = "rgba(0,0,0,0.14)";
  t.lineWidth = 2;
  t.strokeRect(1, 1, size - 2, size - 2);
  t.beginPath();
  t.moveTo(size / 2, 0);
  t.lineTo(size / 2, size);
  t.moveTo(0, size / 2);
  t.lineTo(size, size / 2);
  t.stroke();
  t.strokeStyle = "rgba(255,255,255,0.04)";
  t.lineWidth = 1;
  t.strokeRect(3, 3, size - 6, size - 6);

  // Uma rachadura.
  t.strokeStyle = "rgba(0,0,0,0.25)";
  t.lineWidth = 1.2;
  t.beginPath();
  let x = 40;
  let y = 170;
  t.moveTo(x, y);
  for (let i = 0; i < 6; i++) {
    x += 8 + random.next() * 10;
    y += (random.next() - 0.5) * 14;
    t.lineTo(x, y);
  }
  t.stroke();

  return ctx.createPattern(tile, "repeat");
}

// --------------------------------------------------------------- bonecos

export type UnitPose = {
  facing: number;
  walked: number;
  moving: boolean;
  /** 0 = braço recolhido, 1 = soco esticado. */
  punch: number;
};

/**
 * Boneco visto de cima, levemente de lado: sombra, pernas, corpo com a cor
 * da gangue, cabeça com bandana e dois punhos. O punho da frente estica no
 * soco. Com pouco zoom, vira só uma bolinha colorida (mais leve e mais
 * legível de longe).
 */
export function drawUnit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  gang: GangId,
  pose: UnitPose,
  detailed: boolean,
  zoom: number,
): void {
  const style = GANG_STYLE[gang];
  if (!detailed) {
    // De longe, a bolinha tem pelo menos 2,5 px de tela para não sumir.
    ctx.fillStyle = style.main;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(9, 2.5 / zoom), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const fx = Math.cos(pose.facing);
  const fy = Math.sin(pose.facing);
  const side = fx >= 0 ? 1 : -1;

  // Sombra.
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(x, y + 7, 8, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pernas: balançam com a distância andada.
  const swing = pose.moving ? Math.sin(pose.walked * 0.32) * 2.6 : 0;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 2.5, y + 2);
  ctx.lineTo(x - 2.5 + swing, y + 7);
  ctx.moveTo(x + 2.5, y + 2);
  ctx.lineTo(x + 2.5 - swing, y + 7);
  ctx.stroke();

  // Punho de trás (atrás do corpo quando olha para cima).
  const back = fist(x, y, fx, fy, -1, 0);
  const front = fist(x, y, fx, fy, 1, pose.punch);
  if (fy < 0) drawFist(ctx, front.x, front.y);
  drawFist(ctx, back.x, back.y);

  // Corpo.
  ctx.fillStyle = style.main;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(x, y - 1, 6.4, 6.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Brilho no ombro.
  ctx.fillStyle = style.light;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.ellipse(x - 2 * side, y - 4, 2.4, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Cabeça e bandana.
  const hx = x + fx * 0.8;
  const hy = y - 9;
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(hx, hy, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawBandana(ctx, hx, hy, style, side);
  // Olho, do lado para onde olha.
  if (fy > -0.6) {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(hx + fx * 2.4, hy + 0.6, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  if (fy >= 0) drawFist(ctx, front.x, front.y);
}

function fist(
  x: number,
  y: number,
  fx: number,
  fy: number,
  hand: 1 | -1,
  punch: number,
): { x: number; y: number } {
  // Perpendicular ao olhar: um punho de cada lado do corpo.
  const px = -fy * hand;
  const py = fx * hand;
  const reach = 4.5 + punch * 7;
  return { x: x + fx * reach + px * 4.5, y: y - 2 + fy * reach + py * 3 };
}

function drawFist(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = SKIN;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawBandana(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  style: GangStyle,
  side: number,
): void {
  ctx.fillStyle = style.dark;
  ctx.beginPath();
  ctx.ellipse(x, y - 2.2, 4.7, 2, 0, Math.PI, 0);
  ctx.fill();
  // Pontas do nó, para trás.
  ctx.beginPath();
  ctx.moveTo(x - 4 * side, y - 2);
  ctx.lineTo(x - 7.5 * side, y - 3.5);
  ctx.lineTo(x - 6.5 * side, y - 0.5);
  ctx.closePath();
  ctx.fill();
}

// ---------------------------------------------------------------- bases

/**
 * Esconderijo da gangue visto de cima em perspectiva: telhado com a cor da
 * gangue e um emblema, parede da frente com porta e janelas, e o arqueiro
 * no telhado.
 */
export function drawBase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gang: GangId,
  archerFacing: number,
  damage: number,
): void {
  const style = GANG_STYLE[gang];
  const h = size / 2;
  const wall = 36;

  // Sombra projetada.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x - h + 12, y - h + 16, size, size);

  // Parede da frente.
  ctx.fillStyle = shade(style.dark, -0.25);
  ctx.fillRect(x - h, y + h - wall, size, wall);
  ctx.fillStyle = "#1a1b20";
  ctx.fillRect(x - 13, y + h - wall + 6, 26, wall - 6);
  ctx.fillStyle = "#3a2a1a";
  ctx.fillRect(x - 11, y + h - wall + 8, 22, wall - 8);
  for (const wx of [-52, -32, 32, 52]) {
    ctx.fillStyle = "#ffe08a";
    ctx.fillRect(x + wx - 6, y + h - wall + 9, 12, 9);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(x + wx - 1, y + h - wall + 9, 2, 9);
  }

  // Telhado.
  ctx.fillStyle = style.main;
  ctx.fillRect(x - h, y - h, size, size - wall);
  ctx.fillStyle = shade(style.main, -0.12);
  ctx.fillRect(x - h + 10, y - h + 10, size - 20, size - wall - 20);
  ctx.strokeStyle = style.light;
  ctx.lineWidth = 3;
  ctx.strokeRect(x - h + 1.5, y - h + 1.5, size - 3, size - wall - 3);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - h, y - h, size, size);

  // Emblema: punho fechado estilizado dentro de um círculo.
  const ey = y - wall / 2 + 4;
  ctx.fillStyle = style.dark;
  ctx.beginPath();
  ctx.arc(x - 34, ey, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.light;
  roundRect(ctx, x - 44, ey - 8, 20, 16, 5);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = style.dark;
    ctx.fillRect(x - 42 + i * 6, ey - 8, 1.4, 8);
  }

  // Rachaduras conforme o dano.
  if (damage > 0.33) {
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 10, y - h);
    ctx.lineTo(x + 18, y - h + 22);
    ctx.lineTo(x + 8, y - h + 40);
    if (damage > 0.66) {
      ctx.moveTo(x - h, y + 4);
      ctx.lineTo(x - h + 26, y - 2);
      ctx.lineTo(x - h + 34, y + 12);
    }
    ctx.stroke();
  }

  drawArcher(ctx, x + 30, y - 18, style, archerFacing);
}

function drawArcher(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  style: GangStyle,
  facing: number,
): void {
  const fx = Math.cos(facing);
  const fy = Math.sin(facing);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = style.dark;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(x, y, 7.5, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Arco, apontado para o alvo.
  const bx = x + fx * 9;
  const by = y - 2 + fy * 9;
  ctx.strokeStyle = "#8a5a2b";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(bx, by, 8, facing - 1.2, facing + 1.2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(240,240,240,0.8)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(bx + Math.cos(facing - 1.2) * 8, by + Math.sin(facing - 1.2) * 8);
  ctx.lineTo(bx + Math.cos(facing + 1.2) * 8, by + Math.sin(facing + 1.2) * 8);
  ctx.stroke();

  // Cabeça com capuz.
  ctx.fillStyle = SKIN;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(x, y - 10, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = style.main;
  ctx.beginPath();
  ctx.arc(x, y - 11, 5.6, Math.PI, 0);
  ctx.fill();
}

/** Escombros de uma base destruída. */
export function drawRubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gang: GangId,
): void {
  const style = GANG_STYLE[gang];
  const h = size / 2;
  const scorch = ctx.createRadialGradient(x, y, 10, x, y, h * 1.4);
  scorch.addColorStop(0, "rgba(10,10,12,0.75)");
  scorch.addColorStop(1, "rgba(10,10,12,0)");
  ctx.fillStyle = scorch;
  ctx.beginPath();
  ctx.arc(x, y, h * 1.4, 0, Math.PI * 2);
  ctx.fill();

  const random = createRandom(gang.length * 97);
  for (let i = 0; i < 22; i++) {
    const px = x + (random.next() - 0.5) * size * 0.9;
    const py = y + (random.next() - 0.5) * size * 0.9;
    const r = 6 + random.next() * 14;
    ctx.fillStyle =
      i % 4 === 0 ? shade(style.main, -0.35) : i % 2 ? "#55585f" : "#6b6f77";
    ctx.beginPath();
    ctx.moveTo(px - r, py + r * 0.4);
    ctx.lineTo(px - r * 0.2, py - r * 0.7);
    ctx.lineTo(px + r, py - r * 0.1);
    ctx.lineTo(px + r * 0.4, py + r * 0.6);
    ctx.closePath();
    ctx.fill();
  }
}

// --------------------------------------------------------------- comuns

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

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
