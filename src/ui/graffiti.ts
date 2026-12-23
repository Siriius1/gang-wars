import { GANG_IDS } from "../sim/config";
import type { GangId } from "../sim/types";
import sheetUrl from "./assets/city/graffiti.webp";

// Os murais que cada gangue pintou no asfalto dos cruzamentos perto de casa:
// de longe, dá para saber de quem é o pedaço só olhando para o chão. Entram no
// cache do chão junto com a rua, então não custam nada por quadro.

export type Mural = {
  gang: GangId;
  x: number;
  y: number;
  size: number;
  angle: number;
};

type Box = { left: number; top: number; right: number; bottom: number };

const pseudo = (n: number): number => {
  const s = Math.sin(n * 91.17) * 43758.5453;
  return s - Math.floor(s);
};

/** Até onde vai a praça central, a partir do meio do mapa. */
const SQUARE = 900;
/** Parte dos cruzamentos de cada bairro que tem mural. */
const SHARE = 0.62;

/**
 * Um mural no meio de alguns cruzamentos, da gangue da base mais perto. Os que
 * ficam à mesma distância de duas bases são de ninguém e ficam limpos.
 */
export function placeMurals(
  crossings: readonly Box[],
  bases: readonly { gang: GangId; x: number; y: number }[],
  center: number,
): Mural[] {
  const murals: Mural[] = [];
  crossings.forEach((c, i) => {
    const x = (c.left + c.right) / 2;
    const y = (c.top + c.bottom) / 2;
    // Os quatro da praça central já têm as faixas de pedestre em X.
    if (Math.max(Math.abs(x - center), Math.abs(y - center)) < SQUARE) return;
    const near = bases
      .map((b) => ({ gang: b.gang, away: Math.hypot(b.x - x, b.y - y) }))
      .sort((a, b) => a.away - b.away);
    const [first, second] = near;
    if (!first || !second || first.away > second.away * 0.8) return;
    if (pseudo(i + 3) > SHARE) return;
    murals.push({
      gang: first.gang,
      x,
      y,
      size: Math.min(c.right - c.left, c.bottom - c.top) * 0.86,
      angle: (pseudo(i + 40) - 0.5) * 0.5,
    });
  });
  return murals;
}

let sheet: HTMLImageElement | null = null;

export function loadMurals(onReady: () => void): void {
  sheet ??= new Image();
  if (sheet.src && sheet.complete) {
    onReady();
    return;
  }
  sheet.addEventListener("load", onReady, { once: true });
  sheet.src = sheetUrl;
}

/** Desenha um mural já gasto pelos carros: a tinta não cobre tudo. */
export function drawMural(ctx: CanvasRenderingContext2D, m: Mural): void {
  if (!sheet?.complete || sheet.naturalWidth === 0) return;
  const cell = sheet.naturalWidth / 2;
  const i = GANG_IDS.indexOf(m.gang);
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.angle);
  ctx.globalAlpha = 0.84;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    sheet,
    (i % 2) * cell,
    Math.floor(i / 2) * cell,
    cell,
    cell,
    -m.size / 2,
    -m.size / 2,
    m.size,
    m.size,
  );
  ctx.restore();
}
