// O mínimo de MQTT 3.1.1 para trocar recados: ligar, assinar um assunto,
// publicar e dizer "estou aqui". São cinco pacotes; uma biblioteca pesaria
// mais que o resto da rede inteiro. Aqui é só bytes, sem conexão nenhuma.
// Especificação: https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/mqtt-v3.1.1.html

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export type Packet =
  /** O serviço aceitou (ou não) a ligação. */
  | { t: "connected"; ok: boolean }
  | { t: "subscribed"; ok: boolean }
  | { t: "message"; topic: string; text: string }
  | { t: "other" };

/** `seconds`: sem ouvir nada por uma vez e meia isso, o serviço desliga. */
export const connectPacket = (client: string, seconds: number) =>
  packet(0x10, [
    ...text("MQTT"),
    4, // a versão, 3.1.1
    2, // sessão limpa: nada guardado de uma vez para a outra
    ...short(seconds),
    ...text(client),
  ]);
export const subscribePacket = (topic: string) =>
  packet(0x82, [...short(1), ...text(topic), 0]);
export const publishPacket = (topic: string, message: string) =>
  packet(0x30, [...text(topic), ...encoder.encode(message)]);
export const PING = packet(0xc0, []);

/**
 * Junta os bytes que chegam e entrega os pacotes inteiros: um pedaço da rede
 * pode trazer meio pacote, ou vários. Lança se algum passar de `limit`.
 */
export function createReader(
  limit: number,
  onPacket: (packet: Packet) => void,
): (bytes: Uint8Array) => void {
  let waiting = new Uint8Array(0);
  return (bytes) => {
    const all = new Uint8Array(waiting.length + bytes.length);
    all.set(waiting);
    all.set(bytes, waiting.length);
    let at = 0;
    for (;;) {
      // O tamanho vem em até quatro bytes, sete bits em cada.
      let size = 0;
      let head = 1;
      let byte = 0x80;
      while (byte & 0x80 && head <= 4 && at + head < all.length) {
        byte = all[at + head]!;
        size += (byte & 0x7f) * 128 ** (head - 1);
        head++;
      }
      if (size > limit || (byte & 0x80 && head > 4))
        throw new Error("Pacote grande demais");
      if (byte & 0x80 || at + head + size > all.length) break;
      onPacket(read(all[at]!, all.subarray(at + head, at + head + size)));
      at += head + size;
    }
    waiting = all.slice(at);
  };
}

function read(head: number, body: Uint8Array): Packet {
  switch (head >> 4) {
    case 2:
      return { t: "connected", ok: body[1] === 0 };
    case 9:
      return { t: "subscribed", ok: body[2] !== undefined && body[2] < 0x80 };
    case 3: {
      const end = 2 + (body[0]! << 8) + body[1]!;
      // Com garantia de entrega (não pedimos), há um número antes do texto.
      const start = end + (head & 0b110 ? 2 : 0);
      return {
        t: "message",
        topic: decoder.decode(body.subarray(2, end)),
        text: decoder.decode(body.subarray(start)),
      };
    }
    default:
      return { t: "other" };
  }
}

function packet(head: number, body: number[]): Uint8Array<ArrayBuffer> {
  const size: number[] = [];
  let left = body.length;
  do {
    const low = left % 128;
    left = Math.floor(left / 128);
    size.push(left ? low | 0x80 : low);
  } while (left);
  return new Uint8Array([head, ...size, ...body]);
}

function short(value: number): [number, number] {
  return [value >> 8, value & 0xff];
}

function text(value: string): number[] {
  const bytes = encoder.encode(value);
  return [...short(bytes.length), ...bytes];
}
