// As mensagens entre os dois navegadores, e a conferência de tudo o que
// chega. Quem está do outro lado pode ter um jogo antigo, com defeito ou
// alterado: o que não tiver o formato certo é descartado aqui, antes de chegar
// perto da simulação.

import {
  DIFFICULTIES,
  GANG_IDS,
  UPGRADE_IDS,
  type Difficulty,
} from "../sim/config";
import type { GangOrder } from "../sim/orders";
import type { GangId, TargetRef } from "../sim/types";
import { MAX_ORDERS, type TurnPacket } from "./lockstep";

/** O que cada um escolhe na sala. `look` é o visual, só aparência. */
export type Pick = { gang: GangId; look: string };

export type Message =
  /** Ao conectar: qual versão do jogo está rodando. */
  | { t: "hello"; version: string }
  | ({ t: "pick" } & Pick)
  /** Só o dono da sala manda. Traz a escolha final dos dois. */
  | {
      t: "start";
      seed: number;
      difficulty: Difficulty;
      blackout: boolean;
      host: Pick;
      guest: Pick;
    }
  | ({ t: "turn" } & TurnPacket)
  /** Saiu da partida (e voltou para a sala). */
  | { t: "left" };

/** Limites folgados: são 150 bonecos por gangue. */
const MAX_TEXT = 200_000;
const MAX_IDS = 1000;
const MAX_PLACE = 100_000;

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose =>
  typeof v === "object" && v !== null;
const isInt = (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
const isPlace = (v: unknown): v is number =>
  typeof v === "number" && Math.abs(v) <= MAX_PLACE;
const isGang = (v: unknown): v is GangId => GANG_IDS.includes(v as GangId);
const isWord = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 200;

function readPick(v: unknown): Pick | null {
  if (!isObject(v) || !isGang(v.gang) || !isWord(v.look)) return null;
  return { gang: v.gang, look: v.look };
}

function readTarget(v: unknown): TargetRef | null {
  if (!isObject(v)) return null;
  if (v.kind === "unit" && isInt(v.id)) return { kind: "unit", id: v.id };
  if (v.kind === "base" && isGang(v.gang))
    return { kind: "base", gang: v.gang };
  return null;
}

function readOrder(v: unknown): GangOrder | null {
  if (!isObject(v)) return null;
  if (v.kind === "buy") {
    const id = UPGRADE_IDS.find((u) => u === v.id);
    return id ? { kind: "buy", id } : null;
  }
  const { ids } = v;
  if (!Array.isArray(ids) || ids.length > MAX_IDS) return null;
  if (!ids.every((id): id is number => isInt(id))) return null;
  if (v.kind === "attack") {
    const target = readTarget(v.target);
    return target && { kind: "attack", ids, target };
  }
  if (v.kind !== "move" && v.kind !== "attackMove") return null;
  if (!isPlace(v.x) || !isPlace(v.y)) return null;
  return { kind: v.kind, ids, x: v.x, y: v.y };
}

function readTurn(v: Loose): Message | null {
  if (!isInt(v.turn) || !Array.isArray(v.orders)) return null;
  if (v.orders.length > MAX_ORDERS) return null;
  // Uma ordem estragada anula o pacote todo: executar só parte dele faria os
  // dois lados divergirem sem ninguém saber por quê.
  const orders: GangOrder[] = [];
  for (const item of v.orders) {
    const order = readOrder(item);
    if (!order) return null;
    orders.push(order);
  }
  if (v.sum !== undefined && !isInt(v.sum, 0xffffffff)) return null;
  return {
    t: "turn",
    turn: v.turn,
    orders,
    ...(v.sum !== undefined && { sum: v.sum }),
  };
}

/** null se não for uma mensagem do jogo, inteira e com valores possíveis. */
export function parseMessage(text: string): Message | null {
  if (text.length > MAX_TEXT) return null;
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(v)) return null;
  switch (v.t) {
    case "hello":
      return isWord(v.version) ? { t: "hello", version: v.version } : null;
    case "pick": {
      const pick = readPick(v);
      return pick && { t: "pick", ...pick };
    }
    case "start": {
      const host = readPick(v.host);
      const guest = readPick(v.guest);
      const difficulty = DIFFICULTIES.find((d) => d === v.difficulty);
      if (!host || !guest || host.gang === guest.gang || !difficulty)
        return null;
      if (!isInt(v.seed, 0xffffffff) || typeof v.blackout !== "boolean")
        return null;
      const { seed, blackout } = v;
      return { t: "start", seed, difficulty, blackout, host, guest };
    }
    case "turn":
      return readTurn(v);
    case "left":
      return { t: "left" };
    default:
      return null;
  }
}
