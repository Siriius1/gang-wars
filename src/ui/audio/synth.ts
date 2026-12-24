// Os efeitos sonoros, calculados amostra por amostra: nenhum arquivo de áudio.
// Assim o som é todo do jogo, não pesa no carregamento, e os testes conferem
// volume e duração sem precisar de alto-falante. Só contas aqui, sem navegador.

export const RATE = 32000;

export type Samples = Float32Array<ArrayBuffer>;

/** Ruído com semente: o mesmo som sai igual em toda partida. */
export function noise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 0xffffffff) * 2 - 1;
  };
}

/** Passa-baixa simples de um polo: deixa só o que está abaixo de `hz`. */
export function lowpass(): (x: number, hz: number) => number {
  let y = 0;
  return (x, hz) => (y += (x - y) * (1 - Math.exp((-2 * Math.PI * hz) / RATE)));
}

/** Satura de leve, como um amplificador: encorpa sem estourar. */
const warm = (x: number): number => Math.tanh(x);

export function render(
  seconds: number,
  sample: (t: number, i: number) => number,
): Samples {
  const out = new Float32Array(Math.round(seconds * RATE));
  const fade = Math.min(out.length, Math.round(0.008 * RATE));
  const start = 0.001 * RATE;
  for (let i = 0; i < out.length; i++) {
    // O começo e o fim passam pelo zero: um corte seco daria um estalo.
    const end = Math.min(1, (out.length - 1 - i) / fade);
    out[i] = sample(i / RATE, i) * end * Math.min(1, i / start);
  }
  return out;
}

/** Nota que decai, com a frequência podendo escorregar de `from` para `to`. */
function drop(from: number, to: number, speed: number): (t: number) => number {
  let phase = 0;
  return (t) => {
    const hz = to + (from - to) * Math.exp(-t * speed);
    phase += (2 * Math.PI * hz) / RATE;
    return Math.sin(phase);
  };
}

/**
 * Soco: a pancada grave (que cai de tom) e o estalo da pele ou do metal.
 * level é o nível da arma: com soco inglês entra um tinido.
 */
export function punch(variant: number, level: number): Samples {
  const hiss = noise(101 + variant * 17);
  const top = lowpass();
  const low = lowpass();
  const pitch = 1 + (variant - 1.5) * 0.09;
  const body = drop(170 * pitch, 58 * pitch, 42);
  return render(0.2, (t) => {
    const n = hiss();
    const snap = (top(n, 3200 + variant * 300) - low(n, 420)) * 1.5;
    const metal =
      level >= 2
        ? (Math.sin(2 * Math.PI * 2130 * pitch * t) +
            0.6 * Math.sin(2 * Math.PI * 3370 * pitch * t)) *
          Math.exp(-t * 48) *
          0.12
        : 0;
    return (
      warm(
        body(t) * Math.exp(-t * 26) * 1.15 + snap * Math.exp(-t * 62) + metal,
      ) * 0.8
    );
  });
}

/** Nocaute: um soco bem mais fundo e, depois, o corpo batendo no chão. */
export function knockout(variant: number): Samples {
  const hiss = noise(301 + variant * 29);
  const top = lowpass();
  const dull = lowpass();
  const body = drop(135, 40, 24);
  const floor = drop(85, 46, 30);
  return render(0.72, (t) => {
    const n = hiss();
    const blow =
      body(t) * Math.exp(-t * 11) * 1.4 + top(n, 2600) * Math.exp(-t * 34);
    const u = t - 0.42;
    const land =
      u > 0
        ? (floor(u) * 0.8 + dull(n, 700) * 1.2) * Math.exp(-u * 22)
        : dull(n, 700) * 0;
    return warm(blow + land) * 0.85;
  });
}

/** Flecha: a corda solta e o vento passando. */
export function arrow(): Samples {
  const hiss = noise(77);
  const high = lowpass();
  const low = lowpass();
  return render(0.3, (t) => {
    const string =
      Math.sin(2 * Math.PI * (190 + 30 * Math.exp(-t * 40)) * t) *
      Math.exp(-t * 38);
    const n = hiss();
    const wind = high(n, 5200 - 9000 * t) - low(n, 1400);
    const swell = Math.sin(Math.min(1, t / 0.26) * Math.PI);
    return string * 0.5 + wind * swell * 0.42;
  });
}

