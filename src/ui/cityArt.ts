// O chão da cidade: baía, ruas, calçadas, faixas, praças, parques e prédios.
//
// Nada disso muda durante a partida, então é pintado uma vez só, em pedaços
// de 600 px guardados em canvas (cache), na resolução do zoom do momento.
// Com a câmera longe, usa uma versão pequena do mapa inteiro.
//
// O prédio é desenhado dentro do próprio terreno: telhado em cima e fachada
// na faixa de baixo (vista 3/4, como a arte das bases). Como ninguém pisa no
// terreno de um prédio, nenhum boneco fica atrás de parede, e o prédio pode
// morar no cache do chão, embaixo dos bonecos.

import { roadRuns, TILE, type Building, type City } from "../sim/city";
import type { Octagon } from "../sim/map";
import { createRandom, type Random } from "../sim/random";
import type { Bounds } from "./camera";

/** Lado de um pedaço do cache, em pixels do mundo. */
const CHUNK = 600;
/** Pedaços guardados, no máximo (cada um tem até 1200×1200 pixels). */
const MAX_CHUNKS = 48;
/** Pedaços novos pintados por quadro: o resto espera, para não travar. */
const CHUNKS_PER_FRAME = 3;
/** Escala da versão pequena do mapa inteiro. */
const OVERVIEW_SCALE = 0.25;

const C = {
  water: "#1b3442",
  waterLight: "rgba(140,200,220,0.10)",
  seawall: "#9c968a",
  asphalt: "#303237",
  alley: "#45423e",
  curb: "#a9a399",
  sidewalk: "#7f7a72",
  sidewalkJoint: "rgba(0,0,0,0.12)",
  plaza: "#857e72",
  plazaJoint: "rgba(0,0,0,0.10)",
  grass: "#4e6a3a",
  grassDark: "#41592f",
  path: "#a08f72",
  laneWhite: "rgba(236,232,220,0.75)",
  laneYellow: "rgba(232,182,60,0.85)",
  zebra: "rgba(236,232,220,0.82)",
};

/** Telhados: concreto, cerâmica, metal azulado e verde-água. */
const ROOFS = [
  "#6f6c68",
  "#8b8276",
  "#5e6b70",
  "#7d6155",
  "#6a7465",
  "#8e9195",
  "#535d69",
  "#76706a",
];
/** Toldos e letreiros. */
const NEON = ["#ff4f7b", "#46d7ff", "#ffd23f", "#9b7bff", "#5cff9d", "#ff8a3d"];

/**
 * Arte pintada dos prédios (src/ui/assets/buildings), escolhida pelo formato:
 * "5x5-loja.webp" serve para prédios de 5×5 casas. Vários arquivos do mesmo
 * formato viram variações, sorteadas pelo id do prédio. Formato sem arte cai
 * no prédio desenhado em código, então dá para ir trocando aos poucos.
 */
