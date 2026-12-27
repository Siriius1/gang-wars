// O aviso de base atacada: uma faixa no alto que diz quem está batendo, com
// quantos bonecos e quanto sobra da base, e um clarão na beirada da tela para
// o lado em que ela fica. Só aparece quando a base está fora da tela: quem já
// está olhando não precisa de aviso.

import { GANG_IDS } from "../sim/config";
import type { GangId, World } from "../sim/types";
import { secondsToSteps } from "../sim/world";
import { worldToScreen, type Camera, type View } from "./camera";
import { crestUrl } from "./emblems";
import type { Strings } from "./i18n";
import { healthColor } from "./palette";

/** Quem bateu até isto antes do último soco conta como atacante. */
const RECENT = secondsToSteps(1.5);
/** O aviso continua um pouco depois do último soco, para não piscar. */
const LINGER = secondsToSteps(3);

export type Siege = {
  /** As gangues que atacam, na ordem de sempre. */
  gangs: GangId[];
  attackers: number;
  /** Quanto resta da base, de 0 a 1. */
  left: number;
};

/** Anota os socos na base do jogador e resume o ataque. */
export class BaseAlarm {
  private readonly hits = new Map<number, { gang: GangId; tick: number }>();
  private lastHit = -Infinity;

  constructor(private readonly gang: GangId) {}

  /** Chamado a cada passo, com os acontecimentos dele. */
  note(world: World): void {
    for (const event of world.events) {
      if (event.kind !== "punch" || event.target.kind !== "base") continue;
      if (event.target.gang !== this.gang) continue;
      const attacker = world.units.get(event.attackerId);
      if (!attacker) continue;
      this.hits.set(attacker.id, { gang: attacker.gang, tick: world.tick });
      this.lastHit = world.tick;
    }
  }

  /** O ataque de agora, ou null se a base está em paz (ou já caiu). */
  siege(world: World): Siege | null {
    const base = world.bases[this.gang];
    if (base.destroyed || world.finished) return null;
    if (world.tick - this.lastHit > LINGER) {
      this.hits.clear();
      return null;
    }
    // Conta a partir do último soco: enquanto o aviso se despede, ele repete
    // o último retrato em vez de cair para zero atacantes.
    const gangs = new Set<GangId>();
    for (const [id, hit] of this.hits) {
      if (this.lastHit - hit.tick > RECENT) this.hits.delete(id);
      else gangs.add(hit.gang);
    }
    return {
      gangs: GANG_IDS.filter((g) => gangs.has(g)),
      attackers: this.hits.size,
      left: base.hp / base.maxHp,
    };
  }
}

/** A base está à vista: o meio dela cabe na tela. */
export function baseOnScreen(
  base: { x: number; y: number },
  camera: Camera,
  view: View,
): boolean {
  const { x, y } = worldToScreen(camera, view, base.x, base.y);
  return x >= 0 && x <= view.width && y >= 0 && y <= view.height;
}

/** O ponto da beirada da tela na direção de (x, y), em fração de 0 a 1. */
export function edgeToward(
  at: { x: number; y: number },
  camera: Camera,
  view: View,
): { x: number; y: number } {
  const p = worldToScreen(camera, view, at.x, at.y);
  const dx = p.x / view.width - 0.5;
  const dy = p.y / view.height - 0.5;
  const reach = Math.max(Math.abs(dx), Math.abs(dy));
  if (reach === 0) return { x: 0.5, y: 0.5 };
  return { x: 0.5 + (dx / reach) * 0.5, y: 0.5 + (dy / reach) * 0.5 };
}

export type AlarmBanner = {
  update(siege: Siege | null, edge: { x: number; y: number }): void;
  dispose(): void;
};

/** A faixa e o clarão, em HTML. Clicar na faixa leva a câmera até a base. */
export function createAlarmBanner(
  text: Strings,
  classes: World["classes"],
  onGo: () => void,
): AlarmBanner {
  const glow = document.createElement("div");
  glow.className = "alarm-glow";

  const banner = document.createElement("button");
  banner.type = "button";
  banner.className = "alarm";
  // O clique não pode tirar o foco do jogo nem virar seleção de bonecos.
  banner.addEventListener("mousedown", (e) => e.preventDefault());
  banner.addEventListener("click", onGo);
  const logos = document.createElement("span");
  logos.className = "alarm-logos";
  const words = document.createElement("span");
  words.className = "alarm-words";
  const title = document.createElement("strong");
  title.textContent = text.alarmTitle;
  const who = document.createElement("span");
  const bar = document.createElement("span");
  bar.className = "alarm-bar";
  const fill = document.createElement("span");
  bar.append(fill);
  words.append(title, who, bar);
  const go = document.createElement("span");
  go.className = "alarm-go";
  const key = document.createElement("kbd");
  key.textContent = "H";
  go.append(text.alarmGo, key);
  banner.append(logos, words, go);
  document.body.append(glow, banner);

  // O DOM só muda quando o texto muda: isto roda a cada quadro.
  let shown = "";
  return {
    update(siege, edge) {
      const on = siege !== null;
      banner.classList.toggle("on", on);
      glow.classList.toggle("on", on);
      banner.tabIndex = on ? 0 : -1;
      banner.setAttribute("aria-hidden", String(!on));
      if (!siege) return;
      glow.style.setProperty("--x", `${(edge.x * 100).toFixed(1)}%`);
      glow.style.setProperty("--y", `${(edge.y * 100).toFixed(1)}%`);
      const left = Math.ceil(siege.left * 100);
      const now = `${siege.gangs.join()} ${siege.attackers} ${left}`;
      if (now === shown) return;
      shown = now;
      logos.replaceChildren(
        ...siege.gangs.map((gang) => {
          const img = document.createElement("img");
          img.src = crestUrl(classes[gang], gang);
          img.alt = "";
          return img;
        }),
      );
      const names = siege.gangs.map((g) => text.gangs[g]);
      who.textContent = `${text.list(names)} · ${text.units(siege.attackers)}`;
      fill.style.width = `${left}%`;
      fill.style.background = healthColor(siege.left);
    },
    dispose() {
      glow.remove();
      banner.remove();
    },
  };
}
