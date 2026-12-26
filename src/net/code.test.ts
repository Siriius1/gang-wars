import { describe, expect, it } from "vitest";
import { pack, unpack } from "./code";

const PRINT = Array.from({ length: 32 }, (_, i) =>
  (i * 7 + 3).toString(16).toUpperCase().padStart(2, "0"),
).join(":");

/** Como o navegador escreve, com endereços de exemplo. */
function sdp(
  candidates: string[],
  user = "33I1",
  password = "vGj3jhni2sTEY8nMFtiHhE+/",
): string {
  return [
    "v=0",
    "o=- 181473491877996019 2 IN IP4 127.0.0.1",
    "s=-",
    "t=0 0",
    "a=group:BUNDLE 0",
    "m=application 57001 UDP/DTLS/SCTP webrtc-datachannel",
    "c=IN IP4 203.0.113.9",
    ...candidates,
    `a=ice-ufrag:${user}`,
    `a=ice-pwd:${password}`,
    "a=ice-options:trickle",
    `a=fingerprint:sha-256 ${PRINT}`,
    "a=setup:actpass",
    "a=mid:0",
    "a=sctp-port:5000",
    "a=max-message-size:262144",
    "",
  ].join("\r\n");
}

const LOCAL = "eed2f104-52c9-4f8b-9c2c-ec99d45cc6f8.local";
const CHROME = sdp([
  "a=candidate:1 1 udp 1677729535 203.0.113.9 57000 typ srflx raddr 0.0.0.0 rport 0 generation 0 network-cost 999",
  `a=candidate:2 1 udp 2113937151 ${LOCAL} 57000 typ host generation 0 network-cost 999`,
  "a=candidate:3 1 udp 1677732095 2001:db8::8a2e:370:7334 57001 typ srflx raddr :: rport 0 generation 0",
  "a=candidate:4 1 tcp 1518280447 192.168.0.4 9 typ host tcptype active generation 0",
]);

/** Endereço, porta e tipo de cada linha, na ordem. */
const routes = (text: string): string[] =>
  [...text.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+ \d+ typ \w+)/gm)].map(
    (m) => m[1] ?? "",
  );

describe("texto do convite", () => {
  it("leva as chaves e os endereços, puro ou dentro do link", () => {
    const code = pack(CHROME, "O", 7);
    expect(code).toMatch(/^GWO[\w-]+$/);
    for (const text of [
      ` ${code}\n`,
      `https://jogo/gang-wars/#convite=${code}`,
    ]) {
      const { sdp: back, tag } = unpack(text, "O");
      expect(tag).toBe(7);
      expect(back).toContain("a=ice-ufrag:33I1\r\n");
      expect(back).toContain("a=ice-pwd:vGj3jhni2sTEY8nMFtiHhE+/\r\n");
      expect(back).toContain(`a=fingerprint:sha-256 ${PRINT}\r\n`);
      expect(back).toContain("a=setup:actpass\r\n");
      // Do preferido para o último: a rede local antes da internet.
      expect(routes(back)).toEqual([
        `${LOCAL} 57000 typ host`,
        "2001:0db8:0000:0000:0000:8a2e:0370:7334 57001 typ srflx",
        "203.0.113.9 57000 typ srflx",
      ]);
    }
    expect(unpack(pack(CHROME, "A", 7), "A").sdp).toContain(
      "a=setup:active\r\n",
    );
  });

  it("é curto", () => {
    expect(pack(CHROME, "O", 7).length).toBeLessThan(160);
  });

  it("guarda chaves de qualquer tamanho (o Firefox usa maiores)", () => {
    for (const [user, password] of [
      ["1f2e3d4c", "0123456789abcdef0123456789abcdef"],
      ["abcde", "0123456789abcdefghijklm"],
      ["abcdef", "0123456789abcdefghijkl"],
    ]) {
      const back = unpack(pack(sdp([], user, password), "O", 0), "O").sdp;
      expect(back).toContain(`a=ice-ufrag:${user}\r\n`);
      expect(back).toContain(`a=ice-pwd:${password}\r\n`);
    }
  });

  it("com muitas redes, não perde os endereços da internet", () => {
    const many = Array.from(
      { length: 30 },
      (_, i) =>
        `a=candidate:${i} 1 udp ${2113937151 - i} 10.0.0.${i} 5000 typ host`,
    );
    const outside =
      "a=candidate:99 1 udp 1677729535 203.0.113.9 57000 typ srflx raddr 0.0.0.0 rport 0";
    const found = routes(
      unpack(pack(sdp([...many, outside]), "O", 255), "O").sdp,
    );
    expect(found).toHaveLength(10);
    expect(found).toContain("203.0.113.9 57000 typ srflx");
  });

  it("recusa resposta no lugar de convite e texto qualquer", () => {
    expect(() => unpack(pack(CHROME, "A", 7), "O")).toThrow();
    for (const text of ["", "oi, bora jogar?", "GWO", "GWO!!!", "GWOAAAA"])
      expect(() => unpack(text, "O")).toThrow();
    expect(() => unpack(`GWO${"A".repeat(50_000)}`, "O")).toThrow();
  });

  it("recusa código cortado ou com algo colado no fim", () => {
    const code = pack(CHROME, "O", 7);
    for (let cut = 4; cut < code.length; cut += 7)
      expect(() => unpack(code.slice(0, cut), "O")).toThrow();
    expect(() => unpack(`${code}AAAA`, "O")).toThrow();
  });
});
