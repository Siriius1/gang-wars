import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GangId } from "../sim/types";
import { SILENCE, withHeartbeat } from "./heartbeat";
import type { Link } from "./link";
import {
  createGuestRoom,
  createHostRoom,
  type Room,
  type RoomEvents,
  type Start,
} from "./room";
import { wire } from "./testWire";

const settings = { difficulty: "hard", blackout: true } as const;
const wish = (gang: GangId) => ({
  gang,
  looks: { green: "band", gray: "mask" },
});

/** Um dono e os convidados que quiser, todos ligados. */
function party(wants: GangId[], versions: string[] = []) {
  const log: string[] = [];
  const starts: Start[] = [];
  const events = (name: string): RoomEvents => ({
    onChange: () => undefined,
    onStart: (start) => void starts.push(start),
    onTurn: (gang, p) => void log.push(`${name}: ${gang} turno ${p.turn}`),
    onDrop: (gang, turn, why) =>
      void log.push(`${name}: ${gang} sai no ${turn} (${why})`),
    onAlone: (why) => void log.push(`${name}: sozinho (${why})`),
    onClosed: () => void log.push(`${name}: sala fechou`),
  });
  const host = createHostRoom("a", wish("green"), events("dono"));
  const links: Link[] = [];
  const guests = wants.map((gang, i): Room => {
    const [left, right] = wire();
    links.push(right);
    host.join(left);
    const version = versions[i] ?? "a";
    return createGuestRoom(right, version, wish(gang), events(`c${i + 1}`));
  });
  return { host, guests, links, log, starts };
}
const seats = (room: Room) => room.seats().map((s) => `${s.id} ${s.gang}`);
const turn = (n: number) => ({ turn: n, orders: [] });

