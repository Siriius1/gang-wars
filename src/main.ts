import { startApp } from "./ui/app";
import { loadFighters } from "./ui/fighter";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Canvas #game não encontrado no index.html");

// Espera as peças dos bonecos (são pequenas) para o menu já abrir com elas.
// Se alguma falhar, o jogo abre mesmo assim, com bolinhas no lugar delas.
void loadFighters().then(() => startApp(canvas));
