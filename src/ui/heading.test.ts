import { describe, expect, it } from "vitest";
import { settle, turnToward, viewAt, viewOf, VIEWS, wrap } from "./heading";

const DEG = Math.PI / 180;

describe("direção dos bonecos", () => {
  it("de lado, de frente e de costas usam vistas diferentes", () => {
    expect(viewOf(0)).toMatchObject({ view: { index: 0 }, mirrored: false });
    expect(viewOf(90 * DEG).view.index).toBe(VIEWS);
    expect(viewOf(-90 * DEG).view.index).toBe(-VIEWS);
  });

  it("a esquerda é a direita espelhada", () => {
    for (const a of [0, 30, 60, -45]) {
      const right = viewOf(a * DEG);
      const left = viewOf((180 - a) * DEG);
      expect(left.view).toBe(right.view);
      expect(right.mirrored).toBe(false);
      expect(left.mirrored).toBe(true);
    }
  });

  it("a frente do corpo encurta até sumir, conforme ele vira", () => {
    const across = [0, 1, 2, 3, 4].map((i) => viewAt(i).across);
    for (let i = 1; i < across.length; i++)
      expect(across[i]!).toBeLessThan(across[i - 1]!);
    expect(across[4]).toBeCloseTo(0);
  });

  it("na divisa entre duas direções, fica na que já estava", () => {
    // A fronteira entre 0° e 45° é 22,5°.
    expect(settle(24 * DEG, 0)).toBe(0);
    expect(settle(24 * DEG, 45 * DEG)).toBeCloseTo(45 * DEG);
    expect(settle(40 * DEG, 0)).toBeCloseTo(45 * DEG);
    expect(settle(24 * DEG, Infinity)).toBeCloseTo(45 * DEG);
  });

  it("vira pelo lado mais curto e chega exatamente no alvo", () => {
    let h = 170 * DEG;
    const target = -170 * DEG;
    for (let i = 0; i < 60 && h !== target; i++) {
      h = turnToward(h, target);
      // Só 20° de distância: nunca passa pelo outro lado.
      expect(Math.abs(wrap(h))).toBeGreaterThan(169 * DEG);
    }
    expect(h).toBe(target);
  });

  it("a meia-volta mostra o rosto: passa pela frente, e não pelas costas", () => {
    for (const [from, to] of [
      [0, 180],
      [180, 0],
    ] as const) {
      let h = from * DEG;
      let sawFront = false;
      for (let i = 0; i < 80; i++) {
        h = turnToward(h, to * DEG);
        if (Math.abs(h - 90 * DEG) < 25 * DEG) sawFront = true;
        expect(h).toBeGreaterThan(-0.05);
      }
      expect(sawFront).toBe(true);
    }
  });
});
