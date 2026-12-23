// Textos da tela em português e inglês. O jogador escolhe o idioma no menu;
// ?lang=en no endereço força um idioma. Na primeira visita, vale o idioma
// do navegador.

import type { Difficulty, UpgradeId } from "../sim/config";
import type { GangId } from "../sim/types";

import type { GOALS, TrophyId } from "./records";

export type Lang = "pt" | "en";

export type ArcadeText = {
  name: string;
  free: string;
  contested: string;
  taking: (gang: string) => string;
};

/** Os letreiros das cenas (o combo final e a queda de uma base). */
export type SceneText = {
  knockout: string;
  eliminated: (gang: string) => string;
  baseDown: string;
  baseOf: (gang: string) => string;
  hits: string;
  skip: string;
};

export type Strings = {
  gangs: Record<GangId, string>;
  /** Uma frase sobre o jeito de cada gangue, para o menu. */
  gangInfo: Record<GangId, string>;
  difficulties: Record<Difficulty, string>;
  you: string;
  units: (count: number) => string;
  destroyed: string;
  eliminated: string;
  wins: (gang: string) => string;
  draw: string;
  selected: (count: number) => string;
  /** No painel às escuras, no lugar do número de bonecos do rival. */
  unknown: string;
  /** Aviso antes de as bases começarem a desmoronar. */
  pressureSoon: (time: string) => string;
  /** Aviso enquanto as bases desmoronam. */
  pressureOn: string;
  /** A plaquinha do fliperama. */
  arcade: ArcadeText;
  scenes: SceneText;
  /** Linhas da dica de controles. */
  hint: string[];

  // Loja
  coins: (amount: number) => string;
  shop: string;
  /** Um nome por nível de cada linha da loja. */
  upgradeNames: Record<UpgradeId, string[]>;
  /** O efeito de um nível, a partir do valor dele na configuração. */
  upgradeEffect: Record<UpgradeId, (value: number) => string>;
  groupAttack: string;
  groupDefense: string;
  groupBase: string;
  maxed: string;
  shopSubtitle: string;
  shopHint: string;
  /** Embaixo do boneco que mostra as roupas compradas. */
  shopWearing: string;
  /** Dica no botão de um item que ainda não dá para comprar. */
  missing: (coins: number) => string;

  // Menu
  tagline: string;
  chooseGang: string;
  difficulty: string;
  language: string;
  mode: string;
  modeNormal: string;
  modeBlackout: string;
  blackoutInfo: string;
  play: string;
  watch: string;
  statSpawn: string;
  statHp: string;
  statPunch: string;

  // Pausa
  paused: string;
  fullscreen: string;
  exitFullscreen: string;
  resume: string;
  sound: string;
  soundEffects: string;
  music: string;
  muteHint: string;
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

  // Conquistas e recordes
  trophiesTitle: string;
  trophyUnlocked: string;
  trophies: Record<
    TrophyId,
    { name: string; how: (goals: typeof GOALS) => string }
  >;
  close: string;
  factWins: string;
  factStreak: string;
  factBestKnockouts: string;
  factKnockouts: string;
  factFastest: (difficulty: string) => string;
  winsShort: (wins: number) => string;
};

