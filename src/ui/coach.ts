// O treinador do tutorial: um cartão no meio de baixo com um boneco da
// gangue, o que fazer agora e as teclas se mexendo. Quais são as lições e
// quando cada uma está cumprida fica no lessons.ts.

import type { GangId } from "../sim/types";
import type { Strings } from "./i18n";
import { LESSON_IDS, type LessonId } from "./lessons";
import { GANG_STYLE } from "./palette";
import { portrait, type Mood } from "./portrait";

export type Coach = {
  /** Mostra a lição; praising troca o texto pelo elogio. */
  show(lesson: LessonId, praising: boolean): void;
  progress(value: number): void;
  /** A aula acabou: o cartão sai da frente da tela de fim. */
  hide(): void;
  dispose(): void;
};

/** As teclas e os gestos que aparecem em cada lição. */
const DEMO: Record<LessonId, () => Node[]> = {
  look: () => [keyCross()],
  zoom: () => [mouse("wheel")],
  select: () => [mouse("drag")],
  move: () => [mouse("right")],
  fight: () => [mouse("right")],
  charge: () => [key("F", "tap"), plus(), mouse("left")],
  shop: () => [key("B", "tap")],
  groups: () => [
    key("Ctrl", "tap"),
    plus(),
    key("1", "tap"),
    then(),
    key("1", "tap late"),
  ],
  minimap: () => [mouse("left")],
  arcade: () => [mouse("drag"), then(), mouse("right")],
  siege: () => [mouse("drag"), then(), mouse("right")],
};

export function createCoach(
  gang: GangId,
  text: Strings,
  handlers: { onSkip(): void; onQuit(): void },
): Coach {
  const root = el("section", "coach");
  root.setAttribute("aria-live", "polite");
  root.style.setProperty("--gang", GANG_STYLE[gang].main);

  const face = el("div", "coach-face");
  const demo = el("div", "coach-demo");
  const kicker = el("span", "coach-kicker");
  const title = el("strong", "coach-title");
  const body = el("p", "coach-body");
  const steps = el("div", "coach-steps");
  const dots = LESSON_IDS.map(() => {
    const dot = el("i", "");
    dot.append(el("b", ""));
    steps.append(dot);
    return dot;
  });
  const words = el("div", "coach-words");
  words.append(kicker, title, body);

  const skip = button(text.coach.skip, handlers.onSkip);
  const quit = button(text.coach.quit, handlers.onQuit);
  const buttons = el("div", "coach-buttons");
  buttons.append(skip, quit);

  const row = el("div", "coach-row");
  row.append(face, words, demo, buttons);
  root.append(row, steps);
  // Clicar no cartão não tira o foco do jogo (o espaço apertaria o botão).
  root.addEventListener("mousedown", (e) => e.preventDefault());
  document.body.append(root);

  const pose = (mood: Mood): void =>
    face.replaceChildren(portrait(gang, mood, 96, 112));

  let shown = "";
  let index = 0;
  return {
    show(lesson, praising) {
      const state = `${lesson} ${praising}`;
      if (state === shown) return;
      shown = state;
      index = LESSON_IDS.indexOf(lesson);
      root.classList.toggle("raised", index >= LESSON_IDS.indexOf("groups"));
      // As classes no body acendem o que a lição usa fora do cartão.
      document.body.dataset.lesson = praising ? "" : lesson;
      const lines = text.coach.lessons[lesson];
      kicker.textContent = text.coach.step(index + 1, LESSON_IDS.length);
      title.textContent = praising
        ? text.coach.praise[index % text.coach.praise.length]!
        : lines.title;
      body.textContent = praising ? "" : lines.body;
      demo.replaceChildren(...(praising ? [check()] : DEMO[lesson]()));
      skip.style.visibility = praising ? "hidden" : "";
      dots.forEach((dot, i) => {
        dot.className = i < index || (praising && i === index) ? "done" : "";
      });
      pose(praising ? "cheer" : "idle");
      // Reinicia a entrada do cartão a cada troca.
      root.classList.remove("pop");
      void root.offsetWidth;
      root.classList.add("pop");
      root.classList.toggle("praising", praising);
    },
    progress(value) {
      const bar = dots[index]?.firstElementChild;
      if (bar instanceof HTMLElement)
        bar.style.width = `${Math.round(value * 100)}%`;
    },
    hide() {
      root.hidden = true;
    },
    dispose() {
      root.remove();
      delete document.body.dataset.lesson;
    },
  };
}

// ----------------------------------------------------------- pedaços

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = el("button", "coach-button", label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function key(label: string, ...classes: string[]): HTMLElement {
  return el("kbd", `key ${classes.join(" ")}`, label);
}

function keyCross(): HTMLElement {
  const cross = el("div", "key-cross");
  cross.append(
    key("W", "up"),
    key("A", "left"),
    key("S", "down"),
    key("D", "right"),
  );
  return cross;
}

const plus = (): HTMLElement => el("span", "demo-sign", "+");
const then = (): HTMLElement => el("span", "demo-sign", "›");

const SVG = "http://www.w3.org/2000/svg";

function shape(tag: string, attributes: Record<string, string>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes))
    node.setAttribute(name, value);
  return node;
}

/** O mouse, com o botão certo piscando. */
function mouse(action: "left" | "right" | "wheel" | "drag"): SVGElement {
  const svg = shape("svg", {
    viewBox: "0 0 48 66",
    class: `mouse ${action}`,
    "aria-hidden": "true",
  });
  svg.append(
    shape("rect", {
      class: "shell",
      x: "3",
      y: "3",
      width: "42",
      height: "60",
      rx: "21",
    }),
    shape("path", {
      class: "click l",
      d: "M23 4 V27 H4 V24 A20 20 0 0 1 23 4Z",
    }),
    shape("path", {
      class: "click r",
      d: "M25 4 V27 H44 V24 A20 20 0 0 0 25 4Z",
    }),
    shape("rect", {
      class: "wheel",
      x: "21",
      y: "11",
      width: "6",
      height: "13",
      rx: "3",
    }),
  );
  return svg;
}

function check(): SVGElement {
  const svg = shape("svg", { viewBox: "0 0 64 64", class: "check" });
  svg.append(
    shape("circle", { cx: "32", cy: "32", r: "28" }),
    shape("path", { d: "M19 33 L28.5 42.5 L46 23.5" }),
  );
  return svg;
}
