// A cidade: ruas, praças, parques e prédios, numa grade de casas quadradas.
// Os bonecos andam nas ruas, praças e parques; prédio é obstáculo.
//
// O desenho é feito à mão para um quarto do mapa (o de cima à esquerda, onde
// fica a base roxa) e espelhado nos dois eixos. O espelho leva cada base na
// posição de qualquer outra, então nenhuma gangue ganha um caminho mais curto:
// a partida continua justa. Rotação daria o mesmo, mas a arte das bases tem a
// porta sempre para baixo, e o espelho deixa as praças combinando com isso.

import type { Octagon } from "./map";

/** O que tem em cada casa da grade. */
export const TILE = {
  water: 0,
  road: 1,
  plaza: 2,
  park: 3,
  building: 4,
} as const;
export type TileKind = (typeof TILE)[keyof typeof TILE];

/** Um prédio: um retângulo de casas. O id serve para a interação futura. */
export type Building = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type City = {
  /** Lado de uma casa, em pixels. */
  tile: number;
  /** Casas por lado (a grade é quadrada). */
  cols: number;
  tiles: Uint8Array;
  /** Prédio de cada casa (-1 = não é prédio). */
  buildingAt: Int32Array;
  buildings: Building[];
  /** O prédio do meio do mapa, à mesma distância das quatro bases. */
  landmark: Building | undefined;
};

/** Casas de um quarto de mapa, por lado. O centro fica entre a 33 e a 34. */
const QUADRANT = 34;

/**
 * Quarteirões ao longo de cada eixo do quarto de mapa, de fora para o centro.
 * O que fica entre eles é rua: 0-1 a avenida da borda, 7 uma rua, 13-14 uma
 * avenida, 20 uma rua, 26-27 a avenida em volta da praça central e 33 a
 * metade da avenida que corta a cidade no meio (a outra metade é o espelho).
 */
const BLOCK_SPANS: readonly (readonly [number, number])[] = [
  [2, 6],
  [8, 12],
  [15, 19],
  [21, 25],
  [28, 32],
];

/**
 * A praça central vai desta casa até o meio do mapa. As avenidas do meio
 * terminam nela.
 */
const SQUARE_FROM = 28;
/** O marco no meio da praça: 6 casas de largura por 4 de altura. */
const LANDMARK_HALF = { w: 3, h: 2 };

/**
 * As faixas de rua que cortam o mapa inteiro, em casas [primeira, última],
 * já espelhadas (valem para linhas e colunas). A tela usa para pintar as
 * faixas de pedestre e as linhas das pistas.
 */
export function roadRuns(): [number, number][] {
  const runs: [number, number][] = [];
  const cols = QUADRANT * 2;
  let start = -1;
  for (let i = 0; i <= cols; i++) {
    const q = i < QUADRANT ? i : cols - 1 - i;
    const road = i < cols && blockOf(q) < 0;
    if (road && start < 0) start = i;
    if (!road && start >= 0) {
      runs.push([start, i - 1]);
      start = -1;
    }
  }
  return runs;
}

/** Em qual quarteirão cai a casa i (-1 = rua). */
function blockOf(i: number): number {
  return BLOCK_SPANS.findIndex(([a, b]) => i >= a && i <= b);
}

/** Como cada quarteirão é dividido. r e c contam dentro do quarteirão. */
type Pattern = (r: number, c: number, h: number, w: number) => string;
const solid: Pattern = () => "#";
const park: Pattern = () => "g";
const plaza: Pattern = () => "p";
/** Viela no meio, de cima a baixo: dois prédios lado a lado. */
const alleyV: Pattern = (_r, c, _h, w) => (c === w >> 1 ? "." : "#");
/** Viela no meio, de um lado ao outro. */
const alleyH: Pattern = (r, _c, h) => (r === h >> 1 ? "." : "#");
/** Duas vielas em cruz: quatro prédios. */
const cross: Pattern = (r, c, h, w) =>
  r === h >> 1 || c === w >> 1 ? "." : "#";