const ART_FILES = import.meta.glob<string>("./assets/buildings/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

function artBySize(): Map<string, string[]> {
  const bySize = new Map<string, string[]>();
  for (const [path, url] of Object.entries(ART_FILES).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const size = /\/(\d+x\d+)-[^/]+\.webp$/.exec(path)?.[1];
    if (!size) continue;
    bySize.set(size, [...(bySize.get(size) ?? []), url]);
  }
  return bySize;
}

export type CityPainter = {
  draw(
    ctx: CanvasRenderingContext2D,
    bounds: Bounds,
    zoom: number,
    dpr: number,
  ): void;
  /** O que mexe: semáforos e luz dos postes. seconds é o tempo da partida. */
  drawLife(
    ctx: CanvasRenderingContext2D,
    bounds: Bounds,
    zoom: number,
    seconds: number,
  ): void;
};

/** Um cruzamento de duas ruas que cortam o mapa, em pixels. */
type Crossing = { left: number; top: number; right: number; bottom: number };

/** Ciclo do semáforo, em segundos: verde, amarelo e vermelho de cada direção. */
const LIGHT_CYCLE = 14;
const GREEN = 5.5;
const YELLOW = 1.5;
/** Abaixo deste zoom, semáforo e poste não aparecem (pequenos demais). */
const LIFE_ZOOM = 0.3;

function findCrossings(city: City, runs: [number, number][]): Crossing[] {
  const t = city.tile;
  const road = (x: number, y: number): boolean =>
    city.tiles[y * city.cols + x] === TILE.road;
  const found: Crossing[] = [];
  for (const [y0, y1] of runs) {
    for (const [x0, x1] of runs) {
      if (!road(x0, y0) || !road(x1, y1) || !road(x0, y1) || !road(x1, y0))
        continue;
      found.push({
        left: x0 * t,
        top: y0 * t,
        right: (x1 + 1) * t,
        bottom: (y1 + 1) * t,
      });
    }
  }
  return found;
}

/** Brilho redondo (centro claro, borda transparente), guardado por cor. */
const glows = new Map<string, HTMLCanvasElement>();
function glowSprite(color: string): HTMLCanvasElement {
  let sprite = glows.get(color);
  if (sprite) return sprite;
  sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const g = sprite.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  glows.set(color, sprite);
  return sprite;
}

/** A cor acesa de um lado do semáforo no instante t (em segundos do ciclo). */
function lightAt(t: number): "green" | "yellow" | "red" {
  const phase = ((t % LIGHT_CYCLE) + LIGHT_CYCLE) % LIGHT_CYCLE;
  if (phase < GREEN) return "green";
  if (phase < GREEN + YELLOW) return "yellow";
  return "red";
}

const LIGHT_COLOR = {
  green: "#5dff9a",
  yellow: "#ffcf3f",
  red: "#ff4a4a",
} as const;

function drawCityLife(
  ctx: CanvasRenderingContext2D,
  crossings: readonly Crossing[],
  bounds: Bounds,
  zoom: number,
  seconds: number,
): void {
  if (zoom < LIFE_ZOOM) return;
  const margin = 120;
  const lamp = glowSprite("rgba(255,196,120,0.22)");
  crossings.forEach((c, i) => {
    if (
      c.right < bounds.left - margin ||
      c.left > bounds.right + margin ||
      c.bottom < bounds.top - margin ||
      c.top > bounds.bottom + margin
    )
      return;
    // Um pouco de atraso de um cruzamento para o outro, para não piscarem
    // todos juntos.
    const t = seconds + i * 1.7;
    // Nos cantos da calçada: ela avança 16 px na rua, então o canto fica
    // dentro do cruzamento, e não em cima do prédio da esquina.
    const corners = [
      { x: c.left + 7, y: c.top + 7, vertical: true },
      { x: c.right - 7, y: c.top + 7, vertical: false },
      { x: c.left + 7, y: c.bottom - 7, vertical: false },
      { x: c.right - 7, y: c.bottom - 7, vertical: true },
    ];
    // Luz quente do poste no chão (soma de luz, como um poste de verdade).
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of corners) ctx.drawImage(lamp, p.x - 70, p.y - 70, 140, 140);
    ctx.restore();

    for (const p of corners) {
      // A direção vertical abre enquanto a horizontal fecha, e vice-versa.
      const state = lightAt(p.vertical ? t : t + LIGHT_CYCLE / 2);
      ctx.fillStyle = "#1c1e22";
      ctx.fillRect(p.x - 4, p.y - 11, 8, 22);
      ctx.fillStyle = "#3a3d44";
      ctx.fillRect(p.x - 1, p.y + 11, 2, 8);
      const order = ["red", "yellow", "green"] as const;
      order.forEach((name, k) => {
        const on = name === state;
        ctx.fillStyle = on ? LIGHT_COLOR[name] : "rgba(255,255,255,0.08)";
        ctx.beginPath();
        ctx.arc(p.x, p.y - 6 + k * 6, 2.4, 0, Math.PI * 2);
        ctx.fill();
        if (on) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.drawImage(
            glowSprite(LIGHT_COLOR[name]),
            p.x - 12,
            p.y - 6 + k * 6 - 12,
            24,
            24,
          );
          ctx.restore();
        }
      });
    }
  });
}

