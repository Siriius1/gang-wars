import type { Vec } from "../sim/types";
import type { View } from "./camera";
import {
  APART,
  BLOWS,
  curtain,
  FLIGHT,
  lastBlow,
  loserAt,
  SCENE_SECONDS,
  winnerAt,
  type Finisher,
  type Scene,
} from "./cinema";
import { drawHit, softBall } from "./effectsArt";
import { drawFighter } from "./fighter";
import type { Strings } from "./i18n";
import { GANG_STYLE } from "./palette";

// O desenho das cenas (o roteiro está no cinema.ts): os dois lutadores por
// cima da cidade escurecida, os riscos de impacto e os letreiros.

/** Quando o letreiro bate na tela: junto com o corpo no chão. */
const STAMP = FLIGHT.from + FLIGHT.seconds;

type Ctx = CanvasRenderingContext2D;

const FONT = '900 italic 1px "Arial Black", Impact, system-ui, sans-serif';
const font = (px: number): string => FONT.replace("1px", `${px}px`);

/** No mundo, por cima de tudo: escurece a cidade e põe os dois em cena. */
export function drawFinisher(
  ctx: Ctx,
  scene: Finisher,
  t: number,
  pixels: number,
): void {
  const { at, side, winner, loser } = scene;
  const enter = Math.min(1, t / 0.35);
  const total = SCENE_SECONDS.finisher;
  const show = Math.min(enter, (total - t) / 0.45);
  ctx.save();
  // Foco de luz: escuro em volta, claro onde a briga acontece.
  const reach = 190;
  const cx = at.x + side * loserAt(t).x * 0.5;
  const dark = ctx.createRadialGradient(
    cx,
    at.y - 15,
    30,
    cx,
    at.y - 15,
    reach,
  );
  dark.addColorStop(0, "rgba(6,5,16,0.5)");
  dark.addColorStop(1, "rgba(6,5,16,0.93)");
  ctx.globalAlpha = Math.max(0, show);
  ctx.fillStyle = dark;
  ctx.fillRect(at.x - 4000, at.y - 4000, 8000, 8000);

  const hit = lastBlow(t);
  const since = hit ? t - hit.at : Infinity;
  const final = hit?.index === BLOWS.length - 1;
  const w = winnerAt(t);
  const l = loserAt(t);
  const feet = at.y + 9;
  const wx = at.x - (side * APART) / 2 + side * w.x;
  const lx = at.x + (side * APART) / 2 + side * l.x;

  if (hit && since < 0.3) drawSpeedLines(ctx, lx, at.y - 18, since, final);

  // Sombra de quem está no ar: fica no chão e encolhe com a altura.
  ctx.globalAlpha = 0.55 * Math.max(0, show);
  const sw = 34 - Math.min(14, l.lift * 0.2);
  ctx.drawImage(softBall("0,0,0"), lx - sw / 2, feet - 6, sw, 12);
  ctx.globalAlpha = Math.max(0, show);
  const right = (dir: number): number => (dir > 0 ? 0 : Math.PI);
  // Fantasmas do voo: três cópias apagadas atrás do corpo.
  if (final && t < FLIGHT.from + FLIGHT.seconds) {
    for (const back of [0.12, 0.08, 0.04]) {
      const g = loserAt(Math.max(FLIGHT.from, t - back));
      ctx.globalAlpha = 0.16 * (1 - back * 3) * Math.max(0, show);
      drawFighter(
        ctx,
        at.x + (side * APART) / 2 + side * g.x,
        feet - g.lift,
        loser.gang,
        loser.gear,
        g.move,
        g.t,
        right(-side),
        0,
        pixels,
      );
    }
    ctx.globalAlpha = Math.max(0, show);
  }
  // Treme no lugar logo depois de cada golpe.
  const jolt = since < 0.12 ? Math.sin(since * 140) * 2.2 : 0;
  const actor = (
    who: Finisher["winner"],
    x: number,
    y: number,
    a: { move: typeof w.move; t: number },
    heading: number,
  ): void =>
    drawFighter(ctx, x, y, who.gang, who.gear, a.move, a.t, heading, 0, pixels);
  actor(loser, lx + jolt, feet - l.lift, l, right(-side));
  // Quem venceu comemora de frente para a câmera.
  actor(winner, wx, feet, w, w.move === "cheer" ? Math.PI / 2 : right(side));

  if (hit && since < 0.34)
    drawHit(
      ctx,
      {
        kind: "hit",
        start: 0,
        life: 1,
        at: { x: lx - side * 8, y: feet - 27 - (final ? 8 : 0) },
        angle: final ? -Math.PI / 2 : right(side),
        level: winner.gear.attack,
        big: final || hit.index === 5,
        seed: hit.index * 7 + 3,
      },
      Math.min(0.99, since / 0.34),
    );
  // Poeira da queda.
  const landed = t - FLIGHT.from - FLIGHT.seconds;
  if (landed > 0 && landed < 0.6) {
    const u = landed / 0.6;
    ctx.globalAlpha = 0.6 * (1 - u);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = 9 + 15 * u;
      ctx.drawImage(
        softBall("214,204,186"),
        lx + Math.cos(a) * 42 * u - r,
        feet + Math.sin(a) * 15 * u - r * 0.8,
        r * 2,
        r * 1.5,
      );
    }
  }
  // Clarão branco no golpe final.
  if (final && since < 0.09) {
    ctx.globalAlpha = 0.85 * (1 - since / 0.09);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(at.x - 4000, at.y - 4000, 8000, 8000);
  }
  ctx.restore();
}

