// Telas em HTML por cima do canvas: menu inicial, pausa e fim de partida.
// HTML, e não desenho no canvas, porque botões, texto, foco e teclado já vêm
// prontos e acessíveis. O canvas fica só para o jogo.
// Os textos entram com textContent (nunca innerHTML), então nada vira código.

import { DEFAULT_CONFIG, DIFFICULTIES, GANG_IDS } from "../sim/config";
import type { GangId } from "../sim/types";
import { STRINGS, formatTime, type Lang, type Strings } from "./i18n";
import { GANG_STYLE } from "./palette";
import type { Prefs } from "./settings";
import { LOGO_URL } from "./emblems";
import { drawUnit, unitArt } from "./sprites";

export type MenuHandlers = {
  onChange(prefs: Prefs): void;
  onPlay(): void;
  onWatch(): void;
};

export type EndInfo = {
  /** victory: o jogador venceu; defeat: foi eliminado; result: só assistiu. */
  kind: "victory" | "defeat" | "result";
  winner: GangId | null;
  /** A gangue do jogador, para marcar "(você)" na tabela. */
  player: GangId | null;
  seconds: number;
  /** Do primeiro ao último lugar. */
  ranking: GangId[];
  born: Record<GangId, number>;
  lost: Record<GangId, number>;
  /** A partida continua e dá para seguir assistindo. */
  canKeepWatching: boolean;
};

export type EndHandlers = {
  onKeepWatching(): void;
  onPlayAgain(): void;
  onMenu(): void;
};

export type Screens = {
  showMenu(prefs: Prefs, handlers: MenuHandlers): void;
  showPause(text: Strings, onResume: () => void, onQuit: () => void): void;
  showEnd(info: EndInfo, text: Strings, handlers: EndHandlers): void;
  hide(): void;
  /** Se alguma tela está aberta. */
  visible(): boolean;
};

export function createScreens(root: HTMLElement): Screens {
  const show = (screen: HTMLElement, focus?: HTMLElement): void => {
    root.replaceChildren(screen);
    focus?.focus();
  };

  const screens: Screens = {
    showMenu(prefs, handlers) {
      const text = STRINGS[prefs.lang];
      // Cada mudança redesenha o menu inteiro: é pequeno, e assim a troca de
      // idioma vale na hora para todos os textos.
      const change = (next: Partial<Prefs>): void => {
        const updated = { ...prefs, ...next };
        handlers.onChange(updated);
        screens.showMenu(updated, handlers);
      };

      const gangs = el("div", "gangs");
      for (const gang of GANG_IDS) {
        const card = el("button", "gang-card");
        card.type = "button";
        card.setAttribute("aria-pressed", String(gang === prefs.gang));
        card.style.setProperty("--gang", GANG_STYLE[gang].main);
        const logo = el("img", "gang-card-logo");
        logo.src = LOGO_URL[gang];
        logo.alt = "";
        card.append(
          logo,
          portrait(gang),
          el("strong", "", text.gangs[gang]),
          el("span", "gang-info", text.gangInfo[gang]),
          stats(gang, text, prefs.lang),
        );
        card.addEventListener("click", () => change({ gang }));
        gangs.append(card);
      }

      const difficulty = segmented(
        text.difficulty,
        DIFFICULTIES.map((d) => ({
          label: text.difficulties[d],
          active: d === prefs.difficulty,
          pick: () => change({ difficulty: d }),
        })),
      );
      const language = segmented(
        text.language,
        (["pt", "en"] as Lang[]).map((lang) => ({
          label: lang === "pt" ? "Português" : "English",
          active: lang === prefs.lang,
          pick: () => change({ lang }),
        })),
      );

      const play = button(text.play, "primary", handlers.onPlay);
      const watch = button(text.watch, "secondary", handlers.onWatch);

      const panel = el("div", "panel menu");
      panel.append(
        el("h1", "", "Gang Wars"),
        el("p", "tagline", text.tagline),
        el("h2", "", text.chooseGang),
        gangs,
        el("div", "options", "", [difficulty, language]),
        el("div", "actions", "", [play, watch]),
      );
      show(screen(panel), play);
    },

    showPause(text, onResume, onQuit) {
      const resume = button(text.resume, "primary", onResume);
      const panel = el("div", "panel small");
      panel.append(
        el("h2", "", text.paused),
        el("div", "actions", "", [
          resume,
          button(text.quit, "secondary", onQuit),
        ]),
      );
      show(screen(panel), resume);
    },

    showEnd(info, text, handlers) {
      const title =
        info.kind === "victory"
          ? text.victory
          : info.kind === "defeat"
            ? text.defeat
            : info.winner
              ? text.wins(text.gangs[info.winner])
              : text.draw;
      const panel = el("div", `panel small end ${info.kind}`);
      panel.append(el("h2", "", title));
      if (info.kind === "defeat")
        panel.append(el("p", "detail", text.defeatDetail));
      else if (info.kind === "victory" && info.winner)
        panel.append(el("p", "detail", text.wins(text.gangs[info.winner])));
      panel.append(el("p", "detail", text.duration(formatTime(info.seconds))));

      const table = el("table", "ranking");
      const head = el("tr", "", "", [
        el("th", "", "#"),
        el("th", "", text.colGang),
        el("th", "num", text.colBorn),
        el("th", "num", text.colLost),
      ]);
      table.append(head);
      info.ranking.forEach((gang, i) => {
        const name = el("td", "gang-name");
        const dot = el("span", "dot");
        dot.style.background = GANG_STYLE[gang].main;
        name.append(
          dot,
          text.gangs[gang] + (gang === info.player ? ` (${text.you})` : ""),
        );
        table.append(
          el("tr", gang === info.player ? "mine" : "", "", [
            el("td", "", `${i + 1}º`),
            name,
            el("td", "num", String(info.born[gang])),
            el("td", "num", String(info.lost[gang])),
          ]),
        );
      });
      panel.append(table);

      const again = button(text.playAgain, "primary", handlers.onPlayAgain);
      const actions = el("div", "actions");
      if (info.canKeepWatching)
        actions.append(
          button(text.keepWatching, "secondary", handlers.onKeepWatching),
        );
      actions.append(again, button(text.menu, "secondary", handlers.onMenu));
      panel.append(actions);
      show(screen(panel), again);
    },

    hide() {
      root.replaceChildren();
    },

    visible: () => root.childElementCount > 0,
  };
  return screens;
}

