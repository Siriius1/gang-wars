// O cenário fala mais baixo que os bonecos: menos cor, menos contraste e um
// pouco mais escuro. Bonecos, bases e fliperama ficam com a cor cheia, e é
// essa diferença que diz ao olho para onde ir no meio da briga.
//
// É aplicado na arte que já fica guardada (os pedaços do chão e as peças dos
// enfeites), uma vez só. Na hora de desenhar o quadro, não custa nada.

/** Quanto tirar da cor e quanto cobrir com a penumbra, de 0 a 1. */
export type Calm = { fade: number; veil: number };

/** Ruas, calçadas, praças e parques. */
export const CALM_GROUND: Calm = { fade: 0.35, veil: 0.16 };
/** Prédios: são o que mais tem detalhe, e ninguém pisa neles. */
export const CALM_BUILDING: Calm = { fade: 0.08, veil: 0.27 };
/** Árvores, postes, bancos e o resto dos enfeites de pé. */
export const CALM_PROP: Calm = { fade: 0.42, veil: 0.26 };

/** Azul-acinzentado escuro: puxa tudo para o mesmo tom, sem virar preto. */
const VEIL = "38,43,60";

/** Acalma o que já está pintado dentro do caminho. */
export function calmArea(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  { fade, veil }: Calm,
): void {
  ctx.save();
  // Cinza no modo "saturation" tira a cor e mantém a luz.
  ctx.globalCompositeOperation = "saturation";
  ctx.fillStyle = `rgba(128,128,128,${fade})`;
  ctx.fill(path, "evenodd");
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = `rgba(${VEIL},${veil})`;
  ctx.fill(path, "evenodd");
  ctx.restore();
}

/** Acalma uma peça recortada, sem pintar o transparente em volta dela. */
export function calmPiece(canvas: HTMLCanvasElement, calm: Calm): void {
  const ctx = canvas.getContext("2d");
  const shape = document.createElement("canvas");
  shape.width = canvas.width;
  shape.height = canvas.height;
  const mask = shape.getContext("2d");
  if (!ctx || !mask) return;
  mask.drawImage(canvas, 0, 0);
  const whole = new Path2D();
  whole.rect(0, 0, canvas.width, canvas.height);
  calmArea(ctx, whole, calm);
  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(shape, 0, 0);
  ctx.restore();
}
