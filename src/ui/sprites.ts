// Desenho dos bonecos, das bases e do chão. Tudo em pixels do mundo: o
// renderer já aplicou a câmera antes de chamar estas funções.

import { createRandom } from "../sim/random";
import type { GangId } from "../sim/types";
import grayArt from "./assets/units/gray.png";
import greenArt from "./assets/units/green.png";
import purpleArt from "./assets/units/purple.png";
import redArt from "./assets/units/red.png";
import { GANG_STYLE, OUTLINE, SKIN, type GangStyle } from "./palette";
import {
  layoutRig,
  PART_ORDER,
  rigPose,
  type PartName,
  type Point,
} from "./rig";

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

  const art = unitArt(gang);
  if (art) {
    drawArtUnit(ctx, x, y, gang, art, pose);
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

// ------------------------------------------------------ arte dos bonecos

/**
 * Arte de cada gangue: uma imagem de frente, já recortada e reduzida (ver
 * docs/HANDOFF.md). O movimento é feito aqui no código, em cima da imagem
 * parada, cortada em partes (rig.ts), para não depender de dezenas de
 * quadros desenhados.
 */
const ART_URL: Record<GangId, string> = {
  green: greenArt,
  gray: grayArt,
  purple: purpleArt,
  red: redArt,
};

/**
 * Altura do boneco em pixels do mundo, do pé ao topo da cabeça. Igual para
 * todas as gangues (24 × 1,15, escolha do Leo).
 */
const ART_HEIGHT = 24 * 1.15;

const artImages = new Map<GangId, HTMLImageElement>();

/**
 * A imagem da gangue, se já carregou. Carrega na primeira vez que é pedida;
 * até chegar (ou se falhar), vale o boneco desenhado em código. Nos testes,
 * sem navegador, não existe Image e fica sempre o desenho em código.
 */
export function unitArt(gang: GangId): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = artImages.get(gang);
  if (!img) {
    img = new Image();
    img.src = ART_URL[gang];
    artImages.set(gang, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Começa a carregar as artes e avisa quando todas chegarem. */
export function preloadUnitArt(onReady: () => void): void {
  let waiting = 0;
  for (const gang of Object.keys(ART_URL) as GangId[]) {
    unitArt(gang);
    const img = artImages.get(gang);
    if (!img || img.complete) continue;
    waiting++;
    const done = (): void => {
      waiting--;
      if (waiting === 0) onReady();
    };
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
  }
  if (waiting === 0) onReady();
}

/** A arte cortada em partes, pronta para animar (ver rig.ts). */
type ArtRig = {
  w: number;
  h: number;
  parts: Record<PartName, HTMLCanvasElement>;
  pivots: Record<PartName, Point>;
};

const rigs = new Map<GangId, ArtRig>();

/** Corta a imagem uma vez só, quando ela carrega; depois é só desenhar. */
function rigOf(gang: GangId, img: HTMLImageElement): ArtRig | null {
  const cached = rigs.get(gang);
  if (cached) return cached;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const source = document.createElement("canvas");
  source.width = w;
  source.height = h;
  const sctx = source.getContext("2d", { willReadFrequently: true });
  if (!sctx) return null;
  sctx.drawImage(img, 0, 0);
  const pixels = sctx.getImageData(0, 0, w, h);
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = pixels.data[i * 4 + 3]!;
  const layout = layoutRig(alpha, w, h);

  // Cada parte leva também os pixels vizinhos de outras partes (BLEED px).
  // Ao reduzir a imagem, a borda de uma parte se mistura com o vazio; sem
  // essa sobra, apareceria um fio do chão em cada emenda.
  const BLEED = 2;
  const parts = {} as Record<PartName, HTMLCanvasElement>;
  PART_ORDER.forEach((name, index) => {
    const data = new ImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const label = layout.labels[i]!;
        if (label < 0) continue;
        let mine = label === index;
        for (let dy = -BLEED; dy <= BLEED && !mine; dy++) {
          for (let dx = -BLEED; dx <= BLEED && !mine; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            mine = layout.labels[ny * w + nx] === index;
          }
        }
        // O tronco também leva a faixa logo abaixo do quadril (a emenda).
        const seam =
          name === "torso" &&
          y >= layout.seam.from &&
          y < layout.seam.to &&
          (label === 0 || label === 1);
        if (!mine && !seam) continue;
        for (let c = 0; c < 4; c++)
          data.data[i * 4 + c] = pixels.data[i * 4 + c]!;
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")?.putImageData(data, 0, 0);
    parts[name] = canvas;
  });
  const rig = { w, h, parts, pivots: layout.pivots };
  rigs.set(gang, rig);
  return rig;
}

function drawArtUnit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  gang: GangId,
  img: HTMLImageElement,
  pose: UnitPose,
): void {
  const fx = Math.cos(pose.facing);
  const fy = Math.sin(pose.facing);
  const side = fx >= 0 ? 1 : -1;
  const h = ART_HEIGHT;
  const w = (h * img.naturalWidth) / img.naturalHeight;

  // Disco com a cor da gangue nos pés: a arte é fina e, no zoom normal, é
  // ele que diz de que time é cada boneco (os cinzas somem no chão cinza).
  const style = GANG_STYLE[gang];
  ctx.fillStyle = style.main;
  ctx.strokeStyle = style.dark;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.ellipse(x, y + 7, 7.5, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Um passo a cada ~10 px andados; o corpo sobe um pouco em cada passo.
  const phase = pose.walked * 0.32;
  const bob = pose.moving ? Math.abs(Math.sin(phase)) * 0.8 : 0;
  // Socando: o corpo vai um pouco na direção do golpe.
  const lean = pose.punch;
  const feetX = x + fx * lean * 2;
  const feetY = y + 8 + fy * lean * 1.2 - bob;

  const front = {
    x: feetX + fx * (5 + lean * 7),
    y: feetY - h * 0.62 + fy * (2 + lean * 4),
  };
  // Punho do soco: atrás do corpo quando o golpe vai para cima.
  if (lean > 0.05 && fy < 0) drawFist(ctx, front.x, front.y);

  ctx.save();
  ctx.translate(feetX, feetY);
  // A imagem olha para a frente; espelhar dá o lado para onde ele vai.
  ctx.scale(side, 1);
  const rig = rigOf(gang, img);
  if (!rig) {
    ctx.drawImage(img, -w / 2, -h, w, h);
  } else {
    // Pixels da imagem para pixels do mundo, com os pés na origem.
    const k = h / rig.h;
    ctx.scale(k, k);
    ctx.translate(-rig.w / 2, -rig.h);
    const angles = rigPose(pose.moving, phase, lean);
    for (const name of PART_ORDER) {
      const pivot = rig.pivots[name];
      const angle = angles[name];
      if (angle === 0) {
        ctx.drawImage(rig.parts[name], 0, 0);
        continue;
      }
      ctx.save();
      ctx.translate(pivot.x, pivot.y);
      ctx.rotate(angle);
      ctx.drawImage(rig.parts[name], -pivot.x, -pivot.y);
      ctx.restore();
    }
  }
  ctx.restore();

  if (lean > 0.05 && fy >= 0) drawFist(ctx, front.x, front.y);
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
