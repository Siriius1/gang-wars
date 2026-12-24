// A sala: depois de ligados, os dois escolhem a gangue, e o dono da sala
// começa a partida. Continua de pé entre uma partida e outra, para a revanche
// não precisar de convite novo. Não sabe de tela nem de WebRTC: conversa por
// qualquer Link, e nos testes ele é de mentira.

import { GANG_IDS, type Difficulty } from "../sim/config";
import type { GangId } from "../sim/types";
import type { Link } from "./link";
import type { TurnPacket } from "./lockstep";
import { parseMessage, type Message, type Pick } from "./protocol";

export type Settings = { difficulty: Difficulty; blackout: boolean };
export type Start = Extract<Message, { t: "start" }>;

export type RoomEvents = {
  /** Alguma coisa da sala mudou: redesenhar. */
  onChange(): void;
  onStart(start: Start): void;
  onTurn(packet: TurnPacket): void;
  /** O outro saiu da partida, mas segue na sala. */
  onLeft(): void;
  /** A conexão acabou. */
  onClosed(): void;
};

export type Room = {
  readonly host: boolean;
  mine(): Pick;
  theirs(): Pick | null;
  /** false: o outro está com outra versão do jogo e não dá para jogar. */
  sameVersion(): boolean;
  /** Só o dono começa, com os dois na sala e em gangues diferentes. */
  canStart(): boolean;
  pick(pick: Pick): void;
  start(settings: Settings, seed: number): void;
  sendTurn(packet: TurnPacket): void;
  /** Saí da partida e voltei para a sala. */
  leaveMatch(): void;
  close(): void;
};

export function createRoom(
  link: Link,
  host: boolean,
  version: string,
  first: Pick,
  /** O visual que o jogador usa em cada gangue, para a troca automática. */
  lookOf: (gang: GangId) => string,
  events: RoomEvents,
): Room {
  let mine = first;
  let theirs: Pick | null = null;
  let sameVersion = true;
  /** O outro já voltou da partida anterior. */
  let back = true;
  let open = true;

  const send = (message: Message): void => link.send(JSON.stringify(message));
  const choose = (pick: Pick): void => {
    mine = pick;
    send({ t: "pick", ...pick });
  };
  const canStart = (): boolean =>
    host &&
    open &&
    back &&
    sameVersion &&
    theirs !== null &&
    theirs.gang !== mine.gang;

  // Antes de escutar: a resposta ao que já chegou (ceder a gangue) precisa
  // sair depois da primeira escolha, senão a escolha antiga ficaria valendo.
  send({ t: "hello", version });
  choose(first);
  link.listen(
    (text) => {
      const message = parseMessage(text);
      if (!message) return;
      switch (message.t) {
        case "hello":
          sameVersion = message.version === version;
          break;
        case "pick":
          theirs = { gang: message.gang, look: message.look };
          // Os dois na mesma gangue: o convidado cede e pega a próxima livre.
          if (!host && theirs.gang === mine.gang) {
            const free = GANG_IDS.find((g) => g !== message.gang)!;
            choose({ gang: free, look: lookOf(free) });
          }
          break;
        case "start":
          if (host || !sameVersion) return;
          mine = message.guest;
          theirs = message.host;
          back = false;
          events.onStart(message);
          return;
        case "turn":
          events.onTurn(message);
          return;
        case "left":
          back = true;
          events.onLeft();
          break;
      }
      events.onChange();
    },
    () => {
      if (!open) return;
      open = false;
      events.onClosed();
    },
  );

  return {
    host,
    mine: () => mine,
    theirs: () => theirs,
    sameVersion: () => sameVersion,
    canStart,
    pick(pick) {
      if (pick.gang === theirs?.gang) return;
      choose(pick);
      events.onChange();
    },
    start({ difficulty, blackout }, seed) {
      if (!canStart() || !theirs) return;
      const start: Start = {
        t: "start",
        seed,
        difficulty,
        blackout,
        host: mine,
        guest: theirs,
      };
      back = false;
      send(start);
      events.onStart(start);
    },
    sendTurn: ({ turn, orders, sum }) =>
      send({ t: "turn", turn, orders, ...(sum !== undefined && { sum }) }),
    leaveMatch: () => send({ t: "left" }),
    close() {
      open = false;
      link.close();
    },
  };
}
