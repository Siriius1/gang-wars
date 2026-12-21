// Textos da tela em português e inglês. O jogador escolhe o idioma no menu;
// ?lang=en no endereço força um idioma. Na primeira visita, vale o idioma
// do navegador.

import type { Difficulty } from "../sim/config";
import type { GangId } from "../sim/types";

export type Lang = "pt" | "en";

export type Strings = {
  gangs: Record<GangId, string>;
  /** Uma frase sobre o jeito de cada gangue, para o menu. */
  gangInfo: Record<GangId, string>;
  difficulties: Record<Difficulty, string>;
  you: string;
  units: string;
  destroyed: string;
  eliminated: string;
  wins: (gang: string) => string;
  draw: string;
  selected: (count: number) => string;
  /** Aviso antes de as bases começarem a desmoronar. */
  pressureSoon: (time: string) => string;
  /** Aviso enquanto as bases desmoronam. */
  pressureOn: string;
  /** Linhas da dica de controles. */
  hint: string[];

  // Menu
  tagline: string;
  chooseGang: string;
  difficulty: string;
  language: string;
  play: string;
  watch: string;
  statSpawn: string;
  statHp: string;
  statPunch: string;

  // Pausa
  paused: string;
  resume: string;
  quit: string;

  // Fim de partida
  victory: string;
  defeat: string;
  defeatDetail: string;
  keepWatching: string;
  playAgain: string;
  menu: string;
  duration: (time: string) => string;
  colGang: string;
  colBorn: string;
  colLost: string;
};

export const STRINGS: Record<Lang, Strings> = {
  pt: {
    gangs: { green: "Verde", gray: "Cinza", purple: "Roxa", red: "Vermelha" },
    gangInfo: {
      green: "Muitos e frágeis. Ganha no número.",
      gray: "Equilibrada: nem tantos, nem tão fortes.",
      purple: "Poucos e parrudos.",
      red: "Raros e brutos: poucos, mas cada um aguenta muito.",
    },
    difficulties: { easy: "Fácil", normal: "Normal", hard: "Difícil" },
    you: "você",
    units: "bonecos",
    destroyed: "base destruída",
    eliminated: "eliminada",
    wins: (gang) => `A gangue ${gang} venceu!`,
    draw: "Empate: ninguém sobrou",
    selected: (n) => (n === 1 ? "1 selecionado" : `${n} selecionados`),
    pressureSoon: (time) => `As bases começam a desmoronar em ${time}`,
    pressureOn: "As bases estão desmoronando!",
    hint: [
      "Arrastar: selecionar · Shift: somar · Ctrl+A: todos · Esc: nenhum",
      "Botão direito: andar ou atacar (também no minimapa) · F + clique: atacar andando",
      "WASD ou setas: câmera · roda: zoom · H: voltar para a base · P: pausa",
    ],
    tagline: "Quatro gangues, uma plataforma, só no soco.",
    chooseGang: "Escolha sua gangue",
    difficulty: "Dificuldade",
    language: "Idioma",
    play: "Jogar",
    watch: "Assistir as IAs",
    statSpawn: "Nasce",
    statHp: "Vida",
    statPunch: "Soco",
    paused: "Pausado",
    resume: "Continuar",
    quit: "Sair para o menu",
    victory: "Vitória!",
    defeat: "Derrota",
    defeatDetail: "Sua gangue foi eliminada.",
    keepWatching: "Continuar assistindo",
    playAgain: "Jogar de novo",
    menu: "Menu",
    duration: (time) => `Partida de ${time}`,
    colGang: "Gangue",
    colBorn: "Nasceram",
    colLost: "Morreram",
  },
  en: {
    gangs: { green: "Green", gray: "Gray", purple: "Purple", red: "Red" },
    gangInfo: {
      green: "Many and fragile. Wins by numbers.",
      gray: "Balanced: not too many, not too strong.",
      purple: "Few and sturdy.",
      red: "Rare and brutal: few, but each one takes a beating.",
    },
    difficulties: { easy: "Easy", normal: "Normal", hard: "Hard" },
    you: "you",
    units: "fighters",
    destroyed: "base destroyed",
    eliminated: "eliminated",
    wins: (gang) => `The ${gang} gang wins!`,
    draw: "Draw: nobody is left",
    selected: (n) => `${n} selected`,
    pressureSoon: (time) => `Bases start crumbling in ${time}`,
    pressureOn: "The bases are crumbling!",
    hint: [
      "Drag: select · Shift: add · Ctrl+A: all · Esc: none",
      "Right click: move or attack (also on the minimap) · F + click: attack-move",
      "WASD or arrows: camera · wheel: zoom · H: back to base · P: pause",
    ],
    tagline: "Four gangs, one platform, fists only.",
    chooseGang: "Choose your gang",
    difficulty: "Difficulty",
    language: "Language",
    play: "Play",
    watch: "Watch the AIs",
    statSpawn: "Spawns",
    statHp: "Health",
    statPunch: "Punch",
    paused: "Paused",
    resume: "Resume",
    quit: "Quit to menu",
    victory: "Victory!",
    defeat: "Defeat",
    defeatDetail: "Your gang was eliminated.",
    keepWatching: "Keep watching",
    playAgain: "Play again",
    menu: "Menu",
    duration: (time) => `Match time: ${time}`,
    colGang: "Gang",
    colBorn: "Spawned",
    colLost: "Died",
  },
};

export function detectLang(param: string | null, browser: string): Lang {
  if (param === "pt" || param === "en") return param;
  return browser.toLowerCase().startsWith("pt") ? "pt" : "en";
}

/** 754 segundos viram "12:34". */
export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
