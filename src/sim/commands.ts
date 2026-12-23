// Ordens que a tela (jogador) e a IA dão aos bonecos. Elas só trocam a ordem
// de cada boneco; quem executa é o step(), no passo seguinte.

import { walkablePoint } from "./nav";
import type { Base, GangId, Order, TargetRef, Unit, Vec, World } from "./types";
import { inBlackout } from "./vision";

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
  const bases = Object.values(world.bases);
  formation(world, ids, x, y, bases, (p) => ({
    kind: "move",
    x: p.x,
    y: p.y,
  }));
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
  // Uma base inimiga pode ser o destino: quem avança para nela e a soca. Só
  // a própria base (a dos bonecos mandados) tira o destino de dentro dela.
  const gangs = new Set(liveUnits(world, ids).map((u) => u.gang));
  const bases = Object.values(world.bases).filter((b) => gangs.has(b.gang));
  formation(world, ids, x, y, bases, (p) => ({
    kind: "attackMove",
    x: p.x,
    y: p.y,
  }));
}

function formation(
  world: World,
  ids: readonly number[],
  x: number,
  y: number,
  /** Bases em que o destino não pode cair. */
  solid: readonly Base[],
  order: (p: Vec) => Order,
): void {
  const units = liveUnits(world, ids);
  if (units.length === 0) return;

  const { radius } = world.config.unit;
  const spacing = radius * 2 + 6;
  const columns = Math.ceil(Math.sqrt(units.length));
  const rows = Math.ceil(units.length / columns);
  // Primeiro sai o grupo inteiro, para manter a formação do lado de fora;
  // depois, boneco por boneco, quem ainda encostar.
  const center = pushOutOfBases(
    world,
    solid,
    { x, y },
    radius,
    ((columns - 1) / 2) * spacing,
    ((rows - 1) / 2) * spacing,
  );
  units.forEach((unit, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    // Quem cairia dentro de um prédio fica na calçada mais perto.
    const slot = pushOutOfBases(
      world,
      solid,
      {
        x: center.x + (column - (columns - 1) / 2) * spacing,
        y: center.y + (row - (rows - 1) / 2) * spacing,
      },
      radius,
    );
    const p = walkablePoint(world.map, world.city, slot.x, slot.y, radius);
    unit.order = order(p);
  });
}

/**
 * Tira um destino de dentro das bases de pé, pelo lado mais perto. Sem isso
 * a ordem nunca acaba: ninguém entra na base, e o boneco fica dando voltas
 * nela. Só mexe em quem mira dentro da base; spreadX e spreadY afastam mais,
 * para caber metade da formação.
 */
function pushOutOfBases(
  world: World,
  bases: readonly Base[],
  p: Vec,
  radius: number,
  spreadX = 0,
  spreadY = 0,
): Vec {
  // 2 px de folga: exatamente na borda, um arredondamento já conta como dentro.
  const limit = world.config.base.size / 2 + radius + 2;
  for (const base of bases) {
    if (base.destroyed) continue;
    const dx = p.x - base.x;
    const dy = p.y - base.y;
    if (Math.abs(dx) >= limit || Math.abs(dy) >= limit) continue;
    return Math.abs(dx) > Math.abs(dy)
      ? { x: base.x + (dx < 0 ? -1 : 1) * (limit + spreadX), y: p.y }
      : { x: p.x, y: base.y + (dy < 0 ? -1 : 1) * (limit + spreadY) };
  }
  return p;
}

/** Manda os bonecos atacarem um boneco ou uma base. Quem é da mesma gangue do alvo ignora. */
export function attack(
  world: World,
  ids: readonly number[],
  target: TargetRef,
): void {
  const targetGang = gangOf(world, target);
  if (!targetGang) return;
  // Às escuras, a ordem nasce sabendo onde o alvo estava: quem mira, vê.
  const prey =
    inBlackout(world) && target.kind === "unit"
      ? world.units.get(target.id)
      : undefined;
  for (const unit of liveUnits(world, ids)) {
    if (unit.gang === targetGang) continue;
    unit.order = { kind: "attack", target };
    if (prey) unit.order.seen = { x: prey.x, y: prey.y };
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
