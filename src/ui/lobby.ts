// As telas de jogar com amigos: trocar os convites e a sala onde cada um
// escolhe a gangue. A conexão está em src/net; aqui é só a conversa com o
// jogador.

import { unpack } from "../net/code";
import { knock, LINK_MS, openDoor, Refused, type Refusal } from "../net/door";
import {
  acceptInvite,
  createInvite,
  type Invite,
  type Link,
} from "../net/link";
import {
  createGuestRoom,
  createHostRoom,
  MAX_SEATS,
  type HostRoom,
  type Room,
  type RoomEvents,
  type Wish,
} from "../net/room";
import { newSecret, secretIn } from "../net/seal";
import { DIFFICULTIES, GANG_IDS } from "../sim/config";
import type { GangId } from "../sim/types";
import { LOGO_URL } from "./emblems";
import { STRINGS } from "./i18n";
import { LOOK_IDS, type LookId } from "./looks";
import { button, el, segmented, type Screens } from "./menu";
import { GANG_STYLE } from "./palette";
import { portrait } from "./portrait";
import type { Prefs } from "./settings";

/** Sem o correio por este tempo, a tela passa para o convite por código. */
const POST_MS = 8000;
/** Convites copiados e ainda sem resposta; passou disso, o mais velho sai. */
const MAX_PENDING = 6;

