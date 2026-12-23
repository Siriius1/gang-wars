import { DIFFICULTIES, GANG_IDS } from "../sim/config";
import medalsUrl from "./assets/medals.webp";
import { formatTime, type Strings } from "./i18n";
import { GANG_STYLE } from "./palette";
import { GOALS, TROPHY_IDS, type Records, type TrophyId } from "./records";

// As medalhas na tela: o aviso que desliza quando uma sai, o quadro com todas
// e a fileira na tela de fim. As regras estão no records.ts.

/** Uma medalha, recortada da folha de 4 por 4. */
export function medal(id: TrophyId, locked = false): HTMLElement {
  const node = document.createElement("span");
  node.className = locked ? "medal locked" : "medal";
  const i = TROPHY_IDS.indexOf(id);
  node.style.backgroundImage = `url("${medalsUrl}")`;
  node.style.backgroundPosition = `${((i % 4) / 3) * 100}% ${(Math.floor(i / 4) / 3) * 100}%`;
  return node;
}

function text(tag: string, className: string, content: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = content;
  return node;
}

const TOAST_MS = 4600;

export type Toasts = {
  show(ids: readonly TrophyId[], text: Strings): void;
  /** Some com os avisos: a tela de fim mostra as medalhas ela mesma. */
  clear(): void;
};

/** Os avisos entram em fila: duas conquistas juntas não se cobrem. */
export function createToasts(onShow: () => void): Toasts {
  const root = document.createElement("div");
  root.className = "toasts";
  root.setAttribute("aria-live", "polite");
  document.body.append(root);
  const queue: { id: TrophyId; strings: Strings }[] = [];
  let busy = false;
  let timer = 0;

  const next = (): void => {
    const item = queue.shift();
    if (!item) {
      busy = false;
      return;
    }
    busy = true;
    const { name, how } = item.strings.trophies[item.id];
    const toast = document.createElement("div");
    toast.className = "toast";
    const words = document.createElement("div");
    words.append(
      text("span", "toast-kicker", item.strings.trophyUnlocked),
      text("strong", "", name),
      text("span", "toast-how", how(GOALS)),
    );
    toast.append(medal(item.id), words);
    root.replaceChildren(toast);
    onShow();
    timer = window.setTimeout(() => {
      toast.remove();
      next();
    }, TOAST_MS);
  };

  return {
    show(ids, strings) {
      for (const id of ids) queue.push({ id, strings });
      if (!busy) next();
    },
    clear() {
      window.clearTimeout(timer);
      queue.length = 0;
      busy = false;
      root.replaceChildren();
    },
  };
}

/** O quadro completo: recordes em cima, as 16 medalhas embaixo. */
export function trophyBoard(records: Records, strings: Strings): HTMLElement {
  const { totals, trophies } = records;
  const board = document.createElement("div");
  board.className = "trophy-board";

  const facts = document.createElement("div");
  facts.className = "facts";
  const fact = (label: string, value: string): void => {
    const box = document.createElement("div");
    box.className = "fact";
    box.append(text("strong", "", value), text("span", "", label));
    facts.append(box);
  };
  const wins = GANG_IDS.reduce((sum, g) => sum + totals.wins[g], 0);
  const losses = GANG_IDS.reduce((sum, g) => sum + totals.losses[g], 0);
  fact(strings.factWins, `${wins}/${wins + losses}`);
  fact(strings.factStreak, String(totals.bestStreak));
  fact(strings.factBestKnockouts, String(totals.bestKnockouts));
  fact(strings.factKnockouts, String(totals.knockouts));
  for (const level of DIFFICULTIES) {
    const best = totals.fastest[level];
    fact(
      strings.factFastest(strings.difficulties[level]),
      best === null ? "–" : formatTime(best),
    );
  }
  board.append(facts);

  const byGang = document.createElement("div");
  byGang.className = "gang-wins";
  for (const gang of GANG_IDS) {
    const chip = text(
      "span",
      "",
      `${strings.gangs[gang]} ${strings.winsShort(totals.wins[gang])}`,
    );
    chip.style.setProperty("--gang", GANG_STYLE[gang].main);
    byGang.append(chip);
  }
  board.append(byGang);

  const grid = document.createElement("ul");
  grid.className = "trophy-grid";
  for (const id of TROPHY_IDS) {
    const owned = trophies.includes(id);
    const { name, how } = strings.trophies[id];
    const item = document.createElement("li");
    item.className = owned ? "" : "locked";
    const words = document.createElement("div");
    words.append(text("strong", "", name), text("span", "", how(GOALS)));
    item.append(medal(id, !owned), words);
    grid.append(item);
  }
  board.append(grid);
  return board;
}
