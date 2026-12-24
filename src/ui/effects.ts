// Efeitos de curta duração: flechas voando, estouros de soco, nocautes, a
// queda de uma base e o "+N" das moedas ganhas. Nascem dos eventos do motor e
// somem sozinhos; quem desenha é o effectsArt.ts. O tempo é contado em passos,
// então pausar o jogo também pausa os efeitos.

import { STEPS_PER_SECOND } from "../sim/world";
import { archerFeet } from "./baseArt";
import { gearOf, type Gear } from "./gear";
import { noLooks, type Looks } from "./looks";
import { KO_SECONDS } from "./pose";
import type { GangId, Vec, World } from "../sim/types";

type Timed = { start: number; life: number };

export type Effect = Timed &
  (
    | {
        kind: "arrow";
        /** Gangue do arqueiro (cor das penas). */
        gang: GangId;
        from: Vec;
        targetId: number;
        /** Último lugar conhecido do alvo, caso ele morra no caminho. */
        to: Vec;
      }
    | {
        kind: "hit";
        at: Vec;
        /** Para onde o golpe empurra, em radianos. */
        angle: number;
        /** Nível do ataque (0 a 3): muda a cor do estouro. */
        level: number;
        /** Golpe que derruba: estouro maior. */
        big: boolean;
        seed: number;
      }
    | {
        kind: "ko";
        at: Vec;
        gang: GangId;
        gear: Gear;
        /** Direção para onde o corpo voa (para longe de quem bateu). */
        dir: Vec;
        /** Em cena: quem aparece é o ator, e não este corpo. */
        staged?: boolean;
      }
    | { kind: "collapse"; at: Vec; gang: GangId }
    | { kind: "coin"; at: Vec; gang: GangId; amount: number }
  );

const seconds = (s: number): number => Math.round(s * STEPS_PER_SECOND);

/** Parte da vida da flecha em voo; o resto é o impacto no alvo. */
export const ARROW_FLIGHT = 0.8;
/** Altura do peito de um boneco e do arqueiro, acima do ponto dele. */
export const CHEST = 15;
/** Até onde o corpo desliza no nocaute, em pixels. */
export const FLING = 30;
const ARCHER_CHEST = 27;
/** Segundos em que uma base caindo ainda sacode a câmera. */
const SHAKE_SECONDS = 1.1;

export class Effects {
  list: Effect[] = [];

  /** Quem cai continua com o visual da gangue. */
  constructor(private readonly looks: Looks = noLooks()) {}

