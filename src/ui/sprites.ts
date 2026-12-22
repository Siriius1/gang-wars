// Desenho dos bonecos, das bases e do chão. Tudo em pixels do mundo: o
// renderer já aplicou a câmera antes de chamar estas funções.

import { createRandom } from "../sim/random";
import type { GangId } from "../sim/types";
import grayArt from "./assets/units/gray.png";
import greenArt from "./assets/units/green.png";
import purpleArt from "./assets/units/purple.png";
import redArt from "./assets/units/red.png";
import { logoImage } from "./emblems";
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

/** Altura da parede da frente; o resto do quadrado é o telhado. */
const WALL = 36;
/** Folga em volta da base na imagem guardada (bandeiras, sombra, luz). */
const BASE_MARGIN = 48;
/** A imagem guardada tem o dobro de pixels: fica nítida com zoom. */
const BASE_SCALE = 2;
const baseCache = new Map<string, HTMLCanvasElement>();

/**
 * Esconderijo da gangue visto de cima em perspectiva: telhado com o logo
 * pintado, parede de tijolo com portão e janelas acesas, bandeiras, e o
 * arqueiro no telhado. A parte que não muda é desenhada uma vez numa imagem
 * guardada (por gangue); a cada quadro só entram o arqueiro e as rachaduras.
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
  const body = baseBody(gang, size);
  if (body) {
    ctx.drawImage(
      body,
      x - h - BASE_MARGIN,
      y - h - BASE_MARGIN,
      size + BASE_MARGIN * 2,
      size + BASE_MARGIN * 2,
    );
  } else {
    paintBase(ctx, x, y, size, gang, null);
  }

  if (damage > 0.2) drawDamage(ctx, x, y, size, damage);
  drawArcher(ctx, x + 36, y - 20, style, archerFacing);
}

/**
 * A imagem guardada da base, ou null enquanto o logo carrega (aí a base é
 * desenhada direto, sem logo, e a imagem é feita num quadro seguinte).
 */
function baseBody(gang: GangId, size: number): HTMLCanvasElement | null {
  const key = `${gang}:${size}`;
  const cached = baseCache.get(key);
  if (cached) return cached;
  const logo = logoImage(gang);
  if (!logo) return null;
  const canvas = document.createElement("canvas");
  const side = size + BASE_MARGIN * 2;
  canvas.width = side * BASE_SCALE;
  canvas.height = side * BASE_SCALE;
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.scale(BASE_SCALE, BASE_SCALE);
  paintBase(c, side / 2, side / 2, size, gang, logo);
  baseCache.set(key, canvas);
  return canvas;
}

