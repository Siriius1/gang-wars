import { GANG_IDS } from "../sim/config";
import type { Building } from "../sim/city";
import { logoImage } from "./emblems";
import { GANG_STYLE } from "./palette";

// Os telões dos prédios: a arte pintada traz o painel vazio, e aqui entra o
// letreiro de LED que corre com o nome do jogo e os brasões das gangues.

/** Onde fica o painel dentro da arte, em fração do prédio. */
type Panel = { x: number; y: number; w: number; h: number; vertical?: true };

const PANELS: Record<string, Panel> = {
  "5x4-arcade": { x: 0.205, y: 0.322, w: 0.592, h: 0.109 },
  "6x4-palace": { x: 0.124, y: 0.682, w: 0.752, h: 0.076 },
  "5x5-store": { x: 0.095, y: 0.633, w: 0.817, h: 0.094 },
  "2x5-bar": { x: 0.808, y: 0.647, w: 0.102, h: 0.122, vertical: true },
};

/** O painel do prédio com esta arte, ou null se ela não tem telão. */
export function panelOf(url: string): Panel | null {
  for (const [name, panel] of Object.entries(PANELS))
    if (url.includes(name)) return panel;
  return null;
}

/** `glow` é a força do letreiro que corre: 1 é aceso por inteiro. */
export type Sign = { building: Building; panel: Panel; glow: number };

/** Letreiro que corre puxa o olho: nos prédios comuns, fica apagado. */
export const CITY_GLOW = 0.45;
/** O fliperama é objetivo da partida, então o dele é para puxar o olho mesmo. */
export const LANDMARK_GLOW = 1;

/** Altura da faixa pintada, em pixels: o dobro da altura do painel no mapa. */
const STRIP_H = 96;
/** Velocidade do letreiro, em pixels do mapa por segundo. */
const SPEED = 38;

let strip: HTMLCanvasElement | null = null;

/** A faixa inteira do letreiro, pintada uma vez, quando os brasões chegam. */
function getStrip(): HTMLCanvasElement | null {
  if (strip) return strip;
  const logos = GANG_IDS.map((gang) => ({ gang, img: logoImage(gang) }));
  if (logos.some(({ img }) => !img)) return null;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  if (!g) return null;
  const font = "italic 900 66px system-ui, sans-serif";
  g.font = font;
  const title = "GANG WARS";
  const titleW = Math.ceil(g.measureText(title).width);
  const cell = 130;
  canvas.width = titleW + 90 + cell * logos.length + 40;
  canvas.height = STRIP_H;
  g.font = font;
  g.textBaseline = "middle";
  const mid = STRIP_H / 2;
  const fire = g.createLinearGradient(0, 16, 0, STRIP_H - 16);
  fire.addColorStop(0, "#ffe98a");
  fire.addColorStop(1, "#ff7a2e");
  g.fillStyle = fire;
  g.shadowColor = "#ff8a3d";
  g.shadowBlur = 14;
  g.fillText(title, 30, mid + 4);
  logos.forEach(({ gang, img }, i) => {
    if (!img) return;
    g.shadowColor = GANG_STYLE[gang].main;
    g.shadowBlur = 18;
    g.drawImage(img, titleW + 90 + cell * i, mid - 36, 72, 72);
  });
  // Os pontinhos do LED: linhas escuras recortadas na faixa pronta.
  g.shadowBlur = 0;
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = "rgba(0,0,0,0.42)";
  for (let y = 0; y < STRIP_H; y += 5) g.fillRect(0, y, canvas.width, 1.5);
  for (let x = 0; x < canvas.width; x += 5) g.fillRect(x, 0, 1.5, STRIP_H);
  strip = canvas;
  return strip;
}

export function drawSigns(
  ctx: CanvasRenderingContext2D,
  signs: readonly Sign[],
  bounds: { left: number; top: number; right: number; bottom: number },
  seconds: number,
): void {
  for (const { building: b, panel, glow } of signs) {
    const x = b.x + b.w * panel.x;
    const y = b.y + b.h * panel.y;
    const w = b.w * panel.w;
    const h = b.h * panel.h;
    if (
      x + w < bounds.left ||
      x > bounds.right ||
      y + h < bounds.top ||
      y > bounds.bottom
    )
      continue;
    if (panel.vertical) drawBarSign(ctx, x, y, w, h, seconds + b.id);
    else drawTicker(ctx, x, y, w, h, seconds + b.id * 3.7, glow);
  }
}

/** A faixa corre para a esquerda e recomeça, sem emenda à vista. */
function drawTicker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seconds: number,
  glow: number,
): void {
  const image = getStrip();
  if (!image) return;
  const k = h / STRIP_H;
  const total = image.width * k;
  ctx.globalAlpha = glow;
  let offset = (seconds * SPEED) % total;
  for (let done = 0; done < w;) {
    const part = Math.min(w - done, total - offset);
    ctx.drawImage(
      image,
      offset / k,
      0,
      Math.max(1, part / k),
      STRIP_H,
      x + done,
      y,
      part,
      h,
    );
    done += Math.max(part, 0.5);
    offset = 0;
  }
  ctx.globalAlpha = 1;
}

/** O neon em pé do bar acende letra por letra e pisca antes de recomeçar. */
function drawBarSign(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seconds: number,
): void {
  const t = seconds % 5;
  const letters = "BAR";
  ctx.font = `900 ${h / 3.4}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < letters.length; i++) {
    const on = t > 0.4 + i * 0.35 && !(t > 4.4 && Math.floor(t * 10) % 2 === 0);
    ctx.fillStyle = on ? "#ffd0e2" : "rgba(255,90,140,0.25)";
    ctx.fillText(letters[i] ?? "", x + w / 2, y + (h * (i + 0.55)) / 3);
  }
}
