// O que dá vida à cidade: árvores que balançam, postes, máquinas de bebida,
// bancos, lanternas, barcos na baía, pétalas, nuvens e pássaros.
//
// Nada aqui bloqueia o caminho: é só desenho, o motor não sabe que existe.
// Por isso os enfeites ficam nas beiradas, e quem tapa um boneco fica meio
// transparente. As posições são sorteadas uma vez, sempre iguais para a mesma
// cidade; o movimento é função do tempo, então a pausa para tudo.

import type { Light } from "./atmosphere";
import { roadRuns, TILE, type Building, type City } from "../sim/city";
import type { Octagon } from "../sim/map";
import { createRandom, type Random } from "../sim/random";
import type { Bounds } from "./camera";
import decorUrl from "./assets/city/decor.webp";
import { softBall } from "./effectsArt";

/** As peças da folha de arte, na ordem dela (4 por linha). */
const PIECES = [
  "sakura",
  "bentSakura",
  "green",
  "maple",
  "vending",
  "bench",
  "lamp",
  "lanterns",
  "fountain",
  "flowers",
  "torii",
  "stoneLantern",
  "fishingBoat",
  "cargoBoat",
  "crates",
  "pots",
] as const;
type PieceName = (typeof PIECES)[number];

/** Altura de cada peça no mundo, em pixels (o boneco tem 36). */
const HEIGHT: Record<PieceName, number> = {
  sakura: 74,
  bentSakura: 66,
  green: 70,
  maple: 70,
  vending: 34,
  bench: 21,
  lamp: 50,
  lanterns: 42,
  fountain: 74,
  flowers: 34,
  torii: 78,
  stoneLantern: 34,
  fishingBoat: 74,
  cargoBoat: 62,
  crates: 32,
  pots: 21,
};

const TREES: ReadonlySet<PieceName> = new Set([
  "sakura",
  "bentSakura",
  "green",
  "maple",
]);

/** Cor das pétalas e folhas que cada árvore solta. */
const PETALS: Partial<Record<PieceName, string>> = {
  sakura: "#ffc4dc",
  bentSakura: "#ff86b4",
  maple: "#ff8a35",
};

export type Prop = {
  piece: PieceName;
  /** O pé da peça, no mundo. */
  x: number;
  y: number;
  /** Tamanho em relação ao normal, e se está virada. */
  size: number;
  flip: boolean;
  /** Sorteio fixo, para cada uma balançar no próprio ritmo. */
  phase: number;
  /** Quanto aparece agora (some um pouco quando tapa um boneco). */
  alpha: number;
};

// ------------------------------------------------------------ a arte

type Art = {
  /** A mesma peça em tamanhos cada vez menores, para reduzir sem serrilhar. */
  levels: HTMLCanvasElement[];
  /** Largura ÷ altura da peça, já sem a borda vazia. */
  ratio: number;
};

const art = new Map<PieceName, Art>();
let started = false;

/** Carrega a folha e recorta as peças. onReady: quando dá para desenhar. */
export function loadDecor(onReady: () => void): void {
  if (started) {
    if (art.size) onReady();
    return;
  }
  started = true;
  const image = new Image();
  image.onload = () => {
    cutPieces(image);
    onReady();
  };
  image.src = decorUrl;
}

function cutPieces(image: HTMLImageElement): void {
  const sheet = document.createElement("canvas");
  sheet.width = image.naturalWidth;
  sheet.height = image.naturalHeight;
  const c = sheet.getContext("2d", { willReadFrequently: true });
  if (!c) return;
  c.drawImage(image, 0, 0);
  const cell = sheet.width / 4;
  PIECES.forEach((name, i) => {
    const x0 = (i % 4) * cell;
    const y0 = Math.floor(i / 4) * cell;
    const box = opaqueBox(c.getImageData(x0, y0, cell, cell));
    if (!box) return;
    const levels: HTMLCanvasElement[] = [];
    let w = box.w;
    let h = box.h;
    let source: HTMLCanvasElement = sheet;
    let sx = x0 + box.x;
    let sy = y0 + box.y;
    for (let k = 0; k < 4; k++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w));
      canvas.height = Math.max(1, Math.round(h));
      const g = canvas.getContext("2d");
      if (!g) return;
      g.imageSmoothingQuality = "high";
      const from = k === 0 ? box : { w: source.width, h: source.height };
      g.drawImage(
        source,
        sx,
        sy,
        from.w,
        from.h,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      levels.push(canvas);
      source = canvas;
      sx = sy = 0;
      w /= 2;
      h /= 2;
    }
    art.set(name, { levels, ratio: box.w / box.h });
  });
}

