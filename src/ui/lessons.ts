// O tutorial, sem tela: que lições existem, onde cada uma acontece, o que ela
// prepara na rua e quando está cumprida. O cartão com o texto fica no coach.ts
// e as setas no mapa, no guideArt.ts.
//
// Cada lição pede uma coisa só e espera o jogador fazer: ele aprende mexendo,
// e não lendo. Todas se preparam sozinhas, então pular uma não quebra a
// seguinte.

import { arcadeDoor } from "../sim/arcade";
import { UPGRADE_IDS } from "../sim/config";
import {
  dismissSquad,
  ensureSquad,
  lendCoins,
  placeSquad,
  softenBase,
  sparringGang,
} from "../sim/training";
import type { GangId, Vec, World } from "../sim/types";
import type { Camera, View } from "./camera";
import type { OrderAction } from "./orderInput";

export const LESSON_IDS = [
  "look",
  "zoom",
  "select",
  "move",
  "fight",
  "charge",
  "shop",
  "groups",
  "minimap",
  "arcade",
  "siege",
] as const;
export type LessonId = (typeof LESSON_IDS)[number];

/** O que apontar no mapa durante a lição. */
export type Guide =
  | { kind: "spot"; at: Vec; radius: number }
  | { kind: "foes"; at: Vec[] }
  | { kind: "drag"; a: Vec; b: Vec }
  | { kind: "minimap"; at: Vec };

/** Segundos de "Boa!" entre uma lição e a próxima. */
export const PRAISE_SECONDS = 1.5;

const SIEGE_HP = 1100;

export class Course {
  readonly rival: GangId;
  /** A lição de agora; igual a LESSON_IDS.length quando acabou. */
  index = 0;
  /** Quanto falta do elogio, em segundos (0 = fazendo a lição). */
  praise = 0;
  /** Para onde a câmera deve ir (quem lê consome). */
  look: Vec | null = null;

  private panned = 0;
  private zoomed = 0;
  private charged = false;
  private saved = 0;
  private recalled = false;
  private foes: number[] = [];
  private bought = 0;
  /** Para que lado fica o centro, a partir da base do jogador. */
  private readonly side: Vec;
  private readonly home: Vec;

  constructor(
    private readonly world: World,
    private readonly player: GangId,
  ) {
    this.rival = sparringGang(player);
    this.home = world.bases[player];
    this.side = this.toCenter(this.home);
    this.begin();
  }

  get lesson(): LessonId | null {
    return LESSON_IDS[this.index] ?? null;
  }

  get finished(): boolean {
    return this.index >= LESSON_IDS.length;
  }

  private toCenter(from: Vec): Vec {
    const { center } = this.world.map;
    return { x: Math.sign(center - from.x), y: Math.sign(center - from.y) };
  }

  /**
   * Um ponto da avenida que passa na frente da base, a along px dela na
   * direção do centro. A avenida fica a 350 px da base em todas as gangues.
   */
  private avenue(along: number): Vec {
    return {
      x: this.home.x + this.side.x * along,
      y: this.home.y + this.side.y * 350,
    };
  }

  private besideRival(along: number, down: number): Vec {
    const base = this.world.bases[this.rival];
    const side = this.toCenter(base);
    return { x: base.x + side.x * along, y: base.y + side.y * down };
  }

  /** Prepara a rua para a lição atual. */
  private begin(): void {
    const { world, player } = this;
    dismissSquad(world, this.foes);
    this.foes = [];
    this.panned = this.zoomed = 0;
    this.charged = this.recalled = false;
    this.saved = 0;
    switch (this.lesson) {
      case "select":
        this.look = this.troop();
        return;
      case "move":
        this.look = this.avenue(560);
        return;
      case "fight":
        ensureSquad(world, player, this.avenue(750), 5);
        this.foes = placeSquad(world, this.rival, this.avenue(1160), 3);
        this.look = this.avenue(960);
        return;
      case "charge":
        ensureSquad(world, player, this.avenue(1160), 6, 300);
        this.foes = [
          ...placeSquad(world, this.rival, this.avenue(1480), 3),
          ...placeSquad(world, this.rival, this.avenue(1720), 3),
        ];
        this.look = this.avenue(1430);
        return;
      case "shop":
        lendCoins(world, player, 60);
        this.bought = this.upgrades();
        return;
      case "arcade": {
        const door = this.door();
        if (!door) return;
        ensureSquad(world, player, { x: door.x, y: door.y + 230 }, 8);
        this.look = { x: door.x, y: door.y + 40 };
        return;
      }
      case "siege": {
        softenBase(world, this.rival, SIEGE_HP);
        ensureSquad(world, player, this.besideRival(760, 350), 14);
        this.foes = placeSquad(
          world,
          this.rival,
          this.besideRival(350, 120),
          3,
        );
        this.look = this.besideRival(400, 170);
        return;
      }
      default:
        return;
    }
  }

  /** O meio do bando do jogador perto da base. */
  private troop(): Vec {
    let x = 0;
    let y = 0;
    let n = 0;
    for (const unit of this.world.units.values()) {
      if (unit.gang !== this.player || !this.nearHome(unit)) continue;
      x += unit.x;
      y += unit.y;
      n++;
    }
    return n ? { x: x / n, y: y / n } : this.home;
  }

  private nearHome(p: Vec): boolean {
    return Math.hypot(p.x - this.home.x, p.y - this.home.y) < 700;
  }

  /** Na calçada de baixo do fliperama. */
  private door(): Vec | null {
    const { arcade, map } = this.world;
    return arcade && arcadeDoor(arcade, { x: map.center, y: map.size });
  }

