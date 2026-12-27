import { describe, expect, it } from "vitest";
import { emptyRecords, loadRecords } from "./records";
import { loadPrefs } from "./settings";

/** Um navegador com o que o jogo guardava antes das classes. */
const saved = (value: unknown) => ({
  getItem: () => JSON.stringify(value),
  setItem: () => undefined,
});
const records = (value: unknown) => loadRecords(saved(value));
const prefs = (value: unknown) => loadPrefs(saved(value), "pt");
const none = emptyRecords().totals.wins;

describe("dados de quando se escolhia a cor", () => {
  it("cada cor vira a classe que tinha os números dela", () => {
    const all = { green: 1, gray: 2, purple: 3, red: 4 };
    const { totals } = records({
      totals: { wins: all, losses: all, hardWins: all },
    });
    const now = { snake: 1, wolf: 2, bull: 3, dragon: 4 };
    expect(totals.wins).toEqual(now);
    expect(totals.losses).toEqual(now);
    expect(totals.hardWins).toEqual(now);
  });

  it("aceita dados pela metade", () => {
    const { totals, trophies } = records({ totals: { wins: { red: 2 } } });
    expect(totals.wins).toEqual({ ...none, dragon: 2 });
    expect(totals.losses).toEqual(none);
    // De antes de o Difícil ser contado.
    expect(totals.hardWins).toEqual(none);
    expect(trophies).toEqual([]);
    expect(records({ trophies: ["redWin"] }).totals).toEqual(
      emptyRecords().totals,
    );
  });

  it("o que já foi guardado pela classe vale mais que o da cor", () => {
    const { totals } = records({
      totals: { wins: { green: 5, snake: 7, gray: 3, wolf: 0 } },
    });
    expect(totals.wins).toEqual({ ...none, snake: 7 });
  });

  it("as conquistas trocam de nome, uma vez só", () => {
    expect(records({ trophies: ["greenWin"] }).trophies).toEqual(["snakeWin"]);
    expect(
      records({
        trophies: ["allGangs", "redWin", "greenWin", "snakeWin", "purpleWin"],
      }).trophies,
    ).toEqual(["snakeWin", "bullWin", "dragonWin", "allClasses"]);
    // Um buraco na lista não vira conquista.
    expect(records({ trophies: [null, "blueWin"] }).trophies).toEqual([]);
  });

  it("a cor preferida e os visuais passam para a classe", () => {
    const old = prefs({ gang: "red", looks: { red: "legend", gray: "mask" } });
    expect(old.cls).toBe("dragon");
    expect(old.looks).toEqual({
      snake: "none",
      wolf: "mask",
      bull: "none",
      dragon: "legend",
    });
    expect(prefs({ gang: "purple" }).cls).toBe("bull");
    expect(prefs({ gang: "purple", cls: "wolf" }).cls).toBe("wolf");
    expect(prefs({ gang: "blue", looks: { green: "coroa" } })).toEqual(
      prefs({}),
    );
  });
});
