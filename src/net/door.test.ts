import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { knock, openDoor, type DoorTools, type Refusal } from "./door";
import type { Link } from "./link";
import type { OpenPost, PostEvents } from "./postbox";
import { newSecret } from "./seal";
import { wire } from "./testWire";

const realTimeout = setTimeout;

/** Correio e conexão de mentira: quem responde a um convite se liga a ele. */
function world({ mail = true, network = true } = {}) {
  const homes = new Map<string, PostEvents>();
  const letters: string[] = [];
  const waiting = new Map<string, (link: Link) => void>();
  const cancelled: string[] = [];
  let count = 0;
  const post: OpenPost = (id, events) => {
    homes.set(id, events);
    if (mail) queueMicrotask(() => events.onState(true));
    return {
      send(to, text) {
        letters.push(text);
        queueMicrotask(() => homes.get(to)?.onMail(id, text));
      },
      close: () => void homes.delete(id),
    };
  };
  const tools: DoorTools = {
    post,
    async invite() {
      const code = `convite-${++count}`;
      let done: (link: Link) => void = () => undefined;
      const link = new Promise<Link>((ok) => (done = ok));
      return {
        code,
        link,
        accept: async (answer) => waiting.get(answer)?.(wireTo(answer, done)),
        cancel: () => void cancelled.push(code),
      };
    },
    async accept(code) {
      if (!code.startsWith("convite")) throw new Error("não é um convite");
      const answer = `resposta-${code}`;
      const link = new Promise<Link>((ok) => waiting.set(answer, ok));
      return { code: answer, link, cancel: () => void cancelled.push(answer) };
    },
  };
  const wireTo = (_: string, guest: (link: Link) => void): Link => {
    const [host, other] = wire();
    if (network) guest(other);
    return network ? host : ({ close: () => undefined } as Link);
  };
  return { tools, homes, letters, cancelled };
}

const refusal = (link: Promise<Link>): Promise<Refusal | "entrou"> =>
  link.then(
    () => "entrou" as const,
    (e: { why: Refusal }) => e.why,
  );
const settle = async (ms = 50): Promise<void> => {
  // As contas de criptografia são de verdade e não seguem o relógio falso.
  for (let i = 0; i < 10; i++) {
    await new Promise((done) => realTimeout(done, 1));
    await vi.advanceTimersByTimeAsync(ms / 10);
  }
};

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("porta da sala", () => {
  it("o mesmo link serve para três amigos ao mesmo tempo", async () => {
    const { tools, letters, homes } = world();
    const secret = newSecret();
    const joined: Link[] = [];
    const states: boolean[] = [];
    const shut = openDoor(
      secret,
      {
        free: () => 3,
        onLink: (link) => joined.push(link),
        onState: (open) => states.push(open),
      },
      tools,
    );
    await settle();
    const visits = [1, 2, 3].map(() => refusal(knock(secret, tools).link));
    await settle();
    expect(await Promise.all(visits)).toEqual(["entrou", "entrou", "entrou"]);
    expect(joined).toHaveLength(3);
    expect(states).toEqual([true]);
    // Ninguém no meio do caminho lê os códigos.
    expect(letters.join()).not.toMatch(/convite|resposta/);
    // Os convidados já largaram o correio; só a sala segue ouvindo.
    expect(homes.size).toBe(1);
    shut();
    expect(homes.size).toBe(0);
  });

  it("diz que a sala está cheia", async () => {
    const { tools } = world();
    const secret = newSecret();
    const onLink = vi.fn();
    openDoor(
      secret,
      { free: () => 0, onLink, onState: () => undefined },
      tools,
    );
    await settle();
    const why = refusal(knock(secret, tools).link);
    await settle();
    expect(await why).toBe("full");
    expect(onLink).not.toHaveBeenCalled();
  });

  it("cinco ao mesmo tempo: entram três, e os outros sabem que encheu", async () => {
    const { tools, cancelled } = world();
    // Responder a um convite leva um tempo, e é aí que os outros batem.
    const slow: DoorTools = {
      ...tools,
      async accept(code) {
        await new Promise((done) => setTimeout(done, 10));
        return tools.accept(code);
      },
    };
    const secret = newSecret();
    const joined: Link[] = [];
    openDoor(
      secret,
      {
        free: () => 3 - joined.length,
        onLink: (link) => joined.push(link),
        onState: () => undefined,
      },
      slow,
    );
    await settle();
    const visits = [1, 2, 3, 4, 5].map(() =>
      refusal(knock(secret, tools).link),
    );
    await settle();
    const results = await Promise.all(visits);
    expect(results.filter((r) => r === "entrou")).toHaveLength(3);
    expect(results.filter((r) => r === "full")).toHaveLength(2);
    expect(joined).toHaveLength(3);
    // Quem não coube nem chegou a abrir conexão com a sala.
    expect(cancelled.filter((c) => c.startsWith("resposta"))).toEqual([]);
  });

  it("quem não conseguiu entrar devolve a vaga", async () => {
    const { tools } = world();
    let broken = true;
    const flaky: DoorTools = {
      ...tools,
      accept: (code) =>
        broken ? Promise.reject(new Error("falhou")) : tools.accept(code),
    };
    const secret = newSecret();
    openDoor(
      secret,
      { free: () => 1, onLink: () => undefined, onState: () => undefined },
      flaky,
    );
    await settle();
    const first = refusal(knock(secret, tools).link);
    await settle(20_000);
    expect(await first).toBe("nobody");
    broken = false;
    const second = refusal(knock(secret, tools).link);
    await settle();
    expect(await second).toBe("entrou");
  });

  it("desiste quando ninguém responde, ou o correio não atende", async () => {
    const empty = refusal(knock(newSecret(), world().tools).link);
    const { tools, cancelled } = world({ mail: false });
    const silent = refusal(knock(newSecret(), tools).link);
    await settle(30_000);
    expect(await empty).toBe("nobody");
    expect(await silent).toBe("service");
    expect(cancelled).toEqual(["convite-1"]);
  });

  it("separa a rede que bloqueia do resto", async () => {
    const { tools } = world({ network: false });
    const secret = newSecret();
    openDoor(
      secret,
      { free: () => 3, onLink: () => undefined, onState: () => undefined },
      tools,
    );
    await settle();
    const why = refusal(knock(secret, tools).link);
    await settle();
    await settle(30_000);
    expect(await why).toBe("network");
  });

  it("insiste: a sala que voltou a tempo ainda atende", async () => {
    const { tools } = world();
    const secret = newSecret();
    const why = refusal(knock(secret, tools).link);
    await settle();
    openDoor(
      secret,
      { free: () => 3, onLink: () => undefined, onState: () => undefined },
      tools,
    );
    await settle(8000);
    expect(await why).toBe("entrou");
  });

  it("recado de quem não tem o link não abre nada", async () => {
    const { tools, homes } = world();
    const onLink = vi.fn();
    openDoor(
      newSecret(),
      { free: () => 3, onLink, onState: () => undefined },
      tools,
    );
    await settle();
    const [room] = homes.values();
    room!.onMail("alguem", "lixo");
    room!.onMail("alguem", "A".repeat(200));
    await settle();
    expect(onLink).not.toHaveBeenCalled();
  });

  it("desistir no meio não deixa nada aberto", async () => {
    const { tools, homes, cancelled } = world();
    const visit = knock(newSecret(), tools);
    visit.link.catch(() => undefined);
    visit.cancel();
    await settle();
    expect(homes.size).toBe(0);
    expect(cancelled).toEqual(["convite-1"]);
  });
});