export function createCityPainter(city: City, map: Octagon): CityPainter {
  const runs = roadRuns();
  const inRun = new Uint8Array(city.cols);
  for (const [a, b] of runs) for (let i = a; i <= b; i++) inRun[i] = 1;
  const chunks = new Map<string, HTMLCanvasElement>();
  let overview: HTMLCanvasElement | null = null;

  // Carrega a arte dos prédios: cada arquivo uma vez só, e o cache é apagado
  // uma vez, quando todos chegam (até lá, vale o prédio desenhado em código).
  // Apagar a cada imagem repintaria o mapa inteiro dezenas de vezes.
  const art = new Map<number, HTMLImageElement>();
  const images = new Map<string, HTMLImageElement>();
  const loads: Promise<unknown>[] = [];
  for (const [size, urls] of artBySize()) {
    for (const b of city.buildings) {
      if (`${b.w / city.tile}x${b.h / city.tile}` !== size) continue;
      const url = urls[b.id % urls.length];
      if (!url) continue;
      let img = images.get(url);
      if (!img) {
        img = new Image();
        img.src = url;
        images.set(url, img);
        loads.push(img.decode().catch(() => undefined));
      }
      art.set(b.id, img);
    }
  }
  let artReady = loads.length === 0;
  void Promise.all(loads).then(() => {
    artReady = true;
    chunks.clear();
    overview = null;
  });
  const scene: Scene = {
    city,
    map,
    runs,
    inRun,
    art,
    artReady: () => artReady,
  };

  function getOverview(): HTMLCanvasElement | null {
    if (overview) return overview;
    overview = render(scene, 0, 0, map.size, map.size, OVERVIEW_SCALE);
    return overview;
  }

  const crossings = findCrossings(city, runs);

  return {
    drawLife(ctx, bounds, zoom, seconds) {
      drawCityLife(ctx, crossings, bounds, zoom, seconds);
    },
    draw(ctx, bounds, zoom, dpr) {
      const pixels = zoom * dpr;
      const whole = getOverview();
      if (pixels <= OVERVIEW_SCALE * 1.3) {
        if (whole) ctx.drawImage(whole, 0, 0, map.size, map.size);
        return;
      }
      const scale = pixels <= 0.6 ? 0.5 : pixels <= 1.2 ? 1 : 2;
      let budget = CHUNKS_PER_FRAME;
      const first = (v: number): number => Math.max(0, Math.floor(v / CHUNK));
      const last = (v: number): number =>
        Math.min(Math.ceil(map.size / CHUNK) - 1, Math.floor(v / CHUNK));
      for (let cy = first(bounds.top); cy <= last(bounds.bottom); cy++) {
        for (let cx = first(bounds.left); cx <= last(bounds.right); cx++) {
          const key = `${cx},${cy},${scale}`;
          let canvas = chunks.get(key);
          if (canvas) {
            // Usado agora: vai para o fim da fila (o começo é o que sai).
            chunks.delete(key);
            chunks.set(key, canvas);
          } else if (budget > 0) {
            budget--;
            canvas =
              render(scene, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK, scale) ??
              undefined;
            if (canvas) {
              chunks.set(key, canvas);
              if (chunks.size > MAX_CHUNKS)
                chunks.delete(chunks.keys().next().value as string);
            }
          }
          const x = cx * CHUNK;
          const y = cy * CHUNK;
          // Meio pixel a mais de cada lado esconde a emenda entre pedaços.
          const pad = 0.5 / zoom;
          if (canvas) {
            ctx.drawImage(
              canvas,
              x - pad,
              y - pad,
              CHUNK + 2 * pad,
              CHUNK + 2 * pad,
            );
          } else if (whole) {
            const k = OVERVIEW_SCALE;
            ctx.drawImage(
              whole,
              x * k,
              y * k,
              CHUNK * k,
              CHUNK * k,
              x,
              y,
              CHUNK,
              CHUNK,
            );
          }
        }
      }
    },
  };
}

type Scene = {
  city: City;
  map: Octagon;
  runs: [number, number][];
  /** 1 se a linha/coluna i é de uma rua que corta o mapa (não viela). */
  inRun: Uint8Array;
  /** Imagem pintada de cada prédio que tem uma. */
  art: ReadonlyMap<number, HTMLImageElement>;
  /** Se as imagens já carregaram (antes disso, prédio desenhado em código). */
  artReady: () => boolean;
};

/** Pinta o retângulo (x, y, w, h) do mundo num canvas novo. */
function render(
  scene: Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  paint(ctx, scene, { left: x, top: y, right: x + w, bottom: y + h }, scale);
  return canvas;
}

