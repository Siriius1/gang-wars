// Desenha um quadro. Só lê o estado do jogo; não muda nada.
// Ordem: fundo, plataforma, bases e bonecos (de cima para baixo da tela, para
// quem está mais embaixo aparecer na frente), efeitos, barras de vida e, por
// fim, o painel e o minimapa, que não seguem a câmera. Vitória, derrota e
// menus ficam no menu.ts, em HTML por cima do canvas.

import { GANG_IDS } from "../sim/config";
import type { Base, GangId, Unit, Vec, World } from "../sim/types";
import {
  EXIT_DELAY,
  EXIT_SPEED,
  PUNCH_STEPS,
  type Animations,
} from "./animation";
import { visibleBounds, type Camera, type View } from "./camera";
import { progress, type Effects } from "./effects";
import { STEPS_PER_SECOND } from "../sim/world";
import { formatTime, type Strings } from "./i18n";
import { logoImage } from "./emblems";
import { minimapRect } from "./minimap";
import { GANG_STYLE, OUTLINE, healthColor } from "./palette";
import type { MarkerView } from "./selection";
import { doorCount, drawBase, exitPath } from "./baseArt";
import {
  createCityPainter,
  octagonPath,
  plazaAround,
  type CityPainter,
} from "./cityArt";
import { drawRubble, drawUnit } from "./sprites";

export type Frame = {
  world: World;
  camera: Camera;
  view: View;
  dpr: number;
  alpha: number;
  animations: Animations;
  effects: Effects;
  /** Gangue do jogador, ou null quando ele só assiste (?watch). */
  player: GangId | null;
  text: Strings;
  /** Painel, minimapa e contagem de seleção (o fundo do menu não mostra). */
  hud: boolean;
  /** Bonecos do jogador selecionados. */
  selected: ReadonlySet<number>;
  /** Retângulo de seleção sendo arrastado, no mundo. */
  box: { a: Vec; b: Vec } | null;
  markers: MarkerView[];
  showHint: boolean;
};

/** Abaixo deste zoom, os bonecos viram bolinhas (mais leve e mais legível). */
const DETAIL_ZOOM = 0.45;
const FONT = "600 13px system-ui, sans-serif";
/** Cor de tudo que é do jogador na interface: seleção, destaque no painel. */
const HIGHLIGHT = "#ffd23f";