/** Um prédio só, com um canteiro na frente (embaixo). */
const gardenFront: Pattern = (r, _c, h) => (r === h - 1 ? "g" : "#");
/** Um prédio só, com um canteiro do lado do centro. */
const gardenSide: Pattern = (_r, c, _h, w) => (c === w - 1 ? "g" : "#");

/**
 * Quarteirões do quarto de mapa, linha por linha (A a E de cima para baixo,
 * A a E da esquerda para a direita). B×B é a praça da base; E×E é a praça
 * central, pintada à parte. A grade é simétrica na diagonal (viela deitada
 * de um lado, em pé do outro): os caminhos para o vizinho do lado e para o
 * de baixo são equivalentes.
 */
const BLOCKS: readonly (readonly Pattern[])[] = [
  [park, alleyH, alleyV, solid, cross],
  [alleyV, plaza, solid, cross, alleyH],
  [alleyH, solid, cross, gardenFront, solid],
  [solid, cross, gardenSide, park, alleyV],
  [cross, alleyV, solid, alleyH, plaza],
];

/** A praça central e o marco no meio dela (undefined fora da praça). */
function squareAt(x: number, y: number): string | undefined {
  if (x < SQUARE_FROM || y < SQUARE_FROM) return undefined;
  const landmark =
    x >= QUADRANT - LANDMARK_HALF.w && y >= QUADRANT - LANDMARK_HALF.h;
  return landmark ? "#" : "p";
}

/** O quarto de mapa em texto: "#" prédio, "." rua, "p" praça, "g" parque. */
export function quadrantLayout(): string[] {
  const rows: string[] = [];
  for (let y = 0; y < QUADRANT; y++) {
    let row = "";
    for (let x = 0; x < QUADRANT; x++) {
      const square = squareAt(x, y);
      if (square) {
        row += square;
        continue;
      }
      const by = blockOf(y);
      const bx = blockOf(x);
      if (by < 0 || bx < 0) {
        row += ".";
        continue;
      }
      const [y0, y1] = BLOCK_SPANS[by]!;
      const [x0, x1] = BLOCK_SPANS[bx]!;
      row += BLOCKS[by]![bx]!(y - y0, x - x0, y1 - y0 + 1, x1 - x0 + 1);
    }
    rows.push(row);
  }
  return rows;
}

const KIND_OF: Record<string, TileKind> = {
  ".": TILE.road,
  p: TILE.plaza,
  g: TILE.park,
  "#": TILE.building,
};

/**
 * Monta a cidade sobre o octógono. Casas inteiras fora dele viram água; um
 * prédio que ficaria cortado pela borda vira parque, para ninguém ficar
 * preso entre a borda e a parede.
 * Com buildings = false, é a mesma grade sem prédios (os testes de regra usam).
 */
export function createCity(map: Octagon, buildings = true): City {
  const half = QUADRANT;
  const cols = half * 2;
  const tile = map.size / cols;
  const quadrant = quadrantLayout();
  const tiles = new Uint8Array(cols * cols);

  for (let y = 0; y < cols; y++) {
    for (let x = 0; x < cols; x++) {
      // Espelho: as quatro partes do mapa leem o mesmo quarto.
      const qx = x < half ? x : cols - 1 - x;
      const qy = y < half ? y : cols - 1 - y;
      let kind = KIND_OF[quadrant[qy]![qx]!]!;
      if (!buildings && kind === TILE.building) kind = TILE.road;
      if (cornersInside(map, x * tile, y * tile, tile, 0) === 0)
        kind = TILE.water;
      // Prédio só com folga da borda: sem isso, quem é empurrado para fora
      // da parede poderia cair fora do mapa e ser puxado de volta para dentro.
      else if (
        kind === TILE.building &&
        cornersInside(map, x * tile, y * tile, tile, tile / 2) < 4
      )
        kind = TILE.park;
      tiles[y * cols + x] = kind;
    }
  }

  keepBuildingsRectangular(tiles, cols);
  const { buildingAt, list } = splitBuildings(tiles, cols, tile);
  const middle = buildingAt[half * cols + half]!;
  const landmark = middle < 0 ? undefined : list[middle];
  return { tile, cols, tiles, buildingAt, buildings: list, landmark };
}

