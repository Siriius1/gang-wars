// A loja do jogador: um painel em HTML no canto da tela, aberto com o botão
// "Loja" ou com a tecla B. A partida não pausa enquanto ela está aberta.
// O painel é montado uma vez; a cada quadro, update() só troca textos e liga
// ou desliga botões. Remontar a cada moeda ganha trocaria o botão debaixo do
// mouse no meio de um clique, e o clique se perderia.
// Cada item é um cartão com a imagem do próximo nível à venda, o efeito, os
// níveis já comprados e uma barra de quanto falta para poder comprar.

import { UPGRADE_IDS, type UpgradeId } from "../sim/config";
import { nextOffer } from "../sim/economy";
import type { GangId, World } from "../sim/types";
import { ITEMS_URL, crestUrl, itemPosition } from "./emblems";
import { drawPose, movePose } from "./fighter";
import { gearOf } from "./gear";
import type { Worn } from "./looks";
import type { Strings } from "./i18n";
import { GANG_STYLE } from "./palette";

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

type Card = {
  root: HTMLElement;
  icon: HTMLElement;
  name: HTMLElement;
  effect: HTMLElement;
  pips: HTMLElement[];
  buy: HTMLButtonElement;
  price: HTMLElement;
  progress: HTMLElement;
};

/** Cria um elemento com classe e, se vier, texto. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A moeda desenhada em CSS (um círculo dourado). */
const coin = (): HTMLElement => el("span", "coin");

