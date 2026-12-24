// As cenas da partida: o combo de finalização no último membro de uma gangue,
// a câmera lenta e a câmera que vai até a base que caiu.
//
// Aqui fica só o roteiro (quando cada coisa acontece); quem desenha é o
// cinemaArt.ts. A cena não muda nada no motor: o golpe que derrubou já
// aconteceu, e a partida espera parada enquanto ela passa. Por isso ela pode
// ser pulada, e o resultado é o mesmo com ou sem cena.

import type { GangId, Unit, Vec, World } from "../sim/types";
import type { Camera, View } from "./camera";
import { gearOf, type Gear } from "./gear";
import type { Looks } from "./looks";
import type { Move } from "./fighter";

export type Fighter = { gang: GangId; gear: Gear };

export type Finisher = {
  kind: "finisher";
  /** O meio entre os dois. */
  at: Vec;
  /** 1 = quem bate olha para a direita. */
  side: 1 | -1;
  winner: Fighter;
  loser: Fighter;
  /** O boneco de verdade: sai de cena enquanto o ator luta no lugar dele. */
  killerId: number;
  /** Era a última gangue de pé: a partida acabou aqui. */
  last: boolean;
};
export type Downfall = {
  kind: "downfall";
  at: Vec;
  gang: GangId;
  /** Não sobrou ninguém na rua: a gangue caiu junto com a base. */
  eliminated: boolean;
  last: boolean;
};
export type Scene = Finisher | Downfall;

/** Os golpes do combo, em segundos de cena. O último é o que levanta. */
export const BLOWS: readonly { at: number; move: Move }[] = [
  { at: 0.62, move: "strike0" },
  { at: 0.86, move: "strike1" },
  { at: 1.1, move: "strike3" },
  { at: 1.32, move: "strike0" },
  { at: 1.5, move: "strike1" },
  { at: 1.68, move: "strike3" },
  { at: 2.25, move: "strike2" },
];
/** Distância entre os dois durante o combo, em pixels do mundo. */
export const APART = 30;
const FINAL = BLOWS[BLOWS.length - 1]!.at;
/** Quanto dura um golpe do começo ao fim, e onde ele acerta (0 a 1). */
const BLOW_SECONDS = 0.36;
const IMPACT = 0.12;
/** O voo de quem levou o último golpe. */
export const FLIGHT = { from: FINAL, seconds: 0.95, far: 74, high: 46 };
const LANDING = FLIGHT.from + FLIGHT.seconds;
const ZOOM_IN = 0.45;
const ZOOM_OUT = 0.5;

/** Segundos de roteiro de cada cena, sem contar a câmera lenta. */
export const SCENE_SECONDS: Record<Scene["kind"], number> = {
  finisher: LANDING + 1.35,
  downfall: 3,
};

/** A que velocidade o roteiro anda em cada momento (1 = normal). */
export function pace(scene: Scene, t: number): number {
  if (scene.kind === "downfall") return t < 0.75 ? 0.35 : 1;
  // Congela um instante no impacto e solta o voo em câmera lenta.
  if (t >= FINAL && t < FINAL + 0.03) return 0.12;
  if (t >= FINAL && t < FINAL + 0.4) return 0.3;
  // Prende a respiração antes do último golpe.
  if (t >= FINAL - 0.3 && t < FINAL) return 0.6;
  return 1;
}

export type Acting = { move: Move; t: number; x: number; lift: number };

/** Quem bate, no instante t: o golpe da vez, ou a guarda, e onde pisa. */
export function winnerAt(t: number): Acting {
  const advance = pushed(t);
  for (let i = BLOWS.length - 1; i >= 0; i--) {
    const blow = BLOWS[i]!;
    const start = blow.at - IMPACT * BLOW_SECONDS;
    if (t < start) continue;
    const u = (t - start) / BLOW_SECONDS;
    if (u >= 1) break;
    return { move: blow.move, t: u, x: advance, lift: 0 };
  }
  if (t > LANDING + 0.15)
    return { move: "cheer", t: ((t - LANDING) / 0.9) % 1, x: advance, lift: 0 };
  return { move: "guard", t: (t / 1.1) % 1, x: advance, lift: 0 };
}

