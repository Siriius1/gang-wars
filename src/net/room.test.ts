import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassId } from "../sim/types";
import { SILENCE, withHeartbeat } from "./heartbeat";
import type { Link } from "./link";
import { MAX_AHEAD } from "./lockstep";
import {
  createGuestRoom,
  createHostRoom,
  type Room,
  type RoomEvents,
  type Start,
} from "./room";
import { wire } from "./testWire";

/** Com esta semente saem, na ordem: verde, cinza, vermelha e roxa. */
const SEED = 9;

const settings = { difficulty: "hard", blackout: true } as const;
const wish = (cls: ClassId) => ({
  cls,
  looks: { snake: "band", wolf: "mask" },
});

/** Um dono e os convidados que quiser, todos ligados. */
function party(wants: ClassId[], versions: string[] = []) {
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
  const host = createHostRoom("a", wish("snake"), events("dono"));
  const links: Link[] = [];
  const guests = wants.map((cls, i): Room => {
    const [left, right] = wire();
    links.push(right);
    host.join(left);
    const version = versions[i] ?? "a";
    return createGuestRoom(right, version, wish(cls), events(`c${i + 1}`));
  });
  return { host, guests, links, log, starts };
}
const seats = (room: Room) => room.seats().map((s) => `${s.id} ${s.cls}`);
const turn = (n: number) => ({ turn: n, orders: [] });

describe("sala", () => {
  it("junta até quatro, cada um com a classe que quiser", () => {
    const { host, guests, log } = party(["wolf", "dragon", "dragon", "wolf"]);
    const all = ["0 snake", "1 wolf", "2 dragon", "3 dragon"];
    for (const room of [host, ...guests.slice(0, 3)])
      expect(seats(room)).toEqual(all);
    expect(guests[1]!.me()?.cls).toBe("dragon");
    // Cada um com o visual que usa na classe dele.
    expect(host.seats().map((s) => s.look)).toEqual([
      "band",
      "mask",
      "none",
      "none",
    ]);
    expect(log).toEqual(["c4: sala fechou"]);
  });

  it("troca de classe à vontade, até para a de outra pessoa", () => {
    const { host, guests } = party(["wolf", "dragon"]);
    guests[0]!.pick("dragon");
    expect(seats(host)).toEqual(["0 snake", "1 dragon", "2 dragon"]);
    host.pick("wolf");
    expect(seats(guests[1]!)).toEqual(["0 wolf", "1 dragon", "2 dragon"]);
    expect(guests[1]!.seats()[0]!.look).toBe("mask");
  });

  it("só o dono começa, e todos recebem a mesma partida", () => {
    const { host, guests, starts } = party(["wolf", "dragon"]);
    guests[0]!.start(settings, 5);
    expect(starts).toEqual([]);
    host.start(settings, 77);
    expect(starts).toHaveLength(3);
    // A mesma, a não ser por qual jogador é cada um.
    expect(starts.map((s) => s.you).sort()).toEqual([0, 1, 2]);
    for (const start of starts)
      expect({ ...start, you: 0 }).toEqual({ ...starts[0], you: 0 });
    expect(starts[0]).toMatchObject({ seed: 77, blackout: true });
    expect(
      createHostRoom("a", wish("dragon"), {} as RoomEvents).canStart(),
    ).toBe(false);
  });

  it("o dono repassa as ordens de um convidado para os outros", () => {
    const { host, guests, log } = party(["wolf", "dragon"]);
    host.start(settings, SEED);
    guests[0]!.sendTurn(turn(3));
    host.sendTurn(turn(3));
    expect(log).toEqual([
      "c2: gray turno 3",
      "dono: gray turno 3",
      "c1: green turno 3",
      "c2: green turno 3",
    ]);
    // Repetido ou antigo não passa, e a pessoa continua na partida.
    guests[0]!.sendTurn(turn(3));
    guests[0]!.sendTurn(turn(1));
    expect(log).toHaveLength(4);
    guests[0]!.sendTurn(turn(4));
    expect(log.slice(4)).toEqual(["c2: gray turno 4", "dono: gray turno 4"]);
  });

  it.each([1_000_000, 5])(
    "quem pula direto para o turno %i sai da partida",
    (far) => {
      const { host, guests, log } = party(["wolf", "dragon"]);
      host.start(settings, SEED);
      guests[0]!.sendTurn(turn(3));
      log.length = 0;
      guests[0]!.sendTurn(turn(far));
      // O computador assume no turno que faltou, e o pulado não é repassado.
      expect(log.sort()).toEqual([
        "c1: sozinho (desync)",
        "c2: gray sai no 4 (desync)",
        "dono: gray sai no 4 (desync)",
      ]);
      // Ele não manda nem recebe mais nada, e quem ficou segue jogando.
      guests[0]!.sendTurn(turn(4));
      guests[1]!.sendTurn(turn(3));
      expect(log.slice(3)).toEqual(["dono: red turno 3"]);
    },
  );

  it("quem dispara turnos na frente dos outros sai da partida", () => {
    const { host, guests, log } = party(["wolf", "dragon"]);
    host.start(settings, SEED);
    for (let n = 3; n < 500; n++) guests[0]!.sendTurn(turn(n));
    // O último turno de todos era o 2: passou a folga, o computador assume.
    const next = 2 + MAX_AHEAD + 1;
    expect(log.filter((l) => l.includes("sai no"))).toEqual([
      `c2: gray sai no ${next} (desync)`,
      `dono: gray sai no ${next} (desync)`,
    ]);
    expect(log).toContain("c1: sozinho (desync)");
    expect(log.filter((l) => l.startsWith("c2: gray turno"))).toHaveLength(
      MAX_AHEAD,
    );
    // Quem ficou segue jogando.
    guests[1]!.sendTurn(turn(3));
    expect(log).toContain("dono: red turno 3");
  });

  it("quem sai é entregue ao computador no mesmo turno para todos", () => {
    const { host, guests, links, log } = party(["wolf", "dragon", "bull"]);
    host.start(settings, SEED);
    guests[0]!.sendTurn(turn(3));
    guests[0]!.sendTurn(turn(4));
    log.length = 0;
    links[0]!.close();
    expect(log.filter((l) => l.includes("gray")).sort()).toEqual([
      "c2: gray sai no 5 (left)",
      "c3: gray sai no 5 (left)",
      "dono: gray sai no 5 (left)",
    ]);
    expect(seats(host)).toEqual(["0 snake", "2 dragon", "3 bull"]);
  });

  it("o dono volta para a sala e a partida dos outros continua", () => {
    const { host, guests, log } = party(["wolf", "dragon"]);
    host.start(settings, SEED);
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
    const { host, guests, log } = party(["wolf", "dragon"]);
    host.start(settings, SEED);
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
    const { host, log } = party(["wolf", "dragon"]);
    host.start(settings, SEED);
    host.close();
    expect(log.sort()).toEqual([
      "c1: sala fechou",
      "c1: sozinho (left)",
      "c2: sala fechou",
      "c2: sozinho (left)",
    ]);
  });

  it("versões diferentes do jogo não começam", () => {
    const { host, guests } = party(["wolf", "dragon"], ["a", "b"]);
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
