import type { Vec } from "../sim/types";
import { visibleBounds, type Bounds, type Camera, type View } from "./camera";
import { softBall } from "./effectsArt";

// Hora do dia e chuva. É só visual: não muda regra nenhuma, então nada daqui
// entra no motor. Tudo sai da semente e do relógio da partida, e a mesma
// partida tem sempre o mesmo céu.
//
// A noite é um mapa de luz: uma folha pequena começa na cor do céu, cada
// poste, vitrine e base soma o seu clarão nela, e no fim ela multiplica a
// cidade. Onde há luz, a pintura aparece como é; onde não há, azula.

/** Um dia inteiro, em segundos de partida. */
export const DAY_SECONDS = 540;

/** A cor do céu ao longo do dia (0 = meia-noite, 0,5 = meio-dia). */
const SKY: readonly [number, readonly [number, number, number]][] = [
  [0, [108, 116, 186]],
  [0.2, [112, 119, 187]],
  [0.27, [255, 196, 178]],
  [0.34, [255, 255, 255]],
  [0.66, [255, 255, 255]],
  [0.74, [255, 184, 134]],
  [0.81, [150, 116, 172]],
  [0.87, [108, 116, 186]],
  [1, [108, 116, 186]],
];

export type Weather = {
  /** Cor que multiplica a cidade, 0 a 255. */
  sky: [number, number, number];
  /** Quanto as luzes da rua aparecem: 0 de dia, 1 de noite. */
  lamps: number;
  /** Força da chuva, de 0 a 1. */
  rain: number;
  /** Clarão de relâmpago, de 0 a 1. */
  flash: number;
};

