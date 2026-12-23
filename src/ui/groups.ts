// Grupos de bonecos com teclas, como nos RTS clássicos: Ctrl + número guarda
// a seleção, o número seleciona de novo e o número duas vezes leva a câmera.

import type { Vec, World } from "../sim/types";

/** Tempo para o segundo toque valer como toque duplo, em segundos. */
const DOUBLE_TAP = 0.4;

export class Groups {
  private readonly members = new Map<number, Set<number>>();
  private last = { slot: 0, at: -Infinity };

  /** Guarda a seleção. Um boneco fica num grupo só: o último ganha. */
  save(slot: number, ids: ReadonlySet<number>): void {
    if (ids.size === 0) return;
    for (const group of this.members.values())
      for (const id of ids) group.delete(id);
    this.members.set(slot, new Set(ids));
  }

  /**
   * Os bonecos do grupo que ainda estão vivos, e se foi um toque duplo.
   * null se o grupo está vazio.
   */
  recall(
    slot: number,
    world: World,
    now: number,
  ): { ids: number[]; double: boolean } | null {
    this.prune(world);
    const group = this.members.get(slot);
    if (!group) return null;
    const double = this.last.slot === slot && now - this.last.at <= DOUBLE_TAP;
    this.last = { slot, at: now };
    return { ids: [...group], double };
  }

  /** Os grupos com gente viva, em ordem, para a tela. */
  list(world: World): { slot: number; count: number }[] {
    this.prune(world);
    return [...this.members]
      .map(([slot, group]) => ({ slot, count: group.size }))
      .sort((a, b) => a.slot - b.slot);
  }

  /** Quem morreu sai; grupo sem ninguém some. */
  private prune(world: World): void {
    for (const [slot, group] of this.members) {
      for (const id of group) if (!world.units.has(id)) group.delete(id);
      if (group.size === 0) this.members.delete(slot);
    }
  }
}

/** O meio do grupo, para onde a câmera vai. */
export function middleOf(world: World, ids: readonly number[]): Vec | null {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const id of ids) {
    const unit = world.units.get(id);
    if (!unit) continue;
    x += unit.x;
    y += unit.y;
    n++;
  }
  return n > 0 ? { x: x / n, y: y / n } : null;
}
