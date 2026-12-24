// Como os bonecos andam pela cidade sem atravessar prédios.
//
// Campo de distância: para cada casa de destino, um Dijkstra a partir dela dá
// a distância de todas as casas até lá, andando só por casas livres. Quem
// quer chegar desce o campo: vai para a casa vizinha mais perto do destino.
// Um campo serve para todos os bonecos que vão para a mesma casa (um exército
// inteiro), e o mapa não muda, então os campos ficam guardados.
//
// Por que não A* por boneco: com 600 bonecos recebendo ordens o tempo todo,
// um caminho por boneco sairia caro; o campo é calculado uma vez por destino.
// Para o boneco não andar em zigue-zague de casa em casa, ele mira a casa
// mais adiante no campo que ainda dá para ver em linha reta, e vai direto
// ao destino quando nada tapa a vista.

import { TILE, tileIndex, type City } from "./city";
import { clampToMap, type Octagon } from "./map";
import type { Vec } from "./types";
import { hypot } from "./math";

/** Casas em que dá para pisar. A água fica de fora; o mapa já é limitado pela borda. */
function walkable(city: City, i: number): boolean {
  const kind = city.tiles[i];
  return kind !== TILE.building && kind !== TILE.water;
}

// Custo de andar para a casa vizinha: 10 de lado, 14 na diagonal (≈ 10·√2).
const STRAIGHT = 10;
const DIAGONAL = 14;
const UNREACHABLE = 0xffff;
/** Limite de campos guardados. Passou disso, sai o mais antigo. */
const MAX_FIELDS = 512;

const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export type Navigator = {
  city: City;
  fields: Map<number, Uint16Array>;
};

export function createNavigator(city: City): Navigator {
  return { city, fields: new Map() };
}

/** O campo de distância até a casa goal (calculado na primeira vez). */
export function distanceField(nav: Navigator, goal: number): Uint16Array {
  const cached = nav.fields.get(goal);
  if (cached) return cached;
  const field = dijkstra(nav.city, goal);
  if (nav.fields.size >= MAX_FIELDS) {
    // Map lembra a ordem de inserção: a primeira chave é a mais antiga.
    nav.fields.delete(nav.fields.keys().next().value as number);
  }
  nav.fields.set(goal, field);
  return field;
}

function dijkstra(city: City, goal: number): Uint16Array {
  const { cols } = city;
  const dist = new Uint16Array(cols * cols).fill(UNREACHABLE);
  dist[goal] = 0;
  // Fila de prioridade simples (heap binário) de [distância, casa].
  const heap = new MinHeap();
  heap.push(0, goal);
  while (heap.size > 0) {
    const [d, i] = heap.pop();
    if (d > dist[i]!) continue;
    const x = i % cols;
    const y = (i - x) / cols;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= cols) continue;
      const n = ny * cols + nx;
      if (!walkable(city, n)) continue;
      const diagonal = dx !== 0 && dy !== 0;
      // Na diagonal, as duas casas do lado precisam estar livres: senão o
      // boneco rasparia a quina do prédio.
      if (
        diagonal &&
        (!walkable(city, y * cols + nx) || !walkable(city, ny * cols + x))
      )
        continue;
      const nd = d + (diagonal ? DIAGONAL : STRAIGHT);
      if (nd < dist[n]!) {
        dist[n] = nd;
        heap.push(nd, n);
      }
    }
  }
  return dist;
}

/**
 * Se um boneco de raio margin vai de a até b em linha reta sem encostar em
 * prédio. Confere pontos a cada 20 px; em cada um, as quatro quinas do
 * quadrado em volta do boneco (o raio é bem menor que a casa, então as
 * quatro quinas cobrem todas as casas que ele toca).
 */
export function clearPath(
  city: City,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  margin: number,
): boolean {
  const length = hypot(bx - ax, by - ay);
  const samples = Math.max(1, Math.ceil(length / 20));
  for (let s = 0; s <= samples; s++) {
    const t = s / samples;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    if (
      blocked(city, x - margin, y - margin) ||
      blocked(city, x + margin, y - margin) ||
      blocked(city, x - margin, y + margin) ||
      blocked(city, x + margin, y + margin)
    )
      return false;
  }
  return true;
}

function blocked(city: City, x: number, y: number): boolean {
  const i = tileIndex(city, x, y);
  return i >= 0 && city.tiles[i] === TILE.building;
}

/** Quantas casas, no máximo, o boneco olha adiante no campo. */
const LOOK_AHEAD = 12;

/**
 * Para onde o boneco deve andar agora para chegar a (x, y): o próprio
 * destino, se dá para ver; senão, a casa mais adiante no caminho que ainda
 * dá para ver em linha reta.
 */
