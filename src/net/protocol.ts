// As mensagens entre os dois navegadores, e a conferência de tudo o que
// chega. Quem está do outro lado pode ter um jogo antigo, com defeito ou
// alterado: o que não tiver o formato certo é descartado aqui, antes de chegar
// perto da simulação.

import {
  CLASS_IDS,
  DIFFICULTIES,
  GANG_IDS,
  UPGRADE_IDS,
  type Difficulty,
} from "../sim/config";
import type { GangOrder } from "../sim/orders";
import type { ClassId, GangId, TargetRef } from "../sim/types";
import { MAX_ORDERS, type TurnPacket } from "./lockstep";

/** O que cada um escolhe na sala. `look` é o visual, só aparência. */
export type Pick = { cls: ClassId; look: string };

/** Um lugar na sala, como o dono o anuncia. O dono é sempre o 0. */
export type Seat = Pick & {
  id: number;
  /** Ainda está numa partida. */
  away: boolean;
  /** Se roda a mesma versão do jogo que o dono. */
  same: boolean;
};

/** Por que o computador assumiu uma gangue. */
export type Farewell = "left" | "desync";

export type Message =
  /**
   * Ao conectar, os dois lados. O convidado diz também a classe que quer e o
   * visual que usa em cada uma, porque quem anuncia a sala é o dono.
   */
  | { t: "hello"; version: string; cls?: ClassId; looks?: Looks }
  // Do convidado para o dono.
  /** Quero trocar de classe. */
  | { t: "pick"; cls: ClassId }
  /** Saí da partida (e voltei para a sala). */
  | { t: "left" }
  // Do dono para os convidados.
  | { t: "room"; you: number; seats: Seat[] }
  | {
      t: "start";
      seed: number;
      difficulty: Difficulty;
      blackout: boolean;
      players: Pick[];
      /** Qual dos jogadores é quem recebe. */
      you: number;
    }
  | { t: "drop"; gang: GangId; turn: number; why: Farewell }
  /** Dos dois lados. O dono diz de que gangue é; o convidado só manda a sua. */
  | ({ t: "turn"; gang?: GangId } & TurnPacket);

export type Looks = Partial<Record<ClassId, string>>;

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
const isClass = (v: unknown): v is ClassId => CLASS_IDS.includes(v as ClassId);
const isWord = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 200;

function readPick(v: unknown): Pick | null {
  if (!isObject(v) || !isClass(v.cls) || !isWord(v.look)) return null;
  return { cls: v.cls, look: v.look };
}

function readLooks(v: unknown): Looks | null {
  if (!isObject(v)) return null;
  const looks: Looks = {};
  for (const cls of CLASS_IDS) if (isWord(v[cls])) looks[cls] = v[cls];
  return looks;
}

/** De 1 a 4 lugares. A classe pode repetir. */
function readList<T extends Pick>(
  v: unknown,
  read: (item: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > GANG_IDS.length)
    return null;
  const list = v.map(read);
  return list.every((item) => item !== null) ? list : null;
}

function readSeat(v: unknown): Seat | null {
  const pick = readPick(v);
  if (!pick || !isObject(v) || !isInt(v.id)) return null;
  if (typeof v.away !== "boolean" || typeof v.same !== "boolean") return null;
  return { ...pick, id: v.id, away: v.away, same: v.same };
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
    ...(isGang(v.gang) && { gang: v.gang }),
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
    case "hello": {
      if (!isWord(v.version)) return null;
      const looks = readLooks(v.looks);
      return {
        t: "hello",
        version: v.version,
        ...(isClass(v.cls) && { cls: v.cls }),
        ...(looks && { looks }),
      };
    }
    case "pick":
      return isClass(v.cls) ? { t: "pick", cls: v.cls } : null;
    case "room": {
      const seats = readList(v.seats, readSeat);
      return seats && isInt(v.you) ? { t: "room", you: v.you, seats } : null;
    }
    case "start": {
      const players = readList(v.players, readPick);
      const difficulty = DIFFICULTIES.find((d) => d === v.difficulty);
      if (!players || players.length < 2 || !difficulty) return null;
      if (!isInt(v.seed, 0xffffffff) || typeof v.blackout !== "boolean")
        return null;
      if (!isInt(v.you, players.length - 1)) return null;
      const { seed, blackout, you } = v;
      return { t: "start", seed, difficulty, blackout, players, you };
    }
    case "drop": {
      if (!isGang(v.gang) || !isInt(v.turn)) return null;
      const why = v.why === "desync" ? "desync" : "left";
      return { t: "drop", gang: v.gang, turn: v.turn, why };
    }
    case "turn":
      return readTurn(v);
    case "left":
      return { t: "left" };
    default:
      return null;
  }
}
