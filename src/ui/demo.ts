// Modo demonstração (?demo no endereço), provisório até a IA da entrega 5:
// de tempos em tempos, os bonecos parados de cada gangue correm para perto do
// centro e brigam. Serve só para ver a tela funcionando com ação.

import { moveUnits } from "../sim/commands";
import { GANG_IDS } from "../sim/config";
import type { World } from "../sim/types";
import { STEPS_PER_SECOND } from "../sim/world";

const EVERY = 6 * STEPS_PER_SECOND;

export function runDemo(world: World): void {
  if (world.tick % EVERY !== 0) return;
  const { center } = world.map;
  for (const gang of GANG_IDS) {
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
