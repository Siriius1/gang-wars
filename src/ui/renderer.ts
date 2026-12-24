// Desenha um quadro. Só lê o estado do jogo; não muda nada.
// Ordem: fundo, plataforma, bases e bonecos (de cima para baixo da tela, para
// quem está mais embaixo aparecer na frente), efeitos, barras de vida e, por
// fim, o painel e o minimapa, que não seguem a câmera. Vitória, derrota e
// menus ficam no menu.ts, em HTML por cima do canvas.

import { GANG_IDS } from "../sim/config";
import { TILE } from "../sim/city";
import type { Base, GangId, Unit, Vec, World } from "../sim/types";
import {
  EXIT_DELAY,
  EXIT_SPEED,
  FLASH_STEPS,
  POWER_UP_STEPS,
  RUN_CYCLE,
  type Animations,
  type Motion,
  type UnitLook,
} from "./animation";
import { drawArcadeChip, drawArcadeCrest, drawArcadeZone } from "./arcadeArt";
import { visibleBounds, type Camera, type View } from "./camera";
import type { Scene } from "./cinema";
import { drawFinisher, drawSceneTitles, sceneShake } from "./cinemaArt";
import { progress, type Effect, type Effects } from "./effects";
import {
  drawCollapse,
  drawConfetti,
  drawHit,
  drawKo,
  drawPowerUp,
  koGround,
  softBall,
} from "./effectsArt";
import { drawFighter, fightersReady } from "./fighter";
import { settle } from "./heading";
import { drawFlyingArrow } from "./archer";
import { gearOf, type Gear } from "./gear";
import type { Looks } from "./looks";
import { STEPS_PER_SECOND } from "../sim/world";
import { formatTime, type Strings } from "./i18n";
import { logoImage } from "./emblems";
import { drawGuide } from "./guideArt";
import type { Guide } from "./lessons";
import { minimapRect } from "./minimap";
import { GANG_STYLE, OUTLINE, healthColor } from "./palette";
import type { MarkerView } from "./selection";
import {
  CRACK_SECONDS,
  doorCount,
  drawBase,
  drawFallingBase,
  exitPath,
  FALL_SECONDS,
} from "./baseArt";
import {
  createCityPainter,
  octagonPath,
  plazaAround,
  SEA_COLOR,
  type CityPainter,
} from "./cityArt";
import {
  drawDaylight,
  drawRain,
  drawSplashes,
  type Light,
  type Weather,
} from "./atmosphere";
import { baseInSight, drawDarkness, screenSight } from "./darkness";
import type { Sight } from "../sim/vision";
import { drawProp, propBox, type Prop } from "./cityDecor";
import { drawRuin } from "./ruinArt";
import { drawDot } from "./sprites";

export type Frame = {
  world: World;
  camera: Camera;
  view: View;
  dpr: number;
  alpha: number;
  animations: Animations;
  effects: Effects;
  /** O visual ganho que cada gangue usa. */
  looks: Looks;
  /** Gangue do jogador, ou null quando ele só assiste (?watch). */
  player: GangId | null;
  text: Strings;
  /** Bonecos do jogador selecionados. */
  selected: ReadonlySet<number>;
  /** Grupos com tecla (Ctrl+número) que ainda têm gente. */
  groups: readonly { slot: number; count: number }[];
  /** Retângulo de seleção sendo arrastado, no mundo. */
  box: { a: Vec; b: Vec } | null;
  markers: MarkerView[];
  showHint: boolean;
  /** Hora do dia e chuva; sem isto, é meio-dia de sol. */
  weather?: Weather;
  /** A cena em andamento (combo final, queda de base) e o instante dela. */
  scene?: { now: Scene; t: number } | null;
  /** No tutorial, o que a lição aponta no mapa. */
  guide?: Guide | null;
};

/** Abaixo deste zoom, os bonecos viram bolinhas (mais leve e mais legível). */
const DETAIL_ZOOM = 0.34;
/** Acima de tantas coisas na tela, os detalhes pequenos ficam de fora. */
const CROWD = 260;
/** Largura das colunas de bonecos usadas para achar quem está atrás de quê. */
const FADE_COLUMN = 100;
/** Passos que o alarme de uma base continua depois da última pancada nela. */
const ALARM_STEPS = 120;
/** Os pés ficam este tanto abaixo do ponto do boneco no motor. */
const FEET = 9;
const FONT = "600 13px system-ui, sans-serif";
/** Cor de tudo que é do jogador na interface: seleção, destaque no painel. */
const HIGHLIGHT = "#ffd23f";

