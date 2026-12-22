// Logos das gangues e imagens dos itens da loja. São SVGs feitos à mão para o
// jogo (src/ui/assets): vetor fica nítido em qualquer tamanho, do placar ao
// telhado da base, e pesa pouco.

import type { UpgradeId } from "../sim/config";
import type { GangId } from "../sim/types";
import grayLogo from "./assets/logos/gray.svg";
import greenLogo from "./assets/logos/green.svg";
import purpleLogo from "./assets/logos/purple.svg";
import redLogo from "./assets/logos/red.svg";
import attack1 from "./assets/items/attack-1.svg";
import attack2 from "./assets/items/attack-2.svg";
import attack3 from "./assets/items/attack-3.svg";
import defense1 from "./assets/items/defense-1.svg";
import defense2 from "./assets/items/defense-2.svg";
import defense3 from "./assets/items/defense-3.svg";
import firstAid1 from "./assets/items/firstAid-1.svg";
import recruit1 from "./assets/items/recruit-1.svg";
import speed1 from "./assets/items/speed-1.svg";
import speed2 from "./assets/items/speed-2.svg";
import wall1 from "./assets/items/wall-1.svg";
import watchmen1 from "./assets/items/watchmen-1.svg";

export const LOGO_URL: Record<GangId, string> = {
  green: greenLogo,
  gray: grayLogo,
  purple: purpleLogo,
  red: redLogo,
};

/** Uma imagem por nível: cada nível é um item diferente (luva, soco inglês…). */
const ITEM_URLS: Record<UpgradeId, string[]> = {
  attack: [attack1, attack2, attack3],
  defense: [defense1, defense2, defense3],
  speed: [speed1, speed2],
  recruit: [recruit1],
  wall: [wall1],
  watchmen: [watchmen1],
  firstAid: [firstAid1],
};

/** Imagem do item de um nível (1 = primeiro); fora da lista, a do último. */
export function itemUrl(id: UpgradeId, level: number): string {
  const urls = ITEM_URLS[id];
  const index = Math.min(Math.max(level, 1), urls.length) - 1;
  return urls[index] ?? urls[0] ?? "";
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
