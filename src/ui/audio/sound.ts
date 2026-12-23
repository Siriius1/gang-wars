// A mesa de som: guarda os efeitos prontos, toca o que acontece na partida e
// mistura as camadas da música. Os sons em si saem do synth.ts e do music.ts;
// quem decide volume e quantidade é o mix.ts.
//
// O navegador só libera som depois de um clique ou tecla, então tudo começa
// no primeiro gesto do jogador.

import type { GangId, World } from "../../sim/types";
import type { Cue } from "../cinema";
import type { Camera, View } from "../camera";
import { Gate, hear, Tension } from "./mix";
import { LAYERS, layerLevels, makeLayer, type Layer } from "./music";
import * as synth from "./synth";
import { RATE, type Samples } from "./synth";

/** Volumes escolhidos pelo jogador, de 0 a 1. */
export type Volumes = { sound: number; music: number };

/** Onde o jogador está: muda o volume e as camadas da música. */
export type Scene = "menu" | "match" | "paused" | "end";

export type UiSound = "tick" | "move" | "attack" | "buy" | "group" | "trophy";

export type Sound = {
  setVolumes(volumes: Volumes): void;
  setScene(scene: Scene): void;
  /** Os acontecimentos de um passo da partida. */
  hearWorld(
    world: World,
    player: GangId | null,
    camera: Camera,
    view: View,
  ): void;
  ui(sound: UiSound): void;
  finish(win: boolean): void;
  /** Os golpes da cena final. */
  scene(cue: Cue): void;
  /** Chuva de 0 a 1, e o clarão do relâmpago (o trovão vem depois). */
  weather(rain: number, flash: number): void;
};

/**
 * O teto da mesa inteira. Nos volumes de fábrica, dá uns −30 dB de média:
 * presente, mas discreto. O compressor antes dele segura os picos.
 */
const MASTER = 1.25;
/** Sons ao mesmo tempo, no máximo. */
const MAX_VOICES = 18;

const MAKERS: Record<string, () => Samples> = {
  ...Object.fromEntries(
    [0, 1, 2, 3].flatMap((v) => [
      [`punch${v}`, () => synth.punch(v, 0)],
      [`metal${v}`, () => synth.punch(v, 2)],
      [`ko${v}`, () => synth.knockout(v)],
    ]),
  ),
  arrow: synth.arrow,
  coin: synth.coin,
  jackpot: synth.jackpot,
  collapse: synth.collapse,
  alarm: synth.alarm,
  trophy: synth.trophy,
  arcadeWon: () => synth.arcade(true),
  arcadeLost: () => synth.arcade(false),
  rain: synth.rain,
  thunder: synth.thunder,
  tick: () => synth.tick(660),
  group: () => synth.tick(880),
  move: () => synth.order(false),
  attack: () => synth.order(true),
  buy: synth.buy,
  win: () => synth.fanfare(true),
  lose: () => synth.fanfare(false),
};

