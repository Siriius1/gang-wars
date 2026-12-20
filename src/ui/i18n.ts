// Textos da tela em português e inglês. O jogador escolhe o idioma (a tela
// de escolha chega na entrega 6). Por enquanto vale ?lang=en no endereço ou o
// idioma do navegador.

import type { GangId } from "../sim/types";

export type Lang = "pt" | "en";

export type Strings = {
  gangs: Record<GangId, string>;
  you: string;
  units: string;
  destroyed: string;
  eliminated: string;
  wins: (gang: string) => string;
  draw: string;
  selected: (count: number) => string;
  /** Linhas da dica de controles. */
  hint: string[];
};

export const STRINGS: Record<Lang, Strings> = {
  pt: {
    gangs: { green: "Verde", gray: "Cinza", purple: "Roxa", red: "Vermelha" },
    you: "você",
    units: "bonecos",
    destroyed: "base destruída",
    eliminated: "eliminada",
    wins: (gang) => `A gangue ${gang} venceu!`,
    draw: "Empate: ninguém sobrou",
    selected: (n) => (n === 1 ? "1 selecionado" : `${n} selecionados`),
    hint: [
      "Arrastar: selecionar · Shift: somar · Ctrl+A: todos · Esc: nenhum",
      "Botão direito: andar ou atacar (também no minimapa) · F + clique: atacar andando",
      "WASD ou setas: câmera · roda: zoom · H: voltar para a base",
    ],
  },
  en: {
    gangs: { green: "Green", gray: "Gray", purple: "Purple", red: "Red" },
    you: "you",
    units: "fighters",
    destroyed: "base destroyed",
    eliminated: "eliminated",
    wins: (gang) => `The ${gang} gang wins!`,
    draw: "Draw: nobody is left",
    selected: (n) => `${n} selected`,
    hint: [
      "Drag: select · Shift: add · Ctrl+A: all · Esc: none",
      "Right click: move or attack (also on the minimap) · F + click: attack-move",
      "WASD or arrows: camera · wheel: zoom · H: back to base",
    ],
  },
};

export function detectLang(param: string | null, browser: string): Lang {
  if (param === "pt" || param === "en") return param;
  return browser.toLowerCase().startsWith("pt") ? "pt" : "en";
}