export type LobbyHandlers = {
  prefs(): Prefs;
  onChange(prefs: Prefs): void;
  /** O visual que o jogador usa em cada gangue. */
  lookOf(gang: GangId): LookId;
  /** Qual versão do jogo é esta: as duas precisam ser iguais. */
  version: string;
  events: Pick<RoomEvents, "onStart" | "onTurn" | "onDrop" | "onAlone">;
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

/** O endereço da sala, o mesmo para todos: quem abrir entra direto. */
const roomUrl = (secret: string): string =>
  `${location.origin}${location.pathname}#sala=${secret}`;

/** O endereço que já abre o jogo com um convite por código dentro. */
const inviteUrl = (code: string): string =>
  `${location.origin}${location.pathname}#convite=${code}`;

/** O convite no fim do endereço da página, de um tipo ou do outro. */
export const invitedBy = (hash: string): string | undefined =>
  /^#(sala|convite)=.+$/.exec(hash)?.[0];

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
  const wish = (): Wish => ({
    gang: handlers.prefs().gang,
    looks: Object.fromEntries(
      GANG_IDS.map((gang) => [gang, handlers.lookOf(gang)]),
    ),
  });

  /** `again`: tentar de novo o que deu errado. */
  function welcome(problem = "", again?: () => void): void {
    const create = button(
      text().onlineHost,
      again ? "secondary" : "primary",
      host,
    );
    const retry = again && button(text().onlineAgain, "primary", again);
    show(
      panel(
        problem
          ? el("p", "lobby-problem", problem)
          : el("p", "detail", text().onlineIntro),
        el("div", "actions", "", [
          ...(retry ? [retry] : []),
          create,
          button(text().onlineJoin, "secondary", () => paste()),
          button(text().menu, "secondary", () => {
            lobby.leave();
            handlers.onMenu();
          }),
        ]),
      ),
      retry ?? create,
    );
  }

  // --------------------------------------------------------- quem convida

  function host(): void {
    drop();
    const made = createHostRoom(handlers.version, wish(), {
      ...events,
      onStart(start) {
        showing = false;
        events.onStart(start);
      },
      onChange: () => {
        if (showing) draw(made, invites.root);
      },
      onClosed: () => undefined,
    });
    const invites = inviteBox(made);
    cancel = invites.dispose;
    room = made;
    draw(made, invites.root);
  }

  /**
   * Chamar os amigos. O normal é um link só para todos, e quem abre entra
   * sozinho. Isso depende do correio (postbox.ts), que é de fora: se ele não
   * responder, aparece no lugar o convite por código, que não depende de nada.
   */
  function inviteBox(to: HostRoom): { root: HTMLElement; dispose(): void } {
    const secret = newSecret();
    const copy = copier(() => roomUrl(secret));
    copy.ready(text().onlineCreating, false);
    const byLink = el("div", "lobby-steps", "", [
      copy.root,
      el("p", "lobby-hint", text().onlineOneLink),
    ]);
    const note = el("p", "lobby-problem", text().onlineNoPost);
    const swap = el("button", "text-button");
    swap.type = "button";
    swap.addEventListener("click", () => {
      chosen = true;
      note.hidden = true;
      choose(!byCode.hidden);
    });
    const byCode = el("div", "", "", [note]);
    let codes: ReturnType<typeof codeBox> | null = null;
    /** O jogador já escolheu um dos dois: não trocar por conta própria. */
    let chosen = false;
    let open = false;
    const choose = (link: boolean): void => {
      if (!link && !codes) {
        // Só agora, porque preparar um convite ocupa a rede.
        codes = codeBox(to);
        byCode.append(codes.root);
      }
      byLink.hidden = !link;
      byCode.hidden = link;
      // Sem correio, não há link para onde voltar.
      swap.hidden = !link && !open;
      swap.textContent = link ? text().onlineUseCode : text().onlineUseLink;
    };
    choose(true);

    let slow = 0;
    const wait = (): void => {
      clearTimeout(slow);
      slow = window.setTimeout(() => {
        if (!chosen) choose(false);
      }, POST_MS);
    };
    wait();
    byCode.addEventListener("click", () => (chosen = true));
    const shut = openDoor(secret, {
      full: () => to.seats().length >= MAX_SEATS,
      onLink: (link) => to.join(link),
      onState(now) {
        open = now;
        if (!open) return wait();
        clearTimeout(slow);
        copy.ready(text().onlineCopyInvite, true);
        choose(chosen ? !byLink.hidden : true);
      },
    });
    return {
      root: el("div", "lobby-invite", "", [byLink, byCode, swap]),
      dispose() {
        clearTimeout(slow);
        shut();
        codes?.dispose();
      },
    };
  }

  /**
   * Os dois passos do convite por código: copiar um e colar a resposta.
   * Cada convite serve para uma pessoa só. O próximo fica pronto antes do
   * clique, porque o navegador só deixa copiar logo depois dele, e preparar
   * um leva até 3 segundos.
   */
  function codeBox(to: HostRoom): { root: HTMLElement; dispose(): void } {
    const pending = new Map<number, Invite>();
    let next: { tag: number; invite: Invite } | null = null;
    // Começa num número qualquer: a resposta de uma sala antiga não serve.
    let tag = Math.floor(Math.random() * 256);
    let closed = false;
    let connecting = 0;
    const problem = el("p", "lobby-problem");
    const status = el("p", "detail");
    const copy = copier(
      () => next && inviteUrl(next.invite.code),
      () => {
        if (!next) return;
        pending.set(next.tag, next.invite);
        next = null;
        const [oldest] = pending;
        if (oldest && pending.size > MAX_PENDING) forget(oldest[0]);
        void prepare(text().onlineCopyAnother);
      },
    );
    const forget = (which: number): void => {
      pending.get(which)?.cancel();
      pending.delete(which);
    };
    async function prepare(label: string): Promise<void> {
      copy.ready(text().onlineCreating, false);
      tag = (tag + 1) % 256;
      const mine = tag;
      try {
        const invite = await createInvite(mine);
        if (closed) return invite.cancel();
        next = { tag: mine, invite };
        copy.ready(label, true);
      } catch {
        problem.textContent = text().onlineFailed;
      }
    }
    async function connect(reply: string): Promise<void> {
      const { tag: which } = unpack(reply, "A");
      const invite = pending.get(which);
      if (!invite) throw new Error("Resposta de outro convite");
      await invite.accept(reply);
      // Este convite já foi usado: só falta a rede deixar.
      pending.delete(which);
      status.textContent = text().onlineConnecting;
      connecting++;
      let done = false;
      const finish = (failed: boolean): void => {
        if (done || closed) return;
        done = true;
        if (--connecting === 0) status.textContent = "";
        if (!failed) return;
        invite.cancel();
        problem.textContent = text().onlineFailed;
      };
      setTimeout(() => finish(true), LINK_MS);
      const link = await invite.link;
      if (closed || done) return link.close();
      finish(false);
      to.join(link);
    }
    const box = pasteBox(() => {
      const reply = box.value;
      problem.textContent = "";
      if (!reply.trim()) return;
      connect(reply).then(
        () => undefined,
        () => (problem.textContent = text().onlineBadCode),
      );
      box.value = "";
    });
    void prepare(text().onlineCopyInvite);
    return {
      root: el("div", "lobby-codes", "", [
        el("div", "lobby-steps", "", [
          el("div", "", "", [
            el("p", "lobby-step", text().onlineSendInvite),
            copy.root,
          ]),
          el("label", "", text().onlinePasteReply, [box]),
        ]),
        status,
        problem,
      ]),
      dispose() {
        closed = true;
        next?.invite.cancel();
        for (const which of [...pending.keys()]) forget(which);
      },
    };
  }

  // ------------------------------------------------------ quem foi chamado

  function paste(): void {
    const problem = el("p", "lobby-problem");
    const code = pasteBox(() => {
      problem.textContent = "";
      if (!code.value.trim()) return;
      arrive(code.value).catch(
        () => (problem.textContent = text().onlineBadCode),
      );
    });
    show(
      panel(
        el("label", "", text().onlinePasteInvite, [code]),
        problem,
        el("div", "actions", "", [back()]),
      ),
      code,
    );
  }

  /** Com um convite na mão. Rejeita se o texto não for um. */
  async function arrive(invite: string): Promise<void> {
    const secret = secretIn(invite);
    if (secret) visit(secret);
    else await join(invite);
  }

  /** Pelo link da sala: entra sozinho. */
  function visit(secret: string): void {
    drop();
    const mine = attempt;
    const visiting = knock(secret);
    cancel = visiting.cancel;
    show(
      panel(
        el("p", "lobby-entering", text().onlineEntering),
        el("div", "actions", "", [back()]),
      ),
    );
    visiting.link.then(
      (link) => {
        if (mine !== attempt) return link.close();
        cancel = null;
        enter(link);
      },
      (error: unknown) => {
        if (mine !== attempt) return;
        cancel = null;
        const why: Refusal = error instanceof Refused ? error.why : "network";
        welcome(text().onlineRefused[why], () => visit(secret));
      },
    );
  }

  /** Pelo código. Rejeita se o texto não for um convite. */
  async function join(code: string): Promise<void> {
    drop();
    const mine = attempt;
    const made = await acceptInvite(code);
    if (mine !== attempt) return made.cancel();
    cancel = made.cancel;
    void made.link.then((link) => {
      if (mine !== attempt) return link.close();
      cancel = null;
      enter(link);
    });
    const copy = copier(() => made.code);
    copy.ready(text().onlineCopyReply, true);
    show(
      panel(
        el("p", "lobby-step", text().onlineSendReply),
        copy.root,
        el("p", "detail", text().onlineReplyWait),
        el("div", "actions", "", [back()]),
      ),
      copy.button,
    );
  }

  function enter(link: Link): void {
    // O que o dono mandou antes chega já durante a criação, com `made` ainda
    // vazio: por isso nada aqui pode contar com ele pronto.
    let made: Room | null = null;
    let closed = false;
    const created = createGuestRoom(link, handlers.version, wish(), {
      ...events,
      onStart(start) {
        showing = false;
        events.onStart(start);
      },
      onChange: () => {
        if (made && showing) draw(made);
      },
      onClosed() {
        closed = true;
        room = null;
        if (showing) welcome(text().onlineLost);
      },
    });
    if (closed) return;
    room = made = created;
    draw(made);
  }

  // ---------------------------------------------------------------- a sala

  let invitePanel: HTMLElement | null = null;

  /** Redesenhada inteira a cada mudança, como o menu. */
  function draw(now: Room, invites?: HTMLElement): void {
    invitePanel = invites ?? invitePanel;
    const prefs = handlers.prefs();
    const t = text();
    const seats = now.seats();
    const me = now.me();
    const full = seats.length === MAX_SEATS;

    // Um cartão por gangue, com quem joga com ela. Clicar num livre troca.
    const cards = GANG_IDS.map((gang) => {
      const seat = seats.find((s) => s.gang === gang);
      const mine = seat !== undefined && seat.id === me?.id;
      let who = t.onlineComputer;
      if (mine) who = t.onlineYou;
      else if (seat) who = seat.id === 0 ? t.onlineOwner : t.onlineFriend;
      if (seat && !seat.same) who = t.onlineOtherVersion;
      else if (seat?.away) who = t.onlineAway(who);
      const card = el("button", "seat");
      card.type = "button";
      card.style.setProperty("--gang", GANG_STYLE[gang].main);
      card.classList.toggle("taken", seat !== undefined);
      card.setAttribute("aria-pressed", String(mine));
      // Com a sala cheia, clicar na de alguém troca as duas.
      card.disabled = mine || (seat !== undefined && (!full || seat.away));
      const logo = el("img", "gang-card-logo");
      logo.src = LOGO_URL[gang];
      logo.alt = "";
      card.append(
        portrait(
          gang,
          seat ? "fight" : "idle",
          118,
          112,
          seat ? safeLook(seat.look) : "none",
        ),
        el("strong", "", "", [logo, new Text(t.gangs[gang])]),
        el("span", "seat-who", who),
      );
      card.addEventListener("click", () => {
        handlers.onChange({ ...handlers.prefs(), gang });
        now.pick(gang);
      });
      return card;
    });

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

    let status = "";
    if (!now.sameVersion()) status = t.onlineVersion;
    else if (seats.some((s) => s.away && s.id !== me?.id))
      status = t.onlineFriendAway;
    else if (!now.host) status = t.onlineWaitHost;
    else if (full) status = t.onlineFull;
    else if (seats.length === 1) status = t.onlineEmpty;
    const actions = el("div", "actions");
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
    const body = panel(
      el("div", "seats", "", cards),
      ...(now.host && !full && invitePanel ? [invitePanel] : []),
      ...rules,
      ...(status ? [el("p", "detail lobby-status", status)] : []),
      actions,
    );
    body.classList.add("lobby-room");
    show(body);
  }

  // --------------------------------------------------------------- pedaços

  /** Onde se cola um código: reage na hora, sem precisar de outro botão. */
  function pasteBox(onPaste: () => void): HTMLTextAreaElement {
    const box = el("textarea", "code-box");
    box.placeholder = text().onlinePasteHere;
    box.rows = 2;
    box.spellcheck = false;
    box.addEventListener("input", onPaste);
    return box;
  }

  /**
   * O texto do convite não diz nada a ninguém, então fica escondido atrás do
   * botão. Só aparece, já marcado, se o navegador não deixar copiar.
   */
  function copier(value: () => string | null, onTaken?: () => void) {
    const box = el("textarea", "code-box");
    box.readOnly = true;
    box.rows = 3;
    const fallback = el("div", "copy-fallback", "", [
      el("p", "detail", text().onlineCopyFailed),
      box,
    ]);
    fallback.hidden = true;
    let label = "";
    let enabled = false;
    let praising = false;
    const refresh = (): void => {
      copy.textContent = praising ? text().onlineCopied : label;
      copy.classList.toggle("copied", praising);
      copy.disabled = !praising && !enabled;
    };
    let timer = 0;
    const copy = button("", "primary", () => {
      const code = value();
      if (!code) return;
      navigator.clipboard.writeText(code).then(
        () => {
          praising = true;
          fallback.hidden = true;
          clearTimeout(timer);
          timer = window.setTimeout(() => {
            praising = false;
            refresh();
          }, 2200);
          onTaken?.();
          refresh();
        },
        () => {
          box.value = code;
          fallback.hidden = false;
          box.select();
          onTaken?.();
        },
      );
    });
    copy.classList.add("copy-button");
    return {
      root: el("div", "copy", "", [copy, fallback]),
      button: copy,
      ready(next: string, on: boolean): void {
        label = next;
        enabled = on;
        refresh();
      },
    };
  }

  const lobby: Lobby = {
    open(invite) {
      if (room) draw(room);
      else if (invite)
        arrive(invite).catch(() => welcome(text().onlineBadCode));
      else welcome();
    },
    room: () => room,
    leave() {
      drop();
      showing = false;
      invitePanel = null;
      const old = room;
      room = null;
      old?.close();
    },
    hide: () => void (showing = false),
  };
  return lobby;
}
