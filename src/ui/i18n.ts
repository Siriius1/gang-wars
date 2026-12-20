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
  hint: string;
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
    hint: "WASD ou setas: mover a câmera · roda do mouse: zoom · H: voltar para a base",
  },
  en: {
    gangs: { green: "Green", gray: "Gray", purple: "Purple", red: "Red" },
    you: "you",
    units: "fighters",
    destroyed: "base destroyed",
    eliminated: "eliminated",
    wins: (gang) => `The ${gang} gang wins!`,
    draw: "Draw: nobody is left",
    hint: "WASD or arrows: move camera · mouse wheel: zoom · H: back to base",
  },
};

export function detectLang(param: string | null, browser: string): Lang {
  if (param === "pt" || param === "en") return param;
  return browser.toLowerCase().startsWith("pt") ? "pt" : "en";
}
