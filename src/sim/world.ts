// O mundo e o passo da simulação. step() avança 1/60 s e é a única coisa que
// faz o tempo andar: a tela chama step() no ritmo dela, e o teste de
// equilíbrio chama milhares de vezes seguidas, sem tela.
//
// Os tempos da configuração (em segundos) viram contagens de passos inteiros.
// Somar 1/60 várias vezes acumula erro de arredondamento; contar passos não.

import { DEFAULT_CONFIG, GANG_IDS, type GameConfig } from "./config";
import {
  archerDamage,
  emptyUpgrades,
  firstAidRate,
  reward,
  spawnInterval,
  statsOf,
  unitDps,
  unitMaxHp,
  unitSpeed,
} from "./economy";
import { createArcade, updateArcade } from "./arcade";
import { SpatialGrid } from "./grid";
import { createCity, tileIndex } from "./city";
import { basePositions, clampToMap, createOctagon } from "./map";
import {
  createNavigator,
  pushOutOfBuildings,
  walkablePoint,
  waypoint,
} from "./nav";
import { createRandom } from "./random";
import type { Base, GangId, TargetRef, Unit, Vec, World } from "./types";
import { loseHiddenTargets } from "./vision";
import { hypot } from "./math";

export const STEPS_PER_SECOND = 60;

export function secondsToSteps(seconds: number): number {
  return Math.max(1, Math.round(seconds * STEPS_PER_SECOND));
}

/** Uma classe por gangue, sempre as mesmas: para os testes. */
const ONE_OF_EACH: World["classes"] = {
  green: "snake",
  gray: "wolf",
  purple: "bull",
  red: "dragon",
};

export function createWorld(
  seed: number,
  config: GameConfig = DEFAULT_CONFIG,
  classes: World["classes"] = ONE_OF_EACH,
): World {
  const map = createOctagon(config.map.size, config.map.cornerCut);
  const city = createCity(map, config.map.buildings);
  const positions = basePositions(map, config.map.baseOffset);
  const bases = {} as Record<GangId, Base>;
  for (const gang of GANG_IDS) {
    bases[gang] = {
      gang,
      x: positions[gang].x,
      y: positions[gang].y,
      hp: config.base.hp,
      maxHp: config.base.hp,
      destroyed: false,
      spawnCooldown: secondsToSteps(
        config.classes[classes[gang]].spawnInterval,
      ),
      archerCooldown: 0,
      lastHitBy: null,
    };
  }

  const world: World = {
    config,
    classes,
    map,
    city,
    nav: createNavigator(city),
    routes: new Map(),
    tick: 0,
    random: createRandom(seed),
    nextUnitId: 1,
    units: new Map(),
    bases,
    arcade: createArcade(city.landmark),
    eliminated: [],
    finished: false,
    winner: null,
    events: [],
    coins: { green: 0, gray: 0, purple: 0, red: 0 },
    upgrades: emptyUpgrades(),
  };

  for (const gang of GANG_IDS) {
    const starting = Math.min(
      statsOf(world, gang).startingUnits,
      config.unit.maxPerGang,
    );
    for (let i = 0; i < starting; i++) spawnUnit(world, gang);
  }
  return world;
}

/** Cria um boneco parado em (x, y). Usado no nascimento e nos testes. */
export function addUnit(
  world: World,
  gang: GangId,
  x: number,
  y: number,
): Unit {
  const hp = unitMaxHp(world, gang);
  const p = walkablePoint(
    world.map,
    world.city,
    x,
    y,
    world.config.unit.radius,
  );
  const unit: Unit = {
    id: world.nextUnitId++,
    gang,
    x: p.x,
    y: p.y,
    hp,
    maxHp: hp,
    order: { kind: "idle" },
    anchor: { x: p.x, y: p.y },
    punchCooldown: 0,
    lastHitBy: null,
  };
  world.units.set(unit.id, unit);
  return unit;
}

/** Se as bases já estão desmoronando pela pressão do tempo. */
export function pressureActive(world: World): boolean {
  return world.tick >= secondsToSteps(world.config.pressure.startSeconds);
}

