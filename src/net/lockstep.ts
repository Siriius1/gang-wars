// O coração do multiplayer: todos os lados rodam a mesma simulação e trocam só
// as ordens, nunca as posições dos bonecos. É a técnica "lockstep", a dos
// jogos de estratégia clássicos: com 600 bonecos, mandar o estado inteiro 10
// vezes por segundo seria muita coisa; as ordens são algumas centenas de bytes.
//
// A partida é dividida em turnos curtos. A ordem dada no turno N só vale uns
// turnos depois, e esse tempo é o que a mensagem tem para chegar aos outros.
// Ninguém começa um turno sem as ordens de todos: se a rede atrasa, a partida
// espera, em vez de cada lado ver uma coisa diferente.
//
// Quando alguém sai, o computador assume a gangue, e isso precisa acontecer no
// mesmo turno para todos os que ficaram. Quem escolhe o turno é o dono da sala.
//
// Aqui não há rede nem tela: quem envia é a função que o dono passar.

import { GANG_IDS } from "../sim/config";
import type { GangOrder } from "../sim/orders";
import type { GangId } from "../sim/types";

/** Passos da simulação em cada turno (6 passos = 0,1 s). */
export const TURN_STEPS = 6;
/**
 * Turnos entre dar a ordem e ela valer. Com duas pessoas, 0,2 s: ainda parece
 * na hora. Com mais, 0,3 s: a ordem de um convidado passa pelo dono da sala
 * antes de chegar aos outros, então o caminho é o dobro.
 */
export const delayFor = (players: number): number => (players > 2 ? 3 : 2);
/** De quantos em quantos turnos os dois lados comparam os mundos. */
export const CHECK_EVERY = 10;

/**
 * Quantos turnos alguém pode estar na frente dos outros. Quem joga direito não
 * passa de `delayFor`, porque espera pelos pacotes de todos; a folga é larga
 * só para não haver dúvida. Além disso é defeito ou má-fé, e guardar tudo
 * encheria a memória.
 */
export const MAX_AHEAD = 20;

/** Ordens por pacote, no máximo: ninguém clica tanto em 0,1 s. */
export const MAX_ORDERS = 60;

/** As ordens de uma gangue para um turno. */
export type TurnPacket = {
  turn: number;
  orders: GangOrder[];
  /** De tempos em tempos, o resumo do mundo no turno em que foi enviado. */
  sum?: number;
};

export type Turn = {
  /** As ordens a executar agora, na mesma sequência em todos os lados. */
  orders: readonly { gang: GangId; order: GangOrder }[];
  /** Quem saiu: a partir deste turno, a gangue é do computador. */
  left: readonly GangId[];
};

export type Lockstep = {
  /** Guarda uma ordem do jogador para o próximo pacote. */
  issue(order: GangOrder): void;
  /** Um pacote de outro jogador chegou. */
  receive(from: GangId, packet: TurnPacket): void;
  /**
   * Chamar antes de cada passo. null: falta o pacote de alguém, não dá para
   * andar. Quase sempre volta um turno sem nada para fazer.
   */
  advance(tick: number, sum: () => number): Turn | null;
  /** De quem falta o pacote que segura a partida. */
  waitingFor(): readonly GangId[];
  /** Essa gangue não manda mais nada a partir do turno dado. */
  drop(gang: GangId, turn: number): void;
  /** Sem conexão com ninguém: segue sozinho a partir do próximo turno. */
  alone(): void;
  /** Quantas pessoas ainda jogam, contando com esta. */
  players(): number;
  /** Quem está vendo um mundo diferente do meu. */
  odd(): ReadonlySet<GangId>;
};

const NOTHING: Turn = { orders: [], left: [] };

