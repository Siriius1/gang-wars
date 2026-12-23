// Efeitos de curta duração: flechas voando, faíscas de soco, bonecos caindo,
// a poeira de uma base desmoronando e o "+N" das moedas ganhas. Nascem dos eventos do motor e somem
// sozinhos. O tempo é contado em passos do motor, então pausar o jogo
// também pausa os efeitos.

import { STEPS_PER_SECOND } from "../sim/world";
import { archerFeet } from "./baseArt";
import type { GangId, Vec, World } from "../sim/types";

export type Effect =
  | {
      kind: "arrow";
      start: number;
      life: number;
      /** Gangue do arqueiro (cor das penas). */
      gang: GangId;
      from: Vec;
      targetId: number;
      /** Último lugar conhecido do alvo, caso ele morra no caminho. */
      to: Vec;
    }
  | { kind: "hit"; start: number; life: number; at: Vec }
  | {
      kind: "death";
      start: number;
      life: number;
      at: Vec;
      gang: GangId;
      facing: number;
    }
  | { kind: "collapse"; start: number; life: number; at: Vec }
  | {
      kind: "coin";
      start: number;
      life: number;
      at: Vec;
      gang: GangId;
      amount: number;
    };

const seconds = (s: number): number => Math.round(s * STEPS_PER_SECOND);

/** Parte da vida da flecha em voo; o resto é o impacto no alvo. */
export const ARROW_FLIGHT = 0.8;

export class Effects {
  list: Effect[] = [];

  /** Chamar depois de cada step(), com o olhar do boneco que morreu. */
  addFromEvents(world: World, facingOf: (id: number) => number): void {
    const now = world.tick;
    // Quem morreu neste passo já saiu de world.units, mas a flecha ou o soco
    // que o matou ainda precisa aparecer: guarda onde ele estava.
    const fallen = new Map<number, Vec>();
    for (const event of world.events) {
      if (event.kind === "unitDied") fallen.set(event.id, event);
    }
    const unitAt = (id: number): Vec | undefined =>
      world.units.get(id) ?? fallen.get(id);

    for (const event of world.events) {
      switch (event.kind) {
        case "arrow": {
          const base = world.bases[event.from];
          const target = unitAt(event.targetId);
          if (!target) break;
          // Sai do arco, na altura do peito do arqueiro, do lado do alvo.
          const feet = archerFeet(event.from, base, world.config.base.size);
          const aim = Math.atan2(target.y - feet.y, target.x - feet.x);
          const from = {
            x: feet.x + Math.cos(aim) * 12,
            y: feet.y - 19 + Math.sin(aim) * 8,
          };
          const distance = Math.hypot(target.x - from.x, target.y - from.y);
          this.list.push({
            kind: "arrow",
            gang: event.from,
            start: now,
            // Voa a uns 1100 px/s; o fim do tempo é o impacto.
            life: seconds(Math.max(0.16, distance / 1100) / ARROW_FLIGHT),
            from,
            targetId: event.targetId,
            to: { x: target.x, y: target.y },
          });
          break;
        }
        case "punch": {
          const attacker = unitAt(event.attackerId);
          const target =
            event.target.kind === "unit"
              ? unitAt(event.target.id)
              : world.bases[event.target.gang];
          if (!attacker || !target) break;
          // A faísca sai no ponto de contato, entre os dois.
          const dx = target.x - attacker.x;
          const dy = target.y - attacker.y;
          const length = Math.hypot(dx, dy) || 1;
          this.list.push({
            kind: "hit",
            start: now,
            life: seconds(0.25),
            at: {
              x: attacker.x + (dx / length) * 12,
              y: attacker.y + (dy / length) * 12 - 4,
            },
          });
          break;
        }
        case "unitDied":
          this.list.push({
            kind: "death",
            start: now,
            life: seconds(1.2),
            at: { x: event.x, y: event.y },
            gang: event.gang,
            facing: facingOf(event.id),
          });
          break;
        case "baseDestroyed": {
          const base = world.bases[event.gang];
          this.list.push({
            kind: "collapse",
            start: now,
            life: seconds(1.6),
            at: { x: base.x, y: base.y },
          });
          break;
        }
        case "reward":
          this.list.push({
            kind: "coin",
            start: now,
            life: seconds(event.amount >= 100 ? 2.5 : 1),
            at: { x: event.x, y: event.y - 20 },
            gang: event.gang,
            amount: event.amount,
          });
          break;
        default:
          break;
      }
    }
    this.list = this.list.filter((e) => now - e.start < e.life);
  }

  /** Atualiza o destino das flechas para seguir o alvo enquanto ele vive. */
  trackTargets(world: World): void {
    for (const effect of this.list) {
      if (effect.kind !== "arrow") continue;
      const target = world.units.get(effect.targetId);
      if (target) effect.to = { x: target.x, y: target.y };
    }
  }
}

/** Quanto do efeito já passou, de 0 a 1. */
export function progress(effect: Effect, tick: number, alpha: number): number {
  return Math.min(1, Math.max(0, (tick - effect.start + alpha) / effect.life));
}
