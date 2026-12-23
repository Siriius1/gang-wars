// Estado só visual de cada boneco: para onde olha, em que ponto do passo da
// caminhada está e quando deu o último soco. O motor não sabe nada disso;
// a tela deduz comparando posições entre passos e lendo os eventos.

import { GANG_IDS } from "../sim/config";
import type { GameEvent, GangId, Vec, World } from "../sim/types";
import { STEPS_PER_SECOND } from "../sim/world";
import { doorCount } from "./baseArt";
import type { Move } from "./fighter";
import { settle, turnToward } from "./heading";
import { STRIKE_SECONDS, STRIKES } from "./pose";

/** Um movimento e o ponto dele: o que o drawFighter precisa saber. */
export type Motion = { move: Move; t: number };

export type UnitLook = {
  /** Ângulo para onde o boneco olha, em radianos. */
  facing: number;
  /** Direção escolhida (uma das 8) e a do desenho, que vira até chegar nela. */
  target: number;
  heading: number;
  /** Quanto o corpo pende por inércia: para a frente na largada, para trás na
   * freada e para dentro na curva. Positivo = para a direita da tela. */
  sway: number;
  /** Distância andada, para animar as pernas, e quanto andou neste passo. */
  walked: number;
  stepped: number;
  /** Velocidade suavizada, em pixels por passo: um empurrão não vira corrida. */
  vx: number;
  vy: number;
  /** O movimento atual e desde quando. */
  move: Move;
  since: number;
  /** O movimento de antes, congelado, para passar de um ao outro sem salto. */
  before: Motion | null;
  /** Passo do último soco dado e do último golpe tomado, ou -Infinity. */
  punchTick: number;
  hurtTick: number;
  /** Qual golpe do combo é o próximo. */
  strike: number;
};

/** Pixels andados por ciclo da corrida: duas passadas do tamanho da perna. */
export const RUN_CYCLE = 42;
/** O mesmo para o andar devagar, de passada mais curta. */
export const WALK_CYCLE = 27;
/** Passos de um golpe inteiro (o intervalo entre socos do motor). */
const STRIKE_STEPS = STRIKE_SECONDS * STEPS_PER_SECOND;
const HURT_STEPS = 15;
/** Passos do clarão branco em quem tomou o golpe. */
export const FLASH_STEPS = 6;
/** Quanto tempo depois da última pancada o boneco ainda fica em guarda. */
const GUARD_STEPS = 100;
/** Passos da passagem de um movimento para outro. */
const BLEND_STEPS = 7;
/** Passos do brilho de quem ganhou um item novo da loja. */
export const POWER_UP_STEPS = 60;

// Saída pela porta: quando um boneco nasce, a porta da base abre, ele
// aparece na soleira e anda até o ponto onde o motor o colocou. É só
// desenho: no motor, ele já está no ponto de nascer desde o primeiro passo.
/** Passos para a porta abrir (e para fechar). */
export const DOOR_OPEN_STEPS = 10;
/** Passos até o boneco aparecer na porta (ela já está quase aberta). */
export const EXIT_DELAY = 7;
/**
 * Velocidade da caminhada de saída, em pixels por passo. Mais rápida que a
 * de verdade (80 px/s): é só enfeite e não pode atrasar o boneco demais.
 */
export const EXIT_SPEED = 3.2;
/** Depois disso o boneco certamente já saiu (limpeza do mapa). */
const EXIT_MAX_STEPS = 400;
/** Passos que a porta fica aberta depois do último boneco sair. */
const DOOR_HOLD_STEPS = 40;

/** Boneco saindo pela porta: quando nasceu e por qual porta. */
export type Spawn = { tick: number; door: number };

export class Animations {
  readonly units = new Map<number, UnitLook>();
  /** Para onde cada arqueiro está mirando. */
  readonly archers = new Map<GangId, number>();
  /** Passo da última flecha de cada arqueiro (a pose sai daí). */
  readonly archerShots = new Map<GangId, number>();
  /** Posições no começo do passo, para interpolar o desenho. */
  readonly previous = new Map<number, Vec>();
  /** Bonecos que ainda estão saindo pela porta. */
  readonly spawns = new Map<number, Spawn>();
  /** Quando cada gangue vestiu o último item (o brilho sai daí). */
  readonly powerUps = new Map<GangId, number>();
  /** Quando cada base tomou o último golpe (alarme no minimapa). */
  readonly baseHits = new Map<GangId, number>();
  private readonly gearLevels = new Map<GangId, number>();
  /**
   * O relógio do desenho, em passos: igual ao do motor durante a partida, mas
   * segue contando depois do fim, para a comemoração não congelar.
   */
  tick = 0;
  /** Último nascimento por porta ("gangue:porta" → passo). */
  private readonly doorTicks = new Map<string, number>();

