// Esconderijo de cada gangue: uma pintura por gangue (gerada com IA a partir
// do tema do jogo e recortada; veja o HANDOFF), o logo da gangue no círculo
// do telhado e efeitos animados por cima: fogo, fumaça, neon, poças
// brilhando, luzinhas. Os efeitos não têm estado: cada partícula é uma
// função do tempo, então nada precisa ser guardado nem atualizado no passo.

import { CLASS_IDS, GANG_IDS } from "../sim/config";
import type { ClassId, GangId } from "../sim/types";
import grayArt from "./assets/bases/gray.webp";
import greenArt from "./assets/bases/green.webp";
import purpleArt from "./assets/bases/purple.webp";
import redArt from "./assets/bases/red.webp";
import { bitmapNow, loadBitmap } from "./bitmap";
import { crestImage } from "./emblems";
import { GANG_STYLE } from "./palette";
import { prepareRuin, ruinUrl } from "./ruinArt";
import { drawRoofArcher } from "./archer";
import { NO_GEAR, type Gear } from "./gear";
import { shade } from "./sprites";

/**
 * As medidas abaixo valem para uma base de 224 de lado; a pintura cresce na
 * mesma proporção da base do motor (config.base.size). A base é o lote
 * inteiro, com pátio e cerca (a pintura tem uma borda vazia de uns 3 px),
 * para ninguém pisar em cima dela.
 */
export const ART_BASE = 224;
/** Lado da pintura no mundo. O prédio ocupa a parte de cima; o pátio, a de baixo. */
export const ART_SIZE = 230;
/** Quanto a pintura começa acima do centro da base: fica centrada nela. */
const ART_TOP = ART_SIZE / 2;

/** Um ponto da pintura, em fração do lado (0 a 1). */
type Spot = readonly [x: number, y: number];

/**
 * Porta por onde os bonecos saem, em fração do lado. roll: portão de enrolar
 * (sobe); slide: portão de correr (desliza para o lado); double: porta dupla
 * (abre do meio para fora).
 */
type Door = {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  kind: "roll" | "slide" | "double";
};

type BaseLook = {
  url: string;
  /** Círculo vazio do telhado, onde entra o logo (centro e raio em fração). */
  circle: { x: number; y: number; r: number };
  /** Onde o arqueiro fica, no telhado. */
  archer: Spot;
  doors: Door[];
  /** Fogueiras (tambores, forja): chama, brasas e fumaça. */
  fires: Spot[];
  /** Chaminés que soltam fumaça. */
  chimneys: Spot[];
  /** Luzes que pulsam (neon, poças tóxicas, lanternas), com a cor e o raio. */
  glows: { at: Spot; color: string; radius: number; speed: number }[];
  /** Partículas soltas no ar: esporos, neve ou brasas. */
  ambient: { color: string; fall: boolean } | null;
  /** Luzinhas que piscam (cordão de lâmpadas). */
  twinkles: Spot[];
};

/** Pontos ao longo da cerca do lote, para o cordão de luzinhas. */
function fenceLights(): Spot[] {
  const spots: Spot[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = 0.1 + (i / 12) * 0.8;
    spots.push([0.05, t], [0.95, t]);
  }
  for (let i = 0; i <= 5; i++) {
    const t = 0.08 + (i / 5) * 0.27;
    spots.push([t, 0.875], [1 - t, 0.875]);
  }
  return spots;
}

