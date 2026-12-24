// As linhas da loja que aparecem no corpo dos bonecos: punhos (ataque),
// jaqueta (defesa) e calçado (velocidade). Cada nível comprado veste todos os
// bonecos da gangue, inclusive os que já estão na rua, porque a melhoria vale
// para todos. As peças em si são desenhadas pelo fighter.ts.

import type { UpgradeId } from "../sim/config";
import type { LookId } from "./looks";

/** Níveis comprados que aparecem no boneco (0 = nada), e o visual ganho. */
export type Gear = {
  attack: number;
  defense: number;
  speed: number;
  look: LookId;
};

export const NO_GEAR: Gear = {
  attack: 0,
  defense: 0,
  speed: 0,
  look: "none",
};

export function gearOf(levels: Record<UpgradeId, number>, look: LookId): Gear {
  return {
    attack: levels.attack,
    defense: levels.defense,
    speed: levels.speed,
    look,
  };
}