  private upgrades(): number {
    const levels = this.world.upgrades[this.player];
    return UPGRADE_IDS.reduce((sum, id) => sum + levels[id], 0);
  }

  /** O jogador mexeu na câmera: quanto andou (px de tela) e quanto zoom deu. */
  cameraMoved(before: Camera, after: Camera): void {
    this.panned +=
      Math.hypot(after.x - before.x, after.y - before.y) * before.zoom;
    this.zoomed += Math.abs(Math.log(after.zoom / before.zoom));
  }

  /** Uma ordem do jogador, na hora em que ela vale. */
  note(action: OrderAction): void {
    if (action.kind === "attackMove") this.charged = true;
    if (action.kind === "saveGroup") this.saved = action.slot;
    if (action.kind === "group" && action.slot === this.saved)
      this.recalled = true;
  }

  private fallen(): number {
    const left = this.foes.filter((id) => this.world.units.has(id)).length;
    return this.foes.length ? 1 - left / this.foes.length : 1;
  }

  /** Quanto da lição atual já está feito, de 0 a 1. */
  progress(camera: Camera, selected: ReadonlySet<number>): number {
    const { world, player } = this;
    if (this.praise > 0) return 1;
    switch (this.lesson) {
      case "look":
        return Math.min(1, this.panned / 700);
      case "zoom":
        return Math.min(1, this.zoomed / 0.6);
      case "select":
        return Math.min(1, selected.size / 4);
      case "move": {
        const at = this.avenue(750);
        let there = 0;
        for (const u of world.units.values())
          if (u.gang === player && Math.hypot(u.x - at.x, u.y - at.y) < 120)
            there++;
        return Math.min(1, there / 4);
      }
      case "fight":
        return this.fallen();
      case "charge":
        // Derrubar todo mundo sem usar o F não ensina o F.
        return this.charged ? 0.3 + 0.7 * this.fallen() : 0;
      case "shop":
        return this.upgrades() > this.bought ? 1 : 0;
      case "groups":
        return this.recalled ? 1 : this.saved ? 0.5 : 0;
      case "minimap": {
        const { center } = world.map;
        const far = Math.hypot(camera.x - center, camera.y - center);
        return far < 700 ? 1 : 0;
      }
      case "arcade": {
        const { arcade } = world;
        if (!arcade || arcade.owner === player) return 1;
        return arcade.taker === player ? arcade.progress * 0.99 : 0;
      }
      case "siege": {
        const base = world.bases[this.rival];
        return base.destroyed ? 1 : Math.max(0, 1 - base.hp / SIEGE_HP) * 0.99;
      }
      default:
        return 1;
    }
  }

  /** Um quadro. Devolve true no instante em que uma lição é cumprida. */
  update(
    camera: Camera,
    selected: ReadonlySet<number>,
    seconds: number,
  ): boolean {
    if (this.finished) return false;
    if (this.praise > 0) {
      this.praise = Math.max(0, this.praise - seconds);
      if (this.praise === 0) this.skip();
      return false;
    }
    this.keepGoing();
    if (this.progress(camera, selected) < 1) return false;
    this.praise = PRAISE_SECONDS;
    return true;
  }

  /** Repõe o que a lição precisa, se o jogador perdeu ou gastou antes. */
  private keepGoing(): void {
    const { world, player } = this;
    if (this.lesson === "charge" && !this.charged && this.fallen() === 1)
      this.foes = placeSquad(world, this.rival, this.avenue(1720), 4);
    if (this.lesson === "siege")
      ensureSquad(world, player, this.besideRival(760, 350), 5, 1100);
  }

  /** Vai para a próxima lição, com ou sem a atual cumprida. */
  skip(): void {
    if (this.finished) return;
    this.praise = 0;
    this.index++;
    this.begin();
  }

  guide(selected: ReadonlySet<number>): Guide | null {
    if (this.praise > 0) return null;
    const { world } = this;
    const alive = this.foes.flatMap((id) => world.units.get(id) ?? []);
    switch (this.lesson) {
      case "select": {
        const c = this.troop();
        return {
          kind: "drag",
          a: { x: c.x - 170, y: c.y - 140 },
          b: { x: c.x + 170, y: c.y + 130 },
        };
      }
      case "move":
        return { kind: "spot", at: this.avenue(750), radius: 120 };
      case "fight":
        return { kind: "foes", at: alive };
      case "charge":
        return this.charged
          ? { kind: "foes", at: alive }
          : { kind: "spot", at: this.avenue(1720), radius: 90 };
      case "minimap": {
        const { center } = world.map;
        return { kind: "minimap", at: { x: center, y: center } };
      }
      case "arcade": {
        const door = this.door();
        return door && { kind: "spot", at: door, radius: 80 };
      }
      case "siege": {
        const base = world.bases[this.rival];
        if (base.destroyed) return null;
        return selected.size
          ? { kind: "foes", at: [{ x: base.x, y: base.y - 150 }] }
          : { kind: "spot", at: this.besideRival(760, 350), radius: 110 };
      }
      default:
        return null;
    }
  }
}

/** Enquadra um ponto sem perder o zoom do jogador, se ele der para ver bem. */
export function framing(at: Vec, camera: Camera, view: View): Camera {
  // Pelo menos uns 1150 × 640 px de cidade na tela: cabe a lição inteira.
  const widest = Math.min(view.width / 1150, view.height / 640);
  const zoom = Math.max(widest * 0.75, Math.min(camera.zoom, widest));
  // Um pouco para cima do meio: embaixo fica o cartão do treinador.
  return { x: at.x, y: at.y + 75 / zoom, zoom };
}
