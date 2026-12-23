// Desenho dos bonecos: um esqueleto de lado montado com peças pintadas
// (cabeça, tronco, quadril, braços e pernas em duas partes, punhos e pés).
// As poses vêm do pose.ts; aqui cada osso ganha a peça dele.
//
// Montar um boneco são umas 15 imagens giradas, e com 600 bonecos isso
// pesaria. Então cada quadro de cada movimento é montado uma vez, guardado
// numa folha (atlas), e daí em diante um boneco custa uma imagem só. É a
// técnica clássica de sprite, com a folha gerada na hora pelo próprio jogo:
// uma roupa nova da loja cria os quadros dela sozinha.

import type { GangId } from "../sim/types";
import grayArt from "./assets/fighters/gray.webp";
import greenArt from "./assets/fighters/green.webp";
import handsArt from "./assets/fighters/hands.webp";
import jacketsArt from "./assets/fighters/jackets.webp";
import purpleArt from "./assets/fighters/purple.webp";
import redArt from "./assets/fighters/red.webp";
import type { Gear } from "./gear";
import { GANG_STYLE } from "./palette";
import { drawGround } from "./sprites";
import {
  cheerPose,
  guardPose,
  hurtPose,
  idlePose,
  KO_SECONDS,
  koPose,
  runPose,
  STRIKES,
  strikePose,
  type Pose,
} from "./pose";

/** Altura do boneco em pixels do mundo, do pé ao topo da cabeça. */
export const FIGHTER_HEIGHT = 45;

// ------------------------------------------------------------- as peças

type SheetName = GangId | "hands" | "jackets";

const SHEETS: Record<SheetName, { url: string; width: number }> = {
  // width: largura da folha original, em que os números abaixo foram medidos.
  green: { url: greenArt, width: 1536 },
  gray: { url: grayArt, width: 1536 },
  purple: { url: purpleArt, width: 1536 },
  red: { url: redArt, width: 1536 },
  hands: { url: handsArt, width: 1536 },
  jackets: { url: jacketsArt, width: 1254 },
};

type XY = readonly [x: number, y: number];

/** Uma peça: onde está na folha, onde ela prende e para onde aponta. */
type Piece = {
  sheet: SheetName | "gang";
  /** x, y, largura e altura na folha. */
  rect: readonly [number, number, number, number];
  /** O ponto que prende na articulação de cima. */
  pivot: XY;
  /** A articulação de baixo (só nos ossos de braço e perna). */
  end?: XY;
  scale: number;
};

// As quatro folhas de gangue têm as peças nos mesmos lugares.
const BODY = {
  head: {
    sheet: "gang",
    rect: [100, 85, 290, 280],
    pivot: [228, 318],
    scale: 1.3,
  },
  torso: {
    sheet: "gang",
    rect: [465, 12, 305, 448],
    pivot: [632, 418],
    scale: 1,
  },
  pelvis: {
    sheet: "gang",
    rect: [140, 632, 330, 230],
    pivot: [310, 680],
    scale: 0.92,
  },
  upperArm: {
    sheet: "gang",
    rect: [876, 70, 200, 380],
    pivot: [985, 145],
    end: [972, 392],
    scale: 0.94,
  },
  forearm: {
    sheet: "gang",
    rect: [1230, 65, 150, 286],
    pivot: [1308, 122],
    end: [1318, 338],
    scale: 0.94,
  },
  fist: {
    sheet: "gang",
    rect: [1270, 334, 125, 112],
    pivot: [1322, 342],
    scale: 1.35,
  },
  thigh: {
    sheet: "gang",
    rect: [624, 526, 238, 460],
    pivot: [752, 610],
    end: [712, 920],
    scale: 0.88,
  },
  shin: {
    sheet: "gang",
    rect: [1076, 522, 192, 306],
    pivot: [1190, 585],
    end: [1160, 822],
    scale: 0.9,
  },
  boot: {
    sheet: "gang",
    rect: [1086, 812, 246, 186],
    pivot: [1160, 834],
    scale: 1.05,
  },
} as const satisfies Record<string, Piece>;

