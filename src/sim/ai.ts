// IA das gangues. Ela joga com as mesmas ordens do jogador (moveUnits,
// attackMove e attack) e não ganha nenhuma vantagem escondida. Fica no motor,
// e não na tela, porque o teste de equilíbrio (entrega 7) roda milhares de
// partidas só com IAs, sem tela.
//
// A cada decisão (no nível normal, 1 por segundo), a IA olha o mapa e escolhe, nesta ordem:
// 1. defender: inimigo perto da base. Vai só quem é preciso para vencer; o
//    resto do exército segue para as decisões abaixo;
// 2. fliperama: um bando toma o prédio do centro e fica de guarda;
// 3. recuar: a briga da linha de frente está perdida;
// 4. atacar: manda os reforços para o alvo;
// 5. juntar: reúne os bonecos na frente da base e, quando estiver forte o
//    bastante, escolhe um alvo e passa a atacar. Para atacar uma base de pé,
//    exige força extra, a não ser que outra gangue já esteja cercando a
//    mesma base; e todos tendem a ir contra quem estiver disparado na frente.
// Antes disso, passa na loja: junta moedas para o item de que mais gosta e
// compra quando dá.

import { arcadeDoor, inArcadeZone, rivalsNearArcade } from "./arcade";
import { attackMove, moveUnits } from "./commands";
import {
  GANG_IDS,
  UPGRADE_IDS,
  type AiLevel,
  type Difficulty,
  type GameConfig,
  type UpgradeId,
} from "./config";
import { buyUpgrade, nextOffer, unitDps, unitMaxHp } from "./economy";
import type { GangId, Unit, Vec, World } from "./types";
import { inBlackout, sightOf, type Sight } from "./vision";
import { secondsToSteps } from "./world";
import { hypot, pow } from "./math";

export type AiMode = "gather" | "attack" | "retreat";

export type AiSettings = GameConfig["ai"] & AiLevel;

export type Ai = {
  gang: GangId;
  /** Números desta IA: a parte comum mais a do nível escolhido. */
  settings: AiSettings;
  /** A gangue do jogador humano, se houver (o nível muda o foco nela). */
  player: GangId | null;
  mode: AiMode;
  /** Gangue que está sendo atacada. */
  target: GangId | null;
  /** O jeito desta IA: quanto da força do alvo ela precisa para atacar. */
  attackRatio: number;
  /** Bonecos (ids) que estão cuidando do fliperama, fora do exército. */
  crew: Set<number>;
  /** Pesos da escolha do alvo, sorteados com a personalidade. */
  greed: number;
  homeliness: number;
  /** Quanto esta IA gosta de cada linha da loja. */
  shopWeights: Record<UpgradeId, number>;
  /** O que ela enxerga agora, refeito a cada decisão. */
  sight: Sight;
  /** Às escuras: a última vez que viu cada gangue, onde e com que força. */
  lastSeen: Partial<Record<GangId, { at: Vec; power: number }>>;
  /** Às escuras, em que ponto da ronda ela está. */
  patrol: number;
};

