// O que sobra de uma base: a mesma pintura dela, destruída, no mesmo ângulo e
// no mesmo lote. Por isso ainda dá para ver de qual gangue era. Em volta, a
// praça fica marcada (fuligem, cinza e pedaços que voaram): é o que prende a
// ruína no chão da cidade em vez de parecer colada por cima.
//
// Tudo o que não se mexe é montado uma vez, numa imagem só por gangue.

import type { ClassId, GangId } from "../sim/types";
import grayRuin from "./assets/ruins/gray.webp";
import greenRuin from "./assets/ruins/green.webp";
import purpleRuin from "./assets/ruins/purple.webp";
import redRuin from "./assets/ruins/red.webp";
import { ART_BASE, ART_SIZE, drawFire, drawSmoke, glowSprite } from "./baseArt";
import { bitmapNow } from "./bitmap";
import { crestImage } from "./emblems";
import { GANG_STYLE } from "./palette";

type Spot = readonly [x: number, y: number];

type RuinLook = {
  url: string;
  /** A placa caída, onde entra o logo gasto: centro, raios e giro. */
  sign: { x: number; y: number; rx: number; ry: number; angle: number };
  /** Brasas que respiram entre os escombros. */
  embers: { at: Spot; color: string; radius: number }[];
  /** De onde ainda sai fumaça, e o foguinho que restou. */
  smoke: readonly [Spot, Spot];
  fire: Spot;
  /** Cores dos pedaços que voaram para a praça. */
  debris: readonly string[];
};

const LOOKS: Record<GangId, RuinLook> = {
  green: {
    url: greenRuin,
    sign: { x: 0.521, y: 0.398, rx: 0.163, ry: 0.112, angle: -0.42 },
    embers: [
      { at: [0.3, 0.55], color: "#ff7a2a", radius: 22 },
      { at: [0.74, 0.53], color: "#ff7a2a", radius: 18 },
      { at: [0.82, 0.79], color: "#7dff5a", radius: 24 },
      { at: [0.16, 0.735], color: "#7dff5a", radius: 18 },
    ],
    smoke: [
      [0.27, 0.5],
      [0.72, 0.38],
    ],
    fire: [0.29, 0.555],
    debris: ["#2f6b43", "#8a4a34", "#7d8078", "#a9c2b4"],
  },
  gray: {
    url: grayRuin,
    sign: { x: 0.508, y: 0.383, rx: 0.168, ry: 0.122, angle: -0.28 },
    embers: [
      { at: [0.5, 0.56], color: "#ff8a3a", radius: 20 },
      { at: [0.75, 0.33], color: "#ff8a3a", radius: 16 },
      { at: [0.24, 0.46], color: "#ff8a3a", radius: 16 },
    ],
    smoke: [
      [0.3, 0.46],
      [0.76, 0.42],
    ],
    fire: [0.76, 0.35],
    debris: ["#7b8088", "#575b64", "#8d5a3a", "#c9d2dc"],
  },
  purple: {
    url: purpleRuin,
    sign: { x: 0.493, y: 0.36, rx: 0.165, ry: 0.115, angle: -0.3 },
    embers: [
      { at: [0.22, 0.42], color: "#e05cff", radius: 20 },
      { at: [0.8, 0.38], color: "#ff4fd8", radius: 20 },
      { at: [0.36, 0.53], color: "#ff8a3a", radius: 16 },
    ],
    smoke: [
      [0.26, 0.44],
      [0.75, 0.36],
    ],
    fire: [0.3, 0.5],
    debris: ["#6b2f8f", "#4a3a44", "#b98a3c", "#7d5a56"],
  },
  red: {
    url: redRuin,
    sign: { x: 0.52, y: 0.437, rx: 0.168, ry: 0.138, angle: -0.35 },
    embers: [
      { at: [0.28, 0.48], color: "#ff5a1f", radius: 24 },
      { at: [0.72, 0.46], color: "#ff5a1f", radius: 24 },
      { at: [0.5, 0.58], color: "#ff8a3a", radius: 18 },
    ],
    smoke: [
      [0.26, 0.42],
      [0.74, 0.4],
    ],
    fire: [0.72, 0.47],
    debris: ["#a03a2a", "#6e4a40", "#4b4648", "#c2694a"],
  },
};

