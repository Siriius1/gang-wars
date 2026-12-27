import "./style.css";

import { draft } from "../sim/draft";
import { STEPS_PER_SECOND } from "../sim/world";
import type { ClassId } from "../sim/types";
import type { View } from "./camera";
import { createSound } from "./audio/sound";
import { createFullscreenButton } from "./fullscreen";
import { STRINGS, detectLang } from "./i18n";
import { startLoop } from "./loop";
import { createMatch, ranking, type Match, type MatchMode } from "./match";
import {
  addMatch,
  loadRecords,
  newTrophies,
  saveRecords,
  type TrophyId,
} from "./records";
import {
  newLooks,
  noLooks,
  wear,
  wornLook,
  type LookId,
  type NewLook,
} from "./looks";
import { createLobby, invitedBy, safeLook } from "./lobby";
import { createToasts } from "./trophies";
import { createLockstep, type Lockstep } from "../net/lockstep";
import type { Start } from "../net/room";
import { createScreens, type EndInfo } from "./menu";
import { createRehearsal } from "./rehearsal";
import { createRenderer } from "./renderer";
import { loadPrefs, savePrefs, type Prefs } from "./settings";
import { createSoundButton } from "./soundButton";

// Liga tudo: o loop, a partida atual e as telas de menu, pausa e fim.
// Endereço aceita ?seed=123 (repetir uma partida), ?lang=en (forçar idioma)
// e ?watch (pular o menu e assistir às quatro IAs).

