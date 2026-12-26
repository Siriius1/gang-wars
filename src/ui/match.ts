// Uma partida na tela: o mundo, as IAs, a câmera, a seleção e as ordens.
// O app cria uma partida nova a cada "Jogar" e descarta a anterior com
// dispose(), que solta os ouvintes de mouse e teclado.
//
// Três modos:
// - play: o jogador comanda a gangue dele; as outras três são IA;
// - watch: as quatro são IA e o jogador mexe só na câmera;
// - learn: o tutorial, com os rivais parados e um treinador dando as lições.

import { createAi, updateAi } from "../sim/ai";
import { DEFAULT_CONFIG, GANG_IDS, type Difficulty } from "../sim/config";
import { trainingConfig } from "../sim/training";
import { blackoutConfig } from "../sim/vision";
import type { GangId, Unit, Vec, World } from "../sim/types";
import { checksum } from "../sim/checksum";
import { canBuy } from "../sim/economy";
import { applyOrder, type GangOrder } from "../sim/orders";
import type { Lockstep } from "../net/lockstep";
import { STEPS_PER_SECOND, createWorld, step } from "../sim/world";
import { weatherAt } from "./atmosphere";
import { Animations } from "./animation";
import {
  BaseAlarm,
  baseOnScreen,
  createAlarmBanner,
  edgeToward,
} from "./alarm";
import { screenToWorld, type Camera, type View } from "./camera";
import { createCoach, type Coach } from "./coach";
import { Course, framing } from "./lessons";
import { Cinema, restingPlace, sceneFor, type Scene } from "./cinema";
import { Effects } from "./effects";
import type { Sound } from "./audio/sound";
import { Groups, middleOf } from "./groups";
import { Historian, type MatchHistory } from "./history";
import type { Strings } from "./i18n";
import { createCameraInput, type CameraInput } from "./input";
import type { Looks } from "./looks";
import { createShop, type Shop } from "./shop";
import { minimapToWorld } from "./minimap";
import {
  createOrderInput,
  type OrderAction,
  type OrderInput,
} from "./orderInput";
import type { Feats } from "./records";
import type { Frame } from "./renderer";
import {
  Markers,
  attackMoveCommand,
  command,
  pruneSelection,
  targetAt,
  unitAt,
  unitsInBox,
} from "./selection";
import { shownAt } from "./whereabouts";

export type MatchMode = "play" | "watch" | "learn";

/** Uma partida contra outra pessoa, cada uma no seu computador. */
export type Online = {
  rival: GangId;
  lock: Lockstep;
  /** O outro lado não responde há SILENCE segundos. */
  onSilence(): void;
};

/** Quanto esperar o outro jogador antes de seguir sem ele, em segundos. */
const SILENCE = 12;

export type MatchOptions = {
  seed: number;
  mode: MatchMode;
  /** A gangue do jogador (no watch, só decide onde a câmera começa). */
  player: GangId;
  difficulty: Difficulty;
  blackout: boolean;
  /** O visual ganho que cada gangue usa (só aparência). */
  looks: Looks;
  text: Strings;
  sound: Sound;
  /** O botão de sair do tutorial. */
  onQuit?: () => void;
  /** Só no multiplayer. As duas gangues restantes são do computador. */
  online?: Online;
};

/** Contagem por gangue, para a tela de fim. */
export type MatchStats = {
  born: Record<GangId, number>;
  lost: Record<GangId, number>;
};

export type Match = {
  readonly world: World;
  readonly mode: MatchMode;
  readonly player: GangId;
  readonly looks: Looks;
  readonly online: boolean;
  readonly stats: MatchStats;
  /** A força das gangues ao longo da partida, para o gráfico do fim. */
  readonly history: MatchHistory;
  /** O que o jogador fez até agora, para as conquistas. null assistindo. */
  feats(): Feats | null;
  /** Há uma cena passando (combo final, queda de base). */
  inScene(): boolean;
  skipScene(): void;
  /** O outro jogador saiu (ou a rede caiu): o computador assume a gangue. */
  rivalLeft(lost: "left" | "desync"): void;
  /** O tutorial chegou ao fim. */
  learned(): boolean;
  step(): void;
  frame(alpha: number, seconds: number, view: View, dpr: number): void;
  dispose(): void;
};

