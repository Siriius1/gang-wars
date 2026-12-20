import "./style.css";

// Tela provisória da entrega 1: só prova que Vite, TypeScript e Canvas estão
// ligados. O mapa e os bonecos chegam na entrega 3.

export function startApp(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D indisponível neste navegador");
  const ctx = context;

  function draw(): void {
    // devicePixelRatio deixa o desenho nítido em telas com zoom do Windows.
    const ratio = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    ctx.fillStyle = "#1d1f24";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#f2f2f2";
    ctx.font = "bold 48px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Gang Wars", width / 2, height / 2);
  }

  draw();
  window.addEventListener("resize", draw);
}
