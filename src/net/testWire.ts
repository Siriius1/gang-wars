// Só para os testes: um fio de mentira entre dois lados, no lugar do WebRTC.

import type { Link } from "./link";

/** `deliver` decide quando cada mensagem chega; sem ele, é na hora. */
export function wire(
  deliver: (send: () => void, from: 0 | 1) => void = (send) => send(),
): [Link, Link] {
  const ears: (((text: string) => void) | null)[] = [null, null];
  const shuts: ((() => void) | null)[] = [null, null];
  const early: string[][] = [[], []];
  let open = true;
  const end = (me: 0 | 1): Link => ({
    send(text) {
      const other = 1 - me;
      deliver(() => {
        if (!open) return;
        if (ears[other]) ears[other](text);
        else early[other]!.push(text);
      }, me);
    },
    listen(onText, onClose) {
      ears[me] = onText;
      shuts[me] = onClose;
      for (const text of early[me]!.splice(0)) onText(text);
      if (!open) onClose();
    },
    close() {
      if (!open) return;
      open = false;
      for (const shut of shuts) shut?.();
    },
  });
  return [end(0), end(1)];
}
