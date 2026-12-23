// Roupas da loja nos bonecos: luvas e soco inglês nas mãos, jaqueta e colete
// no tronco, tênis nos pés. Cada nível comprado aparece em todos os bonecos
// da gangue, inclusive nos que já estão na rua (a melhoria vale para todos).
//
// As peças são pintadas por cima das partes já recortadas do boneco (rig.ts),
// pixel a pixel: a cor nova leva o sombreado da pintura original, então as
// dobras e a luz continuam lá. Como cada peça fica dentro da parte do corpo,
// ela gira junto com o braço ou a perna no andar e no soco, sem conta extra.
// Cada combinação de gangue e níveis é montada uma vez e guardada.

import type { UpgradeId } from "../sim/config";
import type { GangId } from "../sim/types";
import { GANG_STYLE } from "./palette";
import { PART_ORDER, type PartName, type Point } from "./rig";

/** Níveis comprados que aparecem no boneco (0 = nada). */
export type Gear = { attack: number; defense: number; speed: number };

export const NO_GEAR: Gear = { attack: 0, defense: 0, speed: 0 };

/** As linhas da loja que viram roupa. */
export function gearOf(levels: Record<UpgradeId, number>): Gear {
  return {
    attack: levels.attack,
    defense: levels.defense,
    speed: levels.speed,
  };
}

/** O que o vestir precisa saber do boneco recortado. */
export type Body = {
  w: number;
  h: number;
  parts: Record<PartName, HTMLCanvasElement>;
  pivots: Record<PartName, Point>;
  hands: { armL: Point; armR: Point };
};

type Rgb = readonly [number, number, number];

const DENIM: Rgb = [62, 98, 150];
const LEATHER: Rgb = [46, 40, 38];
const VEST: Rgb = [66, 76, 56];
const GLOVE: Rgb = [150, 86, 38];
/** A cor da luva, para o punho do soco desenhado fora da arte. */
export const GLOVE_COLOR = "#8f5424";
const WHITE: Rgb = [236, 236, 230];
const SOLE: Rgb = [200, 200, 196];

const dressed = new Map<string, Record<PartName, HTMLCanvasElement>>();

/**
 * As partes do boneco com as roupas dos níveis comprados. Sem nada
 * comprado, devolve as partes originais.
 */
export function dressedParts(
  gang: GangId,
  body: Body,
  gear: Gear,
): Record<PartName, HTMLCanvasElement> {
  if (!gear.attack && !gear.defense && !gear.speed) return body.parts;
  const key = `${gang}:${gear.attack}:${gear.defense}:${gear.speed}`;
  const cached = dressed.get(key);
  if (cached) return cached;
  const parts = {} as Record<PartName, HTMLCanvasElement>;
  for (const name of PART_ORDER) {
    parts[name] = dressPart(gang, body, gear, name);
  }
  dressed.set(key, parts);
  return parts;
}

function hexRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function dressPart(
  gang: GangId,
  body: Body,
  gear: Gear,
  name: PartName,
): HTMLCanvasElement {
  const { w, h } = body;
  const source = body.parts[name];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source;
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, w, h);
  const px = image.data;
  const style = GANG_STYLE[gang];
  const gangColor = hexRgb(style.main);
  const gangLight = hexRgb(style.light);

  // Medidas do corpo (fração da altura, as mesmas das quatro artes).
  const centerX = body.pivots.torso.x;
  const hipY = body.pivots.legL.y;
  const jacketTop = h * 0.19;
  const jacketBottom = hipY + h * 0.035;
  const isArm = name === "armL" || name === "armR";
  const isLeg = name === "legL" || name === "legR";
  const pivot = body.pivots[name];
  const hand = isArm ? body.hands[name] : pivot;
  const armLength = Math.hypot(hand.x - pivot.x, hand.y - pivot.y);
  // Onde termina o pé desta perna: a linha mais baixa com tinta.
  let footBottom = 0;
  if (isLeg) {
    for (let i = 3; i < px.length; i += 4) {
      if (px[i]! > 128) footBottom = Math.floor((i - 3) / 4 / w);
    }
  }
  const footTop = footBottom - h * 0.075;

  /** Pinta o pixel com a cor, mantendo a luz da pintura original. */
  const paint = (i: number, color: Rgb, min = 0.42, range = 0.95): void => {
    const lum = (0.3 * px[i]! + 0.59 * px[i + 1]! + 0.11 * px[i + 2]!) / 255;
    const f = min + range * lum;
    px[i] = Math.min(255, color[0] * f);
    px[i + 1] = Math.min(255, color[1] * f);
    px[i + 2] = Math.min(255, color[2] * f);
  };

  const jacket = gear.defense >= 2 ? LEATHER : DENIM;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3]! < 30) continue;

      if (name === "torso" && gear.defense > 0) {
        // Jaqueta aberta na frente (decote em V), mostrando a roupa da gangue.
        if (y >= jacketTop && y <= jacketBottom) {
          const open = h * 0.028 + Math.max(0, h * 0.32 - y) * 0.45;
          const dx = Math.abs(x - centerX);
          if (gear.defense >= 3 && y >= h * 0.235 && y <= hipY) {
            // Colete por cima: fecha a frente, com zíper e dois bolsos.
            if (dx < h * 0.006) paint(i, [30, 30, 30], 0.6, 0.4);
            else {
              const pocket =
                y > h * 0.33 &&
                y < h * 0.385 &&
                dx > h * 0.02 &&
                dx < h * 0.065;
              paint(i, VEST, pocket ? 0.3 : 0.45, pocket ? 0.6 : 0.85);
            }
            continue;
          }
          if (dx > open + h * 0.008) paint(i, jacket);
          else if (dx > open) paint(i, jacket, 0.2, 0.5); // borda da lapela
        }
        continue;
      }

      if (isLeg) {
        if (gear.defense > 0 && y <= jacketBottom) {
          paint(i, jacket);
          continue;
        }
        if (gear.speed > 0 && y >= footTop) {
          const u = (y - footTop) / (footBottom - footTop || 1);
          if (u > 0.82) paint(i, SOLE, 0.8, 0.3);
          else if (gear.speed >= 2) {
            // Tênis de corrida: na cor da gangue, com faixa branca.
            if (u > 0.42 && u < 0.6) paint(i, WHITE, 0.75, 0.35);
            else paint(i, gangLight, 0.5, 0.75);
          } else if (u > 0.42 && u < 0.6) paint(i, gangColor, 0.55, 0.6);
          else paint(i, WHITE, 0.72, 0.4);
        }
        continue;
      }

      if (isArm) {
        const d = Math.hypot(x - pivot.x, y - pivot.y);
        const toHand = Math.hypot(x - hand.x, y - hand.y);
        if (gear.attack > 0 && toHand < h * 0.075) {
          paint(i, GLOVE);
          continue;
        }
        // Manga até o punho; a jaqueta (não o colete) tem manga.
        if (gear.defense > 0 && d < armLength - h * 0.085) {
          const cuff = d > armLength - h * 0.11;
          paint(i, jacket, cuff ? 0.25 : 0.42, cuff ? 0.6 : 0.95);
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);

  if (isArm && gear.attack > 0) {
    const dir = {
      x: (hand.x - pivot.x) / (armLength || 1),
      y: (hand.y - pivot.y) / (armLength || 1),
    };
    // A mão da arte é fina: a luva fecha um punho de couro em volta dela,
    // para aparecer mesmo de longe.
    drawGlove(ctx, hand, dir, h);
    // Soco inglês: um anel de metal atravessado nos dedos; com espinhos no
    // último nível.
    if (gear.attack >= 2) drawKnuckles(ctx, hand, dir, h, gear.attack >= 3);
  }
  return canvas;
}

function drawGlove(
  ctx: CanvasRenderingContext2D,
  hand: Point,
  dir: Point,
  h: number,
): void {
  const at = { x: hand.x - dir.x * h * 0.028, y: hand.y - dir.y * h * 0.028 };
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(Math.atan2(dir.y, dir.x));
  ctx.fillStyle = GLOVE_COLOR;
  ctx.strokeStyle = "#15171c";
  ctx.lineWidth = h * 0.008;
  ctx.beginPath();
  ctx.ellipse(0, 0, h * 0.034, h * 0.03, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Punho da luva, mais escuro, e um brilho no couro.
  ctx.fillStyle = "#5e3415";
  ctx.fillRect(-h * 0.04, -h * 0.022, h * 0.014, h * 0.044);
  ctx.fillStyle = "rgba(255,220,180,0.35)";
  ctx.beginPath();
  ctx.ellipse(h * 0.008, -h * 0.012, h * 0.012, h * 0.006, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawKnuckles(
  ctx: CanvasRenderingContext2D,
  hand: Point,
  dir: Point,
  h: number,
  spikes: boolean,
): void {
  const at = { x: hand.x - dir.x * h * 0.03, y: hand.y - dir.y * h * 0.03 };
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(Math.atan2(dir.y, dir.x));
  const across = h * 0.045;
  const thick = h * 0.016;
  if (spikes) {
    ctx.fillStyle = "#d9dde3";
    ctx.strokeStyle = "#15171c";
    ctx.lineWidth = h * 0.005;
    for (const s of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(thick * 0.4, s * across * 0.7 - h * 0.007);
      ctx.lineTo(thick * 0.4 + h * 0.03, s * across * 0.7);
      ctx.lineTo(thick * 0.4, s * across * 0.7 + h * 0.007);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  const gradient = ctx.createLinearGradient(0, -across, 0, across);
  gradient.addColorStop(0, "#f2f4f7");
  gradient.addColorStop(0.5, "#9aa1ab");
  gradient.addColorStop(1, "#e2e6ea");
  ctx.fillStyle = gradient;
  ctx.strokeStyle = "#15171c";
  ctx.lineWidth = h * 0.006;
  ctx.beginPath();
  ctx.roundRect(-thick / 2, -across, thick, across * 2, thick * 0.4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