const LOOKS: Record<GangId, BaseLook> = {
  // Estufa abandonada tomada pelo mato, com poças tóxicas.
  green: {
    url: greenArt,
    circle: { x: 0.499, y: 0.25, r: 0.15 },
    archer: [0.8, 0.33],
    doors: [{ x0: 0.375, x1: 0.625, y0: 0.555, y1: 0.69, kind: "roll" }],
    fires: [],
    chimneys: [],
    glows: [
      { at: [0.15, 0.74], color: "#7dff5a", radius: 26, speed: 1.3 },
      { at: [0.82, 0.78], color: "#7dff5a", radius: 26, speed: 1.1 },
      { at: [0.33, 0.57], color: "#5aff6e", radius: 16, speed: 3.1 },
      { at: [0.67, 0.57], color: "#5aff6e", radius: 16, speed: 2.7 },
    ],
    ambient: { color: "#c8ff7a", fall: false },
    twinkles: [],
  },
  // Galpão de ferro-velho no frio, com tambor de fogo e holofotes.
  gray: {
    url: grayArt,
    circle: { x: 0.499, y: 0.25, r: 0.149 },
    archer: [0.8, 0.33],
    doors: [{ x0: 0.36, x1: 0.64, y0: 0.555, y1: 0.695, kind: "slide" }],
    fires: [[0.865, 0.735]],
    chimneys: [[0.16, 0.1]],
    glows: [
      { at: [0.29, 0.5], color: "#dff3ff", radius: 22, speed: 0.6 },
      { at: [0.71, 0.5], color: "#dff3ff", radius: 22, speed: 0.7 },
      { at: [0.5, 0.52], color: "#ffd88a", radius: 18, speed: 1.6 },
    ],
    ambient: { color: "#ffffff", fall: true },
    twinkles: [],
  },
  // Clube de luta com neon roxo e cordão de luzes.
  purple: {
    url: purpleArt,
    circle: { x: 0.499, y: 0.254, r: 0.151 },
    archer: [0.8, 0.33],
    doors: [{ x0: 0.405, x1: 0.595, y0: 0.54, y1: 0.69, kind: "double" }],
    fires: [],
    chimneys: [],
    glows: [
      { at: [0.17, 0.46], color: "#e05cff", radius: 24, speed: 2.2 },
      { at: [0.83, 0.46], color: "#e05cff", radius: 24, speed: 2.4 },
      { at: [0.38, 0.4], color: "#ff4fd8", radius: 20, speed: 1.7 },
      { at: [0.62, 0.4], color: "#ff4fd8", radius: 20, speed: 1.9 },
      { at: [0.5, 0.5], color: "#ffcf5a", radius: 22, speed: 1.2 },
    ],
    ambient: null,
    twinkles: fenceLights(),
  },
  // Quartel de bombeiros virado forja, com brasas e chão em brasa.
  red: {
    url: redArt,
    circle: { x: 0.498, y: 0.254, r: 0.151 },
    archer: [0.8, 0.33],
    doors: [
      { x0: 0.285, x1: 0.475, y0: 0.56, y1: 0.69, kind: "double" },
      { x0: 0.525, x1: 0.715, y0: 0.56, y1: 0.69, kind: "double" },
    ],
    fires: [
      [0.17, 0.66],
      [0.15, 0.77],
      [0.875, 0.775],
    ],
    chimneys: [[0.175, 0.03]],
    glows: [
      { at: [0.25, 0.52], color: "#ffb347", radius: 16, speed: 2.6 },
      { at: [0.75, 0.52], color: "#ffb347", radius: 16, speed: 2.3 },
      { at: [0.48, 0.83], color: "#ff5a1f", radius: 34, speed: 0.9 },
      { at: [0.36, 0.78], color: "#ff5a1f", radius: 22, speed: 1.3 },
    ],
    ambient: { color: "#ffb347", fall: false },
    twinkles: [],
  },
};

/** Quantas portas a base da gangue tem. */
export function doorCount(gang: GangId): number {
  return LOOKS[gang].doors.length;
}

/** A soleira de uma porta no mundo: de onde o boneco sai andando. */
export function doorStep(
  gang: GangId,
  base: { x: number; y: number },
  size: number,
  door: number,
): { x: number; y: number } {
  const d = LOOKS[gang].doors[door] ?? LOOKS[gang].doors[0];
  if (!d) return { x: base.x, y: base.y };
  const k = size / ART_BASE;
  return {
    x: base.x + k * (-ART_SIZE / 2 + ((d.x0 + d.x1) / 2) * ART_SIZE),
    y: base.y + k * (-ART_TOP + d.y1 * ART_SIZE - 2),
  };
}

