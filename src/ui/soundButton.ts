// Botão do som, ao lado do de tela cheia: abre dois controles (efeitos e
// música) e fica disponível em qualquer tela. A tecla M liga e desliga tudo.

import type { Volumes } from "./audio/sound";
import type { Strings } from "./i18n";

const ICON = {
  // Alto-falante em traço, com ondas ou com um X.
  on: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15 9a4 4 0 0 1 0 6M17.6 6.6a7.5 7.5 0 0 1 0 10.8",
  off: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9.5l5 5M20.5 9.5l-5 5",
};

export function createSoundButton(
  text: () => Strings,
  initial: Volumes,
  onChange: (volumes: Volumes) => void,
): void {
  let volumes = initial;
  /** O que volta quando o som é religado. */
  let before: Volumes | null = null;

  const root = document.createElement("div");
  root.className = "sound";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sound-toggle";
  button.addEventListener("mousedown", (e) => e.preventDefault());
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.append(path);
  button.append(svg);

  const panel = document.createElement("div");
  panel.className = "sound-panel";
  panel.hidden = true;

  const slider = (
    key: keyof Volumes,
    label: () => string,
  ): { refresh(): void } => {
    const row = document.createElement("label");
    const name = document.createElement("span");
    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.addEventListener("input", () => {
      before = null;
      set({ ...volumes, [key]: Number(input.value) / 100 });
    });
    // Depois de soltar, as setas voltam a ser da câmera.
    input.addEventListener("change", () => input.blur());
    row.append(name, input);
    panel.append(row);
    return {
      refresh() {
        name.textContent = label();
        const value = Math.round(volumes[key] * 100);
        input.value = String(value);
        input.style.setProperty("--fill", `${value}%`);
      },
    };
  };
  const rows = [
    slider("sound", () => text().soundEffects),
    slider("music", () => text().music),
  ];
  const tip = document.createElement("p");
  panel.append(tip);

  const refresh = (): void => {
    const silent = volumes.sound === 0 && volumes.music === 0;
    path.setAttribute("d", silent ? ICON.off : ICON.on);
    button.title = text().sound;
    button.setAttribute("aria-label", text().sound);
    button.setAttribute("aria-expanded", String(!panel.hidden));
    tip.textContent = text().muteHint;
    for (const row of rows) row.refresh();
  };
  const set = (next: Volumes): void => {
    volumes = next;
    onChange(volumes);
    refresh();
  };

  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    refresh();
  });
  // Clicar fora fecha.
  document.addEventListener("pointerdown", (e) => {
    if (panel.hidden || !(e.target instanceof Node) || root.contains(e.target))
      return;
    panel.hidden = true;
    refresh();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "m" || e.ctrlKey || e.metaKey || e.repeat)
      return;
    if (volumes.sound > 0 || volumes.music > 0) {
      before = volumes;
      set({ sound: 0, music: 0 });
    } else {
      set(before ?? { sound: 0.5, music: 0.4 });
      before = null;
    }
  });
  button.addEventListener("pointerenter", refresh);

  refresh();
  root.append(panel, button);
  document.body.append(root);
}
