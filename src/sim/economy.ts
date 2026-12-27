// Moedas e loja. Cada boneco morto rende moedas para a gangue que deu o
// último golpe (mais por boneco mais forte), e derrubar uma base rende um
// bônus grande. As moedas compram melhorias para a gangue inteira: valem
// para os bonecos vivos e para os que ainda vão nascer.
//
// As melhorias não mexem na configuração (que é compartilhada): o motor
// pergunta aqui o dano, a vida, a velocidade etc. de cada gangue.

import {
  GANG_IDS,
  UPGRADE_IDS,
  type ClassStats,
  type UpgradeId,
} from "./config";
import type { GangId, World } from "./types";

/** Nenhuma melhoria comprada, para cada gangue. */
export function emptyUpgrades(): Record<GangId, Record<UpgradeId, number>> {
  const upgrades = {} as Record<GangId, Record<UpgradeId, number>>;
  for (const gang of GANG_IDS) {
    const levels = {} as Record<UpgradeId, number>;
    for (const id of UPGRADE_IDS) levels[id] = 0;
    upgrades[gang] = levels;
  }
  return upgrades;
}

/** O efeito total do nível comprado, ou 0 se não comprou nada. */
export function upgradeValue(
  world: World,
  gang: GangId,
  id: UpgradeId,
): number {
  const level = world.upgrades[gang][id];
  return level > 0 ? (world.config.shop[id][level - 1]?.value ?? 0) : 0;
}

/** Os números da gangue nesta partida, sem as melhorias: os da classe dela. */
export function statsOf(world: World, gang: GangId): ClassStats {
  return world.config.classes[world.classes[gang]];
}

// ------------------------------------------------- números com melhorias

export function unitDps(world: World, gang: GangId): number {
  return statsOf(world, gang).dps * (1 + upgradeValue(world, gang, "attack"));
}

export function unitMaxHp(world: World, gang: GangId): number {
  return statsOf(world, gang).hp * (1 + upgradeValue(world, gang, "defense"));
}

export function unitSpeed(world: World, gang: GangId): number {
  return world.config.unit.speed * (1 + upgradeValue(world, gang, "speed"));
}

/** Segundos entre um boneco e o próximo. O recrutamento tira uma fração. */
export function spawnInterval(world: World, gang: GangId): number {
  return (
    statsOf(world, gang).spawnInterval *
    (1 - upgradeValue(world, gang, "recruit"))
  );
}

export function archerDamage(world: World, gang: GangId): number {
  return (
    world.config.archer.damage * (1 + upgradeValue(world, gang, "watchmen"))
  );
}

/** Vida por segundo recuperada perto da base (0 sem o primeiros socorros). */
export function firstAidRate(world: World, gang: GangId): number {
  return upgradeValue(world, gang, "firstAid");
}

// ----------------------------------------------------------------- loja

export type Offer = {
  id: UpgradeId;
  /** O nível que seria comprado (1 = o primeiro). */
  level: number;
  price: number;
  value: number;
};

/** O próximo nível à venda numa linha, ou null se já está no máximo. */
export function nextOffer(
  world: World,
  gang: GangId,
  id: UpgradeId,
): Offer | null {
  const level = world.upgrades[gang][id];
  const next = world.config.shop[id][level];
  return next ? { id, level: level + 1, ...next } : null;
}

export function canBuy(world: World, gang: GangId, id: UpgradeId): boolean {
  const offer = nextOffer(world, gang, id);
  return (
    offer !== null &&
    world.coins[gang] >= offer.price &&
    !world.eliminated.includes(gang) &&
    !world.finished
  );
}

/**
 * Compra o próximo nível de uma linha. Devolve false se não tem moedas, se
 * a linha já está no máximo ou se a gangue caiu. Vale na hora: a vida extra
 * entra também nos bonecos vivos, na mesma proporção (quem está com metade
 * da vida continua com metade).
 */
export function buyUpgrade(world: World, gang: GangId, id: UpgradeId): boolean {
  if (!canBuy(world, gang, id)) return false;
  const offer = nextOffer(world, gang, id);
  if (!offer) return false;

  const oldMaxHp = unitMaxHp(world, gang);
  const base = world.bases[gang];
  const oldBaseMax = base.maxHp;

  world.coins[gang] -= offer.price;
  world.upgrades[gang][id] = offer.level;

  if (id === "defense") {
    const ratio = unitMaxHp(world, gang) / oldMaxHp;
    for (const unit of world.units.values()) {
      if (unit.gang !== gang) continue;
      unit.maxHp *= ratio;
      unit.hp *= ratio;
    }
  }
  if (id === "wall" && !base.destroyed) {
    base.maxHp = world.config.base.hp * (1 + offer.value);
    base.hp *= base.maxHp / oldBaseMax;
  }
  return true;
}

// ----------------------------------------------------------- recompensas

/** Paga a gangue que derrubou um boneco ou uma base. */
export function reward(
  world: World,
  gang: GangId,
  amount: number,
  x: number,
  y: number,
): void {
  if (amount <= 0) return;
  world.coins[gang] += amount;
  world.events.push({ kind: "reward", gang, amount, x, y });
}
