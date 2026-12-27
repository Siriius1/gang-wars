// A partida de treino do tutorial: a mesma cidade e as mesmas regras, mas com
// os rivais parados. Eles não nascem sozinhos; quem os põe na rua, na hora de
// cada lição, é o placeSquad. Assim o tutorial ensina o jogo de verdade, e não
// uma versão à parte que precisaria ser mantida igual.

import { CLASS_IDS, DEFAULT_CONFIG, type GameConfig } from "./config";
import type { ClassId, GangId, Vec, World } from "./types";
import { addUnit } from "./world";
import { hypot } from "./math";

/** Quem apanha no treino. */
export function sparringGang(player: GangId): GangId {
  return player === "red" ? "green" : "red";
}

/** `mine`: a classe do jogador. As dos rivais são as outras três. */
export function trainingConfig(mine: ClassId): GameConfig {
  const classes = { ...DEFAULT_CONFIG.classes };
  for (const id of CLASS_IDS)
    classes[id] =
      id === mine
        ? { ...classes[id], startingUnits: 8 }
        : {
            ...classes[id],
            startingUnits: 0,
            spawnInterval: Infinity,
            // Fracos de propósito: a lição é o controle, não a força.
            hp: 45,
            dps: 3,
          };
  return {
    ...DEFAULT_CONFIG,
    classes,
    unit: { ...DEFAULT_CONFIG.unit, maxPerGang: 40 },
    // Quem está aprendendo lê sem pressa: nada desmorona.
    pressure: { ...DEFAULT_CONFIG.pressure, startSeconds: Infinity },
    archer: { ...DEFAULT_CONFIG.archer, damage: 4 },
    arcade: { ...DEFAULT_CONFIG.arcade, captureSeconds: 5, fullForce: 6 },
  };
}

/** Põe um bando na rua, em formação em volta de at. Devolve os ids. */
export function placeSquad(
  world: World,
  gang: GangId,
  at: Vec,
  count: number,
): number[] {
  const ids: number[] = [];
  for (let i = 0; i < count; i++) {
    // Espalhados em espiral, para ninguém nascer em cima de ninguém.
    const angle = i * 2.4;
    const far = 26 * Math.sqrt(i);
    // O tutorial nunca vai para a rede, então aqui o Math serve.
    // eslint-disable-next-line no-restricted-properties
    const x = at.x + Math.cos(angle) * far;
    // eslint-disable-next-line no-restricted-properties
    const y = at.y + Math.sin(angle) * far;
    ids.push(addUnit(world, gang, x, y).id);
  }
  return ids;
}

/** Garante pelo menos count bonecos da gangue perto do ponto. */
export function ensureSquad(
  world: World,
  gang: GangId,
  at: Vec,
  count: number,
  range = 420,
): void {
  let near = 0;
  for (const unit of world.units.values())
    if (unit.gang === gang && hypot(unit.x - at.x, unit.y - at.y) <= range)
      near++;
  if (near < count) placeSquad(world, gang, at, count - near);
}

/** Tira os rivais que sobraram de uma lição pulada. */
export function dismissSquad(world: World, ids: Iterable<number>): void {
  for (const id of ids) world.units.delete(id);
}

/** Completa a carteira até dar para comprar alguma coisa. */
export function lendCoins(world: World, gang: GangId, atLeast: number): void {
  world.coins[gang] = Math.max(world.coins[gang], atLeast);
}

/** Uma base já castigada, para o cerco da última lição ser curto. */
export function softenBase(world: World, gang: GangId, hp: number): void {
  const base = world.bases[gang];
  if (!base.destroyed) base.hp = Math.min(base.hp, hp);
}