export function createRenderer(ctx: CanvasRenderingContext2D) {
  // Um pintor por cidade: a partida nova traz outro World, mas o mesmo
  // traçado; trocar só quando a cidade muda mantém o cache do chão.
  let painter: CityPainter | null = null;
  let paintedCity: World["city"] | null = null;

  return function draw(frame: Frame): void {
    const { world, camera, view, dpr } = frame;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackdrop(ctx, view);

    ctx.save();
    ctx.translate(view.width / 2, view.height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    if (paintedCity !== world.city) {
      painter = createCityPainter(world.city, world.map);
      paintedCity = world.city;
    }
    const bounds = visibleBounds(camera, view);
    painter?.draw(ctx, bounds, camera.zoom, dpr);
    drawTerritory(ctx, world);
    painter?.drawLife(
      ctx,
      bounds,
      camera.zoom,
      (world.tick + frame.alpha) / STEPS_PER_SECOND,
    );
    drawSelectionRings(ctx, frame);
    drawActors(ctx, frame);
    drawEffects(ctx, frame);
    drawMarkers(ctx, frame);
    drawHealthBars(ctx, frame);
    if (frame.box) drawBox(ctx, frame.box, camera.zoom);
    ctx.restore();

    if (!frame.hud) return;
    drawHud(ctx, frame);
    drawClock(ctx, frame);
    drawSelectionCount(ctx, frame);
    drawMinimap(ctx, frame);
    if (frame.showHint) drawHint(ctx, frame);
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

/**
 * Território de cada gangue, pintado na praça da base: um brilho da cor dela,
 * uma borda tracejada de spray e o logo em estêncil no chão, mais a sombra do
 * lote. É o que faz a base parecer parte do bairro, e não um adesivo.
 */
function drawTerritory(ctx: CanvasRenderingContext2D, world: World): void {
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    const color = GANG_STYLE[gang].main;
    const plaza = plazaAround(world.city, base.x, base.y);
    const alive = !base.destroyed;

    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    const g = ctx.createRadialGradient(base.x, base.y, 80, base.x, base.y, 420);
    g.addColorStop(0, hexAlpha(color, alive ? 0.55 : 0.2));
    g.addColorStop(1, hexAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(base.x - 420, base.y - 420, 840, 840);
    ctx.restore();

    // Borda de spray, um pouco para dentro da praça.
    const inset = 22;
    ctx.strokeStyle = hexAlpha(color, alive ? 0.55 : 0.25);
    ctx.lineWidth = 7;
    ctx.setLineDash([34, 18]);
    ctx.strokeRect(
      plaza.left + inset,
      plaza.top + inset,
      plaza.right - plaza.left - 2 * inset,
      plaza.bottom - plaza.top - 2 * inset,
    );
    ctx.setLineDash([]);

    // Logo em estêncil nos dois cantos de cima da praça.
    const logo = logoImage(gang);
    if (logo) {
      ctx.globalAlpha = alive ? 0.3 : 0.12;
      const s = 64;
      for (const [x, y, angle] of [
        [plaza.left + inset + 46, plaza.top + inset + 46, -0.25],
        [plaza.right - inset - 46, plaza.top + inset + 46, 0.25],
      ] as const) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(logo, -s / 2, -s / 2, s, s);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    // Sombra do lote (a arte ocupa de y - 88 até y + 142), para a direita e
    // para baixo, como a dos prédios.
    if (alive) {
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.moveTo(base.x + 112, base.y - 80);
      ctx.lineTo(base.x + 132, base.y - 60);
      ctx.lineTo(base.x + 132, base.y + 156);
      ctx.lineTo(base.x - 100, base.y + 156);
      ctx.lineTo(base.x - 112, base.y + 140);
      ctx.lineTo(base.x + 112, base.y + 140);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// ------------------------------------------------------- bases e bonecos

type Drawable =
  | { kind: "base"; y: number; base: Base }
  | {
      kind: "unit";
      y: number;
      x: number;
      unit: Unit;
      /** Saindo pela porta: transparência e passo da caminhada. */
      exit: Exit | null;
    };

/** Boneco no meio da saída pela porta da base. */
type Exit = { alpha: number; facing: number; walked: number };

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
  const now = world.tick + alpha;
  for (const unit of world.units.values()) {
    let p = animations.positionOf(unit.id, unit, alpha);
    let exit: Exit | null = null;
    const spawn = animations.spawns.get(unit.id);
    if (spawn) {
      const age = now - spawn.tick;
      // Ainda esperando a porta abrir: não aparece.
      if (age < EXIT_DELAY) continue;
      const walked = (age - EXIT_DELAY) * EXIT_SPEED;
      const path = exitPath(
        unit.gang,
        world.bases[unit.gang],
        world.config.base.size,
        spawn.door,
        p,
      );
      const along = walkAlong(path, walked);
      if (along) {
        p = along.at;
        exit = {
          // Surge da sombra da porta nos primeiros passos.
          alpha: Math.min(1, walked / 14),
          facing: along.facing,
          walked,
        };
      }
    }
    if (visible(p.x, p.y))
      items.push({ kind: "unit", x: p.x, y: p.y, unit, exit });
  }
  items.sort((a, b) => a.y - b.y);

  const detailed = camera.zoom >= DETAIL_ZOOM;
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
          now / STEPS_PER_SECOND,
          Array.from({ length: doorCount(base.gang) }, (_, i) =>
            animations.doorOpenness(base.gang, i, now),
          ),
        );
      continue;
    }
    const look = animations.units.get(item.unit.id);
    const sincePunch = look ? now - look.punchTick : Infinity;
    const { exit } = item;
    if (exit) ctx.globalAlpha = exit.alpha;
    drawUnit(
      ctx,
      item.x,
      item.y,
      item.unit.gang,
      exit
        ? { facing: exit.facing, walked: exit.walked, moving: true, punch: 0 }
        : {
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
    ctx.globalAlpha = 1;
  }
}

/**
 * O ponto a `distance` do começo de um caminho de vários trechos, e para
 * onde ele aponta ali. null se o caminho já acabou.
 */
function walkAlong(
  path: readonly Vec[],
  distance: number,
): { at: Vec; facing: number } | null {
  let left = distance;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (!a || !b) break;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= length) {
      const t = length > 0 ? left / length : 1;
      return {
        at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        facing: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    left -= length;
  }
  return null;
}

// ----------------------------------------------------- seleção e ordens

/** Anel no chão, embaixo de cada boneco selecionado (desenhado antes deles). */
function drawSelectionRings(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { world, camera, alpha, animations, selected } = frame;
  if (selected.size === 0) return;
  const detailed = camera.zoom >= DETAIL_ZOOM;
  // De longe, o anel contorna a bolinha; de perto, fica nos pés.
  const r = detailed ? 13 : Math.max(9, 2.5 / camera.zoom) + 3 / camera.zoom;
  ctx.strokeStyle = HIGHLIGHT;
  ctx.lineWidth = Math.max(1.6, 1.6 / camera.zoom);
  ctx.beginPath();
  for (const id of selected) {
    const unit = world.units.get(id);
    if (!unit) continue;
    const p = animations.positionOf(id, unit, alpha);
    const y = detailed ? p.y + 7 : p.y;
    const ry = detailed ? r * 0.5 : r;
    ctx.moveTo(p.x + r, y);
    ctx.ellipse(p.x, y, r, ry, 0, 0, Math.PI * 2);
  }
  ctx.stroke();
}

function drawMarkers(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const zoom = frame.camera.zoom;
  const width = Math.max(2, 2 / zoom);
  for (const m of frame.markers) {
    ctx.globalAlpha = 1 - m.progress;
    ctx.lineWidth = width;
    if (m.kind !== "attack") {
      // Anel que se fecha no ponto de destino (vermelho no atacar andando).
      const r = (26 - 18 * m.progress) / Math.min(1, zoom);
      ctx.strokeStyle = m.kind === "move" ? HIGHLIGHT : "#ff4d4d";
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Quatro cantos vermelhos que apertam em volta do alvo.
      const r = (m.size / 2) * 1.2 + 10 * (1 - m.progress) + 4 / zoom;
      const arm = Math.max(6, r * 0.45);
      ctx.strokeStyle = "#ff4d4d";
      ctx.beginPath();
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        const cx = m.x + sx * r;
        const cy = m.y + sy * r;
        ctx.moveTo(cx - sx * arm, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy - sy * arm);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawBox(
  ctx: CanvasRenderingContext2D,
  box: { a: Vec; b: Vec },
  zoom: number,
): void {
  const x = Math.min(box.a.x, box.b.x);
  const y = Math.min(box.a.y, box.b.y);
  const w = Math.abs(box.a.x - box.b.x);
  const h = Math.abs(box.a.y - box.b.y);
  ctx.fillStyle = "rgba(255,210,63,0.1)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = HIGHLIGHT;
  ctx.lineWidth = 1.5 / zoom;
  ctx.strokeRect(x, y, w, h);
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
      case "coin": {
        // Só as moedas do jogador: com quatro gangues, seria poluição demais.
        if (effect.gang !== frame.player) break;
        const big = effect.amount >= 100;
        ctx.save();
        ctx.globalAlpha = 1 - p * p;
        ctx.font = big
          ? "800 34px system-ui, sans-serif"
          : "800 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = big ? 5 : 3;
        ctx.strokeStyle = "rgba(14,15,19,0.85)";
        const y = effect.at.y - p * (big ? 60 : 24);
        const label = `+${effect.amount}`;
        ctx.strokeText(label, effect.at.x, y);
        ctx.fillStyle = HIGHLIGHT;
        ctx.fillText(label, effect.at.x, y);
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
    // Vida cheia não mostra barra, a não ser em quem está selecionado.
    if (unit.hp >= unit.maxHp && !frame.selected.has(unit.id)) continue;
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
      // Logo acima da pintura, que sobe um pouco além do quadrado da base.
      base.y - half - 14 - 6 * scale,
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

    // Logo da gangue; enquanto carrega, uma bolinha da cor dela.
    if (gang === player) {
      ctx.fillStyle = hexAlpha("#ffd23f", 0.22);
      ctx.beginPath();
      ctx.arc(x + 18, y, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    const logo = logoImage(gang);
    if (logo) ctx.drawImage(logo, x + 7, y - 11, 22, 22);
    else {
      ctx.fillStyle = style.main;
      ctx.beginPath();
      ctx.arc(x + 18, y, 7, 0, Math.PI * 2);
      ctx.fill();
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

    // Moedas de cada gangue: dá para ver quem está juntando para a loja.
    if (!out) {
      ctx.textAlign = "right";
      ctx.fillStyle = HIGHLIGHT;
      ctx.fillText(`${Math.floor(world.coins[gang])} $`, x + width - 14, y - 7);
    }
    if (!base.destroyed) {
      const bw = 64;
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      ctx.fillRect(x + width - bw - 14, y + 5, bw, 6);
      ctx.fillStyle = healthColor(base.hp / base.maxHp);
      ctx.fillRect(x + width - bw - 14, y + 5, (bw * base.hp) / base.maxHp, 6);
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
  ctx.fillStyle = "#1b3442";
  ctx.fillRect(0, 0, world.map.size, world.map.size);
  ctx.fillStyle = "#4a4d54";
  ctx.fill(octagonPath(world.map));
  ctx.fillStyle = "#24262b";
  for (const b of world.city.buildings) ctx.fillRect(b.x, b.y, b.w, b.h);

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

/**
 * Relógio da partida no topo. No último minuto antes da pressão do tempo,
 * avisa quanto falta; depois, avisa que as bases estão desmoronando.
 */
function drawClock(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { world, view, text } = frame;
  const seconds = world.tick / STEPS_PER_SECOND;
  const start = world.config.pressure.startSeconds;
  const x = view.width / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "rgba(14,15,19,0.82)";
  ctx.beginPath();
  ctx.roundRect(x - 42, 14, 84, 30, 8);
  ctx.fill();
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillStyle = "#eceef2";
  ctx.fillText(formatTime(seconds), x, 29);

  let warning = "";
  if (seconds >= start) warning = text.pressureOn;
  else if (start - seconds <= 60)
    warning = text.pressureSoon(formatTime(start - seconds));
  if (!warning) return;
  ctx.font = FONT;
  const width = ctx.measureText(warning).width + 24;
  ctx.fillStyle = "rgba(14,15,19,0.82)";
  ctx.beginPath();
  ctx.roundRect(x - width / 2, 50, width, 26, 8);
  ctx.fill();
  ctx.fillStyle = seconds >= start ? "#ff6b6b" : HIGHLIGHT;
  ctx.fillText(warning, x, 63);
}

/** Quantos bonecos estão selecionados, embaixo do painel. */
function drawSelectionCount(ctx: CanvasRenderingContext2D, frame: Frame): void {
  if (frame.selected.size === 0) return;
  const y = 16 + 16 + 34 * GANG_IDS.length + 10;
  const label = frame.text.selected(frame.selected.size);
  ctx.font = FONT;
  const width = ctx.measureText(label).width + 24;
  ctx.fillStyle = "rgba(14,15,19,0.82)";
  ctx.beginPath();
  ctx.roundRect(16, y, width, 28, 8);
  ctx.fill();
  ctx.fillStyle = HIGHLIGHT;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 28, y + 14);
}

function drawHint(ctx: CanvasRenderingContext2D, frame: Frame): void {
  ctx.font = FONT;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(236,238,242,0.75)";
  const lines = frame.text.hint;
  lines.forEach((line, i) => {
    ctx.fillText(
      line,
      16,
      frame.view.height - 16 - (lines.length - 1 - i) * 20,
    );
  });
}

/** #rrggbb com transparência. */
function hexAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