export function createAi(
  world: World,
  gang: GangId,
  difficulty: Difficulty = "normal",
  player: GangId | null = null,
): Ai {
  const level = world.config.aiLevels[difficulty];
  // Sem esta checagem, um nível desconhecido deixaria a IA sem tempo de
  // reação (NaN) e ela nunca decidiria nada, sem dar erro.
  if (!level) throw new Error(`Dificuldade desconhecida: ${difficulty}`);
  const settings = { ...world.config.ai, ...level };
  const { attackRatioMin, attackRatioMax } = settings;
  // A personalidade é sorteada pela semente: cada partida tem IAs com jeitos
  // diferentes, e a mesma semente repete as mesmas IAs.
  const traits = world.config.personality;
  const pick = ([min, max]: readonly [number, number]): number =>
    min + world.random.next() * (max - min);
  const attackRatio =
    (attackRatioMin + world.random.next() * (attackRatioMax - attackRatioMin)) *
    pick(traits.caution);
  const greed = pick(traits.greed);
  const homeliness = pick(traits.homeliness);
  settings.reinforceBatch = Math.max(
    2,
    Math.round(settings.reinforceBatch * pick(traits.patience)),
  );
  settings.retreatRatio *= pick(traits.stubbornness);
  // A gananciosa puxa para o ataque; a caseira, para a defesa e a base.
  const base = settings.shopWeights;
  const shopWeights: Record<UpgradeId, number> = {
    attack: base.attack * greed,
    defense: base.defense * homeliness,
    speed: base.speed,
    recruit: base.recruit,
    wall: base.wall * homeliness,
    watchmen: base.watchmen * homeliness,
    firstAid: base.firstAid * homeliness,
  };
  return {
    gang,
    settings,
    player,
    mode: "gather",
    target: null,
    crew: new Set(),
    attackRatio,
    greed,
    homeliness,
    shopWeights,
    sight: () => 1,
    lastSeen: {},
    // Cada gangue começa a ronda por um canto.
    patrol: 2 * GANG_IDS.indexOf(gang) + 1,
  };
}

/** Chamar antes de cada step(). Só decide de tempos em tempos. */
export function updateAi(world: World, ai: Ai): void {
  if (world.finished || world.eliminated.includes(ai.gang)) return;
  const interval = secondsToSteps(ai.settings.thinkInterval);
  // Cada gangue decide num passo diferente, para não pesar tudo de uma vez.
  const offset = Math.floor(
    (GANG_IDS.indexOf(ai.gang) * interval) / GANG_IDS.length,
  );
  if ((world.tick + offset) % interval !== 0) return;
  think(world, ai);
}

/**
 * Força de um grupo: vida total × dano total. É a lei quadrática de
 * Lanchester: numa briga, vence o lado com o maior produto. Assim a IA
 * compara direito 10 bonecos fracos com 3 fortes.
 */
export function power(world: World, units: readonly Unit[]): number {
  let hp = 0;
  let dps = 0;
  for (const unit of units) {
    hp += unit.hp;
    dps += unitDps(world, unit.gang);
  }
  return hp * dps;
}

function think(world: World, ai: Ai): void {
  shop(world, ai);
  look(world, ai);
  const all = unitsOf(world, ai.gang);
  if (all.length === 0) return;
  const rally = rallyPoint(world, ai, all);

  // Quem foi defender já tem ordem; as decisões abaixo são para os outros.
  const defenders = defend(world, ai, all);
  const free = defenders.size ? all.filter((u) => !defenders.has(u)) : all;
  const crew = holdArcade(world, ai, free, rally);
  const mine = crew.size ? free.filter((u) => !crew.has(u)) : free;
  if (mine.length === 0) return;

  if (ai.mode === "attack") {
    if (!ai.target || world.eliminated.includes(ai.target)) {
      ai.mode = "gather";
      ai.target = null;
      // Quem ainda ia para o alvo antigo volta para o ponto de encontro
      // (brigando com quem cruzar), em vez de seguir até um lugar vazio.
      const advancing = mine.filter(
        (u) => u.order.kind === "attackMove" || u.order.kind === "attack",
      );
      if (advancing.length) attackMove(world, ids(advancing), rally.x, rally.y);
    } else {
      if (losingBattle(world, ai, mine)) {
        ai.mode = "retreat";
        moveUnits(world, ids(mine), rally.x, rally.y);
        return;
      }
      pressAttack(world, ai, ai.target, mine, rally);
      return;
    }
  }

  if (ai.mode === "retreat") {
    const c = centroid(mine);
    if (distance(c, rally) > ai.settings.defenseRadius / 2) {
      // Quem chegou ou parou no caminho volta a andar para casa.
      const stopped = mine.filter((u) => u.order.kind === "idle");
      if (stopped.length) moveUnits(world, ids(stopped), rally.x, rally.y);
      return;
    }
    ai.mode = "gather";
    ai.target = null;
  }

  gather(world, ai, mine, rally);
}

