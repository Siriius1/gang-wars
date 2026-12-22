// Ordens que a tela (jogador) e a IA dão aos bonecos. Elas só trocam a ordem
// de cada boneco; quem executa é o step(), no passo seguinte.

import { walkablePoint } from "./nav";
import type { GangId, Order, TargetRef, Unit, Vec, World } from "./types";

/**
 * Manda os bonecos andarem até (x, y). Eles se espalham numa formação em
 * grade em volta do ponto, em vez de todos irem para o mesmo pixel.
 */
export function moveUnits(
  world: World,
  ids: readonly number[],
  x: number,
  y: number,
): void {
  formation(world, ids, x, y, (p) => ({ kind: "move", x: p.x, y: p.y }));
}

/**
 * Como moveUnits, mas os bonecos brigam com quem encontrarem pelo caminho
 * ("atacar andando"). É a ordem que a IA usa para avançar com o exército.
 */
export function attackMove(
  world: World,
  ids: readonly number[],
  x: number,
  y: number,
): void {
  formation(world, ids, x, y, (p) => ({ kind: "attackMove", x: p.x, y: p.y }));
}

function formation(
  world: World,
  ids: readonly number[],
  x: number,
  y: number,
  order: (p: Vec) => Order,
): void {
  const units = liveUnits(world, ids);
  if (units.length === 0) return;

  const { radius } = world.config.unit;
  const spacing = radius * 2 + 6;
  const columns = Math.ceil(Math.sqrt(units.length));
  const rows = Math.ceil(units.length / columns);
  units.forEach((unit, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    // Quem cairia dentro de um prédio fica na calçada mais perto.
    const p = walkablePoint(
      world.map,
      world.city,
      x + (column - (columns - 1) / 2) * spacing,
      y + (row - (rows - 1) / 2) * spacing,
      radius,
    );
    unit.order = order(p);
  });
}

/** Manda os bonecos atacarem um boneco ou uma base. Quem é da mesma gangue do alvo ignora. */
export function attack(
  world: World,
  ids: readonly number[],
  target: TargetRef,
): void {
  const targetGang = gangOf(world, target);
  if (!targetGang) return;
  for (const unit of liveUnits(world, ids)) {
    if (unit.gang !== targetGang) unit.order = { kind: "attack", target };
  }
}

/** A gangue do alvo, ou undefined se o alvo não existe mais. */
function gangOf(world: World, target: TargetRef): GangId | undefined {
  if (target.kind === "unit") return world.units.get(target.id)?.gang;
  return world.bases[target.gang].destroyed ? undefined : target.gang;
}

function liveUnits(world: World, ids: readonly number[]): Unit[] {
  const units: Unit[] = [];
  for (const id of ids) {
    const unit = world.units.get(id);
    if (unit && unit.hp > 0) units.push(unit);
  }
  return units;
}