function paint(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  area: Bounds,
  scale: number,
): void {
  const { city, map } = scene;
  const t = city.tile;
  // Casas que tocam a área, com uma de folga (calçadas e sombras vazam).
  const x0 = Math.max(0, Math.floor(area.left / t) - 1);
  const y0 = Math.max(0, Math.floor(area.top / t) - 1);
  const x1 = Math.min(city.cols - 1, Math.floor(area.right / t) + 1);
  const y1 = Math.min(city.cols - 1, Math.floor(area.bottom / t) + 1);
  const kind = (x: number, y: number): number =>
    city.tiles[y * city.cols + x] ?? TILE.water;

  drawWater(ctx, area);

  // Terra firme: o octógono inteiro começa como asfalto.
  const land = octagonPath(map);
  ctx.save();
  ctx.clip(land);
  ctx.fillStyle = C.asphalt;
  ctx.fillRect(
    area.left,
    area.top,
    area.right - area.left,
    area.bottom - area.top,
  );
  drawAsphaltGrain(ctx, area);

  // Vielas: o que é rua mas não está numa rua que corta o mapa.
  ctx.fillStyle = C.alley;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if (kind(x, y) === TILE.road && !scene.inRun[x] && !scene.inRun[y])
        ctx.fillRect(x * t, y * t, t, t);

  // Calçadas em volta de tudo que não é rua: primeiro o meio-fio (claro),
  // depois a calçada por cima, um pouco menor. Onde dois quarteirões se
  // encostam, a calçada de um cobre o meio-fio do outro.
  const blocks: [number, number][] = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const k = kind(x, y);
      if (k !== TILE.road && k !== TILE.water) blocks.push([x, y]);
    }
  const SIDEWALK = 16;
  ctx.fillStyle = C.curb;
  for (const [x, y] of blocks)
    ctx.fillRect(
      x * t - SIDEWALK,
      y * t - SIDEWALK,
      t + 2 * SIDEWALK,
      t + 2 * SIDEWALK,
    );
  ctx.fillStyle = C.sidewalk;
  for (const [x, y] of blocks)
    ctx.fillRect(
      x * t - SIDEWALK + 3,
      y * t - SIDEWALK + 3,
      t + 2 * SIDEWALK - 6,
      t + 2 * SIDEWALK - 6,
    );
  if (scale >= 0.5) {
    ctx.strokeStyle = C.sidewalkJoint;
    ctx.lineWidth = 1;
    for (const [x, y] of blocks)
      drawJoints(ctx, x * t - 13, y * t - 13, t + 26, 26);
  }

  drawMarkings(ctx, scene, x0, y0, x1, y1);

  // Praças e parques por cima da calçada.
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const k = kind(x, y);
      if (k === TILE.plaza) drawPlazaTile(ctx, x * t, y * t, t, scale);
      else if (k === TILE.park) drawParkTile(ctx, x * t, y * t, t);
    }
  }
  drawScramble(ctx, scene);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if (kind(x, y) === TILE.park) drawTrees(ctx, x, y, t, kind);
  drawStreetTrees(ctx, scene, x0, y0, x1, y1);

  const margin = 120;
  const visible = city.buildings.filter(
    (b) =>
      b.x < area.right + margin &&
      b.x + b.w > area.left - margin &&
      b.y < area.bottom + margin &&
      b.y + b.h > area.top - margin,
  );
  for (const b of visible) drawShadow(ctx, b);
  for (const b of visible) {
    const img = scene.artReady() ? scene.art.get(b.id) : undefined;
    if (img?.complete && img.naturalWidth > 0)
      ctx.drawImage(img, b.x, b.y, b.w, b.h);
    else drawBuilding(ctx, b, scale);
  }
  ctx.restore();

  // Muro do cais em volta da cidade.
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 16;
  ctx.stroke(octagonPath(map, -8));
  ctx.strokeStyle = C.seawall;
  ctx.lineWidth = 10;
  ctx.stroke(land);
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.stroke(octagonPath(map, 4));
}

// ------------------------------------------------------------------- água

