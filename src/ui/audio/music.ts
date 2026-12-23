// A música: uma batida lenta de rua com koto por cima, escrita em notas aqui
// mesmo e montada em camadas do mesmo tamanho. Tocando juntas em laço, dá
// para subir e descer cada uma sem perder o compasso: na calma, koto e baixo;
// quando a briga esquenta, entram a bateria cheia e os tambores.

import {
  limit,
  lowpass,
  noise,
  pluck,
  RATE,
  render,
  taiko,
  type Samples,
} from "./synth";

export const BPM = 84;
const BEAT = 60 / BPM;
const BARS = 8;
/** Duração do laço, em segundos. */
export const LOOP_SECONDS = BARS * 4 * BEAT;

export type Layer = "koto" | "bass" | "beat" | "battle";
export const LAYERS: readonly Layer[] = ["koto", "bass", "beat", "battle"];

/** Nota MIDI em hertz (69 = lá de 440). */
const hz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

/** Batidas quebradas atrasam um pouco o contratempo: é o balanço. */
const swing = (beat: number): number =>
  (beat * 4) % 2 === 1 ? beat + 0.045 : beat;

// Escala In (ré, mi bemol, sol, lá, dó): a cor japonesa da melodia.
// Cada nota é [compasso, tempo, nota MIDI, força].
const MELODY: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 74, 1],
  [0, 1.5, 69, 0.6],
  [0, 2, 72, 0.8],
  [0, 3, 74, 0.7],
  [1, 0.5, 75, 0.9],
  [1, 1, 74, 0.7],
  [1, 2, 69, 0.9],
  [2, 0, 67, 0.9],
  [2, 1, 69, 0.7],
  [2, 1.5, 72, 0.7],
  [2, 2.5, 69, 0.8],
  [3, 0, 63, 0.8],
  [3, 1, 62, 1],
  [3, 2.5, 69, 0.5],
  [3, 3, 74, 0.6],
  [4, 0, 79, 1],
  [4, 1, 75, 0.8],
  [4, 1.5, 74, 0.7],
  [4, 3, 72, 0.7],
  [5, 0, 74, 1],
  [5, 1.5, 69, 0.7],
  [5, 2, 67, 0.8],
  [6, 0, 63, 0.9],
  [6, 0.5, 67, 0.7],
  [6, 1, 69, 0.8],
  [6, 2, 72, 0.9],
  [6, 3, 75, 0.8],
  [7, 0, 74, 1],
  [7, 2, 62, 0.7],
  [7, 2.5, 69, 0.5],
  [7, 3, 74, 0.5],
];

/** O baixo de cada compasso: ré, ré, dó, si bemol... */
const ROOTS = [38, 38, 36, 34, 31, 38, 34, 33];

const blank = (): Samples => new Float32Array(Math.round(LOOP_SECONDS * RATE));

/** Soma dando a volta: a cauda da última nota continua no começo do laço. */
function wrapAdd(
  into: Samples,
  sound: Samples,
  at: number,
  gain: number,
): void {
  const start = Math.round(at * RATE);
  for (let i = 0; i < sound.length; i++)
    into[(start + i) % into.length]! += sound[i]! * gain;
}

function koto(): Samples {
  const out = blank();
  for (const [bar, beat, note, force] of MELODY) {
    const at = (bar * 4 + swing(beat)) * BEAT;
    const string = pluck(hz(note), 2.2, 40 + bar);
    wrapAdd(out, string, at, 0.5 * force);
    // Um eco no tempo da música dá o espaço de beco vazio.
    wrapAdd(out, string, at + BEAT * 0.75, 0.16 * force);
    wrapAdd(out, string, at + BEAT * 1.5, 0.07 * force);
  }
  return limit(out, 0.7);
}

