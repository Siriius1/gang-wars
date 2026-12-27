// A porta da sala. Quem cria a sala fica ouvindo; quem abre o link bate. Os
// dois trocam os mesmos códigos do convite manual (code.ts), só que quem leva
// é o correio (postbox.ts), trancados com o segredo do link. São dois recados,
// um para cada lado, e daí em diante a conexão é direta.

import {
  acceptInvite,
  createInvite,
  type Invite,
  type Link,
  type Reply,
} from "./link";
import { openPost, type OpenPost } from "./postbox";
import { sealOf } from "./seal";

/** Tempo para a rede deixar os dois se ligarem, depois dos recados. */
export const LINK_MS = 20_000;
/** Tempo para o correio atender e, depois, para a sala responder. */
const ANSWER_MS = 12_000;
/** De quanto em quanto tempo bater de novo: a sala pode estar voltando. */
const KNOCK_MS = 3000;
const FULL = "cheia";

/** Por que não deu para entrar. */
export type Refusal =
  /** O correio não respondeu. */
  | "service"
  /** A sala não existe, ou fechou. */
  | "nobody"
  | "full"
  /** Os recados chegaram, mas a rede não deixou fechar a conexão. */
  | "network";

export class Refused extends Error {
  constructor(readonly why: Refusal) {
    super(why);
  }
}

/** Trocáveis nos testes, que não têm navegador. */
export type DoorTools = {
  post: OpenPost;
  invite(tag: number): Promise<Invite>;
  accept(code: string): Promise<Reply>;
};
const REAL: DoorTools = {
  post: openPost,
  invite: createInvite,
  accept: acceptInvite,
};

/** O que `promise` der, ou a recusa, se demorar demais. */
function within<T>(promise: Promise<T>, ms: number, why: Refusal): Promise<T> {
  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Refused(why)), ms);
    promise.then(done, fail).finally(() => clearTimeout(timer));
  });
}

export type DoorEvents = {
  /** Vagas livres, sem contar quem está entrando agora. */
  free(): number;
  onLink(link: Link): void;
  /** Se dá para entrar pelo link agora. */
  onState(open: boolean): void;
};

/** Abre a porta da sala. Devolve a função que fecha. */
export function openDoor(
  secret: string,
  events: DoorEvents,
  tools: DoorTools = REAL,
): () => void {
  let close: (() => void) | null = null;
  let closed = false;
  /** Vagas de quem ainda está entrando, guardadas desde o primeiro recado. */
  let entering = 0;
  const visitors = new Set<Reply>();

  void sealOf(secret).then((seal) => {
    if (closed) return;
    const welcome = async (from: string, text: string): Promise<void> => {
      const code = await seal.open(text);
      if (closed) return;
      if (entering >= events.free())
        return post.send(from, await seal.close(FULL));
      // Guarda a vaga antes de esperar qualquer coisa: quem bater no meio do
      // caminho já encontra a conta certa.
      entering++;
      let reply: Reply | null = null;
      try {
        reply = await tools.accept(code);
        visitors.add(reply);
        if (closed) return reply.cancel();
        post.send(from, await seal.close(reply.code));
        const link = await within(reply.link, LINK_MS, "network");
        if (closed) link.close();
        else events.onLink(link);
      } catch (error) {
        reply?.cancel();
        throw error;
      } finally {
        entering--;
        if (reply) visitors.delete(reply);
      }
    };
    const post = tools.post(seal.id, {
      // Recado estragado ou de quem não tem o link: como se não chegasse.
      onMail: (from, text) => void welcome(from, text).catch(() => undefined),
      onState: events.onState,
    });
    close = () => post.close();
  });

  return () => {
    closed = true;
    close?.();
    for (const visitor of visitors) visitor.cancel();
  };
}

export type Visit = { link: Promise<Link>; cancel(): void };

/** Bate na porta. O link rejeita com Refused. */
export function knock(secret: string, tools: DoorTools = REAL): Visit {
  let cleanup: (() => void)[] = [];
  let over = false;
  const cancel = (): void => {
    over = true;
    for (const undo of cleanup) undo();
    cleanup = [];
  };
  /** O que desfazer se não der certo; se já desistiu, na hora. */
  const later = (undo: () => void): void => {
    if (over) undo();
    else cleanup.push(undo);
  };
  const visit = async (): Promise<Link> => {
    const seal = await sealOf(secret);
    let heard: (text: string) => void = () => undefined;
    const answer = new Promise<string>((done) => (heard = done));
    let opened: () => void = () => undefined;
    const up = new Promise<void>((done) => (opened = done));
    const post = tools.post(`gw${crypto.randomUUID()}`, {
      onMail(_, text) {
        // Só a sala tem a chave: o que não abrir não é dela.
        void seal.open(text).then(heard, () => undefined);
      },
      onState: (now) => {
        if (now) opened();
      },
    });
    later(() => post.close());
    const [invite] = await Promise.all([
      tools.invite(0).then((made) => {
        later(() => made.cancel());
        return made;
      }),
      within(up, ANSWER_MS, "service"),
    ]);
    // Sempre o mesmo texto: quem já recebeu ignora a repetição.
    const letter = await seal.close(invite.code);
    post.send(seal.id, letter);
    const again = setInterval(() => post.send(seal.id, letter), KNOCK_MS);
    later(() => clearInterval(again));
    const code = await within(answer, ANSWER_MS, "nobody").finally(() =>
      clearInterval(again),
    );
    // O correio já fez a parte dele.
    post.close();
    if (code === FULL) throw new Refused("full");
    await invite.accept(code);
    const link = await within(invite.link, LINK_MS, "network");
    // Ligados: cancelar daqui em diante não derruba a conexão.
    cleanup = [];
    return link;
  };
  const link = visit().catch((error: unknown) => {
    cancel();
    throw error instanceof Refused ? error : new Refused("network");
  });
  return { link, cancel };
}
