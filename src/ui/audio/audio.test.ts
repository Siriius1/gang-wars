import { describe, expect, it } from "vitest";
import { RECIPES } from "./bank";
import { compose } from "./composer";
import { Gate, hear, Tension } from "./mix";
import { LAYERS, LOOP_SECONDS, layerLevels, makeLayer } from "./music";
import * as synth from "./synth";

const peak = (s: Float32Array): number =>
  s.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
const power = (s: Float32Array): number =>
  Math.sqrt(s.reduce((sum, v) => sum + v * v, 0) / s.length);

describe("efeitos sonoros", () => {
  const sounds: Record<string, () => synth.Samples> = {
    punch: () => synth.punch(0, 0),
    metal: () => synth.punch(3, 3),
    knockout: () => synth.knockout(1),
    arrow: synth.arrow,
    coin: synth.coin,
    jackpot: synth.jackpot,
    collapse: synth.collapse,
    alarm: synth.alarm,
    thunder: synth.thunder,
    trophy: synth.trophy,
    arcadeWon: () => synth.arcade(true),
    arcadeLost: () => synth.arcade(false),
    order: () => synth.order(true),
    buy: synth.buy,
    win: () => synth.fanfare(true),
    lose: () => synth.fanfare(false),
  };
  it.each(Object.keys(sounds))("%s: audível, sem estourar", (name) => {
    const s = sounds[name]!();
    expect(s.every(Number.isFinite)).toBe(true);
    expect(peak(s)).toBeGreaterThan(0.1);
    expect(peak(s)).toBeLessThanOrEqual(1);
    // Termina em silêncio: cortado no meio, daria um estalo.
    expect(Math.abs(s[s.length - 1]!)).toBeLessThan(0.001);
  });

  it("a chuva emenda sem estalo e não estoura", () => {
    const s = synth.rain();
    expect(s.length).toBe(synth.RAIN_SECONDS * synth.RATE);
    expect(peak(s)).toBeLessThanOrEqual(0.81);
    expect(power(s)).toBeGreaterThan(0.02);
    expect(Math.abs(s[0]! - s[s.length - 1]!)).toBeLessThan(0.25);
  });

  it("é sempre o mesmo som", () => {
    expect(synth.punch(2, 0)).toEqual(synth.punch(2, 0));
  });
});

describe("música", () => {
  it("todas as camadas têm o tamanho exato do laço", () => {
    for (const layer of LAYERS) {
      const s = makeLayer(layer);
      expect(s.length).toBe(Math.round(LOOP_SECONDS * synth.RATE));
      expect(peak(s)).toBeLessThanOrEqual(0.81);
      expect(power(s)).toBeGreaterThan(0.01);
      // A emenda do laço não dá salto.
      expect(Math.abs(s[0]! - s[s.length - 1]!)).toBeLessThan(0.12);
    }
  });

  it("na calma não tem bateria; na guerra entra tudo", () => {
    expect(layerLevels(0).beat).toBe(0);
    expect(layerLevels(0).battle).toBe(0);
    expect(layerLevels(1).battle).toBeGreaterThan(0.5);
    expect(layerLevels(1).koto).toBeLessThan(layerLevels(0).koto);
  });
});

describe("mesa de som", () => {
  const view = { width: 1000, height: 600 };
  const camera = { x: 500, y: 500, zoom: 1 };

  it("longe da tela não se ouve, e o lado acompanha", () => {
    expect(hear({ x: 500, y: 500 }, camera, view)).toEqual({ gain: 1, pan: 0 });
    expect(hear({ x: 900, y: 500 }, camera, view).pan).toBeGreaterThan(0.3);
    expect(hear({ x: 100, y: 500 }, camera, view).pan).toBeLessThan(-0.3);
    expect(hear({ x: 3000, y: 500 }, camera, view).gain).toBe(0);
  });

  it("segura sons repetidos", () => {
    const gate = new Gate();
    expect(gate.pass("punch", 1, 0.05)).toBe(true);
    expect(gate.pass("punch", 1.02, 0.05)).toBe(false);
    expect(gate.pass("ko", 1.02, 0.05)).toBe(true);
    expect(gate.pass("punch", 1.06, 0.05)).toBe(true);
  });

  it("clicando em sequência, só a primeira ordem soa", () => {
    const gate = new Gate();
    expect(gate.first("order", 1, 1.5)).toBe(true);
    // Cada clique recomeça a espera, mesmo passando do intervalo no total.
    for (const now of [2, 3, 4, 5])
      expect(gate.first("order", now, 1.5)).toBe(false);
    expect(gate.first("order", 6.5, 1.5)).toBe(true);
  });

  it("a tensão sobe na briga, fica até 1 e esfria", () => {
    const tension = new Tension();
    for (let i = 0; i < 600; i++) tension.step(i % 3 === 0 ? 1 : 0);
    const hot = tension.value;
    expect(hot).toBeGreaterThan(0.5);
    expect(hot).toBeLessThanOrEqual(1);
    for (let i = 0; i < 1500; i++) tension.step(0);
    expect(tension.value).toBeLessThan(hot * 0.05);
  });
});

describe("o compositor", () => {
  it("sem ajudante, entrega cada som da lista uma vez", async () => {
    // Nos testes não existe Worker: é o mesmo caminho do navegador que o barra.
    const names: string[] = [];
    await compose(({ name, samples }) => {
      expect(samples.length).toBeGreaterThan(0);
      names.push(name);
    });
    expect(names).toEqual(RECIPES.map((r) => r.name));
    expect(new Set(names).size).toBe(names.length);
    for (const layer of LAYERS) expect(names).toContain(layer);
  }, 20_000);
});