/** Avança a simulação em um passo (1/60 s). */
export function step(world: World): void {
  world.events = [];
  if (world.finished) return;

  spawnUnits(world);
  const enemies = buildGangGrids(world);
  fireArchers(world, enemies);
  for (const unit of world.units.values()) {
    if (unit.hp > 0) actUnit(world, unit, enemies);
  }
  loseHiddenTargets(world);
  removeDead(world);
  updateBases(world);
  healNearBases(world);
  separateUnits(world, buildGrid(world, world.config.unit.radius * 4));
  keepUnitsInPlace(world);
  updateArcade(world, STEPS_PER_SECOND);
  checkElimination(world);
  world.tick++;
}

// ---------------------------------------------------------------- nascimento

function spawnUnits(world: World): void {
  const alive = countByGang(world);
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    if (base.destroyed) continue;
    if (base.spawnCooldown > 0) base.spawnCooldown--;
    // Com a gangue no limite, o próximo boneco fica pronto esperando uma vaga:
    // nasce no passo em que alguém morrer, sem recomeçar a contagem.
    if (
      base.spawnCooldown === 0 &&
      alive[gang] < world.config.unit.maxPerGang
    ) {
      spawnUnit(world, gang);
      base.spawnCooldown = secondsToSteps(spawnInterval(world, gang));
    }
  }
}

function countByGang(world: World): Record<GangId, number> {
  const alive = { green: 0, gray: 0, purple: 0, red: 0 };
  for (const unit of world.units.values()) if (unit.hp > 0) alive[unit.gang]++;
  return alive;
}

/** Nasce na frente da base (do lado do centro do mapa), num ponto sorteado. */
function spawnUnit(world: World, gang: GangId): Unit {
  const base = world.bases[gang];
  const { radius } = world.config.unit;
  const baseHalf = world.config.base.size / 2;
  const toCenterX = world.map.center - base.x;
  const toCenterY = world.map.center - base.y;
  const length = hypot(toCenterX, toCenterY) || 1;
  const ux = toCenterX / length;
  const uy = toCenterY / length;
  // Longe o bastante para não nascer dentro da base, mesmo na diagonal.
  const ahead = baseHalf * Math.SQRT2 + radius + 4;
  const sideways = (world.random.next() - 0.5) * world.config.base.size;
  return addUnit(
    world,
    gang,
    base.x + ux * ahead - uy * sideways,
    base.y + uy * ahead + ux * sideways,
  );
}

// ------------------------------------------------------------------ arqueiro

function fireArchers(world: World, enemies: GangGrids): void {
  const { range, interval } = world.config.archer;
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    if (base.destroyed) continue;
    if (base.archerCooldown > 0) base.archerCooldown--;
    if (base.archerCooldown > 0) continue;

    const target = nearest(
      base,
      queryEnemies(enemies, gang, base.x, base.y, range),
      (u) => u.gang !== gang,
    );
    if (!target) continue;
    target.hp -= archerDamage(world, gang);
    target.lastHitBy = gang;
    base.archerCooldown = secondsToSteps(interval);
    world.events.push({ kind: "arrow", from: gang, targetId: target.id });
  }
}

// ------------------------------------------------------------------- bonecos

type Target = Unit | Base;

function isUnit(target: Target): target is Unit {
  return "id" in target;
}

function actUnit(world: World, unit: Unit, enemies: GangGrids): void {
  if (unit.punchCooldown > 0) unit.punchCooldown--;
  const order = unit.order;

  switch (order.kind) {
    case "move":
      if (moveToward(world, unit, order.x, order.y, stepDistance(world, unit)))
        becomeIdle(unit);
      return;

    case "attack": {
      const target = resolveTarget(world, order.target);
      if (!target || target.gang === unit.gang) {
        becomeIdle(unit);
        return;
      }
      engage(world, unit, target);
      return;
    }

    case "attackMove": {
      // Sem coleira: quem está avançando não volta para trás por causa dela.
      const target = findNearbyEnemy(world, unit, enemies, false);
      if (target) engage(world, unit, target);
      else if (
        moveToward(world, unit, order.x, order.y, stepDistance(world, unit))
      )
        becomeIdle(unit);
      return;
    }

    case "idle": {
      const target = findNearbyEnemy(world, unit, enemies);
      if (target) engage(world, unit, target);
      else
        moveToward(
          world,
          unit,
          unit.anchor.x,
          unit.anchor.y,
          stepDistance(world, unit),
        );
      return;
    }
  }
}