export const STRINGS: Record<Lang, Strings> = {
  pt: {
    gangs: { green: "Verde", gray: "Cinza", purple: "Roxa", red: "Vermelha" },
    arcade: {
      name: "Fliperama",
      free: "sem dono",
      contested: "em disputa",
      taking: (gang) => `${gang} tomando`,
    },
    scenes: {
      knockout: "NOCAUTE!",
      eliminated: (gang) => `Gangue ${gang} eliminada`,
      baseDown: "BASE NO CHÃO!",
      baseOf: (gang) => `A ${gang} perdeu a casa`,
      hits: "GOLPES",
      skip: "Clique ou espaço para pular",
    },
    gangInfo: {
      green: "Muitos e frágeis. Ganha no número.",
      gray: "Equilibrada: nem tantos, nem tão fortes.",
      purple: "Poucos e parrudos.",
      red: "Raros e brutos: poucos, mas cada um aguenta muito.",
    },
    difficulties: { easy: "Fácil", normal: "Normal", hard: "Difícil" },
    you: "você",
    units: (n) => `${n} ${n === 1 ? "boneco" : "bonecos"}`,
    destroyed: "base destruída",
    eliminated: "eliminada",
    wins: (gang) => `A gangue ${gang} venceu!`,
    draw: "Empate: ninguém sobrou",
    selected: (n) => (n === 1 ? "1 selecionado" : `${n} selecionados`),
    unknown: "? bonecos",
    pressureSoon: (time) => `As bases começam a desmoronar em ${time}`,
    pressureOn: "As bases estão desmoronando!",
    hint: [
      "Arrastar: selecionar · Shift: somar · Ctrl+A: todos · Ctrl+1 a 9: criar grupo · 1 a 9: chamar",
      "Botão direito: andar ou atacar (também no minimapa) · F + clique: atacar andando",
      "WASD ou setas: câmera · roda: zoom · H: voltar para a base · B: loja · Esc: pausa",
    ],
    coins: (n) => (n === 1 ? "1 moeda" : `${n} moedas`),
    shop: "Loja",
    upgradeNames: {
      attack: ["Luva de couro", "Soco inglês", "Soco inglês com espinhos"],
      defense: ["Jaqueta jeans", "Jaqueta de couro", "Colete"],
      speed: ["Tênis", "Tênis de corrida"],
      recruit: ["Recrutamento"],
      wall: ["Muro reforçado"],
      watchmen: ["Vigias treinados"],
      firstAid: ["Kit de primeiros socorros"],
    },
    upgradeEffect: {
      attack: (v) => `+${pct(v)} de dano`,
      defense: (v) => `+${pct(v)} de vida`,
      speed: (v) => `+${pct(v)} de velocidade`,
      recruit: (v) => `nascem ${pct(v)} mais rápido`,
      wall: (v) => `+${pct(v)} de vida da base`,
      watchmen: (v) => `+${pct(v)} de dano dos arqueiros`,
      firstAid: (v) => `curam ${v} de vida/s perto da base`,
    },
    groupAttack: "Ataque",
    groupDefense: "Defesa e mobilidade",
    groupBase: "Base",
    maxed: "Máximo",
    shopSubtitle: "Melhorias para a gangue inteira",
    shopHint: "B abre e fecha · Esc fecha · a partida não para",
    shopWearing: "Sua gangue hoje · passe o mouse num item para provar",
    missing: (n) => (n === 1 ? "Falta 1 moeda" : `Faltam ${n} moedas`),
    tagline: "Quatro gangues, uma plataforma, só no soco.",
    chooseGang: "Escolha sua gangue",
    difficulty: "Dificuldade",
    language: "Idioma",
    mode: "Modo",
    modeNormal: "Normal",
    modeBlackout: "Às escuras",
    blackoutInfo:
      "Às escuras: ninguém vê o mapa, só o que está perto dos próprios bonecos.",
    play: "Jogar",
    watch: "Assistir as IAs",
    statSpawn: "Nasce",
    statHp: "Vida",
    statPunch: "Soco",
    paused: "Pausado",
    fullscreen: "Tela cheia",
    exitFullscreen: "Sair da tela cheia",
    resume: "Continuar",
    sound: "Som",
    soundEffects: "Efeitos",
    music: "Música",
    muteHint: "M liga e desliga o som",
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
    trophiesTitle: "Conquistas",
    trophyUnlocked: "Conquista desbloqueada",
    trophies: {
      firstWin: { name: "Dono da rua", how: () => "Vença uma partida" },
      greenWin: { name: "Veneno", how: () => "Vença com a Verde" },
      grayWin: { name: "Alcateia", how: () => "Vença com a Cinza" },
      purpleWin: { name: "Estouro da boiada", how: () => "Vença com a Roxa" },
      redWin: { name: "Fogo na rua", how: () => "Vença com a Vermelha" },
      allGangs: {
        name: "Quatro coroas",
        how: () => "Vença com as quatro gangues",
      },
      hardWin: { name: "Casca-grossa", how: () => "Vença no Difícil" },
      blackoutWin: { name: "Olhos de gato", how: () => "Vença às escuras" },
      fastWin: {
        name: "Relâmpago",
        how: (g) => `Vença em até ${g.fastSeconds / 60} minutos`,
      },
      homelessWin: {
        name: "Sem teto",
        how: () => "Vença depois de perder a base",
      },
      streak: {
        name: "Pegando fogo",
        how: (g) => `Vença ${g.streak} partidas seguidas`,
      },
      punches: {
        name: "Punho de ferro",
        how: (g) => `Derrube ${g.punches} inimigos numa partida`,
      },
      legend: {
        name: "Lenda do bairro",
        how: (g) => `Derrube ${g.legend} inimigos ao todo`,
      },
      wrecker: {
        name: "Bola de demolição",
        how: (g) => `Derrube as ${g.wrecker} bases rivais numa partida`,
      },
      arcade: {
        name: "Ficha infinita",
        how: (g) =>
          `Seja dono do fliperama por ${g.arcadeSeconds / 60} minutos`,
      },
      dressed: {
        name: "Na estica",
        how: () => "Compre o ataque e a defesa completos",
      },
    },
    close: "Fechar",
    factWins: "Vitórias",
    factStreak: "Maior sequência",
    factBestKnockouts: "Nocautes numa partida",
    factKnockouts: "Nocautes ao todo",
    factFastest: (level) => `Mais rápida no ${level}`,
    winsShort: (n) => (n === 1 ? "1 vitória" : `${n} vitórias`),
  },
  en: {
    gangs: { green: "Green", gray: "Gray", purple: "Purple", red: "Red" },
    arcade: {
      name: "Arcade",
      free: "unclaimed",
      contested: "contested",
      taking: (gang) => `${gang} taking over`,
    },
    scenes: {
      knockout: "KNOCKOUT!",
      eliminated: (gang) => `${gang} gang eliminated`,
      baseDown: "BASE DOWN!",
      baseOf: (gang) => `${gang} lost its home`,
      hits: "HITS",
      skip: "Click or press space to skip",
    },
    gangInfo: {
      green: "Many and fragile. Wins by numbers.",
      gray: "Balanced: not too many, not too strong.",
      purple: "Few and sturdy.",
      red: "Rare and brutal: few, but each one takes a beating.",
    },
    difficulties: { easy: "Easy", normal: "Normal", hard: "Hard" },
    you: "you",
    units: (n) => `${n} ${n === 1 ? "fighter" : "fighters"}`,
    destroyed: "base destroyed",
    eliminated: "eliminated",
    wins: (gang) => `The ${gang} gang wins!`,
    draw: "Draw: nobody is left",
    selected: (n) => `${n} selected`,
    unknown: "? fighters",
    pressureSoon: (time) => `Bases start crumbling in ${time}`,
    pressureOn: "The bases are crumbling!",
    hint: [
      "Drag: select · Shift: add · Ctrl+A: all · Ctrl+1 to 9: save group · 1 to 9: recall",
      "Right click: move or attack (also on the minimap) · F + click: attack-move",
      "WASD or arrows: camera · wheel: zoom · H: back to base · B: shop · Esc: pause",
    ],
    coins: (n) => (n === 1 ? "1 coin" : `${n} coins`),
    shop: "Shop",
    upgradeNames: {
      attack: ["Leather glove", "Brass knuckles", "Spiked brass knuckles"],
      defense: ["Denim jacket", "Leather jacket", "Vest"],
      speed: ["Sneakers", "Running shoes"],
      recruit: ["Recruitment"],
      wall: ["Reinforced wall"],
      watchmen: ["Trained lookouts"],
      firstAid: ["First aid kit"],
    },
    upgradeEffect: {
      attack: (v) => `+${pct(v)} damage`,
      defense: (v) => `+${pct(v)} health`,
      speed: (v) => `+${pct(v)} speed`,
      recruit: (v) => `spawn ${pct(v)} faster`,
      wall: (v) => `+${pct(v)} base health`,
      watchmen: (v) => `+${pct(v)} archer damage`,
      firstAid: (v) => `heal ${v} health/s near the base`,
    },
    groupAttack: "Attack",
    groupDefense: "Defense and mobility",
    groupBase: "Base",
    maxed: "Maxed",
    shopSubtitle: "Upgrades for the whole gang",
    shopHint: "B opens and closes · Esc closes · the match keeps going",
    shopWearing: "Your gang today · hover an item to try it on",
    missing: (n) => (n === 1 ? "1 more coin" : `${n} more coins`),
    tagline: "Four gangs, one platform, fists only.",
    chooseGang: "Choose your gang",
    difficulty: "Difficulty",
    language: "Language",
    mode: "Mode",
    modeNormal: "Normal",
    modeBlackout: "Blackout",
    blackoutInfo:
      "Blackout: nobody sees the map, only what is near their own fighters.",
    play: "Play",
    watch: "Watch the AIs",
    statSpawn: "Spawns",
    statHp: "Health",
    statPunch: "Punch",
    paused: "Paused",
    fullscreen: "Full screen",
    exitFullscreen: "Exit full screen",
    resume: "Resume",
    sound: "Sound",
    soundEffects: "Effects",
    music: "Music",
    muteHint: "M turns the sound on and off",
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
    trophiesTitle: "Trophies",
    trophyUnlocked: "Trophy unlocked",
    trophies: {
      firstWin: { name: "Street owner", how: () => "Win a match" },
      greenWin: { name: "Venom", how: () => "Win with Green" },
      grayWin: { name: "Wolf pack", how: () => "Win with Gray" },
      purpleWin: { name: "Stampede", how: () => "Win with Purple" },
      redWin: { name: "Street fire", how: () => "Win with Red" },
      allGangs: { name: "Four crowns", how: () => "Win with all four gangs" },
      hardWin: { name: "Tough as nails", how: () => "Win on Hard" },
      blackoutWin: { name: "Cat eyes", how: () => "Win a blackout match" },
      fastWin: {
        name: "Lightning",
        how: (g) => `Win within ${g.fastSeconds / 60} minutes`,
      },
      homelessWin: {
        name: "Homeless",
        how: () => "Win after losing your base",
      },
      streak: {
        name: "On fire",
        how: (g) => `Win ${g.streak} matches in a row`,
      },
      punches: {
        name: "Iron fist",
        how: (g) => `Knock out ${g.punches} enemies in one match`,
      },
      legend: {
        name: "Neighborhood legend",
        how: (g) => `Knock out ${g.legend} enemies in total`,
      },
      wrecker: {
        name: "Wrecking ball",
        how: (g) => `Destroy all ${g.wrecker} rival bases in one match`,
      },
      arcade: {
        name: "Endless token",
        how: (g) => `Own the arcade for ${g.arcadeSeconds / 60} minutes`,
      },
      dressed: {
        name: "Dressed to win",
        how: () => "Buy full attack and defense",
      },
    },
    close: "Close",
    factWins: "Wins",
    factStreak: "Best streak",
    factBestKnockouts: "Knockouts in a match",
    factKnockouts: "Total knockouts",
    factFastest: (level) => `Fastest on ${level}`,
    winsShort: (n) => (n === 1 ? "1 win" : `${n} wins`),
  },
};

export function detectLang(param: string | null, browser: string): Lang {
  if (param === "pt" || param === "en") return param;
  return browser.toLowerCase().startsWith("pt") ? "pt" : "en";
}

/** 0,25 vira "25%". */
function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** 754 segundos viram "12:34". */
export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
