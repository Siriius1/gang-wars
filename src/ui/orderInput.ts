// Mouse e teclado para selecionar e dar ordens, no estilo dos RTS clássicos:
// - botão esquerdo: clique seleciona um boneco, arrastar seleciona vários;
//   com Shift, soma à seleção (no clique, tira se já estava);
// - botão direito: anda até o ponto ou ataca o inimigo sob o cursor
//   (também vale no minimapa);
// - F e depois clique esquerdo: atacar andando (Esc ou botão direito cancela);
// - Ctrl+A seleciona todos;
// - Ctrl+1 a 9 guarda um grupo e 1 a 9 chama (com Shift, soma).
// Fora isso, o Esc é a pausa (app.ts).
// O atacar andando dos RTS costuma ser A + clique, mas aqui o A já move a
// câmera (WASD), então ficou o F, de "fight".
// Como na câmera, os eventos só anotam ações; o app aplica uma vez por quadro.

import type { Vec } from "../sim/types";

/** Quanto o mouse precisa andar para o clique virar arrasto, em pixels. */
const DRAG_THRESHOLD = 5;

export type OrderAction =
  | { kind: "box"; a: Vec; b: Vec; additive: boolean }
  | { kind: "click"; at: Vec; additive: boolean }
  | { kind: "command"; at: Vec }
  | { kind: "attackMove"; at: Vec }
  | { kind: "all" }
  | { kind: "saveGroup"; slot: number }
  | { kind: "group"; slot: number; additive: boolean };

export type OrderInput = {
  /** Retângulo sendo arrastado agora, em coordenadas do mundo. */
  box(): { a: Vec; b: Vec } | null;
  /** Se o próximo clique esquerdo é um atacar andando. */
  armed(): boolean;
  /** Onde o mouse está, em coordenadas do mundo (para trocar o cursor). */
  pointer(): Vec | null;
  /** Devolve as ações desde o último quadro e esvazia a fila. */
  take(): OrderAction[];
  dispose(): void;
};

export function createOrderInput(
  canvas: HTMLCanvasElement,
  convert: {
    /** Ponto da tela para o mundo, com a câmera atual. */
    toWorld(sx: number, sy: number): Vec;
    /** O ponto do mundo sob o minimapa, ou undefined fora dele. */
    minimap(sx: number, sy: number): Vec | undefined;
  },
): OrderInput {
  let actions: OrderAction[] = [];
  let mouse: Vec | null = null;
  let armed = false;
  // O começo do arrasto fica guardado no mundo: se a câmera andar durante o
  // arrasto, o canto inicial continua preso ao chão.
  let press: { screen: Vec; world: Vec; dragging: boolean } | null = null;

  const local = (e: MouseEvent): Vec => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDown = (e: MouseEvent): void => {
    const p = local(e);
    const onMinimap = convert.minimap(p.x, p.y);
    if (e.button === 0 && armed) {
      // No minimapa, o clique continua sendo da câmera.
      if (!onMinimap) {
        actions.push({ kind: "attackMove", at: convert.toWorld(p.x, p.y) });
        armed = false;
      }
      return;
    }
    if (e.button === 0 && !onMinimap) {
      press = { screen: p, world: convert.toWorld(p.x, p.y), dragging: false };
    }
    if (e.button === 2 && armed) {
      armed = false;
      return;
    }
    if (e.button === 2) {
      actions.push({
        kind: "command",
        at: onMinimap ?? convert.toWorld(p.x, p.y),
      });
    }
  };
  const onMove = (e: MouseEvent): void => {
    mouse = local(e);
    if (
      press &&
      Math.hypot(mouse.x - press.screen.x, mouse.y - press.screen.y) >
        DRAG_THRESHOLD
    )
      press.dragging = true;
  };
  const onUp = (e: MouseEvent): void => {
    if (e.button !== 0 || !press) return;
    const p = local(e);
    if (press.dragging)
      actions.push({
        kind: "box",
        a: press.world,
        b: convert.toWorld(p.x, p.y),
        additive: e.shiftKey,
      });
    else actions.push({ kind: "click", at: press.world, additive: e.shiftKey });
    press = null;
  };
  const onLeave = (): void => {
    mouse = null;
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      // Sem isso, o navegador selecionaria o texto da página.
      e.preventDefault();
      actions.push({ kind: "all" });
    }
    // Pelo código da tecla, e não pela letra: com Shift, o 1 vira "!".
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (digit && !e.repeat) {
      const slot = Number(digit);
      if (e.ctrlKey || e.metaKey) {
        // Sem isso, o Chrome trocaria de aba.
        e.preventDefault();
        actions.push({ kind: "saveGroup", slot });
      } else actions.push({ kind: "group", slot, additive: e.shiftKey });
    }
    if (e.ctrlKey || e.metaKey) return;
    if (e.key.toLowerCase() === "f") armed = true;
    if (e.key === "Escape" && armed) {
      // Com o atacar andando armado, o Esc só cancela. O preventDefault avisa
      // o app (que escuta depois, na window) para não pausar com esse Esc.
      armed = false;
      e.preventDefault();
    }
  };
  const onBlur = (): void => {
    press = null;
    armed = false;
  };

  canvas.addEventListener("mousedown", onDown);
  canvas.addEventListener("mousemove", onMove);
  canvas.addEventListener("mouseleave", onLeave);
  // Soltar fora do canvas também termina o arrasto.
  window.addEventListener("mouseup", onUp);
  // No document, e não na window: o evento passa pelo document antes de
  // chegar à window, então este Esc é tratado antes do Esc da pausa.
  document.addEventListener("keydown", onKeyDown);
  window.addEventListener("blur", onBlur);

  return {
    box() {
      if (!press?.dragging || !mouse) return null;
      return { a: press.world, b: convert.toWorld(mouse.x, mouse.y) };
    },
    armed: () => armed,
    pointer: () => (mouse ? convert.toWorld(mouse.x, mouse.y) : null),
    take() {
      const taken = actions;
      actions = [];
      return taken;
    },
    dispose() {
      canvas.removeEventListener("mousedown", onDown);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("mouseup", onUp);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onBlur);
    },
  };
}