/** Moeda: duas notas de sino, a segunda mais aguda. */
export function coin(variant = 0): Samples {
  const shift = 2 ** (variant / 12);
  const bell = (t: number, hz: number, decay: number): number =>
    t < 0
      ? 0
      : (Math.sin(2 * Math.PI * hz * t) +
          0.35 * Math.sin(2 * Math.PI * hz * 2.76 * t) * Math.exp(-t * 20)) *
        Math.exp(-t * decay) *
        Math.min(1, t * 400);
  return render(
    0.42,
    (t) =>
      (bell(t, 1174.7 * shift, 26) + bell(t - 0.07, 1760 * shift, 11)) * 0.4,
  );
}

/** Prêmio por derrubar uma base: uma chuva de moedas subindo. */
export function jackpot(): Samples {
  const out = new Float32Array(Math.round(1.5 * RATE));
  [0, 2, 4, 7, 9, 12, 14, 16].forEach((step, i) =>
    add(out, coin(step - 5), i * 0.095, 0.55),
  );
  return out;
}

/** Base caindo: estouro, pedras rolando e um ronco que vai embora. */
export function collapse(): Samples {
  const hiss = noise(911);
  const rumble = lowpass();
  const rumble2 = lowpass();
  const grit = lowpass();
  const boom = drop(95, 28, 7);
  let rock = 0;
  return render(2.9, (t) => {
    const n = hiss();
    const deep = rumble2(rumble(n, 190), 190) * 6.5 * Math.exp(-t * 1.25);
    // De vez em quando uma pedra bate: um estalo que some rápido.
    if (Math.abs(n) > 0.9996 - 0.0012 * Math.exp(-t * 1.5)) rock = 1;
    rock *= 0.9988;
    const stones = grit(n, 1500) * rock * Math.exp(-t * 0.9) * 1.3;
    const blast = boom(t) * Math.exp(-t * 3) * 1.4;
    return warm(blast + deep + stones) * 0.88;
  });
}

/** Conquista: quatro cordas subindo, a última soando por mais tempo. */
export function trophy(): Samples {
  const out = new Float32Array(Math.round(1.7 * RATE));
  [587, 740, 880, 1175].forEach((hz, i) =>
    add(out, pluck(hz, i === 3 ? 1.25 : 0.7), i * 0.11, i === 3 ? 0.6 : 0.42),
  );
  return limit(out, 0.85);
}

/**
 * O fliperama mudou de dono: bips de máquina antiga. Subindo, é seu;
 * descendo, você perdeu.
 */
export function arcade(mine: boolean): Samples {
  const notes = [523, 659, 784, 1047, 1319];
  if (!mine) notes.reverse();
  const out = new Float32Array(Math.round(0.75 * RATE));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const n = Math.min(notes.length - 1, Math.floor(t / 0.075));
    phase += notes[n]! / RATE;
    // Quase uma onda quadrada, com as quinas arredondadas para não arranhar.
    const wave = Math.tanh(3 * Math.sin(2 * Math.PI * phase));
    const held = t - n * 0.075;
    const fade = n === notes.length - 1 ? Math.exp(-held * 13) : 1;
    out[i] = wave * fade * Math.min(1, t * 400) * 0.35;
  }
  return limit(out, 0.6);
}

/** Segundos do laço da chuva. */
export const RAIN_SECONDS = 4;

/** Chuva no asfalto, em laço: um chiado macio com pingos soltos por cima. */
export function rain(): Samples {
  const hiss = noise(4021);
  const soft = lowpass();
  const deep = lowpass();
  const tail = 0.5;
  let drop = 0;
  const raw = new Float32Array(Math.round((RAIN_SECONDS + tail) * RATE));
  for (let i = 0; i < raw.length; i++) {
    const n = hiss();
    if (n > 0.9994) drop = 1;
    drop *= 0.996;
    // O chiado sem o grave: sobra o meio, que é onde a chuva mora.
    const body = soft(n, 3600) - deep(n, 500);
    raw[i] = body * 0.34 + n * drop * 0.1;
  }
  // O fim se mistura com o começo, para a emenda não aparecer.
  const out = new Float32Array(Math.round(RAIN_SECONDS * RATE));
  const blend = raw.length - out.length;
  for (let i = 0; i < out.length; i++) {
    const u = i / blend;
    out[i] =
      u < 1
        ? raw[i]! * Math.sqrt(u) + raw[out.length + i]! * Math.sqrt(1 - u)
        : raw[i]!;
  }
  return limit(out, 0.8);
}