/** Tudo da base que não muda durante a partida. */
function paintBase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gang: GangId,
  logo: HTMLImageElement | null,
): void {
  const style = GANG_STYLE[gang];
  const h = size / 2;
  const left = x - h;
  const top = y - h;
  const wallTop = y + h - WALL;

  // Sombra projetada, macia.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetX = 10;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = "#000";
  ctx.fillRect(left + 4, top + 4, size - 8, size - 8);
  ctx.restore();

  // Luz das janelas no chão, na frente da base.
  const glow = ctx.createRadialGradient(x, y + h, 10, x, y + h, 90);
  glow.addColorStop(0, "rgba(255,214,120,0.28)");
  glow.addColorStop(1, "rgba(255,214,120,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(left - 30, y + h - 10, size + 60, 70);

  paintFrontWall(ctx, x, y, size, style);
  paintRoof(ctx, x, y, size, style, logo);

  // Contorno geral.
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(left, top, size, size);

  // Bandeiras penduradas na beira do telhado, nos dois cantos da frente.
  for (const fx of [left + 12, x + h - 12]) {
    paintBanner(ctx, fx, wallTop - 2, style, logo);
  }
}

function paintFrontWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  style: GangStyle,
): void {
  const h = size / 2;
  const left = x - h;
  const wallTop = y + h - WALL;

  // Tijolos: fundo escuro e fileiras desencontradas.
  ctx.fillStyle = shade(style.dark, -0.45);
  ctx.fillRect(left, wallTop, size, WALL);
  const brickH = 6;
  const brickW = 14;
  for (let row = 0; row * brickH < WALL; row++) {
    const by = wallTop + row * brickH;
    const offset = row % 2 ? brickW / 2 : 0;
    for (let bx = left - offset; bx < left + size; bx += brickW) {
      const n = ((row * 7 + Math.round(bx)) * 13) % 5;
      ctx.fillStyle = shade(style.dark, -0.2 - n * 0.04);
      const x0 = Math.max(bx + 1, left);
      const x1 = Math.min(bx + brickW - 1, left + size);
      if (x1 > x0) ctx.fillRect(x0, by + 1, x1 - x0, brickH - 1.5);
    }
  }

  // Pilares nos cantos.
  ctx.fillStyle = shade(style.dark, -0.55);
  ctx.fillRect(left, wallTop, 8, WALL);
  ctx.fillRect(left + size - 8, wallTop, 8, WALL);

  // Portão de enrolar no meio, com a faixa da gangue.
  const gw = 46;
  ctx.fillStyle = "#15171c";
  ctx.fillRect(x - gw / 2 - 3, wallTop + 5, gw + 6, WALL - 5);
  ctx.fillStyle = "#5d626c";
  ctx.fillRect(x - gw / 2, wallTop + 8, gw, WALL - 8);
  ctx.fillStyle = "#454952";
  for (let sy = wallTop + 11; sy < y + h - 1; sy += 4) {
    ctx.fillRect(x - gw / 2, sy, gw, 1.5);
  }
  ctx.fillStyle = style.main;
  ctx.fillRect(x - gw / 2, wallTop + 18, gw, 5);
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(x - gw / 2, wallTop + 18, gw, 1.2);

  // Luminoso em cima do portão, na cor da gangue.
  ctx.save();
  ctx.shadowColor = style.light;
  ctx.shadowBlur = 10;
  ctx.fillStyle = style.light;
  ctx.beginPath();
  ctx.roundRect(x - 16, wallTop + 1, 32, 3.5, 2);
  ctx.fill();
  ctx.restore();

  // Janelas acesas, com moldura e grade.
  for (const wx of [-49, -33, 33, 49]) {
    const cx = x + wx;
    const wy = wallTop + 9;
    ctx.fillStyle = "#15171c";
    ctx.fillRect(cx - 8, wy - 2, 16, 15);
    const pane = ctx.createLinearGradient(0, wy, 0, wy + 11);
    pane.addColorStop(0, "#fff1b8");
    pane.addColorStop(1, "#f2b84b");
    ctx.fillStyle = pane;
    ctx.fillRect(cx - 6, wy, 12, 11);
    ctx.fillStyle = "rgba(21,23,28,0.85)";
    ctx.fillRect(cx - 0.75, wy, 1.5, 11);
    ctx.fillRect(cx - 6, wy + 5, 12, 1.2);
    ctx.fillStyle = "#8a8f99";
    ctx.fillRect(cx - 9, wy + 13, 18, 2);
  }
}