export function createMatch(
  canvas: HTMLCanvasElement,
  draw: (frame: Frame) => void,
  options: MatchOptions,
): Match {
  const { mode, player, text, sound, looks } = options;
  const online = options.online ?? null;
  const world = createWorld(
    options.seed,
    mode === "learn"
      ? trainingConfig(player)
      : options.blackout
        ? blackoutConfig()
        : DEFAULT_CONFIG,
  );
  const humanGang = mode === "watch" ? null : player;
  const ais = GANG_IDS.filter(
    (gang) => mode !== "learn" && gang !== humanGang && gang !== online?.rival,
  ).map((gang) =>
    // Com dois jogadores, as IAs não têm um favorito: a escolha precisa ser a
    // mesma nos dois computadores.
    createAi(world, gang, options.difficulty, online ? null : humanGang),
  );
  /** Toda ordem do jogador passa por aqui. */
  const give = (order: GangOrder): boolean => {
    if (!online) return applyOrder(world, player, order);
    if (order.kind === "buy" && !canBuy(world, player, order.id)) return false;
    online.lock.issue(order);
    return true;
  };
  /** Segundos esperando as ordens do outro jogador. */
  let waiting = 0;
  let stalled = false;
  const notice = online && createNotice();
  const animations = new Animations();
  const effects = new Effects(looks);
  const stats: MatchStats = { born: zeros(), lost: zeros() };
  const historian = new Historian();
  historian.note(world);
  let knockouts = 0;
  let bases = 0;
  let arcadeTicks = 0;
  /** Anota os feitos do jogador neste passo. */
  const countFeats = (): void => {
    if (!humanGang) return;
    if (world.arcade?.owner === humanGang && !world.finished) arcadeTicks++;
    const fallen = world.events.filter((e) => e.kind === "unitDied");
    for (const e of world.events) {
      if (e.kind === "baseDestroyed") {
        if (e.by === humanGang) bases++;
      } else if (e.kind === "reward" && e.gang === humanGang) {
        // Moeda paga onde alguém acabou de cair: foi a gangue dele.
        if (fallen.some((f) => f.x === e.x && f.y === e.y)) knockouts++;
      }
    }
  };
  let lastSeenId = 0;
  const countBirths = (): void => {
    // Os ids crescem sempre: quem tem id maior que o último visto é novo.
    for (const unit of world.units.values()) {
      if (unit.id > lastSeenId) stats.born[unit.gang]++;
    }
    lastSeenId = world.nextUnitId - 1;
  };
  countBirths();

  let view: View = { width: 1, height: 1 };
  // Começa olhando para a própria base, um pouco puxado para o centro.
  const home = (): Camera => {
    const base = world.bases[player];
    return {
      x: base.x + (world.map.center - base.x) * 0.06,
      y: base.y + (world.map.center - base.y) * 0.06,
      // A mesma altura de cidade em qualquer monitor: numa tela grande, os
      // bonecos não começam minúsculos.
      zoom: Math.min(2, Math.max(1, canvas.clientHeight / 700)),
    };
  };
  let camera = home();

  const input: CameraInput = createCameraInput(canvas, world.map.size, home);
  const orders: OrderInput | null =
    mode !== "watch"
      ? createOrderInput(canvas, {
          toWorld: (sx, sy) => screenToWorld(camera, view, sx, sy),
          minimap: (sx, sy) => minimapToWorld(view, world.map.size, sx, sy),
        })
      : null;

  // A loja é só de quem joga.
  const shop: Shop | null =
    mode !== "watch"
      ? createShop(
          world,
          player,
          looks[player],
          text,
          (id) => give({ kind: "buy", id }),
          () => sound.ui("buy"),
        )
      : null;

  // Aviso de base atacada: só para quem tem base para defender.
  const alarm = mode === "play" ? new BaseAlarm(player) : null;
  const banner =
    alarm &&
    createAlarmBanner(text, () => {
      camera = { ...home(), zoom: camera.zoom };
    });

  const course = mode === "learn" ? new Course(world, player) : null;
  const coach: Coach | null =
    course &&
    createCoach(player, text, {
      onSkip: () => course.skip(),
      onQuit: () => options.onQuit?.(),
    });
  /** A câmera indo sozinha até o lugar da lição. */
  let glide: { from: Camera; to: Camera; t: number } | null = null;

  const selected = new Set<number>();
  const groups = new Groups();
  const markers = new Markers();
  let clock = 0;
  let cursor = "";
  let commanded = false;

  // Folga do clique em pixels de tela, convertida para o mundo: com pouco
  // zoom, acertar um boneco continua tão fácil quanto de perto.
  const slack = (): number => 6 / camera.zoom;

  /** O clique vale onde o boneco aparece, mesmo saindo pela porta. */
  const place = (unit: Unit): Vec | null =>
    shownAt(animations, world, unit, 1)?.at ?? null;

  const apply = (action: OrderAction): void => {
    course?.note(action);
    switch (action.kind) {
      case "box":
        if (!action.additive) selected.clear();
        for (const id of unitsInBox(world, player, action.a, action.b, place))
          selected.add(id);
        return;
      case "click": {
        const unit = unitAt(
          world,
          action.at.x,
          action.at.y,
          slack(),
          (u) => u.gang === player,
          place,
        );
        if (!action.additive) selected.clear();
        if (!unit) return;
        if (action.additive && selected.has(unit.id)) selected.delete(unit.id);
        else selected.add(unit.id);
        return;
      }
      case "command":
      case "attackMove": {
        if (world.finished) return;
        const order = action.kind === "command" ? command : attackMoveCommand;
        const done = order(
          world,
          player,
          selected,
          action.at.x,
          action.at.y,
          slack(),
          give,
          place,
        );
        if (done) {
          markers.add(done, clock);
          sound.ui(
            done.kind === "attack" || action.kind === "attackMove"
              ? "attack"
              : "move",
          );
          commanded = true;
        }
        return;
      }
      case "all":
        for (const unit of world.units.values())
          if (unit.gang === player) selected.add(unit.id);
        return;
      case "saveGroup":
        if (selected.size === 0) return;
        groups.save(action.slot, selected);
        sound.ui("group");
        return;
      case "group": {
        const found = groups.recall(action.slot, world, clock);
        if (!found) return;
        if (!action.additive) selected.clear();
        for (const id of found.ids) selected.add(id);
        sound.ui("tick");
        const middle = found.double ? middleOf(world, found.ids) : null;
        if (middle) camera = { ...camera, ...middle };
        return;
      }
    }
  };

  // As cenas. A do combo segura a partida; a da base roda junto, devagar.
  const cinema = new Cinema();
  /** Passos que a câmera lenta está devendo. */
  let owed = 0;
  let staged: Scene | null = null;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  const openScene = (): void => {
    // Uma cena por vez, e nenhuma com a aba escondida: ninguém veria.
    if (cinema.active || document.hidden || calm.matches) return;
    // Uma cena segura a partida: com outra pessoa jogando, só a do fim.
    if (online && !world.finished) return;
    const scene = sceneFor(world, humanGang, looks);
    if (!scene) return;
    cinema.start(scene, camera);
    staged = scene;
    owed = 0;
    if (scene.kind === "finisher")
      effects.stage(scene.loser.gang, animations.tick);
    document.body.classList.add("in-scene");
  };
  /** Fecha a cena que acabou de passar e devolve a rua como ela ficou. */
  const closeScene = (): void => {
    if (!staged) return;
    if (staged.kind === "finisher")
      effects.layDown(
        staged.loser.gang,
        restingPlace(staged),
        staged.side,
        animations.tick,
      );
    staged = null;
    document.body.classList.remove("in-scene");
  };
  const skipByMouse = (): void => cinema.skip();
  const skipByKey = (e: KeyboardEvent): void => {
    if (e.key === " " && cinema.active) cinema.skip();
  };
  canvas.addEventListener("mousedown", skipByMouse);
  window.addEventListener("keydown", skipByKey);

  const setCursor = (wanted: string): void => {
    if (wanted !== cursor) canvas.style.cursor = cursor = wanted;
  };

  /** O outro jogador já não está: quem joga a gangue dele é o computador. */
  let abandoned = false;
  const result: Match = {
    world,
    mode,
    player,
    looks,
    online: online !== null,
    stats,
    history: historian.history,

    feats: () =>
      // Contra um amigo não conta: seria fácil demais combinar as vitórias.
      mode !== "play" || !humanGang || online
        ? null
        : {
            gang: humanGang,
            difficulty: options.difficulty,
            blackout: options.blackout,
            won: world.finished && world.winner === humanGang,
            seconds: world.tick / STEPS_PER_SECOND,
            knockouts,
            bases,
            homeless: world.bases[humanGang].destroyed,
            arcadeSeconds: arcadeTicks / STEPS_PER_SECOND,
            fullyDressed: (["attack", "defense"] as const).every(
              (id) =>
                world.upgrades[humanGang][id] >= world.config.shop[id].length,
            ),
          },

    inScene: () => cinema.active,
    skipScene: () => cinema.skip(),
    learned: () => course?.finished ?? false,

    rivalLeft(lost) {
      if (!online || abandoned) return;
      abandoned = true;
      online.lock.drop(online.rival);
      if (world.finished) return;
      // Daqui em diante a partida é só deste computador, então não importa que
      // o sorteio desta IA não aconteça do outro lado.
      if (!world.eliminated.includes(online.rival))
        ais.push(createAi(world, online.rival, options.difficulty, humanGang));
      const name = text.gangs[online.rival];
      notice?.show(
        lost === "left" ? text.onlineLeft(name) : text.onlineDesync(name),
        7,
      );
    },

    step() {
      if (cinema.active) {
        if (document.hidden) {
          cinema.scene = null;
          closeScene();
        } else if (cinema.holds()) return;
        else {
          owed += cinema.pace();
          if (owed < 1) return;
          owed -= 1;
        }
      }
      if (online) {
        const orders = online.lock.advance(world.tick, () => checksum(world));
        stalled = !orders;
        if (!orders) return;
        for (const { gang, order } of orders) applyOrder(world, gang, order);
        if (online.lock.desynced() && !abandoned) result.rivalLeft("desync");
      }
      for (const ai of ais) updateAi(world, ai);
      animations.beforeStep(world);
      step(world);
      for (const event of world.events)
        if (event.kind === "unitDied") stats.lost[event.gang]++;
      countFeats();
      countBirths();
      historian.note(world);
      alarm?.note(world);
      animations.afterStep(world);
      effects.addFromEvents(world, animations.tick);
      sound.hearWorld(world, humanGang, camera, view);
      openScene();
    },

    frame(alpha, seconds, nextView, dpr) {
      view = nextView;
      clock += seconds;
      if (online) {
        // Esperando a rede, a cena fica parada no último passo: interpolar
        // sem passo novo faria os bonecos irem e voltarem.
        if (stalled) alpha = 1;
        waiting = stalled ? waiting + seconds : 0;
        if (waiting > 0.6)
          notice?.show(text.onlineWaiting(text.gangs[online.rival]), 0.3);
        if (waiting > SILENCE) {
          waiting = 0;
          result.rivalLeft("left");
          online.onSilence();
        }
        notice?.update(seconds);
      }

      const playing = cinema.active;
      const moved = input.update(camera, view, seconds);
      if (playing) {
        // A cena manda na câmera; o que o jogador apertou nela se perde.
        if (!cinema.holds()) alpha = Math.min(1, owed + alpha * cinema.pace());
        for (const cue of cinema.advance(seconds)) sound.scene(cue);
        camera = cinema.camera(view) ?? camera;
        orders?.take();
        if (!cinema.active) closeScene();
      } else if (
        moved.x !== camera.x ||
        moved.y !== camera.y ||
        moved.zoom !== camera.zoom
      ) {
        // Quem está com a mão na câmera manda nela.
        course?.cameraMoved(camera, moved);
        glide = null;
        camera = moved;
      } else if (glide) {
        glide.t = Math.min(1, glide.t + seconds / 0.9);
        const u = glide.t * glide.t * (3 - 2 * glide.t);
        const { from, to } = glide;
        camera = {
          x: from.x + (to.x - from.x) * u,
          y: from.y + (to.y - from.y) * u,
          zoom: from.zoom + (to.zoom - from.zoom) * u,
        };
        if (glide.t === 1) glide = null;
      }

      if (orders && !playing) {
        for (const action of orders.take()) apply(action);
        pruneSelection(world, selected);
        // Mira sobre um inimigo quando há bonecos para mandar atacar.
        const p = orders.pointer();
        const aiming =
          selected.size > 0 &&
          (orders.armed() ||
            (p !== null &&
              targetAt(world, player, p.x, p.y, slack(), place) !== undefined));
        setCursor(aiming ? "crosshair" : "default");
      }

      if (course && coach && !playing) {
        if (course.update(camera, selected, seconds)) sound.ui("group");
        if (course.look) {
          const to = framing(course.look, camera, view);
          // Perto, a câmera desliza; do outro lado do mapa, corta direto:
          // atravessar a cidade num segundo seria só um borrão.
          if (Math.hypot(to.x - camera.x, to.y - camera.y) > 1800) camera = to;
          else glide = { from: camera, to, t: 0 };
          course.look = null;
        }
        if (course.lesson) {
          coach.show(course.lesson, course.praise > 0);
          coach.progress(course.progress(camera, selected));
        } else coach.hide();
      }

      // Na aula, sempre dia claro: nada de chuva em cima das setas.
      const weather =
        mode === "learn"
          ? undefined
          : weatherAt(
              options.seed,
              (animations.tick + alpha) / STEPS_PER_SECOND,
            );
      sound.weather(weather?.rain ?? 0, weather?.flash ?? 0);
      shop?.update();
      if (alarm && banner) {
        const base = world.bases[player];
        const watched = playing || baseOnScreen(base, camera, view);
        banner.update(
          watched ? null : alarm.siege(world),
          edgeToward(base, camera, view),
        );
      }
      effects.trackTargets(world);
      draw({
        world,
        camera,
        view,
        dpr,
        alpha,
        animations,
        effects,
        looks,
        player: humanGang,
        text,
        selected,
        groups: humanGang ? groups.list(world) : [],
        box: orders?.box() ?? null,
        markers: markers.list(world, clock),
        // A dica some depois que o jogador mexeu na câmera e deu uma ordem.
        scene: cinema.scene && { now: cinema.scene, t: cinema.t },
        weather,
        guide: course?.guide(selected) ?? null,
        showHint: mode === "play" && !(input.used() && commanded),
      });
    },

    dispose() {
      input.dispose();
      sound.weather(0, 0);
      canvas.removeEventListener("mousedown", skipByMouse);
      window.removeEventListener("keydown", skipByKey);
      document.body.classList.remove("in-scene");
      orders?.dispose();
      shop?.dispose();
      banner?.dispose();
      coach?.dispose();
      notice?.dispose();
      setCursor("default");
    },
  };
  return result;
}

/** Um aviso curto no alto da tela, sobre a conexão. */
function createNotice() {
  const root = document.createElement("div");
  root.className = "net-notice";
  root.setAttribute("role", "status");
  root.hidden = true;
  document.body.append(root);
  let left = 0;
  return {
    show(message: string, seconds: number): void {
      // O aviso de espera não apaga o de que o outro saiu.
      if (seconds < left) return;
      left = seconds;
      root.textContent = message;
      root.hidden = false;
    },
    update(seconds: number): void {
      left = Math.max(0, left - seconds);
      if (left === 0) root.hidden = true;
    },
    dispose: () => root.remove(),
  };
}

function zeros(): Record<GangId, number> {
  return { green: 0, gray: 0, purple: 0, red: 0 };
}

/**
 * Classificação: o vencedor (ou quem ainda está vivo) primeiro, depois os
 * eliminados, do último a cair ao primeiro.
 */
export function ranking(world: World): GangId[] {
  const { winner, eliminated } = world;
  const alive = GANG_IDS.filter((g) => g !== winner && !eliminated.includes(g));
  return [...(winner ? [winner] : []), ...alive, ...[...eliminated].reverse()];
}
