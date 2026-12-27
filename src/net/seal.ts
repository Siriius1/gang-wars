// O segredo da sala: 12 letras que vão no link do convite. Dele saem duas
// coisas: o nome da sala no correio (postbox.ts) e a chave que tranca os
// recados. Quem espiar o correio vê o nome, mas não o segredo, então não
// consegue ler nada, e ninguém sem o link consegue se passar pela sala.

/** 9 bytes sorteados: 72 bits, impossível de adivinhar no tempo de uma sala. */
const SECRET_BYTES = 9;
const IV_BYTES = 12;

export type Seal = {
  /** O nome da sala no correio. */
  id: string;
  close(text: string): Promise<string>;
  /** Rejeita se o texto não foi trancado com o mesmo segredo. */
  open(sealed: string): Promise<string>;
};

export const newSecret = (): string =>
  toText(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));

/** O segredo dentro de um link (ou null, se não houver). */
export const secretIn = (text: string): string | null =>
  /#sala=([\w-]{12})(?![\w-])/.exec(text)?.[1] ?? null;

export async function sealOf(secret: string): Promise<Seal> {
  const digest = async (use: string): Promise<Uint8Array<ArrayBuffer>> =>
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`gang-wars ${use} ${secret}`),
      ),
    );
  const name = await digest("sala");
  const key = await crypto.subtle.importKey(
    "raw",
    await digest("chave"),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  return {
    id: `gw${Array.from(name.slice(0, 12), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")}`,
    async close(text) {
      const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
      const locked = new Uint8Array(
        await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          key,
          new TextEncoder().encode(text),
        ),
      );
      return toText(new Uint8Array([...iv, ...locked]));
    },
    async open(sealed) {
      const bytes = toBytes(sealed);
      const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: bytes.slice(0, IV_BYTES) },
        key,
        bytes.slice(IV_BYTES),
      );
      return new TextDecoder().decode(plain);
    },
  };
}

function toText(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function toBytes(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