  /** Chamar logo antes de step(): guarda as posições atuais. */
  beforeStep(world: World): void {
    this.previous.clear();
    for (const unit of world.units.values()) {
      this.previous.set(unit.id, { x: unit.x, y: unit.y });
    }
  }

  /** Chamar logo depois de step(): atualiza olhar, pernas e socos. */
  afterStep(world: World): void {
    this.tick = world.finished ? this.tick + 1 : world.tick;
    for (const unit of world.units.values()) {
      const look = this.lookOf(unit.id, world);
      const before = this.previous.get(unit.id);
      if (!before) {
        // Sem posição anterior: nasceu neste passo. Os bonecos do começo da
        // partida (passo 0) já estão na rua e não saem pela porta.
        if (world.tick > 1) this.noteSpawn(unit.id, unit.gang, world.tick);
        continue;
      }
      const dx = unit.x - before.x;
      const dy = unit.y - before.y;
      const ax = (dx - look.vx) * 0.22;
      look.vx += ax;
      look.vy += (dy - look.vy) * 0.22;
      // A inércia: o corpo pende para onde acelera e volta aos poucos.
      const pull = Math.max(-MAX_SWAY, Math.min(MAX_SWAY, ax * 2.2));
      look.sway += (pull - look.sway) * 0.16;
      if (Math.abs(look.sway) < 0.004) look.sway = 0;
      look.stepped = Math.hypot(dx, dy);
      look.walked += look.stepped;
    }
    this.applyEvents(world, world.events);
    this.notePowerUps(world);
    for (const [id, look] of this.units) {
      const unit = world.units.get(id);
      if (!unit) continue;
      const champion = world.finished && world.winner === unit.gang;
      this.choose(look, id, this.tick, champion);
    }
  }

  /** Decide o movimento do boneco neste passo e para onde ele olha. */
  private choose(
    look: UnitLook,
    id: number,
    now: number,
    champion: boolean,
  ): void {
    const speed = Math.hypot(look.vx, look.vy);
    // Começa a correr com mais velocidade do que precisa para continuar: na
    // fronteira, um valor só faria o boneco piscar entre os dois.
    const moving = look.move === "run" || look.move === "walk";
    const running = speed > (moving ? 0.22 : 0.45);
    // Na fila ou empurrado pela multidão, anda; com a rua livre, corre.
    const fast = speed > (look.move === "run" ? 0.72 : 0.95);
    const punched = now - look.punchTick;
    const hurt = now - look.hurtTick;
    let move: Move;
    if (champion) move = "cheer";
    else if (punched < STRIKE_STEPS && !(running && punched > 12)) {
      // Tomar um golpe interrompe a volta do soco, mas não o soco em si.
      move =
        hurt < HURT_STEPS && punched > 12 && hurt < punched
          ? "hurt"
          : (`strike${(look.strike + STRIKES - 1) % STRIKES}` as Move);
    } else if (hurt < HURT_STEPS && !running) move = "hurt";
    else if (running) move = fast ? "run" : "walk";
    else if (Math.min(punched, hurt) < GUARD_STEPS) move = "guard";
    else move = "idle";

    if (move !== look.move) {
      // Os golpes já saem da guarda e estalam na hora: não têm passagem.
      const snap = move.startsWith("strike") && look.move.startsWith("strike");
      look.before = snap ? null : this.motionAt(look, id, now);
      // Entre andar e correr, o passo continua do mesmo ponto do ciclo.
      if (moving && (move === "run" || move === "walk") && look.before) {
        const cycle = move === "run" ? RUN_CYCLE : WALK_CYCLE;
        look.walked = (look.before.t - id * 0.31) * cycle;
      }
      look.move = move;
      look.since = now;
    }
    if (move === "run" || move === "walk")
      look.facing = Math.atan2(look.vy, look.vx);
    look.target = champion ? FRONT : settle(look.facing, look.target);
    look.heading = turnToward(look.heading, look.target);
  }

  /** O movimento do boneco no instante now (em passos, com fração). */
  motionAt(look: UnitLook, id: number, now: number): Motion {
    const seconds = now / STEPS_PER_SECOND;
    const { move } = look;
    switch (move) {
      case "run":
      case "walk": {
        // O desenho cai entre dois passos do motor: desconta o que falta.
        const alpha = now - Math.floor(now);
        const walked = look.walked - look.stepped * (1 - alpha);
        const cycle = move === "run" ? RUN_CYCLE : WALK_CYCLE;
        return { move, t: walked / cycle + id * 0.31 };
      }
      case "idle":
        return { move, t: seconds / 2.9 + id * 0.37 };
      case "guard":
        return { move, t: seconds / 0.8 + id * 0.37 };
      case "cheer":
        return { move, t: seconds / 0.7 + id * 0.23 };
      case "hurt":
        return { move, t: (now - look.hurtTick) / HURT_STEPS };
      default:
        return { move, t: (now - look.punchTick) / STRIKE_STEPS };
    }
  }

