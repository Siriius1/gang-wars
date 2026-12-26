// A conexão direta entre dois navegadores (WebRTC), sem servidor nosso.
//
// Para dois navegadores se acharem, cada um precisa conhecer o "endereço" do
// outro. Normalmente um servidor faz essa troca. Aqui quem faz são as próprias
// pessoas: o convite e a resposta são textos que elas mandam uma para a outra,
// por onde já conversam. Depois disso as mensagens vão direto.
//
// A única ajuda de fora é um servidor STUN público, que só responde "o seu
// endereço na internet é este". Nada da partida passa por ele. Em algumas
// redes (empresa, 4G) isso não basta, e a conexão não fecha: resolver esses
// casos exigiria um servidor de repasse (TURN), que é pago.

import { pack, unpack } from "./code";
import { withHeartbeat } from "./heartbeat";

const STUN = "stun:stun.l.google.com:19302";
/** Tempo para juntar os endereços; com o que houver até lá, segue. */
const GATHER_MS = 3000;

export type Link = {
  send(text: string): void;
  /** Quem escuta. O que chegar antes de alguém escutar fica guardado. */
  listen(onText: (text: string) => void, onClose: () => void): void;
  close(): void;
};

export type Invite = {
  /** O texto para mandar ao amigo. */
  code: string;
  /** A resposta dele. Rejeita se o texto não for uma resposta. */
  accept(answer: string): Promise<void>;
  /** Resolve quando os dois estiverem ligados. */
  link: Promise<Link>;
  cancel(): void;
};

export type Reply = Pick<Invite, "code" | "link" | "cancel">;

/**
 * Cria um convite, que serve para uma pessoa só, e espera a resposta dela.
 * `tag` é o número dele (code.ts).
 */
export async function createInvite(tag: number): Promise<Invite> {
  const peer = new RTCPeerConnection({ iceServers: [{ urls: STUN }] });
  // Em ordem e sem perda: uma ordem que sumisse separaria as partidas.
  const link = linkOf(peer, Promise.resolve(peer.createDataChannel("game")));
  await peer.setLocalDescription(await peer.createOffer());
  return {
    code: await localCode(peer, tag),
    accept: async (answer) =>
      peer.setRemoteDescription({
        type: "answer",
        sdp: unpack(answer, "A").sdp,
      }),
    link,
    cancel: () => peer.close(),
  };
}

/** Entra numa sala: lê o convite e cria a resposta. */
export async function acceptInvite(code: string): Promise<Reply> {
  const { sdp, tag } = unpack(code, "O");
  const peer = new RTCPeerConnection({ iceServers: [{ urls: STUN }] });
  const channel = new Promise<RTCDataChannel>((done) => {
    peer.ondatachannel = (e) => done(e.channel);
  });
  const link = linkOf(peer, channel);
  try {
    await peer.setRemoteDescription({ type: "offer", sdp });
    await peer.setLocalDescription(await peer.createAnswer());
  } catch (error) {
    peer.close();
    throw error;
  }
  return { code: await localCode(peer, tag), link, cancel: () => peer.close() };
}

async function linkOf(
  peer: RTCPeerConnection,
  opening: Promise<RTCDataChannel>,
): Promise<Link> {
  const channel = await opening;
  const early: string[] = [];
  let onText: ((text: string) => void) | null = null;
  let onClose: (() => void) | null = null;
  let closed = false;
  const shut = (): void => {
    if (closed) return;
    closed = true;
    peer.close();
    onClose?.();
  };
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    if (typeof data !== "string") return;
    if (onText) onText(data);
    else early.push(data);
  };
  channel.onclose = shut;
  // "disconnected" pode ser só um soluço da rede; "failed" é o fim.
  peer.onconnectionstatechange = () => {
    if (peer.connectionState === "failed") shut();
  };
  if (channel.readyState !== "open")
    await new Promise<void>((done) => {
      channel.onopen = () => done();
    });
  return withHeartbeat({
    send(text) {
      if (channel.readyState === "open") channel.send(text);
    },
    listen(text, close) {
      onText = text;
      onClose = close;
      for (const waiting of early.splice(0)) text(waiting);
      if (closed) close();
    },
    close: shut,
  });
}

async function localCode(
  peer: RTCPeerConnection,
  tag: number,
): Promise<string> {
  if (peer.iceGatheringState !== "complete")
    await new Promise<void>((done) => {
      const timer = setTimeout(done, GATHER_MS);
      peer.onicegatheringstatechange = () => {
        if (peer.iceGatheringState !== "complete") return;
        clearTimeout(timer);
        done();
      };
    });
  const { type, sdp } = peer.localDescription!;
  return pack(sdp, type === "offer" ? "O" : "A", tag);
}