function paintRoof(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  style: GangStyle,
  logo: HTMLImageElement | null,
): void {
  const h = size / 2;
  const left = x - h;
  const top = y - h;
  const roofH = size - WALL;
  const rim = 9;

  // Mureta em volta do telhado, na cor da gangue.
  ctx.fillStyle = style.main;
  ctx.fillRect(left, top, size, roofH);
  ctx.fillStyle = style.light;
  ctx.fillRect(left, top, size, 2.5);
  ctx.fillStyle = shade(style.main, -0.3);
  ctx.fillRect(left, top + roofH - 3, size, 3);

  // Piso do telhado (manta escura) com placas.
  const inner = {
    x: left + rim,
    y: top + rim,
    w: size - rim * 2,
    h: roofH - rim * 2,
  };
  const tar = ctx.createLinearGradient(0, inner.y, 0, inner.y + inner.h);
  tar.addColorStop(0, shade(style.dark, -0.5));
  tar.addColorStop(1, shade(style.dark, -0.62));
  ctx.fillStyle = tar;
  ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let gx = inner.x + 23; gx < inner.x + inner.w; gx += 23) {
    ctx.beginPath();
    ctx.moveTo(gx, inner.y);
    ctx.lineTo(gx, inner.y + inner.h);
    ctx.stroke();
  }
  // Sombra da mureta no piso.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(inner.x, inner.y, inner.w, 4);
  ctx.fillRect(inner.x, inner.y, 4, inner.h);

  // O logo da gangue pintado grande no telhado.
  const logoSize = 74;
  const lx = x - 34;
  const ly = top + rim + inner.h / 2;
  if (logo) {
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(
      logo,
      lx - logoSize / 2,
      ly - logoSize / 2,
      logoSize,
      logoSize,
    );
    ctx.restore();
  } else {
    ctx.fillStyle = style.dark;
    ctx.beginPath();
    ctx.arc(lx, ly, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ar-condicionado no canto, com a hélice.
  const ax = x + h - rim - 26;
  const ay = top + rim + 6;
  ctx.fillStyle = "#15171c";
  ctx.fillRect(ax - 1, ay - 1, 22, 18);
  ctx.fillStyle = "#b9c0ca";
  ctx.fillRect(ax, ay, 20, 16);
  ctx.fillStyle = "#6b717c";
  ctx.beginPath();
  ctx.arc(ax + 10, ay + 8, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#2a2d34";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ax + 5, ay + 8);
  ctx.lineTo(ax + 15, ay + 8);
  ctx.moveTo(ax + 10, ay + 3);
  ctx.lineTo(ax + 10, ay + 13);
  ctx.stroke();

  // Respiros e um cano.
  for (const [vx, vy] of [
    [x + 8, top + rim + 10],
    [x + 18, top + rim + 10],
  ] as const) {
    ctx.fillStyle = "#15171c";
    ctx.beginPath();
    ctx.arc(vx, vy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8a8f99";
    ctx.beginPath();
    ctx.arc(vx, vy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#15171c";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + 13, top + rim + 10);
  ctx.lineTo(x + 13, top + rim + 28);
  ctx.lineTo(x + h - rim, top + rim + 28);
  ctx.stroke();
  ctx.strokeStyle = "#6b717c";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Plataforma redonda do arqueiro.
  const px = x + 36;
  const py = y - 12;
  ctx.fillStyle = "#15171c";
  ctx.beginPath();
  ctx.ellipse(px, py, 19, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(style.main, -0.15);
  ctx.beginPath();
  ctx.ellipse(px, py, 17, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = style.light;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(px, py, 12, 7.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Caixotes encostados na mureta.
  for (const [cx, cy, s] of [
    [left + rim + 4, top + roofH - rim - 18, 14],
    [left + rim + 19, top + roofH - rim - 14, 10],
  ] as const) {
    ctx.fillStyle = "#15171c";
    ctx.fillRect(cx - 1, cy - 1, s + 2, s + 2);
    ctx.fillStyle = "#a5692f";
    ctx.fillRect(cx, cy, s, s);
    ctx.strokeStyle = "#6e4420";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + s, cy + s);
    ctx.moveTo(cx + s, cy);
    ctx.lineTo(cx, cy + s);
    ctx.stroke();
  }
}

/** Bandeira com a cor e o logo da gangue, pendurada na beira do telhado. */
function paintBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  style: GangStyle,
  logo: HTMLImageElement | null,
): void {
  const w = 18;
  const len = 34;
  ctx.fillStyle = "#15171c";
  ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, 4);
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + len);
  ctx.lineTo(x, y + len - 7);
  ctx.lineTo(x - w / 2, y + len);
  ctx.closePath();
  ctx.fillStyle = style.main;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x + w / 2 - 4, y, 4, len - 2);
  if (logo) ctx.drawImage(logo, x - 7, y + 6, 14, 14);
}

/** Rachaduras, fuligem e janelas apagadas conforme o dano (0 a 1). */
function drawDamage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  damage: number,
): void {
  const h = size / 2;
  ctx.save();
  // Fuligem: manchas escuras que crescem com o dano.
  const random = createRandom(Math.round(x * 7 + y));
  const spots = Math.round(damage * 7);
  for (let i = 0; i < spots; i++) {
    const sx = x + (random.next() - 0.5) * size * 0.8;
    const sy = y + (random.next() - 0.5) * size * 0.8;
    const r = 10 + random.next() * 16;
    const soot = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    soot.addColorStop(0, "rgba(10,10,12,0.55)");
    soot.addColorStop(1, "rgba(10,10,12,0)");
    ctx.fillStyle = soot;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (damage > 0.33) {
    ctx.moveTo(x + 10, y - h);
    ctx.lineTo(x + 18, y - h + 22);
    ctx.lineTo(x + 8, y - h + 40);
    ctx.lineTo(x + 14, y - h + 52);
  }
  if (damage > 0.55) {
    ctx.moveTo(x - h, y + 4);
    ctx.lineTo(x - h + 26, y - 2);
    ctx.lineTo(x - h + 34, y + 12);
    ctx.moveTo(x + h, y + h - WALL + 4);
    ctx.lineTo(x + h - 18, y + h - 20);
    ctx.lineTo(x + h - 12, y + h - 6);
  }
  ctx.stroke();

  // Com muito dano, duas janelas apagam.
  if (damage > 0.66) {
    ctx.fillStyle = "#1a1b20";
    for (const wx of [-33, 49]) {
      ctx.fillRect(x + wx - 6, y + h - WALL + 9, 12, 11);
    }
  }
  ctx.restore();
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