/** Jaquetas, por nível de defesa: tronco, manga de cima e antebraço. */
const JACKETS: readonly { torso: Piece; upperArm: Piece; forearm: Piece }[] = [
  {
    torso: {
      sheet: "jackets",
      rect: [104, 4, 266, 392],
      pivot: [250, 360],
      scale: 1.13,
    },
    upperArm: {
      sheet: "jackets",
      rect: [545, 28, 192, 364],
      pivot: [652, 100],
      end: [632, 348],
      scale: 1,
    },
    forearm: {
      sheet: "jackets",
      rect: [950, 50, 158, 340],
      pivot: [1036, 100],
      end: [1020, 362],
      scale: 1,
    },
  },
  {
    torso: {
      sheet: "jackets",
      rect: [100, 412, 272, 390],
      pivot: [250, 765],
      scale: 1.13,
    },
    upperArm: {
      sheet: "jackets",
      rect: [555, 424, 184, 378],
      pivot: [652, 512],
      end: [630, 758],
      scale: 1,
    },
    forearm: {
      sheet: "jackets",
      rect: [954, 462, 154, 338],
      pivot: [1036, 512],
      end: [1018, 772],
      scale: 1,
    },
  },
  {
    torso: {
      sheet: "jackets",
      rect: [100, 822, 272, 392],
      pivot: [250, 1175],
      scale: 1.13,
    },
    upperArm: {
      sheet: "jackets",
      rect: [540, 836, 204, 378],
      pivot: [652, 915],
      end: [628, 1170],
      scale: 1,
    },
    forearm: {
      sheet: "jackets",
      rect: [944, 870, 166, 340],
      pivot: [1036, 920],
      end: [1018, 1180],
      scale: 1,
    },
  },
];

/** Punhos, por nível de ataque: luva, soco inglês e soco com espinhos. */
const FISTS: readonly Piece[] = [
  {
    sheet: "hands",
    rect: [132, 98, 316, 354],
    pivot: [282, 160],
    scale: 0.56,
  },
  {
    sheet: "hands",
    rect: [604, 98, 332, 380],
    pivot: [766, 160],
    scale: 0.56,
  },
  {
    sheet: "hands",
    rect: [1078, 96, 336, 430],
    pivot: [1236, 160],
    scale: 0.58,
  },
];

/** Calçados, por nível de velocidade. */
const SHOES: readonly Piece[] = [
  {
    sheet: "hands",
    rect: [136, 606, 540, 320],
    pivot: [270, 672],
    scale: 0.56,
  },
  {
    sheet: "hands",
    rect: [802, 612, 606, 314],
    pivot: [945, 680],
    scale: 0.52,
  },
];

// O esqueleto, em unidades da folha de gangue, a partir da cintura.
const SHOULDER_N: XY = [-96, -282];
const SHOULDER_F: XY = [72, -272];
const NECK: XY = [6, -322];
const HIP_N: XY = [-38, 78];
const HIP_F: XY = [42, 74];
const length = (p: Piece): number =>
  p.end ? Math.hypot(p.end[0] - p.pivot[0], p.end[1] - p.pivot[1]) : 0;
const THIGH = length(BODY.thigh) * BODY.thigh.scale;
const SHIN = length(BODY.shin) * BODY.shin.scale;
const UPPER_ARM = length(BODY.upperArm) * BODY.upperArm.scale;
const FOREARM = length(BODY.forearm) * BODY.forearm.scale;
/** Do tornozelo até a sola, e da sola até o calcanhar e a ponta. */
const SOLE = 158;
const HEEL = -62;
const TOE = 168;
/** Altura do boneco em pé, para converter a altura pedida em escala. */
export const STANDING = SOLE + THIGH + SHIN + 78 + 322 + 270;

// ------------------------------------------------------------- as folhas

/**
 * Cada folha é guardada em vários tamanhos (metade, um quarto...): reduzir
 * uma imagem 15 vezes de uma vez só deixa a borda serrilhada.
 */
type Sheet = { levels: HTMLCanvasElement[]; dark: HTMLCanvasElement[] };