function drawWater(ctx: CanvasRenderingContext2D, area: Bounds): void {
  ctx.fillStyle = C.water;
  ctx.fillRect(
    area.left,
    area.top,
    area.right - area.left,
    area.bottom - area.top,
  );
  // Marolas: tracinhos em posições sorteadas por célula de 120 px (sempre
  // as mesmas, para os pedaços do cache baterem nas emendas).
  ctx.strokeStyle = C.waterLight;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  const cell = 120;
  for (let gy = Math.floor(area.top / cell); gy * cell < area.bottom; gy++) {
    for (let gx = Math.floor(area.left / cell); gx * cell < area.right; gx++) {
      const r = cellRandom(gx, gy, 1);
      const x = gx * cell + r.next() * cell;
      const y = gy * cell + r.next() * cell;
      const w = 18 + r.next() * 26;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w / 2, y - 5, x + w, y);
      ctx.stroke();
    }
  }
  ctx.lineCap = "butt";
}

// ----------------------------------------------------------------- asfalto

function drawAsphaltGrain(ctx: CanvasRenderingContext2D, area: Bounds): void {
  const cell = 100;
  for (let gy = Math.floor(area.top / cell); gy * cell < area.bottom; gy++) {
    for (let gx = Math.floor(area.left / cell); gx * cell < area.right; gx++) {
      const r = cellRandom(gx, gy, 2);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle =
          r.next() < 0.5 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.06)";
        const s = 3 + r.next() * 14;
        ctx.fillRect(
          gx * cell + r.next() * cell,
          gy * cell + r.next() * cell,
          s,
          s * 0.6,
        );
      }
      // Remendo de asfalto, de vez em quando.
      if (r.next() < 0.08) {
        ctx.fillStyle = "rgba(0,0,0,0.12)";
        ctx.fillRect(
          gx * cell + r.next() * 60,
          gy * cell + r.next() * 60,
          26,
          18,
        );
      }
    }
  }
}

/**
 * Linhas das pistas e faixas de pedestre. Cada rua que corta o mapa tem
 * linha no meio entre os cruzamentos (tracejada se é estreita, amarela
 * dupla se é avenida) e uma faixa de pedestre na boca de cada cruzamento.
 */
function drawMarkings(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const { city, runs, inRun } = scene;
  const t = city.tile;
  const road = (x: number, y: number): boolean =>
    city.tiles[y * city.cols + x] === TILE.road;

  for (const vertical of [true, false]) {
    for (const [a, b] of runs) {
      const width = b - a + 1;
      // Ao longo da rua: i é a casa no sentido da rua.
      const from = vertical ? y0 : x0;
      const to = vertical ? y1 : x1;
      const across0 = vertical ? x0 : y0;
      const across1 = vertical ? x1 : y1;
      if (b < across0 || a > across1) continue;
      for (let i = from; i <= to; i++) {
        const tileAt = (j: number): boolean =>
          vertical ? road(j, i) : road(i, j);
        if (!tileAt(a) || !tileAt(b)) continue;
        if (inRun[i]) continue; // cruzamento: sem linha no meio
        const start = i * t;
        // Linha do meio.
        const mid = ((a + b + 1) / 2) * t;
        if (width === 1) {
          ctx.strokeStyle = C.laneWhite;
          ctx.lineWidth = 3;
          ctx.setLineDash([22, 18]);
          line(ctx, vertical, mid, start, start + t);
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = C.laneYellow;
          ctx.lineWidth = 3;
          line(ctx, vertical, mid - 4, start, start + t);
          line(ctx, vertical, mid + 4, start, start + t);
          if (width >= 4) {
            ctx.strokeStyle = C.laneWhite;
            ctx.setLineDash([22, 18]);
            line(ctx, vertical, (a + 1) * t, start, start + t);
            line(ctx, vertical, (b - 0) * t, start, start + t);
            ctx.setLineDash([]);
          }
        }
        // Faixas de pedestre na saída e na chegada dos cruzamentos.
        const before = i - 1 >= 0 && inRun[i - 1];
        const after = i + 1 < city.cols && inRun[i + 1];
        if (before) zebra(ctx, vertical, a * t, (b + 1) * t, start + 4);
        if (after) zebra(ctx, vertical, a * t, (b + 1) * t, start + t - 30);
      }
    }
  }
}

function line(
  ctx: CanvasRenderingContext2D,
  vertical: boolean,
  at: number,
  from: number,
  to: number,
): void {
  ctx.beginPath();
  if (vertical) {
    ctx.moveTo(at, from);
    ctx.lineTo(at, to);
  } else {
    ctx.moveTo(from, at);
    ctx.lineTo(to, at);
  }
  ctx.stroke();
}

