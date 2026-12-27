import { describe, expect, it } from "vitest";
import {
  LOOK_GOALS,
  lookProgress,
  lookUnlocked,
  newLooks,
  wornLook,
} from "./looks";
import { addMatch, emptyRecords, type Feats, type Totals } from "./records";

const feats = (change: Partial<Feats> = {}): Feats => ({
  cls: "snake",
  difficulty: "normal",
  blackout: false,
  won: false,
  seconds: 900,
  knockouts: 20,
  bases: 0,
  homeless: false,
  arcadeSeconds: 0,
  fullyDressed: false,
  ...change,
});

/** Os totais depois de `times` partidas iguais. */
function after(times: number, change: Partial<Feats> = {}, from?: Totals) {
  let totals = from ?? emptyRecords().totals;
  for (let i = 0; i < times; i++) totals = addMatch(totals, feats(change));
  return totals;
}

describe("visuais", () => {
  it("quem nunca jogou só tem a cabeça de sempre", () => {
    const { totals } = emptyRecords();
    expect(lookUnlocked(totals, "dragon", "none")).toBe(true);
    for (const look of ["band", "mask", "legend"] as const)
      expect(lookUnlocked(totals, "dragon", look)).toBe(false);
  });

  it("a faixa conta partidas de qualquer classe, ganhas ou perdidas", () => {
    const some = after(LOOK_GOALS.band - 2, { cls: "wolf" });
    const almost = after(1, { cls: "dragon", won: true }, some);
    expect(lookProgress(almost, "snake", "band").done).toBe(
      LOOK_GOALS.band - 1,
    );
    const fresh = newLooks(almost, after(1, { cls: "bull" }, almost));
    expect(fresh.map((n) => n.cls)).toEqual([
      "snake",
      "wolf",
      "bull",
      "dragon",
    ]);
    expect(fresh.every((n) => n.look === "band")).toBe(true);
  });

  it("a máscara é só da classe que venceu", () => {
    const totals = after(LOOK_GOALS.mask, { cls: "bull", won: true });
    expect(lookUnlocked(totals, "bull", "mask")).toBe(true);
    expect(lookUnlocked(totals, "snake", "mask")).toBe(false);
  });

  it("o lendário só conta vitória no Difícil", () => {
    const easy = after(20, { won: true });
    expect(lookUnlocked(easy, "snake", "legend")).toBe(false);
    const hard = after(
      LOOK_GOALS.legend,
      { won: true, difficulty: "hard" },
      easy,
    );
    expect(lookUnlocked(hard, "snake", "legend")).toBe(true);
    // Perder no Difícil não conta.
    const lost = after(9, { difficulty: "hard" });
    expect(lookProgress(lost, "snake", "legend").done).toBe(0);
  });

  it("o mesmo visual não é anunciado duas vezes", () => {
    const totals = after(LOOK_GOALS.band);
    expect(newLooks(totals, after(1, {}, totals))).toEqual([]);
  });

  it("escolha de um visual que não foi ganho não vale", () => {
    const looks = {
      snake: "none",
      wolf: "none",
      bull: "none",
      dragon: "legend",
    } as const;
    expect(wornLook(emptyRecords().totals, looks, "dragon")).toBe("none");
    const totals = after(3, { cls: "dragon", won: true, difficulty: "hard" });
    expect(wornLook(totals, looks, "dragon")).toBe("legend");
  });
});
