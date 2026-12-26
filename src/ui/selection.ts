// Seleção e ordens do jogador, sem tela: tudo aqui trabalha em coordenadas do
// mundo. A conversão de pixels da tela para o mundo fica com quem chama, então
// estas funções podem ser testadas sem navegador.

import { walkablePoint } from "../sim/nav";
import { applyOrder, type GangOrder } from "../sim/orders";
import { sightOf } from "../sim/vision";
import type { GangId, TargetRef, Unit, Vec, World } from "../sim/types";

/**
 * O boneco é desenhado de pé a partir do ponto dele (nos pés), então o meio
 * do corpo fica acima. Clique e caixa medem a partir daqui; sem isso, o topo
 * da cabeça ficava fora da área de clique.
 */
export const BODY_LIFT = 11;

/**
 * Onde o boneco aparece na tela, ou null se ainda não aparece. Quem está
 * saindo pela porta da base é visto num lugar e já existe em outro: o clique
 * vale onde a pessoa o vê.
 */
export type Place = (unit: Unit) => Vec | null;

const onSpot: Place = (unit) => unit;

/** Bonecos do jogador dentro do retângulo entre a e b (encostar já conta). */
export function unitsInBox(
  world: World,
  player: GangId,
  a: Vec,
  b: Vec,
  place: Place = onSpot,
): number[] {
  const r = world.config.unit.radius;
  const left = Math.min(a.x, b.x) - r;
  const right = Math.max(a.x, b.x) + r;
  const top = Math.min(a.y, b.y) - r;
  const bottom = Math.max(a.y, b.y) + r;
  const ids: number[] = [];
  for (const unit of world.units.values()) {
    if (unit.gang !== player) continue;
    const at = place(unit);
    if (
      at &&
      at.x >= left &&
      at.x <= right &&
      at.y - BODY_LIFT >= top &&
      at.y - BODY_LIFT <= bottom
    )
      ids.push(unit.id);
  }
  return ids;
}

/**
 * O boneco mais perto de (x, y) que aceite o filtro, se algum estiver a até
 * raio + folga. A folga vem da tela: de longe, cada pixel cobre mais mundo,
 * e clicar num boneco precisa continuar fácil.
 */
export function unitAt(
  world: World,
  x: number,
  y: number,
  slack: number,
  accept: (unit: Unit, at: Vec) => boolean,
  place: Place = onSpot,
): Unit | undefined {
  let best: Unit | undefined;
  let bestDistance = world.config.unit.radius + slack;
  for (const unit of world.units.values()) {
    const at = place(unit);
    if (!at || !accept(unit, at)) continue;
    const d = Math.hypot(at.x - x, at.y - BODY_LIFT - y);
    if (d <= bestDistance) {
      best = unit;
      bestDistance = d;
    }
  }
  return best;
}

/** O inimigo sob (x, y): primeiro um boneco, depois uma base de pé. */
export function targetAt(
  world: World,
  player: GangId,
  x: number,
  y: number,
  slack: number,
  place: Place = onSpot,
): TargetRef | undefined {
  // Às escuras, só dá para mirar em boneco à vista. Base é outra conversa: o
  // lugar das quatro é fixo e todo mundo conhece, inclusive o computador.
  const sight = sightOf(world, [player]);
  const unit = unitAt(
    world,
    x,
    y,
    slack,
    (u, at) => u.gang !== player && sight(at) > 0,
    place,
  );
  if (unit) return { kind: "unit", id: unit.id };
  const half = world.config.base.size / 2 + slack;
  for (const base of Object.values(world.bases)) {
    if (base.gang === player || base.destroyed) continue;
    if (Math.abs(x - base.x) <= half && Math.abs(y - base.y) <= half)
      return { kind: "base", gang: base.gang };
  }
  return undefined;
}

/**
 * Para onde vai a ordem de um clique. Sozinho, ela é executada na hora; no
 * multiplayer, entra na fila da rede.
 */
export type Give = (order: GangOrder) => void;