export function createSound(initial: Volumes): Sound {
  let context: AudioContext | null = null;
  let effects: GainNode | null = null;
  let music: GainNode | null = null;
  let volumes = initial;
  let scene: Scene = "menu";
  let voices = 0;
  let turn = 0;
  const buffers = new Map<string, AudioBuffer>();
  const layers = new Map<Layer, GainNode>();
  let rainGain: GainNode | null = null;
  let raining = 0;
  const gate = new Gate();
  const tension = new Tension();

  const store = (ctx: AudioContext, samples: Samples): AudioBuffer => {
    const buffer = ctx.createBuffer(1, samples.length, RATE);
    buffer.copyToChannel(samples, 0);
    return buffer;
  };

  /** Prepara um som por vez, com folga entre eles, para a tela não travar. */
  const prepare = async (ctx: AudioContext): Promise<void> => {
    const rest = (): Promise<void> => new Promise((r) => setTimeout(r, 12));
    for (const [name, make] of Object.entries(MAKERS)) {
      buffers.set(name, store(ctx, make()));
      await rest();
    }
    const tracks: [Layer, AudioBuffer][] = [];
    for (const layer of LAYERS) {
      tracks.push([layer, store(ctx, makeLayer(layer))]);
      await rest();
    }
    // Todas começam no mesmo instante: é o que mantém o compasso.
    const start = ctx.currentTime + 0.15;
    for (const [layer, buffer] of tracks) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      if (music) gain.connect(music);
      layers.set(layer, gain);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start(start);
    }
    mixMusic(2);
  };

  /** Leva a música ao volume certo, em `seconds` segundos. */
  const mixMusic = (seconds: number): void => {
    if (!context || !music || !effects) return;
    const now = context.currentTime;
    const hidden = document.hidden;
    const quiet = scene === "paused" ? 0.35 : scene === "end" ? 0.6 : 1;
    // Ao quadrado: o ouvido sente metade do controle como metade do volume.
    music.gain.setTargetAtTime(
      hidden ? 0 : volumes.music ** 2 * quiet,
      now,
      seconds / 3,
    );
    effects.gain.setTargetAtTime(
      hidden ? 0 : volumes.sound ** 2,
      now,
      seconds / 3,
    );
    const levels = layerLevels(scene === "match" ? tension.value : 0);
    for (const [layer, gain] of layers)
      gain.gain.setTargetAtTime(levels[layer], now, Math.max(0.3, seconds));
  };

  const unlock = (): void => {
    if (context) {
      if (context.state === "suspended") void context.resume();
      return;
    }
    if (typeof AudioContext === "undefined") return;
    const ctx = new AudioContext();
    context = ctx;
    // O compressor segura os picos quando muita coisa toca junto.
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -18;
    press.ratio.value = 5;
    const master = ctx.createGain();
    master.gain.value = MASTER;
    press.connect(master);
    master.connect(ctx.destination);
    effects = ctx.createGain();
    music = ctx.createGain();
    effects.gain.value = 0;
    music.gain.value = 0;
    effects.connect(press);
    music.connect(press);
    void prepare(ctx);
    mixMusic(0.2);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  document.addEventListener("visibilitychange", () => mixMusic(0.4));
  // Todo botão das telas e da loja faz o mesmo clique.
  document.addEventListener("click", (e) => {
    if (e.target instanceof Element && e.target.closest("button"))
      sound.ui("tick");
  });

  const play = (name: string, gain: number, pan = 0, rate = 1): void => {
    const buffer = buffers.get(name);
    if (!context || !effects || !buffer || gain < 0.02) return;
    if (voices >= MAX_VOICES || document.hidden) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const level = context.createGain();
    level.gain.value = gain;
    const side = context.createStereoPanner();
    side.pan.value = pan;
    source.connect(level);
    level.connect(side);
    side.connect(effects);
    voices++;
    source.onended = () => voices--;
    source.start();
  };

  const sound: Sound = {
    setVolumes(next) {
      volumes = next;
      mixMusic(0.15);
    },

    setScene(next) {
      if (next === scene) return;
      if (next === "menu" || scene === "menu") tension.value = 0;
      scene = next;
      mixMusic(1.2);
    },

    hearWorld(world, player, camera, view) {
      const now = performance.now() / 1000;
      let blows = 0;
      for (const event of world.events) {
        switch (event.kind) {
          case "punch": {
            const attacker = world.units.get(event.attackerId);
            if (!attacker) break;
            const { gain, pan } = hear(attacker, camera, view);
            blows += gain;
            if (
              event.target.kind === "base" &&
              event.target.gang === player &&
              gate.pass("alarm", now, 14)
            )
              play("alarm", 0.7);
            if (gain < 0.05 || !gate.pass("punch", now, 0.045)) break;
            const metal = world.upgrades[attacker.gang].attack >= 2;
            // Variação e tom mudam sempre: igual, soaria como metralhadora.
            turn = (turn + 1) % 12;
            play(
              `${metal ? "metal" : "punch"}${turn % 4}`,
              gain * 0.4,
              pan,
              0.92 + (turn % 5) * 0.045,
            );
            break;
          }
          case "unitDied": {
            const { gain, pan } = hear(event, camera, view);
            if (gain > 0.05 && gate.pass("ko", now, 0.09))
              play(`ko${event.id % 4}`, gain * 0.55, pan);
            break;
          }
          case "arrow": {
            const { gain, pan } = hear(world.bases[event.from], camera, view);
            if (gain > 0.05 && gate.pass("arrow", now, 0.08))
              play("arrow", gain * 0.4, pan);
            break;
          }
          case "arcadeTaken":
            // Só interessa se entrou ou saiu das mãos do jogador.
            if (event.gang === player) play("arcadeWon", 0.4);
            else if (event.from && event.from === player)
              play("arcadeLost", 0.4);
            break;
          case "reward":
            // Moeda é notícia da sua gangue, e não um som da rua.
            if (event.gang !== player) break;
            if (event.amount >= 100) play("jackpot", 0.6);
            else if (gate.pass("coin", now, 0.12)) play("coin", 0.16);
            break;
          case "baseDestroyed": {
            const { gain, pan } = hear(world.bases[event.gang], camera, view);
            // Uma base caindo se ouve da cidade inteira, mesmo de longe.
            play("collapse", Math.max(0.3, gain), pan);
            break;
          }
          default:
            break;
        }
      }
      tension.step(blows);
      if (gate.pass("mix", now, 0.5)) mixMusic(1.2);
    },

    ui(name) {
      play(
        name,
        name === "buy" || name === "trophy"
          ? 0.55
          : name === "tick"
            ? 0.3
            : 0.35,
      );
    },

    scene(cue) {
      turn = (turn + 1) % 12;
      if (cue === "blow") play(`punch${turn % 4}`, 0.5, 0, 0.9 + turn * 0.01);
      else if (cue === "final") {
        // Grave e lento, para combinar com a câmera lenta.
        play("metal0", 0.6, 0, 0.6);
        play("ko1", 0.7, 0, 0.55);
      } else play("ko2", 0.6, 0, 0.8);
    },

    weather(rain, flash) {
      if (flash > 0.5 && gate.pass("thunder", performance.now() / 1000, 3))
        window.setTimeout(() => play("thunder", 0.5), 900);
      const buffer = buffers.get("rain");
      if (!context || !effects || !buffer) return;
      if (!rainGain) {
        if (rain <= 0) return;
        rainGain = context.createGain();
        rainGain.gain.value = 0;
        rainGain.connect(effects);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(rainGain);
        source.start();
      }
      if (Math.abs(rain - raining) < 0.02 && rain !== 0) return;
      if (rain === raining) return;
      raining = rain;
      rainGain.gain.setTargetAtTime(rain * 0.16, context.currentTime, 0.6);
    },

    finish(win) {
      play(win ? "win" : "lose", 0.7);
    },
  };
  return sound;
}