function bass(): Samples {
  const out = blank();
  ROOTS.forEach((root, bar) => {
    for (const [beat, length, step] of [
      [0, 1.4, 0],
      [1.75, 0.6, 0],
      [2.5, 1.1, bar % 2 ? 7 : 12],
    ] as const) {
      const f = hz(root + step);
      const note = render(length * BEAT, (t) => {
        const on = Math.min(1, t * 90) * Math.exp(-t * 1.6);
        const wave =
          Math.sin(2 * Math.PI * f * t) +
          0.28 * Math.sin(4 * Math.PI * f * t) +
          0.1 * Math.sin(6 * Math.PI * f * t);
        return Math.tanh(wave * 1.3) * on;
      });
      wrapAdd(out, note, (bar * 4 + swing(beat)) * BEAT, 0.5);
    }
  });
  return limit(out, 0.6);
}

function kick(): Samples {
  let phase = 0;
  return render(0.34, (t) => {
    phase += (2 * Math.PI * (46 + 110 * Math.exp(-t * 38))) / RATE;
    return Math.tanh(Math.sin(phase) * Math.exp(-t * 11) * 1.6) * 0.9;
  });
}

function snare(): Samples {
  const hiss = noise(88);
  const top = lowpass();
  const low = lowpass();
  return render(0.24, (t) => {
    const n = hiss();
    return (
      (top(n, 5200) - low(n, 900)) * Math.exp(-t * 20) * 0.9 +
      Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 32) * 0.5
    );
  });
}

function hat(open: boolean): Samples {
  const hiss = noise(open ? 61 : 62);
  const low = lowpass();
  return render(open ? 0.2 : 0.06, (t) => {
    const n = hiss();
    return (n - low(n, 6500)) * Math.exp(-t * (open ? 18 : 70)) * 0.5;
  });
}

function beat(): Samples {
  const out = blank();
  const [k, s, h, o] = [kick(), snare(), hat(false), hat(true)];
  for (let bar = 0; bar < BARS; bar++) {
    const at = (b: number): number => (bar * 4 + swing(b)) * BEAT;
    for (const b of bar % 2 ? [0, 1.75, 2.5] : [0, 2.5])
      wrapAdd(out, k, at(b), 0.75);
    for (const b of [1, 3]) wrapAdd(out, s, at(b), 0.42);
    for (let b = 0; b < 4; b += 0.5)
      wrapAdd(out, h, at(b), b % 1 === 0 ? 0.2 : 0.32);
    if (bar % 4 === 3) wrapAdd(out, o, at(3.5), 0.3);
  }
  return limit(out, 0.8);
}

function battle(): Samples {
  const out = blank();
  const [big, mid, rim] = [taiko(58, 1), taiko(88, 0.6), taiko(150, 0.25)];
  for (let bar = 0; bar < BARS; bar++) {
    const at = (b: number): number => (bar * 4 + b) * BEAT;
    for (const b of [0, 0.75, 2]) wrapAdd(out, big, at(b), b ? 0.5 : 0.75);
    for (const b of [1.5, 2.75, 3.25]) wrapAdd(out, mid, at(b), 0.4);
    for (let b = 0; b < 4; b += 0.25)
      if (b % 1 !== 0) wrapAdd(out, rim, at(b), b % 0.5 ? 0.1 : 0.17);
    // Virada no fim de cada quatro compassos.
    if (bar % 4 === 3)
      for (let i = 0; i < 6; i++)
        wrapAdd(out, mid, at(3 + i / 6), 0.18 + i * 0.05);
  }
  return limit(out, 0.8);
}

const MAKE: Record<Layer, () => Samples> = { koto, bass, beat, battle };

export function makeLayer(layer: Layer): Samples {
  return MAKE[layer]();
}

/** O volume de cada camada para uma tensão de 0 (calma) a 1 (guerra). */
export function layerLevels(tension: number): Record<Layer, number> {
  const t = Math.min(1, Math.max(0, tension));
  const ramp = (from: number, to: number): number =>
    Math.min(1, Math.max(0, (t - from) / (to - from)));
  return {
    koto: 0.85 - 0.3 * ramp(0.5, 1),
    bass: 0.7 + 0.2 * ramp(0.1, 0.6),
    beat: 0.75 * ramp(0.08, 0.4),
    battle: 0.8 * ramp(0.4, 0.95),
  };
}