// ------------------------------------------------------------- situações

/**
 * Inimigos perto da base: chama do mais perto para o mais longe, até a força
 * bastar, e devolve quem foi chamado. Antes ia o exército inteiro, e um
 * boneco inimigo sozinho bastava para desfazer qualquer ataque.
 */
function defend(world: World, ai: Ai, mine: Unit[]): ReadonlySet<Unit> {
  const base = world.bases[ai.gang];
  if (base.destroyed) return new Set();
  const { defenseRadius, homeDefense, awayDefense } = ai.settings;
  const threats = enemies(world, ai).filter(
    (u) => distance(u, base) <= defenseRadius,
  );
  if (threats.length === 0) return new Set();

  // O destino é um inimigo de verdade (o mais perto do meio deles). O meio em
  // si pode cair dentro da própria base, quando ela está cercada.
  const middle = centroid(threats);
  const to = threats.reduce((a, b) =>
    distance(b, middle) < distance(a, middle) ? b : a,
  );
  const threat = power(world, threats);
  const closest = mine
    .map((unit) => ({ unit, home: distance(unit, base) }))
    .sort((a, b) => a.home - b.home);
  const defenders = new Set<Unit>();
  let hp = 0;
  let dps = 0;
  for (const { unit, home } of closest) {
    const margin = home <= defenseRadius * 2 ? homeDefense : awayDefense;
    if (hp * dps >= threat * margin) break;
    defenders.add(unit);
    hp += unit.hp;
    dps += unitDps(world, unit.gang);
  }
  // Precisou de todo mundo: o ataque acabou.
  if (defenders.size === mine.length) {
    ai.mode = "gather";
    ai.target = null;
  }
  attackMove(world, ids([...defenders]), to.x, to.y);
  return defenders;
}

/**
 * O fliperama. A IA separa um bando do tamanho certo para vencer quem está
 * lá (no máximo uma parte do exército), toma o prédio e fica de guarda. Se
 * chega uma força bem maior, o bando volta para casa.
 */
function holdArcade(
  world: World,
  ai: Ai,
  mine: Unit[],
  rally: Vec,
): ReadonlySet<Unit> {
  const { arcade } = world;
  const none: ReadonlySet<Unit> = new Set();
  // Sem base não nasce mais ninguém: o que resta é brigar.
  if (!arcade || world.bases[ai.gang].destroyed) {
    ai.crew.clear();
    return none;
  }
  const { arcadeShare, arcadeRatio, battleRadius, retreatRatio } = ai.settings;
  const { x, y, w, h } = arcade.building;
  const arcadeCenter = { x: x + w / 2, y: y + h / 2 };
  const crew = mine.filter((u) => ai.crew.has(u.id));
  const rivals = rivalsNearArcade(world, ai.gang, battleRadius).filter(
    (u) => ai.sight(u) > 0,
  );
  const threat = power(world, rivals);

  if (crew.length && threat > power(world, crew) * retreatRatio) {
    moveUnits(world, ids(crew), rally.x, rally.y);
    ai.crew.clear();
    return none;
  }

  // Reforça até bastar: para tomar, uns 12 s de produção; e sempre com folga
  // sobre quem está lá.
  const stats = world.config.gangs[ai.gang];
  const enough = Math.ceil(12 / stats.spawnInterval);
  const wanted = (group: readonly Unit[]): boolean =>
    group.length < enough || power(world, group) < threat * arcadeRatio;
  if (wanted(crew)) {
    const limit = Math.floor(mine.length * arcadeShare);
    const reserves = mine
      .filter((u) => !ai.crew.has(u.id) && u.order.kind === "idle")
      .sort((a, b) => distance(a, arcadeCenter) - distance(b, arcadeCenter));
    const next = [...crew];
    for (const unit of reserves) {
      if (next.length >= limit || !wanted(next)) break;
      next.push(unit);
    }
    // Só sai de casa se o grupo der conta: aos poucos, morreria no caminho.
    if (!wanted(next)) crew.splice(0, crew.length, ...next);
  }
  if (crew.length === 0) {
    ai.crew.clear();
    return none;
  }
  ai.crew = new Set(ids(crew));

  const waiting = crew.filter((u) => u.order.kind === "idle");
  if (arcade.contested) {
    // Rivais dos dois lados do prédio não se enxergam: vai atrás deles.
    const intruder = rivals.find((u) => inArcadeZone(world, u));
    if (intruder && waiting.length)
      attackMove(world, ids(waiting), intruder.x, intruder.y);
  } else {
    const door = arcadeDoor(arcade, world.bases[ai.gang]);
    const away = waiting.filter((u) => !inArcadeZone(world, u));
    if (away.length) attackMove(world, ids(away), door.x, door.y);
  }
  return new Set(crew);
}