/**
 * Caminho de quem sai pela porta até o ponto de nascer: desce pelo pátio,
 * sai pelo portão da cerca e, se o ponto fica para trás do prédio (bases de
 * baixo, que olham para o centro do mapa lá em cima), contorna o lote por
 * fora em vez de atravessar o telhado.
 */
export function exitPath(
  gang: GangId,
  base: { x: number; y: number },
  size: number,
  door: number,
  target: { x: number; y: number },
): { x: number; y: number }[] {
  const k = size / ART_BASE;
  const start = doorStep(gang, base, size, door);
  const gate = { x: base.x, y: base.y + k * (-ART_TOP + ART_SIZE + 6) };
  const path = [start, gate];
  // Ponto de nascer acima do pé do pátio: dá a volta pelo lado dele.
  if (target.y < gate.y - 30) {
    const side = target.x >= base.x ? 1 : -1;
    const sideX = base.x + side * k * (ART_SIZE / 2 + 16);
    path.push({ x: sideX, y: gate.y + 4 });
    if (target.y < base.y + 20) path.push({ x: sideX, y: target.y });
  }
  path.push(target);
  return path;
}

// ------------------------------------------------------------ imagens

/** A última montagem de cada cor: a classe muda de partida para partida. */
const composed = new Map<GangId, { cls: ClassId; image: HTMLCanvasElement }>();

/**
 * A pintura com o logo já aplicado no círculo do telhado, montada uma vez.
 * null enquanto a pintura ou o logo carregam.
 */
function baseImage(gang: GangId, cls: ClassId): HTMLCanvasElement | null {
  const ready = composed.get(gang);
  if (ready?.cls === cls) return ready.image;
  const art = bitmapNow(LOOKS[gang].url);
  const logo = crestImage(cls, gang);
  if (!art || !logo) return null;

  const side = art.width;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.drawImage(art, 0, 0);
  // O logo "pintado" no círculo: um pouco menor que o disco, com sombra.
  const { circle } = LOOKS[gang];
  const size = circle.r * 2 * side * 0.86;
  c.save();
  c.shadowColor = "rgba(0,0,0,0.6)";
  c.shadowBlur = side * 0.012;
  c.shadowOffsetY = side * 0.006;
  c.drawImage(
    logo,
    circle.x * side - size / 2,
    circle.y * side - size / 2,
    size,
    size,
  );
  c.restore();
  composed.set(gang, { cls, image: canvas });
  return canvas;
}