/** Quem pede menos movimento no sistema não vê a câmera tremer. */
const REDUCED_MOTION =
  typeof window === "undefined"
    ? null
    : window.matchMedia("(prefers-reduced-motion: reduce)");

/** Duas cidades com as mesmas ruas e prédios se pintam igual. */
function sameCity(a: World["city"], b: World["city"]): boolean {
  return (
    a.tile === b.tile &&
    a.tiles.length === b.tiles.length &&
    a.buildings.length === b.buildings.length &&
    a.tiles.every((kind, i) => kind === b.tiles[i])
  );
}

export function createRenderer(ctx: CanvasRenderingContext2D) {
  // Um pintor por traçado: a partida nova traz outro World, mas a cidade é a
  // mesma, e com ela o chão já pintado. Repintar tudo travava o começo.
  let painter: CityPainter | null = null;
  let paintedCity: World["city"] | null = null;

  return function draw(frame: Frame): void {
    const { world, camera, view, dpr } = frame;
    const scene = frame.scene ?? null;
    const { weather } = frame;
    // Nas cenas, a luz acende: o combo e a queda precisam aparecer.
    const sight = scene ? null : screenSight(world, frame.player);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackdrop(ctx, view);

    ctx.save();
    ctx.translate(view.width / 2, view.height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    const now = frame.animations.tick + frame.alpha;
    if (!REDUCED_MOTION?.matches) {
      const shake = frame.effects.shake(camera, now);
      ctx.translate(shake.x, shake.y);
      if (scene) {
        const jolt = sceneShake(scene.now, scene.t);
        ctx.translate(jolt.x, jolt.y);
      }
    }

    if (paintedCity !== world.city) {
      if (!paintedCity || !sameCity(paintedCity, world.city))
        painter = createCityPainter(world.city, world.map);
      paintedCity = world.city;
    }
    const bounds = visibleBounds(camera, view);
    painter?.draw(ctx, bounds, camera.zoom, dpr);
    drawTerritory(ctx, world);
    const seconds = now / STEPS_PER_SECOND;
    painter?.drawLife(ctx, bounds, camera.zoom, seconds, dpr);
    const props = painter?.props(bounds, camera.zoom, dpr) ?? [];
    drawArcadeZone(ctx, world, seconds);
    drawArcadeCrest(ctx, world, seconds);
    drawSelectionRings(ctx, frame);
    drawActors(ctx, frame, props, sight);
    painter?.drawAbove(ctx, bounds, camera.zoom, seconds, props);
    // No combo, só os golpes dos atores: os da rua estão congelados.
    if (scene?.now.kind !== "finisher") drawEffects(ctx, frame, sight);
    if (weather) {
      // A luz e a chuva cobrem a tela, e não o mundo: saem da câmera.
      drawSplashes(ctx, weather.rain, bounds, camera.zoom, seconds);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawDaylight(
        ctx,
        weather,
        [...(painter?.lights ?? []), ...landmarkLights(world, seconds)],
        world.units.values(),
        camera,
        view,
      );
      drawRain(ctx, weather, camera, view, seconds);
      ctx.restore();
    }
    if (sight) {
      // O véu também cobre a tela.
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawDarkness(ctx, world, frame.player, camera, view, (id, unit) =>
        frame.animations.positionOf(id, unit, frame.alpha),
      );
      ctx.restore();
    }
    if (!scene) {
      drawMarkers(ctx, frame);
      drawHealthBars(ctx, frame, sight);
      if (frame.box) drawBox(ctx, frame.box, camera.zoom);
    } else if (scene.now.kind === "finisher") {
      drawFinisher(ctx, scene.now, scene.t, camera.zoom * dpr);
    }
    ctx.restore();
    if (scene) {
      // Durante a cena, o painel sai da frente.
      drawSceneTitles(ctx, view, scene.now, scene.t, frame.text);
      return;
    }
    // A partida acabou: papel picado na cor de quem venceu.
    if (world.finished && world.winner)
      drawConfetti(
        ctx,
        view,
        world.winner,
        (now - world.tick) / STEPS_PER_SECOND,
      );

    const { guide } = frame;
    const point = (): void => {
      if (guide) drawGuide(ctx, guide, camera, view, world.map.size, seconds);
    };
    // A seta do minimapa vem por cima dele; as outras, embaixo dos painéis.
    if (guide?.kind !== "minimap") point();
    drawHud(ctx, frame, sight);
    drawClock(ctx, frame);
    drawSelectionCount(ctx, frame);
    drawGroups(ctx, frame);
    drawMinimap(ctx, frame, sight);
    if (guide?.kind === "minimap") point();
    if (frame.showHint) drawHint(ctx, frame);
  };
}

/** As luzes que mudam na partida: as bases, os incêndios e o fliperama. */
function landmarkLights(world: World, seconds: number): Light[] {
  const lights: Light[] = [];
  const { size } = world.config.base;
  for (const gang of GANG_IDS) {
    const { x, y, destroyed } = world.bases[gang];
    const flicker = destroyed ? 0.8 + 0.2 * Math.sin(seconds * 11 + x) : 1;
    lights.push({
      x,
      y: y + (destroyed ? 0 : 20),
      rx: size * (destroyed ? 0.5 : 0.95),
      ry: size * (destroyed ? 0.45 : 0.9),
      rgb: destroyed ? "255,130,50" : "255,226,190",
      force: 0.8 * flicker,
    });
  }
  if (world.arcade) {
    const { x, y, w, h } = world.arcade.building;
    const at = { x: x + w / 2, y: y + h / 2 };
    lights.push(
      { ...at, rx: w * 0.95, ry: h, rgb: "255,150,225", force: 0.75 },
      { ...at, rx: w * 0.6, ry: h * 0.7, rgb: "255,230,190", force: 0.6 },
    );
  }
  return lights;
}

// ----------------------------------------------------------- cenário

/** A baía continua além do mapa, até onde a câmera alcança. */
function drawBackdrop(ctx: CanvasRenderingContext2D, view: View): void {
  ctx.fillStyle = SEA_COLOR;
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

    // Sombra do lote, para a direita e para baixo, como a dos prédios. Sai do
    // tamanho da base, para acompanhar a pintura.
    if (alive) {
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      const h = world.config.base.size / 2 - 4;
      const drop = 24;
      ctx.moveTo(base.x + h - drop, base.y - h);
      ctx.lineTo(base.x + h + drop, base.y - h + 2 * drop);
      ctx.lineTo(base.x + h + drop, base.y + h + drop);
      ctx.lineTo(base.x - h + drop, base.y + h + drop);
      ctx.lineTo(base.x - h, base.y + h);
      ctx.lineTo(base.x + h - drop, base.y + h);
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
    }
  | { kind: "prop"; y: number; prop: Prop }
  | { kind: "ko"; y: number; effect: Extract<Effect, { kind: "ko" }> };

/** Boneco no meio da saída pela porta da base. */
type Exit = { alpha: number; facing: number; walked: number };

function drawActors(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  props: readonly Prop[],
  /** Às escuras, o que dá para ver; null no modo normal. */
  sight: Sight | null,
): void {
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
  const now = animations.tick + alpha;
  const scene = frame.scene?.now;
  const actor = scene?.kind === "finisher" ? scene.killerId : null;
  for (const unit of world.units.values()) {
    if (unit.id === actor) continue;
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
    if (sight && sight(p) <= 0) continue;
    if (visible(p.x, p.y))
      items.push({ kind: "unit", x: p.x, y: p.y, unit, exit });
  }
  const detailed = camera.zoom >= DETAIL_ZOOM && fightersReady();
  // Quem caiu entra na mesma fila: os de pé, mais embaixo, passam na frente.
  if (detailed) {
    for (const effect of frame.effects.list) {
      if (effect.kind !== "ko" || effect.staged) continue;
      const p = progress(effect, animations.tick, alpha);
      const at = koGround(effect, p);
      if (sight && sight(at) <= 0) continue;
      if (visible(at.x, at.y))
        items.push({ kind: "ko", y: at.lying ? at.y - 6 : at.y, effect });
    }
  }
  fadeProps(props, items, detailed);
  for (const prop of props)
    items.push({ kind: "prop", y: prop.y - FEET, prop });
  items.sort((a, b) => a.y - b.y);

  const pixels = camera.zoom * frame.dpr;
  const gears = {} as Record<GangId, Gear>;
  for (const gang of GANG_IDS)
    gears[gang] = gearOf(world.upgrades[gang], frame.looks[gang]);
  const size = world.config.base.size;
  if (detailed) drawUnderfoot(ctx, items, animations, gears, pixels > 0.6);
  for (const item of items) {
    if (item.kind === "base") {
      const { base } = item;
      const seen = baseInSight(sight, base, size);
      drawGangBase(ctx, frame, base, size, now, gears[base.gang], seen);
      continue;
    }
    if (item.kind === "prop") {
      drawProp(ctx, item.prop, now / STEPS_PER_SECOND, pixels);
      continue;
    }
    if (item.kind === "ko") {
      const { effect } = item;
      const p = progress(effect, animations.tick, alpha);
      drawKo(ctx, effect, p, FEET, pixels);
      continue;
    }
    const { unit, exit, x, y } = item;
    if (!detailed) {
      drawDot(ctx, x, y, unit.gang, camera.zoom);
      continue;
    }
    const gear = gears[unit.gang];
    const look = animations.units.get(unit.id);
    if (exit) {
      ctx.globalAlpha = exit.alpha;
      drawFighter(
        ctx,
        x,
        y + FEET,
        unit.gang,
        gear,
        "run",
        exit.walked / RUN_CYCLE + unit.id * 0.31,
        settle(exit.facing, Infinity),
        0,
        pixels,
      );
      ctx.globalAlpha = 1;
    } else if (look) {
      drawStreetUnit(ctx, frame, unit, x, y + FEET, look, gear, now, pixels);
    }
  }
}

/** Árvore ou poste na frente de um boneco fica transparente, aos poucos. */
function fadeProps(
  props: readonly Prop[],
  items: readonly Drawable[],
  detailed: boolean,
): void {
  if (props.length === 0) return;
  // Os bonecos separados em colunas: cada enfeite só olha as colunas dele.
  const columns = new Map<number, { x: number; y: number }[]>();
  if (detailed) {
    for (const i of items) {
      if (i.kind !== "unit") continue;
      const key = Math.floor(i.x / FADE_COLUMN);
      const column = columns.get(key);
      if (column) column.push(i);
      else columns.set(key, [i]);
    }
  }
  for (const prop of props) {
    const { half, height } = propBox(prop);
    const left = prop.x - half - 4;
    const right = prop.x + half + 4;
    const top = prop.y - height - 14;
    const bottom = prop.y - FEET;
    let hides = false;
    const last = Math.floor(right / FADE_COLUMN);
    for (let c = Math.floor(left / FADE_COLUMN); c <= last && !hides; c++) {
      for (const u of columns.get(c) ?? []) {
        if (u.x > left && u.x < right && u.y > top && u.y < bottom) {
          hides = true;
          break;
        }
      }
    }
    prop.alpha += ((hides ? 0.38 : 1) - prop.alpha) * 0.14;
  }
}

/** Boneco na rua: o movimento atual e os brilhos por cima. */
function drawStreetUnit(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  unit: Unit,
  x: number,
  feet: number,
  look: UnitLook,
  gear: Gear,
  now: number,
  pixels: number,
): void {
  const { animations } = frame;
  const { gang, id } = unit;
  const pose = ({ move, t }: Motion): void =>
    drawFighter(
      ctx,
      x,
      feet,
      gang,
      gear,
      move,
      t,
      look.heading,
      look.sway,
      pixels,
    );
  const motion = animations.motionAt(look, id, now);
  const blend = animations.blendAt(look, now);
  if (look.before && blend > 0) {
    // Um some enquanto o outro aparece; no meio do caminho, os dois inteiros.
    ctx.globalAlpha = Math.min(1, 2 * blend);
    pose(look.before);
    ctx.globalAlpha = Math.min(1, 2 * (1 - blend));
  }
  pose(motion);
  ctx.globalAlpha = 1;

  // Clarão em quem acabou de tomar um golpe.
  const flash = 1 - (now - look.hurtTick) / FLASH_STEPS;
  const powered = now - (animations.powerUps.get(gang) ?? -Infinity);
  if (flash > 0 || powered < POWER_UP_STEPS) {
    const glow = Math.max(flash * 0.8, 0.6 * (1 - powered / POWER_UP_STEPS));
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(1, glow);
    pose(motion);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  if (powered < POWER_UP_STEPS)
    drawPowerUp(ctx, x, feet, gang, powered / POWER_UP_STEPS, id);
}

/**
 * Embaixo de todos os bonecos: o rastro do tênis de corrida e a poeira das
 * passadas. Numa multidão, a poeira some: são centenas de desenhos por quadro
 * que ninguém distingue ali no meio.
 */
function drawUnderfoot(
  ctx: CanvasRenderingContext2D,
  items: readonly Drawable[],
  animations: Animations,
  gears: Record<GangId, Gear>,
  dusty: boolean,
): void {
  const crowd = items.length > CROWD;
  const trails = new Map<GangId, Path2D>();
  const dust = softBall("222,212,194");
  for (const item of items) {
    if (item.kind !== "unit" || item.exit) continue;
    const { gang, id } = item.unit;
    const look = animations.units.get(id);
    if (!dusty || look?.move !== "run") continue;
    const { x } = item;
    const feet = item.y + FEET;
    const speed = Math.hypot(look.vx, look.vy) || 1;
    const bx = -look.vx / speed;
    const by = -look.vy / speed;
    if (gears[gang].speed > 1) {
      let trail = trails.get(gang);
      if (!trail) trails.set(gang, (trail = new Path2D()));
      for (const side of [-3, 3]) {
        const reach = side < 0 ? 24 : 17;
        const tx = x - by * side;
        const ty = feet + bx * side * 0.5 - 1;
        trail.moveTo(tx, ty);
        trail.lineTo(tx + bx * reach, ty + by * reach);
      }
    }
    if (crowd) continue;
    // Uma nuvenzinha por passada, que fica para trás e some.
    const u = (look.walked / (RUN_CYCLE / 2)) % 1;
    const r = 3 + 4 * u;
    ctx.globalAlpha = 0.3 * (1 - u);
    ctx.drawImage(
      dust,
      x + bx * (4 + 14 * u) - r,
      feet + by * (4 + 14 * u) - r * 0.8 - 2 * u,
      r * 2,
      r * 1.5,
    );
  }
  ctx.globalAlpha = 0.38;
  ctx.lineWidth = 2;
  for (const [gang, trail] of trails) {
    ctx.strokeStyle = GANG_STYLE[gang].light;
    ctx.stroke(trail);
  }
  ctx.globalAlpha = 1;
}

/** Base de pé, desabando ou já em ruínas. */
function drawGangBase(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  base: Base,
  size: number,
  now: number,
  gear: Gear,
  /** Às escuras, base fora de vista aparece inteira e parada. */
  seen: boolean,
): void {
  const { animations, effects } = frame;
  const { gang } = base;
  const time = now / STEPS_PER_SECOND;
  let { x } = base;
  if (base.destroyed) {
    const fall = effects.list.find(
      (e) => e.kind === "collapse" && e.gang === gang,
    );
    const since = fall ? (now - fall.start) / STEPS_PER_SECOND : Infinity;
    // Até o prédio rachar por inteiro, ele ainda está de pé por cima dela.
    if (since >= CRACK_SECONDS) drawRuin(ctx, base.x, base.y, size, gang, time);
    if (since < FALL_SECONDS) {
      // Treme cada vez mais forte enquanto racha.
      if (since < CRACK_SECONDS) x += Math.sin(since * 90) * 9 * since;
      drawFallingBase(ctx, x, base.y, size, gang, since);
    }
    return;
  }
  if (!seen) {
    drawBase(ctx, x, base.y, size, gang, Math.PI / 2, Infinity, 0, time, []);
    return;
  }
  drawBase(
    ctx,
    x,
    base.y,
    size,
    gang,
    animations.archers.get(gang) ?? Math.PI / 2,
    (now - (animations.archerShots.get(gang) ?? -Infinity)) / STEPS_PER_SECOND,
    1 - base.hp / base.maxHp,
    time,
    Array.from({ length: doorCount(gang) }, (_, i) =>
      animations.doorOpenness(gang, i, now),
    ),
    gear,
  );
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
  const r = detailed ? 14 : Math.max(9, 2.5 / camera.zoom) + 3 / camera.zoom;
  ctx.strokeStyle = HIGHLIGHT;
  ctx.lineWidth = Math.max(1.6, 1.6 / camera.zoom);
  ctx.beginPath();
  for (const id of selected) {
    const unit = world.units.get(id);
    if (!unit) continue;
    const p = animations.positionOf(id, unit, alpha);
    const y = detailed ? p.y + FEET : p.y;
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

function drawEffects(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  sight: Sight | null,
): void {
  const { world, alpha, animations } = frame;
  for (const effect of frame.effects.list) {
    const p = progress(effect, animations.tick, alpha);
    switch (effect.kind) {
      case "arrow": {
        if (!sight || sight(effect.to) > 0) drawFlyingArrow(ctx, effect, p);
        break;
      }
      case "hit":
        if (!sight || sight(effect.at) > 0) drawHit(ctx, effect, p);
        break;
      case "ko":
        // Já foi desenhado junto com os bonecos.
        break;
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
      case "collapse":
        drawCollapse(ctx, effect, p, world.config.base.size);
        break;
    }
  }
}

// ------------------------------------------------------- barras de vida

function drawHealthBars(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  sight: Sight | null,
): void {
  const { world, camera, view, alpha, animations } = frame;
  const bounds = visibleBounds(camera, view);
  // A barra mantém um tamanho legível mesmo com pouco zoom.
  const scale = Math.max(1, 0.6 / camera.zoom);
  const width = 16 * scale;
  const height = 2.4 * scale;
  const lift = 34 * Math.min(scale, 1.25);
  for (const unit of world.units.values()) {
    // Vida cheia não mostra barra, a não ser em quem está selecionado.
    if (unit.hp >= unit.maxHp && !frame.selected.has(unit.id)) continue;
    const p = animations.positionOf(unit.id, unit, alpha);
    if (
      (sight && sight(p) <= 0) ||
      p.x < bounds.left - 20 ||
      p.x > bounds.right + 20 ||
      p.y < bounds.top - 20 ||
      p.y > bounds.bottom + 60
    )
      continue;
    const x = p.x - width / 2;
    const y = p.y - lift;
    const ratio = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = "rgba(10,11,18,0.82)";
    ctx.fillRect(x - 0.7, y - 0.7, width + 1.4, height + 1.4);
    ctx.fillStyle = healthColor(ratio);
    ctx.fillRect(x, y, width * ratio, height);
  }
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    const { size } = world.config.base;
    if (base.destroyed || !baseInSight(sight, base, size)) continue;
    const half = size / 2;
    bar(
      ctx,
      base.x,
      // Logo acima da pintura, que sobe um pouco além do quadrado da base.
      base.y - half - 14 - 6 * scale,
      size * 0.8 * Math.min(scale, 2),
      8 * scale,
      base.hp / base.maxHp,
    );
  }
}

/** Barra arredondada, com um brilho em cima para não ficar chapada. */
function bar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  ratio: number,
): void {
  const edge = Math.max(0.7, height * 0.22);
  ctx.fillStyle = "rgba(10,11,18,0.82)";
  ctx.beginPath();
  ctx.roundRect(
    x - width / 2 - edge,
    y - edge,
    width + 2 * edge,
    height + 2 * edge,
    height,
  );
  ctx.fill();
  const fill = width * Math.max(0, ratio);
  if (fill <= 0) return;
  ctx.fillStyle = healthColor(ratio);
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y, fill, height, Math.min(height, fill) / 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(
    x - width / 2 + height * 0.3,
    y + height * 0.12,
    Math.max(0, fill - height * 0.6),
    height * 0.3,
  );
}

// ------------------------------------------------------ painel e textos

/** Fundo dos painéis: vidro escuro com uma linha de luz em cima. */
function glass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 12,
): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "rgba(30,34,50,0.88)");
  g.addColorStop(1, "rgba(12,13,22,0.9)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.13)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Moedinha dourada desenhada, no lugar de um "$". */
function coinIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void {
  ctx.fillStyle = "#8a5d00";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = HIGHLIGHT;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff6c2";
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.28, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

const ROW = 48;
const HUD_WIDTH = 262;

function drawHud(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  sight: Sight | null,
): void {
  const { world, player, text } = frame;
  const mineOnly =
    sight !== null && player !== null && !world.eliminated.includes(player);
  const counts = new Map<GangId, number>();
  for (const unit of world.units.values()) {
    counts.set(unit.gang, (counts.get(unit.gang) ?? 0) + 1);
  }

  const x = 16;
  const width = HUD_WIDTH;
  glass(ctx, x, 16, width, 12 + ROW * GANG_IDS.length);

  ctx.textBaseline = "middle";
  GANG_IDS.forEach((gang, i) => {
    const top = 16 + 6 + i * ROW;
    const style = GANG_STYLE[gang];
    const base = world.bases[gang];
    const out = world.eliminated.includes(gang);
    const mine = gang === player;
    ctx.globalAlpha = out ? 0.38 : 1;
    // Às escuras, os rivais são um mistério até caírem.
    const secret = mineOnly && !mine;

    // Faixa na cor da gangue, forte na do jogador.
    const tint = ctx.createLinearGradient(x, 0, x + width, 0);
    tint.addColorStop(0, hexAlpha(style.main, mine ? 0.5 : 0.24));
    tint.addColorStop(1, hexAlpha(style.main, mine ? 0.12 : 0));
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.roundRect(x + 6, top + 2, width - 12, ROW - 4, 8);
    ctx.fill();
    ctx.fillStyle = mine ? HIGHLIGHT : style.main;
    ctx.beginPath();
    ctx.roundRect(x + 6, top + 8, 3, ROW - 16, 1.5);
    ctx.fill();

    const logo = logoImage(gang);
    if (logo) ctx.drawImage(logo, x + 14, top + 8, 32, 32);

    const right = x + width - 14;
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.fillText(
      text.gangs[gang] + (mine ? ` (${text.you})` : ""),
      x + 54,
      top + 16,
    );

    // Moedas de cada gangue: dá para ver quem está juntando para a loja.
    if (!out && !secret) {
      ctx.textAlign = "right";
      ctx.fillStyle = HIGHLIGHT;
      const coins = String(Math.floor(world.coins[gang]));
      ctx.fillText(coins, right, top + 16);
      coinIcon(ctx, right - ctx.measureText(coins).width - 10, top + 15.5, 6);
    }

    ctx.font = "600 12px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "#c3c9d6";
    ctx.fillText(
      out
        ? text.eliminated
        : (secret ? text.unknown : text.units(counts.get(gang) ?? 0)) +
            (base.destroyed ? ` · ${text.destroyed}` : ""),
      x + 54,
      top + 33,
    );
    if (
      !base.destroyed &&
      (!secret || baseInSight(sight, base, world.config.base.size))
    ) {
      const w = 74;
      bar(ctx, right - w / 2, top + 30, w, 6, base.hp / base.maxHp);
    }
    ctx.globalAlpha = 1;
  });
}

/** O chão do minimapa: ruas, prédios, parques e praças. Pintado uma vez. */
let miniGround: { city: World["city"]; canvas: HTMLCanvasElement } | null =
  null;
function minimapGround(world: World): HTMLCanvasElement | null {
  if (miniGround?.city === world.city) return miniGround.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 400;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(400 / world.map.size, 400 / world.map.size);
  ctx.fillStyle = SEA_COLOR;
  ctx.fillRect(0, 0, world.map.size, world.map.size);
  ctx.fillStyle = "#565c6b";
  ctx.fill(octagonPath(world.map));
  const { tiles, cols, tile } = world.city;
  for (const [kind, color] of [
    [TILE.park, "#6d9e46"],
    [TILE.plaza, "#a89f90"],
  ] as const) {
    ctx.fillStyle = color;
    for (let i = 0; i < tiles.length; i++)
      if (tiles[i] === kind)
        ctx.fillRect(
          (i % cols) * tile,
          Math.floor(i / cols) * tile,
          tile + 1,
          tile + 1,
        );
  }
  ctx.fillStyle = "#2c303c";
  for (const b of world.city.buildings) ctx.fillRect(b.x, b.y, b.w, b.h);
  miniGround = { city: world.city, canvas };
  return canvas;
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  sight: Sight | null,
): void {
  const { world, camera, view } = frame;
  const rect = minimapRect(view);
  const k = rect.size / world.map.size;

  glass(ctx, rect.x - 8, rect.y - 8, rect.size + 16, rect.size + 16);

  ctx.save();
  // Recorta no quadro do minimapa: com pouco zoom, o retângulo da câmera é
  // maior que o mapa e vazaria para fora.
  ctx.beginPath();
  ctx.rect(rect.x - 4, rect.y - 4, rect.size + 8, rect.size + 8);
  ctx.clip();
  ctx.translate(rect.x, rect.y);
  ctx.scale(k, k);
  const ground = minimapGround(world);
  if (ground) ctx.drawImage(ground, 0, 0, world.map.size, world.map.size);
  if (sight) {
    ctx.fillStyle = "rgba(4,5,13,0.72)";
    ctx.fillRect(0, 0, world.map.size, world.map.size);
  }

  // O fliperama na cor do dono; em disputa, pisca.
  const { arcade } = world;
  if (arcade) {
    const { x, y, w, h } = arcade.building;
    const blink = arcade.contested && frame.animations.tick % 30 < 15;
    ctx.fillStyle =
      arcade.owner && !blink ? GANG_STYLE[arcade.owner].main : "#ff8fdc";
    ctx.fillRect(x - 60, y - 60, w + 120, h + 120);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5 / k;
    ctx.strokeRect(x - 60, y - 60, w + 120, h + 120);
  }

  // Bonecos agrupados por gangue: uma troca de cor por gangue, não por boneco.
  const dot = 2.6 / k;
  for (const gang of GANG_IDS) {
    ctx.fillStyle = GANG_STYLE[gang].light;
    for (const unit of world.units.values()) {
      if (unit.gang === gang && (!sight || sight(unit) > 0))
        ctx.fillRect(unit.x - dot / 2, unit.y - dot / 2, dot, dot);
    }
  }
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    const s = 10 / k;
    // Base apanhando: um anel pulsa em volta dela no minimapa.
    const hit =
      frame.animations.tick -
      (frame.animations.baseHits.get(gang) ?? -Infinity);
    if (
      !base.destroyed &&
      hit < ALARM_STEPS &&
      baseInSight(sight, base, world.config.base.size)
    ) {
      const pulse = (frame.animations.tick % 45) / 45;
      ctx.strokeStyle = `rgba(255,70,70,${1 - pulse})`;
      ctx.lineWidth = 2.5 / k;
      ctx.beginPath();
      ctx.arc(base.x, base.y, (7 + 13 * pulse) / k, 0, Math.PI * 2);
      ctx.stroke();
    }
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

  glass(ctx, x - 50, 14, 100, 34, 17);
  ctx.font = "800 18px system-ui, sans-serif";
  ctx.fillStyle = seconds >= start ? "#ff7b7b" : "#ffffff";
  ctx.fillText(formatTime(seconds), x, 32);

  let warning = "";
  if (seconds >= start) warning = text.pressureOn;
  else if (start - seconds <= 60)
    warning = text.pressureSoon(formatTime(start - seconds));
  drawArcadeChip(
    ctx,
    world,
    x,
    warning ? 88 : 54,
    text.arcade,
    text.gangs,
    frame.animations.tick / STEPS_PER_SECOND,
  );
  if (!warning) return;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = FONT;
  const width = ctx.measureText(warning).width + 24;
  glass(ctx, x - width / 2, 54, width, 28, 14);
  ctx.fillStyle = seconds >= start ? "#ff6b6b" : HIGHLIGHT;
  ctx.fillText(warning, x, 68);
}

/** Quantos bonecos estão selecionados, embaixo do painel. */
function drawSelectionCount(ctx: CanvasRenderingContext2D, frame: Frame): void {
  if (frame.selected.size === 0) return;
  const y = 16 + 12 + ROW * GANG_IDS.length + 10;
  const label = frame.text.selected(frame.selected.size);
  ctx.font = FONT;
  const width = ctx.measureText(label).width + 24;
  glass(ctx, 16, y, width, 30, 15);
  ctx.fillStyle = HIGHLIGHT;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 28, y + 15.5);
}

/** Os grupos no meio de baixo: a tecla e quantos bonecos restam. */
function drawGroups(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { groups, view, player } = frame;
  if (groups.length === 0) return;
  const w = 62;
  const gap = 8;
  let x = view.width / 2 - (groups.length * (w + gap) - gap) / 2;
  const y = view.height - 24 - 38;
  const color = player ? GANG_STYLE[player] : null;
  ctx.textBaseline = "middle";
  for (const { slot, count } of groups) {
    glass(ctx, x, y, w, 38, 10);
    ctx.fillStyle = color?.main ?? HIGHLIGHT;
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 7, 22, 24, 6);
    ctx.fill();
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#12141d";
    ctx.fillText(String(slot), x + 17, y + 19.5);
    ctx.fillStyle = "#eceef2";
    ctx.fillText(String(count), x + 45, y + 19.5);
    x += w + gap;
  }
}

function drawHint(ctx: CanvasRenderingContext2D, frame: Frame): void {
  ctx.font = FONT;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  const lines = frame.text.hint;
  const width = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 28;
  const height = lines.length * 20 + 16;
  glass(ctx, 16, frame.view.height - 16 - height, width, height);
  ctx.fillStyle = "#dfe3ec";
  lines.forEach((line, i) => {
    ctx.fillText(
      line,
      30,
      frame.view.height - 27 - (lines.length - 1 - i) * 20,
    );
  });
}

/** #rrggbb com transparência. */
function hexAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