/** Soca se estiver no alcance; senão, anda até o alvo. */
function engage(world: World, unit: Unit, target: Target): void {
  const { punchReach } = world.config.unit;
  const gap = gapTo(world, unit, target);
  if (gap <= punchReach) {
    if (unit.punchCooldown === 0) punch(world, unit, target);
    return;
  }
  // Para um pouco antes de encostar, para não entrar no alvo.
  const distance = Math.min(stepDistance(world, unit), gap - punchReach / 2);
  moveToward(
    world,
    unit,
    target.x,
    target.y,
    distance,
    isUnit(target) ? undefined : target,
  );
}

function punch(world: World, unit: Unit, target: Target): void {
  const { punchInterval } = world.config.unit;
  target.hp -= unitDps(world, unit.gang) * punchInterval;
  target.lastHitBy = unit.gang;
  unit.punchCooldown = secondsToSteps(punchInterval);
  const ref: TargetRef = isUnit(target)
    ? { kind: "unit", id: target.id }
    : { kind: "base", gang: target.gang };
  world.events.push({ kind: "punch", attackerId: unit.id, target: ref });
}

/**
 * O inimigo mais perto, boneco ou base, ao alcance da vista. Um boneco parado
 * que já se afastou demais do seu lugar para de perseguir e volta.
 */
function findNearbyEnemy(
  world: World,
  unit: Unit,
  enemies: GangGrids,
  leashed = true,
): Target | undefined {
  const { aggroRange, leashRange, radius } = world.config.unit;
  if (
    leashed &&
    hypot(unit.x - unit.anchor.x, unit.y - unit.anchor.y) > leashRange
  )
    return undefined;

  let best: Target | undefined;
  let bestGap = Infinity;
  let bestSq = Infinity;
  for (const other of queryEnemies(
    enemies,
    unit.gang,
    unit.x,
    unit.y,
    aggroRange + radius,
  )) {
    if (other.gang === unit.gang || other.hp <= 0) continue;
    // Claramente mais longe que o melhor até aqui: nem calcula a raiz.
    const dx = other.x - unit.x;
    const dy = other.y - unit.y;
    if (dx * dx + dy * dy > bestSq) continue;
    const gap = gapTo(world, unit, other);
    if (gap < bestGap) {
      best = other;
      bestGap = gap;
      bestSq = (dx * dx + dy * dy) * 1.000001;
    }
  }
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    if (gang === unit.gang || base.destroyed) continue;
    const gap = gapTo(world, unit, base);
    if (gap <= aggroRange && gap < bestGap) {
      best = base;
      bestGap = gap;
    }
  }
  return bestGap <= aggroRange ? best : undefined;
}

function resolveTarget(world: World, ref: TargetRef): Target | undefined {
  if (ref.kind === "unit") {
    const unit = world.units.get(ref.id);
    return unit && unit.hp > 0 ? unit : undefined;
  }
  const base = world.bases[ref.gang];
  return base.destroyed ? undefined : base;
}

/** Espaço livre entre as bordas do boneco e do alvo (0 = encostados). */
function gapTo(world: World, unit: Unit, target: Target): number {
  const { radius } = world.config.unit;
  if (isUnit(target)) {
    return hypot(target.x - unit.x, target.y - unit.y) - 2 * radius;
  }
  const half = world.config.base.size / 2;
  const dx = Math.max(Math.abs(unit.x - target.x) - half, 0);
  const dy = Math.max(Math.abs(unit.y - target.y) - half, 0);
  return hypot(dx, dy) - radius;
}

function becomeIdle(unit: Unit): void {
  unit.order = { kind: "idle" };
  unit.anchor = { x: unit.x, y: unit.y };
}