/** O menor retângulo com tudo que não é transparente. */
function opaqueBox(
  data: ImageData,
): { x: number; y: number; w: number; h: number } | null {
  const { width, height, data: px } = data;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3]! < 60) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/** Desenha uma peça com o pé em (x, y). skew inclina a copa (vento). */
function drawPiece(
  ctx: CanvasRenderingContext2D,
  name: PieceName,
  x: number,
  y: number,
  height: number,
  flip: boolean,
  skew: number,
  pixels: number,
): void {
  const piece = art.get(name);
  if (!piece) return;
  const wanted = height * pixels;
  let level = 0;
  while (
    level < piece.levels.length - 1 &&
    piece.levels[level + 1]!.height >= wanted
  )
    level++;
  const w = height * piece.ratio;
  // Sem save/restore (pesa com centenas por quadro): a conta inversa desfaz.
  const f = flip ? -1 : 1;
  ctx.transform(f, 0, skew, 1, x, y);
  ctx.drawImage(piece.levels[level]!, -w / 2, -height, w, height);
  ctx.transform(f, 0, -skew * f, 1, (skew * y - x) * f, -y);
}

// --------------------------------------------------------- onde fica o quê

export type Rect = { x: number; y: number; w: number; h: number };

/** Os retângulos cheios de um tipo de casa (praças, parques), em pixels. */
export function areasOf(city: City, kind: number): Rect[] {
  const { cols, tile, tiles } = city;
  const seen = new Uint8Array(tiles.length);
  const found: Rect[] = [];
  for (let start = 0; start < tiles.length; start++) {
    if (tiles[start] !== kind || seen[start]) continue;
    const stack = [start];
    seen[start] = 1;
    let [x0, y0, x1, y1, count] = [cols, cols, 0, 0, 0];
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % cols;
      const y = (i - x) / cols;
      count++;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      const next = [
        x > 0 ? i - 1 : -1,
        x < cols - 1 ? i + 1 : -1,
        i - cols,
        i + cols,
      ];
      for (const n of next) {
        if (n < 0 || n >= tiles.length || seen[n] || tiles[n] !== kind)
          continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    // Parque cortado pela baía não é um retângulo cheio: fica de fora.
    if (count === (x1 - x0 + 1) * (y1 - y0 + 1))
      found.push({
        x: x0 * tile,
        y: y0 * tile,
        w: (x1 - x0 + 1) * tile,
        h: (y1 - y0 + 1) * tile,
      });
  }
  return found;
}

/** Praças sem base: as do centro, que ganham mosaico e canteiros. */
export function openPlazas(city: City, bases: readonly Rect[]): Rect[] {
  return areasOf(city, TILE.plaza).filter(
    (p) =>
      !bases.some(
        (b) => b.x > p.x && b.x < p.x + p.w && b.y > p.y && b.y < p.y + p.h,
      ),
  );
}

/** A praça central inteira, com o marco no meio (undefined sem marco). */
export function centralSquare(city: City): Rect | undefined {
  const mark = city.landmark;
  if (!mark) return undefined;
  const t = city.tile;
  const plaza = (x: number, y: number): boolean =>
    city.tiles[Math.floor(y / t) * city.cols + Math.floor(x / t)] ===
    TILE.plaza;
  let top = mark.y;
  while (plaza(mark.x + 1, top - 1)) top -= t;
  let left = mark.x;
  while (plaza(left - 1, mark.y + 1)) left -= t;
  return {
    x: left,
    y: top,
    w: (mark.x - left) * 2 + mark.w,
    h: (mark.y - top) * 2 + mark.h,
  };
}

/** Centro das quatro bases como retângulos sem tamanho (para openPlazas). */
export function baseSpots(map: Octagon, offset: number): Rect[] {
  const d = map.size * offset;
  return [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy) => ({
      x: map.center + sx * d,
      y: map.center + sy * d,
      w: 0,
      h: 0,
    })),
  );
}

