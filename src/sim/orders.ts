// As ordens do jogador como dados. Clicar na tela não mexe no mundo: vira uma
// destas, e quem a executa é o applyOrder. Sozinho, isso acontece na hora; no
// multiplayer, a ordem viaja até o outro lado e os dois a executam no mesmo
// passo da simulação.

import { attack, attackMove, moveUnits } from "./commands";
import type { UpgradeId } from "./config";
import { buyUpgrade } from "./economy";
import type { GangId, TargetRef, World } from "./types";

export type GangOrder =
  | { kind: "move" | "attackMove"; ids: number[]; x: number; y: number }
  | { kind: "attack"; ids: number[]; target: TargetRef }
  | { kind: "buy"; id: UpgradeId };

/**
 * Executa a ordem de uma gangue. Só mexe nos bonecos dela: a ordem pode ter
 * vindo do computador de outra pessoa.
 */
export function applyOrder(
  world: World,
  gang: GangId,
  order: GangOrder,
): boolean {
  if (world.finished) return false;
  if (order.kind === "buy") return buyUpgrade(world, gang, order.id);
  const ids = order.ids.filter((id) => world.units.get(id)?.gang === gang);
  if (ids.length === 0) return false;
  if (order.kind === "attack") attack(world, ids, order.target);
  else if (order.kind === "move") moveUnits(world, ids, order.x, order.y);
  else attackMove(world, ids, order.x, order.y);
  return true;
}