  /**
   * Chamar depois de cada step(). now: o passo atual (o da animação, que
   * segue contando depois do fim da partida).
   */
  addFromEvents(world: World, now = world.tick): void {
    // Quem morreu neste passo já saiu de world.units, mas a flecha ou o soco
    // que o matou ainda precisa aparecer: guarda onde ele estava.
    const fallen = new Map<number, Vec>();
    for (const event of world.events) {
      if (event.kind === "unitDied") fallen.set(event.id, event);
    }
    const unitAt = (id: number): Vec | undefined =>
      world.units.get(id) ?? fallen.get(id);
    /** De onde veio o último golpe em cada um que caiu. */
    const blows = new Map<number, Vec>();

    for (const event of world.events) {
      switch (event.kind) {
        case "arrow": {
          const base = world.bases[event.from];
          const target = unitAt(event.targetId);
          if (!target) break;
          if (fallen.has(event.targetId)) blows.set(event.targetId, base);
          // Sai do arco, na altura do peito do arqueiro, do lado do alvo.
          const feet = archerFeet(event.from, base, world.config.base.size);
          const aim = Math.atan2(target.y - feet.y, target.x - feet.x);
          const from = {
            x: feet.x + Math.cos(aim) * 16,
            y: feet.y - ARCHER_CHEST + Math.sin(aim) * 11,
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
          const onUnit = event.target.kind === "unit";
          const target =
            event.target.kind === "unit"
              ? unitAt(event.target.id)
              : world.bases[event.target.gang];
          if (!attacker || !target) break;
          const dead =
            event.target.kind === "unit" && fallen.has(event.target.id);
          if (event.target.kind === "unit" && dead)
            blows.set(event.target.id, attacker);
          // O estouro sai no ponto de contato, entre os dois.
          const dx = target.x - attacker.x;
          const dy = target.y - attacker.y;
          const length = Math.hypot(dx, dy) || 1;
          const reach = onUnit ? length * 0.62 : 15;
          const gang = world.units.get(event.attackerId)?.gang;
          this.list.push({
            kind: "hit",
            start: now,
            life: seconds(dead ? 0.34 : 0.24),
            at: {
              x: attacker.x + (dx / length) * reach,
              y: attacker.y + (dy / length) * reach - CHEST,
            },
            angle: Math.atan2(dy, dx),
            level: gang ? world.upgrades[gang].attack : 0,
            big: dead,
            seed: event.attackerId + (now % 97) * 13,
          });
          break;
        }
        case "baseDestroyed": {
          const base = world.bases[event.gang];
          this.list.push({
            kind: "collapse",
            start: now,
            life: seconds(3.4),
            at: { x: base.x, y: base.y },
            gang: event.gang,
          });
          break;
        }
        case "reward":
          this.list.push({
            kind: "coin",
            start: now,
            life: seconds(event.amount >= 100 ? 2.5 : 1),
            at: { x: event.x, y: event.y - 30 },
            gang: event.gang,
            amount: event.amount,
          });
          break;
        default:
          break;
      }
    }

    // Depois dos golpes, para saber de que lado veio o que derrubou.
    for (const event of world.events) {
      if (event.kind !== "unitDied") continue;
      const blow = blows.get(event.id);
      const dx = event.x - (blow?.x ?? event.x - 1);
      const dy = event.y - (blow?.y ?? event.y);
      const length = Math.hypot(dx, dy) || 1;
      this.list.push({
        kind: "ko",
        start: now,
        life: seconds(2.6),
        at: { x: event.x, y: event.y },
        gang: event.gang,
        gear: gearOf(world.upgrades[event.gang], this.looks[event.gang]),
        dir: { x: dx / length, y: dy / length },
      });
    }
    this.list = this.list.filter((e) => now - e.start < e.life);
  }

  /**
   * O corpo de quem perdeu a cena final: some durante ela (o ator está no
   * lugar) e reaparece já caído onde o voo terminou.
   */
  layDown(gang: GangId, at: Vec, side: number, now: number): void {
    for (const effect of this.list) {
      if (effect.kind !== "ko" || effect.gang !== gang || !effect.staged)
        continue;
      effect.staged = false;
      effect.start = now - seconds(KO_SECONDS);
      effect.dir = { x: side, y: 0 };
      effect.at = { x: at.x - side * FLING, y: at.y };
    }
  }

  /** Tira da rua o corpo que a cena vai mostrar. */
  stage(gang: GangId, now: number): void {
    for (const effect of this.list)
      if (effect.kind === "ko" && effect.gang === gang && effect.start === now)
        effect.staged = true;
  }

  /** Atualiza o destino das flechas para seguir o alvo enquanto ele vive. */
  trackTargets(world: World): void {
    for (const effect of this.list) {
      if (effect.kind !== "arrow") continue;
      const target = world.units.get(effect.targetId);
      if (target) effect.to = { x: target.x, y: target.y };
    }
  }

  /**
   * Quanto a câmera treme agora, em pixels do mundo: forte perto de uma base
   * caindo, nada longe dela.
   */
  shake(camera: Vec, now: number): Vec {
    let x = 0;
    let y = 0;
    for (const effect of this.list) {
      if (effect.kind !== "collapse") continue;
      const t = (now - effect.start) / STEPS_PER_SECOND;
      if (t < 0 || t > SHAKE_SECONDS) continue;
      const distance = Math.hypot(
        effect.at.x - camera.x,
        effect.at.y - camera.y,
      );
      const force =
        9 * (1 - t / SHAKE_SECONDS) ** 2 * Math.max(0, 1 - distance / 1400);
      x += Math.sin(t * 71) * force;
      y += Math.sin(t * 83 + 1) * force;
    }
    return { x, y };
  }
}

/** Quanto do efeito já passou, de 0 a 1. */
export function progress(effect: Effect, tick: number, alpha: number): number {
  return Math.min(1, Math.max(0, (tick - effect.start + alpha) / effect.life));
}