export function placeProps(city: City, plazas: readonly Rect[]): Prop[] {
  const props: Prop[] = [];
  const random = createRandom(4242);
  const add = (
    piece: PieceName,
    x: number,
    y: number,
    size = 0.92 + random.next() * 0.16,
    flip = random.next() < 0.5,
  ): void => {
    props.push({
      piece,
      x,
      y,
      size,
      flip,
      phase: random.next() * 10,
      alpha: 1,
    });
  };
  const t = city.tile;

  streetProps(city, random, add);

  for (const p of plazas) {
    // Cerejeiras nas quinas, canteiros no meio dos lados, bancos entre eles.
    const e = 46;
    for (const [fx, fy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const x = fx ? p.x + p.w - e : p.x + e;
      const y = fy ? p.y + p.h - e + 18 : p.y + e + 26;
      add(fx === fy ? "sakura" : "bentSakura", x, y, 1.12, fx === 1);
    }
    add("flowers", p.x + p.w / 2, p.y + 40, 1, false);
    add("flowers", p.x + p.w / 2, p.y + p.h - 16, 1, true);
    for (const x of [p.x + p.w * 0.3, p.x + p.w * 0.7]) {
      add("bench", x, p.y + 36, 1, x < p.x + p.w / 2);
    }
  }

  const square = centralSquare(city);
  if (square) squareProps(square, add);

  const parks = areasOf(city, TILE.park);
  const inFullPark = (x: number, y: number): boolean =>
    parks.some(
      (p) =>
        Math.min(p.w, p.h) >= 4 * t &&
        x >= p.x &&
        x < p.x + p.w &&
        y >= p.y &&
        y < p.y + p.h,
    );
  for (const [i, p] of parks.entries()) {
    if (Math.min(p.w, p.h) < 4 * t) continue;
    parkProps(p, i, random, add);
  }
  // Parques pequenos ou cortados pela baía: árvores soltas.
  for (let y = 0; y < city.cols; y++) {
    for (let x = 0; x < city.cols; x++) {
      if (city.tiles[y * city.cols + x] !== TILE.park) continue;
      if (inFullPark(x * t, y * t) || random.next() < 0.45) continue;
      const kinds = ["green", "green", "sakura", "maple"] as const;
      add(
        kinds[Math.floor(random.next() * kinds.length)]!,
        x * t + 25 + random.next() * 50,
        y * t + 45 + random.next() * 45,
      );
    }
  }

  // O fliperama já tem os vasos e as lanternas pintados na fachada.
  for (const b of city.buildings)
    if (b !== city.landmark) shopProps(b, random, add);
  return props.sort((a, b) => a.y - b.y);
}

type Add = (
  piece: PieceName,
  x: number,
  y: number,
  size?: number,
  flip?: boolean,
) => void;

/** Nas avenidas largas, árvore e poste se revezam na beira da calçada. */
function streetProps(city: City, random: Random, add: Add): void {
  const t = city.tile;
  const runs = roadRuns();
  const inRun = new Set<number>();
  const others: PieceName[] = ["sakura", "green", "maple"];
  const mixed = (): PieceName => others[Math.floor(random.next() * 3)]!;
  for (const [a, b] of runs) for (let i = a; i <= b; i++) inRun.add(i);
  for (const [r, [a, b]] of runs.entries()) {
    if (b - a < 1) continue;
    // Cada avenida tem a sua árvore; as do meio são as de cerejeira.
    const kind: PieceName = b - a >= 3 ? "sakura" : r % 2 ? "maple" : "green";
    for (const vertical of [true, false]) {
      for (let i = 0; i < city.cols; i++) {
        if (inRun.has(i)) continue;
        for (const side of [a * t + 8, (b + 1) * t - 8]) {
          const along = i * t + t / 2;
          const x = vertical ? side : along;
          const y = vertical ? along : side;
          const tile =
            city.tiles[Math.floor(y / t) * city.cols + Math.floor(x / t)];
          if (tile !== TILE.road) continue;
          // A maioria é da árvore da avenida; o resto varia.
          const tree = random.next() < 0.62 ? kind : mixed();
          if (i % 2) add(tree, x, y + 6, 0.8 + random.next() * 0.12);
          else add("lamp", x, y + 5, 1, false);
        }
      }
    }
  }
}

/** Parque inteiro: portal, lanternas ao longo do caminho e árvores em volta. */
function parkProps(p: Rect, i: number, random: Random, add: Add): void {
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  add("torii", cx, p.y + p.h - 34, 1.05, false);
  add("flowers", cx, cy + 20, 1.35, false);
  for (const fy of [0.22, 0.78]) {
    add("stoneLantern", cx - 44, p.y + p.h * fy, 1, false);
    add("stoneLantern", cx + 44, p.y + p.h * fy, 1, true);
  }
  add("bench", cx - 96, cy - 26, 1, false);
  add("bench", cx + 96, cy - 26, 1, true);
  const kinds: PieceName[][] = [
    ["sakura", "sakura", "bentSakura"],
    ["green", "green", "sakura"],
    ["maple", "maple", "green"],
  ];
  const palette = kinds[i % kinds.length]!;
  // Fileiras nos quatro cantos do gramado, longe do caminho em cruz.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const far = 0.24 + (k % 3) * 0.095;
        const x = cx + sx * p.w * far + (random.next() - 0.5) * 22;
        const y =
          cy +
          sy * p.h * (0.2 + Math.floor(k / 3) * 0.17 + random.next() * 0.05) +
          26;
        add(palette[Math.floor(random.next() * palette.length)]!, x, y);
      }
    }
  }
}