/** Riscos que saem do ponto do golpe, como num quadrinho. */
function drawSpeedLines(
  ctx: Ctx,
  x: number,
  y: number,
  since: number,
  big: boolean,
): void {
  const u = since / 0.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = big ? "#ffd36b" : "#ffffff";
  const count = big ? 34 : 18;
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5 * Math.sin(i * 5.3)) / count) * Math.PI * 2;
    const inner = (big ? 52 : 38) + 50 * u + 14 * Math.sin(i * 12.7);
    const outer = inner + (big ? 190 : 90) * (1 - u);
    const half = (big ? 0.022 : 0.016) * (1 - u);
    ctx.globalAlpha = (big ? 0.55 : 0.3) * (1 - u);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a - half) * outer, Math.sin(a - half) * outer);
    ctx.lineTo(Math.cos(a + half) * outer, Math.sin(a + half) * outer);
    ctx.fill();
  }
  ctx.restore();
}

/** Tremida da cena, em pixels do mundo. */
export function sceneShake(scene: Scene, t: number): Vec {
  if (scene.kind !== "finisher") return { x: 0, y: 0 };
  const hit = lastBlow(t);
  let force = 0;
  if (hit)
    force =
      (hit.index === BLOWS.length - 1 ? 6 : 1.6) *
      Math.max(0, 1 - (t - hit.at) / 0.25);
  const landed = t - FLIGHT.from - FLIGHT.seconds;
  if (landed > 0) force = Math.max(force, 4 * Math.max(0, 1 - landed / 0.3));
  return { x: Math.sin(t * 97) * force, y: Math.cos(t * 83) * force };
}

/** Na tela: as faixas de cinema, o contador de golpes e o letreiro. */
export function drawSceneTitles(
  ctx: Ctx,
  view: View,
  scene: Scene,
  t: number,
  text: Strings,
): void {
  const bars = curtain(scene, t);
  const h = view.height * 0.11 * bars;
  ctx.save();
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, view.width, h);
  ctx.fillRect(0, view.height - h, view.width, h);
  const unit = Math.min(view.width / 1200, view.height / 700);
  if (scene.kind === "finisher") {
    drawCounter(ctx, view, scene, t, text, unit);
    drawStamp(
      ctx,
      view,
      text.scenes.knockout,
      text.scenes.eliminated(text.gangs[scene.loser.gang]),
      GANG_STYLE[scene.loser.gang].light,
      t - STAMP,
      unit,
      bars,
    );
  } else {
    drawStamp(
      ctx,
      view,
      text.scenes.baseDown,
      (scene.eliminated ? text.scenes.eliminated : text.scenes.baseOf)(
        text.gangs[scene.gang],
      ),
      GANG_STYLE[scene.gang].light,
      t - 1.35,
      unit,
      bars,
    );
  }
  if (bars >= 1) {
    ctx.globalAlpha = 0.55;
    ctx.font = `600 ${13 * Math.max(0.8, unit)}px system-ui, sans-serif`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text.scenes.skip, view.width / 2, view.height - h / 2);
  }
  ctx.restore();
}

/** "5 GOLPES", crescendo a cada pancada. */
function drawCounter(
  ctx: Ctx,
  view: View,
  scene: Finisher,
  t: number,
  text: Strings,
  unit: number,
): void {
  const hit = lastBlow(t);
  if (!hit || hit.index < 1) return;
  const since = t - hit.at;
  const pop = 1 + 0.55 * Math.max(0, 1 - since / 0.14);
  const fade = Math.max(0, Math.min(1, (STAMP - t) / 0.2));
  const x = view.width * (scene.side > 0 ? 0.17 : 0.83);
  const y = view.height * 0.36;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(x, y);
  ctx.rotate(-0.09);
  ctx.scale(pop * unit, pop * unit);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const { light, main } = GANG_STYLE[scene.winner.gang];
  outlined(ctx, String(hit.index + 1), 0, 0, 118, "#ffffff", light);
  outlined(ctx, text.scenes.hits, 0, 44, 38, light, main);
  ctx.restore();
}

/** O carimbo grande: bate na tela vindo de perto e assenta. */
function drawStamp(
  ctx: Ctx,
  view: View,
  title: string,
  subtitle: string,
  tint: string,
  since: number,
  unit: number,
  bars: number,
): void {
  if (since <= 0) return;
  const slam = Math.min(1, since / 0.16);
  const scale = (2.6 - 1.6 * slam * slam) * unit;
  ctx.save();
  ctx.globalAlpha = slam * bars;
  ctx.translate(view.width / 2, view.height * 0.24);
  ctx.rotate(-0.05);
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Pincelada por trás das letras.
  ctx.font = font(104);
  const w = ctx.measureText(title).width;
  ctx.fillStyle = "rgba(8,8,16,0.72)";
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 70, -44);
  ctx.lineTo(w / 2 + 88, -62);
  ctx.lineTo(w / 2 + 52, 58);
  ctx.lineTo(-w / 2 - 96, 66);
  ctx.closePath();
  ctx.fill();
  const fire = ctx.createLinearGradient(0, -50, 0, 50);
  fire.addColorStop(0, "#fff3a8");
  fire.addColorStop(0.5, "#ffb52e");
  fire.addColorStop(1, "#ff4a1c");
  outlined(ctx, title, 0, 2, 104, fire, "#2a0705");
  if (since > 0.22) {
    ctx.globalAlpha = Math.min(1, (since - 0.22) / 0.2) * bars;
    outlined(ctx, subtitle, 0, 88, 40, tint, "#0b0b14");
  }
  ctx.restore();
}

function outlined(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  fill: string | CanvasGradient,
  edge: string,
): void {
  ctx.font = font(size);
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = "#07070d";
  ctx.strokeText(text, x, y);
  ctx.lineWidth = size * 0.08;
  ctx.strokeStyle = edge;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
