// A abertura da partida: a classe do jogador, a cor que saiu no sorteio e quem
// são os outros. Some sozinha e não segura a partida nem o mouse.

import { GANG_IDS } from "../sim/config";
import type { ClassId, GangId } from "../sim/types";
import { crestUrl } from "./emblems";
import type { Strings } from "./i18n";
import { GANG_STYLE } from "./palette";

const SHOW_MS = 5200;

function node(tag: string, className: string, text = ""): HTMLElement {
  const made = document.createElement(tag);
  if (className) made.className = className;
  made.textContent = text;
  return made;
}

/** `player` null: só assistindo, as quatro aparecem iguais. */
export function createIntro(
  classes: Record<GangId, ClassId>,
  player: GangId | null,
  friends: readonly GangId[],
  text: Strings,
): HTMLElement {
  const root = node("div", "intro");
  root.setAttribute("role", "status");
  const crest = (gang: GangId): HTMLImageElement => {
    const img = document.createElement("img");
    img.src = crestUrl(classes[gang], gang);
    img.alt = "";
    return img;
  };
  const tint = (el: HTMLElement, gang: GangId): HTMLElement => {
    el.style.setProperty("--gang", GANG_STYLE[gang].main);
    return el;
  };
  if (player) {
    const words = node("div", "intro-words");
    words.append(
      node("span", "intro-kicker", text.introYou),
      node("strong", "", text.classes[classes[player]]),
      node("span", "intro-color", text.introColor(text.gangs[player])),
    );
    const mine = tint(node("div", "intro-mine"), player);
    mine.append(crest(player), words);
    root.append(mine);
  } else root.append(node("span", "intro-kicker", text.introWatch));

  const row = node("div", "intro-rivals");
  for (const gang of GANG_IDS) {
    if (gang === player) continue;
    const rival = tint(node("div", "intro-rival"), gang);
    rival.append(crest(gang), node("strong", "", text.classes[classes[gang]]));
    if (player)
      rival.append(
        node(
          "span",
          "",
          friends.includes(gang) ? text.onlineFriend : text.onlineComputer,
        ),
      );
    row.append(rival);
  }
  root.append(row);
  document.body.append(root);
  window.setTimeout(() => root.remove(), SHOW_MS);
  return root;
}