/** Bolinha de luz macia de uma cor, desenhada uma vez e reaproveitada. */
const glowSprites = new Map<string, HTMLCanvasElement>();
export function glowSprite(color: string): HTMLCanvasElement {
  let sprite = glowSprites.get(color);
  if (sprite) return sprite;
  sprite = document.createElement("canvas");
  sprite.width = 64;
  sprite.height = 64;
  const c = sprite.getContext("2d");
  if (c) {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color);
    g.addColorStop(0.35, hexAlpha(color, 0.45));
    g.addColorStop(1, hexAlpha(color, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }
  glowSprites.set(color, sprite);
  return sprite;
}

// ------------------------------------------------------------ desenho

/**
 * Desenha a base inteira: pintura, efeitos, dano e arqueiro.
 * time: segundos de partida (os efeitos andam com ela e param na pausa).
 */
export function drawBase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gang: GangId,
  cls: ClassId,
  archerFacing: number,
  /** Segundos desde a última flecha do arqueiro (Infinity: nenhuma). */
  archerSince: number,
  damage: number,
  time: number,
  /** Quanto cada porta está aberta (0 a 1), na ordem de LOOKS. */
  doorsOpen: readonly number[],
  /** Roupas compradas: o arqueiro também veste. */
  gear: Gear = NO_GEAR,
): void {
  const look = LOOKS[gang];
  // Desenha tudo na medida de referência e amplia em volta do centro.
  const k = size / ART_BASE;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.translate(-x, -y);
  const left = x - ART_SIZE / 2;
  const top = y - ART_TOP;
  const at = ([fx, fy]: Spot): { x: number; y: number } => ({
    x: left + fx * ART_SIZE,
    y: top + fy * ART_SIZE,
  });

  const image = baseImage(gang, cls);
  if (image) {
    ctx.drawImage(image, left, top, ART_SIZE, ART_SIZE);
  } else {
    drawPlaceholder(ctx, x, y, ART_BASE, gang);
  }
  look.doors.forEach((door, i) => {
    const open = doorsOpen[i] ?? 0;
    if (open > 0) drawOpenDoor(ctx, left, top, door, open);
  });

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const glow of look.glows) drawGlow(ctx, at(glow.at), glow, time);
  for (const [i, spot] of look.twinkles.entries()) {
    const p = at(spot);
    const on = 0.45 + 0.55 * Math.max(0, Math.sin(time * 2.2 + i * 1.7));
    ctx.globalAlpha = on * 0.9;
    const s = 9;
    ctx.drawImage(glowSprite("#ffd27a"), p.x - s / 2, p.y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
  for (const [i, spot] of look.fires.entries()) {
    drawFire(ctx, at(spot), time, i * 3.7, 1);
  }
  ctx.restore();

  for (const [i, spot] of look.chimneys.entries()) {
    drawSmoke(ctx, at(spot), time, i * 5.1, 1, "#6e6e78");
  }
  if (look.ambient) drawAmbient(ctx, left, top, look.ambient, time);

  if (damage > 0.2) drawDamage(ctx, x, y, damage, time, at);

  ctx.restore();

  // O arqueiro fica fora da ampliação: tem o tamanho dos bonecos da rua.
  const feet = archerFeet(gang, { x, y }, size);
  drawRoofArcher(
    ctx,
    feet.x,
    feet.y,
    gang,
    archerFacing,
    archerSince,
    time,
    gear,
  );
}

/** Onde ficam os pés do arqueiro no telhado, no mundo. */
export function archerFeet(
  gang: GangId,
  base: { x: number; y: number },
  size: number,
): { x: number; y: number } {
  const k = size / ART_BASE;
  const [fx, fy] = LOOKS[gang].archer;
  return {
    x: base.x + k * (-ART_SIZE / 2 + fx * ART_SIZE),
    y: base.y + k * (-ART_TOP + fy * ART_SIZE) + 9,
  };
}

/**
 * O vão da porta aberta: escuro por dentro, com a luz de dentro vazando
 * para o chão. A pintura tem a porta fechada; abrir é cobrir a parte da
 * porta que já saiu do caminho.
 */
function drawOpenDoor(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  door: Door,
  open: number,
): void {
  const x0 = left + door.x0 * ART_SIZE;
  const x1 = left + door.x1 * ART_SIZE;
  const y0 = top + door.y0 * ART_SIZE;
  const y1 = top + door.y1 * ART_SIZE;
  const w = x1 - x0;
  const h = y1 - y0;
  // Suaviza: começa e termina devagar.
  const t = open * open * (3 - 2 * open);
  let rx = x0;
  let ry = y0;
  let rw = w;
  let rh = h;
  if (door.kind === "roll") {
    rh = h * t;
    ry = y1 - rh;
  } else if (door.kind === "slide") {
    rw = w * t;
  } else {
    rw = w * t;
    rx = x0 + (w - rw) / 2;
  }
  if (rw < 0.5 || rh < 0.5) return;

  const inside = ctx.createLinearGradient(0, ry, 0, y1);
  inside.addColorStop(0, "rgba(8,7,6,0.97)");
  inside.addColorStop(0.65, "rgba(30,20,12,0.95)");
  inside.addColorStop(1, "rgba(120,72,30,0.9)");
  ctx.fillStyle = inside;
  ctx.fillRect(rx, ry, rw, rh);
  // Batente: uma linha escura em volta do vão.
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  // Luz de dentro no chão, na frente da porta.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.45 * t;
  const s = w * 1.6;
  ctx.drawImage(
    glowSprite("#ffb050"),
    x0 + w / 2 - s / 2,
    y1 - s * 0.35,
    s,
    s * 0.7,
  );
  ctx.restore();
}

/** Enquanto a pintura carrega: um bloco simples na cor da gangue. */
function drawPlaceholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gang: GangId,
): void {
  const style = GANG_STYLE[gang];
  const h = size / 2;
  ctx.fillStyle = shade(style.dark, -0.3);
  ctx.fillRect(x - h, y - h, size, size);
  ctx.fillStyle = style.main;
  ctx.fillRect(x - h, y - h, size, size - 36);
}