/** A linha de frente está apanhando de uma força bem maior? */
function losingBattle(world: World, ai: Ai, mine: Unit[]): boolean {
  const front = mine.filter(
    (u) => u.order.kind === "attackMove" || u.order.kind === "attack",
  );
  if (front.length === 0) return false;
  const { battleRadius, retreatRatio } = ai.settings;
  const c = centroid(front);
  const near = enemies(world, ai).filter((u) => distance(u, c) <= battleRadius);
  return power(world, near) > power(world, front) * retreatRatio;
}

/**
 * Mantém o ataque. Quem parou longe de casa volta a avançar na hora. Os
 * reforços que nascem esperam no ponto de encontro e só saem em grupo:
 * um boneco atravessando o mapa sozinho morre no caminho.
 */
function pressAttack(
  world: World,
  ai: Ai,
  target: GangId,
  mine: Unit[],
  rally: Vec,
): void {
  const { defenseRadius, reinforceBatch } = ai.settings;
  const atHome = (u: Unit): boolean => distance(u, rally) <= defenseRadius;
  const reserves = mine.filter((u) => u.order.kind === "idle" && atHome(u));
  const sendReserves = reserves.length >= reinforceBatch;
  const loose = reserves.filter((u) => distance(u, rally) > 200);
  if (!sendReserves && loose.length)
    moveUnits(world, ids(loose), rally.x, rally.y);

  const base = world.bases[target];
  // Com a base de pé, o destino é fixo: só quem está parado recebe ordem.
  // Sem a base, o alvo são os bonecos dela, que se mexem: todos seguem.
  const going = mine.filter((u) =>
    atHome(u) && u.order.kind === "idle"
      ? sendReserves
      : base.destroyed || u.order.kind === "idle",
  );
  if (going.length === 0) return;
  const to = whereIs(world, ai, target);
  attackMove(world, ids(going), to.x, to.y);
}

/** Junta os bonecos e decide se já dá para atacar alguém. */
function gather(world: World, ai: Ai, mine: Unit[], rally: Vec): void {
  const loose = mine.filter(
    (u) => u.order.kind === "idle" && distance(u, rally) > 200,
  );
  if (loose.length) moveUnits(world, ids(loose), rally.x, rally.y);

  const ours = power(world, mine);
  if (ours < minimumArmy(world, ai)) return;

  const base = world.bases[ai.gang];
  const home = base.destroyed ? centroid(mine) : base;
  const leader = leaderOf(world, ai);
  const { siegeRatio, joinFocus, leaderFocus, fullArmy } = ai.settings;
  const full = mine.length >= world.config.unit.maxPerGang * fullArmy;
  let best: { gang: GangId; score: number } | undefined;
  for (const gang of GANG_IDS) {
    if (gang === ai.gang || world.eliminated.includes(gang)) continue;
    const theirPower = strengthOf(world, ai, gang);
    const base = world.bases[gang];

    // Base de pé pede força extra. Mas se outra gangue já está batendo
    // nela, a força dessa gangue conta a favor: é uma aliança de fato,
    // sem combinar nada, só olhando o mapa.
    const allies = base.destroyed ? 0 : siegeHelp(world, ai, gang);
    const needed =
      theirPower * ai.attackRatio * (base.destroyed ? 1 : siegeRatio);
    if (ours + allies < needed && !full) continue;

    // Prefere quem está fraco e perto, quem já está sendo cercado e o líder.
    const where = whereIs(world, ai, gang);
    let score =
      pow(ours / (theirPower + 1), ai.greed) /
      pow(0.5 + distance(home, where) / world.map.size, ai.homeliness);
    if (allies > 0) score *= joinFocus;
    if (gang === leader) score *= leaderFocus;
    if (gang === ai.player) score *= ai.settings.playerFocus;
    if (!best || score > best.score) best = { gang, score };
  }
  if (!best) return;

  ai.mode = "attack";
  ai.target = best.gang;
  // Na largada, vão todos juntos.
  const to = whereIs(world, ai, best.gang);
  attackMove(world, ids(mine), to.x, to.y);
}

