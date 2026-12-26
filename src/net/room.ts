// A sala: de 2 a 4 pessoas escolhem as gangues, e o dono começa a partida.
// Continua de pé entre uma partida e outra, para a revanche não precisar de
// convite novo. Não sabe de tela nem de WebRTC: conversa por qualquer Link, e
// nos testes ele é de mentira.
//
// A sala é uma estrela. Cada convidado só está ligado ao dono, que repassa as
// ordens de um para os outros. Todos ligados com todos seriam até 6 conexões,
// cada uma com o seu convite e a sua resposta. E ter um centro resolve outra
// coisa: quando alguém cai, é o dono quem diz em que turno, e assim todos
// entregam a gangue ao computador no mesmo instante.

import { GANG_IDS, type Difficulty } from "../sim/config";
import type { GangId } from "../sim/types";
import type { Link } from "./link";
import { delayFor, type TurnPacket } from "./lockstep";
import {
  parseMessage,
  type Farewell,
  type Looks,
  type Message,
  type Seat,
} from "./protocol";

export type Settings = { difficulty: Difficulty; blackout: boolean };
export type Start = Extract<Message, { t: "start" }>;
/** A gangue que a pessoa quer e o visual que ela usa em cada uma. */
export type Wish = { gang: GangId; looks: Looks };

/** Uma pessoa por gangue. */
export const MAX_SEATS = GANG_IDS.length;

export type RoomEvents = {
  /** Alguma coisa da sala mudou: redesenhar. */
  onChange(): void;
  onStart(start: Start): void;
  onTurn(gang: GangId, packet: TurnPacket): void;
  /** Alguém saiu da partida: a gangue é do computador a partir do turno. */
  onDrop(gang: GangId, turn: number, why: Farewell): void;
  /** Sem ninguém na partida: ela segue só neste computador. */
  onAlone(why: Farewell): void;
  /** Só para o convidado: a sala acabou. */
  onClosed(): void;
};

export type Room = {
  readonly host: boolean;
  /** O meu lugar; null enquanto o dono não responde. */
  me(): Seat | null;
  seats(): readonly Seat[];
  /** false: alguém está com outra versão do jogo e não dá para jogar. */
  sameVersion(): boolean;
  /** Só o dono começa, com duas pessoas ou mais, todas na sala. */
  canStart(): boolean;
  /**
   * Trocar de gangue. Uma que já tem dono só dá para pegar com a sala cheia,
   * e aí os dois trocam: sem isso, ninguém mais conseguiria mudar.
   */
  pick(gang: GangId): void;
  start(settings: Settings, seed: number): void;
  sendTurn(packet: TurnPacket): void;
  /** O mundo dessa gangue ficou diferente do meu. */
  expel(gang: GangId): void;
  /** Saí da partida e voltei para a sala. */
  leaveMatch(): void;
  close(): void;
};

export type HostRoom = Room & {
  /** Mais alguém se conectou. */
  join(link: Link): void;
};

// ------------------------------------------------------------------- dono

type Guest = Seat & { looks: Looks; link: Link | null };