const sheets = new Map<SheetName, Sheet>();
let loading: Promise<void> | null = null;

/** Carrega as folhas uma vez; a promessa resolve mesmo se alguma falhar. */
export function loadFighters(): Promise<void> {
  loading ??= Promise.all(
    (Object.keys(SHEETS) as SheetName[]).map(async (name) => {
      const image = new Image();
      // Evento de carga, e não decode(): numa aba escondida, o decode() espera.
      const loaded = await new Promise<boolean>((done) => {
        image.onload = () => done(true);
        image.onerror = () => done(false);
        image.src = SHEETS[name].url;
      });
      if (!loaded) return;
      const levels = halves(image);
      if (levels.length) sheets.set(name, { levels, dark: levels.map(dimmed) });
    }),
  ).then(() => undefined);
  return loading;
}

export function fightersReady(): boolean {
  return sheets.size === Object.keys(SHEETS).length;
}

function canvasOf(
  w: number,
  h: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingQuality = "high";
  return [canvas, ctx];
}

function halves(image: HTMLImageElement): HTMLCanvasElement[] {
  const levels: HTMLCanvasElement[] = [];
  let source: CanvasImageSource = image;
  let w = image.naturalWidth;
  let h = image.naturalHeight;
  for (let i = 0; i < 4; i++) {
    const made = canvasOf(w, h);
    if (!made) break;
    made[1].drawImage(source, 0, 0, made[0].width, made[0].height);
    levels.push(made[0]);
    source = made[0];
    w /= 2;
    h /= 2;
  }
  return levels;
}