/** Trovão ao longe: um ronco grave que rola e some. */
export function thunder(): Samples {
  const hiss = noise(77);
  const low = lowpass();
  const lower = lowpass();
  return render(3.6, (t) => {
    const roll =
      0.55 +
      0.45 * Math.sin(t * 5.3) * Math.sin(t * 2.1 + 1) +
      0.3 * Math.sin(t * 11);
    const n = lower(low(hiss(), 130), 130) * 9;
    return warm(n * roll * Math.min(1, t * 7) * Math.exp(-t * 0.95)) * 0.8;
  });
}

/** Tambor de taiko: o couro grande e a madeira da borda. */
export function taiko(hz = 74, length = 0.9): Samples {
  const hiss = noise(Math.round(hz * 13));
  const skin = lowpass();
  const body = drop(hz * 1.7, hz, 22);
  return render(length, (t) => {
    const slap = skin(hiss(), 900) * Math.exp(-t * 55) * 1.6;
    return warm(body(t) * Math.exp((-t * 5.5) / length) * 1.2 + slap) * 0.85;
  });
}

/** Alarme de base atacada: dois toques graves de taiko. */
export function alarm(): Samples {
  const out = new Float32Array(Math.round(1.1 * RATE));
  add(out, taiko(92, 0.7), 0, 0.8);
  add(out, taiko(92, 0.7), 0.21, 0.95);
  return out;
}

/**
 * Corda dedilhada (Karplus-Strong): um ruído curto preso num laço, que vai
 * amaciando a cada volta. É o som de koto da música e dos avisos.
 */
export function pluck(hz: number, seconds: number, seed = 5): Samples {
  const size = Math.max(2, Math.round(RATE / hz));
  const ring = new Float32Array(size);
  const hiss = noise(seed + Math.round(hz));
  const soft = lowpass();
  for (let i = 0; i < size; i++) ring[i] = soft(hiss(), 5200) * 1.4;
  let i = 0;
  return render(seconds, (t) => {
    const here = ring[i]!;
    const next = ring[(i + 1) % size]!;
    ring[i] = (here * 0.52 + next * 0.48) * 0.9975;
    i = (i + 1) % size;
    return here * Math.exp((-t * 2.2) / seconds);
  });
}

/** Clique de botão e de seleção: uma cordinha curta. */
export const tick = (hz: number): Samples =>
  render(0.07, (t) => Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * 70) * 0.5);

/**
 * Ordem dada: um toque seco e grave, sem melodia. Ouvido centenas de vezes
 * por partida, qualquer desenho de notas cansa. Atacar é um pouco mais grave.
 */
export function order(attack: boolean): Samples {
  const body = attack ? drop(300, 150, 60) : drop(380, 210, 60);
  return render(0.09, (t) => body(t) * Math.exp(-t * 55) * 0.5);
}

/** Compra na loja: moeda e um brilho que sobe. */
export function buy(): Samples {
  const out = new Float32Array(Math.round(0.9 * RATE));
  add(out, coin(0), 0, 0.7);
  [587.3, 784, 880, 1174.7].forEach((hz, i) =>
    add(out, pluck(hz, 0.5), 0.09 + i * 0.06, 0.5),
  );
  return out;
}

/** Fim da partida. Vitória sobe e abre; derrota desce e fecha. */
export function fanfare(win: boolean): Samples {
  const out = new Float32Array(Math.round(3.6 * RATE));
  const notes = win
    ? [293.7, 392, 440, 587.3, 784, 880, 1174.7]
    : [440, 392, 311.1, 293.7, 233.1, 220, 146.8];
  notes.forEach((hz, i) =>
    add(out, pluck(hz, 1.6), i * (win ? 0.13 : 0.24), 0.6),
  );
  const last = win ? 0.95 : 1.7;
  for (const hz of win ? [293.7, 440, 587.3] : [146.8, 220, 293.7])
    add(out, pluck(hz, 1.8), last, 0.5);
  add(out, taiko(70, 1.2), 0, 0.7);
  add(out, taiko(62, 1.6), last, 0.9);
  return limit(out, 0.85);
}

// ------------------------------------------------------------ montagem

/** Soma um som em cima de outro, a partir de um instante. */
export function add(
  into: Samples,
  sound: Samples,
  at: number,
  gain: number,
): void {
  const start = Math.round(at * RATE);
  const n = Math.min(sound.length, into.length - start);
  for (let i = 0; i < n; i++) into[start + i]! += sound[i]! * gain;
}

/** Baixa o som inteiro se o pico passar do limite. */
export function limit(sound: Samples, peak: number): Samples {
  let top = 0;
  for (const v of sound) top = Math.max(top, Math.abs(v));
  if (top > peak)
    for (let i = 0; i < sound.length; i++) sound[i]! *= peak / top;
  return sound;
}
