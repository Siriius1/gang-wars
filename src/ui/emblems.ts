// Logos das gangues (SVGs feitos à mão para o jogo: vetor fica nítido em
// qualquer tamanho, do placar ao telhado da base) e a folha com os ícones
// pintados dos itens da loja.

import type { UpgradeId } from "../sim/config";
import type { GangId } from "../sim/types";
import grayLogo from "./assets/logos/gray.svg";
import greenLogo from "./assets/logos/green.svg";
import purpleLogo from "./assets/logos/purple.svg";
import redLogo from "./assets/logos/red.svg";
import itemsUrl from "./assets/shop/items.webp";

export const LOGO_URL: Record<GangId, string> = {
  green: greenLogo,
  gray: grayLogo,
  purple: purpleLogo,
  red: redLogo,
};

/** Lugar de cada item na folha de ícones (4 por linha), um por nível. */
const ITEM_CELLS: Record<UpgradeId, number[]> = {
  attack: [0, 1, 2],
  defense: [3, 4, 5],
  speed: [6, 7],
  recruit: [8],
  wall: [9],
  watchmen: [10],
  firstAid: [11],
};

export const ITEMS_URL = itemsUrl;

/** background-position do ícone de um nível (1 = primeiro) na folha. */
export function itemPosition(id: UpgradeId, level: number): string {
  const cells = ITEM_CELLS[id];
  const cell = cells[Math.min(Math.max(level, 1), cells.length) - 1] ?? 0;
  return `${((cell % 4) / 3) * 100}% ${(Math.floor(cell / 4) / 2) * 100}%`;
}

const logoImages = new Map<GangId, HTMLImageElement>();

/**
 * O logo como imagem para desenhar no canvas, ou null enquanto carrega.
 * Quem desenha tenta de novo no quadro seguinte.
 */
export function logoImage(gang: GangId): HTMLImageElement | null {
  let img = logoImages.get(gang);
  if (!img) {
    img = new Image();
    img.src = LOGO_URL[gang];
    logoImages.set(gang, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
