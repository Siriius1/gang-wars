// Desenha um quadro. Só lê o estado do jogo; não muda nada.
// Ordem: fundo, plataforma, bases e bonecos (de cima para baixo da tela, para
// quem está mais embaixo aparecer na frente), efeitos, barras de vida e, por
// fim, o painel e o minimapa, que não seguem a câmera.

import { GANG_IDS } from "../sim/config";
import type { Octagon } from "../sim/map";
import type { Base, GangId, Unit, World } from "../sim/types";
import { PUNCH_STEPS, type Animations } from "./animation";
import { visibleBounds, type Camera, type View } from "./camera";
import { progress, type Effects } from "./effects";
import type { Strings } from "./i18n";
import { minimapRect } from "./minimap";
import { GANG_STYLE, OUTLINE, healthColor } from "./palette";
import { createFloorPattern, drawBase, drawRubble, drawUnit } from "./sprites";

export type Frame = {
  world: World;
  camera: Camera;
  view: View;
  dpr: number;
  alpha: number;
  animations: Animations;
  effects: Effects;
  player: GangId;
  text: Strings;
  showHint: boolean;
};

/** Abaixo deste zoom, os bonecos viram bolinhas (mais leve e mais legível). */
const DETAIL_ZOOM = 0.45;
const FONT = "600 13px system-ui, sans-serif";

export function createRenderer(ctx: CanvasRenderingContext2D) {
  const floor = createFloorPattern(ctx);

  return function draw(frame: Frame): void {
    const { world, camera, view, dpr } = frame;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackdrop(ctx, view);

    ctx.save();
    ctx.translate(view.width / 2, view.height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    drawPlatform(ctx, world, floor);
    drawActors(ctx, frame);
    drawEffects(ctx, frame);
    drawHealthBars(ctx, frame);
    ctx.restore();

    drawHud(ctx, frame);
    drawMinimap(ctx, frame);
    if (frame.showHint) drawHint(ctx, frame);
    if (world.finished) drawWinner(ctx, frame);
  };
}

// ----------------------------------------------------------- cenário

function drawBackdrop(ctx: CanvasRenderingContext2D, view: View): void {
  const g = ctx.createRadialGradient(
    view.width / 2,
    view.height / 2,
    0,
    view.width / 2,
    view.height / 2,
    Math.max(view.width, view.height) * 0.75,
  );
  g.addColorStop(0, "#1c1f27");
  g.addColorStop(1, "#0b0c10");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.width, view.height);
}

function octagonPath(map: Octagon, inset = 0): Path2D {
  const c = map.center;
  const h = map.half - inset;
  const d = map.diagonal - inset * Math.SQRT2;
  const k = d - h; // onde o corte do canto encontra a borda reta
  const points: [number, number][] = [
    [-k, -h],
    [k, -h],
    [h, -k],
    [h, k],
    [k, h],
    [-k, h],
    [-h, k],
    [-h, -k],
  ];
  const path = new Path2D();
  points.forEach(([x, y], i) => {
    if (i === 0) path.moveTo(c + x, c + y);
    else path.lineTo(c + x, c + y);
  });
  path.closePath();
  return path;
}