function stepDistance(world: World, unit: Unit): number {
  return unitSpeed(world, unit.gang) / STEPS_PER_SECOND;
}

/**
 * Anda até distance na direção do ponto. Devolve true se chegou.
 * Primeiro escolhe o trecho pelas ruas (routeStep): o destino, se dá para ir
 * reto, ou um ponto do caminho que contorna os prédios. Depois, se uma base
 * estiver nesse trecho, vai até a quina dela que dá o caminho mais curto.
 * As bases ficam em praças abertas, então contorná-las assim basta.
 * ignore é a base que o boneco quer socar.
 */
function moveToward(
  world: World,
  unit: Unit,
  x: number,
  y: number,
  distance: number,
  ignore?: Base,
): boolean {
  const next = routeStep(world, unit, x, y);
  const waypoint = detourAroundBases(world, unit, next.x, next.y, ignore);
  if (waypoint) {
    stepToward(unit, waypoint.x, waypoint.y, distance);
    return false;
  }
  const arrived = stepToward(unit, next.x, next.y, distance);
  return arrived && next.x === x && next.y === y;
}

/** Quantos passos um trecho de caminho vale antes de ser recalculado. */
const ROUTE_STEPS = 30;
/** Indo direto, recalcula mais cedo: o alvo pode ter dobrado uma esquina. */
const DIRECT_STEPS = 15;
/** Perto assim do ponto do trecho, já calcula o próximo. */
const ROUTE_REACHED = 12;

/** O ponto para onde andar agora, a caminho de (x, y), pelas ruas. */
function routeStep(world: World, unit: Unit, x: number, y: number): Vec {
  // Sem prédios, sempre dá para ir reto.
  if (world.city.buildings.length === 0) return { x, y };
  const goal = tileIndex(world.city, x, y);
  const route = world.routes.get(unit.id);
  if (route && route.goal === goal && world.tick < route.until) {
    if (route.direct) return { x, y };
    const left = hypot(route.point.x - unit.x, route.point.y - unit.y);
    if (left > ROUTE_REACHED) return route.point;
  }
  const { radius } = world.config.unit;
  // Um pixel a menos que o raio: quem acabou de ser empurrado para fora de
  // um prédio fica encostado nele, e isso não pode contar como "tapado".
  const p = waypoint(world.nav, unit, { x, y }, radius - 1);
  const direct = p.x === x && p.y === y;
  world.routes.set(unit.id, {
    goal,
    point: direct ? p : clampToMap(world.map, p.x, p.y, radius),
    direct,
    until: world.tick + (direct ? DIRECT_STEPS : ROUTE_STEPS),
  });
  return direct
    ? { x, y }
    : (world.routes.get(unit.id) as { point: Vec }).point;
}

function detourAroundBases(
  world: World,
  unit: Unit,
  x: number,
  y: number,
  ignore?: Base,
): Vec | undefined {
  const blockHalf = world.config.base.size / 2 + world.config.unit.radius;
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    if (base.destroyed || base === ignore) continue;
    if (
      !segmentCrossesSquare(unit.x, unit.y, x, y, base.x, base.y, blockHalf)
    ) {
      continue;
    }
    // Quinas um pouco para fora, para o trecho até elas não cruzar a base.
    const h = blockHalf + 2;
    let best: Vec | undefined;
    let bestLength = Infinity;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const corner = { x: base.x + sx * h, y: base.y + sy * h };
      // A quina onde ele já está não serve: precisa ir para a próxima.
      if (hypot(corner.x - unit.x, corner.y - unit.y) < 1) continue;
      if (
        segmentCrossesSquare(
          unit.x,
          unit.y,
          corner.x,
          corner.y,
          base.x,
          base.y,
          blockHalf,
        )
      ) {
        continue; // quina do outro lado da base
      }
      // Se da quina ainda não dá para ver o destino, vai ter que passar por
      // mais uma quina: soma o lado da base. Sem essa conta, o boneco fica
      // indo e voltando entre duas quinas.
      const hidden = segmentCrossesSquare(
        corner.x,
        corner.y,
        x,
        y,
        base.x,
        base.y,
        blockHalf,
      );
      const length =
        hypot(corner.x - unit.x, corner.y - unit.y) +
        hypot(x - corner.x, y - corner.y) +
        (hidden ? 2 * h : 0);
      if (length < bestLength) {
        best = corner;
        bestLength = length;
      }
    }
    if (best) return best;
  }
  return undefined;
}

