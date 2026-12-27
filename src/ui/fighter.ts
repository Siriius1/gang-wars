// Desenho dos bonecos: um esqueleto de lado montado com peças pintadas
// (cabeça, tronco, quadril, braços e pernas em duas partes, punhos e pés).
// As poses vêm do pose.ts; aqui cada osso ganha a peça dele.
//
// Montar um boneco são umas 15 imagens giradas, e com 600 bonecos isso
// pesaria. Então cada quadro de cada movimento é montado uma vez, guardado
// numa folha (atlas), e daí em diante um boneco custa uma imagem só. É a
// técnica clássica de sprite, com a folha gerada na hora pelo próprio jogo:
// uma roupa nova da loja cria os quadros dela sozinha.

import type { ClassId, GangId } from "../sim/types";
import grayArt from "./assets/fighters/gray.webp";
import grayTurnArt from "./assets/fighters/gray-turn.webp";
import greenArt from "./assets/fighters/green.webp";
import greenTurnArt from "./assets/fighters/green-turn.webp";
import handsArt from "./assets/fighters/hands.webp";
import jacketsArt from "./assets/fighters/jackets.webp";
import jacketsTurnArt from "./assets/fighters/jackets-turn.webp";
import purpleArt from "./assets/fighters/purple.webp";
import purpleTurnArt from "./assets/fighters/purple-turn.webp";
import redArt from "./assets/fighters/red.webp";
import redTurnArt from "./assets/fighters/red-turn.webp";
import type { Gear } from "./gear";
import type { EarnedLook, Worn } from "./looks";
import { GANG_STYLE } from "./palette";
import { drawGround } from "./sprites";
import { viewAt, viewOf, VIEWS, type View } from "./heading";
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
  walkPose,
  type Pose,
} from "./pose";

/** Altura do boneco em pixels do mundo, do pé ao topo da cabeça. */
export const FIGHTER_HEIGHT = 45;

// ------------------------------------------------------------- as peças

type SheetName = GangId | `${GangId}Turn` | "hands" | "jackets" | "jacketsTurn";

const SHEETS: Record<SheetName, { url: string; width: number }> = {
  // width: largura da folha original, em que os números abaixo foram medidos.
  green: { url: greenArt, width: 1536 },
  gray: { url: grayArt, width: 1536 },
  purple: { url: purpleArt, width: 1536 },
  red: { url: redArt, width: 1536 },
  // De frente e de costas: cabeça, tronco e quadril.
  greenTurn: { url: greenTurnArt, width: 1536 },
  grayTurn: { url: grayTurnArt, width: 1536 },
  purpleTurn: { url: purpleTurnArt, width: 1536 },
  redTurn: { url: redTurnArt, width: 1536 },
  hands: { url: handsArt, width: 1536 },
  jackets: { url: jacketsArt, width: 1254 },
  jacketsTurn: { url: jacketsTurnArt, width: 1536 },
};

/**
 * As cabeças com visual, uma folha por classe e cor: 5 vistas por linha, uma
 * linha por visual.
 */