function drawPlatform(
  ctx: CanvasRenderingContext2D,
  world: World,
  floor: CanvasPattern | null,
): void {
  const { map } = world;
  const top = octagonPath(map);

  // Espessura da plataforma: a mesma forma, mais escura, um pouco abaixo.
  ctx.save();
  ctx.translate(0, 70);
  ctx.fillStyle = "#1a1c21";
  ctx.fill(top);
  ctx.restore();
  ctx.save();
  ctx.translate(0, 26);
  ctx.fillStyle = "#2a2d34";
  ctx.fill(top);
  ctx.restore();

  ctx.fillStyle = floor ?? "#3d414a";
  ctx.fill(top);

  // Território de cada gangue: uma mancha da cor dela em volta da base.
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    const g = ctx.createRadialGradient(base.x, base.y, 60, base.x, base.y, 520);
    g.addColorStop(0, hexAlpha(GANG_STYLE[gang].main, 0.22));
    g.addColorStop(1, hexAlpha(GANG_STYLE[gang].main, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(base.x, base.y, 520, 0, Math.PI * 2);
    ctx.fill();
  }

  // Marcas de arena: círculo central e faixa amarela perto da borda.
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(map.center, map.center, 520, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(map.center, map.center, 70, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255,210,63,0.35)";
  ctx.lineWidth = 8;
  ctx.setLineDash([60, 40]);
  ctx.stroke(octagonPath(map, 50));
  ctx.setLineDash([]);

  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 4;
  ctx.stroke(top);
}

// ------------------------------------------------------- bases e bonecos

type Drawable =
  | { kind: "base"; y: number; base: Base }
  | { kind: "unit"; y: number; x: number; unit: Unit };

function drawActors(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { world, camera, view, alpha, animations } = frame;
  const bounds = visibleBounds(camera, view);
  const margin = world.config.base.size;
  const visible = (x: number, y: number): boolean =>
    x > bounds.left - margin &&
    x < bounds.right + margin &&
    y > bounds.top - margin &&
    y < bounds.bottom + margin;

  const items: Drawable[] = [];
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    if (visible(base.x, base.y)) items.push({ kind: "base", y: base.y, base });
  }
  for (const unit of world.units.values()) {
    const p = animations.positionOf(unit.id, unit, alpha);
    if (visible(p.x, p.y)) items.push({ kind: "unit", x: p.x, y: p.y, unit });
  }
  items.sort((a, b) => a.y - b.y);

  const detailed = camera.zoom >= DETAIL_ZOOM;
  const now = world.tick + alpha;
  const size = world.config.base.size;
  for (const item of items) {
    if (item.kind === "base") {
      const { base } = item;
      if (base.destroyed) drawRubble(ctx, base.x, base.y, size, base.gang);
      else
        drawBase(
          ctx,
          base.x,
          base.y,
          size,
          base.gang,
          animations.archers.get(base.gang) ?? Math.PI / 2,
          1 - base.hp / base.maxHp,
        );
      continue;
    }
    const look = animations.units.get(item.unit.id);
    const sincePunch = look ? now - look.punchTick : Infinity;
    drawUnit(
      ctx,
      item.x,
      item.y,
      item.unit.gang,
      {
        facing: look?.facing ?? 0,
        walked: look?.walked ?? 0,
        moving: look?.moving ?? false,
        punch:
          sincePunch < PUNCH_STEPS
            ? Math.sin((sincePunch / PUNCH_STEPS) * Math.PI)
            : 0,
      },
      detailed,
      camera.zoom,
    );
  }
}

// ------------------------------------------------------------ efeitos

function drawEffects(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { world, alpha } = frame;
  for (const effect of frame.effects.list) {
    const p = progress(effect, world.tick, alpha);
    switch (effect.kind) {
      case "arrow": {
        // A flecha sobe e desce num arco até o alvo.
        const x = effect.from.x + (effect.to.x - effect.from.x) * p;
        const lift = Math.sin(p * Math.PI) * 40;
        const y = effect.from.y + (effect.to.y - effect.from.y) * p - lift;
        const angle =
          Math.atan2(effect.to.y - effect.from.y, effect.to.x - effect.from.x) -
          Math.cos(p * Math.PI) * 0.35;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.strokeStyle = "#c9a36b";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        ctx.fillStyle = "#e9edf2";
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(4, -2.6);
        ctx.lineTo(4, 2.6);
        ctx.fill();
        ctx.restore();
        break;
      }
      case "hit": {
        const r = 4 + p * 9;
        ctx.strokeStyle = `rgba(255,240,180,${1 - p})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.3;
          ctx.moveTo(
            effect.at.x + Math.cos(a) * r * 0.4,
            effect.at.y + Math.sin(a) * r * 0.4,
          );
          ctx.lineTo(
            effect.at.x + Math.cos(a) * r,
            effect.at.y + Math.sin(a) * r,
          );
        }
        ctx.stroke();
        break;
      }
      case "death": {
        // O boneco tomba para o lado e some.
        const style = GANG_STYLE[effect.gang];
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.translate(effect.at.x, effect.at.y);
        ctx.rotate(Math.cos(effect.facing) >= 0 ? -Math.PI / 2 : Math.PI / 2);
        ctx.fillStyle = style.main;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6, 6.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f0c49b";
        ctx.beginPath();
        ctx.arc(0, -9, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        break;
      }
      case "collapse": {
        const r = 60 + p * 260;
        ctx.fillStyle = `rgba(160,160,165,${0.45 * (1 - p)})`;
        ctx.beginPath();
        ctx.arc(effect.at.x, effect.at.y, r, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
  }
}

// ------------------------------------------------------- barras de vida

function drawHealthBars(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { world, camera, alpha, animations } = frame;
  // A barra mantém um tamanho legível mesmo com pouco zoom.
  const scale = Math.max(1, 0.6 / camera.zoom);
  for (const unit of world.units.values()) {
    if (unit.hp >= unit.maxHp) continue;
    const p = animations.positionOf(unit.id, unit, alpha);
    bar(
      ctx,
      p.x,
      p.y - 19 * Math.min(scale, 1.6),
      18 * scale,
      3 * scale,
      unit.hp / unit.maxHp,
    );
  }
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    if (base.destroyed) continue;
    const half = world.config.base.size / 2;
    bar(
      ctx,
      base.x,
      base.y - half - 18 * scale,
      world.config.base.size * Math.min(scale, 2),
      9 * scale,
      base.hp / base.maxHp,
    );
  }
}

function bar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  ratio: number,
): void {
  ctx.fillStyle = "rgba(10,11,14,0.8)";
  ctx.fillRect(x - width / 2 - 1, y - 1, width + 2, height + 2);
  ctx.fillStyle = healthColor(ratio);
  ctx.fillRect(x - width / 2, y, width * Math.max(0, ratio), height);
}

// ------------------------------------------------------ painel e textos

function drawHud(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { world, player, text } = frame;
  const counts = new Map<GangId, number>();
  for (const unit of world.units.values()) {
    counts.set(unit.gang, (counts.get(unit.gang) ?? 0) + 1);
  }

  const x = 16;
  const rowHeight = 34;
  const width = 250;
  ctx.fillStyle = "rgba(14,15,19,0.82)";
  ctx.beginPath();
  ctx.roundRect(x, 16, width, 16 + rowHeight * GANG_IDS.length, 10);
  ctx.fill();

  ctx.font = FONT;
  ctx.textBaseline = "middle";
  GANG_IDS.forEach((gang, i) => {
    const y = 16 + 8 + i * rowHeight + rowHeight / 2;
    const style = GANG_STYLE[gang];
    const base = world.bases[gang];
    const out = world.eliminated.includes(gang);
    ctx.globalAlpha = out ? 0.4 : 1;

    ctx.fillStyle = style.main;
    ctx.beginPath();
    ctx.arc(x + 18, y, 7, 0, Math.PI * 2);
    ctx.fill();
    if (gang === player) {
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.fillStyle = "#eceef2";
    ctx.textAlign = "left";
    const name = text.gangs[gang] + (gang === player ? ` (${text.you})` : "");
    ctx.fillText(name, x + 32, y - 7);
    ctx.fillStyle = "#a4aab5";
    ctx.fillText(
      out
        ? text.eliminated
        : `${counts.get(gang) ?? 0} ${text.units}` +
            (base.destroyed ? ` · ${text.destroyed}` : ""),
      x + 32,
      y + 8,
    );

    if (!base.destroyed) {
      const bw = 64;
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      ctx.fillRect(x + width - bw - 14, y - 3, bw, 6);
      ctx.fillStyle = healthColor(base.hp / base.maxHp);
      ctx.fillRect(x + width - bw - 14, y - 3, (bw * base.hp) / base.maxHp, 6);
    }
    ctx.globalAlpha = 1;
  });
}

function drawMinimap(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { world, camera, view } = frame;
  const rect = minimapRect(view);
  const k = rect.size / world.map.size;

  ctx.fillStyle = "rgba(14,15,19,0.85)";
  ctx.beginPath();
  ctx.roundRect(rect.x - 8, rect.y - 8, rect.size + 16, rect.size + 16, 10);
  ctx.fill();

  ctx.save();
  // Recorta no quadro do minimapa: com pouco zoom, o retângulo da câmera é
  // maior que o mapa e vazaria para fora.
  ctx.beginPath();
  ctx.rect(rect.x - 4, rect.y - 4, rect.size + 8, rect.size + 8);
  ctx.clip();
  ctx.translate(rect.x, rect.y);
  ctx.scale(k, k);
  ctx.fillStyle = "#3d414a";
  ctx.fill(octagonPath(world.map));

  // Bonecos agrupados por gangue: uma troca de cor por gangue, não por boneco.
  const dot = 2.2 / k;
  for (const gang of GANG_IDS) {
    ctx.fillStyle = GANG_STYLE[gang].light;
    for (const unit of world.units.values()) {
      if (unit.gang === gang)
        ctx.fillRect(unit.x - dot / 2, unit.y - dot / 2, dot, dot);
    }
  }
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    const s = 9 / k;
    ctx.fillStyle = base.destroyed ? "#55585f" : GANG_STYLE[gang].main;
    ctx.fillRect(base.x - s / 2, base.y - s / 2, s, s);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5 / k;
    ctx.strokeRect(base.x - s / 2, base.y - s / 2, s, s);
  }

  const b = visibleBounds(camera, view);
  ctx.strokeStyle = "#ffd23f";
  ctx.lineWidth = 1.5 / k;
  ctx.strokeRect(b.left, b.top, b.right - b.left, b.bottom - b.top);
  ctx.restore();
}

function drawHint(ctx: CanvasRenderingContext2D, frame: Frame): void {
  ctx.font = FONT;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(236,238,242,0.75)";
  ctx.fillText(frame.text.hint, 16, frame.view.height - 16);
}

function drawWinner(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { world, view, text } = frame;
  ctx.fillStyle = "rgba(8,9,12,0.6)";
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 44px system-ui, sans-serif";
  ctx.fillStyle = world.winner ? GANG_STYLE[world.winner].main : "#eceef2";
  ctx.fillText(
    world.winner ? text.wins(text.gangs[world.winner]) : text.draw,
    view.width / 2,
    view.height / 2,
  );
}

/** #rrggbb com transparência. */
function hexAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
