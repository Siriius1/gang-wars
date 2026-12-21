import { startApp } from "./ui/app";
import { preloadUnitArt } from "./ui/sprites";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Canvas #game não encontrado no index.html");

// Espera as artes dos bonecos (são pequenas) para o menu já abrir com elas.
// Se alguma falhar, o jogo abre mesmo assim, com o boneco desenhado em código.
preloadUnitArt(() => startApp(canvas));
