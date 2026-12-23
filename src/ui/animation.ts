// Estado só visual de cada boneco: para onde olha, em que ponto do passo da
// caminhada está e quando deu o último soco. O motor não sabe nada disso;
// a tela deduz comparando posições entre passos e lendo os eventos.

import type { GameEvent, GangId, Vec, World } from "../sim/types";
import { doorCount } from "./baseArt";

export type UnitLook = {
  /** Ângulo para onde o boneco olha, em radianos. */
  facing: number;
  /** Distância andada, para animar as pernas. */
  walked: number;
  moving: boolean;
  /** Tamanho da passada (0 parado, 1 andando), suavizado entre passos. */
  stride: number;
  /** Lado para onde a arte olha (−1 a 1), suavizado: o boneco vira, não pisca. */
  side: number;
  /** Passo do último soco, ou -Infinity. */
  punchTick: number;
};

/** Quanto dura a animação do soco, em passos. */
export const PUNCH_STEPS = 10;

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
      const moved = Math.hypot(dx, dy);
      // Só conta como andar se moveu de verdade, e não só um empurrãozinho.
      look.moving = moved > 0.3;
      if (look.moving) {
        look.walked += moved;
        look.facing = Math.atan2(dy, dx);
      }
    }
    this.applyEvents(world, world.events);
    for (const look of this.units.values()) easeLook(look);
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
          break;
        }
        case "arrow": {
          const target = world.units.get(event.targetId);
          const base = world.bases[event.from];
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

  private lookOf(id: number, world: World): UnitLook {
    let look = this.units.get(id);
    if (!look) {
      // Boneco novo olha para o centro do mapa.
      const unit = world.units.get(id);
      const facing = unit
        ? Math.atan2(world.map.center - unit.y, world.map.center - unit.x)
        : 0;
      const side = Math.cos(facing) >= 0 ? 1 : -1;
      look = {
        facing,
        walked: 0,
        moving: false,
        stride: 0,
        side,
        punchTick: -Infinity,
      };
      this.units.set(id, look);
    }
    return look;
  }
}

/** Por passo do motor: quanto a passada cresce ao andar e diminui ao parar. */
const STRIDE_UP = 0.18;
const STRIDE_DOWN = 0.12;
/** Por passo: quanto o boneco gira ao trocar de lado (~6 passos, 0,1 s). */
const TURN_SPEED = 0.34;

/** Aproxima passada e lado do alvo aos poucos, a cada passo do motor. */
function easeLook(look: UnitLook): void {
  const stride = look.moving ? 1 : 0;
  look.stride +=
    (stride - look.stride) * (look.moving ? STRIDE_UP : STRIDE_DOWN);
  const side = Math.cos(look.facing) >= 0 ? 1 : -1;
  const turn = side - look.side;
  look.side += Math.max(-TURN_SPEED, Math.min(TURN_SPEED, turn));
}