/**
 * Escolhe o item com o maior peso ÷ preço, entre tudo o que ainda está à
 * venda, e compra se já tiver as moedas. Se não tiver, guarda: não gasta
 * no item barato da vez, senão nunca chegaria nos caros.
 */
function shop(world: World, ai: Ai): void {
  let wanted: UpgradeId | null = null;
  let bestScore = 0;
  for (const id of UPGRADE_IDS) {
    const offer = nextOffer(world, ai.gang, id);
    if (!offer) continue;
    // Sem base, melhoria de base não serve para nada.
    if (world.bases[ai.gang].destroyed && isBaseUpgrade(id)) continue;
    const score = ai.shopWeights[id] / offer.price;
    if (score > bestScore) {
      wanted = id;
      bestScore = score;
    }
  }
  if (wanted) buyUpgrade(world, ai.gang, wanted);
}

function isBaseUpgrade(id: UpgradeId): boolean {
  return (
    id === "wall" || id === "watchmen" || id === "firstAid" || id === "recruit"
  );
}

// ------------------------------------------------------- o que a IA enxerga
// No modo normal, ela vê tudo, como o jogador. Às escuras, só o que está
// perto dos bonecos e da base dela; o resto é lembrança ou palpite.

function look(world: World, ai: Ai): void {
  if (!inBlackout(world)) return;
  ai.sight = sightOf(world, [ai.gang]);
  for (const gang of GANG_IDS) {
    if (gang === ai.gang) continue;
    const seen = unitsOf(world, gang).filter((u) => ai.sight(u) > 0);
    if (seen.length)
      ai.lastSeen[gang] = { at: centroid(seen), power: power(world, seen) };
  }
}

function enemies(world: World, ai: Ai): Unit[] {
  return [...world.units.values()].filter(
    (u) => u.gang !== ai.gang && ai.sight(u) > 0,
  );
}

/** Parte do que uma gangue já produziu que a IA imagina ainda estar de pé. */
const GUESS_ALIVE = 0.4;

/** A força de uma gangue: a de verdade ou, às escuras, a que dá para supor. */
function strengthOf(world: World, ai: Ai, gang: GangId): number {
  if (gang === ai.gang || !inBlackout(world))
    return power(world, unitsOf(world, gang));
  const seen = ai.lastSeen[gang]?.power ?? 0;
  if (world.bases[gang].destroyed) return seen;
  // Todo mundo sabe em que ritmo cada gangue cresce.
  const { spawnInterval, startingUnits } = world.config.gangs[gang];
  const made = startingUnits + world.tick / secondsToSteps(spawnInterval);
  const alive = Math.min(made * GUESS_ALIVE, world.config.unit.maxPerGang);
  const guess = alive * unitMaxHp(world, gang) * (alive * unitDps(world, gang));
  return Math.max(seen, guess);
}