export function createHostRoom(
  version: string,
  wish: Wish,
  events: RoomEvents,
): HostRoom {
  const me: Guest = {
    id: 0,
    gang: wish.gang,
    look: wish.looks[wish.gang] ?? "none",
    looks: wish.looks,
    away: false,
    same: true,
    link: null,
  };
  let seats: Guest[] = [me];
  let nextId = 1;
  let open = true;
  /** Todos os ligados, mesmo os que ainda não se apresentaram. */
  const links = new Set<Link>();
  /** Quem joga a partida de agora, e o último turno que cada um mandou. */
  const playing = new Map<GangId, { seat: Guest; last: number }>();

  const send = (link: Link | null, message: Message): void =>
    link?.send(JSON.stringify(message));
  const view = ({ id, gang, look, away, same }: Guest): Seat => ({
    id,
    gang,
    look,
    away,
    same,
  });
  const announce = (): void => {
    const all = seats.map(view);
    for (const seat of seats)
      send(seat.link, { t: "room", you: seat.id, seats: all });
    events.onChange();
  };
  const dress = (seat: Guest, gang: GangId): void => {
    seat.gang = gang;
    seat.look = seat.looks[gang] ?? "none";
  };
  const change = (seat: Guest, gang: GangId): void => {
    if (seat.away || seat.gang === gang) return;
    const holder = seats.find((s) => s.gang === gang);
    if (holder) {
      if (seats.length < MAX_SEATS || holder.away) return;
      dress(holder, seat.gang);
    }
    dress(seat, gang);
    announce();
  };
  /** A gangue que essa pessoa joga na partida de agora. */
  const gangOf = (seat: Guest): GangId | undefined =>
    [...playing].find(([, p]) => p.seat === seat)?.[0];
  /** Manda para todos os convidados da partida, menos o próprio. */
  const relay = (from: GangId, message: Message): void => {
    for (const [gang, { seat }] of playing)
      if (gang !== from) send(seat.link, message);
  };
  const turn = (gang: GangId, { turn, orders, sum }: TurnPacket): void => {
    const player = playing.get(gang);
    // O canal entrega em ordem e sem falhas: fora de sequência é defeito.
    if (!player || turn !== player.last + 1) return;
    player.last = turn;
    const packet = { turn, orders, ...(sum !== undefined && { sum }) };
    relay(gang, { t: "turn", gang, ...packet });
    if (player.seat !== me && gangOf(me)) events.onTurn(gang, packet);
  };
  const drop = (gang: GangId | undefined, why: Farewell): void => {
    const player = gang && playing.get(gang);
    if (!player) return;
    playing.delete(gang);
    // Tudo o que ele mandou já foi repassado, então todos têm até o último.
    const turn = player.last + 1;
    relay(gang, { t: "drop", gang, turn, why });
    if (player.seat !== me && gangOf(me)) events.onDrop(gang, turn, why);
  };
  const canStart = (): boolean =>
    open && seats.length > 1 && seats.every((s) => s.same && !s.away);

  return {
    host: true,
    me: () => view(me),
    seats: () => seats.map(view),
    sameVersion: () => seats.every((s) => s.same),
    canStart,
    pick: (gang) => change(me, gang),

    join(link) {
      if (!open || links.size >= MAX_SEATS - 1) return link.close();
      links.add(link);
      let seat: Guest | null = null;
      send(link, { t: "hello", version });
      link.listen(
        (text) => {
          const message = parseMessage(text);
          if (!message) return;
          if (!seat) {
            if (message.t !== "hello") return;
            const taken = new Set(seats.map((s) => s.gang));
            const gang =
              message.gang && !taken.has(message.gang)
                ? message.gang
                : GANG_IDS.find((g) => !taken.has(g))!;
            const looks = message.looks ?? {};
            seat = {
              id: nextId++,
              gang,
              look: looks[gang] ?? "none",
              looks,
              away: false,
              same: message.version === version,
              link,
            };
            seats = [...seats, seat];
            announce();
          } else if (message.t === "pick") change(seat, message.gang);
          else if (message.t === "turn") {
            const gang = gangOf(seat);
            if (gang) turn(gang, message);
          } else if (message.t === "left") {
            drop(gangOf(seat), "left");
            seat.away = false;
            announce();
          }
        },
        () => {
          links.delete(link);
          if (!open || !seat) return;
          drop(gangOf(seat), "left");
          seats = seats.filter((s) => s !== seat);
          announce();
        },
      );
    },

    start({ difficulty, blackout }, seed) {
      if (!canStart()) return;
      const players = seats.map(({ gang, look }) => ({ gang, look }));
      const common = {
        t: "start",
        seed,
        difficulty,
        blackout,
        players,
      } as const;
      const last = delayFor(players.length) - 1;
      playing.clear();
      for (const seat of seats) {
        playing.set(seat.gang, { seat, last });
        seat.away = true;
      }
      seats.forEach((seat, you) => send(seat.link, { ...common, you }));
      announce();
      events.onStart({ ...common, you: seats.indexOf(me) });
    },

    sendTurn(packet) {
      const gang = gangOf(me);
      if (gang) turn(gang, packet);
    },
    expel(gang) {
      const seat = playing.get(gang)?.seat;
      drop(gang, "desync");
      // Ele também percebe sozinho; isto só garante.
      if (seat) send(seat.link, { t: "drop", gang, turn: 0, why: "desync" });
    },
    leaveMatch() {
      // A partida dos outros continua: esta aba segue repassando as ordens.
      drop(gangOf(me), "left");
      me.away = false;
      announce();
    },
    close() {
      open = false;
      for (const link of [...links]) link.close();
    },
  };
}

// -------------------------------------------------------------- convidado

export function createGuestRoom(
  link: Link,
  version: string,
  wish: Wish,
  events: RoomEvents,
): Room {
  let seats: readonly Seat[] = [];
  let you = -1;
  let sameVersion = true;
  let open = true;
  /** A gangue da partida de agora; null na sala. */
  let playing: GangId | null = null;
  /** A do dono, enquanto ele estiver na partida. */
  let hostGang: GangId | null = null;

  const send = (message: Message): void => link.send(JSON.stringify(message));
  const me = (): Seat | null => seats.find((s) => s.id === you) ?? null;

  link.listen(
    (text) => {
      const message = parseMessage(text);
      if (!message) return;
      switch (message.t) {
        case "hello":
          sameVersion = message.version === version;
          break;
        case "room":
          ({ seats, you } = message);
          break;
        case "start":
          if (!sameVersion) return;
          playing = message.players[message.you]!.gang;
          hostGang = message.players[0]!.gang;
          events.onStart(message);
          return;
        case "turn":
          if (playing && message.gang) events.onTurn(message.gang, message);
          return;
        case "drop":
          if (!playing) return;
          if (message.gang === hostGang) hostGang = null;
          if (message.gang === playing) events.onAlone(message.why);
          else events.onDrop(message.gang, message.turn, message.why);
          return;
        default:
          return;
      }
      events.onChange();
    },
    () => {
      if (!open) return;
      open = false;
      if (playing) events.onAlone("left");
      events.onClosed();
    },
  );
  send({ t: "hello", version, ...wish });

  return {
    host: false,
    me,
    seats: () => seats,
    sameVersion: () => sameVersion && seats.every((s) => s.same),
    canStart: () => false,
    pick: (gang) => send({ t: "pick", gang }),
    start: () => undefined,
    sendTurn: ({ turn, orders, sum }) =>
      send({ t: "turn", turn, orders, ...(sum !== undefined && { sum }) }),
    // O mundo do dono é a medida: se é dele que o meu difere, saio eu. Com ele
    // fora da partida não há medida, e cada um segue sozinho.
    expel(gang) {
      if (playing && (!hostGang || gang === hostGang)) events.onAlone("desync");
    },
    leaveMatch() {
      playing = null;
      send({ t: "left" });
    },
    close() {
      open = false;
      link.close();
    },
  };
}
