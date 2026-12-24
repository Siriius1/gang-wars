// O coração do multiplayer: os dois lados rodam a mesma simulação e trocam só
// as ordens, nunca as posições dos bonecos. É a técnica "lockstep", a dos
// jogos de estratégia clássicos: com 600 bonecos, mandar o estado inteiro 10
// vezes por segundo seria muita coisa; as ordens são algumas centenas de bytes.
//
// A partida é dividida em turnos curtos. A ordem dada no turno N só vale no
// turno N + DELAY, e esse tempo é o que a mensagem tem para chegar ao outro
// lado. Ninguém começa um turno sem as ordens de todos: se a rede atrasa, a
// partida espera, em vez de os dois lados verem coisas diferentes.
//
// Aqui não há rede nem tela: quem envia é a função que o dono passar.

import { GANG_IDS } from "../sim/config";
import type { GangOrder } from "../sim/orders";
import type { GangId } from "../sim/types";

/** Passos da simulação em cada turno (6 passos = 0,1 s). */
export const TURN_STEPS = 6;
/** Turnos entre dar a ordem e ela valer (0,2 s: ainda parece na hora). */
export const DELAY = 2;
/** De quantos em quantos turnos os dois lados comparam os mundos. */
export const CHECK_EVERY = 10;

/** Ordens por pacote, no máximo: ninguém clica tanto em 0,1 s. */
export const MAX_ORDERS = 60;

/** As ordens de uma gangue para um turno. */
export type TurnPacket = {
  turn: number;
  orders: GangOrder[];
  /** O resumo do mundo no começo do turno `turn - DELAY`, nos conferidos. */
  sum?: number;
};

export type Lockstep = {
  /** Guarda uma ordem do jogador para o próximo pacote. */
  issue(order: GangOrder): void;
  /** Um pacote do outro lado chegou. */
  receive(from: GangId, packet: TurnPacket): void;
  /**
   * Chamar antes de cada passo. null: falta o pacote de alguém, não dá para
   * andar. Senão, as ordens a executar agora, na mesma sequência nos dois
   * lados (quase sempre nenhuma).
   */
  advance(
    tick: number,
    sum: () => number,
  ): { gang: GangId; order: GangOrder }[] | null;
  /** O outro lado saiu: daqui em diante ninguém espera por ele. */
  drop(gang: GangId): void;
  /** Se os mundos dos dois lados deixaram de ser iguais. */
  desynced(): boolean;
};

export function createLockstep(
  me: GangId,
  others: readonly GangId[],
  send: (packet: TurnPacket) => void,
): Lockstep {
  const playing = new Set<GangId>([me, ...others]);
  /** Pacotes por turno e gangue; saem daqui quando o turno é executado. */
  const inbox = new Map<number, Map<GangId, TurnPacket>>();
  /** Os meus resumos à espera dos do outro lado, e vice-versa. */
  const sums = new Map<number, number>();
  let outbox: GangOrder[] = [];
  let opened = -1;
  let broken = false;

  const store = (gang: GangId, packet: TurnPacket): void => {
    const turn = inbox.get(packet.turn) ?? new Map<GangId, TurnPacket>();
    // O primeiro vale: um pacote repetido não muda um turno já combinado.
    if (!turn.has(gang)) turn.set(gang, packet);
    inbox.set(packet.turn, turn);
  };
  const compare = (turn: number, sum: number): void => {
    const known = sums.get(turn);
    if (known === undefined) sums.set(turn, sum);
    else {
      sums.delete(turn);
      if (known !== sum) broken = true;
    }
  };

  return {
    issue(order) {
      if (outbox.length < MAX_ORDERS) outbox.push(order);
    },

    receive(from, packet) {
      if (from === me || !playing.has(from) || packet.turn <= opened) return;
      store(from, packet);
      if (packet.sum !== undefined) compare(packet.turn - DELAY, packet.sum);
    },

    advance(tick, sum) {
      // No meio de um turno não há o que esperar.
      if (tick % TURN_STEPS !== 0) return [];
      const turn = tick / TURN_STEPS;
      // Já aberto: no fim da partida o tempo para, e o passo se repete.
      if (turn === opened) return [];
      const packets = inbox.get(turn);
      // Os primeiros turnos não têm ordens: ninguém teve tempo de dar.
      if (turn >= DELAY)
        for (const gang of playing) if (!packets?.has(gang)) return null;
      opened = turn;
      inbox.delete(turn);

      const mine: TurnPacket = { turn: turn + DELAY, orders: outbox };
      outbox = [];
      if (turn % CHECK_EVERY === 0 && playing.size > 1) {
        mine.sum = sum();
        compare(turn, mine.sum);
      }
      store(me, mine);
      send(mine);

      // Sempre na ordem das gangues, e não na de chegada.
      return GANG_IDS.flatMap((gang) =>
        (packets?.get(gang)?.orders ?? []).map((order) => ({ gang, order })),
      );
    },

    drop: (gang) => {
      if (gang !== me) playing.delete(gang);
    },
    desynced: () => broken,
  };
}