  /** Quanto falta da passagem do movimento anterior (1 = começou agora). */
  blendAt(look: UnitLook, now: number): number {
    if (!look.before) return 0;
    return Math.max(0, 1 - (now - look.since) / BLEND_STEPS);
  }

  /** Item novo da loja: a gangue inteira brilha. */
  private notePowerUps(world: World): void {
    for (const gang of GANG_IDS) {
      const { attack, defense, speed } = world.upgrades[gang];
      const total = attack + defense + speed;
      if (total > (this.gearLevels.get(gang) ?? 0)) {
        this.powerUps.set(gang, world.tick);
      }
      this.gearLevels.set(gang, total);
    }
  }

  /** Quanto a porta está aberta (0 a 1) no instante now (em passos). */
  doorOpenness(gang: GangId, door: number, now: number): number {
    const last = this.doorTicks.get(`${gang}:${door}`);
    if (last === undefined) return 0;
    const age = now - last;
    if (age < 0) return 0;
    if (age < DOOR_OPEN_STEPS) return age / DOOR_OPEN_STEPS;
    const closing = age - DOOR_OPEN_STEPS - EXIT_DELAY - DOOR_HOLD_STEPS;
    if (closing < 0) return 1;
    return Math.max(0, 1 - closing / DOOR_OPEN_STEPS);
  }

  private noteSpawn(id: number, gang: GangId, tick: number): void {
    const door = id % doorCount(gang);
    this.spawns.set(id, { tick, door });
    this.doorTicks.set(`${gang}:${door}`, tick);
    // Esquece quem já saiu, para o mapa não crescer sem fim.
    for (const [other, spawn] of this.spawns) {
      if (tick - spawn.tick > EXIT_MAX_STEPS) this.spawns.delete(other);
    }
  }

  /** Posição para desenhar: entre a do passo anterior e a atual. */
  positionOf(id: number, current: Vec, alpha: number): Vec {
    const before = this.previous.get(id);
    if (!before) return current;
    return {
      x: before.x + (current.x - before.x) * alpha,
      y: before.y + (current.y - before.y) * alpha,
    };
  }

  private applyEvents(world: World, events: readonly GameEvent[]): void {
    for (const event of events) {
      switch (event.kind) {
        case "punch": {
          const attacker = world.units.get(event.attackerId);
          if (!attacker) break;
          const look = this.lookOf(attacker.id, world);
          look.punchTick = world.tick;
          look.strike = (look.strike + 1) % STRIKES;
          const target =
            event.target.kind === "unit"
              ? world.units.get(event.target.id)
              : world.bases[event.target.gang];
          if (target) {
            look.facing = Math.atan2(
              target.y - attacker.y,
              target.x - attacker.x,
            );
          }
          if (event.target.kind === "unit")
            this.noteHurt(event.target.id, world);
          else this.baseHits.set(event.target.gang, world.tick);
          break;
        }
        case "arrow": {
          const target = world.units.get(event.targetId);
          const base = world.bases[event.from];
          this.noteHurt(event.targetId, world);
          this.archerShots.set(event.from, world.tick);
          if (target) {
            this.archers.set(
              event.from,
              Math.atan2(target.y - base.y, target.x - base.x),
            );
          }
          break;
        }
        case "unitDied":
          this.units.delete(event.id);
          this.spawns.delete(event.id);
          break;
        default:
          break;
      }
    }
  }

  private noteHurt(id: number, world: World): void {
    if (world.units.has(id)) this.lookOf(id, world).hurtTick = world.tick;
  }

  private lookOf(id: number, world: World): UnitLook {
    let look = this.units.get(id);
    if (!look) {
      // Boneco novo olha para o centro do mapa.
      const unit = world.units.get(id);
      const facing = unit
        ? Math.atan2(world.map.center - unit.y, world.map.center - unit.x)
        : 0;
      const heading = settle(facing, Infinity);
      look = {
        facing,
        target: heading,
        heading,
        sway: 0,
        walked: 0,
        stepped: 0,
        vx: 0,
        vy: 0,
        move: "idle",
        since: -Infinity,
        before: null,
        punchTick: -Infinity,
        hurtTick: -Infinity,
        // Cada boneco começa o combo num golpe diferente.
        strike: id % STRIKES,
      };
      this.units.set(id, look);
    }
    return look;
  }
}

/** De frente para a câmera: é como a gangue vencedora comemora. */
const FRONT = Math.PI / 2;
/** O máximo que o corpo pende, em largura por altura. */
const MAX_SWAY = 0.2;