export function ruinUrl(gang: GangId): string {
  return LOOKS[gang].url;
}

/** A imagem montada cobre a pintura e mais um tanto da praça em volta. */
const SPREAD = 1.5;
const PIXELS = 768;

const pseudo = (n: number): number => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

const composed = new Map<GangId, { cls: ClassId; image: HTMLCanvasElement }>();

/** null enquanto a pintura carrega. */
function ruinImage(gang: GangId, cls: ClassId): HTMLCanvasElement | null {
  const ready = composed.get(gang);
  if (ready?.cls === cls) return ready.image;
  const { url, sign, debris } = LOOKS[gang];
  const art = bitmapNow(url);
  const logo = crestImage(cls, gang);
  if (!art || !logo) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PIXELS * SPREAD;
  const c = canvas.getContext("2d");
  if (!c) return null;
  // Daqui em diante, 0 a 1 é o lado da pintura.
  c.translate((canvas.width - PIXELS) / 2, (canvas.width - PIXELS) / 2);
  c.scale(PIXELS, PIXELS);
  paintGround(c, GANGS_SEED[gang], debris);
  c.imageSmoothingQuality = "high";
  c.drawImage(art, 0, 0, 1, 1);

  // O logo na placa caída: deitado com ela, gasto, e só dentro dela.
  c.save();
  c.translate(sign.x, sign.y);
  c.rotate(sign.angle);
  c.scale(1, sign.ry / sign.rx);
  c.beginPath();
  c.arc(0, 0, sign.rx * 0.94, 0, Math.PI * 2);
  c.clip();
  c.rotate(-sign.angle * 0.4);
  c.globalAlpha = 0.5;
  const s = sign.rx * 1.55;
  c.drawImage(logo, -s / 2, -s / 2, s, s);
  c.restore();
  composed.set(gang, { cls, image: canvas });
  return canvas;
}

/** Monta a ruína antes da hora. */
export function prepareRuin(gang: GangId, cls: ClassId): void {
  ruinImage(gang, cls);
}

const GANGS_SEED: Record<GangId, number> = {
  green: 1,
  gray: 2,
  purple: 3,
  red: 4,
};

