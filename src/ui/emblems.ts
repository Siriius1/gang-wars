// Os brasões: o bicho da classe pintado na cor da gangue, sobre o escudo. São
// 16 imagens prontas (4 classes em 4 cores), mais uma em ouro para cada classe,
// usada antes da partida, quando a cor ainda não foi sorteada. E a folha com os
// ícones pintados dos itens da loja.

import type { UpgradeId } from "../sim/config";
import type { ClassId, GangId, World } from "../sim/types";
import itemsUrl from "./assets/shop/items.webp";

const CRESTS = import.meta.glob<string>("./assets/emblems/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});

export type CrestColor = GangId | "gold";

export const crestUrl = (cls: ClassId, color: CrestColor): string =>
  CRESTS[`./assets/emblems/${cls}-${color}.webp`]!;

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

const images = new Map<string, HTMLImageElement>();

/**
 * O brasão como imagem para desenhar no canvas, ou null enquanto carrega.
 * Quem desenha tenta de novo no quadro seguinte.
 */
export function crestImage(
  cls: ClassId,
  color: CrestColor,
): HTMLImageElement | null {
  const url = crestUrl(cls, color);
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    images.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** O brasão de uma gangue nesta partida. */
export const gangCrest = (world: World, gang: GangId) =>
  crestImage(world.classes[gang], gang);
