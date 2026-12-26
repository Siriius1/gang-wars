// Percebe quando a conexão morreu. O navegador leva até meio minuto para
// notar que o outro lado sumiu; aqui, cada um manda um "estou aqui" por
// segundo, e quem passa muitos segundos sem ouvir nada desliga.
//
// Conta batidas, e não o relógio: se este computador é que travou ou dormiu,
// ao voltar ele conta uma batida só, e não desliga de quem está bem.

import type { Link } from "./link";

const BEAT_MS = 1000;
/** Batidas sem ouvir nada até desistir. */
export const SILENCE = 12;
/** Não é uma mensagem do jogo: fica só aqui. */
const BEAT = ".";

export function withHeartbeat(link: Link): Link {
  return {
    send: (text) => link.send(text),
    close: () => link.close(),
    listen(onText, onClose) {
      let missed = 0;
      const timer = setInterval(() => {
        if (++missed > SILENCE) link.close();
        else link.send(BEAT);
      }, BEAT_MS);
      link.listen(
        (text) => {
          missed = 0;
          if (text !== BEAT) onText(text);
        },
        () => {
          clearInterval(timer);
          onClose();
        },
      );
    },
  };
}
