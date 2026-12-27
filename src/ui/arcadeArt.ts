import type { Arcade } from "../sim/arcade";
import type { GangId, World } from "../sim/types";
import { gangCrest } from "./emblems";
import type { ArcadeText } from "./i18n";
import { GANG_STYLE } from "./palette";

// O fliperama do centro: a faixa de néon no chão que mostra quem está
// tomando, e o letreiro no telhado com o brasão do dono.

type Ctx = CanvasRenderingContext2D;

/** Néon do prédio sem dono. */
const NEUTRAL = "#ff8fdc";
/** Largura do tapete em xadrez em volta do prédio (cityArt.ts). */
export const ARCADE_CARPET = 100;

function color(gang: GangId | null): string {
  return gang ? GANG_STYLE[gang].main : NEUTRAL;
}

/** Contorno da faixa, começando no meio de cima, no sentido do relógio. */
function outline({ building: b }: Arcade): Path2D {
  const m = ARCADE_CARPET + 4;
  const [l, t, r, d] = [b.x - m, b.y - m, b.x + b.w + m, b.y + b.h + m];
  const path = new Path2D();
  const middle = b.x + b.w / 2;
  path.moveTo(middle, t);
  for (const [x, y] of [
    [r, t],
    [r, d],
    [l, d],
    [l, t],
    [middle, t],
  ] as const)
    path.lineTo(x, y);
  return path;
}

function neon(ctx: Ctx, path: Path2D, tint: string, glow: number): void {
  ctx.strokeStyle = tint;
  for (const [width, alpha] of [
    [26, 0.1],
    [14, 0.2],
    [6, 0.9],
  ] as const) {
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha * glow;
    ctx.stroke(path);
  }
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.85 * glow;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke(path);
  ctx.globalAlpha = 1;
}

/** No chão, embaixo dos bonecos: a cor do dono e o avanço de quem toma. */
export function drawArcadeZone(ctx: Ctx, world: World, seconds: number): void {
  const { arcade } = world;
  if (!arcade) return;
  const { building: b } = arcade;
  const m = ARCADE_CARPET;
  const path = outline(arcade);

  ctx.save();
  // O tapete inteiro pega a cor do dono.
  if (arcade.owner) {
    // Só o tapete: o segundo retângulo recorta o prédio do meio.
    const carpet = new Path2D();
    carpet.rect(b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m);
    carpet.rect(b.x, b.y, b.w, b.h);
    ctx.globalCompositeOperation = "color";
    ctx.globalAlpha = 0.72 + 0.1 * Math.sin(seconds * 2);
    ctx.fillStyle = color(arcade.owner);
    ctx.fill(carpet, "evenodd");
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Em disputa, o néon falha como lâmpada ruim.
  const flicker = arcade.contested
    ? 0.55 + 0.45 * Math.sign(Math.sin(seconds * 23) + Math.sin(seconds * 9))
    : 0.85 + 0.15 * Math.sin(seconds * 3);
  neon(ctx, path, color(arcade.owner), Math.max(0.25, flicker));

  if (arcade.taker && arcade.progress > 0) {
    const total = 2 * (b.w + b.h) + 8 * (m + 4);
    ctx.setLineDash([total * arcade.progress, total]);
    neon(ctx, path, color(arcade.taker), 1.1);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** Em cima do telhado: o brasão do dono flutuando num facho de luz. */
export function drawArcadeCrest(ctx: Ctx, world: World, seconds: number): void {
  const { arcade } = world;
  if (!arcade) return;
  const { building: b } = arcade;
  const gang = arcade.owner ?? arcade.taker;
  const logo = gang ? gangCrest(world, gang) : null;
  if (!gang || !logo) return;
  // Sem dono ainda, o brasão de quem toma vai aparecendo.
  const alpha = arcade.owner ? 1 : 0.15 + 0.6 * arcade.progress;
  const x = b.x + b.w / 2;
  // O meio do palco redondo pintado no telhado.
  const y = b.y + b.h * 0.29 + Math.sin(seconds * 1.6) * 5;
  const size = 150;
  const tint = GANG_STYLE[gang].main;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const halo = ctx.createRadialGradient(x, y, 10, x, y, 150);
  halo.addColorStop(0, tint);
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = alpha * (0.4 + 0.08 * Math.sin(seconds * 4));
  ctx.fillStyle = halo;
  ctx.fillRect(x - 150, y - 150, 300, 300);
  ctx.globalCompositeOperation = "source-over";
  // Projeção: o brasão gira de leve, como uma placa pendurada.
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(0.86 + 0.14 * Math.cos(seconds * 0.9), 1);
  ctx.drawImage(logo, -size / 2, -size / 2, size, size);
  ctx.restore();
}

/** Na tela, embaixo do relógio: de quem é e quanto falta para trocar. */
export function drawArcadeChip(
  ctx: Ctx,
  world: World,
  cx: number,
  top: number,
  label: ArcadeText,
  names: Record<GangId, string>,
  seconds: number,
): void {
  const { arcade } = world;
  if (!arcade) return;
  let status = arcade.owner ? names[arcade.owner] : label.free;
  if (arcade.contested) status = label.contested;
  else if (arcade.taker) status = label.taking(names[arcade.taker]);
  const text = `${label.name}: ${status}`;
  ctx.save();
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const w = Math.ceil(ctx.measureText(text).width) + 48;
  const h = 26;
  const x = Math.round(cx - w / 2);
  ctx.fillStyle = "rgba(14,17,24,0.82)";
  ctx.beginPath();
  ctx.roundRect(x, top, w, h, 13);
  ctx.fill();
  if (arcade.taker && arcade.progress > 0) {
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = color(arcade.taker);
    ctx.fillRect(x, top, w * arcade.progress, h);
    ctx.restore();
  }
  ctx.strokeStyle = color(arcade.owner);
  ctx.globalAlpha = arcade.contested ? 0.5 + 0.5 * Math.sin(seconds * 10) : 0.9;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  drawStick(ctx, x + 19, top + h / 2, color(arcade.owner));
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, x + 34, top + h / 2 + 0.5);
  ctx.restore();
}

/** Um controle de fliperama pequeno: base, haste e bola. */
export function drawStick(ctx: Ctx, x: number, y: number, tint: string): void {
  ctx.fillStyle = "#cfd4de";
  ctx.beginPath();
  ctx.roundRect(x - 8, y + 3, 16, 5, 2);
  ctx.fill();
  ctx.strokeStyle = "#cfd4de";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 4);
  ctx.lineTo(x + 2, y - 3);
  ctx.stroke();
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.arc(x + 2, y - 5, 4, 0, Math.PI * 2);
  ctx.fill();
}
