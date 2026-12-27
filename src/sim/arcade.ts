// O fliperama: o prédio no meio da praça central, à mesma distância das
// quatro bases. Quem fica sozinho em volta dele por um tempo toma conta, e ele
// rende moedas até outra gangue tomar.
//
// Por que moedas, e não bonecos ou dano: a moeda passa pela loja, então quem
// domina o centro ainda precisa escolher o que fazer com a vantagem.

import type { Building } from "./city";
import { GANG_IDS } from "./config";
import { reward, statsOf } from "./economy";
import type { GangId, Unit, Vec, World } from "./types";
import { hypot } from "./math";

export type Arcade = {
  building: Building;
  /** De quem é (null = de ninguém ainda). */
  owner: GangId | null;
  /** Quem está tomando e quanto já tomou, de 0 a 1. */
  taker: GangId | null;
  progress: number;
  /** Duas gangues ou mais em volta: a conquista para até sobrar uma. */
  contested: boolean;
  /** Passos até o próximo pagamento. */
  payCooldown: number;
};

export function createArcade(building: Building | undefined): Arcade | null {
  if (!building) return null;
  return {
    building,
    owner: null,
    taker: null,
    progress: 0,
    contested: false,
    payCooldown: 0,
  };
}

/** Distância de um ponto até a parede do prédio (0 encostado ou dentro). */
export function distanceToArcade(arcade: Arcade, p: Vec): number {
  const { x, y, w, h } = arcade.building;
  return hypot(
    Math.max(x - p.x, 0, p.x - x - w),
    Math.max(y - p.y, 0, p.y - y - h),
  );
}

/** Se o boneco está na faixa em volta do prédio, onde a conquista conta. */
export function inArcadeZone(world: World, unit: Vec): boolean {
  return (
    world.arcade !== null &&
    distanceToArcade(world.arcade, unit) <= world.config.arcade.range
  );
}

/**
 * Um passo do fliperama. stepsPerSecond vem de fora para este arquivo não
 * importar o world.ts (que importa este).
 */
export function updateArcade(world: World, stepsPerSecond: number): void {
  const { arcade } = world;
  if (!arcade) return;
  const { captureSeconds, fullForce, payout, payoutSeconds } =
    world.config.arcade;

  // Dono eliminado: o prédio volta a ser de ninguém.
  if (arcade.owner && world.eliminated.includes(arcade.owner))
    arcade.owner = null;

  const here: Record<GangId, number> = { green: 0, gray: 0, purple: 0, red: 0 };
  for (const unit of world.units.values())
    if (unit.hp > 0 && inArcadeZone(world, unit)) here[unit.gang]++;
  const present = GANG_IDS.filter((g) => here[g] > 0);
  arcade.contested = present.length > 1;

  const only = present.length === 1 ? present[0]! : null;
  const perStep = 1 / (captureSeconds * stepsPerSecond);
  if (only && only !== arcade.owner) {
    // A força é medida em segundos de produção, e não em cabeças: 4 da Serpente
    // e 1 do Dragão custam o mesmo tempo de base e tomam na mesma velocidade.
    const force = here[only] * statsOf(world, only).spawnInterval;
    const rate = Math.min(1, force / fullForce) * perStep;
    if (arcade.taker === only || arcade.progress <= 0) {
      arcade.taker = only;
      arcade.progress += rate;
    } else {
      // Primeiro desfaz o que outra gangue já tinha tomado.
      arcade.progress -= rate * 2;
    }
  } else if (present.length === 0 || only) {
    // Ninguém, ou só o dono, em volta: a conquista pela metade se desfaz.
    arcade.progress -= perStep;
  }
  if (arcade.progress <= 0) {
    arcade.progress = 0;
    if (arcade.taker !== only || only === arcade.owner) arcade.taker = null;
  }
  if (arcade.taker && arcade.progress >= 1) {
    const from = arcade.owner;
    arcade.owner = arcade.taker;
    arcade.taker = null;
    arcade.progress = 0;
    arcade.payCooldown = Math.round(payoutSeconds * stepsPerSecond);
    world.events.push({ kind: "arcadeTaken", gang: arcade.owner, from });
  }

  if (!arcade.owner) return;
  if (--arcade.payCooldown > 0) return;
  arcade.payCooldown = Math.round(payoutSeconds * stepsPerSecond);
  const { x, y, w } = arcade.building;
  reward(world, arcade.owner, payout, x + w / 2, y);
}

/**
 * Onde um bando vindo de from deve parar para tomar o prédio: no meio da
 * calçada do lado de lá ou de cá, conforme de onde vem.
 */
export function arcadeDoor(arcade: Arcade, from: Vec): Vec {
  const { x, y, w, h } = arcade.building;
  const above = from.y < y + h / 2;
  return { x: x + w / 2, y: above ? y - 55 : y + h + 55 };
}

/** Bonecos de outras gangues perto do prédio. */
export function rivalsNearArcade(
  world: World,
  gang: GangId,
  range: number,
): Unit[] {
  const { arcade } = world;
  if (!arcade) return [];
  return [...world.units.values()].filter(
    (u) => u.gang !== gang && distanceToArcade(arcade, u) <= range,
  );
}