/**
 * A praça central: um jardim em cada quina, espelhado nos dois eixos, e
 * lanternas marcando as quatro entradas. O caminho até o marco fica livre.
 */
function squareProps(p: Rect, add: Add): void {
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const flip = sx > 0;
      const x = (d: number): number => cx + sx * (p.w / 2 - d);
      // Os pés ficam embaixo da arte: a metade de cima desce um pouco.
      const y = (d: number): number =>
        cy + sy * (p.h / 2 - d) + (sy < 0 ? 34 : 14);
      add("bentSakura", x(150), y(150), 1.35, flip);
      add("sakura", x(74), y(196), 1.1, flip);
      add("sakura", x(200), y(74), 1.1, flip);
      add("flowers", x(150), y(210), 1.05, flip);
      add("flowers", x(222), y(150), 0.95, !flip);
      add("bench", x(300), y(120), 1, flip);
      add("bench", x(120), y(300), 1, flip);
      add("stoneLantern", cx + sx * 128, y(40), 1.1, flip);
      add("stoneLantern", x(40), cy + sy * 128 + 20, 1.1, flip);
    }
  }
}

/** Na calçada da frente dos prédios: máquinas de bebida, vasos e lanternas. */
function shopProps(b: Building, random: Random, add: Add): void {
  const y = b.y + b.h + 13;
  const slots = Math.max(1, Math.floor(b.w / 100));
  for (let k = 0; k < slots; k++) {
    // Uma vaga por pedaço de fachada, longe da porta do meio.
    if (random.next() < 0.3) continue;
    const x = b.x + (k + (random.next() < 0.5 ? 0.16 : 0.84)) * (b.w / slots);
    const roll = random.next();
    if (roll < 0.36) add("vending", x, y, 0.95, false);
    else if (roll < 0.66) add("pots", x, y);
    else if (roll < 0.85) add("lanterns", x, y + 1);
    else add("crates", x, y, 0.8);
  }
}

// ------------------------------------------------------------- desenho