/** Para onde ir atrás de uma gangue: a base dela ou, sem base, os bonecos. */
function whereIs(world: World, ai: Ai, gang: GangId): Vec {
  const base = world.bases[gang];
  if (!base.destroyed) return base;
  const known = unitsOf(world, gang).filter((u) => ai.sight(u) > 0);
  if (known.length) return centroid(known);
  const last = ai.lastSeen[gang];
  // Já chegou lá e não tinha ninguém: esquece e sai procurando. Basta ver um
  // pouco do lugar: o meio de um bando pode cair dentro de um prédio.
  if (last && ai.sight(last.at) === 0) return last.at;
  delete ai.lastSeen[gang];
  return nextStop(world, ai);
}

/**
 * A ronda atrás de quem se esconde: o centro, as praças das bases e as
 * avenidas entre elas. Só passa para o ponto seguinte depois de ver o atual.
 * Trocar por tempo não serve: um exército grande leva mais para atravessar a
 * cidade do que o prazo, e ficava indo e voltando sem chegar a lugar nenhum.
 */
function nextStop(world: World, ai: Ai): Vec {
  const { center } = world.map;
  const { green, gray, purple, red } = world.bases;
  const stops: Vec[] = [
    // Na frente do fliperama: dentro dele ninguém chega.
    { x: center, y: center + 320 },
    green,
    { x: center, y: green.y },
    gray,
    { x: gray.x, y: center },
    red,
    { x: center, y: red.y },
    purple,
    { x: purple.x, y: center },
  ];
  for (let i = 0; i < stops.length; i++) {
    const stop = stops[ai.patrol % stops.length]!;
    if (ai.sight(stop) === 0) return stop;
    ai.patrol++;
  }
  return stops[0]!;
}

// --------------------------------------------------------------- apoio

/**
 * Força dos bonecos de outras gangues (nem a nossa, nem a do alvo) perto da
 * base do alvo: quem já está cercando aquela base.
 */
function siegeHelp(world: World, ai: Ai, target: GangId): number {
  const base = world.bases[target];
  const radius = ai.settings.defenseRadius * 1.5;
  const besiegers = enemies(world, ai).filter(
    (u) => u.gang !== target && distance(u, base) <= radius,
  );
  return power(world, besiegers);
}

/** A gangue rival bem mais forte que todas as outras, se houver. */
function leaderOf(world: World, ai: Ai): GangId | null {
  const ranked = GANG_IDS.filter((g) => !world.eliminated.includes(g))
    .map((gang) => ({ gang, power: strengthOf(world, ai, gang) }))
    .sort((a, b) => b.power - a.power);
  const [first, second] = ranked;
  if (!first || !second || first.gang === ai.gang) return null;
  return first.power >= second.power * ai.settings.leaderRatio
    ? first.gang
    : null;
}

/** A força de minArmySeconds de produção da própria gangue. */
function minimumArmy(world: World, ai: Ai): number {
  const stats = world.config.gangs[ai.gang];
  const count = ai.settings.minArmySeconds / stats.spawnInterval;
  return count * unitMaxHp(world, ai.gang) * (count * unitDps(world, ai.gang));
}

function unitsOf(world: World, gang: GangId): Unit[] {
  return [...world.units.values()].filter((u) => u.gang === gang);
}

function rallyPoint(world: World, ai: Ai, mine: readonly Unit[]): Vec {
  const base = world.bases[ai.gang];
  if (base.destroyed) return centroid(mine);
  const { center } = world.map;
  const f = ai.settings.rallyFraction;
  return {
    x: base.x + (center - base.x) * f,
    y: base.y + (center - base.y) * f,
  };
}

function centroid(units: readonly Vec[]): Vec {
  let x = 0;
  let y = 0;
  for (const u of units) {
    x += u.x;
    y += u.y;
  }
  const n = Math.max(1, units.length);
  return { x: x / n, y: y / n };
}

function distance(a: Vec, b: Vec): number {
  return hypot(a.x - b.x, a.y - b.y);
}

function ids(units: readonly Unit[]): number[] {
  return units.map((u) => u.id);
}
