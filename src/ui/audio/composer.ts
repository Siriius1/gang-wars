// Pede os sons ao ajudante (composer.worker.ts) e avisa conforme chegam. Antes
// as contas rodavam na mesma linha que desenha, e cada instrumento da música
// travava a tela por uns 60 ms logo no começo da partida.

import { RECIPES, type Made } from "./bank";

/** Entrega todos os sons, um a um. A promessa resolve depois do último. */
export async function compose(deliver: (made: Made) => void): Promise<void> {
  const missing = new Set(RECIPES.map((r) => r.name));
  const take = (made: Made): void => {
    missing.delete(made.name);
    deliver(made);
  };
  await inWorker(missing, take);
  // Sem ajudante (navegador antigo ou bloqueado), faz aqui mesmo, com folga
  // entre um som e outro.
  for (const { name, make } of RECIPES) {
    if (!missing.has(name)) continue;
    take({ name, samples: make() });
    await new Promise((r) => setTimeout(r, 12));
  }
}

function inWorker(
  missing: ReadonlySet<string>,
  take: (made: Made) => void,
): Promise<void> {
  return new Promise((done) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./composer.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      done();
      return;
    }
    worker.onmessage = (e: MessageEvent<Made>) => {
      take(e.data);
      if (missing.size === 0) done();
    };
    worker.onerror = () => {
      worker.terminate();
      done();
    };
  });
}