/** A sombra no chão, pintada no cache junto com a rua. */
export function drawPropShadow(ctx: CanvasRenderingContext2D, p: Prop): void {
  const h = HEIGHT[p.piece] * p.size;
  const tree = TREES.has(p.piece);
  const w = tree ? h * 0.52 : h * (p.piece === "lamp" ? 0.16 : 0.42);
  ctx.fillStyle = tree ? "rgba(12,16,30,0.26)" : "rgba(12,16,30,0.3)";
  ctx.beginPath();
  ctx.ellipse(p.x + w * 0.22, p.y - 1, w, w * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawProp(
  ctx: CanvasRenderingContext2D,
  p: Prop,
  seconds: number,
  pixels: number,
): void {
  const h = HEIGHT[p.piece] * p.size;
  // Duas ondas de ritmos diferentes: um vento que nunca se repete igual.
  const skew = TREES.has(p.piece)
    ? 0.02 * Math.sin(seconds * 1.1 + p.phase + p.x * 0.004) +
      0.011 * Math.sin(seconds * 2.7 + p.phase * 3)
    : p.piece === "lanterns"
      ? 0.012 * Math.sin(seconds * 1.6 + p.phase)
      : 0;
  if (p.alpha < 1) ctx.globalAlpha = p.alpha;
  drawPiece(ctx, p.piece, p.x, p.y, h, p.flip, skew, pixels);
  if (p.alpha < 1) ctx.globalAlpha = 1;
}

/** Metade da largura e altura que a peça ocupa na tela. */
export function propBox(p: Prop): { half: number; height: number } {
  const height = HEIGHT[p.piece] * p.size;
  return { half: (height * (art.get(p.piece)?.ratio ?? 1)) / 2, height };
}

/** Luz dos postes, lanternas e máquinas, somada à cena. */
const LIGHTS: Partial<Record<PieceName, [string, number, number, number]>> = {
  // cor, altura (fração), raio e força
  lamp: ["255,214,140", 0.86, 30, 0.55],
  lanterns: ["255,110,70", 0.5, 26, 0.5],
  stoneLantern: ["255,200,100", 0.58, 20, 0.55],
  vending: ["150,225,255", 0.55, 20, 0.4],
};

/** As luzes dos enfeites para o mapa de luz da noite (atmosphere.ts). */
export function propGlows(props: readonly Prop[]): Light[] {
  const glows: Light[] = [];
  for (const p of props) {
    const light = LIGHTS[p.piece];
    if (!light) continue;
    const [rgb, at, radius] = light;
    const lamp = p.piece === "lamp";
    const lift = HEIGHT[p.piece] * p.size * at;
    glows.push({
      x: p.x,
      // O poste ilumina o chão em volta; a lanterna, o que está perto dela.
      y: p.y - lift * (lamp ? 0.35 : 0.7),
      rx: lamp ? 128 : radius * 2.8,
      ry: lamp ? 96 : radius * 2.4,
      rgb,
      force: lamp ? 0.85 : 0.75,
    });
  }
  return glows;
}

export function drawPropLights(
  ctx: CanvasRenderingContext2D,
  props: readonly Prop[],
  seconds: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of props) {
    const light = LIGHTS[p.piece];
    if (!light) continue;
    const [rgb, at, radius, force] = light;
    const y = p.y - HEIGHT[p.piece] * p.size * at;
    // De vez em quando uma lâmpada falha por um instante.
    const beat = Math.sin(seconds * 0.7 + p.phase * 9);
    const fail = beat > 0.985 && Math.sin(seconds * 60) > 0 ? 0.35 : 1;
    ctx.globalAlpha =
      force * fail * (0.9 + 0.1 * Math.sin(seconds * 3 + p.phase * 5));
    ctx.drawImage(
      softBall(rgb),
      p.x - radius,
      y - radius,
      radius * 2,
      radius * 2,
    );
    if (p.piece !== "lamp") continue;
    // A poça de luz do poste no chão.
    ctx.globalAlpha = 0.2 * fail;
    ctx.drawImage(softBall(rgb), p.x - 60, p.y - 30, 120, 62);
  }
  ctx.restore();
}

/** Pétalas e folhas soltas, levadas pelo vento. */
export function drawPetals(
  ctx: CanvasRenderingContext2D,
  props: readonly Prop[],
  seconds: number,
): void {
  for (const p of props) {
    const color = PETALS[p.piece];
    if (!color) continue;
    const h = HEIGHT[p.piece] * p.size;
    ctx.fillStyle = color;
    for (let k = 0; k < 4; k++) {
      const cycle = 5 + k * 0.8;
      const u = (seconds / cycle + p.phase + k * 0.29) % 1;
      const drift = Math.sin(seconds * 1.4 + k * 2 + p.phase) * 7;
      const x = p.x - h * 0.4 + k * h * 0.24 + u * 46 + drift;
      const y = p.y - h * (0.75 - 0.1 * k) * (1 - u) + 6 * u;
      const spin = seconds * 2.4 + k * 2 + p.phase;
      ctx.globalAlpha = Math.min(1, 6 * u, 4 * (1 - u)) * p.alpha;
      ctx.beginPath();
      ctx.ellipse(
        x,
        y,
        2.3,
        0.7 + Math.abs(Math.cos(spin)) * 1.1,
        spin,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------- baía e céu

/** A água andando: marolas que correm, brilhos e a espuma no cais. */
export function drawSea(
  ctx: CanvasRenderingContext2D,
  map: Octagon,
  shore: Path2D,
  bounds: Bounds,
  zoom: number,
  seconds: number,
): void {
  const cell = zoom < 0.3 ? 260 : 130;
  ctx.lineCap = "round";
  ctx.lineWidth = zoom < 0.3 ? 5 : 2.6;
  const left = Math.floor(bounds.left / cell);
  const right = Math.ceil(bounds.right / cell);
  const top = Math.floor(bounds.top / cell);
  const bottom = Math.ceil(bounds.bottom / cell);
  // Duas forças de traço, para não trocar de estilo a cada marola.
  for (const layer of [0, 1]) {
    ctx.strokeStyle = layer
      ? "rgba(190,240,255,0.34)"
      : "rgba(120,205,235,0.24)";
    ctx.beginPath();
    for (let gy = top; gy <= bottom; gy++) {
      for (let gx = left; gx <= right; gx++) {
        if ((gx + gy) % 2 === layer) continue;
        const seed = Math.sin(gx * 91.7 + gy * 47.3) * 43758.5;
        const a = seed - Math.floor(seed);
        const x = (gx + a) * cell + Math.sin(seconds * 0.5 + a * 20) * 16;
        const y = (gy + ((a * 7) % 1)) * cell;
        const dx = Math.abs(x - map.center);
        const dy = Math.abs(y - map.center);
        if (
          dx < map.half + 30 &&
          dy < map.half + 30 &&
          dx + dy < map.diagonal + 60
        )
          continue;
        const w =
          cell *
          0.3 *
          (0.35 + 0.65 * Math.abs(Math.sin(seconds * 0.8 + a * 9)));
        ctx.moveTo(x - w / 2, y);
        ctx.quadraticCurveTo(x, y - w * 0.16, x + w / 2, y);
      }
    }
    ctx.stroke();
  }
  // Espuma que vai e volta no muro do cais.
  ctx.strokeStyle = `rgba(225,248,255,${0.32 + 0.16 * Math.sin(seconds * 1.3)})`;
  ctx.lineWidth = 9 + 5 * Math.sin(seconds * 1.3);
  ctx.setLineDash([60, 26, 20, 34]);
  ctx.lineDashOffset = -seconds * 9;
  ctx.stroke(shore);
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
}

/** Barcos cruzando as quatro pontas da baía. */
export function drawBoats(
  ctx: CanvasRenderingContext2D,
  map: Octagon,
  bounds: Bounds,
  seconds: number,
  pixels: number,
): void {
  const c = map.center;
  // Distância do centro até o meio do cais diagonal, mais uma folga de água.
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? 1 : -1;
    const sy = i < 2 ? -1 : 1;
    const away = map.diagonal / 2 + 170 + (i % 2) * 60;
    const span = 1500;
    const u = (seconds / 95 + i * 0.27) % 1;
    const along = (u - 0.5) * span;
    // A rota é paralela ao cais: um barco sempre desce, o casco da arte aponta
    // para baixo e para o lado.
    const x = c + sx * away + sx * -sy * along * 0.7;
    const y = c + sy * away + along * 0.7;
    if (
      x < bounds.left - 120 ||
      x > bounds.right + 120 ||
      y < bounds.top - 120 ||
      y > bounds.bottom + 120
    )
      continue;
    const bob = Math.sin(seconds * 1.7 + i) * 1.6;
    const toRight = sx * -sy > 0;
    const back = toRight ? -1 : 1;
    ctx.globalAlpha = Math.min(1, u * 12, (1 - u) * 12);
    // Esteira: um V de espuma atrás do casco.
    ctx.strokeStyle = "rgba(225,248,255,0.4)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(x + back * 26, y - 22 + s * 8);
      ctx.lineTo(x + back * 95 + s * 16, y - 88 + s * 24);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(6,22,34,0.35)";
    ctx.beginPath();
    ctx.ellipse(x, y - 8, 44, 13, toRight ? 0.4 : -0.4, 0, Math.PI * 2);
    ctx.fill();
    drawPiece(
      ctx,
      i % 3 ? "fishingBoat" : "cargoBoat",
      x,
      y + bob,
      i % 3 ? HEIGHT.fishingBoat : HEIGHT.cargoBoat,
      toRight,
      Math.sin(seconds * 1.2 + i) * 0.03,
      pixels,
    );
    ctx.globalAlpha = 1;
  }
}

/** Vapor saindo dos bueiros (os mesmos pintados no chão da rua). */
export function drawSteam(
  ctx: CanvasRenderingContext2D,
  holes: readonly { x: number; y: number }[],
  bounds: Bounds,
  seconds: number,
): void {
  const ball = softBall("226,232,240");
  for (const [i, h] of holes.entries()) {
    if (i % 3) continue;
    if (
      h.x < bounds.left - 40 ||
      h.x > bounds.right + 40 ||
      h.y < bounds.top - 40 ||
      h.y > bounds.bottom + 80
    )
      continue;
    for (let k = 0; k < 4; k++) {
      const u = (seconds * 0.28 + k / 4 + i * 0.13) % 1;
      const r = 5 + 15 * u;
      ctx.globalAlpha = 0.2 * Math.sin(Math.PI * u);
      ctx.drawImage(
        ball,
        h.x + Math.sin(u * 5 + i + k) * 5 + 9 * u - r,
        h.y - 42 * u - r,
        r * 2,
        r * 2,
      );
    }
  }
  ctx.globalAlpha = 1;
}

/** Sombra de nuvens e um bando de pássaros passando por cima de tudo. */
export function drawSky(
  ctx: CanvasRenderingContext2D,
  map: Octagon,
  bounds: Bounds,
  zoom: number,
  seconds: number,
): void {
  const shadow = softBall("10,14,34");
  const span = map.size + 2600;
  ctx.globalAlpha = 0.17;
  for (let i = 0; i < 7; i++) {
    const w = 760 + (i % 3) * 260;
    const x = ((seconds * 26 + i * 1130) % span) - 1300;
    const y = ((i * 0.381 + 0.08) % 1) * map.size + x * 0.12;
    if (
      x + w < bounds.left ||
      x - w > bounds.right ||
      y + w / 2 < bounds.top ||
      y - w / 2 > bounds.bottom
    )
      continue;
    for (const [ox, oy, k] of [
      [0, 0, 1],
      [0.42, 0.1, 0.7],
      [-0.4, 0.06, 0.62],
    ] as const) {
      const r = (w * k) / 2;
      ctx.drawImage(
        shadow,
        x + ox * w - r,
        y + oy * w - r * 0.62,
        r * 2,
        r * 1.24,
      );
    }
  }
  ctx.globalAlpha = 1;
  if (zoom < 0.3) return;

  // Dois bandos em V, cruzando o mapa em diagonal.
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let flock = 0; flock < 2; flock++) {
    const u = (seconds / 48 + flock * 0.53) % 1;
    const dir = flock ? -1 : 1;
    const cx = map.center + dir * (u - 0.5) * (map.size + 1600);
    const cy = map.center + (flock ? 900 : -700) - (u - 0.5) * 1500;
    for (let k = 0; k < 7; k++) {
      const row = Math.ceil(k / 2);
      const x = cx - dir * row * 26 + Math.sin(seconds + k) * 4;
      const y =
        cy + (k % 2 ? 1 : -1) * row * 17 + Math.cos(seconds * 0.8 + k) * 3;
      if (
        x < bounds.left - 30 ||
        x > bounds.right + 30 ||
        y < bounds.top - 30 ||
        y > bounds.bottom + 130
      )
        continue;
      const flap = Math.sin(seconds * 8 + k * 0.9) * 5;
      const wings = (ox: number, oy: number): void => {
        ctx.beginPath();
        ctx.moveTo(x + ox - 9, y + oy - flap);
        ctx.quadraticCurveTo(x + ox - 4, y + oy - 3, x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + 4, y + oy - 3, x + ox + 9, y + oy - flap);
        ctx.stroke();
      };
      ctx.strokeStyle = "rgba(10,14,30,0.16)";
      ctx.lineWidth = 3;
      wings(26, 95);
      ctx.strokeStyle = "#20242f";
      ctx.lineWidth = 3.4;
      wings(0, 0);
      ctx.strokeStyle = "#f4f6fa";
      ctx.lineWidth = 2;
      wings(0, 0);
    }
  }
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
}
