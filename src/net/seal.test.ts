import { describe, expect, it } from "vitest";
import { newSecret, sealOf, secretIn } from "./seal";

describe("segredo da sala", () => {
  it("sai do link, mesmo no meio de uma mensagem", () => {
    const secret = newSecret();
    expect(secret).toMatch(/^[\w-]{12}$/);
    const url = `https://exemplo.com/jogo/#sala=${secret}`;
    expect(secretIn(url)).toBe(secret);
    expect(secretIn(` bora jogar ${url} agora\n`)).toBe(secret);
    expect(secretIn("https://exemplo.com/#convite=GWOabc")).toBeNull();
    expect(secretIn(`${url}a`)).toBeNull();
    expect(secretIn(url.slice(0, -1))).toBeNull();
  });

  it("abre só com o mesmo segredo", async () => {
    const secret = newSecret();
    const host = await sealOf(secret);
    const guest = await sealOf(secret);
    const stranger = await sealOf(newSecret());
    const sealed = await host.close("endereço da casa");
    expect(await guest.open(sealed)).toBe("endereço da casa");
    expect(guest.id).toBe(host.id);
    expect(stranger.id).not.toBe(host.id);
    await expect(stranger.open(sealed)).rejects.toThrow();
    // Mexeu num byte, não abre.
    const other = sealed.startsWith("A") ? "B" : "A";
    await expect(guest.open(other + sealed.slice(1))).rejects.toThrow();
  });

  it("não mostra o segredo no nome, nem repete o texto trancado", async () => {
    const secret = newSecret();
    const seal = await sealOf(secret);
    expect(seal.id).toMatch(/^gw[0-9a-f]{24}$/);
    expect(seal.id).not.toContain(secret);
    expect(await seal.close("oi")).not.toBe(await seal.close("oi"));
  });
});