describe("sala", () => {
  it("junta até quatro, cada um numa gangue, e recusa o quinto", () => {
    const { host, guests, log } = party(["green", "red", "red", "gray"]);
    const all = ["0 green", "1 gray", "2 red", "3 purple"];
    for (const room of [host, ...guests.slice(0, 3)])
      expect(seats(room)).toEqual(all);
    expect(guests[1]!.me()?.gang).toBe("red");
    // Cada um com o visual que usa na gangue que recebeu.
    expect(host.seats().map((s) => s.look)).toEqual([
      "band",
      "mask",
      "none",
      "none",
    ]);
    expect(log).toEqual(["c4: sala fechou"]);
  });

  it("só dá para pegar gangue livre, mas com a sala cheia duas trocam", () => {
    const { host, guests } = party(["gray", "red"]);
    guests[0]!.pick("red");
    expect(seats(host)).toEqual(["0 green", "1 gray", "2 red"]);
    guests[0]!.pick("purple");
    expect(seats(guests[1]!)).toEqual(["0 green", "1 purple", "2 red"]);

    const full = party(["gray", "red", "purple"]);
    full.guests[0]!.pick("green");
    expect(seats(full.host)).toEqual([
      "0 gray",
      "1 green",
      "2 red",
      "3 purple",
    ]);
  });

  it("só o dono começa, e todos recebem a mesma partida", () => {
    const { host, guests, starts } = party(["gray", "red"]);
    guests[0]!.start(settings, 5);
    expect(starts).toEqual([]);
    host.start(settings, 77);
    expect(starts).toHaveLength(3);
    // A mesma, a não ser por qual jogador é cada um.
    expect(starts.map((s) => s.you).sort()).toEqual([0, 1, 2]);
    for (const start of starts)
      expect({ ...start, you: 0 }).toEqual({ ...starts[0], you: 0 });
    expect(starts[0]).toMatchObject({ seed: 77, blackout: true });
    expect(createHostRoom("a", wish("red"), {} as RoomEvents).canStart()).toBe(
      false,
    );
  });

  it("o dono repassa as ordens de um convidado para os outros", () => {
    const { host, guests, log } = party(["gray", "red"]);
    host.start(settings, 1);
    guests[0]!.sendTurn(turn(3));
    host.sendTurn(turn(3));
    expect(log).toEqual([
      "c2: gray turno 3",
      "dono: gray turno 3",
      "c1: green turno 3",
      "c2: green turno 3",
    ]);
    // Fora de sequência ou repetido, não passa.
    guests[0]!.sendTurn(turn(3));
    guests[0]!.sendTurn(turn(9));
    expect(log).toHaveLength(4);
  });

  it("quem sai é entregue ao computador no mesmo turno para todos", () => {
    const { host, guests, links, log } = party(["gray", "red", "purple"]);
    host.start(settings, 1);
    guests[0]!.sendTurn(turn(3));
    guests[0]!.sendTurn(turn(4));
    log.length = 0;
    links[0]!.close();
    expect(log.filter((l) => l.includes("gray")).sort()).toEqual([
      "c2: gray sai no 5 (left)",
      "c3: gray sai no 5 (left)",
      "dono: gray sai no 5 (left)",
    ]);
    expect(seats(host)).toEqual(["0 green", "2 red", "3 purple"]);
  });

  it("o dono volta para a sala e a partida dos outros continua", () => {
    const { host, guests, log } = party(["gray", "red"]);
    host.start(settings, 1);
    host.sendTurn(turn(3));
    log.length = 0;
    host.leaveMatch();
    guests[0]!.sendTurn(turn(3));
    expect(log).toEqual([
      "c1: green sai no 4 (left)",
      "c2: green sai no 4 (left)",
      "c2: gray turno 3",
    ]);
    // A revanche espera todos voltarem.
    expect(host.canStart()).toBe(false);
    guests[0]!.leaveMatch();
    expect(host.canStart()).toBe(false);
    guests[1]!.leaveMatch();
    expect(host.canStart()).toBe(true);
  });

  it("mundo diferente: o dono tira só quem se separou", () => {
    const { host, guests, log } = party(["gray", "red"]);
    host.start(settings, 1);
    // Entre convidados, quem decide é o dono.
    guests[1]!.expel("gray");
    expect(log).toEqual([]);
    host.expel("gray");
    expect(log.sort()).toEqual([
      "c1: sozinho (desync)",
      "c2: gray sai no 3 (desync)",
      "dono: gray sai no 3 (desync)",
    ]);
  });

  it("se o dono some, cada um segue sozinho", () => {
    const { host, log } = party(["gray", "red"]);
    host.start(settings, 1);
    host.close();
    expect(log.sort()).toEqual([
      "c1: sala fechou",
      "c1: sozinho (left)",
      "c2: sala fechou",
      "c2: sozinho (left)",
    ]);
  });

  it("versões diferentes do jogo não começam", () => {
    const { host, guests } = party(["gray", "red"], ["a", "b"]);
    expect(host.sameVersion()).toBe(false);
    expect(guests.some((g) => g.sameVersion())).toBe(false);
    expect(host.canStart()).toBe(false);
  });
});

describe("batimento da conexão", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("desliga de quem sumiu, e só dele", () => {
    const [a, b] = wire();
    const log: string[] = [];
    const left = withHeartbeat(a);
    left.listen(
      (text) => void log.push(text),
      () => void log.push("caiu"),
    );
    // Do outro lado, alguém que ouve e responde por um tempo.
    let alive = true;
    const beat = setInterval(() => alive && b.send("."), 1000);
    b.listen(
      () => undefined,
      () => clearInterval(beat),
    );
    b.send("oi");
    vi.advanceTimersByTime(60_000);
    expect(log).toEqual(["oi"]);
    alive = false;
    vi.advanceTimersByTime((SILENCE - 1) * 1000);
    expect(log).toEqual(["oi"]);
    vi.advanceTimersByTime(3000);
    expect(log).toEqual(["oi", "caiu"]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