const LOOK_URLS = import.meta.glob<string>("./assets/looks/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});

type XY = readonly [x: number, y: number];

/** Uma peça: onde está na folha, onde ela prende e para onde aponta. */
type Piece = {
  sheet: SheetName | "gang" | "turn" | "looks";
  /** De qual classe é a cabeça com visual. */
  cls?: ClassId;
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

/** Tronco e quadril de frente e de costas (folhas *-turn). */
const TURNED: Record<"front" | "back", { torso: Piece; pelvis: Piece }> = {
  front: {
    torso: {
      sheet: "turn",
      rect: [34, 548, 316, 440],
      pivot: [192, 944],
      scale: 1.02,
    },
    pelvis: {
      sheet: "turn",
      rect: [798, 658, 324, 222],
      pivot: [960, 700],
      scale: 0.92,
    },
  },
  back: {
    torso: {
      sheet: "turn",
      rect: [415, 548, 316, 440],
      pivot: [573, 943],
      scale: 1.02,
    },
    pelvis: {
      sheet: "turn",
      rect: [1182, 658, 324, 222],
      pivot: [1344, 700],
      scale: 0.92,
    },
  },
};

/** A jaqueta da loja de frente (linha de cima) ou de costas (de baixo). */
function jacketTurned(level: number, side: "front" | "back"): Piece {
  const x = 256 + 512 * (level - 1);
  const bottom = side === "front" ? 462 : 974;
  return {
    sheet: "jacketsTurn",
    rect: [x - 168, bottom - 436, 336, 448],
    pivot: [x, bottom - 34],
    scale: 1.02,
  };
}

const HEAD_BACK: Piece = {
  sheet: "turn",
  rect: [1222, 120, 240, 260],
  pivot: [1342, 337],
  scale: 1.3,
};
const HEAD_BACK_SIDE: Piece = {
  sheet: "turn",
  rect: [832, 120, 240, 260],
  pivot: [955, 336],
  scale: 1.3,
};
const HEAD_FRONT_SIDE: Piece = {
  sheet: "turn",
  rect: [452, 120, 260, 260],
  pivot: [572, 336],
  scale: 1.3,
};
const HEAD_FRONT: Piece = {
  sheet: "turn",
  rect: [76, 120, 240, 260],
  pivot: [196, 338],
  scale: 1.3,
};

/** Uma cabeça por vista, de costas (-VIEWS) até de frente (VIEWS). */
const HEADS: readonly Piece[] = [
  HEAD_BACK,
  HEAD_BACK_SIDE,
  HEAD_BACK_SIDE,
  BODY.head,
  BODY.head,
  HEAD_FRONT_SIDE,
  HEAD_FRONT_SIDE,
  HEAD_FRONT_SIDE,
  HEAD_FRONT,
];

/** A coluna de cada vista de HEADS na folha de visuais. */
const LOOK_COLUMNS = [4, 3, 3, 2, 2, 1, 1, 1, 0];
const LOOK_W = 1536;
const LOOK_CELL = { w: 307, h: 341 };

/** A mesma cabeça, com o visual. Todas prendem no mesmo ponto da célula. */
function lookHead(worn: Exclude<Worn, "none">, view: number): Piece {
  const [cls, look] = worn.split("-") as [ClassId, EarnedLook];
  const column = LOOK_COLUMNS[view + VIEWS] ?? 2;
  const x = column * LOOK_CELL.w;
  const y = { band: 0, mask: 1, legend: 2 }[look] * LOOK_CELL.h;
  return {
    sheet: "looks",
    cls,
    rect: [x, y, LOOK_CELL.w, LOOK_CELL.h],
    pivot: [x + 154, y + 290],
    scale: 1.3,
  };
}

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
// Meia largura de ombros e quadril com o corpo todo de frente.
const SHOULDER_SPAN = 158;
const HIP_SPAN = 66;
/** O meio entre os ombros (e entre os quadris) na arte de lado. */
const SHOULDER_MID = (SHOULDER_N[0] + SHOULDER_F[0]) / 2;
const HIP_MID = (HIP_N[0] + HIP_F[0]) / 2;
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
      const levels = await loadLevels(SHEETS[name].url);
      if (levels.length) sheets.set(name, { levels, dark: levels.map(dimmed) });
    }),
  ).then(() => undefined);
  return loading;
}

async function loadLevels(url: string): Promise<HTMLCanvasElement[]> {
  const image = new Image();
  // Evento de carga, e não decode(): numa aba escondida, o decode() espera.
  const loaded = await new Promise<boolean>((done) => {
    image.onload = () => done(true);
    image.onerror = () => done(false);
    image.src = url;
  });
  return loaded ? halves(image) : [];
}

