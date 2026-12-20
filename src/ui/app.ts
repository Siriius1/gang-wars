import "./style.css";

import { STEPS_PER_SECOND } from "../sim/world";
import type { View } from "./camera";
import { STRINGS, detectLang } from "./i18n";
import { startLoop } from "./loop";
import { createMatch, ranking, type Match, type MatchMode } from "./match";
import { createScreens, type EndInfo } from "./menu";
import { createRenderer } from "./renderer";
import { loadPrefs, savePrefs, type Prefs } from "./settings";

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

  const root = document.createElement("div");
  root.className = "screens";
  document.body.append(root);
  const screens = createScreens(root);

  let match: Match;
  let paused = false;
  /** Já mostrou a derrota (o jogador pode seguir assistindo). */
  let defeatShown = false;
  /** Já mostrou o resultado final. */
  let endShown = false;

  const begin = (mode: MatchMode): void => {
    match?.dispose();
    match = createMatch(canvas, draw, {
      // O fundo do menu ignora ?seed: cada visita mostra uma briga diferente.
      seed:
        mode === "showcase" ? Math.floor(Math.random() * 1e6) + 1 : newSeed(),
      mode,
      player: prefs.gang,
      difficulty: prefs.difficulty,
      text: STRINGS[prefs.lang],
    });
    paused = false;
    defeatShown = false;
    endShown = false;
  };

  const openMenu = (): void => {
    begin("showcase");
    screens.showMenu(prefs, {
      onChange(next) {
        prefs = next;
        savePrefs(storage, prefs);
      },
      onPlay: () => play("play"),
      onWatch: () => play("watch"),
    });
  };

  const play = (mode: "play" | "watch"): void => {
    begin(mode);
    screens.hide();
  };

  const showEnd = (kind: EndInfo["kind"], canKeepWatching: boolean): void => {
    const { world } = match;
    screens.showEnd(
      {
        kind,
        winner: world.winner,
        player: match.mode === "play" ? match.player : null,
        seconds: world.tick / STEPS_PER_SECOND,
        ranking: ranking(world),
        born: match.stats.born,
        lost: match.stats.lost,
        canKeepWatching,
      },
      STRINGS[prefs.lang],
      {
        onKeepWatching: () => screens.hide(),
        onPlayAgain: () => play(match.mode === "watch" ? "watch" : "play"),
        onMenu: openMenu,
      },
    );
  };

  /** Confere, a cada quadro, se a partida acabou para o jogador. */
  const checkEnd = (): void => {
    const { world, mode } = match;
    if (mode === "showcase") {
      // O fundo do menu recomeça sozinho quando alguém vence.
      if (world.finished) begin("showcase");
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
      showEnd(kind, false);
      return;
    }
    if (
      mode === "play" &&
      !defeatShown &&
      !world.finished &&
      world.eliminated.includes(match.player)
    ) {
      defeatShown = true;
      showEnd("defeat", true);
    }
  };

  const setPaused = (value: boolean): void => {
    if (match.mode === "showcase" || match.world.finished) return;
    if (value === paused) return;
    // Não pausa por cima da tela de fim.
    if (value && screens.visible()) return;
    paused = value;
    if (paused)
      screens.showPause(STRINGS[prefs.lang], () => setPaused(false), openMenu);
    else screens.hide();
  };

  window.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "p" && !e.ctrlKey && !e.metaKey)
      setPaused(!paused);
  });
  // Trocou de aba no meio da partida: pausa, para o jogador não apanhar
  // sozinho nem perder a briga que estava assistindo. O fundo do menu segue.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) setPaused(true);
  });

  if (params.has("watch")) play("watch");
  else openMenu();

  startLoop({
    step() {
      if (!paused) match.step();
    },
    frame(alpha, seconds) {
      match.frame(paused ? 1 : alpha, seconds, view, dpr);
      checkEnd();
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