export function createLockstep(
  me: GangId,
  others: readonly GangId[],
  send: (packet: TurnPacket) => void,
): Lockstep {
  const delay = delayFor(others.length + 1);
  const playing = new Set<GangId>([me, ...others]);
  /** Quem vai sair, e em que turno. */
  const leaving = new Map<GangId, number>();
  /** Pacotes por turno e gangue; saem daqui quando o turno é executado. */
  const inbox = new Map<number, Map<GangId, TurnPacket>>();
  /** Os meus resumos por turno, e os dos outros que chegaram antes do meu. */
  const mySums = new Map<number, number>();
  const early = new Map<number, Map<GangId, number>>();
  const odd = new Set<GangId>();
  let outbox: GangOrder[] = [];
  let opened = -1;
  let waiting: GangId[] = [];
  let silent = false;

  const store = (gang: GangId, packet: TurnPacket): void => {
    const turn = inbox.get(packet.turn) ?? new Map<GangId, TurnPacket>();
    // O primeiro vale: um pacote repetido não muda um turno já combinado.
    if (!turn.has(gang)) turn.set(gang, packet);
    inbox.set(packet.turn, turn);
  };
  const gone = (gang: GangId, turn: number): boolean =>
    turn >= (leaving.get(gang) ?? Infinity);
  const compare = (gang: GangId, turn: number, sum: number): void => {
    // Fora dos turnos combinados não há o que comparar, nem por que guardar.
    if (turn % CHECK_EVERY !== 0) return;
    const known = mySums.get(turn);
    if (known === undefined) {
      const sums = early.get(turn) ?? new Map<GangId, number>();
      early.set(turn, sums.set(gang, sum));
    } else if (known !== sum) odd.add(gang);
  };
  /** O meu resumo deste turno, conferido com os que já tinham chegado. */
  const note = (turn: number, sum: number): void => {
    mySums.set(turn, sum);
    for (const [gang, theirs] of early.get(turn) ?? [])
      if (theirs !== sum) odd.add(gang);
    early.delete(turn);
    // Ninguém fica tão para trás: os turnos andam juntos.
    mySums.delete(turn - 10 * CHECK_EVERY);
  };

  return {
    issue(order) {
      if (outbox.length < MAX_ORDERS) outbox.push(order);
    },

    receive(from, packet) {
      if (from === me || !playing.has(from) || packet.turn <= opened) return;
      if (packet.turn > opened + delay + MAX_AHEAD) return;
      if (gone(from, packet.turn)) return;
      store(from, packet);
      if (packet.sum !== undefined)
        compare(from, packet.turn - delay, packet.sum);
    },

    advance(tick, sum) {
      // No meio de um turno não há o que esperar.
      if (tick % TURN_STEPS !== 0) return NOTHING;
      const turn = tick / TURN_STEPS;
      // Já aberto: no fim da partida o tempo para, e o passo se repete.
      if (turn === opened) return NOTHING;
      const packets = inbox.get(turn);
      // Os primeiros turnos não têm ordens: ninguém teve tempo de dar.
      waiting =
        turn < delay
          ? []
          : [...playing].filter((g) => !packets?.has(g) && !gone(g, turn));
      if (waiting.length > 0) return null;
      opened = turn;
      inbox.delete(turn);

      const mine: TurnPacket = { turn: turn + delay, orders: outbox };
      outbox = [];
      if (turn % CHECK_EVERY === 0 && playing.size > 1) {
        mine.sum = sum();
        note(turn, mine.sum);
      }
      store(me, mine);
      if (!silent) send(mine);

      // Sempre na ordem das gangues, e não na de chegada.
      const left = GANG_IDS.filter((g) => playing.has(g) && gone(g, turn));
      for (const gang of left) playing.delete(gang);
      const orders = GANG_IDS.flatMap((gang) =>
        gone(gang, turn)
          ? []
          : (packets?.get(gang)?.orders ?? []).map((order) => ({
              gang,
              order,
            })),
      );
      return { orders, left };
    },

    waitingFor: () => waiting,
    drop(gang, turn) {
      if (gang !== me && playing.has(gang) && !leaving.has(gang))
        leaving.set(gang, turn);
    },
    alone() {
      silent = true;
      for (const gang of playing)
        if (gang !== me) leaving.set(gang, opened + 1);
    },
    players: () => playing.size,
    odd: () => odd,
  };
}
