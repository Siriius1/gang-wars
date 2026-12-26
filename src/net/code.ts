// O texto do convite e da resposta.
//
// O navegador descreve a conexão num texto (SDP) de uns 1200 caracteres, mas
// quase tudo ali é igual em qualquer partida. Só mudam as chaves e os
// endereços, então o código leva só isso, em bytes, e o outro lado remonta o
// resto. Fica umas cinco vezes menor do que o texto inteiro comprimido, e
// nada escrito por outra pessoa entra no SDP sem passar por aqui.
//
// Os bytes, em ordem: o número do convite, tamanho e texto do usuário, tamanho e texto da senha,
// impressão digital (32), quantos endereços e, para cada um, o tipo, o
// endereço (4 ou 16 bytes) e a porta (2).

/** O de oferta (o convite), A de resposta (answer). */
export type CodeKind = "O" | "A";

/** Mais que isso não ajuda a conectar e só encomprida o código. */
const MAX_ADDRESSES = 10;
const MAX_CODE = 2000;
const FINGERPRINT = 32;

const V4 = 0;
const V6 = 1;
/** Nome que o navegador inventa para esconder o endereço da rede local. */
const LOCAL = 2;
/** Somado ao tipo: endereço visto de fora, pela internet. */
const PUBLIC = 4;

/**
 * `tag` é o número do convite, de 0 a 255. A resposta traz o mesmo, e assim
 * quem convidou três amigos sabe de qual convite é cada resposta.
 */
export type Unpacked = { sdp: string; tag: number };

type Address = { kind: number; bytes: number[]; port: number };

export function pack(sdp: string, kind: CodeKind, tag: number): string {
  const user = field(sdp, /^a=ice-ufrag:(\S+)/m);
  const password = field(sdp, /^a=ice-pwd:(\S+)/m);
  const print = field(sdp, /^a=fingerprint:sha-256 ([0-9A-F:]+)/im)
    .split(":")
    .map((pair) => parseInt(pair, 16));
  if (print.length !== FINGERPRINT) throw new Error("Conexão sem chave");
  const addresses = addressesOf(sdp);
  const bytes = [
    tag & 255,
    ...packText(user),
    ...packText(password),
    ...print,
    addresses.length,
  ];
  for (const { kind: type, bytes: address, port } of addresses)
    bytes.push(type, ...address, port >> 8, port & 255);
  return `GW${kind}${toText(bytes)}`;
}

