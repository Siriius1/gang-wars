// As telas de jogar com um amigo: trocar o convite e, já ligados, a sala onde
// cada um escolhe a gangue. A conexão está em src/net; aqui é só a conversa
// com o jogador.

import { acceptInvite, createInvite, type Link } from "../net/link";
import { createRoom, type Room, type RoomEvents } from "../net/room";
import { DIFFICULTIES, GANG_IDS } from "../sim/config";
import type { GangId } from "../sim/types";
import { LOGO_URL } from "./emblems";
import { STRINGS } from "./i18n";
import { LOOK_IDS, type LookId } from "./looks";
import { button, el, segmented, type Screens } from "./menu";
import { GANG_STYLE } from "./palette";
import { portrait } from "./portrait";
import type { Prefs } from "./settings";

export type LobbyHandlers = {
  prefs(): Prefs;
  onChange(prefs: Prefs): void;
  /** O visual que o jogador usa em cada gangue. */
  lookOf(gang: GangId): LookId;
  /** Qual versão do jogo é esta: as duas precisam ser iguais. */
  version: string;
  events: Pick<RoomEvents, "onStart" | "onTurn" | "onLeft">;
  /** A conexão caiu (com ou sem partida rodando). */
  onClosed(): void;
  onMenu(): void;
};

export type Lobby = {
  /** A tela inicial, a sala se já estiver ligado, ou o convite recebido. */
  open(invite?: string): void;
  room(): Room | null;
  /** Desiste da conexão, ou sai da sala. */
  leave(): void;
  /** Outra tela tomou o lugar desta. */
  hide(): void;
};

/** O endereço que já abre o jogo com o convite dentro. */
const inviteUrl = (code: string): string =>
  `${location.origin}${location.pathname}#convite=${code}`;

/** Um visual que veio da rede: desconhecido vira a cabeça de sempre. */
export const safeLook = (look: string): LookId =>
  LOOK_IDS.find((id) => id === look) ?? "none";