export function waypoint(
  nav: Navigator,
  from: Vec,
  to: Vec,
  margin: number,
): Vec {
  const { city } = nav;
  if (clearPath(city, from.x, from.y, to.x, to.y, margin)) return to;
  const goal = tileIndex(city, to.x, to.y);
  let current = tileIndex(city, from.x, from.y);
  if (goal < 0 || current < 0) return to;
  const field = distanceField(nav, goal);
  if (field[current] === UNREACHABLE) return to;

  let best = -1;
  for (let k = 0; k < LOOK_AHEAD && current !== goal; k++) {
    const next = downhill(city, field, current);
    if (next < 0) break;
    const c = tileCenter(city, next);
    if (!clearPath(city, from.x, from.y, c.x, c.y, margin)) {
      // A primeira casa sempre serve, mesmo sem vista perfeita (o boneco
      // pode estar encostado numa quina); as seguintes, só com vista.
      if (best < 0) best = next;
      break;
    }
    best = next;
    current = next;
  }
  if (best < 0) return to;
  return tileCenter(city, best);
}

/** A casa vizinha com a menor distância no campo (-1 se nenhuma é melhor). */
function downhill(city: City, field: Uint16Array, i: number): number {
  const { cols } = city;
  const x = i % cols;
  const y = (i - x) / cols;
  let best = -1;
  let bestDistance = field[i]!;
  for (const [dx, dy] of NEIGHBORS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= cols) continue;
    const n = ny * cols + nx;
    const d = field[n]!;
    if (d < bestDistance) {
      best = n;
      bestDistance = d;
    }
  }
  return best;
}

function tileCenter(city: City, i: number): Vec {
  const x = i % city.cols;
  const y = (i - x) / city.cols;
  return { x: (x + 0.5) * city.tile, y: (y + 0.5) * city.tile };
}

/**
 * Tira o ponto de dentro dos prédios: se o boneco (de raio margin) encosta
 * num prédio, sai pelo lado em que está menos enfiado. Os prédios ficam a
 * pelo menos uma rua de distância um do outro, então sair de um nunca joga
 * o boneco dentro de outro.
 */
export function pushOutOfBuildings(city: City, p: Vec, margin: number): Vec {
  let { x, y } = p;
  for (const [ox, oy] of [
    [-margin, -margin],
    [margin, -margin],
    [-margin, margin],
    [margin, margin],
  ] as const) {
    const i = tileIndex(city, x + ox, y + oy);
    if (i < 0) continue;
    const id = city.buildingAt[i]!;
    if (id < 0) continue;
    const b = city.buildings[id]!;
    const left = x - (b.x - margin);
    const right = b.x + b.w + margin - x;
    const top = y - (b.y - margin);
    const bottom = b.y + b.h + margin - y;
    const least = Math.min(left, right, top, bottom);
    if (least <= 0) continue;
    if (least === left) x = b.x - margin;
    else if (least === right) x = b.x + b.w + margin;
    else if (least === top) y = b.y - margin;
    else y = b.y + b.h + margin;
  }
  return { x, y };
}

/**
 * O ponto livre mais perto de (x, y) para um boneco de raio margin: dentro
 * do mapa e fora dos prédios. Ordens e nascimentos passam por aqui, para
 * ninguém mirar o meio de um prédio.
 */
export function walkablePoint(
  map: Octagon,
  city: City,
  x: number,
  y: number,
  margin: number,
): Vec {
  const out = pushOutOfBuildings(city, clampToMap(map, x, y, margin), margin);
  return clampToMap(map, out.x, out.y, margin);
}

/** Heap binário mínimo de pares (prioridade, valor), sem alocar objetos. */
class MinHeap {
  private keys: number[] = [];
  private values: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, value: number): void {
    const { keys, values } = this;
    let i = keys.length;
    keys.push(key);
    values.push(value);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (keys[parent]! <= key) break;
      keys[i] = keys[parent]!;
      values[i] = values[parent]!;
      i = parent;
    }
    keys[i] = key;
    values[i] = value;
  }

  pop(): [number, number] {
    const { keys, values } = this;
    const top: [number, number] = [keys[0]!, values[0]!];
    const lastKey = keys.pop() as number;
    const lastValue = values.pop() as number;
    const n = keys.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && keys[r]! < keys[l]! ? r : l;
        if (keys[c]! >= lastKey) break;
        keys[i] = keys[c]!;
        values[i] = values[c]!;
        i = c;
      }
      keys[i] = lastKey;
      values[i] = lastValue;
    }
    return top;
  }
}
