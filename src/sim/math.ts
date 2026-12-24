// Contas que dão o mesmo resultado, até o último bit, em qualquer navegador.
//
// O padrão do JavaScript só garante isso para + − × ÷ e, na prática, para a
// raiz quadrada. Math.hypot e Math.pow podem diferir na última casa de um
// navegador para outro. Sozinho ninguém nota; no multiplayer, cada lado roda
// a própria simulação, e essa casa cresce até as duas partidas não serem mais
// a mesma. Por isso o ESLint barra as versões do Math no motor.

/** O comprimento do vetor (x, y). */
export function hypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

const LN2 = 0.6931471805599453;

/** Logaritmo natural de x > 0, pela série do arco-tangente hiperbólico. */
function ln(x: number): number {
  // Tira as potências de 2: a série converge rápido perto de 1.
  let power = 0;
  while (x > 1.5) {
    x /= 2;
    power++;
  }
  while (x < 0.75) {
    x *= 2;
    power--;
  }
  const u = (x - 1) / (x + 1);
  let term = u;
  let sum = 0;
  for (let n = 1; n < 40; n += 2) {
    sum += term / n;
    term *= u * u;
  }
  return 2 * sum + power * LN2;
}

/** base elevado a exponent, para base >= 0 finita. */
export function pow(base: number, exponent: number): number {
  if (exponent === 0) return 1;
  if (!(base > 0) || !Number.isFinite(base)) return base === 0 ? 0 : NaN;
  const x = exponent * ln(base);
  const power = Math.round(x / LN2);
  const rest = x - power * LN2;
  let term = 1;
  let sum = 1;
  for (let n = 1; n < 20; n++) {
    term *= rest / n;
    sum += term;
  }
  for (let i = 0; i < Math.abs(power); i++) sum = power > 0 ? sum * 2 : sum / 2;
  return sum;
}