/** Faixa de pedestre atravessando a rua de a até b, com 26 px de fundo em at. */
function zebra(
  ctx: CanvasRenderingContext2D,
  vertical: boolean,
  a: number,
  b: number,
  at: number,
): void {
  ctx.fillStyle = C.zebra;
  for (let s = a + 18; s + 8 <= b - 16; s += 16) {
    if (vertical) ctx.fillRect(s, at, 9, 26);
    else ctx.fillRect(at, s, 26, 9);
  }
}

/**
 * O cruzamento do centro, onde as avenidas largas se encontram. As faixas
 * dos quatro lados já vêm das ruas; aqui entram as duas em X, para
 * atravessar na diagonal.
 */
function drawScramble(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { city, runs } = scene;
  const t = city.tile;
  const widest = runs.reduce((w, r) => (r[1] - r[0] > w[1] - w[0] ? r : w));
  const a = widest[0] * t;
  const size = (widest[1] + 1) * t - a;
  ctx.save();
  ctx.translate(a + size / 2, a + size / 2);
  ctx.fillStyle = C.zebra;
  const half = size * 0.6;
  for (const angle of [Math.PI / 4, -Math.PI / 4]) {
    ctx.save();
    ctx.rotate(angle);
    for (let s = -half; s < half; s += 18) {
      // O miolo fica livre, onde as duas faixas se cruzam.
      if (Math.abs(s) < 24) continue;
      ctx.fillRect(s, -20, 10, 40);
    }
    ctx.restore();
  }
  ctx.restore();
}

// ------------------------------------------------------- praças e parques

function drawPlazaTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  scale: number,
): void {
  ctx.fillStyle = C.plaza;
  ctx.fillRect(x, y, t, t);
  if (scale < 0.5) return;
  // Placas de pedra de 25 px, com tons levemente diferentes.
  const r = cellRandom(x, y, 3);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle =
        r.next() < 0.5 ? "rgba(255,255,255,0.018)" : "rgba(0,0,0,0.022)";
      ctx.fillRect(x + i * 25, y + j * 25, 25, 25);
    }
  }
  ctx.strokeStyle = C.plazaJoint;
  ctx.lineWidth = 1;
  drawJoints(ctx, x, y, t, 25);
}

function drawParkTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
): void {
  ctx.fillStyle = C.grass;
  ctx.fillRect(x, y, t, t);
  const r = cellRandom(x, y, 4);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = r.next() < 0.5 ? C.grassDark : "rgba(140,170,90,0.25)";
    ctx.beginPath();
    ctx.ellipse(
      x + r.next() * t,
      y + r.next() * t,
      6 + r.next() * 16,
      4 + r.next() * 10,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

/** Árvores do parque: copas redondas com sombra, sorteadas por casa. */
function drawTrees(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  t: number,
  kind: (x: number, y: number) => number,
): void {
  const r = cellRandom(tx, ty, 5);
  const count = r.next() < 0.35 ? 0 : 1 + Math.floor(r.next() * 2);
  for (let i = 0; i < count; i++) {
    const x = tx * t + 20 + r.next() * (t - 40);
    const y = ty * t + 20 + r.next() * (t - 40);
    const size = 16 + r.next() * 14;
    tree(ctx, x, y, size, r);
  }
  // Uma trilha de terra cruzando o parque de vez em quando.
  if (kind(tx + 1, ty) === TILE.park && r.next() < 0.25) {
    ctx.fillStyle = C.path;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(tx * t, ty * t + t / 2 - 6, t, 12);
    ctx.globalAlpha = 1;
  }
}

function tree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  r: Random,
): void {
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(
    x + size * 0.35,
    y + size * 0.45,
    size,
    size * 0.8,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  const tones = ["#3d5a2c", "#4a6b34", "#5b7d3c"];
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = tones[k]!;
    const s = size * (1 - k * 0.22);
    ctx.beginPath();
    ctx.arc(
      x - k * size * 0.12 + (r.next() - 0.5) * 4,
      y - k * size * 0.14,
      s,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

/** Árvores nas calçadas das avenidas largas, a cada 140 px. */
function drawStreetTrees(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const { city, runs, inRun } = scene;
  const t = city.tile;
  const r = createRandom(77);
  for (const [a, b] of runs) {
    if (b - a < 1) continue;
    for (const vertical of [true, false]) {
      for (let i = vertical ? y0 : x0; i <= (vertical ? y1 : x1); i++) {
        if (inRun[i]) continue;
        for (const side of [a * t + 8, (b + 1) * t - 8]) {
          const along = i * t + t / 2;
          const sx = vertical ? side : along;
          const sy = vertical ? along : side;
          const tile =
            city.tiles[Math.floor(sy / t) * city.cols + Math.floor(sx / t)];
          if (tile !== TILE.road) continue;
          tree(ctx, sx, sy, 13, r);
        }
      }
    }
  }
}

// ------------------------------------------------------------------ prédios

function drawShadow(ctx: CanvasRenderingContext2D, b: Building): void {
  // Sol baixo vindo de cima à esquerda: sombra para a direita e para baixo.
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.moveTo(b.x + b.w, b.y + 6);
  ctx.lineTo(b.x + b.w + 22, b.y + 26);
  ctx.lineTo(b.x + b.w + 22, b.y + b.h + 18);
  ctx.lineTo(b.x + 18, b.y + b.h + 18);
  ctx.lineTo(b.x, b.y + b.h);
  ctx.lineTo(b.x + b.w, b.y + b.h);
  ctx.closePath();
  ctx.fill();
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  b: Building,
  scale: number,
): void {
  const r = createRandom(b.id * 7919 + 13);
  const roof = ROOFS[Math.floor(r.next() * ROOFS.length)]!;
  const neon = NEON[Math.floor(r.next() * NEON.length)]!;
  // Fachada: uma fatia de baixo do terreno; prédio fundo, fachada alta.
  const facade = Math.round(
    Math.min(b.h - 40, Math.max(36, b.h * (0.22 + r.next() * 0.14))),
  );
  const roofH = b.h - facade;

  // Fachada.
  const fy = b.y + roofH;
  ctx.fillStyle = shade(roof, -0.38);
  ctx.fillRect(b.x, fy, b.w, facade);
  if (scale >= 0.5) drawWindows(ctx, b.x, fy, b.w, facade, r);
  // Térreo: loja com toldo colorido.
  const shop = Math.min(18, facade * 0.35);
  ctx.fillStyle = "rgba(255,214,140,0.55)";
  ctx.fillRect(b.x + 6, b.y + b.h - shop, b.w - 12, shop);
  ctx.fillStyle = neon;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(b.x + 4, b.y + b.h - shop - 5, b.w - 8, 6);
  ctx.globalAlpha = 1;
  // Letreiro vertical num canto da fachada.
  if (facade > 44 && r.next() < 0.7) {
    const sx = r.next() < 0.5 ? b.x + 8 : b.x + b.w - 20;
    glowRect(ctx, sx, fy + 6, 12, facade - shop - 14, neon);
  }

  // Telhado: borda (platibanda) clara, miolo mais escuro.
  ctx.fillStyle = shade(roof, 0.16);
  ctx.fillRect(b.x, b.y, b.w, roofH);
  ctx.fillStyle = roof;
  ctx.fillRect(b.x + 6, b.y + 6, b.w - 12, roofH - 10);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(b.x, fy - 3, b.w, 3);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(b.x, b.y, b.w, 2);
  if (scale >= 0.5)
    drawRoofStuff(ctx, b.x + 6, b.y + 6, b.w - 12, roofH - 10, r, neon);
}

function drawWindows(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: Random,
): void {
  const rows = Math.floor((h - 26) / 16);
  const cols = Math.floor((w - 12) / 15);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const lit = r.next() < 0.38;
      ctx.fillStyle = lit
        ? r.next() < 0.8
          ? "#ffd98c"
          : "#bfe8ff"
        : "#232c36";
      ctx.fillRect(x + 8 + i * 15, y + 5 + j * 16, 9, 10);
    }
  }
}

/** Coisas no telhado: ar-condicionado, caixa d'água, heliponto, jardim e outdoor. */
function drawRoofStuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: Random,
  neon: string,
): void {
  if (w < 30 || h < 30) return;
  const big = w >= 180 && h >= 180;
  if (big && r.next() < 0.45) {
    // Heliponto.
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rad = Math.min(w, h) * 0.3;
    ctx.fillStyle = "#4b4f55";
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e8e2d0";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#e8e2d0";
    const s = rad * 0.5;
    ctx.fillRect(cx - s * 0.6, cy - s, s * 0.3, 2 * s);
    ctx.fillRect(cx + s * 0.3, cy - s, s * 0.3, 2 * s);
    ctx.fillRect(cx - s * 0.6, cy - s * 0.15, s * 1.2, s * 0.3);
    return;
  }
  if (big && r.next() < 0.4) {
    // Jardim no telhado.
    ctx.fillStyle = "#4e6a3a";
    ctx.fillRect(x + w * 0.15, y + h * 0.15, w * 0.7, h * 0.7);
    for (let i = 0; i < 6; i++)
      tree(
        ctx,
        x + w * (0.2 + r.next() * 0.6),
        y + h * (0.2 + r.next() * 0.6),
        10,
        r,
      );
    return;
  }
  // Máquinas de ar-condicionado.
  const units = Math.floor((w * h) / 9000) + 1;
  for (let i = 0; i < Math.min(units, 8); i++) {
    const ux = x + 6 + r.next() * (w - 30);
    const uy = y + 6 + r.next() * (h - 26);
    ctx.fillStyle = "#b9bcbf";
    ctx.fillRect(ux, uy, 20, 14);
    ctx.fillStyle = "#7d8186";
    ctx.beginPath();
    ctx.arc(ux + 10, uy + 7, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(ux + 2, uy + 14, 20, 3);
  }
  // Caixa d'água.
  if (r.next() < 0.6) {
    const tx = x + 14 + r.next() * (w - 28);
    const ty = y + 14 + r.next() * (h - 28);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.arc(tx + 4, ty + 5, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c9c2b2";
    ctx.beginPath();
    ctx.arc(tx, ty, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8f887a";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Outdoor luminoso na beira do telhado, virado para a rua.
  if (w >= 90 && r.next() < 0.55) {
    const bw = Math.min(w * 0.7, 140);
    glowRect(ctx, x + (w - bw) / 2, y + h - 16, bw, 12, neon);
  }
}

/** Retângulo de neon: brilho em volta e miolo claro. */
function glowRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(x + 2, y + 2, w - 4, Math.max(1, h * 0.25));
}

// ------------------------------------------------------------------ comuns

function drawJoints(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  step: number,
): void {
  ctx.beginPath();
  for (let s = step; s < size; s += step) {
    ctx.moveTo(x + s, y);
    ctx.lineTo(x + s, y + size);
    ctx.moveTo(x, y + s);
    ctx.lineTo(x + size, y + s);
  }
  ctx.stroke();
}

/** Sorteio fixo por célula: o mesmo desenho em qualquer pedaço do cache. */
function cellRandom(x: number, y: number, salt: number): Random {
  return createRandom(
    ((x * 73856093) ^ (y * 19349663) ^ (salt * 83492791)) >>> 0,
  );
}

/** Clareia (amount > 0) ou escurece (amount < 0) uma cor "#rrggbb". */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number): number => {
    const v = (n >> shift) & 255;
    const target = amount > 0 ? 255 : 0;
    return Math.round(v + (target - v) * Math.abs(amount));
  };
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}

/** O retângulo da praça em volta de (x, y): as casas de praça ligadas a ela. */
export function plazaAround(city: City, x: number, y: number): Bounds {
  const t = city.tile;
  const at = (cx: number, cy: number): boolean =>
    cx >= 0 &&
    cy >= 0 &&
    cx < city.cols &&
    cy < city.cols &&
    city.tiles[cy * city.cols + cx] === TILE.plaza;
  const tx = Math.floor(x / t);
  const ty = Math.floor(y / t);
  let x0 = tx;
  let x1 = tx;
  let y0 = ty;
  let y1 = ty;
  while (at(x0 - 1, ty)) x0--;
  while (at(x1 + 1, ty)) x1++;
  while (at(tx, y0 - 1)) y0--;
  while (at(tx, y1 + 1)) y1++;
  return {
    left: x0 * t,
    top: y0 * t,
    right: (x1 + 1) * t,
    bottom: (y1 + 1) * t,
  };
}

export function octagonPath(map: Octagon, inset = 0): Path2D {
  const c = map.center;
  const h = map.half - inset;
  const d = map.diagonal - inset * Math.SQRT2;
  const k = d - h;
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
