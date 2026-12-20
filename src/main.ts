import { startApp } from "./ui/app";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Canvas #game não encontrado no index.html");

startApp(canvas);
