// Textos da tela em português e inglês. O jogador escolhe o idioma no menu;
// ?lang=en no endereço força um idioma. Na primeira visita, vale o idioma
// do navegador.

import type { Refusal } from "../net/door";
import type { Difficulty, UpgradeId } from "../sim/config";
import type { ClassId, GangId } from "../sim/types";

import type { LessonId } from "./lessons";
import type { EarnedLook, LookId } from "./looks";
import type { GOALS, TrophyId } from "./records";

export type Lang = "pt" | "en";

export type ArcadeText = {
  name: string;
  free: string;
  contested: string;
  taking: (gang: string) => string;
};

/** O que o treinador fala em cada lição do tutorial. */
export type CoachText = {
  step: (now: number, total: number) => string;
  skip: string;
  quit: string;
  praise: string[];
  lessons: Record<LessonId, { title: string; body: string }>;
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
  classes: Record<ClassId, string>;
  /** Uma frase sobre o jeito de cada classe, para o menu. */
  classInfo: Record<ClassId, string>;
  /** Por que não se escolhe a cor. */
  colorNote: string;
  // Abertura da partida
  introYou: string;
  introColor: (gang: string) => string;
  introWatch: string;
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
  coach: CoachText;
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
  difficulty: string;
  language: string;
  mode: string;
  modeNormal: string;
  modeBlackout: string;
  blackoutInfo: string;
  play: string;
  playOnline: string;
  watch: string;
  learn: string;
  /** O convite para quem ainda não abriu o tutorial. */
  learnFirst: string;
  learnedTitle: string;
  learnedTips: string[];
  learnedPlay: string;
  statSpawn: string;
  statHp: string;
  statPunch: string;

  // Aviso de base atacada
  alarmTitle: string;
  alarmGo: string;
  /** Junta nomes: "Cinza, Roxa e Vermelha". */
  list: (names: readonly string[]) => string;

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
  chartTitle: string;
  chartNote: string;
  /** Legenda da marca de base derrubada. */
  chartFell: string;
  colGang: string;
  colClass: string;
  colBorn: string;
  colLost: string;

  // Conquistas e recordes
  trophiesTitle: string;
  trophyUnlocked: string;
  trophies: Record<
    TrophyId,
    { name: string; how: (goals: typeof GOALS) => string }
  >;
  // Visuais ganhos
  looksTitle: string;
  lookUnlocked: string;
  lookWear: string;
  lookWearing: string;
  lookPlain: string;
  lookNames: Record<ClassId, Record<LookId, string>>;
  lookHow: Record<EarnedLook, (goal: number, cls: string) => string>;
  // Jogar com amigos
  onlineTitle: string;
  onlineIntro: string;
  onlineHost: string;
  onlineJoin: string;
  onlineCreating: string;
  onlineSendInvite: string;
  onlinePasteReply: string;
  onlinePasteInvite: string;
  onlineSendReply: string;
  onlineCopyInvite: string;
  onlineCopyAnother: string;
  onlineCopyReply: string;
  onlineCopied: string;
  onlineCopyFailed: string;
  onlinePasteHere: string;
  onlineBack: string;
  onlineAgain: string;
  onlineOneLink: string;
  onlineUseCode: string;
  onlineUseLink: string;
  onlineNoPost: string;
  onlineEntering: string;
  onlineRefused: Record<Refusal, string>;
  onlineConnecting: string;
  onlineReplyWait: string;
  onlineBadCode: string;
  onlineFailed: string;
  onlineLost: string;
  onlineVersion: string;
  onlineYou: string;
  onlineOwner: string;
  onlineFriend: string;
  onlineComputer: string;
  onlineOtherVersion: string;
  onlineAway: (who: string) => string;
  /** Classe que ninguém escolheu. */
  onlineFree: string;
  onlineClasses: string;
  onlineEmpty: string;
  onlineFull: string;
  onlineHostRules: string;
  onlineStart: string;
  onlineFriendAway: string;
  onlineWaitHost: string;
  onlineLeave: string;
  onlineRoom: string;
  onlineNoPause: string;
  onlineLeft: (gang: string) => string;
  onlineDesync: (gang: string) => string;
  onlineAlone: string;
  onlineWaiting: (gang: string) => string;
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
    coach: {
      step: (now, total) => `Lição ${now} de ${total}`,
      skip: "Pular lição",
      quit: "Sair",
      praise: ["Boa!", "Isso aí!", "Mandou bem!", "É assim que se faz!"],
      lessons: {
        look: {
          title: "Dá uma volta pela rua",
          body: "Use WASD, as setas, ou encoste o mouse na borda da tela. Perdeu a base de vista? Aperte H.",
        },
        zoom: {
          title: "Chega mais perto",
          body: "Gire a roda do mouse para aproximar e afastar.",
        },
        select: {
          title: "Junta a turma",
          body: "Segure o botão esquerdo e arraste uma caixa em volta dos seus bonecos.",
        },
        move: {
          title: "Bora andar",
          body: "Com a turma selecionada, clique com o botão direito no círculo dourado.",
        },
        fight: {
          title: "Primeira briga",
          body: "Tem rival na avenida! Clique com o botão direito em cima de um deles.",
        },
        charge: {
          title: "Avança batendo",
          body: "Aperte F e clique lá na frente: a turma vai até lá e briga com quem aparecer no caminho.",
        },
        shop: {
          title: "Hora das compras",
          body: "Cada nocaute dá moedas. Abra a loja com B e compre um item: a gangue inteira passa a usar.",
        },
        groups: {
          title: "Grupo na tecla",
          body: "Selecione alguns bonecos e aperte Ctrl + 1. Depois, é só apertar 1 para chamar o grupo.",
        },
        minimap: {
          title: "A cidade inteira",
          body: "Clique no quadrado rosa do minimapa, no canto, para ir direto até lá.",
        },
        arcade: {
          title: "Toma o fliperama",
          body: "Leve esta turma para perto do prédio e fique em volta. Quem toma conta ganha moedas sem parar.",
        },
        siege: {
          title: "Derruba a base",
          body: "Selecione a turma e clique com o botão direito na base rival. Sem base, eles não nascem mais!",
        },
      },
    },
    learn: "Tutorial",
    learnFirst: "Novo por aqui? Aprenda em 3 minutos",
    learnedTitle: "Tá pronto!",
    learnedTips: [
      "Vence a última gangue de pé: derrube as bases e nocauteie quem sobrar.",
      "Não deixe a sua base sozinha, e compre na loja sempre que der.",
    ],
    learnedPlay: "Jogar pra valer",
    classes: {
      snake: "Serpente",
      wolf: "Lobo",
      bull: "Touro",
      dragon: "Dragão",
    },
    classInfo: {
      snake: "Muitos e frágeis. Ganha no número.",
      wolf: "Alcateia equilibrada: nem tantos, nem tão fortes.",
      bull: "Poucos e parrudos.",
      dragon: "Raros e brutos: poucos, mas cada um aguenta muito.",
    },
    colorNote: "A cor da sua gangue é sorteada a cada partida.",
    introYou: "Sua classe",
    introColor: (gang) => `Hoje você é a gangue ${gang}`,
    introWatch: "As gangues de hoje",
    difficulties: { easy: "Fácil", normal: "Normal", hard: "Difícil" },
    you: "você",
    units: (n) => `${n} ${n === 1 ? "boneco" : "bonecos"}`,
    destroyed: "base destruída",
    eliminated: "eliminada",
    wins: (gang) => `A gangue ${gang} venceu!`,
    draw: "Empate: ninguém sobrou",
    alarmTitle: "Sua base está sob ataque!",
    alarmGo: "Ver",
    list: (names) => joined(names, "e"),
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
    difficulty: "Dificuldade",
    language: "Idioma",
    mode: "Modo",
    modeNormal: "Normal",
    modeBlackout: "Às escuras",
    blackoutInfo:
      "Às escuras: ninguém vê o mapa, só o que está perto dos próprios bonecos.",
    play: "Jogar",
    playOnline: "Jogar online",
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
    chartTitle: "Força de cada gangue",
    chartNote: "Em bonecos da Serpente: 1 do Dragão vale 4",
    chartFell: "base derrubada",
    colGang: "Gangue",
    colClass: "Classe",
    colBorn: "Nasceram",
    colLost: "Morreram",
    trophiesTitle: "Conquistas",
    trophyUnlocked: "Conquista desbloqueada",
    trophies: {
      firstWin: { name: "Dono da rua", how: () => "Vença uma partida" },
      snakeWin: { name: "Veneno", how: () => "Vença com a Serpente" },
      wolfWin: { name: "Alcateia", how: () => "Vença com o Lobo" },
      bullWin: { name: "Estouro da boiada", how: () => "Vença com o Touro" },
      dragonWin: { name: "Bafo de fogo", how: () => "Vença com o Dragão" },
      allClasses: {
        name: "Quatro coroas",
        how: () => "Vença com as quatro classes",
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
    looksTitle: "Visuais",
    lookUnlocked: "Visual liberado",
    lookWear: "Usar",
    lookWearing: "Usando",
    lookPlain: "O de sempre",
    lookNames: {
      snake: {
        none: "Cria da rua",
        band: "Faixa da Serpente",
        mask: "Presas de Veneno",
        legend: "Naja Real",
      },
      wolf: {
        none: "Cria da rua",
        band: "Faixa da Alcateia",
        mask: "Mandíbula de Aço",
        legend: "Lobo do Inverno",
      },
      bull: {
        none: "Cria da rua",
        band: "Faixa do Ringue",
        mask: "Fúria do Touro",
        legend: "Touro de Neon",
      },
      dragon: {
        none: "Cria da rua",
        band: "Faixa do Dragão",
        mask: "Mandíbula do Dragão",
        legend: "Dragão Imperial",
      },
    },
    lookHow: {
      band: (n) => `Jogue ${n} partidas até o fim`,
      mask: (n, cls) => `Vença ${n} partidas na classe ${cls}`,
      legend: (n, cls) => `Vença ${n} partidas no Difícil na classe ${cls}`,
    },
    onlineTitle: "Jogar com amigos",
    onlineIntro:
      "De 2 a 4 pessoas, todas contra todas. O computador completa as quatro gangues. Você cria a sala, copia o convite e manda. Quem abrir o link já entra.",
    onlineHost: "Criar sala",
    onlineJoin: "Recebi um convite",
    onlineCreating: "Preparando...",
    onlineSendInvite: "1. Mande um convite para cada amigo",
    onlinePasteReply: "2. Cole aqui a resposta de cada um",
    onlinePasteInvite: "Cole aqui o convite que você recebeu",
    onlineSendReply: "Mande esta resposta de volta para quem convidou você",
    onlineCopyInvite: "Copiar convite",
    onlineCopyAnother: "Copiar outro convite",
    onlineCopyReply: "Copiar resposta",
    onlineCopied: "Copiado!",
    onlineCopyFailed:
      "O navegador não deixou copiar. O texto está marcado: aperte Ctrl+C.",
    onlinePasteHere: "Clique aqui e aperte Ctrl+V",
    onlineBack: "Voltar",
    onlineAgain: "Tentar de novo",
    onlineOneLink: "O mesmo link serve para todos. Quem abrir entra na sala.",
    onlineUseCode: "Não funcionou? Convidar por código",
    onlineUseLink: "Voltar ao convite por link",
    onlineNoPost:
      "O serviço que abre a sala pelo link não respondeu. Por código funciona:",
    onlineEntering: "Entrando na sala...",
    onlineRefused: {
      service:
        "O serviço que abre a sala pelo link não respondeu. Tente de novo, ou peça um convite por código.",
      nobody:
        "Ninguém respondeu nessa sala. Ela pode ter fechado: confira com quem convidou você.",
      full: "Essa sala está cheia.",
      network:
        "A sala respondeu, mas a rede não deixou conectar. Algumas redes (de empresa ou de celular) bloqueiam.",
    },
    onlineConnecting: "Conectando...",
    onlineReplyWait:
      "Esperando quem convidou colar a resposta. Não feche esta página.",
    onlineBadCode:
      "Esse não é o texto certo. Copie de novo, inteiro. Se não adiantar, recarreguem a página (Ctrl+F5) e façam um convite novo.",
    onlineFailed:
      "Não deu para conectar. Algumas redes (de empresa ou de celular) não deixam. Tentem de novo com um convite novo.",
    onlineLost: "A sala fechou: a conexão com quem a criou caiu.",
    onlineVersion:
      "Tem gente com outra versão do jogo. Todos precisam recarregar a página (Ctrl+F5).",
    onlineYou: "Você",
    onlineOwner: "Dono da sala",
    onlineFriend: "Amigo",
    onlineComputer: "Computador",
    onlineOtherVersion: "Outra versão",
    onlineAway: (who) => `${who} (em partida)`,
    onlineFree: "Livre",
    onlineClasses:
      "Vocês podem repetir a classe. O computador joga com as que ninguém escolheu, e as cores são sorteadas no começo.",
    onlineEmpty: "Falta pelo menos um amigo para começar.",
    onlineFull: "Sala cheia!",
    onlineHostRules: "Quem criou a sala escolhe o modo e a dificuldade.",
    onlineStart: "Começar",
    onlineFriendAway: "Esperando todos voltarem da partida...",
    onlineWaitHost: "Esperando o dono da sala começar...",
    onlineLeave: "Sair da sala",
    onlineRoom: "Voltar para a sala",
    onlineNoPause: "A partida continua: com amigos não dá para pausar.",
    onlineLeft: (gang) =>
      `Quem jogava com a ${gang} saiu. O computador assumiu.`,
    onlineDesync: (gang) =>
      `A partida da ${gang} se separou da sua. O computador assumiu.`,
    onlineAlone: "A sala caiu. Agora é você contra o computador.",
    onlineWaiting: (gang) => `Esperando a ${gang}...`,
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
    coach: {
      step: (now, total) => `Lesson ${now} of ${total}`,
      skip: "Skip lesson",
      quit: "Leave",
      praise: ["Nice!", "That's it!", "Well done!", "Just like that!"],
      lessons: {
        look: {
          title: "Take a look around",
          body: "Use WASD, the arrow keys, or push the mouse against the screen edge. Lost your base? Press H.",
        },
        zoom: {
          title: "Get closer",
          body: "Turn the mouse wheel to zoom in and out.",
        },
        select: {
          title: "Gather the crew",
          body: "Hold the left button and drag a box around your fighters.",
        },
        move: {
          title: "Let's walk",
          body: "With the crew selected, right-click the golden circle.",
        },
        fight: {
          title: "First fight",
          body: "Rivals on the avenue! Right-click one of them.",
        },
        charge: {
          title: "Charge ahead",
          body: "Press F and click further ahead: the crew goes there and fights whoever gets in the way.",
        },
        shop: {
          title: "Shopping time",
          body: "Every knockout pays coins. Open the shop with B and buy an item: the whole gang wears it.",
        },
        groups: {
          title: "A crew on a key",
          body: "Select some fighters and press Ctrl + 1. From then on, just press 1 to call them.",
        },
        minimap: {
          title: "The whole city",
          body: "Click the pink square on the minimap, in the corner, to jump straight there.",
        },
        arcade: {
          title: "Take the arcade",
          body: "Bring this crew next to the building and stay around it. Whoever owns it keeps earning coins.",
        },
        siege: {
          title: "Bring the base down",
          body: "Select the crew and right-click the rival base. No base, no more fighters for them!",
        },
      },
    },
    learn: "Tutorial",
    learnFirst: "New here? Learn in 3 minutes",
    learnedTitle: "You're ready!",
    learnedTips: [
      "The last gang standing wins: bring the bases down and knock out whoever is left.",
      "Don't leave your base alone, and shop whenever you can.",
    ],
    learnedPlay: "Play for real",
    classes: { snake: "Snake", wolf: "Wolf", bull: "Bull", dragon: "Dragon" },
    classInfo: {
      snake: "Many and fragile. Wins by numbers.",
      wolf: "A balanced pack: not too many, not too strong.",
      bull: "Few and sturdy.",
      dragon: "Rare and brutal: few, but each one takes a beating.",
    },
    colorNote: "Your gang color is drawn at random every match.",
    introYou: "Your class",
    introColor: (gang) => `Today you are the ${gang} gang`,
    introWatch: "Today's gangs",
    difficulties: { easy: "Easy", normal: "Normal", hard: "Hard" },
    you: "you",
    units: (n) => `${n} ${n === 1 ? "fighter" : "fighters"}`,
    destroyed: "base destroyed",
    eliminated: "eliminated",
    wins: (gang) => `The ${gang} gang wins!`,
    draw: "Draw: nobody is left",
    alarmTitle: "Your base is under attack!",
    alarmGo: "View",
    list: (names) => joined(names, "and"),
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
    difficulty: "Difficulty",
    language: "Language",
    mode: "Mode",
    modeNormal: "Normal",
    modeBlackout: "Blackout",
    blackoutInfo:
      "Blackout: nobody sees the map, only what is near their own fighters.",
    play: "Play",
    playOnline: "Play online",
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
    chartTitle: "Strength of each gang",
    chartNote: "In Snake fighters: 1 Dragon is worth 4",
    chartFell: "base destroyed",
    colGang: "Gang",
    colClass: "Class",
    colBorn: "Spawned",
    colLost: "Died",
    trophiesTitle: "Trophies",
    trophyUnlocked: "Trophy unlocked",
    trophies: {
      firstWin: { name: "Street owner", how: () => "Win a match" },
      snakeWin: { name: "Venom", how: () => "Win as the Snake" },
      wolfWin: { name: "Wolf pack", how: () => "Win as the Wolf" },
      bullWin: { name: "Stampede", how: () => "Win as the Bull" },
      dragonWin: { name: "Fire breath", how: () => "Win as the Dragon" },
      allClasses: {
        name: "Four crowns",
        how: () => "Win with all four classes",
      },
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
    looksTitle: "Looks",
    lookUnlocked: "Look unlocked",
    lookWear: "Wear",
    lookWearing: "Wearing",
    lookPlain: "The usual",
    lookNames: {
      snake: {
        none: "Street kid",
        band: "Serpent Band",
        mask: "Venom Fangs",
        legend: "King Cobra",
      },
      wolf: {
        none: "Street kid",
        band: "Pack Band",
        mask: "Steel Jaw",
        legend: "Winter Wolf",
      },
      bull: {
        none: "Street kid",
        band: "Ring Band",
        mask: "Bull Fury",
        legend: "Neon Bull",
      },
      dragon: {
        none: "Street kid",
        band: "Dragon Band",
        mask: "Dragon Jaw",
        legend: "Imperial Dragon",
      },
    },
    lookHow: {
      band: (n) => `Play ${n} matches to the end`,
      mask: (n, cls) => `Win ${n} matches as ${cls}`,
      legend: (n, cls) => `Win ${n} matches on Hard as ${cls}`,
    },
    onlineTitle: "Play with friends",
    onlineIntro:
      "2 to 4 people, everyone against everyone. The computer fills the remaining gangs. Create the room, copy the invite and send it. Whoever opens the link is in.",
    onlineHost: "Create room",
    onlineJoin: "I got an invite",
    onlineCreating: "Preparing...",
    onlineSendInvite: "1. Send one invite to each friend",
    onlinePasteReply: "2. Paste each reply here",
    onlinePasteInvite: "Paste the invite you received",
    onlineSendReply: "Send this reply back to whoever invited you",
    onlineCopyInvite: "Copy invite",
    onlineCopyAnother: "Copy another invite",
    onlineCopyReply: "Copy reply",
    onlineCopied: "Copied!",
    onlineCopyFailed:
      "The browser blocked copying. The text is selected: press Ctrl+C.",
    onlinePasteHere: "Click here and press Ctrl+V",
    onlineBack: "Back",
    onlineAgain: "Try again",
    onlineOneLink: "One link for everyone. Whoever opens it joins the room.",
    onlineUseCode: "Not working? Invite with a code",
    onlineUseLink: "Back to the invite link",
    onlineNoPost:
      "The service that opens the room by link did not answer. A code works:",
    onlineEntering: "Joining the room...",
    onlineRefused: {
      service:
        "The service that opens the room by link did not answer. Try again, or ask for an invite code.",
      nobody:
        "Nobody answered in that room. It may have closed: check with whoever invited you.",
      full: "That room is full.",
      network:
        "The room answered, but the network blocked the connection. Some networks (work or mobile) do.",
    },
    onlineConnecting: "Connecting...",
    onlineReplyWait: "Waiting for the reply to be pasted. Keep this page open.",
    onlineBadCode:
      "That is not the right text. Copy it again, all of it. If that fails, reload the page (Ctrl+F5) and use a new invite.",
    onlineFailed:
      "Could not connect. Some networks (work or mobile) block it. Try again with a new invite.",
    onlineLost: "The room closed: the connection to its owner was lost.",
    onlineVersion:
      "Someone is on a different version of the game. Everyone needs to reload the page (Ctrl+F5).",
    onlineYou: "You",
    onlineOwner: "Room owner",
    onlineFriend: "Friend",
    onlineComputer: "Computer",
    onlineOtherVersion: "Other version",
    onlineAway: (who) => `${who} (in a match)`,
    onlineFree: "Free",
    onlineClasses:
      "Two people can pick the same class. The computer plays the ones nobody picked, and colors are drawn when the match starts.",
    onlineEmpty: "You need at least one friend to start.",
    onlineFull: "Room full!",
    onlineHostRules: "Whoever created the room picks the mode and difficulty.",
    onlineStart: "Start",
    onlineFriendAway: "Waiting for everyone to leave the match...",
    onlineWaitHost: "Waiting for the room owner to start...",
    onlineLeave: "Leave room",
    onlineRoom: "Back to the room",
    onlineNoPause: "The match goes on: no pausing with friends.",
    onlineLeft: (gang) =>
      `Whoever played ${gang} left. The computer took over.`,
    onlineDesync: (gang) =>
      `The ${gang} match drifted away from yours. The computer took over.`,
    onlineAlone: "The room is gone. Now it is you against the computer.",
    onlineWaiting: (gang) => `Waiting for ${gang}...`,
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
function joined(names: readonly string[], and: string): string {
  if (names.length < 2) return names.join();
  return `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
