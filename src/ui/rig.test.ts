import { describe, expect, it } from "vitest";

import { footLift, layoutRig, PART_ORDER, rigPose, type PartName } from "./rig";

/**
 * Boneco de teste em pose A, 40 x 100 px: cabeça, tronco, dois braços soltos
 * do tronco (com um vão no meio) e duas pernas.
 */
function figure(): { alpha: Uint8Array; w: number; h: number } {
  const w = 40;
  const h = 100;
  const alpha = new Uint8Array(w * h);
  const fill = (x0: number, y0: number, x1: number, y1: number): void => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) alpha[y * w + x] = 255;
  };
  fill(16, 0, 24, 18); // cabeça
  fill(12, 18, 28, 44); // tronco
  fill(4, 21, 12, 30); // ombro esquerdo, colado no tronco
  fill(2, 30, 6, 58); // braço esquerdo, com vão até o tronco
  fill(28, 21, 36, 30); // ombro direito
  fill(34, 30, 38, 58); // braço direito
  fill(12, 44, 19, 100); // perna esquerda
  fill(21, 44, 28, 100); // perna direita
  return { alpha, w, h };
}

const partAt = (
  labels: Int8Array,
  w: number,
  x: number,
  y: number,
): PartName | undefined => PART_ORDER[labels[y * w + x]!];

describe("layoutRig", () => {
  const { alpha, w, h } = figure();
  const rig = layoutRig(alpha, w, h);

  it("separa cabeça, braços e pernas", () => {
    expect(partAt(rig.labels, w, 20, 5)).toBe("torso");
    expect(partAt(rig.labels, w, 20, 35)).toBe("torso");
    expect(partAt(rig.labels, w, 3, 50)).toBe("armL");
    expect(partAt(rig.labels, w, 36, 50)).toBe("armR");
    expect(partAt(rig.labels, w, 15, 80)).toBe("legL");
    expect(partAt(rig.labels, w, 25, 80)).toBe("legR");
  });

  it("corta o ombro, colado no tronco, na largura do peito", () => {
    expect(partAt(rig.labels, w, 6, 25)).toBe("armL");
    expect(partAt(rig.labels, w, 30, 25)).toBe("armR");
  });

  it("deixa transparente o que não é boneco", () => {
    expect(rig.labels[0]).toBe(-1);
    expect(partAt(rig.labels, w, 20, 70)).toBeUndefined();
  });

  it("apoia braços no ombro e pernas no quadril", () => {
    expect(rig.pivots.armL.x).toBeLessThan(rig.pivots.armR.x);
    expect(rig.pivots.armL.y).toBeLessThan(rig.pivots.legL.y);
    expect(rig.pivots.legL.x).toBeLessThan(rig.pivots.legR.x);
  });
});

describe("rigPose", () => {
  it("parado: pernas retas e braços descidos junto ao corpo", () => {
    const pose = rigPose(0, 1.2, 0);
    expect(pose.legL).toBeCloseTo(0);
    expect(pose.legR).toBeCloseTo(0);
    expect(pose.armL).toBeLessThan(0);
    expect(pose.armR).toBeGreaterThan(0);
  });

  it("andando: as pernas vão para lados opostos", () => {
    const pose = rigPose(1, Math.PI / 2, 0);
    expect(pose.legL).toBeGreaterThan(0);
    expect(pose.legR).toBeLessThan(0);
  });

  it("começando a andar: o passo cresce aos poucos", () => {
    const half = rigPose(0.5, Math.PI / 2, 0);
    const full = rigPose(1, Math.PI / 2, 0);
    expect(half.legL).toBeGreaterThan(0);
    expect(half.legL).toBeLessThan(full.legL);
  });

  it("andando: um pé de cada vez sai do chão", () => {
    const lift = footLift(0, 1);
    expect(lift.legL).toBeGreaterThan(0);
    expect(lift.legR).toBe(0);
    expect(footLift(Math.PI, 1).legR).toBeGreaterThan(0);
    expect(footLift(0, 0).legL).toBe(0);
  });

  it("socando: o braço do golpe sobe", () => {
    expect(rigPose(0, 0, 1).armR).toBeLessThan(rigPose(0, 0, 0).armR);
  });
});
