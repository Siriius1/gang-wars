// Controles da câmera: teclado (WASD e setas), mouse na borda da tela, roda
// para zoom, botão do meio para arrastar e clique no minimapa. Os eventos só
// anotam o que aconteceu; update() aplica tudo uma vez por quadro.
// Seleção e ordens ficam no orderInput.ts.

import { clampCamera, panBy, zoomAt, type Camera, type View } from "./camera";
import { minimapToWorld } from "./minimap";

/** Velocidade da câmera em pixels de tela por segundo. */
const PAN_SPEED = 900;
/** Distância da borda da tela que faz a câmera andar. */
const EDGE = 10;

export type CameraInput = {
  update(camera: Camera, view: View, seconds: number): Camera;
  /** Se o jogador mexeu na câmera alguma vez (para esconder a dica). */
  used(): boolean;
  dispose(): void;
};

export function createCameraInput(
  canvas: HTMLCanvasElement,
  mapSize: number,
  home: () => Camera,
): CameraInput {
  const keys = new Set<string>();
  let mouse: { x: number; y: number } | null = null;
  let zoomSteps: { x: number; y: number; factor: number }[] = [];
  let drag = { x: 0, y: 0 };
  let dragging = false;
  let minimapDrag = false;
  let jumpTo: { x: number; y: number } | null = null;
  let goHome = false;
  let touched = false;
  let lastView: View = { width: 1, height: 1 };

  const local = (e: MouseEvent): { x: number; y: number } => {
    // A posição do mouse precisa ser medida a partir do canvas na página.
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    // Atalhos com Ctrl (como Ctrl+A, selecionar todos) não mexem na câmera.
    if (e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (key === "h") goHome = true;
    keys.add(key);
    if (key.startsWith("arrow")) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    keys.delete(e.key.toLowerCase());
  };
  const onBlur = (): void => {
    keys.clear();
    dragging = false;
    minimapDrag = false;
  };
  const onMove = (e: MouseEvent): void => {
    const p = local(e);
    if (dragging && mouse) {
      drag.x += mouse.x - p.x;
      drag.y += mouse.y - p.y;
    }
    mouse = p;
    if (minimapDrag)
      jumpTo = minimapToWorld(lastView, mapSize, p.x, p.y) ?? jumpTo;
  };
  const onLeave = (): void => {
    mouse = null;
  };
  const onDown = (e: MouseEvent): void => {
    const p = local(e);
    if (e.button === 1) {
      dragging = true;
      e.preventDefault();
    }
    if (e.button === 0) {
      const target = minimapToWorld(lastView, mapSize, p.x, p.y);
      if (target) {
        jumpTo = target;
        minimapDrag = true;
      }
    }
  };
  const onUp = (): void => {
    dragging = false;
    minimapDrag = false;
  };
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const p = local(e);
    zoomSteps.push({ x: p.x, y: p.y, factor: Math.pow(1.0015, -e.deltaY) });
  };
  const onContextMenu = (e: Event): void => e.preventDefault();

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("mouseup", onUp);
  canvas.addEventListener("mousemove", onMove);
  canvas.addEventListener("mouseleave", onLeave);
  canvas.addEventListener("mousedown", onDown);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContextMenu);

  return {
    update(camera, view, seconds) {
      lastView = view;
      let next = camera;

      if (goHome) {
        next = home();
        goHome = false;
        touched = true;
      }
      if (jumpTo) {
        next = { ...next, x: jumpTo.x, y: jumpTo.y };
        jumpTo = null;
        touched = true;
      }

      let dx = 0;
      let dy = 0;
      if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
      if (keys.has("d") || keys.has("arrowright")) dx += 1;
      if (keys.has("w") || keys.has("arrowup")) dy -= 1;
      if (keys.has("s") || keys.has("arrowdown")) dy += 1;
      if (mouse && !dragging && !minimapDrag) {
        if (mouse.x < EDGE) dx -= 1;
        if (mouse.x > view.width - EDGE) dx += 1;
        if (mouse.y < EDGE) dy -= 1;
        if (mouse.y > view.height - EDGE) dy += 1;
      }
      if (dx || dy) {
        const length = Math.hypot(dx, dy);
        next = panBy(
          next,
          (dx / length) * PAN_SPEED * seconds,
          (dy / length) * PAN_SPEED * seconds,
        );
        touched = true;
      }

      if (drag.x || drag.y) {
        next = panBy(next, drag.x, drag.y);
        drag = { x: 0, y: 0 };
        touched = true;
      }
      for (const step of zoomSteps) {
        next = zoomAt(next, view, step.x, step.y, step.factor);
        touched = true;
      }
      zoomSteps = [];

      return clampCamera(next, mapSize);
    },
    used: () => touched,
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("mouseup", onUp);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
      canvas.removeEventListener("mousedown", onDown);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContextMenu);
    },
  };
}
