// O ajudante que calcula os sons em outra linha de execução. Ele não vê a
// tela nem a partida: faz as contas e entrega um som por vez.

import { RECIPES, type Made } from "./bank";

for (const { name, make } of RECIPES) {
  const made: Made = { name, samples: make() };
  // Passa a posse da memória em vez de copiar: são megabytes de música.
  self.postMessage(made, { transfer: [made.samples.buffer] });
}
self.close();
