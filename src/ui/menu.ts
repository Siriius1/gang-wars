// Telas em HTML por cima do canvas: menu inicial, pausa e fim de partida.
// HTML, e não desenho no canvas, porque botões, texto, foco e teclado já vêm
// prontos e acessíveis. O canvas fica só para o jogo.
// Os textos entram com textContent (nunca innerHTML), então nada vira código.

import {
  CLASS_IDS,
  DEFAULT_CONFIG,
  DIFFICULTIES,
  GANG_IDS,
} from "../sim/config";
import type { ClassId, GangId, World } from "../sim/types";
import { blackoutConfig } from "../sim/vision";
import { strengthChart } from "./chart";
import type { MatchHistory } from "./history";
import { STRINGS, formatTime, type Lang, type Strings } from "./i18n";
import { GANG_STYLE } from "./palette";
import type { Prefs } from "./settings";
import { crestUrl, type CrestColor } from "./emblems";
import logoUrl from "./assets/logo.svg";
import titleUrl from "./assets/title.webp";
import { LOOK_IDS, lookUnlocked, wear, type NewLook, type Worn } from "./looks";
import { portrait } from "./portrait";
import { GOALS, TROPHY_IDS, type Records, type TrophyId } from "./records";
import { medal, trophyBoard } from "./trophies";
import { lookBoard } from "./wardrobe";

export type MenuHandlers = {
  onChange(prefs: Prefs): void;
  onPlay(): void;
  onWatch(): void;
  onLearn(): void;
  /** Abrir a sala para jogar com um amigo. */
  onOnline(): void;
  records(): Records;
};

export type EndInfo = {
  /** victory: o jogador venceu; defeat: foi eliminado; result: só assistiu. */
  kind: "victory" | "defeat" | "result";
  winner: GangId | null;
  /** A gangue do jogador, para marcar "(você)" na tabela. */
  player: GangId | null;
  classes: World["classes"];
  seconds: number;
  /** Do primeiro ao último lugar. */
  ranking: GangId[];
  born: Record<GangId, number>;
  lost: Record<GangId, number>;
  history: MatchHistory;
  /** Contra um amigo: o botão principal volta para a sala. */
  online: boolean;
  /** A partida continua e dá para seguir assistindo. */
  canKeepWatching: boolean;
  /** Conquistas que saíram nesta partida. */
  trophies: readonly TrophyId[];
  /** O visual que o vencedor usou, para o pódio. */
  winnerLook: Worn;
  /** Visuais que ela liberou. */
  looks: readonly NewLook[];
};

export type EndHandlers = {
  onKeepWatching(): void;
  onPlayAgain(): void;
  onMenu(): void;
};