/**
 * Um prédio cortado pela borda do mapa deixa uma sobra torta (em L). Para
 * todo prédio continuar sendo um retângulo, um grupo de casas de prédio que
 * não fecha um retângulo vira parque inteiro. Assim, empurrar um boneco para
 * fora de um prédio nunca o joga dentro do vizinho colado.
 */
function keepBuildingsRectangular(tiles: Uint8Array, cols: number): void {
  const seen = new Uint8Array(tiles.length);
  for (let start = 0; start < tiles.length; start++) {
    if (tiles[start] !== TILE.building || seen[start]) continue;
    const group: number[] = [];
    const stack = [start];
    seen[start] = 1;
    let minX = cols;
    let minY = cols;
    let maxX = 0;
    let maxY = 0;
    while (stack.length > 0) {
      const i = stack.pop()!;
      group.push(i);
      const x = i % cols;
      const y = (i - x) / cols;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= cols) continue;
        const n = ny * cols + nx;
        if (tiles[n] === TILE.building && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    const area = (maxX - minX + 1) * (maxY - minY + 1);
    if (group.length !== area) for (const i of group) tiles[i] = TILE.park;
  }
}

/** Quantas quinas da casa ficam dentro do octógono encolhido por inset. */
function cornersInside(
  map: Octagon,
  x: number,
  y: number,
  size: number,
  inset: number,
): number {
  const half = map.half - inset;
  const diagonal = map.diagonal - inset * Math.SQRT2;
  let inside = 0;
  for (const [cx, cy] of [
    [x, y],
    [x + size, y],
    [x, y + size],
    [x + size, y + size],
  ] as const) {
    const dx = Math.abs(cx - map.center);
    const dy = Math.abs(cy - map.center);
    if (dx <= half && dy <= half && dx + dy <= diagonal) inside++;
  }
  return inside;
}

/**
 * Junta as casas de prédio em retângulos, varrendo linha por linha: estica
 * para a direita enquanto der e depois para baixo enquanto a linha inteira
 * for prédio. Os quarteirões são retângulos, então isso acha cada prédio.
 */
function splitBuildings(
  tiles: Uint8Array,
  cols: number,
  tile: number,
): { buildingAt: Int32Array; list: Building[] } {
  const buildingAt = new Int32Array(cols * cols).fill(-1);
  const list: Building[] = [];
  const free = (x: number, y: number): boolean =>
    x < cols &&
    y < cols &&
    tiles[y * cols + x] === TILE.building &&
    buildingAt[y * cols + x] === -1;

  for (let y = 0; y < cols; y++) {
    for (let x = 0; x < cols; x++) {
      if (!free(x, y)) continue;
      let w = 1;
      while (free(x + w, y)) w++;
      let h = 1;
      while (rowFree(x, y + h, w)) h++;
      const id = list.length;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) buildingAt[(y + j) * cols + x + i] = id;
      list.push({ id, x: x * tile, y: y * tile, w: w * tile, h: h * tile });
    }
  }
  return { buildingAt, list };

  function rowFree(x: number, y: number, w: number): boolean {
    for (let i = 0; i < w; i++) if (!free(x + i, y)) return false;
    return true;
  }
}

/** A casa sob (x, y), ou -1 fora da grade. */
export function tileIndex(city: City, x: number, y: number): number {
  const tx = Math.floor(x / city.tile);
  const ty = Math.floor(y / city.tile);
  if (tx < 0 || ty < 0 || tx >= city.cols || ty >= city.cols) return -1;
  return ty * city.cols + tx;
}

export function tileKind(city: City, x: number, y: number): TileKind {
  const i = tileIndex(city, x, y);
  return i < 0 ? TILE.water : (city.tiles[i] as TileKind);
}

/** O prédio sob (x, y), ou undefined se ali não tem prédio. */
export function buildingAtPoint(
  city: City,
  x: number,
  y: number,
): Building | undefined {
  const i = tileIndex(city, x, y);
  if (i < 0) return undefined;
  const id = city.buildingAt[i]!;
  return id < 0 ? undefined : city.buildings[id];
}
