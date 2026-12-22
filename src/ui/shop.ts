// A loja do jogador: um painel em HTML no canto da tela, aberto com o botão
// "Loja" ou com a tecla B. A partida não pausa enquanto ela está aberta.
// O painel é montado uma vez; a cada quadro, update() só troca textos e liga
// ou desliga botões. Remontar a cada moeda ganha trocaria o botão debaixo do
// mouse no meio de um clique, e o clique se perderia.

import { UPGRADE_IDS, type UpgradeId } from "../sim/config";
import { buyUpgrade, nextOffer } from "../sim/economy";
import type { GangId, World } from "../sim/types";
import type { Strings } from "./i18n";

const GROUPS: { label: (t: Strings) => string; ids: UpgradeId[] }[] = [
  { label: (t) => t.groupAttack, ids: ["attack"] },
  { label: (t) => t.groupDefense, ids: ["defense", "speed"] },
  {
    label: (t) => t.groupBase,
    ids: ["recruit", "wall", "watchmen", "firstAid"],
  },
];

export type Shop = {
  /** Chamar a cada quadro: atualiza moedas, preços e botões. */
  update(): void;
  isOpen(): boolean;
  dispose(): void;
};

type Row = {
  name: HTMLElement;
  effect: HTMLElement;
  pips: HTMLElement;
  buy: HTMLButtonElement;
};

export function createShop(world: World, gang: GangId, text: Strings): Shop {
  const root = document.createElement("div");
  root.className = "shop";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "shop-toggle";

  const panel = document.createElement("div");
  panel.className = "shop-panel";
  panel.hidden = true;

  const title = document.createElement("h2");
  title.textContent = text.shop;
  panel.append(title);

  const rows = new Map<UpgradeId, Row>();
  for (const group of GROUPS) {
    const heading = document.createElement("h3");
    heading.textContent = group.label(text);
    panel.append(heading);
    for (const id of group.ids) {
      const row = document.createElement("div");
      row.className = "shop-row";
      const info = document.createElement("div");
      info.className = "shop-info";
      const name = document.createElement("strong");
      const effect = document.createElement("span");
      effect.className = "shop-effect";
      const pips = document.createElement("span");
      pips.className = "shop-pips";
      info.append(name, effect);
      const buy = document.createElement("button");
      buy.type = "button";
      buy.className = "shop-buy";
      buy.addEventListener("click", () => {
        buyUpgrade(world, gang, id);
        update();
      });
      row.append(pips, info, buy);
      panel.append(row);
      rows.set(id, { name, effect, pips, buy });
    }
  }
  root.append(toggle, panel);
  let shown = "";
  // Os botões não ficam com o foco: senão, um Espaço ou Enter depois
  // compraria de novo sem querer.
  root.addEventListener("mousedown", (e) => e.preventDefault());
  document.body.append(root);

  let open = false;
  const setOpen = (value: boolean): void => {
    open = value;
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    shown = "";
    update();
  };
  toggle.addEventListener("click", () => setOpen(!open));

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === "b") setOpen(!open);
    // Com a loja aberta, o Esc só fecha a loja. O preventDefault avisa o app
    // (que escuta depois, na window) para não pausar com esse Esc.
    if (e.key === "Escape" && open && !e.defaultPrevented) {
      setOpen(false);
      e.preventDefault();
    }
  };
  // No document, como o orderInput: roda antes do Esc da pausa, na window.
  document.addEventListener("keydown", onKeyDown);

  function update(): void {
    const coins = world.coins[gang];
    const label = `${text.shop} (B) · ${text.coins(Math.floor(coins))}`;
    if (toggle.textContent !== label) toggle.textContent = label;
    if (!open) return;

    // Só mexe no painel quando algo mudou (moedas ou níveis).
    const state = `${coins}|${UPGRADE_IDS.map((id) => world.upgrades[gang][id]).join()}|${world.finished}`;
    if (state === shown) return;
    shown = state;

    for (const [id, row] of rows) {
      const level = world.upgrades[gang][id];
      const levels = world.config.shop[id];
      const offer = nextOffer(world, gang, id);
      // Mostra o próximo nível à venda; no máximo, o último comprado.
      const showing = offer ?? { level, ...levels[levels.length - 1] };
      row.name.textContent = text.upgradeNames[id][showing.level - 1] ?? "";
      row.effect.textContent = text.upgradeEffect[id](showing.value ?? 0);
      row.pips.textContent = levels
        .map((_, i) => (i < level ? "●" : "○"))
        .join("");
      row.buy.textContent = offer ? String(offer.price) : text.maxed;
      row.buy.disabled =
        !offer ||
        coins < offer.price ||
        world.finished ||
        world.eliminated.includes(gang);
    }
  }
  update();

  return {
    update,
    isOpen: () => open,
    dispose() {
      document.removeEventListener("keydown", onKeyDown);
      root.remove();
    },
  };
}