// ----------------------------------------------------------- pedaços

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
  children: Node[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  node.append(...children);
  return node;
}

function screen(panel: HTMLElement): HTMLElement {
  return el("div", "screen", "", [panel]);
}

function button(
  label: string,
  kind: "primary" | "secondary",
  onClick: () => void,
): HTMLButtonElement {
  const b = el("button", kind, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function segmented(
  label: string,
  options: { label: string; active: boolean; pick: () => void }[],
): HTMLElement {
  const group = el("div", "segmented");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);
  for (const option of options) {
    const b = button(option.label, "secondary", option.pick);
    b.setAttribute("aria-pressed", String(option.active));
    group.append(b);
  }
  return el("div", "field", "", [el("span", "field-label", label), group]);
}

/** A arte da gangue; se não carregou, o boneco desenhado em código, maior. */
function portrait(gang: GangId): HTMLCanvasElement {
  const size = 64;
  const dpr = window.devicePixelRatio || 1;
  const canvas = el("canvas", "portrait");
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const art = unitArt(gang);
  if (art) {
    // A arte inteira, de pé: o cartão fica mais alto para caber.
    const tall = 104;
    canvas.height = tall * dpr;
    canvas.style.height = `${tall}px`;
    const w = (tall * art.naturalWidth) / art.naturalHeight;
    ctx.scale(dpr, dpr);
    ctx.drawImage(art, (size - w) / 2, 0, w, tall);
    return canvas;
  }
  ctx.scale(dpr * 2.6, dpr * 2.6);
  drawUnit(
    ctx,
    size / 2.6 / 2,
    size / 2.6 / 2 + 2,
    gang,
    { facing: 0.35, walked: 0, moving: false, punch: 0.6 },
    true,
    2.6,
  );
  return canvas;
}

/** Barras de nascer, vida e soco, em relação à melhor gangue em cada uma. */
function stats(gang: GangId, text: Strings, lang: Lang): HTMLElement {
  const all = GANG_IDS.map((g) => DEFAULT_CONFIG.gangs[g]);
  const mine = DEFAULT_CONFIG.gangs[gang];
  const fastest = Math.min(...all.map((g) => g.spawnInterval));
  const rows: [string, number, string][] = [
    [
      text.statSpawn,
      fastest / mine.spawnInterval,
      `${mine.spawnInterval.toLocaleString(lang === "pt" ? "pt-BR" : "en-US")} s`,
    ],
    [
      text.statHp,
      mine.hp / Math.max(...all.map((g) => g.hp)),
      String(Math.round(mine.hp)),
    ],
    [
      text.statPunch,
      mine.dps / Math.max(...all.map((g) => g.dps)),
      String(Math.round(mine.dps)),
    ],
  ];
  const list = el("div", "stats");
  for (const [label, ratio, value] of rows) {
    const fill = el("span", "fill");
    fill.style.width = `${Math.round(ratio * 100)}%`;
    list.append(
      el("span", "stat-label", label),
      el("span", "bar", "", [fill]),
      el("span", "stat-value", value),
    );
  }
  return list;
}