export type Screens = {
  showMenu(prefs: Prefs, handlers: MenuHandlers): void;
  /** `online`: com outra pessoa jogando, a partida segue atrás da tela. */
  showPause(
    text: Strings,
    online: boolean,
    onResume: () => void,
    onQuit: () => void,
  ): void;
  /** Uma tela pronta, com a arte de fundo do menu. */
  showPanel(panel: HTMLElement, focus?: HTMLElement): void;
  showEnd(info: EndInfo, text: Strings, handlers: EndHandlers): void;
  /** O fim do tutorial. */
  showLearned(
    gang: GangId,
    text: Strings,
    onPlay: () => void,
    onMenu: () => void,
  ): void;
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

      /** Um quadro por cima do menu, com o botão de voltar. */
      const openBoard = (now: Prefs, title: string, body: Node[]): void => {
        const close = button(text.close, "primary", () => {
          screens.showMenu(now, handlers);
        });
        const over = screen(
          el("div", "panel trophies", "", [
            el("h2", "", title),
            ...body,
            el("div", "actions", "", [close]),
          ]),
        );
        over.classList.add("title-screen", "board-screen");
        over.style.setProperty("--art", `url("${titleUrl}")`);
        show(over, close);
      };
      /** O armário. Trocar de classe aqui troca também a do menu. */
      const openCloset = (now: Prefs): void => {
        const pick = (next: Partial<Prefs>): void => {
          const updated = { ...now, ...next };
          handlers.onChange(updated);
          openCloset(updated);
        };
        openBoard(now, text.looksTitle, [
          segmented(
            text.colClass,
            CLASS_IDS.map((cls) => ({
              label: text.classes[cls],
              active: cls === now.cls,
              pick: () => pick({ cls }),
            })),
          ),
          lookBoard(
            now.cls,
            handlers.records().totals,
            now.looks,
            text,
            (look) => pick({ looks: { ...now.looks, [now.cls]: look } }),
          ),
        ]);
      };

      const gangs = el("div", "gangs");
      for (const cls of CLASS_IDS) {
        const mine = cls === prefs.cls;
        const card = el("button", "gang-card");
        card.type = "button";
        card.setAttribute("aria-pressed", String(mine));
        card.append(
          classFigure(cls),
          el("div", "gang-side", "", [
            el("strong", "", text.classes[cls]),
            stats(cls, text, prefs),
          ]),
          el("span", "gang-info", text.classInfo[cls]),
        );
        card.addEventListener("click", () => change({ cls }));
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
      const mode = segmented(
        text.mode,
        [false, true].map((blackout) => ({
          label: blackout ? text.modeBlackout : text.modeNormal,
          active: blackout === prefs.blackout,
          pick: () => change({ blackout }),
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
      const online = button(text.playOnline, "primary", handlers.onOnline);
      const watch = button(text.watch, "secondary", handlers.onWatch);

      const title = el("h1", "title");
      const logo = el("img", "");
      logo.src = logoUrl;
      logo.alt = "Gang Wars";
      title.append(logo);

      const panel = el("div", "menu");
      panel.append(
        title,
        el("p", "tagline", text.tagline),
        gangs,
        el("p", "color-note", text.colorNote),
        ...(prefs.blackout ? [el("p", "mode-info", text.blackoutInfo)] : []),
        el("div", "menu-bar", "", [
          el("div", "menu-side", "", [mode, difficulty, language]),
          el("div", "actions", "", [watch, play, online]),
        ]),
      );
      // No canto, para não brigar com o Jogar: abre o quadro por cima.
      const { trophies } = handlers.records();
      const shelf = button(
        `${text.trophiesTitle} ${trophies.length}/${TROPHY_IDS.length}`,
        "secondary",
        () => {
          openBoard(prefs, text.trophiesTitle, [
            trophyBoard(handlers.records(), text),
          ]);
        },
      );
      shelf.classList.add("trophy-button");
      shelf.prepend(medal("firstWin"));

      const { totals } = handlers.records();
      const owned = CLASS_IDS.flatMap((cls) =>
        LOOK_IDS.filter((l) => l !== "none" && lookUnlocked(totals, cls, l)),
      ).length;
      const closet = button(
        `${text.looksTitle} ${owned}/${CLASS_IDS.length * (LOOK_IDS.length - 1)}`,
        "secondary",
        () => openCloset(prefs),
      );
      closet.classList.add("trophy-button");
      const crest = el("img", "gang-card-logo");
      crest.src = crestUrl(prefs.cls, "gold");
      crest.alt = "";
      closet.prepend(crest);

      // Quem nunca jogou vê o convite aceso; depois, vira um botão comum.
      const learn = button(
        prefs.taught ? text.learn : text.learnFirst,
        "secondary",
        handlers.onLearn,
      );
      learn.classList.add("learn-button");
      if (!prefs.taught) learn.classList.add("inviting");

      const page = el("div", "screen title-screen", "", [
        panel,
        el("div", "corner", "", [shelf, closet, learn]),
      ]);
      page.style.setProperty("--art", `url("${titleUrl}")`);
      show(page, play);
    },

    showPanel(panel, focus) {
      const page = screen(panel);
      page.classList.add("title-screen", "board-screen");
      page.style.setProperty("--art", `url("${titleUrl}")`);
      show(page, focus);
    },

    showPause(text, online, onResume, onQuit) {
      const resume = button(text.resume, "primary", onResume);
      const panel = el("div", "panel small");
      panel.append(
        el("h2", "", online ? text.menu : text.paused),
        ...(online ? [el("p", "detail", text.onlineNoPause)] : []),
        el("div", "actions", "", [
          resume,
          button(online ? text.onlineRoom : text.quit, "secondary", onQuit),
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
      const panel = el("div", `panel small end wide ${info.kind}`);
      if (info.winner) {
        // Os vencedores comemorando no topo da tela.
        const winner = info.winner;
        panel.style.setProperty("--gang", GANG_STYLE[winner].main);
        panel.append(
          el(
            "div",
            "podium",
            "",
            [96, 132, 96].map((h) =>
              portrait(winner, "cheer", h * 0.95, h, info.winnerLook),
            ),
          ),
        );
      }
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
        const cls = info.classes[gang];
        const crest = el("img", "");
        crest.src = crestUrl(cls, gang);
        crest.alt = "";
        name.append(
          crest,
          text.gangs[gang] + (gang === info.player ? ` (${text.you})` : ""),
          el("small", "", text.classes[cls]),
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
      // Lado a lado em tela larga, para o painel não ficar mais alto.
      panel.append(
        el("div", "end-facts", "", [
          table,
          strengthChart(info.history, info.player, info.classes, text),
        ]),
      );
      // Medalhas e visuais na mesma fileira, para o painel caber na tela.
      if (info.trophies.length || info.looks.length) {
        const row = el("div", "earned");
        for (const [i, id] of info.trophies.entries()) {
          const badge = medal(id);
          badge.style.animationDelay = `${0.35 + i * 0.22}s`;
          const { name, how } = text.trophies[id];
          // O balão com o que foi feito; com tabIndex, abre também pelo teclado.
          const tip = el("span", "medal-tip", how(GOALS));
          tip.setAttribute("role", "tooltip");
          tip.id = `medal-tip-${id}`;
          const figure = el("figure", "", "", [
            badge,
            el("figcaption", "", name),
            tip,
          ]);
          figure.tabIndex = 0;
          figure.setAttribute("aria-describedby", tip.id);
          row.append(figure);
        }
        for (const { cls, look } of info.looks)
          row.append(
            el("figure", "new-look", "", [
              portrait(
                info.player ?? "any",
                "idle",
                104,
                84,
                wear(cls, look),
                true,
              ),
              el("figcaption", "", "", [
                el("span", "toast-kicker", text.lookUnlocked),
                new Text(text.lookNames[cls][look]),
              ]),
            ]),
          );
        panel.append(row);
      }

      const again = button(
        info.online ? text.onlineRoom : text.playAgain,
        "primary",
        handlers.onPlayAgain,
      );
      const actions = el("div", "actions");
      if (info.canKeepWatching)
        actions.append(
          button(text.keepWatching, "secondary", handlers.onKeepWatching),
        );
      actions.append(again, button(text.menu, "secondary", handlers.onMenu));
      panel.append(actions);
      show(screen(panel), again);
    },

    showLearned(gang, text, onPlay, onMenu) {
      const play = button(text.learnedPlay, "primary", onPlay);
      const panel = el("div", "panel small end victory");
      panel.style.setProperty("--gang", GANG_STYLE[gang].main);
      panel.append(
        el(
          "div",
          "podium",
          "",
          [96, 132, 96].map((h) => portrait(gang, "cheer", h * 0.95, h)),
        ),
        el("h2", "", text.learnedTitle),
        ...text.learnedTips.map((tip) => el("p", "tip", tip)),
        el("div", "actions", "", [
          play,
          button(text.menu, "secondary", onMenu),
        ]),
      );
      show(screen(panel), play);
    },

    hide() {
      root.replaceChildren();
    },

    visible: () => root.childElementCount > 0,
  };
  return screens;
}

// ----------------------------------------------------------- pedaços

export function el<K extends keyof HTMLElementTagNameMap>(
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

export function button(
  label: string,
  kind: "primary" | "secondary",
  onClick: () => void,
): HTMLButtonElement {
  const b = el("button", kind, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

export function segmented(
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

/** Segundos que uma cor leva até o próximo cartão; a volta (4) está no CSS. */
const WAVE_STEP = 1.6;

/**
 * O brasão da classe, com as quatro cores passando de um cartão para o outro:
 * qual delas será, só o sorteio diz. O desenho da onda está no style.css; aqui
 * sai o atraso de cada cor. Ele conta pelo relógio da página, para a onda não
 * recomeçar quando um clique redesenha o menu.
 */
export function classFigure(cls: ClassId): HTMLElement {
  const crest = (color: CrestColor): HTMLImageElement => {
    const img = el("img", "");
    img.src = crestUrl(cls, color);
    img.alt = "";
    return img;
  };
  const place = CLASS_IDS.indexOf(cls);
  const loop = WAVE_STEP * GANG_IDS.length;
  const now = (performance.now() / 1000) % loop;
  const tints = GANG_IDS.map((gang, i) => {
    const img = crest(gang);
    img.className = "crest-tint";
    img.style.setProperty("--gang", GANG_STYLE[gang].main);
    const wave = (place + i) * WAVE_STEP - now - 2 * loop;
    img.style.setProperty("--wave", `${wave.toFixed(3)}s`);
    return img;
  });
  return el("span", "class-figure", "", [crest("gold"), ...tints]);
}

/** Barras de nascer, vida e soco, em relação à melhor classe em cada uma. */
function stats(cls: ClassId, text: Strings, prefs: Prefs): HTMLElement {
  // Às escuras, os números são outros: o cartão mostra os da partida.
  const { classes } = prefs.blackout ? blackoutConfig() : DEFAULT_CONFIG;
  const all = CLASS_IDS.map((c) => classes[c]);
  const mine = classes[cls];
  const fastest = Math.min(...all.map((g) => g.spawnInterval));
  const rows: [string, number, string][] = [
    [
      text.statSpawn,
      fastest / mine.spawnInterval,
      `${mine.spawnInterval.toLocaleString(prefs.lang === "pt" ? "pt-BR" : "en-US")} s`,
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