/** Aceita o código puro ou o link inteiro com ele no fim. */
export function unpack(text: string, kind: CodeKind): Unpacked {
  const code = text.trim().replace(/^.*[#=]/s, "");
  if (code.length > MAX_CODE || !code.startsWith(`GW${kind}`))
    throw new Error("Não é um código do Gang Wars");
  const bytes = toBytes(code.slice(3));
  let at = 0;
  const take = (count: number): number[] => {
    if (at + count > bytes.length) throw new Error("Código cortado");
    at += count;
    return bytes.slice(at - count, at);
  };
  const byte = (): number => take(1)[0] ?? 0;
  const readText = (): string => {
    const length = byte();
    return btoa(String.fromCharCode(...take(Math.ceil(length / 4) * 3))).slice(
      0,
      length,
    );
  };
  const tag = byte();
  const user = readText();
  const password = readText();
  // Os tamanhos mínimos que o padrão do WebRTC exige.
  if (user.length < 4 || password.length < 22) throw new Error("Sem chaves");
  const print = take(FINGERPRINT).map((b) => hex(b, 2).toUpperCase());
  const count = byte();
  if (count > MAX_ADDRESSES) throw new Error("Endereços demais");
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    const type = byte();
    const address = nameOf(type & 3, take((type & 3) === V4 ? 4 : 16));
    const port = byte() * 256 + byte();
    lines.push(candidate(i, address, port, (type & PUBLIC) !== 0));
  }
  // Sobrou texto: não é este código, ou veio algo colado junto.
  if (at !== bytes.length) throw new Error("Código com sobra");
  const sdp = [
    "v=0",
    "o=- 1 2 IN IP4 127.0.0.1",
    "s=-",
    "t=0 0",
    "a=group:BUNDLE 0",
    "m=application 9 UDP/DTLS/SCTP webrtc-datachannel",
    "c=IN IP4 0.0.0.0",
    ...lines,
    `a=ice-ufrag:${user}`,
    `a=ice-pwd:${password}`,
    `a=fingerprint:sha-256 ${print.join(":")}`,
    // Quem convida aceita os dois papéis; quem responde abre a conexão.
    `a=setup:${kind === "O" ? "actpass" : "active"}`,
    "a=mid:0",
    "a=sctp-port:5000",
    "a=max-message-size:262144",
    "",
  ].join("\r\n");
  return { sdp, tag };
}

function field(sdp: string, pattern: RegExp): string {
  const found = pattern.exec(sdp)?.[1];
  if (!found) throw new Error("Conexão incompleta");
  return found;
}

// ----------------------------------------------------------- endereços

/** Os endereços do SDP, do preferido para o último, sem repetir. */
function addressesOf(sdp: string): Address[] {
  const found: (Address & { priority: number })[] = [];
  const seen = new Set<string>();
  const pattern =
    /^a=candidate:\S+ 1 udp (\d+) (\S+) (\d+) typ (host|srflx)\b/gim;
  for (const [, priority, name, port, type] of sdp.matchAll(pattern)) {
    const address = parseAddress(name ?? "");
    const key = `${name} ${port}`;
    if (!address || seen.has(key)) continue;
    seen.add(key);
    found.push({
      kind: address.kind + (type === "srflx" ? PUBLIC : 0),
      bytes: address.bytes,
      port: Number(port),
      priority: Number(priority),
    });
  }
  // Uma vaga garantida para os de fora: numa máquina com muitas redes, os
  // locais sozinhos encheriam a lista, e são os de fora que ligam duas casas.
  const outside = found.filter((a) => a.kind & PUBLIC).slice(0, 4);
  const inside = found
    .filter((a) => !(a.kind & PUBLIC))
    .slice(0, MAX_ADDRESSES - outside.length);
  return [...inside, ...outside].sort((a, b) => b.priority - a.priority);
}

function parseAddress(name: string): { kind: number; bytes: number[] } | null {
  const local = /^([0-9a-f-]{36})\.local$/i.exec(name)?.[1];
  if (local) {
    const digits = local.replaceAll("-", "");
    if (digits.length !== 32) return null;
    return { kind: LOCAL, bytes: pairs(digits) };
  }
  if (/^\d+(\.\d+){3}$/.test(name)) {
    const bytes = name.split(".").map(Number);
    return bytes.every((b) => b < 256) ? { kind: V4, bytes } : null;
  }
  if (!/^[0-9a-f:]+$/i.test(name)) return null;
  // IPv6: o "::" vale quantos blocos de zero faltarem para dar oito.
  const [head = "", tail] = name.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = 8 - left.length - right.length;
  if (tail === undefined ? gap !== 0 : gap < 1) return null;
  const blocks = [...left, ...Array<string>(gap).fill("0"), ...right];
  if (blocks.some((b) => b.length < 1 || b.length > 4)) return null;
  return {
    kind: V6,
    bytes: pairs(blocks.map((b) => b.padStart(4, "0")).join("")),
  };
}

function nameOf(kind: number, bytes: number[]): string {
  if (kind === V4) return bytes.join(".");
  const digits = bytes.map((b) => hex(b, 2)).join("");
  if (kind === V6) return (digits.match(/.{4}/g) ?? []).join(":");
  if (kind !== LOCAL) throw new Error("Endereço desconhecido");
  return `${digits.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-")}.local`;
}

/** A linha do SDP. A ordem no código vira a prioridade. */
function candidate(
  index: number,
  address: string,
  port: number,
  outside: boolean,
): string {
  // A conta do padrão: 126 para endereço da rede local, 100 para o de fora.
  const priority =
    (outside ? 100 : 126) * 2 ** 24 + (65535 - index) * 256 + 255;
  const type = outside ? "srflx raddr 0.0.0.0 rport 0" : "host";
  return `a=candidate:${index + 1} 1 udp ${priority} ${address} ${port} typ ${type}`;
}

// --------------------------------------------------------- texto e bytes

const hex = (value: number, size: number): string =>
  value.toString(16).padStart(size, "0");

const pairs = (digits: string): number[] =>
  (digits.match(/../g) ?? []).map((pair) => parseInt(pair, 16));

/**
 * Usuário e senha só usam as 64 letras do base64, então quatro letras cabem
 * em três bytes: é o base64 ao contrário.
 */
function packText(text: string): number[] {
  if (!/^[A-Za-z0-9+/]{4,255}$/.test(text)) throw new Error("Chave estranha");
  const whole = text.padEnd(Math.ceil(text.length / 4) * 4, "A");
  return [text.length, ...Array.from(atob(whole), (c) => c.charCodeAt(0))];
}

/** Base64 de endereço: cabe num link e sobrevive ao WhatsApp. */
function toText(bytes: number[]): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function toBytes(text: string): number[] {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Array.from(binary, (c) => c.charCodeAt(0));
}
