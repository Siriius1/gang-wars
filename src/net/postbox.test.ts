import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publishPacket } from "./mqtt";
import { openPost, type Postbox } from "./postbox";

/** Um serviço de mentira por endereço: guarda quem assina o quê e repassa. */
class FakeSocket {
  static readonly down = new Set<string>();
  static readonly all: FakeSocket[] = [];
  binaryType = "";
  topic = "";
  open = false;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer }) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.all.push(this);
    setTimeout(() => {
      if (FakeSocket.isDown(url)) return this.close();
      this.open = true;
      this.onopen?.();
    }, 10);
  }
  static isDown = (url: string): boolean =>
    [...FakeSocket.down].some((name) => url.includes(name));

  hear(bytes: Uint8Array<ArrayBuffer>): void {
    setTimeout(() => this.open && this.onmessage?.({ data: bytes.buffer }), 10);
  }
  send(bytes: Uint8Array): void {
    if (!this.open) throw new Error("fechado");
    const kind = bytes[0]! >> 4;
    if (kind === 1) this.hear(Uint8Array.of(0x20, 2, 0, 0));
    if (kind === 8) {
      this.topic = new TextDecoder().decode(bytes.slice(6, -1));
      this.hear(Uint8Array.of(0x90, 3, 0, 1, 0));
    }
    if (kind === 3) {
      // Tamanho em um ou dois bytes, e então o assunto.
      const at = bytes[1]! & 0x80 ? 3 : 2;
      const end = at + 2 + bytes[at + 1]!;
      const topic = new TextDecoder().decode(bytes.slice(at + 2, end));
      for (const s of FakeSocket.all)
        if (s.open && s.url === this.url && s.topic === topic)
          s.hear(new Uint8Array(bytes));
    }
  }
  close(): void {
    this.open = false;
    this.topic = "";
    setTimeout(() => this.onclose?.(), 0);
  }
}

const boxes: Postbox[] = [];
function box(id: string) {
  const mail: string[] = [];
  const states: boolean[] = [];
  const post = openPost(id, {
    onMail: (from, text) => mail.push(`${from}: ${text}`),
    onState: (up) => states.push(up),
  });
  boxes.push(post);
  return { post, mail, states };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => {
  for (const post of boxes.splice(0)) post.close();
  FakeSocket.all.length = 0;
  FakeSocket.down.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("correio", () => {
  it("entrega uma vez só, mesmo com dois serviços e insistência", () => {
    const a = box("a");
    const b = box("b");
    vi.advanceTimersByTime(100);
    a.post.send("b", "oi");
    a.post.send("b", "oi");
    b.post.send("a", "opa");
    vi.advanceTimersByTime(100);
    expect(b.mail).toEqual(["a: oi"]);
    expect(a.mail).toEqual(["b: opa"]);
    expect(a.states).toEqual([true]);
  });

  it.each(["emqx", "mosquitto"])("funciona com %s fora do ar", (name) => {
    FakeSocket.down.add(name);
    const a = box("a");
    const b = box("b");
    vi.advanceTimersByTime(100);
    a.post.send("b", "oi");
    vi.advanceTimersByTime(100);
    expect(b.mail).toEqual(["a: oi"]);
  });

  it("guarda o recado até a ligação ficar pronta", () => {
    const b = box("b");
    vi.advanceTimersByTime(100);
    box("a").post.send("b", "oi");
    vi.advanceTimersByTime(100);
    expect(b.mail).toEqual(["a: oi"]);
  });

  it("avisa quando os dois caem e volta sozinho", () => {
    const a = box("a");
    const b = box("b");
    vi.advanceTimersByTime(100);
    FakeSocket.down.add("emqx").add("mosquitto");
    for (const s of [...FakeSocket.all]) s.close();
    vi.advanceTimersByTime(30_000);
    expect(a.states).toEqual([true, false]);
    FakeSocket.down.clear();
    vi.advanceTimersByTime(25_000);
    expect(a.states).toEqual([true, false, true]);
    a.post.send("b", "voltei");
    vi.advanceTimersByTime(100);
    expect(b.mail).toEqual(["a: voltei"]);
  });

  it("religa quando o serviço para de responder sem avisar", () => {
    const a = box("a");
    vi.advanceTimersByTime(100);
    const before = FakeSocket.all.length;
    // O serviço de mentira não responde aos sinais: é o silêncio.
    vi.advanceTimersByTime(130_000);
    expect(FakeSocket.all.length).toBeGreaterThan(before);
    expect(a.states.at(-1)).toBe(true);
  });

  it("ignora recado estragado e, fechado, não entrega mais nada", () => {
    const a = box("a");
    vi.advanceTimersByTime(100);
    const [socket] = FakeSocket.all;
    socket!.hear(publishPacket("a", "sem-remetente"));
    socket!.hear(publishPacket("outro", "x oi"));
    vi.advanceTimersByTime(100);
    a.post.close();
    socket!.hear(publishPacket("a", "x oi"));
    vi.advanceTimersByTime(60_000);
    expect(a.mail).toEqual([]);
    expect(FakeSocket.all).toHaveLength(2);
  });
});