function drawGlow(
  ctx: CanvasRenderingContext2D,
  p: { x: number; y: number },
  glow: BaseLook["glows"][number],
  time: number,
): void {
  // Pulso suave com um tremor por cima, como neon ou lâmpada velha.
  const pulse =
    0.55 +
    0.3 * Math.sin(time * glow.speed) +
    0.15 * Math.sin(time * glow.speed * 7.3 + p.x);
  ctx.globalAlpha = Math.max(0.15, Math.min(1, pulse)) * 0.55;
  const s = glow.radius * 2;
  ctx.drawImage(glowSprite(glow.color), p.x - s / 2, p.y - s / 2, s, s);
  ctx.globalAlpha = 1;
}

/**
 * Fogo: bolas de luz que sobem, encolhem e vão do branco ao vermelho, mais as
 * brasas. Chamado com a mistura "lighter": onde elas se somam, a chama clareia
 * sozinha, e a forma muda o tempo todo.
 */
export function drawFire(
  ctx: CanvasRenderingContext2D,
  p: { x: number; y: number },
  time: number,
  seed: number,
  scale: number,
): void {
  const flicker = 0.85 + 0.15 * Math.sin(time * 17 + seed) * Math.sin(time * 7);
  const s = 44 * scale * flicker;
  ctx.globalAlpha = 0.5;
  ctx.drawImage(glowSprite("#ff6a10"), p.x - s / 2, p.y - s * 0.62, s, s);

  const flames = 16;
  for (let i = 0; i < flames; i++) {
    const u = (time * (1.25 + (i % 5) * 0.12) + i * 0.618 + seed) % 1;
    const side = ((i * 0.381 + seed) % 1) - 0.5;
    // Larga na base, fina na ponta, com a ponta dançando.
    const x =
      p.x +
      side * 13 * scale * (1 - u * 0.8) +
      Math.sin(time * 7 + i + seed) * 3 * u * scale;
    const y = p.y - 2 * scale - u * 25 * scale * (1 - Math.abs(side) * 0.7);
    const r = 8 * scale * (1 - u * 0.75);
    const color = u < 0.22 ? "#ffd86b" : u < 0.55 ? "#ff8a1c" : "#e0320c";
    ctx.globalAlpha = 0.85 * Math.min(1, u * 8) * (1 - u * 0.75);
    ctx.drawImage(
      glowSprite(color),
      x - r * 0.8,
      y - r * 1.2,
      r * 1.6,
      r * 2.4,
    );
  }

  // Brasas: cada uma sobe, balança e some; o ciclo recomeça sozinho.
  for (let i = 0; i < 7; i++) {
    const phase = (time * 0.9 + i / 7 + seed) % 1;
    const ex = p.x + Math.sin(time * 3 + i * 2.1 + seed) * 7 * scale;
    const ey = p.y - 6 * scale - phase * 42 * scale;
    ctx.globalAlpha = (1 - phase) * 0.95;
    const es = 4.5 * scale;
    ctx.drawImage(glowSprite("#ffc45c"), ex - es / 2, ey - es / 2, es, es);
  }
  ctx.globalAlpha = 1;
}

