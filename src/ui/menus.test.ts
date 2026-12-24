import { describe, expect, it } from "vitest";
import { createWorld } from "../sim/world";
import { formatTime } from "./i18n";
import { ranking } from "./match";
import { loadPrefs, savePrefs } from "./settings";

/** Armazenamento de mentira, no lugar do localStorage. */
function memory(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set("gang-wars:prefs", initial);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe("preferências", () => {
  it("sem nada salvo, usa o padrão e o idioma do navegador", () => {
    expect(loadPrefs(memory(), "en")).toEqual({
      lang: "en",
      gang: "green",
      difficulty: "normal",
      blackout: false,
      looks: { green: "none", gray: "none", purple: "none", red: "none" },
      taught: false,
      sound: 0.5,
      music: 0.4,
    });
    expect(loadPrefs(null, "pt").lang).toBe("pt");
  });

  it("salva e lê de volta", () => {
    const storage = memory();
    const mine = {
      lang: "pt",
      gang: "red",
      difficulty: "hard",
      blackout: true,
      looks: { green: "none", gray: "band", purple: "none", red: "legend" },
      taught: true,
      sound: 0,
      music: 1,
    } as const;
    savePrefs(storage, mine);
    expect(loadPrefs(storage, "en")).toEqual(mine);
  });

  it("valor estragado ou mexido à mão volta para o padrão", () => {
    expect(loadPrefs(memory("{quebrado"), "en").gang).toBe("green");
    expect(loadPrefs(memory('{"sound":9,"music":"x"}'), "en")).toMatchObject({
      sound: 0.5,
      music: 0.4,
    });
    expect(
      loadPrefs(
        memory(JSON.stringify({ gang: "blue", difficulty: "insane", lang: 3 })),
        "pt",
      ),
    ).toMatchObject({ lang: "pt", gang: "green", difficulty: "normal" });
  });

  it("se o navegador recusar salvar, o jogo segue", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("cheio");
      },
    };
    expect(() => savePrefs(full, loadPrefs(null, "pt"))).not.toThrow();
  });
});

describe("fim de partida", () => {
  it("formata o tempo em minutos e segundos", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(754.9)).toBe("12:34");
  });

  it("classifica: vencedor, depois do último ao primeiro eliminado", () => {
    const world = createWorld(1);
    world.eliminated = ["purple", "green", "gray"];
    world.winner = "red";
    expect(ranking(world)).toEqual(["red", "gray", "green", "purple"]);
  });

  it("no meio da partida, quem está vivo vem antes dos eliminados", () => {
    const world = createWorld(1);
    world.eliminated = ["green"];
    expect(ranking(world)).toEqual(["gray", "purple", "red", "green"]);
  });
});