export type Command =
  | { kind: "move"; at: Vec }
  | { kind: "attackMove"; at: Vec }
  | { kind: "attack"; target: TargetRef };

/**
 * Ordem do botão direito: atacar se houver inimigo sob o cursor, senão andar
 * até lá. Só vale para bonecos do jogador, mesmo que a seleção tenha outros.
 */
export function command(
  world: World,
  player: GangId,
  selected: Iterable<number>,
  x: number,
  y: number,
  slack: number,
  give: Give = (order) => void applyOrder(world, player, order),
  place: Place = onSpot,
): Command | undefined {
  const ids = ownIds(world, player, selected);
  if (ids.length === 0) return undefined;

  const target = targetAt(world, player, x, y, slack, place);
  if (target) {
    give({ kind: "attack", ids, target });
    return { kind: "attack", target };
  }
  give({ kind: "move", ids, x, y });
  return {
    kind: "move",
    at: walkablePoint(world.map, world.city, x, y, world.config.unit.radius),
  };
}

/**
 * "Atacar andando" (F + clique): os bonecos vão até o ponto, mas brigam com
 * quem encontrarem no caminho. Com um inimigo sob o cursor, vira ataque.
 */
export function attackMoveCommand(
  world: World,
  player: GangId,
  selected: Iterable<number>,
  x: number,
  y: number,
  slack: number,
  give: Give = (order) => void applyOrder(world, player, order),
  place: Place = onSpot,
): Command | undefined {
  const ids = ownIds(world, player, selected);
  if (ids.length === 0) return undefined;
  const target = targetAt(world, player, x, y, slack, place);
  if (target) {
    give({ kind: "attack", ids, target });
    return { kind: "attack", target };
  }
  give({ kind: "attackMove", ids, x, y });
  return {
    kind: "attackMove",
    at: walkablePoint(world.map, world.city, x, y, world.config.unit.radius),
  };
}

function ownIds(
  world: World,
  player: GangId,
  selected: Iterable<number>,
): number[] {
  return [...selected].filter((id) => world.units.get(id)?.gang === player);
}

/** Tira da seleção quem morreu. */
export function pruneSelection(world: World, selected: Set<number>): void {
  for (const id of selected) if (!world.units.has(id)) selected.delete(id);
}

// ------------------------------------------------------------ marcadores

/** Quanto tempo o marcador da ordem fica na tela, em segundos. */
export const MARKER_SECONDS = 0.7;

export type MarkerView = {
  kind: "move" | "attackMove" | "attack";
  x: number;
  y: number;
  /** Tamanho do alvo, para o marcador de ataque contornar a base inteira. */
  size: number;
  /** De 0 (acabou de aparecer) a 1 (sumindo). */
  progress: number;
};

/**
 * Sinal visual de que a ordem foi entendida: um anel onde os bonecos vão
 * andar, ou um anel vermelho no alvo, que acompanha o boneco atacado.
 */
export class Markers {
  private items: { command: Command; born: number }[] = [];

  add(command: Command, now: number): void {
    this.items.push({ command, born: now });
  }

  list(world: World, now: number): MarkerView[] {
    this.items = this.items.filter((m) => now - m.born < MARKER_SECONDS);
    const views: MarkerView[] = [];
    for (const { command, born } of this.items) {
      const progress = (now - born) / MARKER_SECONDS;
      if (command.kind !== "attack") {
        views.push({ kind: command.kind, ...command.at, size: 0, progress });
        continue;
      }
      const target = command.target;
      if (target.kind === "unit") {
        const unit = world.units.get(target.id);
        if (unit)
          views.push({
            kind: "attack",
            x: unit.x,
            y: unit.y,
            size: world.config.unit.radius * 2,
            progress,
          });
      } else {
        const base = world.bases[target.gang];
        views.push({
          kind: "attack",
          x: base.x,
          y: base.y,
          size: world.config.base.size,
          progress,
        });
      }
    }
    return views;
  }
}