/** Fuligem, cinza e pedaços espalhados na praça, em volta do lote. */
function paintGround(
  c: CanvasRenderingContext2D,
  seed: number,
  debris: readonly string[],
): void {
  /** Um ponto em volta do lote, a `far` da beirada. */
  const around = (i: number, far: number): Spot => {
    const t = (i + pseudo(seed * 31 + i)) * 0.618 * 4;
    const side = Math.floor(t % 4);
    const u = t % 1;
    const out = far * pseudo(seed * 7 + i * 3.3);
    if (side === 0) return [u, 0.99 + out];
    if (side === 1) return [0.99 + out, 0.12 + u * 0.88];
    if (side === 2) return [0.01 - out, 0.12 + u * 0.88];
    return [0.08 + u * 0.84, 0.1 - out];
  };
  const blot = (at: Spot, r: number, rgb: string, alpha: number): void => {
    const g = c.createRadialGradient(at[0], at[1], 0, at[0], at[1], r);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.55, `rgba(${rgb},${alpha * 0.55})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(at[0] - r, at[1] - r, 2 * r, 2 * r);
  };
  // Manchas irregulares, e não um círculo: a fumaça não suja por igual.
  for (let i = 0; i < 34; i++)
    blot(
      around(i, 0.07),
      0.07 + 0.09 * pseudo(seed + i * 5.7),
      "18,14,16",
      0.34,
    );
  for (let i = 0; i < 16; i++)
    blot(
      around(i + 50, 0.13),
      0.03 + 0.05 * pseudo(seed + i * 2.9),
      "150,142,136",
      0.2,
    );
  // Riscos de fuligem para fora, na direção em que a explosão soprou.
  for (let i = 0; i < 18; i++) {
    const [x, y] = around(i + 90, 0.02);
    const a = Math.atan2(y - 0.55, x - 0.5);
    const reach = 0.08 + 0.1 * pseudo(seed + i * 8.1);
    c.save();
    c.translate(x, y);
    c.rotate(a);
    // Uma mancha redonda esticada: sem quina, some para todos os lados.
    c.scale(1, 0.3);
    blot([reach * 0.5, 0], reach, "16,12,14", 0.3);
    c.restore();
  }
  // Pedaços do prédio, menores quanto mais longe, cada um com a sombra dele.
  for (let i = 0; i < 90; i++) {
    const [x, y] = around(i + 200, 0.19);
    const gone = Math.max(-x, x - 1, y - 1, 0.1 - y, 0);
    const r = (0.004 + 0.012 * pseudo(seed + i * 4.3)) * (1 - gone * 2.4);
    const turn = pseudo(seed + i * 9.7) * Math.PI;
    const corners = Array.from({ length: 5 }, (_, k): Spot => {
      const a = turn + (k / 5) * Math.PI * 2;
      const q = r * (0.7 + 0.6 * pseudo(seed + i * 11 + k));
      return [x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q * 0.85];
    });
    const shape = (dx: number, dy: number): void => {
      c.beginPath();
      for (const [px, py] of corners) c.lineTo(px + dx, py + dy);
      c.closePath();
    };
    shape(0.0035, 0.0045);
    c.fillStyle = "rgba(0,0,0,0.38)";
    c.fill();
    shape(0, 0);
    c.fillStyle = debris[i % debris.length] ?? "#777777";
    c.fill();
    c.strokeStyle = "rgba(10,8,12,0.75)";
    c.lineWidth = 0.0016;
    c.stroke();
    // A luz vem de cima: a aresta de cima clareia.
    shape(0, -r * 0.35);
    c.save();
    c.clip();
    c.fillStyle = "rgba(255,236,210,0.2)";
    shape(0, 0);
    c.fill();
    c.restore();
  }
}

/** A ruína no mapa: a imagem montada, brasas, um fogo baixo e fumaça fina. */
export function drawRuin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gang: GangId,
  cls: ClassId,
  time: number,
): void {
  const image = ruinImage(gang, cls);
  if (!image) return;
  const { embers, smoke, fire } = LOOKS[gang];
  ctx.save();
  // A mesma medida de referência da base de pé (baseArt.ts).
  ctx.translate(x, y);
  ctx.scale(size / ART_BASE, size / ART_BASE);
  const whole = ART_SIZE * SPREAD;
  ctx.drawImage(image, -whole / 2, -whole / 2, whole, whole);
  const at = ([fx, fy]: Spot): { x: number; y: number } => ({
    x: (fx - 0.5) * ART_SIZE,
    y: (fy - 0.5) * ART_SIZE,
  });

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const [i, ember] of embers.entries()) {
    const p = at(ember.at);
    // Duas ondas de ritmos diferentes: a brasa respira sem parecer relógio.
    const breath =
      0.5 +
      0.3 * Math.sin(time * 1.7 + i * 2.3) +
      0.2 * Math.sin(time * 4.1 + i);
    const r = ember.radius * (0.9 + 0.12 * breath);
    ctx.globalAlpha = 0.2 + 0.32 * breath;
    ctx.drawImage(glowSprite(ember.color), p.x - r, p.y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
  drawFire(ctx, at(fire), time, 0.4, 0.75);
  // Fagulhas na cor da gangue, subindo devagar.
  const spark = glowSprite(GANG_STYLE[gang].light);
  for (let i = 0; i < 10; i++) {
    const u = (time * (0.09 + 0.05 * pseudo(i)) + pseudo(i + 20)) % 1;
    const px =
      (pseudo(i + 40) - 0.5) * ART_SIZE * 0.8 + Math.sin(time * 0.9 + i) * 6;
    const py = (0.15 - u * 0.75) * ART_SIZE * 0.8;
    ctx.globalAlpha = Math.sin(u * Math.PI) * 0.7;
    ctx.drawImage(spark, px - 1.6, py - 1.6, 3.2, 3.2);
  }
  ctx.restore();
  drawSmoke(ctx, at(smoke[0]), time, 0.7, 1.1, "#3a3a40");
  drawSmoke(ctx, at(smoke[1]), time, 2.3, 0.9, "#45454b");
  ctx.restore();
}