/** Se o segmento de (x0, y0) a (x1, y1) passa por dentro do quadrado (método das faixas). */
function segmentCrossesSquare(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  half: number,
): boolean {
  const left = cx - half;
  const right = cx + half;
  const top = cy - half;
  const bottom = cy + half;
  // O trecho inteiro de um lado só do quadrado não cruza. É quase sempre
  // assim, e esta conta roda para cada boneco e cada base em todo passo.
  if (
    (x0 <= left && x1 <= left) ||
    (x0 >= right && x1 >= right) ||
    (y0 <= top && y1 <= top) ||
    (y0 >= bottom && y1 >= bottom)
  )
    return false;
  let enter = 0;
  let exit = 1;
  const dx = x1 - x0;
  if (dx !== 0) {
    const a = (left - x0) / dx;
    const b = (right - x0) / dx;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  const dy = y1 - y0;
  if (dy !== 0) {
    const a = (top - y0) / dy;
    const b = (bottom - y0) / dy;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  // Raspar a borda não conta: só cruzar por dentro.
  return exit - enter > 1e-6;
}

function stepToward(
  unit: Unit,
  x: number,
  y: number,
  distance: number,
): boolean {
  const dx = x - unit.x;
  const dy = y - unit.y;
  const remaining = hypot(dx, dy);
  if (remaining <= distance) {
    unit.x = x;
    unit.y = y;
    return true;
  }
  if (distance > 0) {
    unit.x += (dx / remaining) * distance;
    unit.y += (dy / remaining) * distance;
  }
  return false;
}

// ------------------------------------------------------- mortes e fim de jogo

function removeDead(world: World): void {
  const dead = [...world.units.values()].filter((u) => u.hp <= 0);
  for (const unit of dead) {
    world.units.delete(unit.id);
    world.routes.delete(unit.id);
    if (unit.lastHitBy)
      reward(
        world,
        unit.lastHitBy,
        statsOf(world, unit.gang).bounty,
        unit.x,
        unit.y,
      );
    world.events.push({
      kind: "unitDied",
      id: unit.id,
      gang: unit.gang,
      x: unit.x,
      y: unit.y,
    });
  }
}

function updateBases(world: World): void {
  const collapsing = pressureActive(world);
  for (const gang of GANG_IDS) {
    const base = world.bases[gang];
    if (base.destroyed) continue;
    // Quem derrubou na porrada leva o bônus. Se foi a pressão do tempo que
    // deu o último pedaço, ninguém leva.
    const by = base.hp <= 0 ? base.lastHitBy : null;
    if (collapsing)
      base.hp -=
        base.maxHp / (world.config.pressure.collapseSeconds * STEPS_PER_SECOND);
    if (base.hp > 0) continue;
    base.hp = 0;
    base.destroyed = true;
    world.events.push({ kind: "baseDestroyed", gang, by });
    if (by) reward(world, by, world.config.economy.baseBounty, base.x, base.y);
  }
}

/** Primeiros socorros: bonecos perto da própria base recuperam vida. */
function healNearBases(world: World): void {
  const radius = world.config.economy.firstAidRadius;
  for (const unit of world.units.values()) {
    const rate = firstAidRate(world, unit.gang);
    if (rate <= 0 || unit.hp >= unit.maxHp) continue;
    const base = world.bases[unit.gang];
    if (base.destroyed) continue;
    if (hypot(unit.x - base.x, unit.y - base.y) > radius) continue;
    unit.hp = Math.min(unit.maxHp, unit.hp + rate / STEPS_PER_SECOND);
  }
}

/** Uma gangue cai quando não tem base nem bonecos. Vence a última de pé. */
function checkElimination(world: World): void {
  const alive = new Set<GangId>();
  for (const unit of world.units.values()) alive.add(unit.gang);

  for (const gang of GANG_IDS) {
    if (world.eliminated.includes(gang)) continue;
    if (world.bases[gang].destroyed && !alive.has(gang)) {
      world.eliminated.push(gang);
      world.events.push({ kind: "gangEliminated", gang });
    }
  }

  const standing = GANG_IDS.filter((g) => !world.eliminated.includes(g));
  if (standing.length <= 1) {
    world.finished = true;
    world.winner = standing[0] ?? null;
  }
}

// ----------------------------------------------------------- empurra-empurra

/** Bonecos encostados se afastam, para o grupo não virar uma pilha num ponto só. */
function separateUnits(world: World, grid: SpatialGrid<Unit>): void {
  const minDistance = world.config.unit.radius * 2;
  for (const a of world.units.values()) {
    for (const b of grid.query(a.x, a.y, minDistance)) {
      if (b.id <= a.id) continue; // cada par uma vez só
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = hypot(dx, dy);
      if (distance >= minDistance) continue;
      // Dois bonecos no mesmo ponto exato: empurra numa direção fixa.
      const nx = distance > 0 ? dx / distance : 1;
      const ny = distance > 0 ? dy / distance : 0;
      const push = (minDistance - distance) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

/** Ninguém atravessa uma base de pé, entra num prédio nem sai do mapa. */
function keepUnitsInPlace(world: World): void {
  const { radius } = world.config.unit;
  const limit = world.config.base.size / 2 + radius;
  for (const unit of world.units.values()) {
    for (const gang of GANG_IDS) {
      const base = world.bases[gang];
      if (base.destroyed) continue;
      const dx = unit.x - base.x;
      const dy = unit.y - base.y;
      const overlapX = limit - Math.abs(dx);
      const overlapY = limit - Math.abs(dy);
      if (overlapX <= 0 || overlapY <= 0) continue;
      // Sai pelo lado em que está menos enfiado.
      if (overlapX < overlapY) unit.x = base.x + (dx < 0 ? -limit : limit);
      else unit.y = base.y + (dy < 0 ? -limit : limit);
    }
    const out = pushOutOfBuildings(world.city, unit, radius);
    const p = clampToMap(world.map, out.x, out.y, radius);
    unit.x = p.x;
    unit.y = p.y;
  }
}

// ------------------------------------------------------------------- comuns

/**
 * O tamanho do quadrado acompanha o raio de busca. Para achar inimigos (até
 * 150 px), quadrados grandes; para o empurra-empurra (16 px), pequenos. Usar
 * quadrados grandes no empurra-empurra faria cada boneco se comparar com
 * centenas de outros quando o grupo está apertado.
 */
/** Uma grade por gangue: quem procura inimigo não perde tempo com os aliados. */
type GangGrids = Record<GangId, SpatialGrid<Unit>>;

function buildGangGrids(world: World): GangGrids {
  const size = world.config.unit.aggroRange;
  const grids = {} as GangGrids;
  for (const gang of GANG_IDS) grids[gang] = new SpatialGrid<Unit>(size);
  for (const unit of world.units.values()) grids[unit.gang].insert(unit);
  return grids;
}

function queryEnemies(
  grids: GangGrids,
  gang: GangId,
  x: number,
  y: number,
  radius: number,
): Unit[] {
  const found: Unit[] = [];
  for (const other of GANG_IDS) {
    if (other !== gang) grids[other].query(x, y, radius, found);
  }
  return found;
}

function buildGrid(world: World, cellSize: number): SpatialGrid<Unit> {
  const grid = new SpatialGrid<Unit>(cellSize);
  for (const unit of world.units.values()) grid.insert(unit);
  return grid;
}

function nearest(
  from: { x: number; y: number },
  candidates: Unit[],
  accept: (unit: Unit) => boolean,
): Unit | undefined {
  let best: Unit | undefined;
  let bestDistance = Infinity;
  for (const unit of candidates) {
    if (unit.hp <= 0 || !accept(unit)) continue;
    const distance = hypot(unit.x - from.x, unit.y - from.y);
    if (distance < bestDistance) {
      best = unit;
      bestDistance = distance;
    }
  }
  return best;
}