/** A mesma folha na sombra, para o braço e a perna do outro lado do corpo. */
function dimmed(level: HTMLCanvasElement): HTMLCanvasElement {
  const made = canvasOf(level.width, level.height);
  if (!made) return level;
  const [canvas, ctx] = made;
  ctx.drawImage(level, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = "rgba(10,8,30,0.42)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

// ------------------------------------------------------------- a montagem

export type Joint = { x: number; y: number };

/** Onde ficaram as mãos, em unidades do esqueleto (para o arco do arqueiro). */
export type Skeleton = {
  waist: Joint;
  handN: Joint;
  handF: Joint;
  shoulderN: Joint;
  shoulderF: Joint;
};

const along = (from: Joint, angle: number, distance: number): Joint => ({
  x: from.x + Math.sin(angle) * distance,
  y: from.y + Math.cos(angle) * distance,
});

const turned = (from: Joint, [x, y]: XY, angle: number): Joint => ({
  x: from.x + x * Math.cos(angle) - y * Math.sin(angle),
  y: from.y + x * Math.sin(angle) + y * Math.cos(angle),
});

/** Comprimento do braço esticado, do ombro ao punho. */
export const ARM_LENGTH = UPPER_ARM + FOREARM;

/** Onde ficam os ombros, a partir da cintura, com o tronco inclinado. */
export function shoulders(lean: number): { near: Joint; far: Joint } {
  const waist = { x: 0, y: 0 };
  return {
    near: turned(waist, SHOULDER_N, lean),
    far: turned(waist, SHOULDER_F, lean),
  };
}

/**
 * Os ângulos do braço para a mão chegar num ponto (cinemática inversa de
 * dois ossos: um triângulo com os três lados conhecidos).
 */
export function solveArm(
  shoulder: Joint,
  hand: Joint,
): { upper: number; elbow: number } {
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const d = Math.min(
    ARM_LENGTH * 0.999,
    Math.max(Math.abs(UPPER_ARM - FOREARM) + 1, Math.hypot(dx, dy)),
  );
  const cosElbow =
    (UPPER_ARM ** 2 + FOREARM ** 2 - d * d) / (2 * UPPER_ARM * FOREARM);
  const cosShoulder =
    (UPPER_ARM ** 2 + d * d - FOREARM ** 2) / (2 * UPPER_ARM * d);
  const toward = Math.atan2(dx, dy);
  return {
    upper: toward - Math.acos(Math.min(1, Math.max(-1, cosShoulder))),
    elbow: Math.PI - Math.acos(Math.min(1, Math.max(-1, cosElbow))),
  };
}

/**
 * Desenha o boneco com os pés em (0, 0), olhando para a direita, na escala do
 * esqueleto. `pixels` é quantos pixels de tela vale uma unidade, para
 * escolher a folha do tamanho certo.
 */
function assemble(
  ctx: CanvasRenderingContext2D,
  gang: GangId,
  gear: Gear,
  pose: Pose,
  pixels: number,
): Skeleton {
  const waist: Joint = { x: 0, y: 0 };
  const lean = pose.lean;
  const shoulderN = turned(waist, SHOULDER_N, lean);
  const shoulderF = turned(waist, SHOULDER_F, lean);
  const neck = turned(waist, NECK, lean);
  const hipN: Joint = { x: HIP_N[0], y: HIP_N[1] };
  const hipF: Joint = { x: HIP_F[0], y: HIP_F[1] };

  const kneeN = along(hipN, pose.hipN, THIGH);
  const kneeF = along(hipF, pose.hipF, THIGH);
  const shinN = pose.hipN - pose.kneeN;
  const shinF = pose.hipF - pose.kneeF;
  const ankleN = along(kneeN, shinN, SHIN);
  const ankleF = along(kneeF, shinF, SHIN);
  // O pé acompanha um pouco a canela quando ela vai para trás.
  const footN = pose.footN + Math.min(0, shinN) * 0.35;
  const footF = pose.footF + Math.min(0, shinF) * 0.35;

  const elbowN = along(shoulderN, pose.armN, UPPER_ARM);
  const elbowF = along(shoulderF, pose.armF, UPPER_ARM);
  const foreN = pose.armN + pose.elbowN;
  const foreF = pose.armF + pose.elbowF;
  const handN = along(elbowN, foreN, FOREARM);
  const handF = along(elbowF, foreF, FOREARM);

  // O corpo encosta no chão pelo ponto mais baixo, seja qual for a pose: é
  // isso que faz o quadril subir e descer sozinho na corrida.
  const { spin } = pose;
  let lowest = -Infinity;
  const touch = (p: Joint, radius: number): void => {
    lowest = Math.max(
      lowest,
      p.x * Math.sin(spin) + p.y * Math.cos(spin) + radius,
    );
  };
  for (const [ankle, foot] of [
    [ankleN, footN],
    [ankleF, footF],
  ] as const) {
    touch(turned(ankle, [HEEL, SOLE], -foot), 0);
    touch(turned(ankle, [TOE, SOLE], -foot), 0);
  }
  if (spin !== 0) {
    touch(waist, 105);
    touch(shoulderN, 95);
    touch(turned(neck, [10, -120], lean), 125);
    touch(kneeN, 70);
    touch(kneeF, 70);
  }

  ctx.save();
  ctx.translate(0, -lowest);
  ctx.rotate(spin);

  const draw = (
    piece: Piece,
    at: Joint,
    rotation: number,
    far: boolean,
    stretch = 1,
  ): void => {
    const name = piece.sheet === "gang" ? gang : piece.sheet;
    const sheet = sheets.get(name);
    if (!sheet) return;
    const [x, y, w, h] = piece.rect;
    const scale = piece.scale * stretch;
    const levels = far ? sheet.dark : sheet.levels;
    const full = levels[0]!.width / SHEETS[name].width;
    // Quanto a folha cheia seria reduzida: pega a menor que ainda sobra.
    let level = 0;
    let ratio = (scale * pixels) / full;
    while (ratio < 0.5 && level < levels.length - 1) {
      ratio *= 2;
      level++;
    }
    const source = levels[level]!;
    const k = source.width / SHEETS[name].width;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    ctx.drawImage(
      source,
      x * k,
      y * k,
      w * k,
      h * k,
      x - piece.pivot[0],
      y - piece.pivot[1],
      w,
      h,
    );
    ctx.restore();
  };
  /** Peça de braço ou perna: gira para apontar para o ângulo do osso. */
  const bone = (
    piece: Piece,
    at: Joint,
    angle: number,
    far: boolean,
    size: number,
  ): void => {
    const end = piece.end ?? piece.pivot;
    const own = Math.atan2(end[0] - piece.pivot[0], end[1] - piece.pivot[1]);
    draw(piece, at, own - angle, far, size / (length(piece) * piece.scale));
  };

  const jacket = JACKETS[gear.defense - 1];
  const fist = FISTS[gear.attack - 1] ?? BODY.fist;
  const shoe = SHOES[gear.speed - 1] ?? BODY.boot;
  const arm = (
    shoulder: Joint,
    elbow: Joint,
    hand: Joint,
    upper: number,
    fore: number,
    far: boolean,
  ): void => {
    // O punho vai antes da manga, que cobre o pulso; as luvas têm punho
    // próprio e vão por cima.
    const gloved = gear.attack > 0;
    if (!gloved) draw(fist, hand, -fore, far);
    bone(jacket?.forearm ?? BODY.forearm, elbow, fore, far, FOREARM);
    if (gloved) draw(fist, along(hand, fore, -26), -fore, far);
    bone(jacket?.upperArm ?? BODY.upperArm, shoulder, upper, far, UPPER_ARM);
  };
  const leg = (
    hip: Joint,
    knee: Joint,
    ankle: Joint,
    thigh: number,
    shin: number,
    foot: number,
    far: boolean,
  ): void => {
    draw(shoe, ankle, -foot, far);
    bone(BODY.shin, knee, shin, far, SHIN);
    bone(BODY.thigh, hip, thigh, far, THIGH);
  };

  arm(shoulderF, elbowF, handF, pose.armF, foreF, true);
  leg(hipF, kneeF, ankleF, pose.hipF, shinF, footF, true);
  leg(hipN, kneeN, ankleN, pose.hipN, shinN, footN, false);
  draw(BODY.pelvis, waist, lean * 0.35, false);
  draw(jacket?.torso ?? BODY.torso, waist, lean, false);
  draw(BODY.head, neck, lean * 0.45 + pose.head, false);
  arm(shoulderN, elbowN, handN, pose.armN, foreN, false);
  ctx.restore();

  const drop = (p: Joint): Joint => ({ x: p.x, y: p.y - lowest });
  return {
    waist: drop(waist),
    handN: drop(handN),
    handF: drop(handF),
    shoulderN: drop(shoulderN),
    shoulderF: drop(shoulderF),
  };
}

/**
 * Desenha uma pose qualquer direto no mundo, sem guardar quadro: para poucos
 * bonecos especiais (arqueiro, menu). `after` desenha por cima, ainda no
 * sistema do esqueleto (o arco, por exemplo).
 */
export function drawPose(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  gang: GangId,
  gear: Gear,
  pose: Pose,
  side: number,
  height: number,
  pixelsPerUnit: number,
  after?: (skeleton: Skeleton) => void,
): void {
  if (!fightersReady()) return;
  const k = height / STANDING;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side * k, k);
  ctx.translate((pose.dx * height) / k, -((pose.dy * height) / k));
  const smoothing = ctx.imageSmoothingQuality;
  ctx.imageSmoothingQuality = "high";
  const skeleton = assemble(ctx, gang, gear, pose, k * pixelsPerUnit);
  after?.(skeleton);
  ctx.imageSmoothingQuality = smoothing;
  ctx.restore();
}

// ------------------------------------------------------ quadros guardados

export type Move =
  | "idle"
  | "run"
  | "guard"
  | "strike0"
  | "strike1"
  | "strike2"
  | "strike3"
  | "hurt"
  | "ko"
  | "cheer";

/** Quantos quadros cada movimento tem guardados. */
const FRAMES: Record<Move, number> = {
  idle: 24,
  run: 32,
  guard: 20,
  strike0: 24,
  strike1: 24,
  strike2: 24,
  strike3: 24,
  hurt: 10,
  ko: 26,
  cheer: 24,
};

/** Movimentos que se repetem: o quadro depois do último é o primeiro. */
const LOOPS: ReadonlySet<Move> = new Set(["idle", "run", "guard", "cheer"]);

export function moveFrame(move: Move, t: number): number {
  const n = FRAMES[move];
  if (LOOPS.has(move)) return Math.floor((t - Math.floor(t)) * n) % n;
  return Math.min(n - 1, Math.max(0, Math.round(t * (n - 1))));
}

/** A pose de um quadro (t de 0 a 1 ao longo do movimento). */
export function movePose(move: Move, t: number): Pose {
  switch (move) {
    case "idle":
      return idlePose(t);
    case "run":
      return runPose(t);
    case "guard":
      return guardPose(t);
    case "hurt":
      return hurtPose(t);
    case "ko":
      return koPose(t * KO_SECONDS);
    case "cheer":
      return cheerPose(t);
    default: {
      const kind = Number(move.slice(-1));
      return strikePose(kind, t, (kind + 1) % STRIKES);
    }
  }
}

/** Resoluções guardadas, em pixels de tela por pixel do mundo. */
const TIERS = [1, 2, 3, 4.5, 6];
// O quadro cobre o boneco com sobra para braço, perna esticada e contorno.
const CELL_W = FIGHTER_HEIGHT * 1.9;
const CELL_H = FIGHTER_HEIGHT * 1.55;
const CELL_FOOT = FIGHTER_HEIGHT * 1.3;
const PAGE = 1024;
/** Memória máxima dos quadros, em folhas de 1024 × 1024 (4 MB cada). */
const MAX_PAGES = 44;

type Cell = {
  page: HTMLCanvasElement;
  x: number;
  y: number;
  /** Quanto o corpo avança (golpe) e sobe (pulo) neste quadro, em pixels. */
  dx: number;
  dy: number;
};
type Wardrobe = {
  tier: number;
  cellW: number;
  cellH: number;
  pages: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[];
  used: number;
  cells: Map<string, Cell>;
};

/** Uma coleção de quadros por gangue, roupa e resolução. */
const wardrobes = new Map<string, Wardrobe>();
let scratch: [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;

function wardrobeOf(gang: GangId, gear: Gear, tier: number): Wardrobe {
  const key = `${gang}${gear.attack}${gear.defense}${gear.speed}:${tier}`;
  let wardrobe = wardrobes.get(key);
  if (wardrobe) {
    // Usada agora: vai para o fim da fila (o começo é o que sai).
    wardrobes.delete(key);
  } else {
    wardrobe = {
      tier,
      cellW: Math.ceil(CELL_W * tier),
      cellH: Math.ceil(CELL_H * tier),
      pages: [],
      used: 0,
      cells: new Map(),
    };
  }
  wardrobes.set(key, wardrobe);
  return wardrobe;
}

function trimPages(): void {
  let pages = 0;
  for (const w of wardrobes.values()) pages += w.pages.length;
  for (const [key, w] of wardrobes) {
    if (pages <= MAX_PAGES || wardrobes.size <= 4) return;
    pages -= w.pages.length;
    wardrobes.delete(key);
  }
}

function cellOf(
  wardrobe: Wardrobe,
  gang: GangId,
  gear: Gear,
  move: Move,
  frame: number,
): Cell | null {
  const key = `${move}${frame}`;
  const cached = wardrobe.cells.get(key);
  if (cached) return cached;

  const { cellW, cellH, tier } = wardrobe;
  const columns = Math.floor(PAGE / cellW);
  const perPage = columns * Math.floor(PAGE / cellH);
  const slot = wardrobe.used % perPage;
  if (slot === 0) {
    const made = canvasOf(PAGE, PAGE);
    if (!made) return null;
    wardrobe.pages.push({ canvas: made[0], ctx: made[1] });
    trimPages();
  }
  const page = wardrobe.pages[wardrobe.pages.length - 1]!;

  // Monta num rascunho e carimba na folha com o contorno escuro em volta: é
  // o que separa o boneco do chão, principalmente os cinzas no asfalto.
  scratch ??= canvasOf(1, 1);
  if (!scratch) return null;
  const [draft, dctx] = scratch;
  if (draft.width !== cellW || draft.height !== cellH) {
    draft.width = cellW;
    draft.height = cellH;
  }
  dctx.setTransform(1, 0, 0, 1, 0, 0);
  dctx.clearRect(0, 0, cellW, cellH);
  dctx.imageSmoothingQuality = "high";
  const n = FRAMES[move];
  const pose = movePose(move, LOOPS.has(move) ? frame / n : frame / (n - 1));
  const k = (FIGHTER_HEIGHT * tier) / STANDING;
  dctx.translate(cellW / 2, CELL_FOOT * tier);
  dctx.scale(k, k);
  assemble(dctx, gang, gear, pose, k);

  const cell: Cell = {
    page: page.canvas,
    x: (slot % columns) * cellW,
    y: Math.floor(slot / columns) * cellH,
    dx: pose.dx * FIGHTER_HEIGHT,
    dy: pose.dy * FIGHTER_HEIGHT,
  };
  const { ctx } = page;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cell.x, cell.y, cellW, cellH);
  ctx.clip();
  // O anel da gangue vai no próprio quadro: é um desenho a menos por boneco.
  // Fica no lugar dos pés mesmo quando o corpo avança. Quem caiu não tem.
  if (move !== "ko") {
    ctx.save();
    ctx.translate(
      cell.x + cellW / 2 - cell.dx * tier,
      cell.y + (CELL_FOOT + cell.dy) * tier,
    );
    ctx.scale(tier, tier);
    drawGround(ctx, 0, 0, gang);
    ctx.restore();
  }
  ctx.shadowBlur = 0;
  // Dois contornos: por fora, fino, na cor da gangue (com a jaqueta da loja,
  // é o que diz de quem é o boneco no meio da briga); por dentro, o escuro.
  const r = Math.max(0.55, 0.55 * tier);
  for (const [color, reach] of [
    [GANG_STYLE[gang].main, r * 2],
    ["rgba(8,8,14,1)", r],
  ] as const) {
    ctx.shadowColor = color;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.shadowOffsetX = Math.cos(a) * reach;
      ctx.shadowOffsetY = Math.sin(a) * reach;
      ctx.drawImage(draft, cell.x, cell.y);
    }
  }
  ctx.shadowColor = "transparent";
  ctx.drawImage(draft, cell.x, cell.y);
  ctx.restore();

  wardrobe.used++;
  wardrobe.cells.set(key, cell);
  return cell;
}

