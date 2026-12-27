// O correio: entrega um texto curto de um navegador a outro, só para os dois
// se acharem. Usa serviços públicos e gratuitos de mensagens (MQTT), onde cada
// um "assina" um assunto e recebe o que publicarem nele. Qualquer um pode ler
// o que passa por lá, por isso tudo vai trancado (seal.ts).
//
// Não são nossos e não têm garantia nenhuma: existem para estudo e testes. Por
// isso são dois ao mesmo tempo, e basta um funcionar. Se nenhum responder,
// sobra o convite por código (link.ts).

import {
  connectPacket,
  createReader,
  PING,
  publishPacket,
  subscribePacket,
} from "./mqtt";

const SERVICES = [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://test.mosquitto.org:8081/mqtt",
];
/** De quanto em quanto tempo dizer "estou aqui". */
const BEAT_MS = 30_000;
/**
 * O silêncio que o serviço tolera, com folga: numa aba escondida o navegador
 * atrasa os sinais para um por minuto, e quem convida sai para mandar o link.
 */
const KEEP_ALIVE_S = 150;
/** Sinais seguidos sem resposta: a conexão morreu sem avisar. */
const DEAF_BEATS = 2;
const RETRY_MS = [1000, 2000, 5000, 10_000, 20_000];
const MAX_MAIL = 10_000;
/** Um recado espera isto por um serviço que ainda esteja ligando. */
const HOLD_MS = 20_000;
/** Quantos recados lembrar, para não entregar o mesmo duas vezes. */
const MEMORY = 200;

export type PostEvents = {
  onMail(from: string, text: string): void;
  /** Ligado a pelo menos um serviço, ou não. Tenta de novo sozinho. */
  onState(up: boolean): void;
};

export type Postbox = {
  send(to: string, text: string): void;
  close(): void;
};

export type OpenPost = (id: string, events: PostEvents) => Postbox;

export const openPost: OpenPost = (id, events) => {
  const seen = new Set<string>();
  const outbox = new Map<string, string>();
  let up = false;
  let closed = false;
  const lines = SERVICES.map((url) =>
    openLine(url, id, {
      onReady(line) {
        for (const [to, mail] of outbox) line.publish(to, mail);
        refresh();
      },
      onDown: () => refresh(),
      onText(mail) {
        // Vem pelos dois serviços, ou de novo de quem insistiu.
        if (closed || seen.has(mail)) return;
        seen.add(mail);
        if (seen.size > MEMORY) seen.delete(seen.values().next().value!);
        const [from, text] = mail.split(" ");
        if (from && text) events.onMail(from, text);
      },
    }),
  );
  const refresh = (): void => {
    const now = lines.some((line) => line.ready());
    if (closed || now === up) return;
    up = now;
    events.onState(up);
  };

  return {
    send(to, text) {
      if (closed) return;
      const mail = `${id} ${text}`;
      for (const line of lines) line.publish(to, mail);
      outbox.set(to, mail);
      setTimeout(() => {
        if (outbox.get(to) === mail) outbox.delete(to);
      }, HOLD_MS);
    },
    close() {
      closed = true;
      outbox.clear();
      for (const line of lines) line.close();
    },
  };
};

type Line = {
  ready(): boolean;
  /** Sem ligação, não faz nada. */
  publish(to: string, mail: string): void;
  close(): void;
};
type LineEvents = {
  onReady(line: Line): void;
  onDown(): void;
  onText(mail: string): void;
};

/** A ligação com um dos serviços, que volta sozinha quando cai. */
function openLine(url: string, id: string, events: LineEvents): Line {
  let socket: WebSocket | null = null;
  let ready = false;
  let closed = false;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const connect = (): void => {
    const mine = new WebSocket(url, "mqtt");
    mine.binaryType = "arraybuffer";
    socket = mine;
    let silent = 0;
    const beat = setInterval(() => {
      if (silent++ >= DEAF_BEATS) mine.close();
      else if (ready) mine.send(PING);
    }, BEAT_MS);
    const read = createReader(MAX_MAIL, (packet) => {
      if (packet.t === "connected" && packet.ok) mine.send(subscribePacket(id));
      else if (packet.t === "subscribed" && packet.ok) {
        ready = true;
        failures = 0;
        events.onReady(line);
      } else if (packet.t === "message") {
        if (packet.topic === id) events.onText(packet.text);
      } else if (packet.t !== "other") mine.close();
    });
    mine.onopen = () => {
      const client = `gw${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`;
      mine.send(connectPacket(client, KEEP_ALIVE_S));
    };
    mine.onmessage = ({ data }: MessageEvent<unknown>) => {
      silent = 0;
      if (closed || !(data instanceof ArrayBuffer)) return;
      try {
        read(new Uint8Array(data));
      } catch {
        mine.close();
      }
    };
    mine.onclose = () => {
      clearInterval(beat);
      ready = false;
      if (closed) return;
      events.onDown();
      const wait = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)];
      retry = setTimeout(connect, wait);
    };
  };

  const line: Line = {
    ready: () => ready,
    publish(to, mail) {
      if (ready) socket?.send(publishPacket(to, mail));
    },
    close() {
      closed = true;
      ready = false;
      clearTimeout(retry);
      socket?.close();
    },
  };
  connect();
  return line;
}
