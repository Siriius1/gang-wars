import { describe, expect, it } from "vitest";
import { pack, unpack, type Link } from "./link";
import { createRoom, type Room, type RoomEvents, type Start } from "./room";

/** Dois lados ligados por um fio de mentira, que entrega na hora. */
function wire(): [Link, Link] {
  const ears: (((text: string) => void) | null)[] = [null, null];
  const shuts: (() => void)[] = [];
  const early: string[][] = [[], []];
  const end = (me: 0 | 1): Link => ({
    send(text) {
      const other = 1 - me;
      if (ears[other]) ears[other](text);
      else early[other]!.push(text);
    },
    listen(onText, onClose) {
      ears[me] = onText;
      shuts[me] = onClose;
      for (const text of early[me]!.splice(0)) onText(text);
    },
    close: () => shuts.forEach((shut) => shut()),
  });
  return [end(0), end(1)];
}

function rooms(versions: [string, string] = ["a", "a"]) {
  const [left, right] = wire();
  const log: string[] = [];
  const starts: Start[] = [];
  const events = (name: string): RoomEvents => ({
    onChange: () => undefined,
    onStart: (start) => void starts.push(start),
    onTurn: (p) => void log.push(`${name} turno ${p.turn}`),
    onLeft: () => void log.push(`${name} viu sair`),
    onClosed: () => void log.push(`${name} caiu`),
  });
  const pick = { gang: "green", look: "none" } as const;
  const look = () => "band";
  const host: Room = createRoom(
    left,
    true,
    versions[0],
    pick,
    look,
    events("dono"),
  );
  const guest: Room = createRoom(
    right,
    false,
    versions[1],
    pick,
    look,
    events("amigo"),
  );
  return { host, guest, log, starts };
}
const settings = { difficulty: "hard", blackout: true } as const;

describe("sala", () => {
  it("com a mesma gangue, o convidado troca sozinho", () => {
    const { host, guest } = rooms();
    expect(host.mine().gang).toBe("green");
    expect(guest.mine()).toEqual({ gang: "gray", look: "band" });
    expect(host.theirs()).toEqual(guest.mine());
    expect(guest.theirs()).toEqual(host.mine());
    // E ninguém pega a gangue do outro.
    guest.pick({ gang: "green", look: "none" });
    expect(guest.mine().gang).toBe("gray");
  });

  it("só o dono começa, e os dois recebem a mesma partida", () => {
    const { host, guest, starts } = rooms();
    guest.start(settings, 5);
    expect(starts).toEqual([]);
    host.start(settings, 77);
    expect(starts).toHaveLength(2);
    expect(starts[0]).toEqual(starts[1]);
    expect(starts[0]).toMatchObject({ seed: 77, blackout: true });
  });

  it("a revanche espera o outro voltar para a sala", () => {
    const { host, guest, log } = rooms();
    host.start(settings, 1);
    host.sendTurn({ turn: 2, orders: [] });
    expect(host.canStart()).toBe(false);
    guest.leaveMatch();
    expect(host.canStart()).toBe(true);
    expect(log).toEqual(["amigo turno 2", "dono viu sair"]);
  });

  it("versões diferentes do jogo não começam", () => {
    const { host, guest } = rooms(["a", "b"]);
    expect(host.sameVersion() || guest.sameVersion()).toBe(false);
    expect(host.canStart()).toBe(false);
  });

  it("avisa quando a conexão cai", () => {
    const { host, log } = rooms();
    host.close();
    expect(log).toEqual(["amigo caiu"]);
  });
});

describe("texto do convite", () => {
  it("vai e volta, puro ou dentro do link", async () => {
    const sdp = "v=0\r\no=- 46 2 IN IP4 127.0.0.1\r\n".repeat(20);
    const code = await pack(sdp, "O");
    expect(code).toMatch(/^GWO[\w-]+$/);
    expect(await unpack(` ${code}\n`, "O")).toBe(sdp);
    expect(await unpack(`https://jogo/gang-wars/#convite=${code}`, "O")).toBe(
      sdp,
    );
  });

  it("recusa resposta no lugar de convite, texto qualquer e bomba", async () => {
    await expect(unpack(await pack("x", "A"), "O")).rejects.toThrow();
    await expect(unpack("oi, bora jogar?", "O")).rejects.toThrow();
    await expect(unpack("GWO!!!", "O")).rejects.toThrow();
    const bomb = await pack("a".repeat(2_000_000), "O");
    expect(bomb.length).toBeLessThan(5000);
    await expect(unpack(bomb, "O")).rejects.toThrow();
  });
});
