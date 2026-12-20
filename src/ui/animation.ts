// Estado só visual de cada boneco: para onde olha, em que ponto do passo da
// caminhada está e quando deu o último soco. O motor não sabe nada disso;
// a tela deduz comparando posições entre passos e lendo os eventos.

import type { GameEvent, GangId, Vec, World } from "../sim/types";

export type UnitLook = {
  /** Ângulo para onde o boneco olha, em radianos. */
  facing: number;
  /** Distância andada, para animar as pernas. */
  walked: number;
  moving: boolean;
  /** Passo do último soco, ou -Infinity. */
  punchTick: number;
};

/** Quanto dura a animação do soco, em passos. */
export const PUNCH_STEPS = 10;

export class Animations {
  readonly units = new Map<number, UnitLook>();
  /** Para onde cada arqueiro está mirando. */
  readonly archers = new Map<GangId, number>();
  /** Posições no começo do passo, para interpolar o desenho. */
  readonly previous = new Map<number, Vec>();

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
      if (!before) continue;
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
      look = { facing, walked: 0, moving: false, punchTick: -Infinity };
      this.units.set(id, look);
    }
    return look;
  }
}
