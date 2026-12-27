// A história da partida para o gráfico do fim: a força de cada gangue de
// tempos em tempos e quando cada base caiu. Só contas, sem tela.

import { GANG_IDS } from "../sim/config";
import { statsOf } from "../sim/economy";
import type { GangId, World } from "../sim/types";
import { STEPS_PER_SECOND, secondsToSteps } from "../sim/world";

export type Sample = { seconds: number; strength: Record<GangId, number> };
export type Fall = { gang: GangId; seconds: number };
export type MatchHistory = { samples: Sample[]; falls: Fall[] };

const EVERY = secondsToSteps(2);

/**
 * A força de cada gangue na rua, medida em bonecos da Serpente. Contar
 * cabeças enganaria: um do Dragão demora quatro vezes mais para nascer e vale
 * por quatro. É a mesma conta das moedas de recompensa.
 */
export function strengthNow(world: World): Record<GangId, number> {
  const strength = { green: 0, gray: 0, purple: 0, red: 0 };
  for (const unit of world.units.values())
    strength[unit.gang] += statsOf(world, unit.gang).bounty;
  return strength;
}

export class Historian {
  readonly history: MatchHistory = { samples: [], falls: [] };

  /** Chamado depois de cada passo. O último sempre entra. */
  note(world: World): void {
    const seconds = world.tick / STEPS_PER_SECOND;
    for (const event of world.events)
      if (event.kind === "baseDestroyed")
        this.history.falls.push({ gang: event.gang, seconds });
    if (world.tick % EVERY !== 0 && !world.finished) return;
    this.history.samples.push({ seconds, strength: strengthNow(world) });
  }
}

/**
 * Junta amostras vizinhas pela média até caber em `max` pontos. Numa partida
 * longa, um ponto por pixel só faria a linha tremer.
 */
export function thin(samples: readonly Sample[], max: number): Sample[] {
  if (samples.length <= max) return [...samples];
  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  const middle = samples.slice(1, -1);
  const groups = max - 2;
  const out = [first];
  for (let i = 0; i < groups; i++) {
    const from = Math.floor((i * middle.length) / groups);
    const to = Math.floor(((i + 1) * middle.length) / groups);
    const part = middle.slice(from, to);
    const mean = (value: (s: Sample) => number): number =>
      part.reduce((sum, s) => sum + value(s), 0) / part.length;
    const strength = { green: 0, gray: 0, purple: 0, red: 0 };
    for (const gang of GANG_IDS) strength[gang] = mean((s) => s.strength[gang]);
    out.push({ seconds: mean((s) => s.seconds), strength });
  }
  out.push(last);
  return out;
}

/** A força de uma gangue num instante, entre as duas amostras vizinhas. */
export function strengthAt(
  samples: readonly Sample[],
  gang: GangId,
  seconds: number,
): number {
  const next = samples.findIndex((s) => s.seconds >= seconds);
  if (next < 0) return samples[samples.length - 1]?.strength[gang] ?? 0;
  const b = samples[next]!;
  const a = samples[next - 1];
  if (!a) return b.strength[gang];
  const u = (seconds - a.seconds) / (b.seconds - a.seconds);
  return a.strength[gang] + (b.strength[gang] - a.strength[gang]) * u;
}

/** Marcas redondas de 0 até cobrir `top`: 1, 2 ou 5 vezes 10, 100... */
export function niceTicks(top: number, count: number): number[] {
  const goal = Math.max(top, 1);
  const rough = goal / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  const ticks = [0];
  while (ticks[ticks.length - 1]! < goal)
    ticks.push(ticks[ticks.length - 1]! + step);
  return ticks;
}

/** De quantos em quantos segundos marcar o eixo do tempo. */
export function timeStep(total: number): number {
  const steps = [30, 60, 120, 180, 300, 600, 900, 1800];
  return steps.find((s) => total / s <= 6) ?? 3600;
}
