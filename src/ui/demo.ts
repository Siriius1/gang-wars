// Modo demonstração (?demo no endereço), provisório até a IA da entrega 5:
// de tempos em tempos, os bonecos parados das gangues do computador correm
// para perto do centro e brigam. A gangue do jogador fica com o jogador.

import { moveUnits } from "../sim/commands";
import { GANG_IDS } from "../sim/config";
import type { GangId, World } from "../sim/types";
import { STEPS_PER_SECOND } from "../sim/world";

const EVERY = 6 * STEPS_PER_SECOND;

export function runDemo(world: World, player: GangId): void {
  if (world.tick % EVERY !== 0) return;
  const { center } = world.map;
  for (const gang of GANG_IDS) {
    if (gang === player) continue;
    const idle = [...world.units.values()]
      .filter((u) => u.gang === gang && u.order.kind === "idle")
      .map((u) => u.id);
    if (idle.length === 0) continue;
    // Cada gangue mira num ponto colado ao centro, do seu lado, para os
    // grupos se encontrarem de frente.
    const base = world.bases[gang];
    moveUnits(
      world,
      idle,
      center + (base.x - center) * 0.03,
      center + (base.y - center) * 0.03,
    );
  }
}