/** Onde o corpo termina: é ali que o nocaute de verdade continua. */
export function restingPlace(scene: Finisher): Vec {
  const x = APART / 2 + loserAt(SCENE_SECONDS.finisher).x;
  return { x: scene.at.x + scene.side * x, y: scene.at.y };
}

/** Quem apanha: recua a cada golpe e voa no último. */
export function loserAt(t: number): Acting {
  if (t >= FLIGHT.from) {
    const u = Math.min(1, (t - FLIGHT.from) / FLIGHT.seconds);
    const bounce = Math.max(0, Math.min(1, (t - LANDING) / 0.32));
    return {
      move: "ko",
      t: u,
      x: pushed(t) + FLIGHT.far * (1 - (1 - u) ** 1.6) + 12 * bounce,
      lift: FLIGHT.high * 4 * u * (1 - u) + 9 * 4 * bounce * (1 - bounce),
    };
  }
  const hit = lastBlow(t);
  if (hit && t - hit.at < 0.26)
    return { move: "hurt", t: (t - hit.at) / 0.26, x: pushed(t), lift: 0 };
  return { move: "guard", t: ((t + 0.5) / 0.8) % 1, x: pushed(t), lift: 0 };
}

/** O último golpe que já acertou. */
export function lastBlow(t: number): { at: number; index: number } | null {
  for (let i = BLOWS.length - 1; i >= 0; i--)
    if (t >= BLOWS[i]!.at) return { at: BLOWS[i]!.at, index: i };
  return null;
}

/** Quanto os golpes já empurraram os dois, em pixels do mundo. */
function pushed(t: number): number {
  let x = 0;
  for (const blow of BLOWS.slice(0, -1))
    if (t > blow.at) x += 4 * Math.min(1, (t - blow.at) / 0.12);
  return x;
}

/** Até onde um companheiro chega a tempo de fechar uma luta que a flecha acabou. */
const HELPER_RANGE = 260;

/**
 * Quem faz o combo: o dono do soco que derrubou ou, se foi flecha, o
 * companheiro mais próximo do arqueiro. Sem ninguém por perto, não há cena.
 */
function finisherOf(world: World, death: Vec & { id: number }): Unit | null {
  let archers: GangId | null = null;
  for (const event of world.events) {
    if (
      event.kind === "punch" &&
      event.target.kind === "unit" &&
      event.target.id === death.id
    ) {
      const puncher = world.units.get(event.attackerId);
      if (puncher) return puncher;
    }
    if (event.kind === "arrow" && event.targetId === death.id)
      archers = event.from;
  }
  let best: Unit | null = null;
  let nearest = HELPER_RANGE;
  for (const unit of world.units.values()) {
    if (unit.gang !== archers) continue;
    const distance = Math.hypot(unit.x - death.x, unit.y - death.y);
    if (distance < nearest) {
      nearest = distance;
      best = unit;
    }
  }
  return best;
}

/**
 * A cena que os acontecimentos deste passo pedem, se pedirem. Só vira cena o
 * que é do jogador (ou o fim da partida): parar o jogo por uma briga alheia,
 * do outro lado do mapa, só atrapalharia. Assistindo, tudo vira cena.
 */
export function sceneFor(
  world: World,
  player: GangId | null,
  looks: Looks,
): Scene | null {
  const fighter = (gang: GangId): Fighter => ({
    gang,
    gear: gearOf(world.upgrades[gang], looks[gang]),
  });
  const mine = (gang: GangId | null | undefined): boolean =>
    player === null || gang === player;
  for (const event of world.events) {
    if (event.kind !== "gangEliminated") continue;
    const death = world.events.find(
      (e) => e.kind === "unitDied" && e.gang === event.gang,
    );
    if (death?.kind !== "unitDied") continue;
    const killer = finisherOf(world, death);
    if (!killer) continue;
    if (!world.finished && !mine(event.gang) && !mine(killer.gang)) continue;
    return {
      kind: "finisher",
      // Em volta de quem caiu: quem bateu pode ter vindo de longe.
      at: {
        x: death.x + ((death.x >= killer.x ? -1 : 1) * APART) / 2,
        y: death.y,
      },
      side: death.x >= killer.x ? 1 : -1,
      winner: fighter(killer.gang),
      loser: fighter(event.gang),
      killerId: killer.id,
      last: world.finished,
    };
  }
  for (const event of world.events) {
    if (event.kind !== "baseDestroyed") continue;
    const base = world.bases[event.gang];
    if (!world.finished && !mine(event.gang) && !mine(event.by)) continue;
    return {
      kind: "downfall",
      at: { x: base.x, y: base.y },
      gang: event.gang,
      eliminated: world.eliminated.includes(event.gang),
      last: world.finished,
    };
  }
  return null;
}

