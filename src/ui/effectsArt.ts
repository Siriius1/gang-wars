// Desenho dos efeitos de curta duração (effects.ts): impacto dos golpes,
// nocaute, poeira, moedas e a queda de uma base. Cada um é função só do
// quanto já passou (p de 0 a 1), sem estado: pausar o jogo pausa tudo.
//
// O que aparece às centenas (estrela de impacto, poeira) é pintado uma vez
// num canvas e carimbado depois.

import type { GangId } from "../sim/types";
import { STEPS_PER_SECOND } from "../sim/world";
import type { Effect } from "./effects";
import { drawFighter } from "./fighter";
import { GANG_STYLE } from "./palette";
import { KO_SECONDS } from "./pose";

const sprites = new Map<string, HTMLCanvasElement>();

function sprite(
  key: string,
  size: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  let canvas = sprites.get(key);
  if (canvas) return canvas;
  canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.translate(size / 2, size / 2);
    paint(ctx);
  }
  sprites.set(key, canvas);
  return canvas;
}

/** Bola macia de uma cor "r,g,b". */
export function softBall(rgb: string): HTMLCanvasElement {
  return sprite(`ball${rgb}`, 64, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 32);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.45, `rgba(${rgb},0.55)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(-32, -32, 64, 64);
  });
}

function star(
  ctx: CanvasRenderingContext2D,
  points: number,
  outer: number,
  inner: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    // Pontas de tamanhos diferentes: um estouro de gibi, não um asterisco.
    const r = i % 2 ? inner : outer * (i % 4 ? 0.72 : 1);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

/** Cores do impacto por nível de punho: mão nua, luva, ouro e espinhos. */
const IMPACT = [
  ["#fff7d6", "#ffd23f", "#e07a1f"],
  ["#fff1d6", "#ff9d3c", "#c8501a"],
  ["#fffbe0", "#ffe14a", "#c98a00"],
  ["#ffffff", "#ff5a5a", "#9c1020"],
] as const;

function burst(level: number): HTMLCanvasElement {
  const [core, mid, edge] = IMPACT[level] ?? IMPACT[0];
  return sprite(`burst${level}`, 96, (c) => {
    c.lineJoin = "round";
    c.fillStyle = edge;
    star(c, 8, 45, 19);
    c.fill();
    c.fillStyle = mid;
    star(c, 8, 37, 16);
    c.fill();
    c.fillStyle = core;
    star(c, 8, 24, 11);
    c.fill();
  });
}

const ease = (p: number): number => 1 - (1 - p) ** 3;

/** Sorteio fixo por efeito: a mesma faísca do começo ao fim. */
const pseudo = (seed: number): number => {
  const s = Math.sin(seed * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export function drawHit(
  ctx: CanvasRenderingContext2D,
  effect: Extract<Effect, { kind: "hit" }>,
  p: number,
): void {
  const { at, seed, level } = effect;
  const big = effect.big ? 1.45 : 1;
  // Estoura rápido, segura um instante e encolhe.
  const pop = p < 0.3 ? 0.5 + (p / 0.3) * 0.7 : 1.2 * (1 - (p - 0.3) / 0.7);
  const size = 17 * big * Math.max(0, pop);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(pseudo(seed) * Math.PI);
  ctx.drawImage(burst(level), -size / 2, -size / 2, size, size);
  ctx.restore();
  // Riscos voando para longe do golpe.
  ctx.strokeStyle = IMPACT[level]?.[1] ?? "#ffd23f";
  ctx.lineWidth = 1.6 * (1 - p);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = effect.angle + (pseudo(seed + i + 1) - 0.5) * 2.2;
    const far = (9 + pseudo(seed + i + 9) * 13) * big * ease(p);
    const tail = far * (0.55 + 0.45 * p);
    ctx.moveTo(at.x + Math.cos(a) * tail, at.y + Math.sin(a) * tail);
    ctx.lineTo(at.x + Math.cos(a) * far, at.y + Math.sin(a) * far);
  }
  ctx.stroke();
}

/** Até onde o corpo desliza no nocaute, em pixels. */
const FLING = 30;

/** Onde está o corpo nocauteado, no chão, no instante p. */
export function koGround(
  effect: Extract<Effect, { kind: "ko" }>,
  p: number,
): { x: number; y: number; lying: boolean } {
  const seconds = (p * effect.life) / STEPS_PER_SECOND;
  const u = ease(Math.min(1, seconds / KO_SECONDS));
  return {
    x: effect.at.x + effect.dir.x * FLING * u,
    y: effect.at.y + effect.dir.y * FLING * 0.6 * u,
    lying: seconds >= KO_SECONDS * 0.7,
  };
}

export function drawKo(
  ctx: CanvasRenderingContext2D,
  effect: Extract<Effect, { kind: "ko" }>,
  p: number,
  feet: number,
  pixels: number,
): void {
  const seconds = (p * effect.life) / STEPS_PER_SECOND;
  const total = effect.life / STEPS_PER_SECOND;
  const at = koGround(effect, p);
  const fade = Math.min(1, (total - seconds) / 0.6);
  // Sombra do corpo: estreita no ar, comprida no chão.
  ctx.globalAlpha = 0.5 * fade;
  const w = at.lying ? 40 : 24;
  ctx.drawImage(
    softBall("0,0,0"),
    at.x - w / 2,
    at.y + feet - 6,
    w,
    at.lying ? 14 : 10,
  );
  ctx.globalAlpha = fade;
  // De costas para onde voa: a cabeça cai para o lado do golpe.
  const side = effect.dir.x > 0 ? -1 : 1;
  drawFighter(
    ctx,
    at.x,
    at.y + feet,
    effect.gang,
    effect.gear,
    "ko",
    seconds / KO_SECONDS,
    side < 0 ? Math.PI : 0,
    0,
    pixels,
  );
  // Poeira na batida e no quique.
  for (const [hit, size] of [
    [KO_SECONDS * 0.6, 17],
    [KO_SECONDS, 10],
  ] as const) {
    const u = (seconds - hit) / 0.45;
    if (u <= 0 || u >= 1) continue;
    ctx.globalAlpha = 0.5 * (1 - u);
    for (const s of [-1, 1]) {
      const r = size * (0.5 + 0.7 * u);
      const x = at.x + s * (10 + 16 * ease(u));
      ctx.drawImage(softBall("214,204,186"), x - r, at.y + feet - r, r * 2, r);
    }
  }
  // Estrelinhas rodando em cima da cabeça de quem apagou.
  if (seconds > KO_SECONDS) {
    const headX = at.x - side * 17;
    const headY = at.y + feet - 13;
    ctx.fillStyle = "#ffe14a";
    for (let i = 0; i < 3; i++) {
      const a = seconds * 5 + (i / 3) * Math.PI * 2;
      const x = headX + Math.cos(a) * 9;
      const y = headY + Math.sin(a) * 3;
      const r = 2 + 0.7 * Math.sin(a);
      ctx.globalAlpha = fade * (0.65 + 0.35 * Math.sin(a));
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const b = (k / 10) * Math.PI * 2 - Math.PI / 2;
        const q = k % 2 ? r * 0.45 : r;
        ctx.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q);
      }
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** A queda de uma base: clarão, onda no chão, explosões, pedaços e poeira. */
export function drawCollapse(
  ctx: CanvasRenderingContext2D,
  effect: Extract<Effect, { kind: "collapse" }>,
  p: number,
  size: number,
): void {
  const { at, gang } = effect;
  const t = (p * effect.life) / STEPS_PER_SECOND;
  const half = size / 2;
  // Clarão que abre a queda.
  if (t < 0.35) {
    const u = t / 0.35;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 1 - u;
    const r = half * (1.2 + 1.6 * u);
    ctx.drawImage(softBall("255,226,160"), at.x - r, at.y - r, r * 2, r * 2);
    ctx.restore();
  }
  // Onda de choque no chão.
  if (t < 0.9) {
    const u = ease(t / 0.9);
    ctx.strokeStyle = `rgba(255,236,200,${0.8 * (1 - t / 0.9)})`;
    ctx.lineWidth = 14 * (1 - u) + 1;
    ctx.beginPath();
    ctx.ellipse(
      at.x,
      at.y,
      half + 260 * u,
      (half + 260 * u) * 0.62,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }
  // Explosões em sequência pelo prédio.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 9; i++) {
    const u = (t - i * 0.12) / 0.55;
    if (u <= 0 || u >= 1) continue;
    const x = at.x + (pseudo(i + 3) - 0.5) * size * 0.85;
    const y = at.y + (pseudo(i + 31) - 0.5) * size * 0.85;
    const r = 30 + 62 * ease(u);
    ctx.globalAlpha = (1 - u) * 0.95;
    ctx.drawImage(softBall("255,120,30"), x - r, y - r, r * 2, r * 2);
    const c = r * 0.55;
    ctx.drawImage(softBall("255,240,190"), x - c, y - c, c * 2, c * 2);
  }
  ctx.restore();
  // Pedaços voando em arco, girando.
  const colors = [GANG_STYLE[gang].main, "#7b7d85", "#4c4e56", "#a08c74"];
  for (let i = 0; i < 34; i++) {
    const flight = 0.8 + pseudo(i + 50) * 0.8;
    const u = (t - pseudo(i + 70) * 0.35) / flight;
    if (u <= 0 || u >= 1) continue;
    const a = pseudo(i + 90) * Math.PI * 2;
    const far = 90 + pseudo(i + 110) * 210;
    const x = at.x + Math.cos(a) * far * u;
    const y =
      at.y +
      Math.sin(a) * far * 0.6 * u -
      4 * u * (1 - u) * (70 + pseudo(i + 130) * 130);
    const s = 5 + pseudo(i + 150) * 12;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(u * 9 * (pseudo(i + 170) - 0.5) * 2);
    ctx.globalAlpha = Math.min(1, (1 - u) * 4);
    ctx.fillStyle = colors[i % colors.length] ?? "#7b7d85";
    ctx.fillRect(-s / 2, -s / 3, s, s * 0.66);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(-s / 2, -s / 3, s, s * 0.18);
    ctx.restore();
  }
  // Nuvem de poeira que sobe e se espalha.
  for (let i = 0; i < 38; i++) {
    const u = (t - pseudo(i + 200) * 0.6) / 2.1;
    if (u <= 0 || u >= 1) continue;
    const a = pseudo(i + 220) * Math.PI * 2;
    const far = half * (0.3 + 1.1 * ease(u) * pseudo(i + 240));
    const r = 40 + 85 * ease(u);
    ctx.globalAlpha = Math.sin(Math.PI * Math.sqrt(u)) * 0.62;
    ctx.drawImage(
      softBall(i % 3 ? "176,166,152" : "104,98,96"),
      at.x + Math.cos(a) * far - r,
      at.y + Math.sin(a) * far * 0.6 - 60 * u - r,
      r * 2,
      r * 2,
    );
  }
  ctx.globalAlpha = 1;
}

/** Brilho de item novo: um anel subindo pelo corpo e fagulhas. */
export function drawPowerUp(
  ctx: CanvasRenderingContext2D,
  x: number,
  feet: number,
  gang: GangId,
  p: number,
  seed: number,
): void {
  const { light } = GANG_STYLE[gang];
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = light;
  for (const delay of [0, 0.25]) {
    const u = (p - delay) / 0.75;
    if (u <= 0 || u >= 1) continue;
    ctx.globalAlpha = (1 - u) * 0.95;
    ctx.lineWidth = 2.2 * (1 - u) + 0.4;
    ctx.beginPath();
    ctx.ellipse(x, feet - 38 * u, 12 + 3 * u, 5 + u, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 5; i++) {
    const u = (p * 1.4 + pseudo(seed + i)) % 1;
    ctx.globalAlpha = (1 - u) * (1 - p);
    const px = x + (pseudo(seed + i * 7) - 0.5) * 22;
    ctx.fillRect(px, feet - 34 * u - 3, 1.4, 4);
  }
  ctx.restore();
}

/** Papel picado caindo na tela inteira, nas cores de quem venceu. */
export function drawConfetti(
  ctx: CanvasRenderingContext2D,
  view: { width: number; height: number },
  gang: GangId,
  seconds: number,
): void {
  const { main, light } = GANG_STYLE[gang];
  const colors = [main, light, "#ffd23f", "#ffffff"];
  for (let i = 0; i < 220; i++) {
    const fall = 90 + pseudo(i) * 130;
    const loop = view.height + 60;
    // Cada papel começa acima da tela, em alturas diferentes.
    const y = seconds * fall - pseudo(i + 300) * loop;
    if (y < 0) continue;
    const sway = Math.sin(seconds * (1.5 + pseudo(i + 9)) + i) * 24;
    const x = pseudo(i + 600) * view.width + sway;
    const w = 8 + pseudo(i + 900) * 7;
    ctx.save();
    ctx.translate(x, (y % loop) - 30);
    ctx.rotate(seconds * (pseudo(i + 40) - 0.5) * 6 + i);
    // Gira no ar: some de lado e volta.
    ctx.scale(1, Math.cos(seconds * (4 + pseudo(i + 70) * 5) + i));
    ctx.fillStyle = colors[i % colors.length] ?? main;
    ctx.fillRect(-w / 2, -w / 3, w, w * 0.66);
    ctx.restore();
  }
}