export function createLobby(
  screens: Screens,
  { events, ...handlers }: LobbyHandlers,
): Lobby {
  let room: Room | null = null;
  let showing = false;
  /** A tentativa de conexão em andamento; trocar de tela a cancela. */
  let attempt = 0;
  let cancel: (() => void) | null = null;
  const text = () => STRINGS[handlers.prefs().lang];

  const panel = (...body: Node[]): HTMLElement =>
    el("div", "panel small lobby", "", [
      el("h2", "", text().onlineTitle),
      ...body,
    ]);
  const show = (body: HTMLElement, focus?: HTMLElement): void => {
    showing = true;
    screens.showPanel(body, handlers.prefs().gang, focus);
  };
  const drop = (): void => {
    attempt++;
    cancel?.();
    cancel = null;
  };
  const back = (): HTMLElement =>
    button(text().onlineBack, "secondary", () => {
      drop();
      welcome();
    });

  function welcome(problem = ""): void {
    const host = button(text().onlineHost, "primary", () => void invite());
    show(
      panel(
        ...(problem ? [el("p", "lobby-problem", problem)] : []),
        el("p", "detail", text().onlineIntro),
        el("div", "actions", "", [
          host,
          button(text().onlineJoin, "secondary", () => paste()),
        ]),
        el("div", "actions", "", [
          button(text().menu, "secondary", () => {
            lobby.leave();
            handlers.onMenu();
          }),
        ]),
      ),
      host,
    );
  }

  const busy = (message: string): void =>
    show(panel(el("p", "detail", message), el("div", "actions", "", [back()])));

  /** Quando a conexão fechar, abre a sala; se não fechar, conta o porquê. */
  const whenLinked = (
    linking: Promise<Link>,
    host: boolean,
    mine: number,
  ): void => {
    void linking.then((link) => {
      if (mine !== attempt) return link.close();
      cancel = null;
      enter(link, host);
    });
  };

  async function invite(): Promise<void> {
    drop();
    const mine = attempt;
    busy(text().onlineCreating);
    try {
      const made = await createInvite();
      if (mine !== attempt) return made.cancel();
      cancel = made.cancel;
      whenLinked(made.link, true, mine);
      const problem = el("p", "lobby-problem");
      const reply = pasteBox();
      const connect = button(text().onlineConnect, "primary", () => {
        problem.textContent = "";
        made
          .accept(reply.value)
          .then(() => waitLink(connect, problem, mine))
          .catch(() => (problem.textContent = text().onlineBadCode));
      });
      const copy = copyButton(inviteUrl(made.code), text().onlineCopyInvite);
      show(
        panel(
          el("p", "lobby-step", text().onlineSendInvite),
          copy,
          el("label", "", text().onlinePasteReply, [reply]),
          problem,
          el("div", "actions", "", [connect, back()]),
        ),
        copy.querySelector("button") ?? undefined,
      );
    } catch {
      if (mine === attempt) welcome(text().onlineFailed);
    }
  }

  /** O código foi aceito; falta a rede deixar. Depois de um tempo, desiste. */
  function waitLink(
    connect: HTMLButtonElement,
    problem: HTMLElement,
    mine: number,
  ): void {
    connect.disabled = true;
    connect.textContent = text().onlineConnecting;
    problem.textContent = "";
    setTimeout(() => {
      if (mine !== attempt || room) return;
      drop();
      welcome(text().onlineFailed);
    }, 20_000);
  }

  function paste(): void {
    const problem = el("p", "lobby-problem");
    const code = pasteBox();
    show(
      panel(
        el("label", "", text().onlinePasteInvite, [code]),
        problem,
        el("div", "actions", "", [
          button(text().onlineNext, "primary", () => {
            join(code.value).catch(
              () => (problem.textContent = text().onlineBadCode),
            );
          }),
          back(),
        ]),
      ),
      code,
    );
  }

  /** Rejeita se o texto não for um convite. */
  async function join(code: string): Promise<void> {
    drop();
    const mine = attempt;
    const made = await acceptInvite(code);
    if (mine !== attempt) return made.cancel();
    cancel = made.cancel;
    whenLinked(made.link, false, mine);
    const copy = copyButton(made.code, text().onlineCopyReply);
    show(
      panel(
        el("p", "lobby-step", text().onlineSendReply),
        copy,
        el("p", "detail", text().onlineReplyWait),
        el("div", "actions", "", [back()]),
      ),
      copy.querySelector("button") ?? undefined,
    );
  }

  function enter(link: Link, host: boolean): void {
    const { gang } = handlers.prefs();
    room = createRoom(
      link,
      host,
      handlers.version,
      { gang, look: handlers.lookOf(gang) },
      handlers.lookOf,
      {
        ...events,
        onStart(start) {
          showing = false;
          events.onStart(start);
        },
        onChange: () => {
          if (room && showing) draw(room);
        },
        onClosed() {
          room = null;
          handlers.onClosed();
          if (showing) welcome(text().onlineLost);
        },
      },
    );
    draw(room);
  }

  /** A sala. Redesenhada inteira a cada mudança, como o menu. */
  function draw(now: Room): void {
    const prefs = handlers.prefs();
    const t = text();
    const mine = now.mine();
    const theirs = now.theirs();
    const seat = (
      who: string,
      pick: { gang: GangId; look: string } | null,
    ): HTMLElement => {
      const box = el("div", "seat", "", [el("span", "field-label", who)]);
      if (!pick) return box;
      box.style.setProperty("--gang", GANG_STYLE[pick.gang].main);
      box.append(
        portrait(pick.gang, "fight", 150, 140, safeLook(pick.look)),
        el("strong", "", t.gangs[pick.gang]),
      );
      return box;
    };
    const gangs = el("div", "lobby-gangs");
    for (const gang of GANG_IDS) {
      const logo = el("img", "gang-card-logo");
      logo.src = LOGO_URL[gang];
      logo.alt = "";
      const b = button(t.gangs[gang], "secondary", () => {
        handlers.onChange({ ...handlers.prefs(), gang });
        now.pick({ gang, look: handlers.lookOf(gang) });
      });
      b.prepend(logo);
      b.disabled = gang === theirs?.gang;
      b.setAttribute("aria-pressed", String(gang === mine.gang));
      b.style.setProperty("--gang", GANG_STYLE[gang].main);
      gangs.append(b);
    }
    const change = (next: Partial<Prefs>): void => {
      handlers.onChange({ ...handlers.prefs(), ...next });
      draw(now);
    };
    const rules = now.host
      ? [
          el("div", "lobby-rules", "", [
            segmented(
              t.mode,
              [false, true].map((blackout) => ({
                label: blackout ? t.modeBlackout : t.modeNormal,
                active: blackout === prefs.blackout,
                pick: () => change({ blackout }),
              })),
            ),
            segmented(
              t.difficulty,
              DIFFICULTIES.map((difficulty) => ({
                label: t.difficulties[difficulty],
                active: difficulty === prefs.difficulty,
                pick: () => change({ difficulty }),
              })),
            ),
          ]),
        ]
      : [el("p", "detail", t.onlineHostRules)];
    const actions = el("div", "actions");
    let status = "";
    if (!now.sameVersion()) status = t.onlineVersion;
    else if (!now.host) status = t.onlineWaitHost;
    else if (!now.canStart()) status = t.onlineFriendAway;
    if (now.host) {
      const start = button(t.onlineStart, "primary", () =>
        now.start(handlers.prefs(), Math.floor(Math.random() * 1_000_000) + 1),
      );
      start.disabled = !now.canStart();
      actions.append(start);
    }
    actions.append(
      button(t.onlineLeave, "secondary", () => {
        lobby.leave();
        handlers.onMenu();
      }),
    );
    show(
      panel(
        el("div", "seats", "", [
          seat(t.onlineYou, mine),
          el("span", "versus", "VS"),
          seat(t.onlineFriend, theirs),
        ]),
        gangs,
        ...rules,
        ...(status ? [el("p", "detail", status)] : []),
        actions,
      ),
    );
  }

  function pasteBox(): HTMLTextAreaElement {
    const box = el("textarea", "code-box");
    box.placeholder = text().onlinePasteHere;
    box.rows = 2;
    box.spellcheck = false;
    return box;
  }

  /**
   * O texto do convite não diz nada a ninguém, então fica escondido atrás do
   * botão. Só aparece, já marcado, se o navegador não deixar copiar.
   */
  function copyButton(value: string, label: string): HTMLElement {
    const box = el("textarea", "code-box");
    box.value = value;
    box.readOnly = true;
    box.rows = 3;
    const fallback = el("div", "copy-fallback", "", [
      el("p", "detail", text().onlineCopyFailed),
      box,
    ]);
    fallback.hidden = true;
    let timer = 0;
    const copy = button(label, "primary", () => {
      navigator.clipboard.writeText(value).then(
        () => {
          copy.textContent = text().onlineCopied;
          copy.classList.add("copied");
          clearTimeout(timer);
          timer = window.setTimeout(() => {
            copy.textContent = label;
            copy.classList.remove("copied");
          }, 2200);
        },
        () => {
          fallback.hidden = false;
          box.select();
        },
      );
    });
    copy.classList.add("copy-button");
    return el("div", "copy", "", [copy, fallback]);
  }

  const lobby: Lobby = {
    open(invite) {
      if (room) draw(room);
      else if (invite) join(invite).catch(() => welcome(text().onlineBadCode));
      else welcome();
    },
    room: () => room,
    leave() {
      drop();
      showing = false;
      const old = room;
      room = null;
      old?.close();
    },
    hide: () => void (showing = false),
  };
  return lobby;
}