export function fightersReady(): boolean {
  return sheets.size === Object.keys(SHEETS).length;
}

/** As cabeças com os visuais ganhos, por classe e cor; null carregando. */
const lookSheets = new Map<string, HTMLCanvasElement[] | null>();

/**
 * O visual que já dá para desenhar. Cada folha só é baixada quando alguém usa
 * um visual dela: quem não tem nenhum não paga por eles.
 */
function readyLook(gang: GangId, look: Worn): Worn {
  if (look === "none") return look;
  const name = `${look.split("-")[0]}-${gang}`;
  const levels = lookSheets.get(name);
  if (levels === undefined) {
    lookSheets.set(name, null);
    void loadLevels(LOOK_URLS[`./assets/looks/${name}.webp`]!).then((made) =>
      lookSheets.set(name, made),
    );
  }
  return levels?.length ? look : "none";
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

// ------------------------------------------------------------- as vistas

type TurnPieces = { head: Piece; torso: Piece; pelvis: Piece };

/** Cabeça, tronco e quadril desta vista. Sem a arte dela, vale a de lado. */
function turnArt(
  gear: Gear,
  view: View,
): TurnPieces & { torsoSize: XY; pelvisSize: XY } {
  const { index } = view;
  const head =
    gear.look === "none"
      ? (HEADS[index + VIEWS] ?? BODY.head)
      : lookHead(gear.look, index);
  const jacket = JACKETS[gear.defense - 1];
  if (index > -2 && index < 2)
    return {
      head,
      torso: jacket?.torso ?? BODY.torso,
      pelvis: BODY.pelvis,
      torsoSize: [1, 1],
      pelvisSize: [1, 1],
    };
  // Entre o lado e a frente, a arte de frente (ou de costas) mais estreita:
  // é o que se vê de um corpo na diagonal.
  const side = index > 0 ? "front" : "back";
  const wide = Math.abs(index) === 2 ? 0.86 : 1;
  return {
    head,
    torso: jacket ? jacketTurned(gear.defense, side) : TURNED[side].torso,
    pelvis: TURNED[side].pelvis,
    torsoSize: [wide, 1],
    pelvisSize: [wide, 1],
  };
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
 * A altura do chão para esta pose. O corpo encosta nele pelo ponto mais
 * baixo: é isso que faz o quadril subir e descer sozinho na corrida.
 */
function groundOf(pose: Pose): number {
  const waist: Joint = { x: 0, y: 0 };
  const { lean, spin } = pose;
  let lowest = -Infinity;
  const touch = (p: Joint, radius: number): void => {
    lowest = Math.max(
      lowest,
      p.x * Math.sin(spin) + p.y * Math.cos(spin) + radius,
    );
  };
  for (const [hip, thigh, bend, tip] of [
    [HIP_N, pose.hipN, pose.kneeN, pose.footN],
    [HIP_F, pose.hipF, pose.kneeF, pose.footF],
  ] as const) {
    const shin = thigh - bend;
    const knee = along({ x: hip[0], y: hip[1] }, thigh, THIGH);
    const ankle = along(knee, shin, SHIN);
    const foot = tip + Math.min(0, shin) * 0.35;
    touch(turned(ankle, [HEEL, SOLE], -foot), 0);
    touch(turned(ankle, [TOE, SOLE], -foot), 0);
    if (spin !== 0) touch(knee, 70);
  }
  if (spin !== 0) {
    touch(waist, 105);
    touch(turned(waist, SHOULDER_N, lean), 95);
    touch(turned(turned(waist, NECK, lean), [10, -120], lean), 125);
  }
  return lowest;
}

/** Os tamanhos da folha de uma peça, e a largura em que ela foi medida. */
function sheetOf(
  piece: Piece,
  gang: GangId,
  far: boolean,
): { levels: HTMLCanvasElement[]; width: number } | null {
  if (piece.sheet === "looks") {
    const levels = lookSheets.get(`${piece.cls}-${gang}`);
    return levels?.length ? { levels, width: LOOK_W } : null;
  }
  const name: SheetName =
    piece.sheet === "gang"
      ? gang
      : piece.sheet === "turn"
        ? `${gang}Turn`
        : piece.sheet;
  const sheet = sheets.get(name);
  if (!sheet) return null;
  return {
    levels: far ? sheet.dark : sheet.levels,
    width: SHEETS[name].width,
  };
}

/** A vista de lado, a da arte original. */
const SIDE = viewAt(0);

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
  view: View = SIDE,
): Skeleton {
  // Primeiro o esqueleto de lado, que dá a altura do corpo; depois, a vista.
  const lowest = groundOf(pose);
  const { across, down, open } = view;
  const profile = view.index === 0;
  const waist: Joint = { x: 0, y: 0 };
  // Inclinar o corpo só aparece como giro de lado. De frente ou de costas,
  // vira altura: os ombros descem (vindo) ou sobem (indo).
  const lean = pose.lean * across;
  const sink = 300 * Math.sin(pose.lean) * down;
  const spread = (side: XY, mid: number, span: number, sign: number): XY =>
    profile ? side : [mid * across + sign * span * open, side[1]];
  const upperBody = (at: XY): Joint => {
    const p = turned(waist, at, lean);
    return { x: p.x, y: p.y + sink };
  };
  // Um pouco virado para longe, o tronco ainda é o de lado: os ombros ficam
  // onde a arte os tem, senão o buraco da manga aparece.
  const sideTorso = profile || view.index === -1;
  const shoulderN = upperBody(
    sideTorso
      ? SHOULDER_N
      : spread(SHOULDER_N, SHOULDER_MID, SHOULDER_SPAN, -1),
  );
  const shoulderF = upperBody(
    sideTorso ? SHOULDER_F : spread(SHOULDER_F, SHOULDER_MID, SHOULDER_SPAN, 1),
  );
  const neck = upperBody(profile ? NECK : [NECK[0] * across, NECK[1]]);
  const [hipNx, hipNy] = spread(HIP_N, HIP_MID, HIP_SPAN, -1);
  const [hipFx, hipFy] = spread(HIP_F, HIP_MID, HIP_SPAN, 1);
  const hipN: Joint = { x: hipNx, y: hipNy };
  const hipF: Joint = { x: hipFx, y: hipFy };
  /** Como along(), mas visto do ângulo da câmera. */
  const along = (from: Joint, angle: number, distance: number): Joint => {
    const ahead = Math.sin(angle) * distance;
    return {
      x: from.x + ahead * across,
      y: from.y + Math.cos(angle) * distance + ahead * down,
    };
  };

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
  if (Math.abs(view.index) >= 3) {
    // De lado, só dá para ver o braço ir para a frente. De frente, dá para
    // ver que ele também fecha: as mãos vêm para o meio do corpo. De costas,
    // só um pouco, para os punhos não sumirem; e braço erguido não fecha.
    const close = view.index > 0 ? 0.42 : 0.14;
    for (const [hand, upper, fore, side] of [
      [handN, pose.armN, foreN, Math.sign(open)],
      [handF, pose.armF, foreF, -Math.sign(open)],
    ] as const) {
      const ahead = Math.sin(upper) * UPPER_ARM + Math.sin(fore) * FOREARM;
      if (hand.y > shoulderN.y - 110)
        hand.x += side * Math.min(95, Math.max(0, ahead) * close);
    }
  }

  const { spin } = pose;
  ctx.save();
  ctx.translate(0, -lowest);
  ctx.rotate(spin);

  const draw = (
    piece: Piece,
    at: Joint,
    rotation: number,
    far: boolean,
    // Largura e altura, em cima da escala da peça.
    [wide, tall]: XY = [1, 1],
    // Giro da peça dentro dela mesma, antes de esticar (ossos).
    own = 0,
  ): void => {
    const found = sheetOf(piece, gang, far);
    if (!found) return;
    const { levels, width } = found;
    const [x, y, w, h] = piece.rect;
    const { scale } = piece;
    const full = levels[0]!.width / width;
    // Quanto a folha cheia seria reduzida: pega a menor que ainda sobra.
    let level = 0;
    let ratio = (scale * pixels) / full;
    while (ratio < 0.5 && level < levels.length - 1) {
      ratio *= 2;
      level++;
    }
    const source = levels[level]!;
    const k = source.width / width;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(rotation);
    ctx.scale(scale * wide, scale * tall);
    if (own !== 0) ctx.rotate(own);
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
  /** Peça de braço ou perna: vai de uma articulação à outra, encurtando. */
  const bone = (piece: Piece, from: Joint, to: Joint, far: boolean): void => {
    const end = piece.end ?? piece.pivot;
    const own = Math.atan2(end[0] - piece.pivot[0], end[1] - piece.pivot[1]);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const size = Math.hypot(dx, dy);
    // Apontando para a câmera, o osso some; a peça fica curta, mas inteira.
    const stretch = Math.max(0.3, size / (length(piece) * piece.scale));
    draw(piece, from, -Math.atan2(dx, dy), far, [1, stretch], own);
  };

  const jacket = JACKETS[gear.defense - 1];
  const fist = FISTS[gear.attack - 1] ?? BODY.fist;
  const shoe = SHOES[gear.speed - 1] ?? BODY.boot;
  const arm = (
    shoulder: Joint,
    elbow: Joint,
    hand: Joint,
    far: boolean,
  ): void => {
    const fore = Math.atan2(hand.x - elbow.x, hand.y - elbow.y);
    const reach = Math.hypot(hand.x - elbow.x, hand.y - elbow.y) || 1;
    // O punho vai antes da manga, que cobre o pulso; as luvas têm punho
    // próprio e vão por cima.
    const gloved = gear.attack > 0;
    // Vindo para a câmera, a ordem inverte: o punho é o que está mais perto.
    const coming = view.index >= 3 && hand.y < elbow.y + 60;
    if (coming) bone(jacket?.upperArm ?? BODY.upperArm, shoulder, elbow, far);
    if (!gloved && !coming) draw(fist, hand, -fore, far);
    bone(jacket?.forearm ?? BODY.forearm, elbow, hand, far);
    if (gloved) {
      const back = Math.min(26, reach * 0.3) / reach;
      const wrist = {
        x: hand.x + (elbow.x - hand.x) * back,
        y: hand.y + (elbow.y - hand.y) * back,
      };
      draw(fist, wrist, -fore, far);
    } else if (coming) draw(fist, hand, -fore, far, [1.12, 1.12]);
    if (!coming) bone(jacket?.upperArm ?? BODY.upperArm, shoulder, elbow, far);
  };
  // De frente, o pé aparece curto e com a ponta para baixo.
  const shoeSize: XY = [Math.max(0.58, across), 1];
  const leg = (
    hip: Joint,
    knee: Joint,
    ankle: Joint,
    foot: number,
    far: boolean,
  ): void => {
    draw(shoe, ankle, -foot * Math.max(0.3, across), far, shoeSize);
    bone(BODY.shin, knee, ankle, far);
    bone(BODY.thigh, hip, knee, far);
  };
  const armN = (): void => arm(shoulderN, elbowN, handN, false);
  const armF = (far: boolean): void => arm(shoulderF, elbowF, handF, far);
  const legN = (): void => leg(hipN, kneeN, ankleN, footN, false);
  const legF = (far: boolean): void => leg(hipF, kneeF, ankleF, footF, far);
  const parts = turnArt(gear, view);
  const trunk = (): void => {
    draw(parts.pelvis, waist, lean * 0.35, false, parts.pelvisSize);
    draw(
      parts.torso,
      { x: waist.x, y: waist.y + sink * 0.5 },
      lean,
      false,
      parts.torsoSize,
    );
  };
  const head = (): void =>
    draw(parts.head, neck, lean * 0.45 + pose.head * across, false);

  if (Math.abs(view.index) < 3) {
    // De lado ou na diagonal: o lado de longe atrás, o de perto na frente.
    armF(true);
    legF(true);
    legN();
    trunk();
    head();
    armN();
  } else {
    // De frente ou de costas: na frente fica o que está mais perto da câmera.
    const front = view.index > 0;
    const near = (ahead: number): boolean => (front ? ahead > 0 : ahead < 0);
    const nearArmN = near(Math.sin(pose.armN) + Math.sin(foreN));
    const nearArmF = near(Math.sin(pose.armF) + Math.sin(foreF));
    if (!nearArmN) armN();
    if (!nearArmF) armF(false);
    if (near(Math.sin(pose.hipN) - Math.sin(pose.hipF))) {
      legF(false);
      legN();
    } else {
      legN();
      legF(false);
    }
    trunk();
    head();
    if (nearArmN) armN();
    if (nearArmF) armF(false);
  }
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
  const look = readyLook(gang, gear.look);
  const skeleton = assemble(
    ctx,
    gang,
    { ...gear, look },
    pose,
    k * pixelsPerUnit,
  );
  after?.(skeleton);
  ctx.imageSmoothingQuality = smoothing;
  ctx.restore();
}

// ------------------------------------------------------ quadros guardados

export type Move =
  | "idle"
  | "run"
  | "walk"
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
  walk: 28,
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
const LOOPS: ReadonlySet<Move> = new Set([
  "idle",
  "run",
  "walk",
  "guard",
  "cheer",
]);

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
    case "walk":
      return walkPose(t);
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
const MAX_PAGES = 48;

type Page = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Quadros já pintados nesta folha, para apagar todos quando ela sair. */
  keys: string[];
  owner: Wardrobe;
  /** Quando foi usada por último, na contagem de desenhos. */
  usedAt: number;
};
type Cell = {
  page: Page;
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
  /** A folha que está sendo preenchida, e quantos quadros já tem. */
  open: Page | null;
  cells: Map<string, Cell>;
};

/** Uma coleção de quadros por gangue, roupa e resolução. */
const wardrobes = new Map<string, Wardrobe>();
/** Todas as folhas, de todas as coleções. */
const pages = new Set<Page>();
let draws = 0;
let scratch: [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;

function wardrobeOf(gang: GangId, gear: Gear, tier: number): Wardrobe {
  const key = `${gang}${gear.attack}${gear.defense}${gear.speed}${gear.look}:${tier}`;
  let wardrobe = wardrobes.get(key);
  if (!wardrobe) {
    wardrobe = {
      tier,
      cellW: Math.ceil(CELL_W * tier),
      cellH: Math.ceil(CELL_H * tier),
      open: null,
      cells: new Map(),
    };
    wardrobes.set(key, wardrobe);
  }
  return wardrobe;
}

/**
 * Uma folha limpa. No limite, reaproveita a que está há mais tempo sem uso
 * (roupa antiga, zoom antigo, ângulo raro): a memória tem teto certo, e o
 * que sair é pintado de novo se voltar a aparecer.
 */
function newPage(owner: Wardrobe): Page | null {
  let page: Page | null = null;
  if (pages.size >= MAX_PAGES) {
    for (const p of pages) if (!page || p.usedAt < page.usedAt) page = p;
  }
  if (page) {
    for (const key of page.keys) page.owner.cells.delete(key);
    if (page.owner.open === page) page.owner.open = null;
    page.ctx.clearRect(0, 0, PAGE, PAGE);
    page.keys = [];
    page.owner = owner;
    return page;
  }
  const made = canvasOf(PAGE, PAGE);
  if (!made) return null;
  page = { canvas: made[0], ctx: made[1], keys: [], owner, usedAt: draws };
  pages.add(page);
  return page;
}

function cellOf(
  wardrobe: Wardrobe,
  gang: GangId,
  gear: Gear,
  move: Move,
  frame: number,
  view: View,
): Cell | null {
  const key = `${move}${frame}:${view.index}`;
  const cached = wardrobe.cells.get(key);
  if (cached) return cached;

  const { cellW, cellH, tier } = wardrobe;
  const columns = Math.floor(PAGE / cellW);
  const perPage = columns * Math.floor(PAGE / cellH);
  if (!wardrobe.open || wardrobe.open.keys.length >= perPage)
    wardrobe.open = newPage(wardrobe);
  const page = wardrobe.open;
  if (!page) return null;
  const slot = page.keys.length;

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
  assemble(dctx, gang, gear, pose, k, view);

  const cell: Cell = {
    page,
    x: (slot % columns) * cellW,
    y: Math.floor(slot / columns) * cellH,
    dx: pose.dx * FIGHTER_HEIGHT * view.across,
    dy: (pose.dy - pose.dx * view.down) * FIGHTER_HEIGHT,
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
  // Dois contornos: por fora, na cor da gangue (com a jaqueta da loja,
  // é o que diz de quem é o boneco no meio da briga); por dentro, o escuro.
  const r = Math.max(0.55, 0.55 * tier);
  for (const [color, reach] of [
    [GANG_STYLE[gang].main, r * 2.7],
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

  page.keys.push(key);
  wardrobe.cells.set(key, cell);
  return cell;
}

/**
 * Desenha um quadro guardado com os pés em (x, y). `heading` é o ângulo para
 * onde o boneco olha, `sway` quanto o corpo pende (positivo = para a direita
 * da tela) e `pixels` é zoom × densidade da tela.
 */
export function drawFighter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  gang: GangId,
  dressed: Gear,
  move: Move,
  t: number,
  heading: number,
  sway: number,
  pixels: number,
): void {
  const tier =
    TIERS.find((v) => v >= pixels * 0.95) ?? TIERS[TIERS.length - 1]!;
  const look = readyLook(gang, dressed.look);
  const gear = look === dressed.look ? dressed : { ...dressed, look };
  const wardrobe = wardrobeOf(gang, gear, tier);
  // Caído, é sempre de lado: o corpo estirado não tem frente nem costas.
  const { view, mirrored } =
    move === "ko"
      ? { view: SIDE, mirrored: Math.cos(heading) < 0 }
      : viewOf(heading);
  const cell = cellOf(wardrobe, gang, gear, move, moveFrame(move, t), view);
  if (!cell) return;
  cell.page.usedAt = ++draws;
  const w = wardrobe.cellW / tier;
  const h = wardrobe.cellH / tier;
  const side = mirrored ? -1 : 1;
  const px = x + cell.dx * side;
  const py = y - cell.dy;
  // Desfaz a conta com a inversa, em vez de save/restore: com 600 bonecos
  // por quadro, guardar o estado inteiro do canvas pesa.
  const moved = mirrored || sway !== 0;
  if (moved) ctx.transform(side, 0, -sway, 1, px, py);
  ctx.drawImage(
    cell.page.canvas,
    cell.x,
    cell.y,
    wardrobe.cellW,
    wardrobe.cellH,
    (moved ? 0 : px) - w / 2,
    (moved ? 0 : py) - CELL_FOOT,
    w,
    h,
  );
  // Inversa de [side 0 -sway 1 px py], com side = ±1.
  if (moved)
    ctx.transform(side, 0, side * sway, 1, -side * (px + sway * py), -py);
}

/** Folhas em uso (para medir a memória). */
export function atlasPages(): number {
  return pages.size;
}
