import { GANG_IDS } from "../sim/config";
import type { GangId, Vec, World } from "../sim/types";
import { CLEAR, inBlackout, sightOf, type Sight } from "../sim/vision";
import { visibleBounds, type Camera, type View } from "./camera";

// A escuridão do modo às escuras: um véu quase preto por cima da cidade, com
// um clarão em volta de cada boneco e base de quem está olhando. O véu é
// pintado pequeno e esticado: borrado é justamente como ele deve ficar.

/** Quem empresta os olhos: a gangue do jogador, ou todas para quem assiste. */
export function watching(
  world: World,
  player: GangId | null,
): readonly GangId[] {
  if (player === null || world.eliminated.includes(player) || world.finished)
    return GANG_IDS;
  return [player];
}

/** O que a tela pode mostrar neste quadro. null: tudo (modo normal). */
export function screenSight(world: World, player: GangId | null): Sight | null {
  if (!inBlackout(world)) return null;
  return sightOf(world, watching(world, player));
}

/**
 * Dá para ver algum pedaço da base? Ela é maior que a visão de um boneco: quem
 * a soca pela quina não enxerga o centro dela, mas enxerga a base.
 */
export function baseInSight(
  sight: Sight | null,
  base: Vec,
  size: number,
): boolean {
  if (!sight) return true;
  const half = size / 2;
  for (const dx of [0, -half, half])
    for (const dy of [0, -half, half])
      if (sight({ x: base.x + dx, y: base.y + dy }) > 0) return true;
  return false;
}

/** Tamanho do véu em relação à tela. */
const SHRINK = 4;
const VEIL = "#04050d";
/** O quanto o véu cobre: sobra só um vulto da cidade. */
const DENSITY = 0.955;

let veil: HTMLCanvasElement | null = null;
let lamp: HTMLCanvasElement | null = null;

/** O furo de luz: cheio até onde se vê tudo, sumindo até a borda. */
function lampSprite(): HTMLCanvasElement {
  if (lamp) return lamp;
  lamp = document.createElement("canvas");
  lamp.width = lamp.height = 256;
  const c = lamp.getContext("2d");
  if (c) {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "#000");
    g.addColorStop(CLEAR * 0.72, "rgba(0,0,0,0.96)");
    g.addColorStop(CLEAR, "rgba(0,0,0,0.72)");
    g.addColorStop(0.88, "rgba(0,0,0,0.26)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  }
  return lamp;
}

/** Desenha o véu na tela inteira (sem a transformação da câmera). */
export function drawDarkness(
  ctx: CanvasRenderingContext2D,
  world: World,
  player: GangId | null,
  camera: Camera,
  view: View,
  positionOf: (
    id: number,
    unit: { x: number; y: number },
  ) => {
    x: number;
    y: number;
  },
): void {
  const w = Math.ceil(view.width / SHRINK);
  const h = Math.ceil(view.height / SHRINK);
  veil ??= document.createElement("canvas");
  if (veil.width !== w || veil.height !== h) {
    veil.width = w;
    veil.height = h;
  }
  const c = veil.getContext("2d");
  if (!c) return;
  c.globalCompositeOperation = "source-over";
  c.fillStyle = VEIL;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "destination-out";

  const bounds = visibleBounds(camera, view);
  const k = camera.zoom / SHRINK;
  const { unit: range, base: baseRange } = world.config.vision;
  const sprite = lampSprite();
  const light = (x: number, y: number, r: number): void => {
    if (
      x < bounds.left - r ||
      x > bounds.right + r ||
      y < bounds.top - r ||
      y > bounds.bottom + r
    )
      return;
    c.drawImage(
      sprite,
      (x - r - bounds.left) * k,
      (y - r - bounds.top) * k,
      2 * r * k,
      2 * r * k,
    );
  };
  const gangs = watching(world, player);
  for (const gang of gangs) {
    const base = world.bases[gang];
    if (!base.destroyed) light(base.x, base.y, baseRange);
  }
  // Numa multidão, um clarão por pedaço de rua basta: o resto cairia em cima.
  const lit = new Set<number>();
  for (const unit of world.units.values()) {
    if (!gangs.includes(unit.gang)) continue;
    const spot =
      Math.floor(unit.y / SPACING) * 4096 + Math.floor(unit.x / SPACING);
    if (lit.has(spot)) continue;
    lit.add(spot);
    const p = positionOf(unit.id, unit);
    light(p.x, p.y, range);
  }

  ctx.save();
  ctx.globalAlpha = DENSITY;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(veil, 0, 0, w * SHRINK, h * SHRINK);
  ctx.restore();
}

/** Lado do pedaço de rua que divide o mesmo clarão, em pixels do mundo. */
const SPACING = 26;