/**
 * Desenha um quadro guardado com os pés em (x, y). `side` vai de −1 a 1 (o
 * boneco vira estreitando), `pixels` é zoom × densidade da tela.
 */
export function drawFighter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  gang: GangId,
  gear: Gear,
  move: Move,
  t: number,
  side: number,
  pixels: number,
): void {
  const tier =
    TIERS.find((v) => v >= pixels * 0.95) ?? TIERS[TIERS.length - 1]!;
  const wardrobe = wardrobeOf(gang, gear, tier);
  const frame = moveFrame(move, t);
  const cell = cellOf(wardrobe, gang, gear, move, frame);
  if (!cell) return;
  const w = wardrobe.cellW / tier;
  const h = wardrobe.cellH / tier;
  const px = x + cell.dx * side;
  const py = y - cell.dy;
  // Desfaz a virada com a conta inversa, em vez de save/restore: com 600
  // bonecos por quadro, guardar o estado inteiro do canvas pesa.
  const flipped = side < 0.999;
  // Nunca fica fino demais: no meio da virada ainda é um boneco.
  const s = Math.abs(side) < 0.35 ? 0.35 * Math.sign(side || 1) : side;
  if (flipped) {
    ctx.translate(px, 0);
    ctx.scale(s, 1);
  }
  ctx.drawImage(
    cell.page,
    cell.x,
    cell.y,
    wardrobe.cellW,
    wardrobe.cellH,
    (flipped ? 0 : px) - w / 2,
    py - CELL_FOOT,
    w,
    h,
  );
  if (flipped) {
    ctx.scale(1 / s, 1);
    ctx.translate(-px, 0);
  }
}
