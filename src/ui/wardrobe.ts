import type { ClassId } from "../sim/types";
import type { Strings } from "./i18n";
import {
  LOOK_GOALS,
  LOOK_IDS,
  lookProgress,
  lookUnlocked,
  wornLook,
  wear,
  type LookChoices,
  type LookId,
} from "./looks";
import { portrait } from "./portrait";
import type { Totals } from "./records";

// O armário: os visuais de uma classe lado a lado, vestidos no boneco.
// Os que faltam aparecem também, apagados e com a conta de quanto falta: é
// vendo o prêmio que dá vontade de ir atrás. As regras estão no looks.ts.

function node(tag: string, className: string, content = ""): HTMLElement {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = content;
  return made;
}

export function lookBoard(
  cls: ClassId,
  totals: Totals,
  looks: LookChoices,
  strings: Strings,
  onPick: (look: LookId) => void,
): HTMLElement {
  const board = node("div", "looks");
  const worn = wornLook(totals, looks, cls);
  for (const look of LOOK_IDS) {
    const open = lookUnlocked(totals, cls, look);
    const card = document.createElement("button");
    card.type = "button";
    card.className = `look-card ${look}${open ? "" : " locked"}`;
    card.disabled = !open;
    card.setAttribute("aria-pressed", String(look === worn));
    card.append(
      portrait("any", "idle", 190, 170, wear(cls, look), true),
      node("strong", "", strings.lookNames[cls][look]),
    );
    if (look === "none") card.append(node("span", "", strings.lookPlain));
    else {
      const { done, goal } = lookProgress(totals, cls, look);
      const how = strings.lookHow[look](LOOK_GOALS[look], strings.classes[cls]);
      card.append(node("span", "", how));
      if (!open) {
        const bar = node("span", "look-bar");
        const fill = node("span", "fill");
        fill.style.width = `${(done / goal) * 100}%`;
        bar.append(fill);
        card.append(bar);
      }
      if (!open) card.append(node("span", "look-count", `${done}/${goal}`));
    }
    if (open)
      card.append(
        node(
          "span",
          "look-state",
          look === worn ? strings.lookWearing : strings.lookWear,
        ),
      );
    card.addEventListener("click", () => onPick(look));
    board.append(card);
  }
  return board;
}
