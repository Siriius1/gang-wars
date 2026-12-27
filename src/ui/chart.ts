// O gráfico da tela de fim: a força das quatro gangues do começo ao fim da
// partida. SVG, para ficar nítido em qualquer tela. Verde e vermelho se
// confundem para quem é daltônico, então a cor nunca vai sozinha: cada linha
// leva o escudo da gangue onde a base caiu ou onde a partida terminou.

import { GANG_IDS } from "../sim/config";
import type { GangId, World } from "../sim/types";
import { crestUrl } from "./emblems";
import {
  niceTicks,
  strengthAt,
  thin,
  timeStep,
  type MatchHistory,
} from "./history";
import { formatTime, type Strings } from "./i18n";
import { GANG_STYLE } from "./palette";

const W = 520;
const H = 236;
const LEFT = 34;
const RIGHT = W - 20;
const TOP = 16;
const BOTTOM = H - 24;
const CREST = 20;

const NS = "http://www.w3.org/2000/svg";

function svg(
  tag: string,
  attributes: Record<string, string | number>,
  text = "",
): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes))
    node.setAttribute(name, String(value));
  if (text) node.textContent = text;
  return node;
}

export function strengthChart(
  history: MatchHistory,
  player: GangId | null,
  classes: World["classes"],
  text: Strings,
): HTMLElement {
  const samples = thin(history.samples, 160);
  const total = Math.max(1, samples[samples.length - 1]?.seconds ?? 1);
  const peak = Math.max(
    1,
    ...samples.flatMap((s) => GANG_IDS.map((g) => s.strength[g])),
  );
  const ticks = niceTicks(peak, 4);
  const top = ticks[ticks.length - 1]!;
  const x = (seconds: number): number =>
    LEFT + (seconds / total) * (RIGHT - LEFT);
  const y = (value: number): number => BOTTOM - (value / top) * (BOTTOM - TOP);

  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });
  for (const tick of ticks) {
    root.append(
      svg("line", {
        class: "chart-grid",
        x1: LEFT,
        x2: RIGHT,
        y1: y(tick),
        y2: y(tick),
      }),
      svg("text", { class: "chart-y", x: LEFT - 7, y: y(tick) + 4 }, `${tick}`),
    );
  }
  const step = timeStep(total);
  for (let s = 0; s <= total; s += step)
    root.append(
      svg("text", { class: "chart-x", x: x(s), y: H - 6 }, formatTime(s)),
    );

  // A do jogador por último: fica por cima das outras.
  const order = [...GANG_IDS].sort(
    (a, b) => Number(a === player) - Number(b === player),
  );
  for (const gang of order) {
    // A linha acaba quando a gangue some: dali em diante seria só zero.
    let alive = samples.length - 1;
    while (alive > 0 && samples[alive]!.strength[gang] === 0) alive--;
    const line = samples.slice(0, alive + 2);
    root.append(
      svg("polyline", {
        class: gang === player ? "chart-line mine" : "chart-line",
        stroke: GANG_STYLE[gang].main,
        points: line
          .map(
            (s) =>
              `${x(s.seconds).toFixed(1)},${y(s.strength[gang]).toFixed(1)}`,
          )
          .join(" "),
      }),
    );
  }

  // Os escudos: onde a base caiu ou, para quem ficou de pé, no fim da linha.
  const crests = GANG_IDS.map((gang) => {
    const fall = history.falls.find((f) => f.gang === gang);
    const seconds = Math.min(total, fall?.seconds ?? total);
    return {
      gang,
      fell: fall !== undefined,
      x: x(seconds),
      y: y(strengthAt(samples, gang, seconds)),
    };
  }).sort((a, b) => b.y - a.y);
  // Dois escudos no mesmo lugar: o de cima sobe até caber.
  crests.forEach((crest, i) => {
    let at = crest.y;
    for (const other of crests.slice(0, i))
      if (Math.abs(other.x - crest.x) < CREST && at > other.y - CREST)
        at = Math.min(at, other.y - CREST);
    if (at < TOP) {
      crest.x -= CREST + 4;
      at = Math.max(TOP, crest.y);
    }
    crest.y = at;
  });
  for (const crest of crests) {
    const size = CREST / 2;
    root.append(
      svg("circle", {
        class: "chart-crest",
        cx: crest.x,
        cy: crest.y,
        r: size + 2,
      }),
      svg("image", {
        href: crestUrl(classes[crest.gang], crest.gang),
        x: crest.x - size,
        y: crest.y - size,
        width: CREST,
        height: CREST,
      }),
    );
    if (crest.fell)
      root.append(
        svg("path", {
          class: "chart-cross",
          d: `M${crest.x + 4} ${crest.y + 4}l7 7m0 -7l-7 7`,
        }),
      );
  }

  const cursor = svg("line", { class: "chart-cursor", y1: TOP, y2: BOTTOM });
  root.append(cursor);

  const figure = document.createElement("figure");
  figure.className = "chart";
  figure.tabIndex = 0;
  const caption = document.createElement("figcaption");
  const title = document.createElement("strong");
  title.textContent = text.chartTitle;
  const note = document.createElement("span");
  note.textContent = text.chartNote;
  caption.append(title, note);
  const legend = document.createElement("div");
  legend.className = "chart-legend";
  for (const gang of GANG_IDS) {
    const item = document.createElement("span");
    const key = document.createElement("i");
    key.style.background = GANG_STYLE[gang].main;
    item.append(key, text.gangs[gang]);
    legend.append(item);
  }
  const fell = document.createElement("span");
  fell.className = "chart-fell";
  fell.textContent = text.chartFell;
  legend.append(fell);
  const tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.setAttribute("role", "status");
  const stage = document.createElement("div");
  stage.className = "chart-stage";
  stage.append(root, tip);
  figure.append(caption, stage, legend);

  let index = -1;
  const point = (next: number): void => {
    const sample = samples[next];
    index = sample ? next : -1;
    figure.classList.toggle("reading", sample !== undefined);
    if (!sample) return;
    const at = x(sample.seconds);
    cursor.setAttribute("x1", String(at));
    cursor.setAttribute("x2", String(at));
    const time = document.createElement("b");
    time.textContent = formatTime(sample.seconds);
    const rows = [...GANG_IDS]
      .sort((a, b) => sample.strength[b] - sample.strength[a])
      .map((gang) => {
        const row = document.createElement("span");
        const key = document.createElement("i");
        key.style.background = GANG_STYLE[gang].main;
        const value = document.createElement("strong");
        value.textContent = String(Math.round(sample.strength[gang]));
        row.append(key, text.gangs[gang], value);
        return row;
      });
    tip.replaceChildren(time, ...rows);
    // O balão fica do lado que tem espaço.
    const right = at > W / 2;
    tip.style.left = right ? "" : `${((at + 10) / W) * 100}%`;
    tip.style.right = right ? `${((W - at + 10) / W) * 100}%` : "";
  };
  stage.addEventListener("pointermove", (e) => {
    const box = root.getBoundingClientRect();
    const seconds =
      ((((e.clientX - box.left) / box.width) * W - LEFT) / (RIGHT - LEFT)) *
      total;
    let best = 0;
    samples.forEach((s, i) => {
      if (
        Math.abs(s.seconds - seconds) <
        Math.abs(samples[best]!.seconds - seconds)
      )
        best = i;
    });
    point(best);
  });
  stage.addEventListener("pointerleave", () => point(-1));
  figure.addEventListener("blur", () => point(-1));
  // Pelo teclado: as setas andam no tempo.
  figure.addEventListener("keydown", (e) => {
    const by = e.key === "ArrowRight" ? 4 : e.key === "ArrowLeft" ? -4 : 0;
    if (!by) return;
    e.preventDefault();
    point(Math.min(samples.length - 1, Math.max(0, index + by)));
  });
  return figure;
}