const pseudo = (n: number): number => {
  const s = Math.sin(n * 78.233 + 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/** A que horas a partida começa: sempre de tarde ou já escurecendo. */
export function startOfDay(seed: number): number {
  return 0.42 + pseudo(seed) * 0.4;
}

/** Cada trecho destes pode ou não ter chuva. */
const SPELL_SECONDS = 140;
const RAIN_CHANCE = 0.36;
const RAIN_FADE = 14;

function rainAt(seed: number, seconds: number): number {
  const spell = Math.floor(seconds / SPELL_SECONDS);
  const wet = (i: number): boolean =>
    i >= 0 && pseudo(seed * 1.7 + i * 5.1) < RAIN_CHANCE;
  const into = seconds - spell * SPELL_SECONDS;
  if (wet(spell)) {
    // Dois trechos seguidos: a chuva não para no meio.
    const start = wet(spell - 1) ? 1 : Math.min(1, into / RAIN_FADE);
    return start;
  }
  return wet(spell - 1) ? Math.max(0, 1 - into / RAIN_FADE) : 0;
}

export function weatherAt(seed: number, seconds: number): Weather {
  const hour = (startOfDay(seed) + seconds / DAY_SECONDS) % 1;
  const next = SKY.findIndex(([at]) => at > hour);
  const [a, from] = SKY[Math.max(0, next - 1)]!;
  const [b, to] = SKY[next < 0 ? SKY.length - 1 : next]!;
  const u = b > a ? (hour - a) / (b - a) : 0;
  const rain = rainAt(seed, seconds);
  // Chovendo, o céu fecha: um pouco mais escuro e puxado para o azul.
  const cloud = [1 - 0.26 * rain, 1 - 0.2 * rain, 1 - 0.1 * rain] as const;
  const sky = from.map(
    (c, i) => (c + (to[i]! - c) * u) * cloud[i]!,
  ) as Weather["sky"];
  const light = (sky[0] * 0.5 + sky[1] * 0.5) / 255;
  // Relâmpagos raros, em dois piscos.
  const beat = Math.floor(seconds / 9);
  const since = seconds - beat * 9 - pseudo(beat + seed) * 6;
  const strike = rain > 0.8 && pseudo(beat * 3.3 + seed) < 0.3;
  const flash =
    strike && since > 0 && since < 0.5
      ? Math.max(
          1 - since / 0.12,
          since > 0.18 ? 0.7 - (since - 0.18) * 2.4 : 0,
        )
      : 0;
  return {
    sky,
    lamps: Math.max(0, Math.min(1, (1 - light) / 0.5)),
    rain,
    flash: Math.max(0, flash),
  };
}

/** Uma luz da cidade: elipse macia de cor `rgb`. */
export type Light = {
  x: number;
  y: number;
  /** Raios horizontal e vertical, em pixels do mundo. */
  rx: number;
  ry: number;
  rgb: string;
  force: number;
};

const SHRINK = 4;
let sheet: HTMLCanvasElement | null = null;

/** Multiplica a cidade pela luz do momento. Sem a câmera aplicada. */
export function drawDaylight(
  ctx: CanvasRenderingContext2D,
  weather: Weather,
  lights: readonly Light[],
  /** Onde há gente: um clarão fraco, para as gangues se lerem de noite. */
  crowd: Iterable<Vec>,
  camera: Camera,
  view: View,
): void {
  const { sky, lamps } = weather;
  if (lamps < 0.02) return;
  const w = Math.ceil(view.width / SHRINK);
  const h = Math.ceil(view.height / SHRINK);
  sheet ??= document.createElement("canvas");
  if (sheet.width !== w || sheet.height !== h) {
    sheet.width = w;
    sheet.height = h;
  }
  const c = sheet.getContext("2d");
  if (!c) return;
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  c.fillStyle = `rgb(${sky.map(Math.round).join(",")})`;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "lighter";
  const bounds = visibleBounds(camera, view);
  const k = camera.zoom / SHRINK;
  for (const l of lights) {
    if (!near(bounds, l.x, l.y, l.rx, l.ry)) continue;
    c.globalAlpha = Math.min(1, l.force * lamps);
    c.drawImage(
      softBall(l.rgb),
      (l.x - l.rx - bounds.left) * k,
      (l.y - l.ry - bounds.top) * k,
      2 * l.rx * k,
      2 * l.ry * k,
    );
  }
  c.globalAlpha = 0.55 * lamps;
  const seen = new Set<number>();
  const glow = softBall("214,220,255");
  for (const p of crowd) {
    if (!near(bounds, p.x, p.y, 46, 46)) continue;
    const spot = Math.floor(p.y / 34) * 4096 + Math.floor(p.x / 34);
    if (seen.has(spot)) continue;
    seen.add(spot);
    c.drawImage(
      glow,
      (p.x - 46 - bounds.left) * k,
      (p.y - 60 - bounds.top) * k,
      92 * k,
      92 * k,
    );
  }
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(sheet, 0, 0, w * SHRINK, h * SHRINK);
  ctx.restore();
}

const near = (
  b: Bounds,
  x: number,
  y: number,
  rx: number,
  ry: number,
): boolean =>
  x + rx > b.left && x - rx < b.right && y + ry > b.top && y - ry < b.bottom;

let ring: HTMLCanvasElement | null = null;
/** Uma argola de respingo, achatada como o chão. */
function ringSprite(): HTMLCanvasElement {
  if (ring) return ring;
  ring = document.createElement("canvas");
  ring.width = 48;
  ring.height = 24;
  const c = ring.getContext("2d");
  if (c) {
    c.strokeStyle = "#dbe9ff";
    c.lineWidth = 2;
    c.ellipse(24, 12, 22, 10, 0, 0, Math.PI * 2);
    c.stroke();
  }
  return ring;
}

/** Respingos no chão: argolas que abrem e somem, presas ao mundo. */
export function drawSplashes(
  ctx: CanvasRenderingContext2D,
  rain: number,
  bounds: Bounds,
  zoom: number,
  seconds: number,
): void {
  if (rain <= 0 || zoom < 0.5) return;
  const cell = 62;
  ctx.save();
  const sprite = ringSprite();
  for (let gy = Math.floor(bounds.top / cell); gy * cell < bounds.bottom; gy++)
    for (
      let gx = Math.floor(bounds.left / cell);
      gx * cell < bounds.right;
      gx++
    ) {
      const id = gx * 57 + gy * 131;
      const cycle = 0.55 + pseudo(id) * 0.5;
      const time = seconds / cycle + pseudo(id + 9);
      const turn = Math.floor(time);
      const u = time - turn;
      if (u > 0.55 || pseudo(id + turn * 7.7) > rain) continue;
      const x = (gx + pseudo(id + turn * 3.1)) * cell;
      const y = (gy + pseudo(id + turn * 5.3)) * cell;
      const r = 1.5 + 9 * u;
      ctx.globalAlpha = 0.55 * (1 - u / 0.55);
      ctx.drawImage(sprite, x - r, y - r / 2, r * 2, r);
    }
  ctx.restore();
}

/** Lado de uma folha de chuva, em pixels de tela. */
const TILE = 512;
/** Inclinação do vento: pixels para o lado a cada pixel de queda. */
const SLANT = 0.2;

/** Gotas por folha, comprimento, velocidade, espessura e transparência. */
const LAYERS = [
  { drops: 74, length: 17, speed: 900, width: 1.1, alpha: 0.34 },
  { drops: 44, length: 30, speed: 1350, width: 1.6, alpha: 0.42 },
  { drops: 15, length: 54, speed: 1900, width: 2.4, alpha: 0.32 },
] as const;

let rainTiles: HTMLCanvasElement[] | null = null;

/**
 * As folhas de chuva, pintadas uma vez: desenhar centenas de riscos por quadro
 * custava mais que a cidade inteira. Emendam nas quatro bordas.
 */
function rainSheets(): HTMLCanvasElement[] {
  rainTiles ??= LAYERS.map(({ drops, length, width }, layer) => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = TILE;
    const c = tile.getContext("2d");
    if (!c) return tile;
    c.lineCap = "round";
    c.lineWidth = width;
    c.strokeStyle = "#d3e3ff";
    for (let d = 0; d < drops; d++) {
      const x = pseudo(d + layer * 100) * TILE;
      const y = pseudo(d + layer * 100 + 0.5) * TILE;
      const long = length * (0.7 + 0.6 * pseudo(d + layer * 100 + 0.8));
      c.globalAlpha = 0.5 + 0.5 * pseudo(d + 0.3);
      for (const ox of [-TILE, 0, TILE])
        for (const oy of [-TILE, 0, TILE]) {
          c.beginPath();
          c.moveTo(x + ox, y + oy);
          c.lineTo(x + ox - long * SLANT, y + oy + long);
          c.stroke();
        }
    }
    return tile;
  });
  return rainTiles;
}

/** A chuva caindo na frente da câmera, em três distâncias, e o relâmpago. */
export function drawRain(
  ctx: CanvasRenderingContext2D,
  weather: Weather,
  camera: Camera,
  view: View,
  seconds: number,
): void {
  const { rain, flash } = weather;
  if (flash > 0) {
    ctx.fillStyle = `rgba(214,226,255,${(0.5 * flash).toFixed(3)})`;
    ctx.fillRect(0, 0, view.width, view.height);
  }
  if (rain <= 0) return;
  ctx.save();
  rainSheets().forEach((sheet, i) => {
    const { speed, alpha } = LAYERS[i]!;
    // Ao andar com a câmera, a camada mais perto corre mais.
    const depth = 0.25 + 0.25 * i;
    const fall = seconds * speed;
    const wrap = (v: number): number => ((v % TILE) + TILE) % TILE;
    const x0 = wrap(-fall * SLANT - camera.x * camera.zoom * depth) - TILE;
    const y0 = wrap(fall - camera.y * camera.zoom * depth) - TILE;
    ctx.globalAlpha = alpha * rain;
    for (let y = y0; y < view.height; y += TILE)
      for (let x = x0; x < view.width; x += TILE)
        ctx.drawImage(sheet, Math.round(x), Math.round(y));
  });
  ctx.restore();
}