/** Fumaça subindo e se abrindo: bolas macias que crescem e somem. */
export function drawSmoke(
  ctx: CanvasRenderingContext2D,
  p: { x: number; y: number },
  time: number,
  seed: number,
  scale: number,
  color: string,
): void {
  const sprite = glowSprite(color);
  for (let i = 0; i < 8; i++) {
    const phase = (time * 0.22 + i / 8 + seed) % 1;
    const r = (9 + phase * 26) * scale;
    const sx = p.x + Math.sin(phase * 4 + seed + i) * 5 * scale + phase * 12;
    const sy = p.y - phase * 50 * scale;
    // Entra e sai devagar, para o ciclo não aparecer.
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.75;
    ctx.drawImage(sprite, sx - r, sy - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}

/** Esporos, neve ou brasas pairando sobre o lote. */
function drawAmbient(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  ambient: NonNullable<BaseLook["ambient"]>,
  time: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = ambient.fall ? "source-over" : "lighter";
  for (let i = 0; i < 18; i++) {
    const speed = 0.05 + ((i * 37) % 10) / 120;
    const phase = (time * speed + ((i * 0.618) % 1)) % 1;
    const baseX = ((i * 0.381) % 1) * ART_SIZE;
    const px = left + baseX + Math.sin(time * 0.8 + i) * 8;
    const py = ambient.fall
      ? top + phase * ART_SIZE
      : top + (1 - phase) * ART_SIZE;
    // Some nas pontas do caminho, para não piscar ao recomeçar.
    ctx.globalAlpha = Math.sin(phase * Math.PI) * (ambient.fall ? 0.8 : 0.7);
    const s = ambient.fall ? 3 : 5;
    if (ambient.fall) {
      ctx.fillStyle = ambient.color;
      ctx.beginPath();
      ctx.arc(px, py, s / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.drawImage(glowSprite(ambient.color), px - s / 2, py - s / 2, s, s);
    }
  }
  ctx.restore();
}

/** Dano: fuligem, fumaça preta e, perto do fim, fogo no telhado. */
function drawDamage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  damage: number,
  time: number,
  at: (spot: Spot) => { x: number; y: number },
): void {
  // Fuligem sobre o telhado, crescendo com o dano.
  const spots: Spot[] = [
    [0.3, 0.2],
    [0.7, 0.3],
    [0.25, 0.42],
    [0.62, 0.12],
    [0.78, 0.45],
    [0.42, 0.4],
  ];
  const shown = Math.ceil(damage * spots.length);
  for (let i = 0; i < shown; i++) {
    const spot = spots[i];
    if (!spot) continue;
    const p = at(spot);
    const r = 26 + (i % 3) * 8;
    const soot = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    soot.addColorStop(0, "rgba(12,10,10,0.78)");
    soot.addColorStop(1, "rgba(12,10,10,0)");
    ctx.fillStyle = soot;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fumaça preta a partir de metade do dano; fogo a partir de 70%.
  if (damage > 0.4) {
    drawSmoke(ctx, at([0.3, 0.2]), time, 1.3, 2.2, "#141416");
  }
  if (damage > 0.6) {
    drawSmoke(ctx, at([0.7, 0.3]), time, 2.9, 2, "#141416");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    drawFire(ctx, at([0.3, 0.2]), time, 0.4, 2.2);
    if (damage > 0.75) drawFire(ctx, at([0.7, 0.3]), time, 1.9, 2);
    if (damage > 0.85) drawFire(ctx, at([0.42, 0.42]), time, 3.3, 1.8);
    ctx.restore();
  }
  // Tremor de calor bem leve no centro da base quando está quase caindo.
  if (damage > 0.85) {
    ctx.fillStyle = `rgba(255,80,20,${(0.06 + 0.04 * Math.sin(time * 9)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y - 47, 70, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Pedaços em que a base se parte: colunas × linhas. */
const CHUNKS_X = 7;
const CHUNKS_Y = 6;
/** Segundos rachando de pé, e quanto dura a queda inteira. */
export const CRACK_SECONDS = 0.5;
export const FALL_SECONDS = 1.7;
/** Daqui para baixo, em fração da pintura, é o pátio, e não o prédio. */
const YARD = 0.72;

const jitter = (seed: number): number => {
  const s = Math.sin(seed * 91.7) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

type Chunk = { points: Spot[]; middle: Spot; delay: number; spin: number };
let chunks: Chunk[] | null = null;

/**
 * Uma grade de cantos sorteados, com as arestas quebradas: os pedaços
 * vizinhos dividem as mesmas arestas, então a base começa inteira e só depois
 * se separa.
 */
function brokenPieces(): Chunk[] {
  if (chunks) return chunks;
  const corner = (i: number, j: number): Spot => {
    const edgeX = i === 0 || i === CHUNKS_X;
    const edgeY = j === 0 || j === CHUNKS_Y;
    const seed = i * 13 + j * 7 + 1;
    return [
      (i + (edgeX ? 0 : jitter(seed) * 0.8)) / CHUNKS_X,
      (j + (edgeY ? 0 : jitter(seed + 50) * 0.8)) / CHUNKS_Y,
    ];
  };
  /** A aresta entre dois cantos, em ziguezague (sem o último ponto). */
  const edge = (a: Spot, b: Spot): Spot[] => {
    // Sempre no mesmo sentido, para os dois vizinhos quebrarem igual.
    const flip = a[0] + a[1] * 2 > b[0] + b[1] * 2;
    const [p, q] = flip ? [b, a] : [a, b];
    const straight =
      (p[0] === q[0] && p[0] % 1 === 0) || (p[1] === q[1] && p[1] % 1 === 0);
    if (straight) return [a];
    const zigzag = [0.22, 0.45, 0.63, 0.84].map((t, i): Spot => {
      const off = jitter(p[0] * 31 + q[1] * 57 + i * 9.1) * 0.045;
      return [
        p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) * off * 6,
        p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) * off * 6,
      ];
    });
    return [a, ...(flip ? zigzag.reverse() : zigzag)];
  };
  chunks = [];
  for (let j = 0; j < CHUNKS_Y; j++)
    for (let i = 0; i < CHUNKS_X; i++) {
      const a = corner(i, j);
      const b = corner(i + 1, j);
      const c = corner(i + 1, j + 1);
      const d = corner(i, j + 1);
      const middle: Spot = [
        (a[0] + b[0] + c[0] + d[0]) / 4,
        (a[1] + b[1] + c[1] + d[1]) / 4,
      ];
      // O telhado cede primeiro no meio; as beiradas e o pátio vão depois.
      const far = Math.hypot(middle[0] - 0.5, middle[1] - 0.3);
      chunks.push({
        points: [...edge(a, b), ...edge(b, c), ...edge(c, d), ...edge(d, a)],
        middle,
        delay: far * 0.75 + (jitter(i * 5 + j * 31) + 0.5) * 0.16,
        spin: jitter(i * 17 + j * 3) * 0.9,
      });
    }
  return chunks;
}

/** A pintura rachada e a queimada, montadas quando a primeira base cai. */
const brokenArt = new Map<
  GangId,
  {
    /** A base de onde estas saíram: outra base, outra montagem. */
    from: HTMLCanvasElement;
    cracked: HTMLCanvasElement;
    burnt: HTMLCanvasElement;
  }
>();

function brokenImages(gang: GangId, image: HTMLCanvasElement) {
  const ready = brokenArt.get(gang);
  if (ready?.from === image) return ready;
  const side = image.width;
  const copy = (paint: (c: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const c = canvas.getContext("2d");
    if (c) {
      c.drawImage(image, 0, 0);
      // Só por cima da pintura: fora do lote a imagem é transparente.
      c.globalCompositeOperation = "source-atop";
      paint(c);
    }
    return canvas;
  };
  const art = {
    from: image,
    cracked: copy((c) => {
      c.lineJoin = "round";
      for (const [width, color] of [
        [0.012, "rgba(255,120,30,0.28)"],
        [0.0062, "rgba(16,8,8,0.95)"],
        [0.0018, "#ffc46a"],
      ] as const) {
        c.beginPath();
        for (const { points } of brokenPieces()) {
          points.forEach(([x, y], i) => {
            if (i === 0) c.moveTo(x * side, y * side);
            else c.lineTo(x * side, y * side);
          });
          c.closePath();
        }
        c.lineWidth = width * side;
        c.strokeStyle = color;
        c.stroke();
      }
    }),
    burnt: copy((c) => {
      c.fillStyle = "rgba(16,11,13,0.82)";
      c.fillRect(0, 0, side, side);
    }),
  };
  brokenArt.set(gang, art);
  return art;
}

/** Abre as pinturas das bases e das ruínas antes da hora. */
export function loadBases(): Promise<unknown> {
  for (const gang of GANG_IDS)
    for (const cls of CLASS_IDS) crestImage(cls, gang);
  return Promise.all(
    GANG_IDS.flatMap((gang) => [
      loadBitmap(LOOKS[gang].url),
      loadBitmap(ruinUrl(gang)),
    ]),
  );
}

/**
 * Monta com antecedência o que a base e a queda dela vão precisar. Feito na
 * hora, daria um engasgo bem no momento mais bonito.
 */
export function prepareFall(gang: GangId, cls: ClassId): void {
  const image = baseImage(gang, cls);
  if (image) brokenImages(gang, image);
  prepareRuin(gang, cls);
}

/**
 * A base desabando: racha em brasa, e os pedaços afundam um a um. `since` em
 * segundos desde a queda; os escombros já devem estar desenhados embaixo.
 */
export function drawFallingBase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gang: GangId,
  cls: ClassId,
  since: number,
): void {
  const image = baseImage(gang, cls);
  if (!image) return;
  const { cracked, burnt } = brokenImages(gang, image);
  const k = size / ART_BASE;
  const side = ART_SIZE * k;
  const left = x - side / 2;
  const top = y - ART_TOP * k;
  if (since < CRACK_SECONDS) {
    // A rachadura corre do meio do telhado para as beiradas.
    ctx.drawImage(image, left, top, side, side);
    ctx.save();
    ctx.beginPath();
    const reach = (since / CRACK_SECONDS) ** 1.5 * side;
    ctx.arc(left + side / 2, top + side * 0.3, reach, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(cracked, left, top, side, side);
    ctx.restore();
    return;
  }
  const scale = image.width / side;
  for (const piece of brokenPieces()) {
    // O pátio não desaba: o chão da ruína é o mesmo, e já está embaixo.
    if (piece.middle[1] > YARD) continue;
    const u = (since - CRACK_SECONDS - piece.delay) / 0.55;
    if (u >= 1) continue;
    const down = Math.max(0, u) ** 2;
    const mx = piece.middle[0] * side;
    const my = piece.middle[1] * side;
    ctx.save();
    ctx.translate(left + mx, top + my + 46 * k * down);
    ctx.rotate(piece.spin * down);
    const shrink = 1 - 0.34 * down;
    ctx.scale(shrink, shrink);
    ctx.beginPath();
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [px, py] of piece.points) {
      const qx = px * side;
      const qy = py * side;
      ctx.lineTo(qx - mx, qy - my);
      x0 = Math.min(x0, qx);
      y0 = Math.min(y0, qy);
      x1 = Math.max(x1, qx);
      y1 = Math.max(y1, qy);
    }
    ctx.closePath();
    ctx.clip();
    // Só o retalho da pintura que cabe no pedaço; escurece ao afundar.
    const fade = u > 0.6 ? (1 - u) / 0.4 : 1;
    for (const [art, alpha] of [
      [cracked, fade],
      [burnt, fade * Math.min(1, down * 1.6)],
    ] as const) {
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        art,
        x0 * scale,
        y0 * scale,
        (x1 - x0) * scale,
        (y1 - y0) * scale,
        x0 - mx,
        y0 - my,
        x1 - x0,
        y1 - y0,
      );
    }
    ctx.restore();
  }
}

/** #rrggbb com transparência. */
function hexAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