const ease = (u: number): number => u * u * (3 - 2 * u);

/** A câmera da cena: chega perto, acompanha e devolve para onde estava. */
export function sceneCamera(
  scene: Scene,
  t: number,
  from: Camera,
  view: View,
): Camera {
  const total = SCENE_SECONDS[scene.kind];
  // O enquadramento é o mesmo em qualquer tela: a briga (ou a base inteira)
  // ocupa sempre a mesma parte da altura.
  const close: Camera = { ...scene.at, zoom: view.height / 680 };
  if (scene.kind === "finisher") {
    // Bem de perto no combo; abre um pouco para caber o voo.
    const open = ease(Math.max(0, Math.min(1, (t - FINAL) / 0.5)));
    close.zoom = Math.min(6, view.height / (138 + 62 * open));
    close.x += scene.side * loserAt(t).x * 0.5;
    close.y -= 16 + 16 * open;
  } else close.y -= 22;
  const enter = ease(Math.min(1, t / ZOOM_IN));
  // No fim da partida, a câmera fica lá: a tela de resultado vem por cima.
  const leave = scene.last
    ? 0
    : ease(Math.max(0, Math.min(1, (t - total + ZOOM_OUT) / ZOOM_OUT)));
  const k = enter * (1 - leave);
  return {
    x: from.x + (close.x - from.x) * k,
    y: from.y + (close.y - from.y) * k,
    // O zoom anda em proporção, e não em soma: é o que parece constante.
    zoom: from.zoom * (close.zoom / from.zoom) ** k,
  };
}

/** Quanto das faixas pretas de cinema aparece (0 a 1). */
export function curtain(scene: Scene, t: number): number {
  const total = SCENE_SECONDS[scene.kind];
  return Math.max(0, Math.min(1, t / 0.25, (total - t) / 0.3));
}

/** Sons que a cena pede entre dois instantes do roteiro. */
export type Cue = "blow" | "final" | "land";

export class Cinema {
  scene: Scene | null = null;
  /** O tempo do roteiro, em segundos (já com a câmera lenta). */
  t = 0;
  private from: Camera = { x: 0, y: 0, zoom: 1 };

  start(scene: Scene, camera: Camera): void {
    this.scene = scene;
    this.t = 0;
    this.from = camera;
  }

  /** Avança o roteiro. Devolve o que se ouviu nesse trecho. */
  advance(seconds: number): Cue[] {
    const { scene } = this;
    if (!scene) return [];
    const before = this.t;
    this.t += seconds * pace(scene, before);
    const cues: Cue[] = [];
    if (scene.kind === "finisher") {
      BLOWS.forEach((blow, i) => {
        if (before < blow.at && this.t >= blow.at)
          cues.push(i === BLOWS.length - 1 ? "final" : "blow");
      });
      if (before < LANDING && this.t >= LANDING) cues.push("land");
    }
    if (this.t >= SCENE_SECONDS[scene.kind]) this.scene = null;
    return cues;
  }

  /** Se a cena ainda esconde o painel e segura os comandos. */
  get active(): boolean {
    return this.scene !== null;
  }

  camera(view: View): Camera | null {
    return this.scene && sceneCamera(this.scene, this.t, this.from, view);
  }

  /** Clique ou tecla: vai direto para a saída (a câmera ainda volta macia). */
  skip(): void {
    if (!this.scene) return;
    const out = SCENE_SECONDS[this.scene.kind] - ZOOM_OUT;
    if (this.t > ZOOM_IN && this.t < out) this.t = out;
  }

  /** A velocidade da partida agora (1 = normal). */
  pace(): number {
    return this.scene ? pace(this.scene, this.t) : 1;
  }

  /** Se o motor espera a cena acabar. A queda da base roda junto com ela. */
  holds(): boolean {
    return this.scene?.kind === "finisher";
  }
}
