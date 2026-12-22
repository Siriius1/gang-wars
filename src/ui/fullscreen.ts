// Botão de tela cheia, no canto de baixo à direita, ao lado do minimapa.
// Em tela cheia a janela é a tela inteira, então a câmera na borda funciona
// em qualquer canto do monitor, sem o mouse escapar para a barra do Chrome.
// Não tem atalho: o F já é "atacar andando". O F11 do navegador também
// serve, e o Esc do navegador sai da tela cheia (nesse caso ele não pausa,
// porque o navegador não repassa essa tecla para a página).

import type { Strings } from "./i18n";

export function createFullscreenButton(text: () => Strings): void {
  // Navegadores sem suporte (como o Safari do iPhone) ou o jogo dentro de um
  // iframe sem permissão: sem botão, em vez de um botão que não faz nada.
  if (!document.fullscreenEnabled) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "fullscreen-toggle";
  // Sem foco: Espaço ou Enter depois do clique não ligam e desligam de novo.
  button.addEventListener("mousedown", (e) => e.preventDefault());

  const refresh = (): void => {
    const on = document.fullscreenElement !== null;
    const label = on ? text().exitFullscreen : text().fullscreen;
    button.textContent = on ? "⤡" : "⤢";
    button.title = label;
    button.setAttribute("aria-label", label);
  };

  button.addEventListener("click", () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    // O pedido pode ser recusado (por exemplo, sem clique do usuário);
    // aí só não entra em tela cheia, sem erro na tela.
    else document.documentElement.requestFullscreen().catch(() => undefined);
  });
  document.addEventListener("fullscreenchange", refresh);
  // O idioma pode mudar no menu; o texto é lido de novo ao passar o mouse.
  button.addEventListener("pointerenter", refresh);

  refresh();
  document.body.append(button);
}