export function createShop(
  world: World,
  gang: GangId,
  look: Worn,
  text: Strings,
  /** Tenta comprar; false se não dá. */
  purchase: (id: UpgradeId) => boolean,
  onBuy: () => void,
): Shop {
  const root = el("div", "shop");
  const style = GANG_STYLE[gang];
  // As cores da gangue entram no CSS como variáveis: a loja veste a gangue.
  root.style.setProperty("--gang", style.main);
  root.style.setProperty("--gang-dark", style.dark);
  root.style.setProperty("--gang-light", style.light);

  const crest = crestUrl(world.classes[gang], gang);

  // Botão que abre e fecha: logo, "Loja", tecla e moedas.
  const toggle = el("button", "shop-toggle");
  toggle.type = "button";
  const toggleLogo = el("img", "shop-toggle-logo");
  toggleLogo.src = crest;
  toggleLogo.alt = "";
  const toggleCoins = el("strong", "shop-toggle-coins");
  toggle.append(
    toggleLogo,
    el("span", "shop-toggle-label", text.shop),
    el("kbd", "", "B"),
    coin(),
    toggleCoins,
  );

  const panel = el("div", "shop-panel");
  panel.hidden = true;

  // Cabeçalho: logo grande, título e a carteira.
  const header = el("header", "shop-header");
  const logo = el("img", "shop-logo");
  logo.src = crest;
  logo.alt = "";
  const titles = el("div", "shop-titles");
  titles.append(el("h2", "", text.shop), el("p", "", text.shopSubtitle));
  const wallet = el("div", "shop-wallet");
  const walletAmount = el("strong", "");
  wallet.append(coin(), walletAmount);
  header.append(logo, titles, wallet);
  panel.append(header);

  // O manequim: um boneco da gangue com o que já foi comprado. Com o mouse
  // num item, ele experimenta aquele nível.
  const stage = el("div", "shop-stage");
  const mannequin = el("canvas", "");
  const caption = el("span", "shop-caption");
  stage.append(mannequin, caption);
  panel.append(stage);
  let trying: UpgradeId | null = null;

  const body = el("div", "shop-body");
  panel.append(body);

  const cards = new Map<UpgradeId, Card>();
  for (const group of GROUPS) {
    body.append(el("h3", "", group.label(text)));
    for (const id of group.ids) {
      const card = el("div", "shop-card");
      const frame = el("div", "shop-icon");
      const icon = el("span", "shop-item");
      icon.style.backgroundImage = `url("${ITEMS_URL}")`;
      frame.append(icon);

      const info = el("div", "shop-info");
      const name = el("strong", "");
      const effect = el("span", "shop-effect");
      const levels = el("div", "shop-levels");
      const pips = world.config.shop[id].map(() => el("span", "pip"));
      levels.append(...pips);
      info.append(name, effect, levels);

      const buy = el("button", "shop-buy");
      buy.type = "button";
      const price = el("span", "");
      buy.append(coin(), price);
      buy.addEventListener("click", () => {
        if (!purchase(id)) return;
        onBuy();
        // Brilho rápido no cartão comprado. Tirar e pôr a classe de novo
        // (com uma leitura de layout no meio) reinicia a animação.
        card.classList.remove("bought");
        void card.offsetWidth;
        card.classList.add("bought");
        update();
      });

      const progress = el("div", "shop-progress");
      progress.append(el("span", ""));
      card.append(frame, info, buy, progress);
      card.addEventListener("mouseenter", () => (trying = id));
      card.addEventListener("mouseleave", () => {
        if (trying === id) trying = null;
      });
      body.append(card);
      cards.set(id, {
        root: card,
        icon,
        name,
        effect,
        pips,
        buy,
        price,
        progress,
      });
    }
  }
  panel.append(el("footer", "shop-footer", text.shopHint));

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

  /** O boneco do palco, em guarda e soltando um golpe de vez em quando. */
  function drawMannequin(): void {
    const width = 336;
    const height = 118;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    if (mannequin.width !== width * dpr) {
      mannequin.width = width * dpr;
      mannequin.height = height * dpr;
    }
    const ctx = mannequin.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const levels = { ...world.upgrades[gang] };
    const offer = trying && nextOffer(world, gang, trying);
    if (trying && offer) levels[trying] = offer.level;
    caption.textContent = trying
      ? (text.upgradeNames[trying][levels[trying] - 1] ?? "")
      : text.shopWearing;

    const time = performance.now() / 1000;
    const beat = (time % 2.6) / 0.5;
    const strike = Math.floor(time / 2.6) % 4;
    const pose =
      beat < 1
        ? movePose(`strike${strike as 0 | 1 | 2 | 3}`, beat)
        : movePose("guard", time / 0.8);
    drawPose(
      ctx,
      width / 2,
      height - 12,
      gang,
      gearOf(levels, look),
      pose,
      1,
      92,
      dpr,
    );
  }

  let lastToggle = "";
  function update(): void {
    const coins = Math.floor(world.coins[gang]);
    const out = world.finished || world.eliminated.includes(gang);
    const affordable =
      !out &&
      UPGRADE_IDS.some((id) => {
        const offer = nextOffer(world, gang, id);
        return offer !== null && coins >= offer.price;
      });
    // O botão fechado avisa (com um ponto pulsando) quando dá para comprar.
    const toggleState = `${coins}|${affordable}`;
    if (toggleState !== lastToggle) {
      lastToggle = toggleState;
      toggleCoins.textContent = String(coins);
      toggle.title = text.coins(coins);
      toggle.classList.toggle("can-buy", affordable);
    }
    if (!open) return;
    drawMannequin();

    // Só mexe no painel quando algo mudou (moedas ou níveis).
    const state = `${coins}|${UPGRADE_IDS.map((id) => world.upgrades[gang][id]).join()}|${out}`;
    if (state === shown) return;
    shown = state;
    walletAmount.textContent = String(coins);

    for (const [id, card] of cards) {
      const level = world.upgrades[gang][id];
      const levels = world.config.shop[id];
      const offer = nextOffer(world, gang, id);
      // Mostra o próximo nível à venda; no máximo, o último comprado.
      const showing = offer ?? { level, ...levels[levels.length - 1] };
      card.icon.style.backgroundPosition = itemPosition(id, showing.level);
      card.name.textContent = text.upgradeNames[id][showing.level - 1] ?? "";
      card.effect.textContent = text.upgradeEffect[id](showing.value ?? 0);
      card.pips.forEach((pip, i) => pip.classList.toggle("on", i < level));

      const cardState = !offer
        ? "maxed"
        : !out && coins >= offer.price
          ? "ready"
          : "short";
      card.root.dataset.state = cardState;
      card.buy.disabled = cardState !== "ready";
      card.price.textContent = offer ? String(offer.price) : text.maxed;
      const fill = offer ? Math.min(1, coins / offer.price) : 1;
      card.progress.style.setProperty("--fill", String(fill));
      card.buy.title =
        cardState === "short" && offer ? text.missing(offer.price - coins) : "";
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
