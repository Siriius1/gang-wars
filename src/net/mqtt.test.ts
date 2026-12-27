import { describe, expect, it } from "vitest";
import {
  connectPacket,
  createReader,
  publishPacket,
  subscribePacket,
  type Packet,
} from "./mqtt";

const readAll = (chunks: Uint8Array[]): Packet[] => {
  const got: Packet[] = [];
  const read = createReader(1000, (p) => got.push(p));
  for (const chunk of chunks) read(chunk);
  return got;
};

describe("pacotes MQTT", () => {
  it("monta os bytes da especificação", () => {
    expect([...connectPacket("ab", 150)]).toEqual([
      0x10, 14, 0, 4, 77, 81, 84, 84, 4, 2, 0, 150, 0, 2, 97, 98,
    ]);
    expect([...subscribePacket("t")]).toEqual([0x82, 6, 0, 1, 0, 1, 116, 0]);
    expect([...publishPacket("t", "oi")]).toEqual([
      0x30, 5, 0, 1, 116, 111, 105,
    ]);
  });

  it("junta um recado que chegou aos pedaços, byte a byte", () => {
    const text = "gangue ".repeat(40);
    const bytes = publishPacket("sala", text);
    const chunks = Array.from(bytes, (b) => Uint8Array.of(b));
    expect(readAll(chunks)).toEqual([{ t: "message", topic: "sala", text }]);
  });

  it("separa vários pacotes que chegaram juntos", () => {
    const all = Uint8Array.from([
      ...[0x20, 2, 0, 0],
      ...[0x90, 3, 0, 1, 0],
      ...[0xd0, 0],
      ...publishPacket("a", "é"),
    ]);
    expect(readAll([all])).toEqual([
      { t: "connected", ok: true },
      { t: "subscribed", ok: true },
      { t: "other" },
      { t: "message", topic: "a", text: "é" },
    ]);
  });

  it("entende a recusa do serviço", () => {
    expect(readAll([Uint8Array.of(0x20, 2, 0, 5)])).toEqual([
      { t: "connected", ok: false },
    ]);
    expect(readAll([Uint8Array.of(0x90, 3, 0, 1, 0x80)])).toEqual([
      { t: "subscribed", ok: false },
    ]);
  });

  it("não guarda pacote gigante nem tamanho sem fim", () => {
    expect(() => readAll([publishPacket("a", "x".repeat(2000))])).toThrow();
    const endless = Uint8Array.of(0x30, 0xff, 0xff, 0xff, 0xff);
    expect(() => readAll([endless])).toThrow();
  });
});
