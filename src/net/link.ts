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

const STUN = "stun:stun.l.google.com:19302";
/** Tempo para juntar os endereços; com o que houver até lá, segue. */
const GATHER_MS = 3000;
const MAX_CODE = 20_000;
const MAX_SDP = 100_000;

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

/** Abre uma sala: cria o convite e espera a resposta. */
export async function createInvite(): Promise<Invite> {
  const peer = new RTCPeerConnection({ iceServers: [{ urls: STUN }] });
  // Em ordem e sem perda: uma ordem que sumisse separaria as partidas.
  const link = linkOf(peer, Promise.resolve(peer.createDataChannel("game")));
  await peer.setLocalDescription(await peer.createOffer());
  return {
    code: await localCode(peer),
    accept: async (answer) =>
      peer.setRemoteDescription({
        type: "answer",
        sdp: await unpack(answer, "A"),
      }),
    link,
    cancel: () => peer.close(),
  };
}

/** Entra numa sala: lê o convite e cria a resposta. */
export async function acceptInvite(code: string): Promise<Reply> {
  const sdp = await unpack(code, "O");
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
  return { code: await localCode(peer), link, cancel: () => peer.close() };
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
  return {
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
  };
}

async function localCode(peer: RTCPeerConnection): Promise<string> {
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
  return pack(sdp, type === "offer" ? "O" : "A");
}

// ------------------------------------------------------- o texto do convite

// A descrição da conexão tem uns 800 caracteres com quebras de linha.
// Comprimida e em base64 de endereço, cabe num link e sobrevive ao WhatsApp.

/** `kind`: O de oferta (o convite), A de resposta (answer). */
export async function pack(sdp: string, kind: "O" | "A"): Promise<string> {
  const stream = new Blob([sdp])
    .stream()
    .pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const text = btoa(binary).replaceAll("+", "-").replaceAll("/", "_");
  return `GW${kind}${text.replace(/=+$/, "")}`;
}

/** Aceita o código puro ou o link inteiro com ele no fim. */
export async function unpack(text: string, kind: "O" | "A"): Promise<string> {
  const code = text.trim().replace(/^.*[#=]/s, "");
  if (code.length > MAX_CODE || !code.startsWith(`GW${kind}`))
    throw new Error("Não é um código do Gang Wars");
  const binary = atob(code.slice(3).replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  // Lê aos pedaços e para no limite: um código maldoso de poucos kB poderia
  // virar gigabytes ao descomprimir.
  const decoder = new TextDecoder();
  let sdp = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return sdp + decoder.decode();
    sdp += decoder.decode(value, { stream: true });
    if (sdp.length > MAX_SDP) {
      void reader.cancel();
      throw new Error("Código grande demais");
    }
  }
}
