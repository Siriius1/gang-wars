import { describe, expect, it } from "vitest";
import { edgeDirection } from "./input";

const view = { width: 800, height: 600 };

describe("edgeDirection", () => {
  it("no meio da tela a câmera fica parada", () => {
    expect(edgeDirection({ x: 400, y: 300 }, view)).toEqual({ dx: 0, dy: 0 });
  });

  it("perto de cada borda a câmera anda para aquele lado", () => {
    expect(edgeDirection({ x: 2, y: 300 }, view)).toEqual({ dx: -1, dy: 0 });
    expect(edgeDirection({ x: 798, y: 300 }, view)).toEqual({ dx: 1, dy: 0 });
    expect(edgeDirection({ x: 400, y: 2 }, view)).toEqual({ dx: 0, dy: -1 });
    expect(edgeDirection({ x: 400, y: 598 }, view)).toEqual({ dx: 0, dy: 1 });
  });

  it("o mouse que saiu da janela continua contando como borda", () => {
    expect(edgeDirection({ x: 950, y: 300 }, view)).toEqual({ dx: 1, dy: 0 });
    expect(edgeDirection({ x: -40, y: -40 }, view)).toEqual({
      dx: -1,
      dy: -1,
    });
  });
});
