import { CLASS_IDS, GANG_IDS } from "../sim/config";
import type { ClassId, GangId } from "../sim/types";
import sheetUrl from "./assets/city/graffiti.webp";
import { bitmapNow, loadBitmap } from "./bitmap";

// Os murais que cada gangue pintou no asfalto dos cruzamentos perto de casa:
// de longe, dá para saber de quem é o pedaço só olhando para o chão. Entram no
// cache do chão junto com a rua, então não custam nada por quadro.

export type Mural = {
  gang: GangId;
  cls: ClassId;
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
  bases: readonly { gang: GangId; cls: ClassId; x: number; y: number }[],
  center: number,
): Mural[] {
  const murals: Mural[] = [];
  crossings.forEach((c, i) => {
    const x = (c.left + c.right) / 2;
    const y = (c.top + c.bottom) / 2;
    // Os quatro da praça central já têm as faixas de pedestre em X.
    if (Math.max(Math.abs(x - center), Math.abs(y - center)) < SQUARE) return;
    const near = bases
      .map((b) => ({ ...b, away: Math.hypot(b.x - x, b.y - y) }))
      .sort((a, b) => a.away - b.away);
    const [first, second] = near;
    if (!first || !second || first.away > second.away * 0.8) return;
    if (pseudo(i + 3) > SHARE) return;
    murals.push({
      gang: first.gang,
      cls: first.cls,
      x,
      y,
      size: Math.min(c.right - c.left, c.bottom - c.top) * 0.86,
      angle: (pseudo(i + 40) - 0.5) * 0.5,
    });
  });
  return murals;
}

/** Abre a folha dos murais, para o mapa já sair com eles. */
export function loadMurals(): Promise<unknown> {
  return loadBitmap(sheetUrl);
}

/** Desenha um mural já gasto pelos carros: a tinta não cobre tudo. */
export function drawMural(ctx: CanvasRenderingContext2D, m: Mural): void {
  const sheet = bitmapNow(sheetUrl);
  if (!sheet) return;
  // Uma linha por classe, uma coluna por cor.
  const cell = sheet.width / 4;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.angle);
  // Marca o bairro sem parecer gente: a cidade ainda é acalmada por cima.
  ctx.globalAlpha = 0.5;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    sheet,
    GANG_IDS.indexOf(m.gang) * cell,
    CLASS_IDS.indexOf(m.cls) * cell,
    cell,
    cell,
    -m.size / 2,
    -m.size / 2,
    m.size,
    m.size,
  );
  ctx.restore();
}