export function startApp(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D indisponível neste navegador");
  const draw = createRenderer(context);

  const view: View = { width: 1, height: 1 };
  let dpr = 1;
  const resize = (): void => {
    // devicePixelRatio deixa o desenho nítido em telas com zoom do Windows.
    dpr = window.devicePixelRatio || 1;
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight;
    canvas.width = Math.round(view.width * dpr);
    canvas.height = Math.round(view.height * dpr);
  };
  resize();
  window.addEventListener("resize", resize);

  const params = new URLSearchParams(window.location.search);
  const storage = safeStorage();
  let prefs: Prefs = loadPrefs(storage, detectLang(null, navigator.language));
  const forced = params.get("lang");
  if (forced === "pt" || forced === "en") prefs.lang = forced;

  const seedParam = Number(params.get("seed"));
  const newSeed = (): number =>
    Number.isInteger(seedParam) && seedParam > 0
      ? seedParam
      : Math.floor(Math.random() * 1_000_000) + 1;

  createFullscreenButton(() => STRINGS[prefs.lang]);
  const sound = createSound(prefs);
  createSoundButton(
    () => STRINGS[prefs.lang],
    { sound: prefs.sound, music: prefs.music },
    (volumes) => {
      prefs = { ...prefs, ...volumes };
      savePrefs(storage, prefs);
      sound.setVolumes(volumes);
    },
  );

  const root = document.createElement("div");
  root.className = "screens";
  document.body.append(root);
  const screens = createScreens(root);

  let records = loadRecords(storage);
  const toasts = createToasts(() => sound.ui("trophy"));
  /** As que saíram nesta partida, para a tela de fim. */
  let earned: TrophyId[] = [];
  /** Os visuais que esta partida liberou para a classe do jogador. */
  let dressed: NewLook[] = [];
  /** Se o resultado desta partida já entrou nos recordes. */
  let counted = false;

  /** Dá as conquistas que o jogador já merece nesta partida. */
  const award = (): void => {
    const feats = match?.feats();
    if (!feats) return;
    const fresh = newTrophies(records, feats);
    if (!fresh.length) return;
    records = { ...records, trophies: [...records.trophies, ...fresh] };
    earned.push(...fresh);
    saveRecords(storage, records);
    toasts.show(fresh, STRINGS[prefs.lang]);
  };
  /** Soma a partida aos recordes, uma vez só: na derrota ou no fim. */
  const countMatch = (): void => {
    const feats = match?.feats();
    if (!feats || counted) return;
    counted = true;
    const totals = addMatch(records.totals, feats);
    dressed = newLooks(records.totals, totals).filter(
      ({ cls }) => cls === feats.cls,
    );
    records = { ...records, totals };
    saveRecords(storage, records);
    award();
  };
  let sinceAward = 0;
  const lookOf = (cls: ClassId): LookId =>
    wornLook(records.totals, prefs.looks, cls);

  /** null com o menu aberto: não há partida nenhuma rodando atrás dele. */
  let match: Match | null = null;
  /** As ordens trocadas com os amigos; null jogando sozinho. */
  let lock: Lockstep | null = null;
  let paused = false;
  /** Já mostrou a derrota (o jogador pode seguir assistindo). */
  let defeatShown = false;
  /** Já mostrou o resultado final. */
  let endShown = false;

  /**
   * Começar uma partida. Com `start`, contra amigos: as escolhas vêm da sala,
   * iguais para todos.
   */
  const begin = (mode: MatchMode, start?: Start): void => {
    match?.dispose();
    const room = lobby.room();
    const seed = start?.seed ?? newSeed();
    // As pessoas da partida; assistindo, nenhuma.
    const mine = { cls: prefs.cls, look: lookOf(prefs.cls) };
    const people = start?.players ?? (mode === "watch" ? [] : [mine]);
    const { gangs, classes } = draft(
      seed,
      people.map((p) => p.cls),
    );
    const player = gangs[start?.you ?? 0] ?? "green";
    const rivals = gangs.filter((gang) => gang !== player);
    lock =
      room && start
        ? createLockstep(player, rivals, (packet) => room.sendTurn(packet))
        : null;
    match = createMatch(canvas, draw, {
      seed,
      mode,
      player,
      classes,
      difficulty: start?.difficulty ?? prefs.difficulty,
      blackout: start?.blackout ?? prefs.blackout,
      ...(lock && {
        online: {
          rivals,
          lock,
          onOdd: (gang) => lobby.room()?.expel(gang),
        },
      }),
      // Só as pessoas usam: o computador de cabeça comum ajuda a achar os seus.
      looks: {
        ...noLooks(),
        ...Object.fromEntries(
          people.map((p, i) => [gangs[i], wear(p.cls, safeLook(p.look))]),
        ),
      },
      text: STRINGS[prefs.lang],
      sound,
      onQuit: openMenu,
    });
    sound.setScene("match");
    paused = false;
    defeatShown = false;
    endShown = false;
    earned = [];
    dressed = [];
    counted = false;
  };

  /** Solta a partida; os amigos, se houver, ficam sabendo que saímos. */
  const quitMatch = (): void => {
    if (match?.online) lobby.room()?.leaveMatch();
    match?.dispose();
    match = null;
    lock = null;
  };
  /** Da partida de volta para a sala, sem desligar a conexão. */
  const openRoom = (invite?: string): void => {
    quitMatch();
    paused = false;
    sound.setScene("menu");
    lobby.open(invite);
  };

  const openMenu = (): void => {
    quitMatch();
    lobby.leave();
    paused = false;
    sound.setScene("menu");
    screens.showMenu(prefs, {
      onChange(next) {
        // O menu guarda uma cópia: os volumes de agora são os do botão.
        prefs = { ...next, sound: prefs.sound, music: prefs.music };
        savePrefs(storage, prefs);
      },
      onPlay: () => play("play"),
      onWatch: () => play("watch"),
      onOnline: () => openRoom(),
      onLearn: () => {
        prefs = { ...prefs, taught: true };
        savePrefs(storage, prefs);
        play("learn");
      },
      records: () => records,
    });
  };

  const play = (mode: MatchMode): void => {
    begin(mode);
    screens.hide();
  };

  const showEnd = (
    { world, mode, player, looks, online, stats, history }: Match,
    kind: EndInfo["kind"],
    canKeepWatching: boolean,
  ): void => {
    toasts.clear();
    screens.showEnd(
      {
        kind,
        winner: world.winner,
        player: mode === "play" ? player : null,
        seconds: world.tick / STEPS_PER_SECOND,
        ranking: ranking(world),
        born: stats.born,
        lost: stats.lost,
        history,
        online,
        canKeepWatching,
        trophies: earned,
        classes: world.classes,
        winnerLook: world.winner ? looks[world.winner] : "none",
        looks: dressed,
      },
      STRINGS[prefs.lang],
      {
        onKeepWatching: () => screens.hide(),
        onPlayAgain: () => (online ? openRoom() : play(mode)),
        onMenu: openMenu,
      },
    );
  };

  /** Confere, a cada quadro, se a partida acabou para o jogador. */
  const checkEnd = (): void => {
    // A cena final passa antes do resultado.
    if (!match || match.inScene()) return;
    const { world, mode } = match;
    if (mode === "learn") {
      if (!match.learned() || endShown) return;
      endShown = true;
      sound.setScene("end");
      sound.finish(true);
      screens.showLearned(
        match.player,
        STRINGS[prefs.lang],
        () => play("play"),
        openMenu,
      );
      return;
    }
    if (world.finished && !endShown) {
      endShown = true;
      const kind =
        mode === "watch"
          ? "result"
          : world.winner === match.player
            ? "victory"
            : "defeat";
      sound.setScene("end");
      // Quem já caiu ouviu a derrota na hora.
      if (!defeatShown) sound.finish(kind !== "defeat");
      countMatch();
      showEnd(match, kind, false);
      return;
    }
    if (
      mode === "play" &&
      !defeatShown &&
      !world.finished &&
      world.eliminated.includes(match.player)
    ) {
      defeatShown = true;
      sound.finish(false);
      countMatch();
      showEnd(match, "defeat", true);
    }
  };

  const setPaused = (value: boolean): void => {
    if (!match || match.world.finished || match.learned()) return;
    if (value === paused) return;
    // Não pausa por cima da tela de fim.
    if (value && screens.visible()) return;
    paused = value;
    // Com amigos jogando, só abre o menu: a partida segue atrás.
    if (!match.online) sound.setScene(value ? "paused" : "match");
    if (paused)
      screens.showPause(
        STRINGS[prefs.lang],
        match.online,
        () => setPaused(false),
        match.online ? () => openRoom() : openMenu,
      );
    else screens.hide();
  };

  window.addEventListener("keydown", (e) => {
    // defaultPrevented: o Esc já foi usado para cancelar o atacar andando.
    if (e.key !== "Escape" || e.defaultPrevented) return;
    // Numa cena, o Esc pula a cena em vez de pausar.
    if (match?.inScene()) match.skipScene();
    else setPaused(!paused);
  });
  // Trocar de aba ou de programa não pausa: a partida segue (loop.ts).

  const lobby = createLobby(screens, {
    prefs: () => prefs,
    onChange(next) {
      prefs = { ...next, sound: prefs.sound, music: prefs.music };
      savePrefs(storage, prefs);
    },
    lookOf,
    // No site publicado, o nome deste arquivo muda a cada versão do jogo.
    version: import.meta.url.replace(/^.*\//, "").replace(/\?.*$/, ""),
    events: {
      onStart(start) {
        begin("play", start);
        screens.hide();
      },
      onTurn: (gang, packet) => lock?.receive(gang, packet),
      onDrop: (gang, turn, why) => match?.rivalLeft(gang, turn, why),
      onAlone: (why) => match?.alone(why),
    },
    onMenu: openMenu,
  });

  // O link do convite abre direto na sala, e sai do endereço para um F5 não
  // tentar usar o mesmo convite outra vez.
  const invited = invitedBy(window.location.hash);
  if (invited) window.history.replaceState(null, "", window.location.pathname);
  // Colado por cima de uma aba do jogo já aberta, o navegador não recarrega.
  window.addEventListener("hashchange", () => {
    if (invitedBy(window.location.hash)) window.location.reload();
  });

  if (params.has("watch")) play("watch");
  else if (invited) openRoom(invited);
  else openMenu();

  // O ensaio roda atrás do primeiro menu, depois que ele aparece por inteiro.
  let rehearse: ReturnType<typeof createRehearsal> | null = null;
  let rehearsed = params.has("watch");
  let menuSeconds = 0;
  const rehearsal = (seconds: number): void => {
    menuSeconds += seconds;
    if (menuSeconds < 0.5) return;
    rehearse ??= createRehearsal(draw, STRINGS[prefs.lang]);
    if (!rehearse(view, dpr)) return;
    rehearsed = true;
    rehearse = null;
  };

  startLoop({
    awaited: () => match?.online ?? false,
    step() {
      if (!paused || match?.online) match?.step();
    },
    frame(alpha, seconds) {
      if (match)
        match.frame(paused && !match.online ? 1 : alpha, seconds, view, dpr);
      else if (!rehearsed) rehearsal(seconds);
      checkEnd();
      // As do meio da partida saem na hora, conferidas uma vez por segundo.
      sinceAward += seconds;
      if (sinceAward > 1 && !counted && !match?.inScene()) {
        sinceAward = 0;
        award();
      }
    },
  });
}

/** localStorage pode não existir (ou dar erro) em navegação privada. */
function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
