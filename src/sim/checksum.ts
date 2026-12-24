// Um resumo do mundo em um número. No multiplayer, os dois lados comparam o
// deles de tempos em tempos: números diferentes provam que as partidas se
// separaram, e é melhor avisar do que deixar cada um jogar a sua.

import { GANG_IDS, UPGRADE_IDS } from "./config";
import type { World } from "./types";

/** FNV-1a sobre os bits exatos dos números (nada de arredondar). */
export function checksum(world: World): number {
  const real = new Float64Array(1);
  const bits = new Uint32Array(real.buffer);
  let hash = 0x811c9dc5;
  const add = (value: number): void => {
    real[0] = value;
    for (const part of bits) hash = Math.imul(hash ^ part, 0x01000193);
  };
  add(world.tick);
  add(world.nextUnitId);
  for (const unit of world.units.values()) {
    add(unit.id);
    add(unit.x);
    add(unit.y);
    add(unit.hp);
  }
  for (const gang of GANG_IDS) {
    add(world.bases[gang].hp);
    add(world.coins[gang]);
    for (const id of UPGRADE_IDS) add(world.upgrades[gang][id]);
  }
  return hash >>> 0;
}
